import { readFileSync } from 'node:fs'
import { prepareAuthoring as prepare } from '../authoring/prepare.mjs'
import { readStyleSources } from './style-files.mjs'
import { renderInstructions } from './instructions.mjs'
export function prepareAuthoring(context, { baseDir } = {}) {
  const defaults={schemaVersion:1,id:'writing-authoring/default',priority:0,constraints:['../SKILL.md','review.md','authoring-contract.md','principles.md','rhetorical-antipatterns.md','reader-actions-evidence.md'].map(name=>readFileSync(new URL('../../references/'+name,import.meta.url),'utf8')),instructions:['profiles.md'].map(name=>readFileSync(new URL('../../references/'+name,import.meta.url),'utf8')),voice:{}}
  return prepare(context, {defaults, readStyles:readStyleSources, render:renderInstructions, baseDir})
}
