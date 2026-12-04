import {existsSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import {readProjectCheck} from '../skills/write-with-voice/scripts/adapters/project-rules.mjs'

const COMMAND='npm exec --no -- writing-authoring check --staged'
const CONTENT=`#!/bin/sh\n# writing-authoring-kit\nexec ${COMMAND}\n`
function git(target,...args) {
  const result=spawnSync('git',args,{cwd:target,encoding:'utf8'})
  if(result.error)throw result.error
  return result
}

export function gitHook(command,target) {
  const top=git(target,'rev-parse','--show-toplevel')
  if(top.status!==0)throw new Error('A Git repository is required: '+target)
  const root=top.stdout.trim()
  const file=path.resolve(root,git(root,'rev-parse','--git-path','hooks/pre-commit').stdout.trim())
  const current=existsSync(file)?readFileSync(file,'utf8'):null
  if(command==='remove-hook') {
    if(current!==CONTENT)throw new Error('The pre-commit hook is not managed by this package; preserved')
    rmSync(file)
    return {command,file}
  }
  if(current===CONTENT)return {command,file,unchanged:true}
  // Existing hooks and shared hook folders belong to the project.
  if(current!==null||git(root,'config','--get','core.hooksPath').status===0)throw new Error('Git hooks are already managed here. Add this line to the existing pre-commit hook: '+COMMAND)
  if(!readProjectCheck(root)?.targets.length)throw new Error('Add check.targets to .writing-authoring.json first')
  mkdirSync(path.dirname(file),{recursive:true})
  writeFileSync(file,CONTENT,{flag:'wx',mode:0o755})
  return {command,file}
}
