import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
export {validateCoverage} from '../packages/writing-authoring/skills/write-with-voice/scripts/authoring/review.mjs'
// Optional recording adapter. Coverage enforcement now belongs to the package.
export function createCoveredReviewer({generate,directory}) {
 mkdirSync(directory,{recursive:true});let round=0
 return async request=>{
  const prefix=String(++round).padStart(2,'0')
  writeFileSync(path.join(directory,prefix+'-input.json'),JSON.stringify(request.input,null,2))
  const result=await generate(request)
  writeFileSync(path.join(directory,prefix+'-result.json'),JSON.stringify(result,null,2))
  return result
 }
}
