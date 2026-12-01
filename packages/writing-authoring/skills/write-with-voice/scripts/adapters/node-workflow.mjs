import {prepareAuthoring} from './node-authoring.mjs'
import {readSettings} from './workflow-settings.mjs'
import {createAuthoringWorkflow as createWorkflow} from '../authoring/workflow.mjs'
import path from 'node:path'
export function createAuthoringWorkflow({prepare,baseDir,options,...ports}) {
  if(prepare!==undefined) {
    if(typeof prepare!=='function')throw new TypeError('prepare must be a function')
    return createWorkflow({...ports,prepare,options})
  }
  const projectDir=path.resolve(baseDir??process.cwd())
  return createWorkflow({...ports,prepare:context=>prepareAuthoring(context,{baseDir:projectDir}),options:{...readSettings(projectDir),...options}})
}
