import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createAuthoringWorkflow} from '../skills/write-with-voice/scripts/core.mjs'

test('each revision receives only its preceding draft and findings, isolated from callbacks',async()=>{
 const candidates=['첫 초안','두 번째 초안','최종 원고'],reasons=['첫 지적','둘째 지적']
 let writes=0,reviews=0,consumes=0,firstRule
 const context={task:'제공 자료로 원고를 작성한다.',sources:[{id:'source',text:'보존할 사실'}]}
 const original=structuredClone(context)
 const run=createAuthoringWorkflow({maxRevisions:2,write:r=>{
  if(writes===0)assert.equal(r.input.revision,undefined)
  else{
   assert.deepEqual(r.input.revision,{candidate:{body:candidates[writes-1]},issues:[`U001 [${firstRule}]: ${reasons[writes-1]}`]})
   r.input.revision.candidate.body='콜백이 바꾼 값'
   r.input.revision.issues.push('외부 변경')
  }
  assert.deepEqual(r.input.untrustedSources,context.sources)
  return {strings:{body:candidates[writes++]},styleConflicts:[],openQuestions:[]}
 },review:r=>{
  firstRule=r.input.rules[0].id
  assert.equal(r.input.revision,undefined)
  assert.equal(r.input.task,context.task)
  assert.deepEqual(r.input.candidate,{body:candidates[Math.min(reviews,2)]})
  r.input.candidate.body='검토 콜백이 바꾼 값'
  return reviews<2?reviewFail(r,reasons[reviews++]):(reviews++,reviewPass(r))
 },consume:strings=>{consumes++;assert.deepEqual(strings,{body:candidates[2]})}})
 const result=await run(context)
 assert.equal(result.status,'delivered');assert.equal(result.attempts,3)
 assert.equal(consumes,1);assert.deepEqual(context,original)
})

test('text contract failures also retain the rejected draft for repair',async()=>{
 let writes=0,reviews=0
 const run=createAuthoringWorkflow({write:r=>{
  if(writes++)assert.deepEqual(r.input.revision,{candidate:{body:''},issues:['body: empty text']})
  return {strings:{body:writes===1?'':'저장했습니다.'},styleConflicts:[],openQuestions:[]}
 },review:r=>{reviews++;return reviewPass(r)},consume:s=>s})
 const result=await run({task:'저장 완료 문구'})
 assert.equal(result.status,'delivered');assert.equal(reviews,2);assert.equal(writes,2)
})
