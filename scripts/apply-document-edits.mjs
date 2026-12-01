import {selectDocuments,documentTargets} from './documents.mjs'
import {markdownProtectedRanges} from '../packages/writing-authoring/skills/write-with-voice/scripts/authoring/document.mjs'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.resolve(process.env.WRITING_EDIT_RUN??path.join(root,'.local/document-edit'))
const hash=v=>createHash('sha256').update(v).digest('hex')
const originals=JSON.parse(readFileSync(path.join(out,'source-manifest.json'),'utf8'))
const files=selectDocuments(process.argv.slice(2))
const edits=[]
for(const file of files) {
 const target=path.join(root,file),original=readFileSync(target,'utf8')
 if(originals[file]!==hash(original))throw new Error('Document changed after review started: '+file)
 const canonical=file
 const dir=path.join(out,canonical.replaceAll('/','__')),candidate=path.join(dir,'candidate.md'),receipt=path.join(dir,'result.json')
 if(!existsSync(candidate)||!existsSync(receipt))throw new Error('Missing document review: '+file)
 const result=JSON.parse(readFileSync(receipt,'utf8')),text=readFileSync(candidate,'utf8')
 if(result.status!=='delivered'||result.sourceHash!==hash(original)||result.resultHash!==hash(text))throw new Error('Document review missing or candidate changed: '+file)
 if(original.includes('## 제작자의 변')&&original.slice(original.indexOf('## 제작자의 변'))!==text.slice(text.indexOf('## 제작자의 변')))throw new Error('Protected statement changed')
 if(JSON.stringify(original.match(/^#{1,6} .+$/gm))!==JSON.stringify(text.match(/^#{1,6} .+$/gm)))throw new Error('Heading changed: '+file)
 const protectedText=value=>markdownProtectedRanges(value).map(({start,end})=>value.slice(start,end))
 if(JSON.stringify(protectedText(original))!==JSON.stringify(protectedText(text)))throw new Error('Protected Markdown changed: '+file)
 for(const target of documentTargets(file)) {
  const before=readFileSync(path.join(root,target),'utf8')
  if(originals[target]!==hash(before))throw new Error('Document changed after review started: '+target)
  edits.push({file:target,text,originalHash:hash(before),resultHash:hash(text),changed:before!==text,groups:result.groups,packageVersion:result.packageVersion})
 }
}
// Validate every candidate before writing any tracked document.
for(const edit of edits)writeFileSync(path.join(root,edit.file),edit.text)
const receiptFile=path.join(out,'applied.json')
const prior=existsSync(receiptFile)?JSON.parse(readFileSync(receiptFile,'utf8')):[]
const merged=new Map(prior.map(r=>[r.file,r]))
for(const {text,...receipt} of edits)merged.set(receipt.file,receipt)
writeFileSync(receiptFile,JSON.stringify([...merged.values()],null,2))
console.log(JSON.stringify({reviewed:edits.length,changed:edits.filter(e=>e.changed).map(e=>e.file)}))
