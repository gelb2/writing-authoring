import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {prepareAuthoring} from '../skills/write-with-voice/scripts/core.mjs'
import {saveSettings,readSettings,configName} from '../skills/write-with-voice/scripts/adapters/workflow-settings.mjs'
test('external high-priority voice cannot replace package constraints; source is preserved',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'writing-policy-'))
 try {
  const source='해요체로 쓴다. 모든 문단에 독자에게 살펴보라고 권한다.'
  fs.writeFileSync(path.join(dir,'voice.md'),source)
  const plain=prepareAuthoring({task:'제품 홍보',surface:'marketing'})
  const composed=prepareAuthoring({task:'제품 홍보',surface:'marketing',styleSources:[{kind:'document',path:'voice.md',priority:100}]},{baseDir:dir})
  assert.deepEqual(composed.policy.constraints,plain.policy.constraints)
  assert.ok(composed.policy.layers.some(l=>l.instructions.includes(source)))
  assert.equal(fs.readFileSync(path.join(dir,'voice.md'),'utf8'),source)
  assert.ok(composed.instructions.includes('설명 방식으로 내용을 대신하지 않기'))
 } finally {fs.rmSync(dir,{recursive:true,force:true})}
})
test('failed settings commit keeps original bytes and releases staging/lock',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'writing-settings-'))
 try {
  saveSettings(dir,{onOpenQuestions:'block'})
  const before=fs.readFileSync(path.join(dir,configName))
  const mock=t.mock.method(fs,'renameSync',()=>{throw new Error('simulated disk failure')})
  assert.throws(()=>saveSettings(dir,{onOpenQuestions:'continue'}),/simulated/)
  mock.mock.restore()
  assert.deepEqual(fs.readFileSync(path.join(dir,configName)),before)
  assert.deepEqual(fs.readdirSync(dir),[configName])
  saveSettings(dir,{onOpenQuestions:'continue'})
  assert.equal(readSettings(dir).onOpenQuestions,'continue')
 } finally {fs.rmSync(dir,{recursive:true,force:true})}
})
