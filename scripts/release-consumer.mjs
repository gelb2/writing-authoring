// Test double for orchestration only. Never use this as a semantic reviewer.
function pass(request) {
 const {units,rules}=request.input
 return {units:units.map(u=>({id:u.id,status:'pass',necessity:'information',contribution:'요청된 슬롯의 테스트 값을 전달한다.',reason:'테스트에서 지정한 문구를 소비 단계까지 보존한다.',relatedIds:[rules[0].id]})),rules:rules.map(r=>({id:r.id,status:'pass',reason:'이 검사는 모델 품질이 아닌 호출·전달 계약을 시험한다.',relatedIds:[units[0].id]}))}
}
import assert from 'node:assert/strict'
import {prepareAuthoring,createAuthoringWorkflow} from 'writing-authoring-kit'
const p=prepareAuthoring({task:'제품 안내',styleSources:[{kind:'document',path:'voice.md'}]})
assert.ok(p.policy.constraints.length);assert.ok(p.instructions.includes('해요체'))
let calls=0
const run=createAuthoringWorkflow({review:pass,write:async()=>({strings:{body:'저장했어요.'},openQuestions:[],styleConflicts:[]}),consume:strings=>{calls++;return strings.body}})
assert.equal((await run({task:'저장 안내'})).value,'저장했어요.');assert.equal(calls,1)
const {createDocumentWorkflow,planDocument}=await import('writing-authoring-kit')
const original='자료의 수치와 조건을 보존합니다.\n\n'.repeat(500)
let documentCalls=0
const edit=createDocumentWorkflow({write:async({input})=>({strings:Object.fromEntries(input.slots.map(id=>[id,input.untrustedSources.find(s=>s.id===id).text])),openQuestions:[],styleConflicts:[]}),review:pass,consume:text=>{documentCalls++;return text}})
const edited=await edit({task:'문서 편집',text:original,maxChunkCharacters:2000})
assert.equal(edited.status,'delivered');assert.equal(edited.text,original);assert.equal(documentCalls,1);assert.ok(planDocument(original,{maxChunkCharacters:2000}).groups.length>1)
const {encodeText,renderStringResources}=await import('writing-authoring-kit/resources')
assert.equal(encodeText('<b>','html-text'),'&lt;b&gt;')
assert.match(renderStringResources({body:'A&B'},{format:'android-xml'}),/A&amp;B/)
const phases=[]
const checked=createAuthoringWorkflow({write:r=>{phases.push(r.phase);return r.phase==='review'?pass(r):{strings:{body:'저장'},openQuestions:[],styleConflicts:[]}},consume:s=>s.body})
assert.equal((await checked({task:'저장 버튼',textContracts:{body:{maxLength:4}}})).value,'저장')
assert.deepEqual(phases,['write','review','review'])
const variable=createAuthoringWorkflow({write:r=>r.phase==='review'?pass(r):{strings:{body:'{{name}} %1$lld ${count} {0}'},openQuestions:[],styleConflicts:[]},consume:s=>s.body})
assert.equal((await variable({task:'변수 보존',textContracts:{body:{placeholders:['{{name}}','%1$lld','${count}','{0}']}}})).status,'delivered')
