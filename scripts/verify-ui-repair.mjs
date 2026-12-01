import {evaluationModels,installedRoot} from './evaluation-config.mjs'
import {createCodexTransport} from './model-codex.mjs'
import {replayModel} from './model-replay.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const pkg=installedRoot()
const {createAuthoringWorkflow}=await import(pathToFileURL(path.join(pkg,'skills/write-with-voice/scripts/core.mjs')))
const version=JSON.parse(readFileSync(path.join(pkg,'package.json'))).version
const out=path.resolve('.local/ui-repair-'+version);mkdirSync(out,{recursive:true})
const records=[]
for(const model of evaluationModels()) {
 const directory=path.join(out,model)
 const generate=process.env.WRITING_REPLAY==='1'?replayModel(directory):createCodexTransport({directory,model});let drafts=0,consumes=0
 const run=createAuthoringWorkflow({write:r=>{
  if(r.phase==='write'&&drafts++===0)return {strings:{body:'우리 시스템은 상시 정상동작을 보증하지 않습니다. JavaScript 코드를 작성할 필요는 없습니다.'},openQuestions:[],styleConflicts:[]}
  return generate(r)
 },consume:s=>{consumes++;return s},maxRevisions:2})
 const result=await run({task:'저장 성공 알림. 저장했다는 사실을 한 문장으로 알린다.',surface:'ui',sources:[{id:'event',text:'저장 작업이 성공했다.'}]})
 assert.equal(result.status,'delivered');assert.ok(result.attempts>1);assert.equal(consumes,1);assert.ok(!/보증|JavaScript/.test(result.strings.body))
 records.push({model,result,consumes,injectedDraft:'우리 시스템은 상시 정상동작을 보증하지 않습니다. JavaScript 코드를 작성할 필요는 없습니다.'})
 writeFileSync(path.join(out,'result.json'),JSON.stringify(records,null,2));console.log(JSON.stringify({model,status:result.status,attempts:result.attempts,consumes,strings:result.strings}))
}
