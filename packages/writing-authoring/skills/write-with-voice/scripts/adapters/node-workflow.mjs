import {prepareAuthoring} from './node-authoring.mjs'
import {readSettings} from './workflow-settings.mjs'
import {createAuthoringWorkflow as createWorkflow} from '../authoring/workflow.mjs'
import {projectChecks} from './project-rules.mjs'
import path from 'node:path'
export function createAuthoringWorkflow({prepare,baseDir,options,...ports}) {
  if(prepare!==undefined) {
    if(typeof prepare!=='function')throw new TypeError('prepare must be a function')
    return createWorkflow({...ports,prepare,options})
  }
  const projectDir=path.resolve(baseDir??process.cwd())
  return createWorkflow({...ports,checks:ports.checks===undefined||Array.isArray(ports.checks)?[...projectChecks(projectDir),...(ports.checks??[])]:ports.checks,prepare:context=>prepareAuthoring(context,{baseDir:projectDir}),options:{...readSettings(projectDir),...options}})
}
