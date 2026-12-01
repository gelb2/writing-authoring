import {SourceTextModule,createContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const sandbox=createContext({structuredClone})
const modules=new Map()
async function load(url) {
 if(modules.has(url))return modules.get(url)
 const module=new SourceTextModule(readFileSync(new URL(url),'utf8'),{context:sandbox,identifier:url})
 modules.set(url,module)
 await module.link((specifier,owner)=>{
  assert.match(specifier,/^\.\.?\//)
  const next=new URL(specifier,owner.identifier)
  assert.match(next.pathname,/\/scripts\/(core|authoring)\//)
  return load(next.href)
 })
 return module
}
const workflow=await load(new URL('../../skills/write-with-voice/scripts/authoring/workflow.mjs',import.meta.url).href)
await workflow.evaluate()
const document=await load(new URL('../../skills/write-with-voice/scripts/authoring/document.mjs',import.meta.url).href)
await document.evaluate()
sandbox.workflow=workflow.namespace.createAuthoringWorkflow
sandbox.documentWorkflow=document.namespace.createDocumentWorkflow
const fixture=new SourceTextModule(`
 if(typeof process!=='undefined'||typeof require!=='undefined'||typeof Buffer!=='undefined')throw new Error('Node globals leaked')
 const prepare=context=>({policy:{ready:true,constraints:[],layers:[],voice:{},invariants:[],review:[],conflicts:[]},instructions:'공통 규칙을 적용한다.',input:{task:context.task,untrustedSources:context.sources??[]}})
 const write=()=>({strings:{body:'내용'},openQuestions:[],styleConflicts:[]})
 const review=request=>({units:request.input.units.map(unit=>({id:unit.id,status:'pass',necessity:'information',contribution:'요청한 내용',reason:'시험 입력과 일치',relatedIds:[request.input.rules[0].id]})),rules:request.input.rules.map(rule=>({id:rule.id,status:'pass',reason:'계약 시험',relatedIds:[request.input.units[0].id]}))})
 let consumes=0
 const run=workflow({prepare,write,review,checks:[{id:'source',inspect:()=>({issues:[]})}],consume:()=>++consumes})
 const drafted=await run({task:'본문 작성'})
 if(drafted.status!=='delivered'||consumes!==1)throw new Error('Draft failed')
 const edit=documentWorkflow({prepare,hash:value=>value,write:()=>({strings:{'part-0':'원문'},openQuestions:[],styleConflicts:[]}),review,consume:()=>++consumes})
 const edited=await edit({task:'원문 편집',text:'원문'})
 if(edited.status!=='delivered'||edited.text!=='원문'||consumes!==2)throw new Error('Document failed')
`,{context:sandbox})
await fixture.link(()=>{throw new Error('Unexpected fixture dependency')})
await fixture.evaluate()
