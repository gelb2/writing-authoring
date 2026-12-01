import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createDocumentWorkflow,planDocument,assembleDocument} from '../skills/write-with-voice/scripts/core.mjs'
const echo=async({input})=>({strings:Object.fromEntries(input.slots.map(id=>[id,input.untrustedSources.find(s=>s.id===id).text])),openQuestions:[],styleConflicts:[]})
const pass=reviewPass
for(const [name,text] of [['2000-character manuscript','문서 작성에는 서로 다른 목적이 있습니다. '.repeat(200).slice(0,2000)],['200000-character manuscript','문서 작성에는 서로 다른 목적이 있습니다. '.repeat(20000).slice(0,200000)],['unicode','🙂한글\n'.repeat(400)]])test(name+' bounded lossless split and reassembly',async()=>{
 const plan=planDocument(text,{maxChunkCharacters:2000})
 assert.equal(plan.segments.map(s=>s.text).join(''),text)
 assert.ok(plan.groups.every(ids=>ids.reduce((n,id)=>n+plan.segments.find(s=>s.id===id).text.length,0)<=2000))
 let consumed=0
 const result=await createDocumentWorkflow({write:echo,review:pass,consume:body=>{consumed++;assert.equal(body,text)}})({task:'존댓말 문서',text,maxChunkCharacters:2000})
 assert.equal(result.status,'delivered');assert.equal(consumed,1)
})
test('protected ranges, code, headings and frontmatter survive a rewriting model',async()=>{
 const text='---\nname: test\n---\n# 제목\n\n원문.\n\n```js\nconst x=1\n```\n\n## 제작자의 변\n절대 수정하지 마라.'
 const result=await createDocumentWorkflow({write:async r=>{const output=await echo(r);for(const k of Object.keys(output.strings))output.strings[k]='수정문.';return output},review:pass,consume:s=>s})({task:'윤문',text,format:'markdown',protectedRanges:[{start:text.indexOf('## 제작자의 변'),end:text.length}]})
 assert.equal(result.status,'delivered');assert.ok(result.text.endsWith('## 제작자의 변\n절대 수정하지 마라.'));assert.ok(result.text.includes('```js\nconst x=1\n```'));assert.ok(result.text.startsWith('---\nname: test\n---\n# 제목\n'));assert.ok(result.text.includes('수정문.'))
})
test('semantic rejection revises before any delivery',async()=>{
 let writes=0,consumes=0,reviews=0
 const result=await createDocumentWorkflow({write:async r=>{writes++;const v=await echo(r);v.strings['part-0']=writes===1?'스킬을 설치합니다. JavaScript 코드를 작성할 필요는 없습니다.':'스킬을 설치합니다.';return v},review:r=>{reviews++;return r.strings['part-0'].includes('필요는 없습니다')?reviewFail(r,'중복된 부정 설명을 삭제하세요.'):pass(r)},consume:s=>{consumes++;return s}})({task:'사용법 작성',text:'스킬을 설치합니다.'})
 assert.equal(result.status,'delivered');assert.equal(writes,2);assert.equal(reviews,3);assert.equal(consumes,1);assert.equal(result.text,'스킬을 설치합니다.')
})
test('unresolved review, malformed review, missing part and token removal cannot consume',async()=>{
 const text='`value`를 반환합니다.'
 for(const config of [
 {review:()=>({accepted:false,issues:['의미 변경']})},
 {review:()=>({accepted:true,issues:['문제 있음']})},
 {write:async()=>({strings:{},openQuestions:[],styleConflicts:[]})},
 {write:async()=>({strings:{'part-0':'값을 반환합니다.'},openQuestions:[],styleConflicts:[]})}
 ]){
 let consumed=false;const run=createDocumentWorkflow({write:echo,review:pass,consume:()=>{consumed=true},...config})
 try{const r=await run({task:'윤문',text,format:'markdown'});assert.equal(r.status,'blocked')}catch(e){assert.match(e.message,/review|slots|token/)}
 assert.equal(consumed,false)
 }
})
test('resume uses only reviewed checkpoints; source/policy identity changes invalidate cache',async()=>{
 const store=new Map();const checkpoint={load:k=>store.get(k),save:(k,v)=>{store.set(k,v)}}
 let fail=true,writes=0,consumes=0
 const config={write:async r=>{writes++;if(fail&&writes===2)throw new Error('interrupted');return echo(r)},review:pass,consume:()=>consumes++,checkpoint,cacheKey:'model-and-reviewer-v1'}
 const request={task:'윤문',text:'첫 부분입니다.\n\n둘째 부분입니다.\n\n셋째 부분입니다.',maxChunkCharacters:16}
 await assert.rejects(createDocumentWorkflow(config)(request),/interrupted/);assert.equal(store.size,1);assert.equal(consumes,0)
 fail=false
 const r=await createDocumentWorkflow(config)(request);assert.equal(r.status,'delivered');assert.equal(r.groups[0].cacheHit,true)
 const r2=await createDocumentWorkflow({...config,cacheKey:'model-and-reviewer-v2'})(request);assert.ok(r2.groups.every(g=>!g.cacheHit))
 const r3=await createDocumentWorkflow(config)({...request,text:request.text+'추가'});assert.ok(r3.groups.every(g=>!g.cacheHit))
 const r4=await createDocumentWorkflow(config)({...request,documentGuide:'다른 말투'});assert.ok(r4.groups.every(g=>!g.cacheHit))
})
test('corrupt checkpoint and over-budget reference fail before consumer',async()=>{
 const config={write:echo,review:pass,consume:()=>assert.fail('no consumption')}
 await assert.rejects(createDocumentWorkflow({...config,checkpoint:{load:()=>({key:'bad'}),save:()=>{}},cacheKey:'1'})({task:'윤문',text:'원문'}),/checkpoint/)
 await assert.rejects(createDocumentWorkflow({...config,maxRequestCharacters:1000})({task:'윤문',text:'원문'}),/exceeds/)
})
test('input mutation and consumer error do not change source or retry effects',async()=>{
 let consumed=0
 const config={write:async r=>{const output=await echo(r);r.input.slots.length=0;return output},review:r=>{r.strings={};return pass(r)},consume:()=>{consumed++;throw new Error('save failed')}}
 await assert.rejects(createDocumentWorkflow(config)({task:'윤문',text:'한 문장.'}),/save failed/);assert.equal(consumed,1)
})
test('invalid ranges, draft/review modes and incomplete assembly are rejected',async()=>{
 for(const range of [{start:-1,end:1},{start:0,end:10},{start:1,end:2}])assert.throws(()=>planDocument('🙂',{protectedRanges:[range]}),/range/)
 assert.throws(()=>assembleDocument(planDocument('본문'),{}),/missing/)
 for(const intent of ['draft','review'])await assert.rejects(createDocumentWorkflow({write:echo,review:pass,consume:s=>s})({task:'검사',text:'본문',intent}),/supports/)
})
test('a rejection after completed groups never publishes a partial document',async()=>{
 let reviews=0,consumes=0
 const result=await createDocumentWorkflow({write:echo,review:r=>++reviews<=2?pass(r):reviewFail(r,'문맥 충돌'),consume:()=>consumes++,maxRevisions:0})({task:'편집',text:'첫 문단입니다.\n\n두 번째 문단입니다.\n\n세 번째 문단입니다.',maxChunkCharacters:16})
 assert.equal(result.status,'blocked');assert.equal(result.completedGroups,1);assert.equal(consumes,0)
})
test('empty and entirely protected documents preserve bytes without model calls',async()=>{
 for(const text of ['', '# 고정 제목\n```js\nconst answer=42\n```\n']){
  let calls=0
  const r=await createDocumentWorkflow({write:()=>assert.fail('no writer'),review:()=>assert.fail('no review'),consume:s=>{calls++;return s}})({task:'보존',text,format:'markdown'})
  assert.equal(r.text,text);assert.equal(calls,1)
 }
})
test('no low surrogate starts an editable segment even at a hard split',()=>{
 const text='🙂'.repeat(101),p=planDocument(text,{maxChunkCharacters:3})
 assert.equal(p.segments.map(s=>s.text).join(''),text)
 assert.ok(p.segments.every(s=>!/[\uDC00-\uDFFF]/.test(s.text[0])))
})
test('questions and conflicts stay outside text and survive checkpoint resume',async()=>{
 const store=new Map(),config={write:async r=>({...await echo(r),openQuestions:['날짜 미정'],styleConflicts:['말투 차이']}),review:pass,consume:s=>s,checkpoint:{load:k=>store.get(k),save:(k,r)=>{store.set(k,r)}},cacheKey:'1'}
 const request={task:'문서 편집',text:'본문입니다.'}
 const first=await createDocumentWorkflow(config)(request),second=await createDocumentWorkflow(config)(request)
 assert.equal(first.text,'본문입니다.');assert.deepEqual(first.notices,[{group:0,openQuestions:['날짜 미정'],conflicts:['말투 차이']}]);assert.deepEqual(second.notices,first.notices);assert.ok(second.groups[0].cacheHit)
})
test('invalid workflow settings fail even for wholly protected documents',()=>{
 assert.throws(()=>createDocumentWorkflow({write:echo,review:pass,consume:s=>s,options:{onOpenQuestions:'invalid'}}),/workflow option/)
})
test('document protection uses the same fence boundaries as auditing and style selection',async()=>{
 const code='```markdown\r\n```not-a-close\r\n## Example\r\nDo not edit\r\n   ````\t\r\n'
 const text=code+'Editable prose.'
 const result=await createDocumentWorkflow({write:async r=>({...await echo(r),strings:Object.fromEntries(r.input.slots.map(id=>[id,'Changed.']))}),review:pass,consume:s=>s})({task:'Edit prose',text,format:'markdown'})
 assert.equal(result.text,code+'Changed.')
})
