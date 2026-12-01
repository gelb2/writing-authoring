import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {createCodexTransport} from './model-codex.mjs'

// Observe the installed package's normal workflow without changing its prompts or verdicts.
const [fixtureArg,outArg]=process.argv.slice(2)
if(!fixtureArg||!outArg||!process.env.WRITING_INSTALLED_ROOT)throw new Error('Usage: WRITING_INSTALLED_ROOT=<installed package> node scripts/measure-authoring.mjs <fixture.json> <new run directory>')
const installed=path.resolve(process.env.WRITING_INSTALLED_ROOT),out=path.resolve(outArg)
if(existsSync(out))throw new Error('Use a new run directory; previous measurements are immutable')
const fixture=JSON.parse(readFileSync(fixtureArg,'utf8'))
const context=fixture.context
if(typeof context?.task!=='string'||!context.task.trim())throw new Error('Fixture needs context.task')
const {createAuthoringWorkflow,auditText}=await import(pathToFileURL(path.join(installed,'skills/write-with-voice/scripts/core.mjs')))
const reviewModule=path.join(installed,'skills/write-with-voice/scripts/authoring/review.mjs')
const checkReview=existsSync(reviewModule)?(await import(pathToFileURL(reviewModule))).reviewIssues:null
mkdirSync(out,{recursive:true})
const save=(name,value)=>writeFileSync(path.join(out,name),typeof value==='string'?value:JSON.stringify(value,null,2)+'\n')
const hash=value=>createHash('sha256').update(value).digest('hex')
const sourceHashes={}
function inventory(dir){for(const entry of readdirSync(dir,{withFileTypes:true})){
 const file=path.join(dir,entry.name)
 if(entry.isDirectory())inventory(file)
 else if(entry.isFile())sourceHashes[path.relative(installed,file)]=hash(readFileSync(file))
}}
inventory(installed)
save('input.json',fixture)
save('package-files.json',sourceHashes)
const generate=createCodexTransport({directory:path.join(out,'calls'),timeoutMs:600000,model:process.env.WRITING_EVAL_MODEL})
const events=[]
let calls=0,modelCalls=0,writes=0,consumes=0
const started=performance.now()
const observed=async request=>{
 const call=++calls,begin=performance.now(),id=String(call).padStart(4,'0')
 if(!request.input.task.startsWith(context.task))throw new Error('Original task was not preserved')
 const event={call,phase:request.phase,requestCharacters:JSON.stringify(request).length,originalTaskPreserved:true}
 try{
  const seeded=request.phase==='write'&&writes===0&&fixture.initialCandidate
  const response=seeded?{strings:structuredClone(fixture.initialCandidate),openQuestions:[],styleConflicts:[]}:await generate(request)
  if(seeded)save('seed-request.json',request)
  else modelCalls++
  Object.assign(event,{seeded:!!seeded,elapsedMs:Math.round(performance.now()-begin),receipt:seeded?null:JSON.parse(readFileSync(path.join(out,'calls',String(modelCalls).padStart(4,'0')+'-receipt.json'),'utf8'))})
  if(request.phase==='write'){
   event.draft=++writes
   event.characters=Object.fromEntries(Object.entries(response.strings).map(([k,t])=>[k,[...t].length]))
   event.phraseFindings=Object.fromEntries(Object.entries(response.strings).map(([k,t])=>[k,auditText(t,{profile:fixture.auditProfile??'public'}).findings]))
   for(const [slot,text]of Object.entries(response.strings)){
    if(!/^[\w-]+$/.test(slot))throw new Error('Measurement filenames require simple slot names')
    save(`draft-${writes}-${slot}.md`,text)
   }
  }else {
   const issues=[...(response.units??[]),...(response.rules??[])].filter(r=>['violation','uncertain'].includes(r.status))
   Object.assign(event,{reviewPass:request.input.reviewPass,unitCount:response.units?.length,ruleCount:response.rules?.length,issues})
   if(checkReview){try{event.gateIssues=checkReview(request,response);event.accepted=event.gateIssues.length===0;event.coverageValid=true}catch(error){event.accepted=false;event.coverageValid=false;event.verdictError=error.message}}
   else Object.assign(event,{accepted:response.accepted,issues:response.issues})
  }
  events.push(event);save('events.json',events)
  console.log(JSON.stringify({call,phase:event.phase,elapsedMs:event.elapsedMs,accepted:event.accepted,issueCount:event.gateIssues?.length??event.issues?.length,characters:event.characters}))
  return response
 }catch(error){events.push({...event,elapsedMs:Math.round(performance.now()-begin),runtimeError:error.message});save('events.json',events);throw error}
}
const run=createAuthoringWorkflow({baseDir:path.join(out,'host'),write:observed,maxRevisions:fixture.maxRevisions??3,maxRequestCharacters:120000,consume:strings=>{
 consumes++
 for(const [slot,text]of Object.entries(strings))save(`final-${slot}.md`,text)
 return {saved:true}
}})
let result
try{result=await run(context)}catch(error){result={status:'runtime-error',message:error.message}}
save('result.json',result)
const summary={packageVersion:JSON.parse(readFileSync(path.join(installed,'package.json'),'utf8')).version,packageFilesHash:hash(JSON.stringify(sourceHashes)),taskHash:hash(context.task),model:process.env.WRITING_EVAL_MODEL??'configured-default',status:result.status,elapsedMs:Math.round(performance.now()-started),calls,modelCalls,seededWrites:events.filter(e=>e.seeded).length,writes,reviews:events.filter(e=>e.phase==='review').length,rejectedReviews:events.filter(e=>e.accepted===false).length,runtimeErrors:events.filter(e=>e.runtimeError).length,consumes,attempts:result.attempts??null,usage:events.reduce((total,e)=>{for(const [k,v]of Object.entries(e.receipt?.usage??{}))if(typeof v==='number')total[k]=(total[k]??0)+v;return total},{}),events}
save('summary.json',summary)
console.log(JSON.stringify({status:summary.status,calls,writes,consumes,elapsedMs:summary.elapsedMs,usage:summary.usage}))
if(result.status!=='delivered')process.exitCode=1
