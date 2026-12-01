import test from 'node:test'
import assert from 'node:assert/strict'
import {createAuthoringWorkflow,createDocumentWorkflow} from '../skills/write-with-voice/scripts/core.mjs'
import {reviewUnits} from '../skills/write-with-voice/scripts/authoring/review.mjs'
import {pass,fail} from './helpers/review.mjs'
const written=body=>({strings:{body},openQuestions:[],styleConflicts:[]})
for(const [name,mutate]of Object.entries({
 legacy:()=>({accepted:true,issues:[]}),
 omitted:v=>{v.units.pop();return v},
 duplicate:v=>{v.units[1]=v.units[0];return v},
 unknown:v=>{v.rules[0].id='fake';return v},
 emptyReason:v=>{v.units[0].reason=' ';return v},
 noRule:v=>{v.units[0].relatedIds=[];return v},
 wrongRule:v=>{v.units[0].relatedIds=['fake'];return v},
 proseBypass:v=>{v.units[0].status='not_applicable';return v},
 allRulesBypass:v=>{v.rules.forEach(r=>r.status='not_applicable');return v},
 emptyRuleEvidence:v=>{v.rules[0].relatedIds=[];return v},
 extraApproval:v=>({...v,accepted:true})
}))test('default rejects '+name+' even when callback tries to approve',async()=>{
 let consumes=0
 const run=createAuthoringWorkflow({write:()=>written('첫 문장입니다. 둘째 문장입니다.'),review:r=>mutate(pass(r)),consume:()=>consumes++})
 await assert.rejects(run({task:'두 문장 작성'}),/Invalid semantic review/)
 assert.equal(consumes,0)
})
test('second review can reject an initially approved draft; both reviews restart after revision',async()=>{
 const order=[];let writes=0,consumes=0
 const run=createAuthoringWorkflow({write:r=>{
  if(++writes===2){assert.equal(r.input.revision.candidate.body,'원고입니다.');assert.match(r.input.revision.issues[0],/중복/)}
  return written(writes===1?'원고입니다.':'수정했습니다.')
 },review:r=>{
  order.push([r.input.candidate.body,r.input.reviewPass])
  assert.equal(r.input.revision,undefined);assert.equal(r.input.previousVerdict,undefined)
  const v=writes===1&&r.input.reviewPass===2?fail(r,'중복'):pass(r)
  r.input.candidate.body='변조';r.input.units.length=0
  return v
 },consume:s=>{consumes++;return s.body}})
 const result=await run({task:'원고 작성'})
 assert.equal(result.value,'수정했습니다.');assert.equal(consumes,1)
 assert.deepEqual(order,[['원고입니다.',1],['원고입니다.',2],['수정했습니다.',1],['수정했습니다.',2]])
 assert.equal(result.reviews.length,4)
})
test('uncertain verdict blocks; no accepted flag can hide it',async()=>{
 let consumes=0
 const run=createAuthoringWorkflow({maxRevisions:0,write:()=>written('본문'),review:r=>{const v=pass(r);v.rules[0].status='uncertain';return v},consume:()=>consumes++})
 const result=await run({task:'작성'})
 assert.equal(result.status,'blocked');assert.equal(consumes,0);assert.equal(result.reviews.length,1)
})
test('sentence units retain exact offsets including multiline Korean, links and empty slots',()=>{
 const candidate={body:'# 제목\n\n문장 하나. 문장 둘.\n[출처](https://example.test/a.b)\n🙂 끝.',optional:''}
 const units=reviewUnits(candidate)
 assert.equal(units.at(-1).slot,'optional')
 for(const u of units)assert.equal(candidate[u.slot].slice(u.start,u.end),u.text)
 const covered=new Set(units.filter(u=>u.slot==='body').flatMap(u=>Array.from({length:u.end-u.start},(_,i)=>u.start+i)))
 for(let i=0;i<candidate.body.length;i++)if(candidate.body[i].trim())assert.ok(covered.has(i))
})
test('ordered-list markers remain with prose without granting a structural bypass',()=>{
 const body='1. 첫 단계입니다. 다음 조건입니다.\n  12. 둘째 단계입니다.\n3) 셋째 단계입니다.\n3.14는 수치입니다.'
 const units=reviewUnits({body})
 assert.ok(units.some(u=>u.text.startsWith('1. 첫 단계')))
 assert.ok(units.some(u=>u.text.startsWith('  12. 둘째 단계')))
 assert.ok(units.some(u=>u.text.startsWith('3) 셋째 단계')))
 assert.ok(!units.some(u=>/^\s*\d+[.)]\s*$/.test(u.text)))
 assert.ok(units.every(u=>!u.allowsStructure))
 for(const u of units)assert.equal(body.slice(u.start,u.end),u.text)
 for(let i=0;i<body.length;i++)if(body[i].trim())assert.ok(units.some(u=>u.start<=i&&i<u.end))
 const source=reviewUnits({body:'1. [출처](https://example.test/source)'})
 assert.equal(source.length,1);assert.equal(source[0].allowsStructure,true)
})
test('document repairs receive prior draft; cached boolean approvals and incomplete evidence cannot resume',async()=>{
 const store=new Map();let writes=0,consumes=0
 const config={write:r=>{
  if(++writes===2)assert.deepEqual(r.input.revision.candidate,{'part-0':'첫 후보.'})
  return {strings:{'part-0':writes===1?'첫 후보.':'수정 후보.'},openQuestions:[],styleConflicts:[]}
 },review:r=>writes===1?fail(r,'첫 후보 지적'):pass(r),consume:()=>consumes++,checkpoint:{load:k=>store.get(k),save:(k,v)=>store.set(k,v)},cacheKey:'coverage'}
 assert.equal((await createDocumentWorkflow(config)({task:'윤문',text:'원문.'})).status,'delivered')
 const cached=[...store.values()][0]
 cached.reviews[1].units=[]
 await assert.rejects(createDocumentWorkflow(config)({task:'윤문',text:'원문.'}),/semantic review/)
 assert.equal(consumes,1)
 cached.reviews=[{accepted:true,issues:[]},{accepted:true,issues:[]}]
 await assert.rejects(createDocumentWorkflow(config)({task:'윤문',text:'원문.'}),/semantic review/)
 assert.equal(consumes,1)
})

