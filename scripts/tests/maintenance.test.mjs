import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {evaluationModels,installedRoot} from '../evaluation-config.mjs'
import {selectDocuments,documentTargets,checkDocumentMirrors} from '../documents.mjs'

test('model selection is shared, trimmed, unique and safe for evidence directories',()=>{
 assert.deepEqual(evaluationModels(' first,second '),['first','second'])
 for(const value of ['',',','model,model','../model','model,'])assert.throws(()=>evaluationModels(value),/WRITING_EVAL_MODELS/)
 assert.throws(()=>installedRoot(''),/WRITING_INSTALLED_ROOT/)
})
test('document selection accepts only canonical paths and excludes mirrors from bulk review',()=>{
 const files=['AGENTS.md','packages/writing-authoring/docs/NEW.md','docs/user/NEW.md']
 assert.deepEqual(selectDocuments([],files),files.slice(0,2))
 assert.throws(()=>selectDocuments(['docs/user/NEW.md'],files),/canonical document/)
 assert.throws(()=>selectDocuments(['missing.md'],files),/Unknown document/)
})
test('mirror checks include newly added guides, detect extra copies and preserve source authority',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'writing-docs-'))
 try {
  for(const dir of ['packages/writing-authoring/docs','docs/user'])fs.mkdirSync(path.join(root,dir),{recursive:true})
  const canonical='packages/writing-authoring/docs/NEW.md',mirror='docs/user/NEW.md'
  fs.writeFileSync(path.join(root,canonical),'original')
  assert.throws(()=>documentTargets(canonical,root),/Missing/)
  fs.writeFileSync(path.join(root,mirror),'original')
  assert.deepEqual(documentTargets(canonical,root),[canonical,mirror]);checkDocumentMirrors(root)
  fs.writeFileSync(path.join(root,mirror),'changed copy');assert.throws(()=>checkDocumentMirrors(root),/mismatch/)
  fs.writeFileSync(path.join(root,mirror),'original');fs.writeFileSync(path.join(root,'docs/user/EXTRA.md'),'extra')
  assert.throws(()=>checkDocumentMirrors(root),/inventories/)
 } finally {fs.rmSync(root,{recursive:true,force:true})}
})

