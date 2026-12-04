#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { prepareAuthoring, auditText, buildAuthoringPrompt } from './core.mjs'
import { validateCheck } from './adapters/project-rules.mjs'
export function main(args) {
  const [command,...rest]=args
  if(command==='prepare-project'){
    if(rest.length!==2)throw new Error('Usage: prepare-project context.json config.json')
    const context=JSON.parse(readFileSync(rest[0],'utf8'))
    const configFile=path.resolve(rest[1]), config=JSON.parse(readFileSync(configFile,'utf8'))
    if(context.styleSources!==undefined)throw new Error('Use config styleSources with prepare-project; use prepare for inline references')
    if(!config || Array.isArray(config) || Object.keys(config).some(k=>!['styleSources','check'].includes(k)))throw new Error('Invalid project configuration')
    if(config.check!==undefined)validateCheck(config.check)
    const result=prepareAuthoring({...context,styleSources:config.styleSources ?? []},{baseDir:path.dirname(configFile)})
    console.log(JSON.stringify(result,null,2));return result.policy.ready ? 0 : 1
  }
  if(command==='prepare'){
    if(rest.length!==1)throw new Error('Usage: prepare context.json')
    const contextFile=path.resolve(rest[0]), baseDir=path.dirname(contextFile)
    const context=JSON.parse(readFileSync(contextFile,'utf8'))
    const result=prepareAuthoring(context,{baseDir})
    console.log(JSON.stringify(result,null,2));return result.policy.ready ? 0 : 1
  }
  if(command==='prompt'){
    if(rest.length!==1)throw new Error('Usage: prompt context.json')
    console.log(JSON.stringify(buildAuthoringPrompt(JSON.parse(readFileSync(rest[0],'utf8'))),null,2));return 0
  }
  if(command!=='audit')throw new Error('Usage: audit FILE [--profile public|report|proposal|voice] [--json] | prompt context.json')
  let profile='public',json=false;const files=[]
  for(let i=0;i<rest.length;i++){
    if(rest[i]==='--profile'){profile=rest[++i];if(!profile)throw new Error('Missing --profile value')}
    else if(rest[i]==='--json')json=true
    else if(rest[i].startsWith('-'))throw new Error(`Unknown option: ${rest[i]}`)
    else files.push(rest[i])
  }
  if(!files.length)throw new Error('At least one file is required')
  const results=files.map(file=>auditText(readFileSync(file,'utf8'),{file,profile}))
  if(json)console.log(JSON.stringify(results,null,2))
  else for(const result of results){
    for(const f of result.findings)console.log(`${f.file}:${f.line}:${f.column} [${f.ruleId}] ${f.message} (${f.excerpt})`)
    if(!result.findings.length)console.log(`${result.file}: 알려진 문구 지적 없음. 사실·의미·말투 검토는 별도입니다.`)
  }
  return results.some(r=>r.requiresReview)?1:0
}
if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))){
  try{process.exitCode=main(process.argv.slice(2))}catch(error){console.error(error.message);process.exitCode=2}
}
