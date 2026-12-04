#!/usr/bin/env node
import {createInterface} from 'node:readline/promises'
import {readSettings,saveSettings} from '../skills/write-with-voice/scripts/adapters/workflow-settings.mjs'
import {workflowOptions} from '../skills/write-with-voice/scripts/core/workflow-options.mjs'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {lifecycle} from './lifecycle.mjs'
import {gitHook} from './git-hook.mjs'
import {checkProject} from '../skills/write-with-voice/scripts/adapters/project-rules.mjs'
import {main as auditMain} from '../skills/write-with-voice/scripts/audit.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
try{
 const args=process.argv.slice(2),cmd=args[0]
 if(['install','configure','doctor','adopt','update','rollback','uninstall'].includes(cmd)){
  const options={};for(let i=1;i<args.length;i++){
   if(args[i]==='--dry-run'){options.dryRun=true;continue}
   if(!['--client','--target','--on-conflict','--on-question'].includes(args[i])||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Explicit --client and --target are required')
   const key=args[i].slice(2);if(options[key])throw new Error('Duplicate option');options[key]=args[++i]
  }
  if (!options.target) throw new Error('--target is required')
  const configurable=['install','configure'].includes(cmd)
  if (!configurable&&(options['on-conflict']||options['on-question'])) throw new Error('Workflow options require install or configure')
  const existing=configurable?readSettings(options.target):null
  let settings=workflowOptions({...existing,...(options['on-conflict']?{onStyleConflict:options['on-conflict']}:{}),...(options['on-question']?{onOpenQuestions:options['on-question']}: {})})
  if(configurable&&!options.dryRun&&(!existing||cmd==='configure')&&!options['on-conflict']&&!options['on-question']&&process.stdin.isTTY&&process.stderr.isTTY){
   const rl=createInterface({input:process.stdin,output:process.stderr})
   try {
    const conflict=(await rl.question('문체 충돌: 1 패키지 지침으로 진행 / 2 중단 [1]: ')).trim()
    const question=(await rl.question('미해결 질문: 1 확인된 사실로 계속 작성 / 2 중단 [1]: ')).trim()
    if(!['','1','2'].includes(conflict)||!['','1','2'].includes(question))throw new Error('Choose 1 or 2; nothing changed')
    settings=workflowOptions({onStyleConflict:conflict==='2'?'block':'package-default',onOpenQuestions:question==='2'?'block':'continue'})
   }finally{rl.close()}
  }
  const result=cmd==='configure'?{command:cmd,options:settings,dryRun:!!options.dryRun}:lifecycle(cmd,{client:options.client,target:options.target,dryRun:options.dryRun},root)
  if(configurable&&!options.dryRun) {
   try {saveSettings(options.target,settings)} catch(error) {
    if(cmd==='install')throw new Error(`Skill installation completed, settings were not saved: ${error.message}. Run doctor and retry configure --target with the same options.`)
    throw error
   }
  }
  console.log(JSON.stringify(result,null,2))
 }else if(['install-hook','remove-hook'].includes(cmd)){
  if(args.length!==3||args[1]!=='--target')throw new Error(`Usage: ${cmd} --target DIRECTORY`)
  console.log(JSON.stringify(gitHook(cmd,path.resolve(args[2])),null,2))
 }else if(cmd==='check'){
  const options={files:[]};let json=false
  for(let i=1;i<args.length;i++){
   if(args[i]==='--staged')options.staged=true
   else if(args[i]==='--json')json=true
   else if(args[i]==='--target'&&args[i+1])options.baseDir=path.resolve(args[++i])
   else if(args[i].startsWith('-'))throw new Error('Unknown option: '+args[i])
   else options.files.push(args[i])
  }
  if(options.staged&&options.files.length)throw new Error('Use --staged or file names, not both')
  const result=checkProject(options)
  if(json)console.log(JSON.stringify(result,null,2))
  else {
   for(const f of result.findings)console.log(`${f.path}:${f.line} [${f.severity}] ${f.message} (${f.excerpt}) ${f.ruleId}`)
   console.log(`문구 검사: 파일 ${result.checked}개, 지적 ${result.findings.length}개`)
  }
  process.exitCode=result.blocked?1:0
 }else if(['--help','help',undefined].includes(cmd))console.log('writing-authoring audit FILE [--profile public|report|proposal|voice] [--json]\nwriting-authoring prepare-project CONTEXT.json CONFIG.json\nwriting-authoring prepare CONTEXT.json\nwriting-authoring prompt CONTEXT.json\nwriting-authoring install --client codex|claude --target DIRECTORY\nwriting-authoring configure --target DIRECTORY [--on-conflict package-default|block] [--on-question continue|block]\nwriting-authoring check [--staged | FILE...] [--target DIRECTORY] [--json]\nwriting-authoring install-hook|remove-hook --target DIRECTORY\nwriting-authoring doctor|adopt|update|rollback|uninstall --client codex|claude --target DIRECTORY [--dry-run]')
 else if(cmd==='--version')console.log(JSON.parse(readFileSync(path.join(root,'package.json'),'utf8')).version)
 else process.exitCode=auditMain(args)
}catch(error){console.error(error.message);process.exitCode=2}
