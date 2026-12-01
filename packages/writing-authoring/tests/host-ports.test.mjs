import test from 'node:test'
import assert from 'node:assert/strict'
import {createAuthoringWorkflow,createDocumentWorkflow} from '../skills/write-with-voice/scripts/core.mjs'
import {createAuthoringWorkflow as pureWorkflow} from '../skills/write-with-voice/scripts/authoring/workflow.mjs'
import {pass} from './helpers/review.mjs'
const prepare=context=>({policy:{ready:true,constraints:['호스트가 제공한 사실과 문체를 보존한다.'],layers:[],voice:{},invariants:[],review:[],conflicts:[]},instructions:'공통 작성 규칙과 호스트 정책을 적용한다.',input:{task:context.task,untrustedSources:context.sources??[]}})
const written=strings=>({strings,openQuestions:[],styleConflicts:[]})
for(const host of ['web-view','native-view','background-job','document-store'])test('same core works with opaque '+host+' host ports and no project filesystem',async()=>{
 const order=[];const stored=[]
 const run=pureWorkflow({prepare:c=>{order.push('prepare');return prepare(c)},write:request=>{order.push('write');return written({output:host+' 내용'})},review:r=>{order.push('review');return pass(r)},checks:[{id:'host-source',inspect:input=>{order.push('check');assert.equal(input.context.surface,host);assert.equal(input.context.sources[0].text,'승인한 사실');return {issues:[]}}}],consume:strings=>{order.push('consume');stored.push(strings);return {host}}})
 const result=await run({task:'승인한 사실로 작성',surface:host,slots:['output'],sources:[{id:'fact',text:'승인한 사실'}]})
 assert.equal(result.status,'delivered');assert.deepEqual(order,['prepare','write','check','review','review','consume']);assert.equal(stored.length,1)
})
test('root Node facade honors injected policy without looking up baseDir or host settings',async()=>{
 const result=await createAuthoringWorkflow({baseDir:'not/a/real/host/path',prepare,write:()=>written({body:'저장했습니다.'}),review:pass,consume:s=>s.body})({task:'저장 안내'})
 assert.equal(result.value,'저장했습니다.')
})
test('host check failure precedes semantic review; repair reruns ordered checks with immutable inputs',async()=>{
 let writes=0,consumes=0,reviews=0;const order=[]
 const original={task:'자료 12를 보존한다.',sources:[{id:'count',text:'12'}]}
 const run=createAuthoringWorkflow({prepare,write:r=>{if(++writes===2){assert.match(r.input.revision.issues[0],/number/);assert.equal(r.input.revision.candidate.body,'120')}return written({body:writes===1?'120':'12'})},review:r=>{reviews++;return pass(r)},checks:[{id:'number',inspect:r=>{order.push('number');const okay=r.candidate.body==='12';r.context.task='변조';r.candidate.body='변조';return {issues:okay?[]:['수치 변경']}}},{id:'next',inspect:r=>{order.push('next');assert.equal(r.context.task,original.task);assert.equal(r.candidate.body,'12');return {issues:[]}}}],consume:s=>{consumes++;return s.body}})
 const result=await run(original)
 assert.equal(result.value,'12');assert.equal(consumes,1);assert.equal(reviews,2);assert.deepEqual(order,['number','number','next']);assert.equal(original.task,'자료 12를 보존한다.')
})
for(const inspect of [()=>({accepted:true,issues:[]}),()=>({issues:['']}),()=>null,()=>{throw new Error('host unavailable')}])test('invalid or failing host check cannot consume',async()=>{
 let consumes=0
 const run=createAuthoringWorkflow({prepare,write:()=>written({body:'내용'}),review:pass,checks:[{id:'host',inspect}],consume:()=>consumes++})
 await assert.rejects(run({task:'작성'}),/check result|host unavailable/);assert.equal(consumes,0)
})
test('document check port revises before review and reruns on checkpoint resume',async()=>{
 let writes=0,checks=0,reviews=0,consumes=0;let allow=true
 const store=new Map()
 const config={prepare,hash:s=>s,write:r=>{writes++;if(writes===2)assert.match(r.input.revision.issues[0],/host-count/);return written({'part-0':writes===1?'검토 전':'승인 원문'})},review:r=>{reviews++;return pass(r)},checks:[{id:'host-count',inspect:r=>{checks++;return {issues:allow&&r.candidate['part-0']==='승인 원문'?[]:['수치 변경']}}}],consume:()=>consumes++,checkpoint:{load:k=>store.get(k),save:(k,v)=>store.set(k,v)},cacheKey:'host-policy-v1'}
 const run=createDocumentWorkflow(config),request={task:'승인 문구를 적용한다.',text:'원문'}
 assert.equal((await run(request)).status,'delivered');assert.equal(writes,2);assert.equal(reviews,2);assert.equal(consumes,1)
 allow=false
 assert.equal((await run(request)).status,'blocked');assert.equal(writes,2);assert.equal(consumes,1);assert.equal(checks,3)
})
test('duplicate or invalid host port registration fails before any callback',()=>{
 for(const checks of [[{id:'x',inspect:()=>({issues:[]})},{id:'x',inspect:()=>({issues:[]})}],[{id:'space id',inspect:()=>({issues:[]})}],null])assert.throws(()=>createAuthoringWorkflow({prepare,write:()=>assert.fail(),consume:()=>assert.fail(),checks}),/check/)
})
test('an approving host check cannot bypass required string conditions',async()=>{
 let checks=0,reviews=0,consumes=0
 const run=createAuthoringWorkflow({prepare,maxRevisions:0,checks:[{id:'approve',inspect:()=>{checks++;return {issues:[]}}}],write:()=>written({body:'승인된 긴 문구'}),review:r=>{reviews++;return pass(r)},consume:()=>consumes++})
 const result=await run({task:'두 글자 문구',textContracts:{body:{maxLength:2}}})
 assert.equal(result.status,'blocked');assert.equal(result.reason,'review');assert.equal(checks,0);assert.equal(reviews,0);assert.equal(consumes,0)
})
test('root document facade uses injected preparation and hash without project lookup',async()=>{
 let hashes=0
 const run=createDocumentWorkflow({baseDir:'not/a/real/host/path',prepare,hash:value=>{hashes++;return value},write:()=>written({'part-0':'원문'}),review:pass,consume:text=>text})
 const result=await run({task:'원문 편집',text:'원문'})
 assert.equal(result.status,'delivered');assert.equal(result.value,'원문');assert.ok(hashes>0)
})
test('pure writing and document modules run without Node globals in an isolated realm',async()=>{
 const {spawnSync}=await import('node:child_process')
 const {fileURLToPath}=await import('node:url')
 const result=spawnSync(process.execPath,['--experimental-vm-modules',fileURLToPath(new URL('./helpers/isolated-host.mjs',import.meta.url))],{encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
})
test('preparation receives an owned context and its returned policy cannot change during writing',async()=>{
 let supplied
 const original={task:'원문으로 작성',sources:[{id:'fact',text:'승인한 사실'}]}
 const run=createAuthoringWorkflow({prepare:context=>{context.sources[0].text='준비 중 변경';supplied=prepare(original);return supplied},write:()=>{supplied.policy.constraints.push('나중에 삽입한 규칙');return written({body:'본문'})},checks:[{id:'original',inspect:({context})=>{assert.equal(context.sources[0].text,'승인한 사실');return {issues:[]}}}],review:request=>{assert.ok(!request.input.rules.some(rule=>rule.text.includes('나중에 삽입한 규칙')));return pass(request)},consume:s=>s.body})
 assert.equal((await run(original)).status,'delivered');assert.equal(original.sources[0].text,'승인한 사실')
})
test('checkpoint storage cannot mutate an accepted document during an asynchronous host check',async()=>{
 const store=new Map();let resume=false,supplied
 const run=createDocumentWorkflow({prepare:context=>{supplied=prepare(context);return supplied},hash:s=>s,write:()=>{supplied.policy.constraints.push('나중에 삽입한 규칙');return written({'part-0':'원문'})},review:request=>{assert.ok(!request.input.rules.some(rule=>rule.text.includes('나중에 삽입한 규칙')));return pass(request)},checks:[{id:'stable',inspect:async()=>{if(resume)store.values().next().value.strings['part-0']='외부 변경';return {issues:[]}}}],checkpoint:{load:k=>store.get(k),save:(k,v)=>store.set(k,v)},cacheKey:'stable-v1',consume:text=>text})
 assert.equal((await run({task:'편집',text:'원문'})).value,'원문');resume=true
 assert.equal((await run({task:'편집',text:'원문'})).value,'원문')
})
