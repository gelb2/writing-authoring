import {pass as reviewPass,fail as reviewFail} from './helpers/review.mjs'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createAuthoringWorkflow as actual} from '../skills/write-with-voice/scripts/core.mjs'
import {createAuthoringWorkflow as actualPure} from '../skills/write-with-voice/scripts/authoring/workflow.mjs'

const createAuthoringWorkflow=config=>actual({review:reviewPass,...config})
const pure=config=>actualPure({review:reviewPass,...config})

test('project voice reaches the writer before final strings reach the consumer',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'writing-workflow-'))
 try {
  writeFileSync(path.join(dir,'voice.md'),'제품 안내는 해요체로 쓴다. 실제 동작만 설명한다.')
  const order=[]
  const run=createAuthoringWorkflow({baseDir:dir,write:async ({instructions,input,outputSchema})=>{
   order.push('write');assert.match(instructions,/해요체/);assert.match(instructions,/삭제/);assert.deepEqual(input.slots,['title','button']);assert.deepEqual(outputSchema.properties.strings.required,['title','button'])
   return {strings:{title:'메모가 없어요',button:'메모 쓰기'},styleConflicts:[],openQuestions:[]}
  },consume:async strings=>{order.push('consume');assert.deepEqual(Object.keys(strings),['title','button']);assert.ok(Object.isFrozen(strings));return `<h1>${strings.title}</h1><button>${strings.button}</button>`}})
  const r=await run({task:'메모 빈 화면 만들기',styleSources:[{kind:'document',path:'voice.md'}],slots:['title','button']})
  assert.equal(r.status,'delivered');assert.equal(r.value,'<h1>메모가 없어요</h1><button>메모 쓰기</button>');assert.deepEqual(order,['write','consume'])
 }finally{rmSync(dir,{recursive:true,force:true})}
})
for(const result of [{strings:{body:'초안'},styleConflicts:[],openQuestions:['날짜 확인 필요']},{strings:{other:'텍스트'},styleConflicts:[],openQuestions:[]},{strings:{body:3},styleConflicts:[],openQuestions:[]},{strings:{body:'본문'},styleConflicts:[],openQuestions:[],notes:'내부 설명'}])test('incomplete or malformed result never reaches consumer '+JSON.stringify(result),async()=>{
 let consumed=false;const run=createAuthoringWorkflow({options:{onOpenQuestions:'block'},write:async()=>result,consume:()=>{consumed=true}})
 try{const r=await run({task:'원고 작성'});assert.equal(r.status,'blocked')}catch(e){assert.match(e.message,/Invalid authoring|slots/)}
 assert.equal(consumed,false)
})
test('style conflicts prevent both generation and delivery',async()=>{
 let calls=0;const run=pure({prepare:()=>({policy:{ready:false,conflicts:['tone']}}),write:()=>calls++,consume:()=>calls++})
 assert.equal((await run({task:'작성'})).reason,'style-conflict');assert.equal(calls,0)
})
test('missing template variable and review-only request prevent consumption',async()=>{
 let calls=0;const run=createAuthoringWorkflow({write:async()=>({strings:{body:'안녕하세요'},styleConflicts:[],openQuestions:[]}),consume:()=>calls++})
 await assert.rejects(run({task:'인사 작성',requiredTokens:{body:['{name}']}}),/Missing required/)
 await assert.rejects(run({task:'검토만',intent:'review'}),/Review-only/);assert.equal(calls,0)
})
test('consumer failures propagate without duplicate delivery',async()=>{
 let calls=0;const run=createAuthoringWorkflow({write:async()=>({strings:{body:'내용'},styleConflicts:[],openQuestions:[]}),consume:()=>{calls++;throw new Error('disk full')}})
 await assert.rejects(run({task:'원고 작성'}),/disk full/);assert.equal(calls,1)
})
test('writer cannot mutate the requested slot or token contract',async()=>{
 let consumed=false;const run=createAuthoringWorkflow({write:async request=>{request.input.slots[0]='other';request.input.requiredTokens.body.length=0;return {strings:{body:'빠진 변수'},styleConflicts:[],openQuestions:[]}},consume:()=>{consumed=true}})
 await assert.rejects(run({task:'작성',requiredTokens:{body:['{name}']}}),/Missing required/);assert.equal(consumed,false)
})

