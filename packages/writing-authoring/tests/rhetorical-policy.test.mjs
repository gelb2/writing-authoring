import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {prepareAuthoring,buildAuthoringPrompt,createAuthoringWorkflow} from '../skills/write-with-voice/scripts/core.mjs'
const reference=readFileSync(new URL('../skills/write-with-voice/references/rhetorical-antipatterns.md',import.meta.url),'utf8')
const ids=[...reference.matchAll(/^\| ([a-z_]+) \|/gm)].map(m=>m[1])
test('all canonical semantic rules reach modern and legacy authoring before generation',()=>{
 assert.equal(new Set(ids).size,14)
 const prepared=prepareAuthoring({task:'카드 문구 작성',surface:'web',intent:'draft'})
 const layers=prepared.policy.constraints
 assert.ok(layers.includes(reference),'canonical reference missing from default policy')
 const rendered=JSON.parse(prepared.instructions.split('문체 정책 데이터:\n')[1].split('\n\n')[0])
 assert.ok(prepared.instructions.includes(reference))
 const legacy=buildAuthoringPrompt({task:'원고 작성',sources:[{id:'fact',text:'센서를 추가했다.'}]})
 assert.ok(legacy.messages[0].content.includes(reference))
 assert.ok(!legacy.messages[1].content.includes(reference),'rules must not become source facts')
})
test('project voice and source scope survive policy assembly; consumer receives only chosen strings',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'rhetorical-policy-'))
 const source='일부 지점에 센서를 추가해 탐지 범위를 넓혔다.'
 const voice='제품 안내는 해요체로 쓴다. 버튼은 짧은 동사로 쓴다.'
 writeFileSync(path.join(dir,'voice.md'),voice)
 try{
  let writes=0,consumes=0
  const run=createAuthoringWorkflow({review:reviewPass,baseDir:dir,write:async request=>{
   writes++;for(const id of ids)assert.ok(request.instructions.includes(id))
   assert.ok(request.instructions.includes(voice))
   assert.ok(JSON.stringify(request.input).includes(source))
   return {strings:{body:'일부 지점에 센서를 추가해 탐지 범위를 넓혔어요.'},styleConflicts:[],openQuestions:[]}
  },consume:strings=>{consumes++;assert.deepEqual(Object.keys(strings),['body']);assert.ok(!ids.some(id=>strings.body.includes(id)));return strings.body}})
  const result=await run({task:'제품 변경 안내',sources:[{id:'fact',text:source}],styleSources:[{kind:'document',path:'voice.md'}]})
  assert.equal(result.status,'delivered');assert.equal(writes,1);assert.equal(consumes,1)
  assert.equal(readFileSync(path.join(dir,'voice.md'),'utf8'),voice)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
