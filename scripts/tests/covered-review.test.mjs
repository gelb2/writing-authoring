import test from 'node:test'
import assert from 'node:assert/strict'
import {validateCoverage} from '../covered-review.mjs'
test('coverage rejects omitted, invented and duplicated units instead of approving partial review',()=>{
 const expected=[{id:'a'},{id:'b'}]
 for(const actual of [[{id:'a'}],[{id:'a'},{id:'a'}],[{id:'a'},{id:'c'}],null])assert.throws(()=>validateCoverage(expected,actual,'sentence'),/coverage/)
 assert.doesNotThrow(()=>validateCoverage(expected,[{id:'b'},{id:'a'}],'sentence'))
 assert.deepEqual(expected,[{id:'a'},{id:'b'}])
})
