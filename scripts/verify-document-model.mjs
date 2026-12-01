import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createDocumentWorkflow} from '../packages/writing-authoring/skills/write-with-voice/scripts/core.mjs'
import {createCodexTransport,semanticReviewer} from './model-codex.mjs'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'.local/document-regression')
mkdirSync(out,{recursive:true})
const sections=Array.from({length:16},(_,i)=>`## 작업 ${i+1}\n\n\`item-${i+1}\`은 목록의 ${i+1}번째 항목입니다. 이 항목의 이름을 바꾸면 목록과 검색 결과에 같은 이름이 표시됩니다. 이름은 40자까지 입력합니다. 저장 버튼을 누르면 변경 내용이 반영됩니다. 저장에 실패하면 입력한 이름을 남기고 다시 시도할 수 있게 합니다.\n`).join('\n')
const text='# 목록 편집 안내\n\n스킬을 설치하고 프로젝트 지침에 연결합니다. JavaScript 코드를 작성할 필요는 없습니다.\n\n'+sections+'\n## 고정 원문\n이 문장은 편집하지 않습니다.\n'
const generate=createCodexTransport({directory:path.join(out,'calls')})
const editor=createDocumentWorkflow({write:generate,review:semanticReviewer(generate),maxRevisions:2,consume:s=>writeFileSync(path.join(out,'edited.md'),s)})
writeFileSync(path.join(out,'original.md'),text)
const result=await editor({task:'가상 제품의 사용 안내를 정중하고 직접적인 문체로 윤문한다. 원문에 주어진 기능·숫자·코드 식별자는 보존하고 불필요한 부정 설명은 삭제한다.',intent:'edit',text,format:'markdown',maxChunkCharacters:1800,protectedRanges:[{start:text.indexOf('## 고정 원문'),end:text.length}],documentGuide:'목록 편집 사용법. 항목 ID와 입력 한도, 실패 시 원문 보존 동작을 유지한다.'})
assert.equal(result.status,'delivered')
assert.ok(!result.text.includes('JavaScript 코드를 작성할 필요는 없습니다'))
for(let i=1;i<=16;i++)assert.ok(result.text.includes(`\`item-${i}\``))
assert.ok(result.text.endsWith('## 고정 원문\n이 문장은 편집하지 않습니다.\n'))
assert.ok(result.groups.length>=2)
writeFileSync(path.join(out,'result.json'),JSON.stringify({status:result.status,inputCharacters:text.length,outputCharacters:result.text.length,groups:result.groups,protectedSegments:result.protectedSegments,unsolicitedNegativeRemoved:true,allIdsPreserved:true},null,2))
console.log('Live model multi-part editing and semantic review: PASS')
