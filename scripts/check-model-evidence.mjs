// Independent fixture assertions; never included in model prompts or the package gate.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const [fixtureFile,runDirectory]=process.argv.slice(2)
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const fixture=read(fixtureFile),result=read(path.join(runDirectory,'result.json'))
assert.equal(result.status,'delivered')
assert.equal(result.reviews.at(-2).pass,1);assert.equal(result.reviews.at(-1).pass,2)
assert.deepEqual(result.reviews.at(-2).candidate,result.reviews.at(-1).candidate)
assert.deepEqual(result.reviews.at(-1).candidate,result.strings)
for(const receipt of result.reviews.slice(-2))for(const row of [...receipt.verdict.units,...receipt.verdict.rules])assert.ok(!['violation','uncertain'].includes(row.status))
let knownFailures=null
if(fixture.expectedRejectedSentences) {
 const calls=path.join(runDirectory,'calls')
 const name=readdirSync(calls).filter(name=>name.endsWith('-request.json')).sort().find(name=>read(path.join(calls,name)).input.units)
 const request=read(path.join(calls,name)),response=read(path.join(calls,name.replace('request','response')))
 knownFailures=fixture.expectedRejectedSentences.map(sentence=>{
  const unit=request.input.units.find(u=>u.text.trim()===sentence);assert.ok(unit)
  const verdict=response.units.find(u=>u.id===unit.id)
  assert.equal(verdict.status,'violation');assert.equal(verdict.necessity,'redundant')
  assert.ok(!Object.values(result.strings).some(s=>s.includes(sentence)))
  return {sentence,detected:true,removed:true}
 })
 const original=fixture.initialCandidate.body
 for(const url of original.match(/https?:\/\/[^)\s]+/g)??[])assert.ok(result.strings.body.includes(url))
 assert.ok(result.strings.body.includes('She was Dolores on the dotted line.'))
}
if(fixture.id==='required-content-control') {
 assert.match(result.strings.deletion,/복구.*(?:없|불가)/)
 assert.match(result.strings.setup,/담당자.*(?:처리|설정)/)
 assert.match(result.strings.setup,/본인 확인/)
 assert.match(result.strings.setup,/비용.*(?:확인.*(?:않|중)|미확인)/)
 assert.match(result.strings.report,/12/);assert.match(result.strings.report,/11.*통과/);assert.match(result.strings.report,/1개.*실패/)
 assert.match(result.strings.report,/배포.*(?:않|미실행)/)
}
writeFileSync(path.join(runDirectory,'fixture-check.json'),JSON.stringify({passed:true,knownFailures,checks:['same candidate passed twice','no final violation or uncertainty','fixture content assertions']},null,2))
console.log(JSON.stringify({passed:true,knownFailuresDetected:knownFailures?.length??null}))