import {spawnSync,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const repository=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const digest=text=>createHash('sha256').update(text).digest('hex')
function applyFixture(run) {
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'writing-apply-'))
 try {
  for(const file of ['scripts/documents.mjs','scripts/apply-document-edits.mjs','packages/writing-authoring/skills/write-with-voice/scripts/authoring/ports.mjs','packages/writing-authoring/skills/write-with-voice/scripts/authoring/review.mjs','packages/writing-authoring/skills/write-with-voice/scripts/authoring/document.mjs','packages/writing-authoring/skills/write-with-voice/scripts/authoring/draft.mjs','packages/writing-authoring/skills/write-with-voice/scripts/core/workflow-options.mjs','packages/writing-authoring/skills/write-with-voice/scripts/core/markdown.mjs']){
   fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.copyFileSync(path.join(repository,file),path.join(base,file))
  }
  execFileSync('git',['init','--quiet'],{cwd:base})
  const canonical='packages/writing-authoring/docs/GUIDE.md',mirror='docs/user/GUIDE.md',original='# Guide\n\nOriginal prose.\n',candidate='# Guide\n\nEdited prose.\n'
  const out=path.join(base,'.review'),dir=path.join(out,canonical.replaceAll('/','__'))
  for(const file of [canonical,mirror]){fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.writeFileSync(path.join(base,file),original)}
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'candidate.md'),candidate)
  fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify({status:'delivered',sourceHash:digest(original),resultHash:digest(candidate),groups:[],packageVersion:'fixture'}))
  fs.writeFileSync(path.join(out,'source-manifest.json'),JSON.stringify({[canonical]:digest(original),[mirror]:digest(original)}))
  const invoke=()=>spawnSync(process.execPath,['scripts/apply-document-edits.mjs',canonical],{cwd:base,env:{...process.env,WRITING_EDIT_RUN:out},encoding:'utf8'})
  run({base,out,dir,canonical,mirror,original,candidate,invoke})
 } finally {fs.rmSync(base,{recursive:true,force:true})}
}
test('applying a reviewed canonical document updates its mirror in the same operation',()=>applyFixture(({base,canonical,mirror,candidate,invoke})=>{
 const result=invoke();assert.equal(result.status,0,result.stderr)
 for(const file of [canonical,mirror])assert.equal(fs.readFileSync(path.join(base,file),'utf8'),candidate)
}))
test('candidate tampering and mirror drift each stop application before any source writes',()=>{
 for(const tamper of ['candidate','mirror'])applyFixture(({base,dir,canonical,mirror,original,invoke})=>{
  if(tamper==='candidate')fs.appendFileSync(path.join(dir,'candidate.md'),'Unreviewed text')
  else fs.appendFileSync(path.join(base,mirror),'User edit')
  const result=invoke();assert.equal(result.status,1)
  assert.match(result.stderr,/candidate changed|changed after review/)
  assert.equal(fs.readFileSync(path.join(base,canonical),'utf8'),original)
  assert.equal(fs.readFileSync(path.join(base,mirror),'utf8'),original+(tamper==='mirror'?'User edit':''))
 })
})
test('version updates discover every guide, preserve the author statement, and reject mirror drift first',()=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'writing-version-'))
 const save=(file,text)=>{fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.writeFileSync(path.join(base,file),text)}
 try {
  for(const file of ['scripts/release.mjs','scripts/documents.mjs','scripts/zip-store.mjs'])save(file,fs.readFileSync(path.join(repository,file)))
  for(const file of ['package.json','.claude-plugin/plugin.json','.codex-plugin/plugin.json'])save('packages/writing-authoring/'+file,JSON.stringify({version:'0.8.2'}))
  save('.claude-plugin/marketplace.json',JSON.stringify({plugins:[{version:'0.8.2'}]}))
  const statement='## 제작자의 변\nKeep writing-authoring-kit-0.8.2.tgz and writing-authoring-kit@0.8.2 verbatim.\n'
  for(const file of ['README.md','packages/writing-authoring/README.md'])save(file,'Version 0.8.2\nnpm install writing-authoring-kit@0.8.2\n'+statement)
  const source='packages/writing-authoring/docs/EXTRA.md',mirror='docs/user/EXTRA.md'
  save(source,'writing-authoring-kit-0.8.2.tgz\nnpm install writing-authoring-kit@0.8.2');save(mirror,'edited mirror')
  const invoke=()=>spawnSync(process.execPath,['scripts/release.mjs','version','0.8.3'],{cwd:base,encoding:'utf8'})
  assert.equal(invoke().status,1)
  assert.equal(JSON.parse(fs.readFileSync(path.join(base,'packages/writing-authoring/package.json'))).version,'0.8.2')
  save(mirror,fs.readFileSync(path.join(base,source)))
  const result=invoke();assert.equal(result.status,0,result.stderr)
  for(const file of [source,mirror])assert.equal(fs.readFileSync(path.join(base,file),'utf8'),'writing-authoring-kit-0.8.3.tgz\nnpm install writing-authoring-kit@0.8.3')
  for(const file of ['README.md','packages/writing-authoring/README.md'])assert.equal(fs.readFileSync(path.join(base,file),'utf8'),'Version 0.8.3\nnpm install writing-authoring-kit@0.8.3\n'+statement)
 } finally {fs.rmSync(base,{recursive:true,force:true})}
})
test('release verification refuses modified, added or removed package sources after a build',()=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'writing-stale-build-'))
 try {
  for(const file of ['README.md','.claude-plugin','packages/writing-authoring','docs/user','scripts/release.mjs','scripts/documents.mjs','scripts/zip-store.mjs']){
   fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.cpSync(path.join(repository,file),path.join(base,file),{recursive:true})
  }
  const invoke=command=>spawnSync(process.execPath,['scripts/release.mjs',command],{cwd:base,encoding:'utf8',env:{...process.env,WRITING_RELEASE_DIR:path.join(base,'artifacts/release')}})
  const built=invoke('build');assert.equal(built.status,0,built.stderr)
  const guide=path.join(base,'packages/writing-authoring/docs/INSTALLATION.md'),mirrorGuide=path.join(base,'docs/user/INSTALLATION.md'),guideText=fs.readFileSync(guide,'utf8')
  for(const file of [guide,mirrorGuide])fs.writeFileSync(file,guideText.replace(/writing-authoring-kit@\d+\.\d+\.\d+/g,'writing-authoring-kit@0.0.0'))
  const staleGuide=invoke('check');assert.equal(staleGuide.status,1);assert.match(staleGuide.stderr,/Installation version mismatch/)
  for(const file of [guide,mirrorGuide])fs.writeFileSync(file,guideText)
  const target=path.join(base,'packages/writing-authoring/skills/write-with-voice/scripts/core/markdown.mjs'),original=fs.readFileSync(target)
  fs.appendFileSync(target,'\n<<<<<<< HEAD\n');const conflict=invoke('check');assert.equal(conflict.status,1);assert.match(conflict.stderr,/Unresolved merge marker/);fs.writeFileSync(target,original)
  for(const mutation of ['modified','added','removed']){
   const extra=path.join(base,'packages/writing-authoring/docs/EXTRA.md'),mirror=path.join(base,'docs/user/EXTRA.md')
   if(mutation==='modified')fs.writeFileSync(target,'throw new Error("stale source");')
   if(mutation==='added'){fs.writeFileSync(extra,'New guide');fs.writeFileSync(mirror,'New guide')}
   if(mutation==='removed')fs.rmSync(target)
   const result=invoke('verify');assert.equal(result.status,1)
   assert.match(result.stderr,/Package source changed/)
   assert.ok(!fs.existsSync(path.join(base,'artifacts/release/verification.json')))
   fs.writeFileSync(target,original)
   if(mutation==='added'){fs.rmSync(extra);fs.rmSync(mirror)}
  }
 } finally {fs.rmSync(base,{recursive:true,force:true})}
})
