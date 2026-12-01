import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createCodexTransport} from '../model-codex.mjs'

const progress='{"type":"notice","text":"단계 확인"}\n'
const completed='{"type":"turn.completed","usage":{"input_tokens":3,"output_tokens":2}}\n'
const diagnostics='실패 진단\n'
function processFixture(mode) {
 const launches=[],kills=[]
 return {launches,kills,spawnProcess(command,args,options) {
  launches.push({command,args,options})
  const child=new EventEmitter()
  child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.stdin=new EventEmitter()
  child.kill=signal=>{kills.push(signal);child.emit('close',null);return true}
  child.stdin.end=()=>queueMicrotask(()=>{
   try {
    const bytes=Buffer.from(progress),split=bytes.indexOf(Buffer.from('단'))+1
    child.stdout.emit('data',bytes.subarray(0,split));child.stdout.emit('data',bytes.subarray(split))
    child.stderr.emit('data',Buffer.from(diagnostics))
    if(mode==='timeout')return
    if(mode==='failure'){child.emit('close',1);return}
    fs.writeFileSync(args[args.indexOf('--output-last-message')+1],'{"ok":true}')
    child.stdout.emit('data',Buffer.from(completed));child.emit('close',0)
   } catch(error){child.emit('error',error)}
  })
  return child
 }}
}
const request={instructions:'JSON fixture only',input:{},outputSchema:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false}}
for(const mode of ['success','failure','timeout'])test('text-only transport preserves '+mode+' evidence',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'writing-transport-test-')),fixture=processFixture(mode)
 try {
  const generate=createCodexTransport({directory,model:'fixture-model',timeoutMs:mode==='timeout'?25:5000,spawnProcess:fixture.spawnProcess})
  if(mode==='success')assert.deepEqual(await generate(request),{ok:true})
  else await assert.rejects(generate(request),mode==='timeout'?/timeout; 실패 진단/:/failed: 1; 실패 진단/)
  const {command,args,options}=fixture.launches[0]
  assert.equal(command,'codex');assert.deepEqual(options.stdio,['pipe','pipe','pipe'])
  assert.equal(args[args.indexOf('--sandbox')+1],'read-only')
  assert.ok(args.includes('--ignore-user-config'));assert.ok(args.includes('--ephemeral'))
  assert.equal(args[args.indexOf('--enable')+1],'skip_host_skill_discovery')
  assert.deepEqual(args.flatMap((arg,i)=>arg==='--disable'?[args[i+1]]:[]),['apps','plugins','shell_tool','multi_agent'])
  assert.equal(fs.readFileSync(path.join(directory,'0001-events.jsonl'),'utf8'),progress+(mode==='success'?completed:''))
  assert.equal(fs.readFileSync(path.join(directory,'0001-stderr.log'),'utf8'),diagnostics)
  assert.deepEqual(fixture.kills,mode==='timeout'?['SIGTERM']:[])
  const receiptFile=path.join(directory,'0001-receipt.json')
  if(mode==='success'){
   const receipt=JSON.parse(fs.readFileSync(receiptFile,'utf8'))
   assert.equal(receipt.model,'fixture-model');assert.deepEqual(receipt.usage,{input_tokens:3,output_tokens:2})
   assert.equal(receipt.requestHash,createHash('sha256').update(JSON.stringify(request)).digest('hex'))
   assert.equal(receipt.responseHash,createHash('sha256').update('{"ok":true}').digest('hex'))
  }else{assert.equal(fs.existsSync(receiptFile),false);assert.equal(fs.existsSync(path.join(directory,'0001-response.json')),false)}
 }finally{fs.rmSync(directory,{recursive:true,force:true})}
})
