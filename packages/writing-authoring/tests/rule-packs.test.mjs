import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {inspectText,matchesPath,validateRulePack} from '../skills/write-with-voice/scripts/core/rule-packs.mjs'
import {createAuthoringWorkflow,prepareAuthoring,auditText} from '../skills/write-with-voice/scripts/core.mjs'
import {pass} from './helpers/review.mjs'

const folder=new URL('../skills/write-with-voice/references/packs/',import.meta.url)
const load=id=>validateRulePack(JSON.parse(readFileSync(new URL(id+'.json',folder),'utf8')))
const cli=fileURLToPath(new URL('../bin/cli.mjs',import.meta.url))
// The machine's own Git settings must not change the result.
const env={...process.env,GIT_CONFIG_GLOBAL:path.join(tmpdir(),'writing-no-global-config'),GIT_CONFIG_NOSYSTEM:'1'}
const run=(cwd,...args)=>spawnSync(process.execPath,[cli,...args],{cwd,env,encoding:'utf8'})
const git=(cwd,...args)=>{const result=spawnSync('git',args,{cwd,env,encoding:'utf8'});assert.equal(result.status,0,result.stderr);return result.stdout}
function project(t,check) {
  const root=mkdtempSync(path.join(tmpdir(),'writing-rules-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  git(root,'init','-q');git(root,'config','core.autocrlf','false')
  writeFileSync(path.join(root,'.writing-authoring.json'),JSON.stringify({check}))
  return root
}

const rejected={
  publication:['관리자 검수를 거쳐 게시합니다.','게시 승인 상태를 확인합니다.','자동 게시는 하지 않습니다.','검수 상태는 관리자 페이지에서 확인합니다.','원문 URL을 저장한 뒤 공개합니다.','향후 챗봇에 반영할 예정입니다.','이 글은 그 자체로 공약 이행을 뜻하지 않습니다.','수집과 게시 절차를 따릅니다.'],
  'plain-korean':['작성자가 세운 계획은 세 가지였다.','점프 입력이 씹혔다.','아이템이 안 사졌다.','세 저장 슬롯의 이동'],
  resume:['귀사에 기여하고자 합니다.','이 업무를 맡고 싶습니다.','입사 후 공통 기능을 이어가겠습니다.','매력을 느껴 지원하게 되었습니다.','향후 플랫폼을 넓히는 것이 목표입니다.'],
  'defensive-claims':['OS 전체 스크린샷은 아니다.','이 수치를 실제 FPS로 환산하지 않았다.','전체 통과로 판정하지 않는다.','HTTP200만으로 성공이라고 하지 않습니다.','총액 0원을 약속하지 않습니다.'],
  proposal:['이 경험을 바탕으로 기여하겠습니다.','분석 → 개발 → 테스트 → 배포 순으로 진행합니다.'],
  'plain-admin':['근거 사슬을 확인하세요.','snapshot을 복원합니다.']
}
for(const [id,sentences] of Object.entries(rejected))test(`${id} blocks sentences rejected in earlier projects`,()=>{
  for(const sentence of sentences)assert.ok(inspectText(sentence,[load(id)]).some(finding=>finding.severity==='block'),sentence)
})
test('necessary product text and completed work pass every built-in pack',()=>{
  const packs=readdirSync(folder).map(name=>load(name.replace('.json','')))
  assert.equal(packs.length,Object.keys(rejected).length)
  for(const sentence of ['메모를 저장했습니다.','삭제한 사진은 복구할 수 없습니다.','카메라 권한이 꺼져 있습니다. 브라우저 설정에서 카메라를 켜세요.','인증 요청을 공용 모듈로 옮기고 신버전 출시를 맡았습니다.','측정 대상은 오프스크린 처리 시간이었다.'])assert.deepEqual(inspectText(sentence,packs),[],sentence)
})
test('source checks read visible Korean text and keep line numbers',()=>{
  const source="// 관리자 승인 주석\nconst hash = load('/관리자')\nexport const A = () => <p>관리자 승인 후 공개</p>\nconst b = `값 ${hash}`\n"
  assert.deepEqual(inspectText(source,[load('publication'),load('plain-admin')],{path:'a.tsx'}).map(x=>[x.ruleId,x.line]),[['publication/admin-approval',3]])
})
test('prose checks join wrapped sentences, ignore quotes and read after an unclosed divider',()=>{
  const packs=[load('publication')]
  assert.equal(inspectText('첫 줄\n\n관리자\n승인 뒤 공개',packs)[0].line,3)
  assert.deepEqual(inspectText('> 관리자 승인\n\n```\n관리자 승인\n```',packs),[])
  assert.equal(inspectText('---\n관리자 승인',packs).length,1)
  assert.equal(inspectText('관리자 승인'.normalize('NFD'),packs).length,1)
  assert.equal(auditText('---\n새로운 지평을 열었다').findings.length,1)
})
test('path patterns treat route brackets literally',()=>{
  assert.ok(matchesPath('src/**/*.tsx','src/app/(site)/[slug]/page.tsx'))
  assert.ok(matchesPath('src/app/[slug]/*.tsx','src/app/[slug]/page.tsx'))
  assert.ok(!matchesPath('src/*.tsx','src/app/page.tsx'))
  assert.throws(()=>matchesPath('src/*.{ts,tsx}','src/a.ts'))
})
test('project packs, exceptions and staged content are applied through the CLI',t=>{
  const root=project(t,{packs:['./rules.json'],targets:[{files:['copy/**'],exclude:['copy/old/**'],packs:['publication']}],allow:[{rule:'publication/admin-approval',contains:'승인한 인용',reason:'직접 인용'}]})
  writeFileSync(path.join(root,'rules.json'),JSON.stringify({schemaVersion:1,id:'brand',rules:[{id:'name',pattern:'옛이름',message:'새 이름을 쓰세요.'}]}))
  mkdirSync(path.join(root,'copy/old'),{recursive:true})
  writeFileSync(path.join(root,'copy/a.md'),'옛이름 서비스\n\n관리자 승인, 승인한 인용\n')
  writeFileSync(path.join(root,'copy/old/b.md'),'옛이름')
  const all=run(root,'check','--json')
  assert.equal(all.status,1,all.stderr)
  assert.deepEqual(JSON.parse(all.stdout).findings.map(x=>x.ruleId),['brand/name'])
  git(root,'add','copy/a.md')
  writeFileSync(path.join(root,'copy/a.md'),'새 이름 서비스')
  assert.equal(run(root,'check').status,0)
  assert.equal(run(root,'check','--staged').status,1)
  git(root,'add','copy/a.md')
  assert.equal(run(root,'check','--staged').status,0)
})
test('missing targets, unknown packs and invalid settings fail instead of passing',t=>{
  for(const check of [{},{targets:[{files:['a.md'],packs:['unknown-pack']}]},{targets:[{files:['a.md']}],typo:true}]) {
    const root=project(t,check);writeFileSync(path.join(root,'a.md'),'내용')
    assert.equal(run(root,'check').status,2)
  }
})
test('the hook is removable and never replaces a project hook',t=>{
  const root=project(t,{targets:[{files:['*.md'],packs:['publication']}]}),hook=path.join(root,'.git/hooks/pre-commit')
  assert.equal(run(root,'install-hook','--target',root).status,0)
  if(process.platform!=='win32')assert.ok(statSync(hook).mode&0o100)
  assert.equal(run(root,'remove-hook','--target',root).status,0);assert.ok(!existsSync(hook))
  git(root,'config','core.hooksPath','shared-hooks');assert.equal(run(root,'install-hook','--target',root).status,2);git(root,'config','--unset','core.hooksPath')
  writeFileSync(hook,'#!/bin/sh\n')
  for(const command of ['install-hook','remove-hook'])assert.equal(run(root,command,'--target',root).status,2)
  assert.equal(readFileSync(hook,'utf8'),'#!/bin/sh\n')
})
test('project rules send a draft back before semantic review',async t=>{
  const root=project(t,{surfaces:{proposal:['resume']}})
  let writes=0,reviews=0
  const author=createAuthoringWorkflow({baseDir:root,write:()=>({strings:{body:++writes===1?'귀사에 기여하고자 합니다.':'인증 모듈을 만들었습니다.'},openQuestions:[],styleConflicts:[]}),review:request=>{reviews++;return pass(request)},consume:strings=>strings.body})
  const result=await author({task:'자기소개 작성',surface:'proposal'})
  assert.equal(result.value,'인증 모듈을 만들었습니다.');assert.equal(writes,2);assert.equal(reviews,2)
})
test('only the rules for the requested medium are added',()=>{
  const layers=surface=>prepareAuthoring({task:'작성',surface}).policy.layers[0].instructions.join('\n')
  assert.match(layers('proposal'),/# 제안서·이력서·지원서/);assert.doesNotMatch(layers('proposal'),/# 화면 문구/)
  assert.match(layers('ui'),/# 화면 문구/);assert.doesNotMatch(layers('host-view'),/# 화면 문구/)
})
