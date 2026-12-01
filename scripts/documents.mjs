import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
export const canonicalDirectory='packages/writing-authoring/docs/'
export const mirrorDirectory='docs/user/'
export function documentFiles(base=root) {
  return execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z','--','*.md'],{cwd:base,encoding:'utf8'}).split('\0').filter(Boolean).sort()
}
export function selectDocuments(requested, available=documentFiles()) {
  const files=requested.length?requested:available.filter(file=>!file.startsWith(mirrorDirectory))
  for(const file of files) {
    if(file.startsWith(mirrorDirectory))throw new Error('Edit the canonical document: '+file.replace(mirrorDirectory,canonicalDirectory))
    if(!available.includes(file)||! /^[\w./-]+\.md$/.test(file)||file.split('/').includes('..'))throw new Error('Unknown document path: '+file)
  }
  return [...new Set(files)]
}
export function documentTargets(file,base=root) {
  const targets=[file]
  if(file.startsWith(canonicalDirectory)) {
    const mirror=file.replace(canonicalDirectory,mirrorDirectory)
    if(!fs.existsSync(path.join(base,mirror)))throw new Error('Missing document mirror: '+mirror)
    targets.push(mirror)
  }
  return targets
}
export function checkDocumentMirrors(base=root) {
  const names=dir=>fs.readdirSync(path.join(base,dir)).filter(name=>name.endsWith('.md')).sort()
  const canonical=names(canonicalDirectory),mirrors=names(mirrorDirectory)
  if(JSON.stringify(canonical)!==JSON.stringify(mirrors))throw new Error('Canonical and mirror document inventories differ')
  for(const name of canonical)if(!fs.readFileSync(path.join(base,canonicalDirectory,name)).equals(fs.readFileSync(path.join(base,mirrorDirectory,name))))throw new Error('Guide mismatch: '+name)
}
