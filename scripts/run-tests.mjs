import {readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
const root=fileURLToPath(new URL('../',import.meta.url))
const files=['packages/writing-authoring/tests','scripts/tests'].flatMap(directory=>readdirSync(resolve(root,directory)).filter(name=>name.endsWith('.test.mjs')).sort().map(name=>join(root,directory,name)))
const result=spawnSync(process.execPath,['--test',...files],{stdio:'inherit',cwd:root})
if(result.error)throw result.error
process.exitCode=result.status??1
