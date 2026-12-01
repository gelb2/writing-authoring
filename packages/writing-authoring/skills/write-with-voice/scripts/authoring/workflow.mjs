import {createAuthoringWorkflow as createDraft} from './draft.mjs'
import {normalizeTextContracts,validateText} from '../core/text-contract.mjs'

import {validationPorts,inspectCandidate} from './ports.mjs'
import {reviewRules,makeReviewRequest,reviewIssues} from './review.mjs'
export function createAuthoringWorkflow({prepare,write,review,consume,checks,options,maxRevisions=1,maxRequestCharacters=120000}) {
  if(![prepare,write,consume].every(f=>typeof f==='function')||review!==undefined&&typeof review!=='function')throw new TypeError('prepare, write, consume and optional review must be functions')
  if(!Number.isSafeInteger(maxRevisions)||maxRevisions<0||!Number.isSafeInteger(maxRequestCharacters)||maxRequestCharacters<1000)throw new TypeError('Invalid review limits')
  const inspections=validationPorts(checks)
  // Validate workflow options now, even before the first invocation.
  createDraft({prepare,write,consume,options})
  const bounded=request=>{if(JSON.stringify(request).length>maxRequestCharacters)throw new Error('Authoring request exceeds maxRequestCharacters');return request}
  return async function author(context) {
    const original=structuredClone(context),slots=original.slots??['body']
    if(!Array.isArray(slots)||!slots.length||slots.some(s=>typeof s!=='string'||!s.trim())||new Set(slots).size!==slots.length)throw new Error('slots must contain unique nonempty names')
    const fromSources=original.rewriteFromSources ?? false
    if(typeof fromSources!=='boolean')throw new TypeError('Invalid rewriteFromSources')
    const task=fromSources
      ? original.task+'\n최신 요청과 제공 원본에서 논점, 사례, 문단 순서를 새로 정한다. 이전 응답이나 초안의 논지·구성·문구를 기본값으로 삼지 않는다. 원문의 표현과 순서가 현재 요청과 내용에 맞으면 유지할 수 있다. 확인된 사실·수치·인용과 명시적으로 보존할 내용을 유지한다.'
      : original.task
    const contracts=normalizeTextContracts(slots,original.textContracts)
    // One policy snapshot for both writing and review throughout the operation.
    let snapshot,writeRequest,previousStrings,issues=[]
    const reviews=[],checkResults=[]
    const frozenPrepare=async request=>{
      if(!snapshot)snapshot=structuredClone(await prepare(structuredClone({...original,conflictPolicy:request.conflictPolicy})))
      return {...structuredClone(snapshot),input:{...structuredClone(snapshot.input),task:request.task}}
    }
    for(let attempt=1;attempt<=maxRevisions+1;attempt++) {
      const draft=createDraft({prepare:frozenPrepare,options,write:async r=>{
        r.input.textContracts=structuredClone(contracts)
        if(previousStrings&&!fromSources)r.input.revision={candidate:structuredClone(previousStrings),issues:[...issues]}
        r.phase='write'
        writeRequest=structuredClone(r)
        return write(bounded(r))
      },consume:s=>s})
      const result=await draft({...original,task:task+'\n각 문구의 지정 조건을 지킨다.\n문자열 조건 / Text contracts: '+JSON.stringify(contracts)+'\n수정 지적 / Revision issues: '+JSON.stringify(issues)})
      if(result.status!=='delivered')return result
      previousStrings=structuredClone(result.strings)
      issues=validateText(result.strings,contracts)
      if(!issues.length) {
        const checked=await inspectCandidate(inspections,original,result.strings,attempt)
        issues=checked.issues
        checkResults.push({attempt,candidate:structuredClone(result.strings),checks:checked.evidence})
      }
      if(!issues.length) {
        const rules=reviewRules(snapshot.policy,task,contracts)
        for(let pass=1;pass<=2;pass++) {
          const request=bounded(makeReviewRequest({instructions:writeRequest.instructions,input:{...writeRequest.input,task},candidate:result.strings,rules,pass}))
          const verdict=await (review??write)(structuredClone(request))
          issues=reviewIssues(request,verdict)
          reviews.push({attempt,pass,candidate:structuredClone(result.strings),verdict:structuredClone(verdict)})
          if(issues.length)break
        }
      }
      if(!issues.length) {
        const strings=Object.freeze({...result.strings})
        const value=await consume(strings)
        return {...result,strings,value,attempts:attempt,reviewed:true,reviews,checkResults}
      }
      if(attempt>maxRevisions)return {status:'blocked',reason:'review',issues:[...issues],attempts:attempt,reviews,checkResults}
    }
  }
}
