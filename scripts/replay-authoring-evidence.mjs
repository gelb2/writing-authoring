import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {replayModel} from './model-replay.mjs'
const [fixtureFile,evidenceDir,outputFile]=process.argv.slice(2)
if(!fixtureFile||!evidenceDir||!outputFile||!process.env.WRITING_INSTALLED_ROOT)throw new Error('Expected fixture, live evidence directory, output file and installed root')
const installed=path.resolve(process.env.WRITING_INSTALLED_ROOT)
const {createAuthoringWorkflow}=await import(pathToFileURL(path.join(installed,'skills/write-with-voice/scripts/core.mjs')))
const fixture=JSON.parse(readFileSync(fixtureFile,'utf8')),expected=JSON.parse(readFileSync(path.join(evidenceDir,'result.json'),'utf8'))
const replay=replayModel(path.join(evidenceDir,'calls'))
let writes=0,calls=0,consumes=0
const run=createAuthoringWorkflow({maxRevisions:fixture.maxRevisions??3,maxRequestCharacters:120000,write:r=>{
 if(r.phase==='write'&&writes++===0&&fixture.initialCandidate)return {strings:structuredClone(fixture.initialCandidate),openQuestions:[],styleConflicts:[]}
 calls++;return replay(r)
},consume:()=>{consumes++}})
const result=await run(fixture.context)
assert.equal(result.status,expected.status)
assert.deepEqual(result.strings,expected.strings)
assert.equal(calls,readdirSync(path.join(evidenceDir,'calls')).filter(f=>f.endsWith('-response.json')).length)
assert.equal(consumes,result.status==='delivered'?1:0)
writeFileSync(outputFile,JSON.stringify({mode:'exact-request-replay',packageVersion:JSON.parse(readFileSync(path.join(installed,'package.json'))).version,status:result.status,calls,consumes,attempts:result.attempts},null,2))
console.log(JSON.stringify({status:result.status,calls,consumes}))
