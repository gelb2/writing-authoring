import {createHash} from 'node:crypto'
import path from 'node:path'
import {prepareAuthoring} from './node-authoring.mjs'
import {readSettings} from './workflow-settings.mjs'
import {createDocumentWorkflow as createWorkflow} from '../authoring/document.mjs'
export function createDocumentWorkflow({baseDir,...config}) {
  const projectDir=path.resolve(baseDir??process.cwd())
  return createWorkflow({...config,hash:value=>createHash('sha256').update(value).digest('hex'),prepare:context=>prepareAuthoring(context,{baseDir:projectDir}),options:{...readSettings(projectDir),...config.options}})
}
