import test from 'node:test'
import assert from 'node:assert/strict'
import {auditText,buildAuthoringPrompt,createAuthoringWorkflow,createDocumentWorkflow} from '../skills/write-with-voice/scripts/core.mjs'
import {reviewRules} from '../skills/write-with-voice/scripts/authoring/review.mjs'
import {pass,fail} from './helpers/review.mjs'

const written=strings=>({strings,openQuestions:[],styleConflicts:[]})

test('heading-only requests are reviewed and unchanged rules keep their IDs',()=>{
  const policy={constraints:['첫 규칙\n두 번째 규칙']}
  const task='# 필수 요청\n## 숫자 12를 보존한다'
  const before=reviewRules(policy,task)
  const after=reviewRules({constraints:['세 번째 규칙\n첫 규칙\n두 번째 규칙']},task)
  assert.deepEqual(before.filter(rule=>rule.source==='current-request').map(rule=>rule.text),task.split('\n'))
  for(const rule of before)assert.deepEqual(after.find(item=>item.text===rule.text),rule)
})

test('full rewrite retries from sources without the previous candidate',async()=>{
  const sources=[{id:'fact',text:'병원용 앱의 초기 요청 경로를 복구했다.'}]
  let writes=0
  const run=createAuthoringWorkflow({
    write:request=>{
      assert.equal(request.input.revision,undefined)
      assert.deepEqual(request.input.untrustedSources,sources)
      assert.match(request.input.task,/논점, 사례, 문단 순서를 새로 정한다/)
      return written({body:++writes===1?'먼저 나온 후보.':'원본에서 다시 구성한 문장.'})
    },
    review:request=>writes===1?fail(request,'공고 문구를 다시 서술함'):pass(request),
    consume:strings=>strings.body
  })
  const result=await run({task:'처음부터 다시 쓰기',rewriteFromSources:true,sources})
  assert.equal(result.status,'delivered')
  assert.equal(result.attempts,2)
})

test('the audit recognizes indented openings at their original column',()=>{
  const {findings}=auditText('  안녕하세요. 앱을 개발했습니다.',{profile:'proposal'})
  assert.equal(findings[0].ruleId,'proposal-empty-opening')
  assert.equal(findings[0].column,3)
})

test('the proposal audit flags employer description followed by a generic motivation',()=>{
  const audit = text => auditText(text, {profile:'proposal'}).findings.map(finding => finding.ruleId)
  assert.ok(audit('이 회사의 앱은 여러 서비스에 공용 화면을 제공합니다. 이처럼 앱 운영 업무 자체를 맡고 싶어 지원했습니다.').includes('proposal-employer-summary-as-motivation'))
  assert.ok(audit('이처럼 운영 범위를 넓혀 보고 싶어서 지원했습니다.').includes('proposal-employer-summary-as-motivation'))
  assert.ok(audit('새 버전 개발과 배포 이후 문제 대응을 한 역할로 맡고 싶어 지원했습니다.').includes('proposal-employer-summary-as-motivation'))
  assert.deepEqual(audit('앱 세 곳에서 인증 요청을 하나의 공용 모듈로 옮겼습니다. 기존 버전을 운영하면서 신버전 출시를 맡았습니다.'), [])
  assert.deepEqual(audit('새 버전을 출시하고 배포 뒤 발견한 재연결 오류를 수정했습니다.'), [])
  assert.equal(auditText('이처럼 운영 범위를 넓혀 보고 싶어 지원했습니다.', {profile:'voice'}).findings.length, 0)
})

test('the legacy prompt receives the same required writing and review guidance',()=>{
  const system=buildAuthoringPrompt({task:'원고 작성',sources:[{id:'source',text:'자료'}]}).messages[0].content
  assert.match(system,/삭제할 때 사라지는 구체적인/)
  assert.match(system,/이전 답변 과의존 금지/)
})

test('long prose is partitioned against the review budget before model calls',async()=>{
  const original='짧은 문장입니다. '.repeat(720)
  let writes=0,reviews=0
  const run=createDocumentWorkflow({
    write:request=>{
      writes++
      return written(Object.fromEntries(request.input.slots.map(id=>[id,request.input.untrustedSources.find(s=>s.id===id).text])))
    },
    review:request=>{reviews++;return pass(request)},
    consume:text=>text
  })
  const result=await run({task:'원문 보존',text:original})
  assert.equal(result.status,'delivered')
  assert.equal(result.text,original)
  assert.ok(writes>1)
  assert.equal(reviews,writes*2)
})

test('changed source numbers stop delivery and approved markdown quotation remains intact',async()=>{
  const original='총 12개를 실행했습니다.\n\n> 승인된 인용입니다.\n'
  let consumed=0,reviews=0
  const run=createDocumentWorkflow({
    write:request=>written(Object.fromEntries(request.input.slots.map(id=>[id,'총 120개를 실행했습니다.']))),
    review:request=>{reviews++;return pass(request)},
    consume:text=>{consumed++;return text}
  })
  const denied=await run({task:'수치는 보존',text:original,format:'markdown'})
  assert.equal(denied.status,'blocked')
  assert.match(denied.issues[0],/source numbers changed/)
  assert.equal(consumed,0)
  assert.equal(reviews,0)

  const agreed=await run({task:'사용자가 요청한 수치 정정',text:original,format:'markdown',preserveNumbers:false})
  assert.equal(agreed.status,'delivered')
  assert.equal(agreed.text,'총 120개를 실행했습니다.\n\n> 승인된 인용입니다.\n')
})
