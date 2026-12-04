import { readFileSync } from 'node:fs'
import { prepareAuthoring as prepare } from '../authoring/prepare.mjs'
import { readStyleSources } from './style-files.mjs'
import { renderInstructions } from './instructions.mjs'
// Extra rules are sent only for the medium being written.
const media=['ui','public','report','proposal','voice','conversation']
export function prepareAuthoring(context, { baseDir } = {}) {
  const surface=context?.surface ?? 'ui'
  const defaults={schemaVersion:1,id:'writing-authoring/default',priority:0,constraints:['../SKILL.md','review.md','authoring-contract.md','principles.md','rhetorical-antipatterns.md','reader-actions-evidence.md'].map(name=>readFileSync(new URL('../../references/'+name,import.meta.url),'utf8')),instructions:['profiles.md',...(media.includes(surface)?['media/'+surface+'.md']:[])].map(name=>readFileSync(new URL('../../references/'+name,import.meta.url),'utf8')),voice:{}}
  return prepare(context, {defaults, readStyles:readStyleSources, render:renderInstructions, baseDir})
}
