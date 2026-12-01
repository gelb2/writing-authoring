import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const base=path.resolve('packages/writing-authoring/skills/write-with-voice/scripts')
const {prepareAuthoring,createAuthoringWorkflow,createDocumentWorkflow,buildAuthoringPrompt}=await import(pathToFileURL(base+'/core.mjs'))
const {reviewRules,reviewUnits,makeReviewRequest}=await import(pathToFileURL(base+'/authoring/review.mjs'))
const {pass}=await import(pathToFileURL(path.resolve('packages/writing-authoring/tests/helpers/review.mjs')))
const rows=[]
const context={task:'저장 완료 문구를 작성한다.',surface:'ui'}
const prepared=prepareAuthoring(context),rules=reviewRules(prepared.policy,context.task)
const request=makeReviewRequest({instructions:prepared.instructions,input:prepared.input,candidate:{body:'저장했습니다.'},rules})
rows.push({probe:'one-sentence-review-size',rules:rules.length,units:request.input.units.length,instructionsCharacters:request.instructions.length,requestCharacters:JSON.stringify(request).length,operationalRules:rules.filter(r=>/설치|스킬|호스트|체크포인트|자동 실행기/.test(r.text)).length,onlyStage:'request construction; no model call'})
const policy={constraints:['첫 규칙\n두 번째 규칙'],layers:[],invariants:[],review:[]}
const before=reviewRules(policy,'작성'),after=reviewRules({...policy,constraints:['추가된 규칙\n첫 규칙\n두 번째 규칙']},'작성')
rows.push({probe:'unstable-rule-ids',before:before.find(r=>r.text==='두 번째 규칙'),after:after.find(r=>r.text==='두 번째 규칙')})
const markdownTask='# 필수 요청\n## 숫자 12를 보존한다'
rows.push({probe:'heading-only-request-coverage',task:markdownTask,requestRules:reviewRules(policy,markdownTask).filter(r=>r.source==='current-request')})
const doc='총 12개를 실행했습니다.\n\n> 승인된 인용입니다.\n'
let writes=0,consumes=0
const altered=await createDocumentWorkflow({write:r=>{writes++;return {strings:Object.fromEntries(r.input.slots.map(id=>[id,'총 120개를 실행했습니다.\n\n> 새로 만든 인용입니다.\n'])),openQuestions:[],styleConflicts:[]}},review:pass,consume:t=>{consumes++;return t}})({task:'수치와 인용을 보존하며 윤문한다.',text:doc,format:'markdown'})
rows.push({probe:'preservation-with-wrong-reviewer',status:altered.status,writes,consumes,original:doc,result:altered.text,limit:'An orchestration test double deliberately approves. This tests absence of deterministic guards, not an actual model error rate.'})
let reviewerCalls=0,writerCalls=0,consumerCalls=0,error
try{
 await createDocumentWorkflow({write:r=>{writerCalls++;return {strings:Object.fromEntries(r.input.slots.map(id=>[id,r.input.untrustedSources.find(s=>s.id===id).text])),openQuestions:[],styleConflicts:[]}},review:r=>{reviewerCalls++;return pass(r)},consume:()=>consumerCalls++})({task:'원문을 보존하여 윤문한다.',text:'짧은 문장입니다. '.repeat(720)})
}catch(e){error=e.message}
rows.push({probe:'default-document-limit',inputCharacters:'짧은 문장입니다. '.repeat(720).length,writerCalls,reviewerCalls,consumerCalls,error})
const prompt=buildAuthoringPrompt({task:'작성',sources:[{id:'fact',text:'자료'}]})
rows.push({probe:'entrypoint-rule-parity',nodeInstructionsIncludeSkill:prepared.instructions.includes('근거와 목소리를 살려 쓰기'),legacyInstructionsIncludeSkill:prompt.messages[0].content.includes('근거와 목소리를 살려 쓰기'),nodeInstructionsIncludeReviewProtocol:prepared.instructions.includes('삭제할 때 사라지는 구체적인'),legacyInstructionsIncludeReviewProtocol:prompt.messages[0].content.includes('삭제할 때 사라지는 구체적인')})
const pinned=JSON.parse(fs.readFileSync('verification/release-0.9.0.json','utf8'))
rows.push({probe:'existing-live-costs',source:'verification/release-0.9.0.json; historical 2026-10-24, not rerun',cases:pinned.modelCases.map(c=>({case:c.case,modelCalls:c.modelCalls,elapsedMs:c.elapsedMs,usage:c.usage}))})
const destination=process.argv[2]??'.local/technical-comparison-20261116/probes.json'
fs.mkdirSync(path.dirname(destination),{recursive:true})
fs.writeFileSync(destination,JSON.stringify(rows,null,2))
console.log(JSON.stringify(rows,null,2))
