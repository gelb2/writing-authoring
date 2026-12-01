// Reuse model evidence only when the entire model request is byte-for-byte equivalent as JSON data.
import {readFileSync} from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
export function replayModel(directory) {
 let sequence=0
 return async ({instructions,input,outputSchema})=>{
  const id=String(++sequence).padStart(4,'0')
  const saved=JSON.parse(readFileSync(path.join(directory,id+'-request.json'),'utf8'))
  assert.deepEqual({instructions,input,outputSchema},saved,'Model inputs changed; a new live evaluation is required')
  return JSON.parse(readFileSync(path.join(directory,id+'-response.json'),'utf8'))
 }
}
