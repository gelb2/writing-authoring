import fs from 'node:fs'
import {readFileSync,lstatSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import path from 'node:path'
import {workflowOptions} from '../core/workflow-options.mjs'
export const configName='.writing-authoring-workflow.json'
export function readSettings(baseDir=process.cwd()) {
 const file=path.resolve(baseDir,configName), stat=lstatSync(file,{throwIfNoEntry:false})
 if (!stat) return null
 if (!stat.isFile()||stat.isSymbolicLink()) throw new Error('Workflow configuration must be a regular file')
 const data=JSON.parse(readFileSync(file,'utf8'))
 if(!data||typeof data!=='object'||Array.isArray(data)||data.schemaVersion!==1||data.owner!=='writing-authoring-kit')throw new Error('Unrecognized workflow configuration; preserved')
 if(Object.keys(data).some(key=>!['schemaVersion','owner','options'].includes(key))||!Object.hasOwn(data,'options'))throw new Error('Invalid workflow configuration: expected schemaVersion, owner and options; preserved')
 return workflowOptions(data.options)
}
export function saveSettings(baseDir,options) {
 const value=workflowOptions(options),base=path.resolve(baseDir),file=path.join(base,configName)
 mkdirSync(base,{recursive:true})
 const lock=path.join(base,'.writing-authoring-settings-lock')
 try {mkdirSync(lock)} catch {throw new Error(`Settings busy or interrupted; inspect ${lock}`)}
 let staging
 try {
  readSettings(base)
  const before=existsSync(file)?readFileSync(file):null
  staging=mkdtempSync(path.join(base,'.writing-authoring-settings-'))
  const next=path.join(staging,'next.json')
  fs.writeFileSync(next,JSON.stringify({schemaVersion:1,owner:'writing-authoring-kit',options:value},null,2)+'\n',{flag:'wx',mode:0o600})
  const fd=fs.openSync(next,'r+');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  readSettings(base)
  const now=existsSync(file)?readFileSync(file):null
  if((before===null)!==(now===null)||(before&& !before.equals(now))) throw new Error('Settings changed during save; preserved')
  fs.renameSync(next,file)
  return value
 } finally {
  if(staging)rmSync(staging,{recursive:true,force:true})
  rmSync(lock,{recursive:true})
 }
}
