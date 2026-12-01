import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {createCodexTransport} from './model-codex.mjs'
import {replayModel} from './model-replay.mjs'
const installed=path.resolve(process.env.WRITING_INSTALLED_ROOT),out=path.resolve(process.argv[2])
if(existsSync(out))throw new Error('Use a new evidence directory')
mkdirSync(out,{recursive:true})
const {createDocumentWorkflow}=await import(pathToFileURL(path.join(installed,'skills/write-with-voice/scripts/core.mjs')))
const generate=process.env.WRITING_REPLAY_DIRECTORY?replayModel(path.resolve(process.env.WRITING_REPLAY_DIRECTORY)):createCodexTransport({directory:path.join(out,'calls'),timeoutMs:600000})
const text='# 설치 안내\n\n담당자가 설정합니다. 사용자는 본인 확인을 진행합니다. 추가 비용은 확인 중입니다. JavaScript 코드를 작성할 필요는 없습니다.\n\n```js\nconst count = 12\n```\n'
const task='설치 안내를 윤문한다. 담당 역할과 사용자의 행동, 비용 확인 상태를 보존하고 요청하지 않은 설명을 삭제한다.'
const records=new Map();let consumes=0,calls=0
const run=createDocumentWorkflow({maxRevisions:3,write:r=>{calls++;return generate(r)},review:r=>{calls++;return generate(r)},checkpoint:{load:k=>records.get(k),save:(k,v)=>{records.set(k,v);writeFileSync(path.join(out,k+'.json'),JSON.stringify(v,null,2))}},cacheKey:'document-evidence-0.9.0',consume:text=>{consumes++;writeFileSync(path.join(out,'final.md'),text);return text}})
writeFileSync(path.join(out,'input.json'),JSON.stringify({task,text},null,2))
const result=await run({task,text,format:'markdown'})
assert.equal(result.status,'delivered');assert.equal(consumes,1)
assert.ok(result.text.includes('const count = 12'));assert.ok(!result.text.includes('JavaScript'))
assert.match(result.text,/담당자/);assert.match(result.text,/본인 확인/);assert.match(result.text,/비용.*확인/)
const callCount=calls
const resumed=await run({task,text,format:'markdown'})
assert.equal(calls,callCount);assert.ok(resumed.groups.every(g=>g.cacheHit));assert.equal(consumes,2)
writeFileSync(path.join(out,'summary.json'),JSON.stringify({mode:process.env.WRITING_REPLAY_DIRECTORY?'exact-request-replay':'live',status:result.status,calls,initialConsumes:1,resumeConsumes:1,resumeCalls:0,groups:result.groups,preserved:['role','identity check','unconfirmed cost','code fence'],removed:'unrequested JavaScript explanation'},null,2))
console.log(JSON.stringify({status:result.status,calls,resumeCalls:0}))
