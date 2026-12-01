import {selectDocuments,documentTargets} from './documents.mjs'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const installed=process.env.WRITING_INSTALLED_ROOT
if(!installed)throw new Error('WRITING_INSTALLED_ROOT must identify an installed release')
const installedRoot=path.resolve(installed),installedManifest=JSON.parse(readFileSync(path.join(installedRoot,'package.json'),'utf8'))
const {createDocumentWorkflow}=await import(pathToFileURL(path.join(installedRoot,'skills/write-with-voice/scripts/core.mjs')))
import {createCodexTransport,semanticReviewer} from './model-codex.mjs'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.resolve(process.env.WRITING_EDIT_RUN??path.join(root,'.local/document-edit'))
mkdirSync(out,{recursive:true})
const files=selectDocuments(process.argv.slice(2))
const manifestFile=path.join(out,'source-manifest.json')
const manifest=existsSync(manifestFile)?JSON.parse(readFileSync(manifestFile,'utf8')):{}
for(const file of files)for(const target of documentTargets(file)) {
  const digest=createHash('sha256').update(readFileSync(path.join(root,target))).digest('hex')
  if(manifest[target]&&manifest[target]!==digest)throw new Error('Document changed; use a new WRITING_EDIT_RUN: '+target)
  manifest[target]=digest
}
writeFileSync(manifestFile,JSON.stringify(manifest,null,2))
const receipts=[]
async function editFile(file) {
  if(!/^[\w./-]+\.md$/.test(file)||file.includes('..'))throw new Error('Invalid document path')
  const original=readFileSync(path.join(root,file),'utf8'),dir=path.join(out,file.replaceAll('/','__')),candidate=path.join(dir,'candidate.md')
  mkdirSync(dir,{recursive:true})
  const generate=createCodexTransport({directory:path.join(dir,'calls'),timeoutMs:600000,model:process.env.WRITING_EDITOR_MODEL})
  const checkpoint={load:key=>{const f=path.join(dir,key+'.json');return existsSync(f)?JSON.parse(readFileSync(f,'utf8')):null},save:(key,value)=>writeFileSync(path.join(dir,key+'.json'),JSON.stringify(value))}
  const author=createDocumentWorkflow({baseDir:root,write:generate,review:semanticReviewer(generate,{legacy:/^0\.[0-8]\./.test(installedManifest.version)}),consume:text=>writeFileSync(candidate,text),checkpoint,cacheKey:'documentation-editor-'+installedManifest.version+'-'+(process.env.WRITING_EDITOR_MODEL??'configured-default'),maxRevisions:2,maxRequestCharacters:90000})
  const start=original.indexOf('## 제작자의 변')
  console.log('Editing '+file)
  const result=await author({task:'제공된 Markdown 문서를 패키지 규칙으로 윤문한다. 불필요한 문장만 삭제하거나 최소 수정하고 새 설명·예시·정책은 추가하지 않는다. 명령, import, 설정값, 링크, 수치, 지원 범위, 검증 상태, 고유 식별자는 보존한다. 사용자 문서는 정중하고 직접적인 존댓말로, 에이전트·스킬 지침은 기존 명령형으로 유지한다. 금지 규칙, 명시적 예외, 테스트 기준과 API 조건을 줄이거나 약화하지 않는다. 자연스러운 문장은 그대로 둔다. 각 슬롯의 의미와 Markdown 구조를 보존한다.',intent:'edit',surface:'documentation',text:original,format:'markdown',maxChunkCharacters:7000,contextCharacters:300,protectedRanges:start<0?[]:[{start,end:original.length}],documentGuide:'문서 전체의 목적은 '+file+'. 기존 문체를 유지한다. 원문이 존댓말이면 존댓말을, 한다·쓴다·읽는다 형식이면 그 명령형을 유지한다. 파일 위치로 말투를 새로 정하거나 문서 전체를 한 가지 말투로 통일하지 않는다. '+(process.env.WRITING_EDITOR_FOCUS??'')+' 내부 구현 계약과 안티패턴 예시는 기술 문서의 실제 내용이다. 설명 뒤에 필요하지 않음·보장하지 않음 같은 군더더기를 추가하지 않는다. 원문의 영어는 영어로, 한국어는 한국어로 유지한다.'})
  const receipt={file,packageVersion:installedManifest.version,status:result.status,...(result.status==='delivered'?{groups:result.groups,protectedSegments:result.protectedSegments,changed:readFileSync(candidate,'utf8')!==original,sourceHash:manifest[file],resultHash:createHash('sha256').update(readFileSync(candidate)).digest('hex')}:{reason:result.reason,issues:result.issues})}
  writeFileSync(path.join(dir,'result.json'),JSON.stringify(receipt,null,2));receipts.push(receipt)
  console.log(JSON.stringify(receipt))
  if(result.status!=='delivered')throw new Error('Document review failed: '+file)
}
let next=0
await Promise.all(Array.from({length:2},async()=>{while(next<files.length)await editFile(files[next++])}))
writeFileSync(path.join(out,'summary.json'),JSON.stringify(receipts,null,2))
