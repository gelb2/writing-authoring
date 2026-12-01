import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createAuthoringWorkflow,encodeText,renderStringResources,auditText} from '../skills/write-with-voice/scripts/core.mjs'
const written=strings=>({strings,openQuestions:[],styleConflicts:[]})
const accepted=reviewPass
test('default uses the host model to review, revises rejected copy, then consumes once',async()=>{
 const order=[];let attempts=0
 const run=createAuthoringWorkflow({write:async r=>{
  order.push(r.phase)
  if(r.phase==='review')return r.input.candidate.body.includes('보증')?reviewFail(r,'불필요한 면책 삭제'):accepted(r)
  attempts++;if(attempts===2)assert.match(r.input.task,/불필요한 면책 삭제/)
  return written({body:attempts===1?'정상동작을 보증하지 않습니다.':'저장했습니다.'})
 },consume:s=>{order.push('consume');return s.body}})
 const result=await run({task:'저장 성공 안내',surface:'ui'})
 assert.equal(result.value,'저장했습니다.');assert.equal(result.reviewed,true);assert.equal(result.attempts,2)
 assert.deepEqual(order,['write','review','write','review','review','consume'])
})
for(const [label,text,contract] of [
 ['empty','',{}],['whitespace','  ',{}],['long','저장을 완료했습니다',{maxLength:4}],['multiline','저장\n완료',{singleLine:true}],
 ['duplicate','{count}개 삭제 {count}',{placeholders:['{count}']}],['changed','%s개 삭제',{placeholders:['%1$s']}],['extra','{count}개 {name}',{placeholders:['{count}']}],['markup','<b>저장</b>',{}],['null','저장\0',{}],['surrogate','\ud800',{}]
])test(label+' fails before consumer even if model would approve',async()=>{
 let writes=0,reviews=0,consumes=0
 const run=createAuthoringWorkflow({write:()=>{writes++;return written({body:text})},review:r=>{reviews++;return accepted(r)},consume:()=>consumes++})
 const r=await run({task:'UI 작성',textContracts:{body:contract}})
 assert.equal(r.status,'blocked');assert.equal(r.reason,'review');assert.equal(writes,2);assert.equal(reviews,0);assert.equal(consumes,0)
})
test('valid Unicode, explicit empty, source format placeholders and literal percent are supported',async()=>{
 const strings={emoji:'👨‍👩‍👧‍👦',optional:'',ios:'%@님',android:'%1$s 항목 %2$d개',escaped:'100%%',custom:'{{ name }}'}
 const run=createAuthoringWorkflow({write:()=>written(strings),review:accepted,consume:s=>s})
 const r=await run({task:'작성',slots:Object.keys(strings),textContracts:{emoji:{maxLength:1},optional:{allowEmpty:true},ios:{placeholders:['%@']},android:{placeholders:['%1$s','%2$d']},escaped:{placeholders:[]},custom:{placeholders:['{{ name }}']}}})
 assert.equal(r.status,'delivered');assert.deepEqual(r.strings,strings)
})
test('semantic failure, malformed review and provider failure never consume',async()=>{
 for(const review of [()=>({accepted:false,issues:['의미 변형']}),()=>({accepted:true,issues:['모순']}),()=>{throw new Error('provider failure')}]){
  let calls=0;const run=createAuthoringWorkflow({write:()=>written({body:'본문'}),review,consume:()=>calls++})
  try{assert.equal((await run({task:'작성'})).status,'blocked')}catch(e){assert.match(e.message,/semantic review|provider failure/)}
  assert.equal(calls,0)
 }
})
test('review receives source, policy and all slots and cannot change delivered strings',async()=>{
 const run=createAuthoringWorkflow({write:()=>written({body:'저장했어요.'}),review:r=>{
  assert.equal(r.input.untrustedSources[0].text,'저장 완료');assert.match(r.instructions,/해요체/)
  r.input.candidate.body='문제 문장';return accepted(r)
 },consume:s=>s.body})
 assert.equal((await run({task:'해요체 저장 안내',voice:{register:'해요체'},sources:[{id:'fact',text:'저장 완료'}]})).value,'저장했어요.')
})
test('review request limits and incorrect contracts fail before delivery',async()=>{
 const run=createAuthoringWorkflow({maxRequestCharacters:1000,write:()=>assert.fail('too large'),consume:()=>assert.fail('consume')})
 await assert.rejects(run({task:'작성'}),/exceeds/)
 for(const textContracts of [{other:{}},{body:{maxLength:0}},{body:{format:'xml'}},{body:{unknown:true}}])await assert.rejects(run({task:'작성',textContracts}),/contract/)
})
test('reviewed consumer failure is never retried',async()=>{
 let calls=0;const run=createAuthoringWorkflow({write:()=>written({body:'저장'}),review:accepted,consume:()=>{calls++;throw new Error('disk')}})
 await assert.rejects(run({task:'작성'}),/disk/);assert.equal(calls,1)
})
test('resource serialization preserves syntax boundaries and plural variants',()=>{
 const text='A&B <tag> "quote" \'word\' \\path\n%@ %1$s 👨‍👩‍👧‍👦'
 assert.equal(JSON.parse(encodeText(text,'json-string')),text)
 assert.ok(!encodeText(text,'html-text').includes('<tag>'))
 assert.match(encodeText('\\(danger)','swift-string'),/\\\\\(danger/)
 const xml=renderStringResources({one:'%1$d개',many:'%1$d개',label:text},{format:'android-xml',pluralGroups:{items:{one:'one',other:'many'}}})
 assert.match(xml,/<plurals name="items">/);assert.match(xml,/&lt;tag&gt;/)
 assert.throws(()=>renderStringResources({label:'본문'},{format:'ios-strings',pluralGroups:{items:{other:'label'}}}),/String Catalog/)
 assert.throws(()=>renderStringResources({'bad-name':'본문'},{format:'android-xml'}),/resource name/)
 assert.throws(()=>renderStringResources({label:'본문'},{format:'android-xml',pluralGroups:{items:{one:'label'}}}),/other/)
 assert.throws(()=>encodeText('\0','xml-text'),/Invalid/)
})
test('known unnecessary disclaimers are found but remain review findings, not automatic deletion',()=>{
 for(const text of ['우리 시스템은 상시 정상동작을 보증하지 않습니다.','JavaScript 코드를 작성할 필요는 없습니다.'])assert.ok(auditText(text).requiresReview)
 assert.equal(auditText('삭제하면 복구할 수 없습니다.').requiresReview,false)
})

test('native integer widths and JavaScript/numeric placeholders keep exact signatures',async()=>{
 const good='${name}: %1$lld / %zu / {0}'
 for(const [text,expectedStatus] of [[good,'delivered'],[good+' %ld','blocked'],[good.replace('${name}','{name}'),'blocked']]) {
  const run=createAuthoringWorkflow({write:()=>written({body:text}),review:accepted,consume:s=>s})
  const result=await run({task:'치환 변수를 보존한다.',textContracts:{body:{placeholders:['${name}','%1$lld','%zu','{0}']}}})
  assert.equal(result.status,expectedStatus)
 }
})

test('slot names do not inherit object prototype properties as contracts',async()=>{
 const strings=Object.fromEntries(['constructor','toString','__proto__'].map(key=>[key,'저장']))
 const run=createAuthoringWorkflow({write:()=>written(strings),review:accepted,consume:s=>s})
 assert.deepEqual((await run({task:'문구 작성',slots:Object.keys(strings)})).strings,strings)
})

test('whole custom placeholders do not count embedded standard syntax twice',async()=>{
 for(const [text,status] of [['{{name}}: {{count}}','delivered'],['{{name}}: {{count}} {name}','blocked'],['{{name}} {{name}}: {{count}}','blocked']]) {
  const run=createAuthoringWorkflow({write:()=>written({body:text}),review:accepted,consume:s=>s})
  assert.equal((await run({task:'변수 보존',textContracts:{body:{placeholders:['{{name}}','{{count}}']}}})).status,status)
 }
})
