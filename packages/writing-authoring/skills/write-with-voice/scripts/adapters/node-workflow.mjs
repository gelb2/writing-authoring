import {prepareAuthoring} from './node-authoring.mjs'
import {readSettings} from './workflow-settings.mjs'
import {createAuthoringWorkflow as createWorkflow} from '../authoring/workflow.mjs'
import path from 'node:path'
export function createAuthoringWorkflow({write,review,consume,baseDir,options,maxRevisions,maxRequestCharacters}) {
  const projectDir=path.resolve(baseDir ?? process.cwd())
  return createWorkflow({prepare:context=>prepareAuthoring(context,{baseDir:projectDir}),write,review,consume,maxRevisions,maxRequestCharacters,options:{...readSettings(projectDir),...options}})
}
