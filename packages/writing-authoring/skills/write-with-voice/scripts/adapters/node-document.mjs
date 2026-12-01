import {createHash} from 'node:crypto'
import path from 'node:path'
import {prepareAuthoring} from './node-authoring.mjs'
import {readSettings} from './workflow-settings.mjs'
import {createDocumentWorkflow as createWorkflow} from '../authoring/document.mjs'
const digest=value=>createHash('sha256').update(value).digest('hex')
export function createDocumentWorkflow({prepare,hash=digest,baseDir,options,...ports}) {
  if(prepare!==undefined) {
    if(typeof prepare!=='function')throw new TypeError('prepare must be a function')
    return createWorkflow({...ports,hash,prepare,options})
  }
  const projectDir=path.resolve(baseDir??process.cwd())
  return createWorkflow({...ports,hash,prepare:context=>prepareAuthoring(context,{baseDir:projectDir}),options:{...readSettings(projectDir),...options}})
}
