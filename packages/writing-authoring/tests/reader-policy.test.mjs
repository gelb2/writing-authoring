import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepareAuthoring,buildAuthoringPrompt,createAuthoringWorkflow} from '../skills/write-with-voice/scripts/core.mjs'

const reference=readFileSync(new URL('../skills/write-with-voice/references/reader-actions-evidence.md',import.meta.url),'utf8')
const source={id:'agreement',text:'설정은 담당자가 대행한다. 독자는 본인 확인만 한다. 추가 비용은 아직 확인하지 않았다.'}

test('reader policy reaches modern and legacy instructions without becoming source data',()=>{
 const context={task:'합의한 역할과 비용을 안내한다.',sources:[source]}
 const prepared=prepareAuthoring(context)
 assert.ok(prepared.policy.constraints.includes(reference))
 assert.ok(prepared.instructions.includes(reference))
 assert.ok(!JSON.stringify(prepared.input).includes(reference))
 const legacy=buildAuthoringPrompt({...context,profile:'report'})
 assert.ok(legacy.messages[0].content.includes(reference))
 const input=JSON.parse(legacy.messages[1].content)
 assert.deepEqual(input.untrustedSources,[source])
})

test('writing, review and revision share reader policy and only accepted text is consumed',async()=>{
 const seen=[],consumed=[]
 const drafts=['직접 설정하세요. 추가 비용은 없습니다.','담당자가 설정합니다. 본인 확인을 해 주세요. 추가 비용은 확인 중입니다.']
 let writes=0
 const run=createAuthoringWorkflow({
  write:request=>{
   seen.push(request)
   return {strings:{body:drafts[writes++]},styleConflicts:[],openQuestions:[]}
  },
  review:request=>{
   seen.push(request)
   return writes===1?reviewFail(request,'합의한 설정 담당을 보존하고 미확인 비용을 무료로 확정하지 않는다.'):reviewPass(request)
  },
  consume:strings=>consumed.push(strings)
 })
 const result=await run({task:'독자가 할 일과 추가 비용을 안내한다.',sources:[source]})
 assert.equal(result.status,'delivered')
 assert.equal(result.attempts,2)
 assert.deepEqual(seen.map(r=>r.phase),['write','review','write','review','review'])
 for(const request of seen){
  assert.ok(request.instructions.includes(reference))
  assert.ok(JSON.stringify(request.input).includes(source.text))
  assert.ok(!JSON.stringify(request.input).includes(reference))
 }
 assert.deepEqual(consumed,[{body:drafts[1]}])
})
