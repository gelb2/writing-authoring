import { readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import {openingFence, closesFence} from '../core/markdown.mjs'

function section(text, title) {
  const lines = text.split(/\r?\n/), found = []
  let fence = null
  for (let i=0;i<lines.length;i++) {
    if (fence) { if (closesFence(lines[i], fence)) fence=null; continue }
    const marker = openingFence(lines[i])
    if (marker) { fence=marker; continue }
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(lines[i])
    if (match) found.push({ index:i, level:match[1].length, title:match[2] })
  }
  const matches = found.filter(h=>h.title===title)
  if (matches.length !== 1) throw new Error(`Section must match exactly once: ${title}`)
  const start=matches[0], end=found.find(h=>h.index>start.index && h.level<=start.level)
  const result=lines.slice(start.index+1,end?.index ?? lines.length).join('\n').trim()
  if (!result) throw new Error(`Empty style section: ${title}`)
  return result
}

export function readStyleSources(refs = [], { baseDir = process.cwd() } = {}) {
  if (!Array.isArray(refs)) throw new Error('styleSources must be an array')
  return refs.map(ref=>{
    if (!ref || !['document','skill','pack'].includes(ref.kind) || typeof ref.path !== 'string' || !ref.path.trim()) throw new Error('Invalid style reference')
    if (ref.kind==='skill' && (typeof ref.section !== 'string' || !ref.section.trim())) throw new Error('Skill references require an explicit style section')
    if (ref.section !== undefined && (typeof ref.section !== 'string' || !ref.section.trim())) throw new Error('Invalid section')
    const file=realpathSync(path.resolve(baseDir,ref.path))
    if (!statSync(file).isFile() || statSync(file).size>262144) throw new Error('Style source must be a file <=256 KiB')
    // This label is sent to the model, so it must not reveal where the project is stored.
    const relative=path.relative(realpathSync(baseDir),file)
    const label=path.isAbsolute(relative)?path.basename(file):relative.split(path.sep).join('/')
    const raw=readFileSync(file), hash=createHash('sha256').update(raw).digest('hex')
    if (ref.sha256 !== undefined && ref.sha256 !== hash) throw new Error(`Style hash mismatch: ${ref.path}`)
    const text=raw.toString('utf8'), provenance={path:label,sha256:hash,section:ref.section ?? null}
    if (ref.kind==='pack') {
      const pack=JSON.parse(text)
      const allowed=['schemaVersion','id','instructions','voice','examples','scope']
      if (Object.keys(pack).some(k=>!allowed.includes(k))) throw new Error('Unknown pack field; executable plugins and nested references are not supported')
      if (ref.section) throw new Error('Sections are only supported for Markdown sources')
      return {...pack, priority:ref.priority ?? 20, provenance}
    }
    const content=ref.section ? section(text,ref.section) : text.trim()
    if (!content) throw new Error('Empty style source')
    return {schemaVersion:1,id:ref.id ?? label+(ref.section ? '#'+ref.section : ''),priority:ref.priority ?? 20,scope:ref.scope,instructions:[content],voice:{},examples:[],provenance}
  })
}