test('default continues with separated questions; saved strict option blocks; explicit override wins',async()=>{
 const {saveSettings}=await import('../skills/write-with-voice/scripts/adapters/workflow-settings.mjs')
 const dir=mkdtempSync(path.join(tmpdir(),'writing-settings-'))
 let calls=0
 const setup={baseDir:dir,write:async()=>({strings:{body:'교육을 4회 진행했습니다.'},styleConflicts:[],openQuestions:['교육 방식 미상']}),consume:s=>{calls++;return s.body}}
 try{
  const first=await createAuthoringWorkflow(setup)({task:'보고 작성'})
  assert.equal(first.status,'delivered');assert.equal(calls,1);assert.deepEqual(first.openQuestions,['교육 방식 미상'])
  saveSettings(dir,{onOpenQuestions:'block'})
  assert.equal((await createAuthoringWorkflow(setup)({task:'작성'})).status,'blocked');assert.equal(calls,1)
  assert.equal((await createAuthoringWorkflow({...setup,options:{onOpenQuestions:'continue'}})({task:'작성'})).status,'delivered');assert.equal(calls,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
test('structured conflict falls back only disputed voice keys',async()=>{
 const {compilePolicy}=await import('../skills/write-with-voice/scripts/core/policy.mjs')
 const baseline={schemaVersion:1,id:'package',priority:0,instructions:[],voice:{tone:'plain'}}
 const styles=[{schemaVersion:1,id:'a',priority:50,instructions:[],voice:{tone:'formal',length:'short'}},{schemaVersion:1,id:'b',priority:50,instructions:[],voice:{tone:'casual'}}]
 const result=compilePolicy({task:'작성',conflictPolicy:'package-default'},baseline,styles)
 assert.equal(result.ready,true);assert.deepEqual(result.voice,{tone:'plain',length:'short'});assert.equal(result.conflicts.length,1)
 assert.equal(compilePolicy({task:'작성'},baseline,styles).ready,false)
 assert.deepEqual(compilePolicy({task:'작성',conflictPolicy:'package-default',voice:{tone:'user'}},baseline,styles).voice,{tone:'user',length:'short'})
})
test('installer saves defaults once and configure changes them without touching host instructions',async()=>{
 const {spawnSync}=await import('node:child_process')
 const {readSettings,configName}=await import('../skills/write-with-voice/scripts/adapters/workflow-settings.mjs')
 const {readFileSync,symlinkSync}=await import('node:fs')
 const dir=mkdtempSync(path.join(tmpdir(),'writing-install-options-'))
 const cli=fileURLToPath(new URL('../bin/cli.mjs',import.meta.url))
 const run=(...args)=>spawnSync(process.execPath,[cli,...args,'--target',dir],{encoding:'utf8'})
 try{
  writeFileSync(path.join(dir,'AGENTS.md'),'existing instructions')
  assert.equal(run('install','--client','codex').status,0)
  assert.deepEqual(readSettings(dir),{onStyleConflict:'package-default',onOpenQuestions:'continue'})
  assert.equal(run('configure','--on-question','block').status,0)
  assert.equal(run('install','--client','claude').status,0);assert.equal(readSettings(dir).onOpenQuestions,'block')
  assert.equal(run('configure','--on-question','unknown').status,2);assert.equal(readSettings(dir).onOpenQuestions,'block')
  assert.equal(run('uninstall','--client','codex').status,0);assert.equal(readSettings(dir).onOpenQuestions,'block')
  assert.equal(readFileSync(path.join(dir,'AGENTS.md'),'utf8'),'existing instructions')
  rmSync(path.join(dir,configName));symlinkSync('missing',path.join(dir,configName))
  assert.equal(run('configure').status,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('free prose conflicts block only under the selected style policy',async()=>{
 let calls=0
 const setup={write:async({instructions})=>{assert.match(instructions,/자유 서술/);return {strings:{body:'본문'},styleConflicts:['동일 우선순위의 어조 지침 충돌'],openQuestions:[]}},consume:()=>calls++}
 assert.equal((await createAuthoringWorkflow(setup)({task:'작성'})).status,'delivered')
 assert.equal((await createAuthoringWorkflow({...setup,options:{onStyleConflict:'block'}})({task:'작성'})).reason,'style-conflict')
 assert.equal(calls,1)
})

test('malformed saved settings never silently become continue or get overwritten',async()=>{
 const {readFileSync}=await import('node:fs')
 const {readSettings,saveSettings,configName}=await import('../skills/write-with-voice/scripts/adapters/workflow-settings.mjs')
 const dir=mkdtempSync(path.join(tmpdir(),'writing-invalid-settings-'))
 try{
  for(const data of [null,[],{schemaVersion:1,owner:'writing-authoring-kit'}, {schemaVersion:1,owner:'writing-authoring-kit',option:{onOpenQuestions:'block'}},{schemaVersion:1,owner:'writing-authoring-kit',options:{},extra:true}]){
   const before=JSON.stringify(data);writeFileSync(path.join(dir,configName),before)
   assert.throws(()=>readSettings(dir),/configuration/)
   assert.throws(()=>saveSettings(dir,{}),/configuration/)
   assert.throws(()=>createAuthoringWorkflow({baseDir:dir,write:()=>assert.fail('writer must not run'),consume:()=>assert.fail('consumer must not run')}),/configuration/)
   assert.equal(readFileSync(path.join(dir,configName),'utf8'),before)
  }
  writeFileSync(path.join(dir,configName),JSON.stringify({schemaVersion:1,owner:'writing-authoring-kit',options:{onOpenQuestions:'block'}}))
  assert.deepEqual(readSettings(dir),{onStyleConflict:'package-default',onOpenQuestions:'block'})
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('a workflow keeps settings and relative styles in the project selected at construction',async()=>{
 const {mkdirSync}=await import('node:fs')
 const {saveSettings}=await import('../skills/write-with-voice/scripts/adapters/workflow-settings.mjs')
 const initial=process.cwd(),dir=mkdtempSync(path.join(tmpdir(),'writing-project-root-'))
 try{
  for(const name of ['a','b']){mkdirSync(path.join(dir,name));writeFileSync(path.join(dir,name,'voice.md'),`VOICE_${name}`)}
  saveSettings(path.join(dir,'a'),{onOpenQuestions:'block'})
  saveSettings(path.join(dir,'b'),{onOpenQuestions:'continue'})
  process.chdir(dir)
  const setup={write:async({instructions})=>{assert.ok(instructions.includes('VOICE_a'));assert.ok(!instructions.includes('VOICE_b'));return {strings:{body:'본문'},styleConflicts:[],openQuestions:['확인 필요']}},consume:()=>assert.fail('saved block must prevent consumption')}
  const relative=createAuthoringWorkflow({...setup,baseDir:'a'})
  process.chdir(path.join(dir,'a'))
  const implicit=createAuthoringWorkflow(setup)
  process.chdir(path.join(dir,'b'))
  for(const run of [relative,implicit])assert.equal((await run({task:'작성',styleSources:[{kind:'document',path:'voice.md'}]})).reason,'open-questions')
 }finally{process.chdir(initial);rmSync(dir,{recursive:true,force:true})}
})