test('explicit user request and string constraints cannot be declared inapplicable',async()=>{
 for(const source of ['current-request','textContracts','voice']) {
  let consumes=0
  const run=createAuthoringWorkflow({write:()=>written('저장했습니다.'),review:r=>{
   const v=pass(r),id=r.input.rules.find(rule=>rule.source===source).id
   v.rules.find(rule=>rule.id===id).status='not_applicable'
   return v
  },consume:()=>consumes++})
  await assert.rejects(run({task:'저장 안내',voice:{tone:'정중함'}}),/required context/)
  assert.equal(consumes,0)
 }
})

test('reported redundancy cannot be hidden under pass and prose cannot claim structural necessity',async()=>{
 for(const necessity of ['redundant','uncertain','structure']) {
  let consumes=0
  const run=createAuthoringWorkflow({maxRevisions:0,write:()=>written('이 구분은 해석에 영향을 준다.'),review:r=>{const v=pass(r);v.units[0].necessity=necessity;v.units[0].contribution='앞뒤 문장에 없는 정보는 없다.';return v},consume:()=>consumes++})
  if(necessity==='structure')await assert.rejects(run({task:'서평'}),/prose cannot pass/)
  else assert.equal((await run({task:'서평'})).status,'blocked')
  assert.equal(consumes,0)
 }
})
test('runtime evidence describes the actual pending consumer and completed review count',async()=>{
 let consumes=0;const counts=[]
 const run=createAuthoringWorkflow({write:()=>written('저장했습니다.'),review:r=>{
  assert.equal(consumes,0);assert.equal(r.input.runtimeContext.consumerCalled,false)
  counts.push(r.input.runtimeContext.completedReviewPasses)
  return pass(r)
 },consume:()=>consumes++})
 await run({task:'저장 안내'});assert.deepEqual(counts,[0,1]);assert.equal(consumes,1)
})

test('review schema restricts evidence references to the opposite coverage IDs',async()=>{
 const {makeReviewRequest,reviewRules}=await import('../skills/write-with-voice/scripts/authoring/review.mjs')
 const request=makeReviewRequest({instructions:'근거를 대조한다.',input:{},candidate:{body:'담당자가 설정합니다.'},rules:reviewRules({constraints:[]},'담당자 역할을 보존한다.')})
 const sentenceRefs=request.outputSchema.properties.units.items.properties.relatedIds.items.enum
 const ruleRefs=request.outputSchema.properties.rules.items.properties.relatedIds.items.enum
 assert.ok(sentenceRefs.includes(request.input.rules[0].id));assert.ok(!sentenceRefs.includes('U001'))
 assert.ok(ruleRefs.includes('U001'));assert.ok(!ruleRefs.includes('U119'))
})
