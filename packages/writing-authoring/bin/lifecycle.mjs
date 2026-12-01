import {existsSync,realpathSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
const RECORD='.writing-authoring-install.json', OWNER='writing-authoring-kit'
const hash=b=>createHash('sha256').update(b).digest('hex')
function safe(p){
 let current=path.parse(p).root
 for(const part of p.slice(current.length).split(path.sep).filter(Boolean)){
  current=path.join(current,part)
  let stat;try{stat=lstatSync(current)}catch(e){if(e.code==='ENOENT')continue;throw e}
  if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error(`Unsafe directory: ${current}`)
 }
}
function snapshot(dir,prefix=''){
 const result=Object.create(null)
 for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  if(!prefix&&entry.name===RECORD)continue
  const key=prefix+entry.name,p=path.join(dir,entry.name),stat=lstatSync(p)
  if(stat.isSymbolicLink())throw new Error(`Symlink preserved; operation refused: ${p}`)
  if(stat.isDirectory()){result[key+'/']=null;Object.assign(result,snapshot(p,key+'/'))}
  else if(stat.isFile())result[key]=readFileSync(p).toString('base64')
  else throw new Error(`Unsupported file: ${p}`)
 }
 return result
}
const fingerprint=files=>hash(JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b))))
function validFiles(files){
 if(!files||Array.isArray(files)||typeof files!=='object')throw new Error('Invalid installation snapshot')
 for(const [key,value]of Object.entries(files))if(!key||key===RECORD||key.includes('\\')||key.replace(/\/$/,'').split('/').some(p=>!p||p==='.'||p==='..')||(key.endsWith('/')?value!==null:typeof value!=='string'||Buffer.from(value,'base64').toString('base64')!==value))throw new Error('Invalid snapshot entry')
}
function record(dir){
 const p=path.join(dir,RECORD)
 if(!existsSync(p)||lstatSync(p).isSymbolicLink())throw new Error('Unmanaged installation; explicit adopt with matching package required')
 const r=JSON.parse(readFileSync(p,'utf8'))
 if(r.schemaVersion!==1||r.owner!==OWNER||typeof r.version!=='string'||typeof r.fingerprint!=='string')throw new Error('Unsupported installation record; preserved')
 if(r.previous){validFiles(r.previous.files);if(typeof r.previous.version!=='string'||fingerprint(r.previous.files)!==r.previous.fingerprint)throw new Error('Damaged rollback snapshot')}
 if(fingerprint(snapshot(dir))!==r.fingerprint)throw new Error('Installed files changed; preserved without overwrite or removal')
 return r
}
export function lifecycle(command,{client,target,dryRun=false},packageRoot){
 if(!['install','doctor','adopt','update','rollback','uninstall'].includes(command))throw new Error('Unknown lifecycle command')
 if(!['codex','claude'].includes(client)||!target)throw new Error('Explicit --client and --target are required')
 const base=realpathSync(path.resolve(target));safe(base)
 const parent=path.join(base,client==='codex'?'.agents':'.claude','skills'),dest=path.join(parent,'write-with-voice');safe(dest)
 const source=snapshot(path.join(packageRoot,'skills/write-with-voice'))
 const version=JSON.parse(readFileSync(path.join(packageRoot,'package.json'),'utf8')).version
 const recordStat=lstatSync(path.join(dest,RECORD),{throwIfNoEntry:false})
 if(recordStat?.isSymbolicLink())throw new Error('Symlink installation record preserved; operation refused')
 const exists=existsSync(dest), managed=exists&&!!recordStat
 let current=exists?snapshot(dest):null, r=managed?record(dest):null
 if(command==='doctor'){
  if(!exists)throw new Error('Installed skill missing')
  if(!managed&&fingerprint(current)!==fingerprint(source))throw new Error('Unmanaged installed skill differs')
  return {command,version:r?.version??version,managed,destination:dest}
 }
 if(command==='install'&&exists){
  if(fingerprint(current)!==fingerprint(source))throw new Error('Existing skill differs; use update for a managed installation')
  return {command,unchanged:true,managed,version:r?.version??version,destination:dest}
 }
 if(command==='adopt'){
  if(!exists||managed||fingerprint(current)!==fingerprint(source))throw new Error('Adopt requires an unmanaged installation identical to this package')
 }
 if(['update','rollback','uninstall'].includes(command)&&!r)throw new Error('Managed installation required; no files changed')
 if(command==='rollback'&&!r.previous)throw new Error('No previous installation available')
 if(command==='update'&&r.version===version){
  if(r.fingerprint!==fingerprint(source))throw new Error('Same version has different content; release versions must be immutable')
  return {command,unchanged:true,version,destination:dest}
 }
 const incoming=command==='rollback'?r.previous.files:source
 const nextVersion=command==='rollback'?r.previous.version:version
 const plan={command,destination:dest,from:r?.version??null,to:command==='uninstall'?null:nextVersion,dryRun}
 if(dryRun)return plan
 mkdirSync(parent,{recursive:true});safe(parent)
 const lock=path.join(parent,'.writing-authoring-lock')
 try{mkdirSync(lock)}catch{throw new Error(`Installation busy or interrupted; inspect ${lock}`)}
 let staging,displaced=false
 try{
  // Recheck after taking our lock. Unrelated project files are never inspected or rewritten.
  safe(dest)
  if(existsSync(dest)!==exists||(exists&&fingerprint(snapshot(dest))!==fingerprint(current)))throw new Error('Installation changed during operation')
  if(managed&&JSON.stringify(record(dest))!==JSON.stringify(r))throw new Error('Installation record changed during operation')
  staging=mkdtempSync(path.join(parent,'.writing-authoring-transaction-'))
  const old=path.join(staging,'previous'),next=path.join(staging,'next')
  if(command!=='uninstall'){
   mkdirSync(next)
   for(const [file,encoded] of Object.entries(incoming)){const out=path.join(next,file);if(encoded===null){mkdirSync(out,{recursive:true});continue}mkdirSync(path.dirname(out),{recursive:true});writeFileSync(out,Buffer.from(encoded,'base64'))}
   const previous=['update','rollback'].includes(command)?{version:r.version,files:current,fingerprint:fingerprint(current)}:null
   writeFileSync(path.join(next,RECORD),JSON.stringify({schemaVersion:1,owner:OWNER,version:nextVersion,fingerprint:fingerprint(incoming),previous},null,2)+'\n')
  }
  if(exists){renameSync(dest,old);displaced=true}
  try{if(command!=='uninstall')renameSync(next,dest)}catch(e){if(displaced&&!existsSync(dest)){renameSync(old,dest);displaced=false}throw e}
  rmSync(staging,{recursive:true});staging=null
  return plan
 }finally{
  // A displaced tree on an interrupted/failed transaction remains available for recovery.
  if(staging&&displaced)throw new Error(`Transaction needs inspection; retained ${staging} and ${lock}`)
  if(staging)rmSync(staging,{recursive:true})
  rmSync(lock,{recursive:true})
 }
}
