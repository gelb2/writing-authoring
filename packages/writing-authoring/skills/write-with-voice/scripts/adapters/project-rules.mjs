import {readFileSync,realpathSync,statSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import {validateRulePack,matchesPath,inspectText,createRuleCheck} from '../core/rule-packs.mjs'

const CONFIG='.writing-authoring.json'
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const list=value=>Array.isArray(value)&&value.every(item=>typeof item==='string'&&item.trim())
function fields(value,allowed,label) {
  if(!object(value)||Object.keys(value).some(key=>!allowed.includes(key)))throw new Error('Invalid '+label+' in '+CONFIG)
}

export function validateCheck(check) {
  fields(check,['packs','surfaces','targets','allow'],'check')
  const {packs=[],surfaces={},targets=[],allow=[]}=check
  if(!list(packs)||!object(surfaces)||!Object.values(surfaces).every(list)||!Array.isArray(targets)||!Array.isArray(allow))throw new Error('Invalid check in '+CONFIG)
  for(const target of targets) {
    fields(target,['files','exclude','packs'],'check target')
    if(!list(target.files)||!target.files.length||!list(target.exclude??[])||!list(target.packs??[]))throw new Error('Invalid check target in '+CONFIG)
  }
  for(const entry of allow) {
    fields(entry,['rule','contains','reason','files'],'check exception')
    if(![entry.rule,entry.contains,entry.reason].every(value=>typeof value==='string'&&value.trim())||!list(entry.files??[]))throw new Error('Each exception needs rule, contains and reason')
  }
  return {packs,surfaces,targets,allow}
}

export function readProjectCheck(baseDir) {
  const file=path.join(baseDir,CONFIG)
  if(!existsSync(file))return null
  const config=JSON.parse(readFileSync(file,'utf8'))
  fields(config,['styleSources','check'],'configuration')
  return config.check===undefined?null:validateCheck(config.check)
}

function loadPack(reference,baseDir) {
  const builtIn=/^[a-z][a-z-]*$/.test(reference)
  const file=builtIn?new URL('../../references/packs/'+reference+'.json',import.meta.url):realpathSync(path.resolve(baseDir,reference))
  if(!existsSync(file))throw new Error('Unknown rule pack: '+reference)
  if(statSync(file).size>262144)throw new Error('Rule pack must be <=256 KiB: '+reference)
  return validateRulePack(JSON.parse(readFileSync(file,'utf8')))
}
function loadPacks(references,baseDir) {
  const packs=[...new Set(references)].map(reference=>loadPack(reference,baseDir))
  if(new Set(packs.map(pack=>pack.id)).size!==packs.length)throw new Error('Duplicate rule pack ID')
  return packs
}

// Rules configured by the project also stop unsuitable drafts before semantic review.
export function projectChecks(baseDir) {
  const check=readProjectCheck(baseDir)
  if(!check||!check.packs.length&&!Object.keys(check.surfaces).length)return []
  return [createRuleCheck({id:'project-writing-rules',packsFor:surface=>loadPacks([...check.packs,...(Object.hasOwn(check.surfaces,surface)?check.surfaces[surface]:[])],baseDir)})]
}

function git(baseDir,args) {
  const result=spawnSync('git',args,{cwd:baseDir,encoding:'utf8',maxBuffer:64*1024*1024})
  if(result.error||result.status!==0)throw new Error('git '+args[0]+' failed: '+(result.error?.message??result.stderr.trim()))
  return result.stdout
}

export function checkProject({baseDir=process.cwd(),staged=false,files=[]}={}) {
  const check=readProjectCheck(baseDir)
  if(!check?.targets.length)throw new Error(`Add check.targets to ${CONFIG}`)
  // --relative keeps paths aligned with the configuration in a monorepo subfolder.
  const names=files.length?files.map(file=>path.relative(baseDir,path.resolve(baseDir,file)).split(path.sep).join('/'))
    :git(baseDir,staged?['diff','--cached','--relative','--name-only','--diff-filter=ACMR','-z']:['ls-files','-z','--cached','--others','--exclude-standard']).split('\0').filter(Boolean)
  const findings=[]
  let checked=0
  for(const name of names) {
    const targets=check.targets.filter(target=>target.files.some(glob=>matchesPath(glob,name))&&!(target.exclude??[]).some(glob=>matchesPath(glob,name)))
    if(!targets.length||!staged&&!existsSync(path.join(baseDir,name)))continue
    const packs=loadPacks([...check.packs,...targets.flatMap(target=>target.packs??[])],baseDir)
    const content=staged?git(baseDir,['show',':./'+name]):readFileSync(path.join(baseDir,name),'utf8')
    const lines=content.normalize('NFC').split(/\r?\n/)
    checked++
    findings.push(...inspectText(content,packs,{path:name}).filter(finding=>!check.allow.some(entry=>entry.rule===finding.ruleId&&lines[finding.line-1]?.includes(entry.contains.normalize('NFC'))&&(!entry.files||entry.files.some(glob=>matchesPath(glob,name))))))
  }
  return {checked,findings,blocked:findings.some(finding=>finding.severity==='block')}
}
