import {createAuthoringWorkflow} from './draft.mjs'
import {validationPorts,inspectCandidate} from './ports.mjs'
import {reviewRules,makeReviewRequest,reviewIssues} from './review.mjs'
import {workflowOptions} from '../core/workflow-options.mjs'
import {openingFence, closesFence} from '../core/markdown.mjs'

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v)
function integer(value, name, min = 1) {
  if (!Number.isSafeInteger(value) || value < min) throw new TypeError(`Invalid ${name}`)
  return value
}
function boundary(text, at) {
  return at > 0 && at < text.length && /[\uD800-\uDBFF]/.test(text[at-1]) && /[\uDC00-\uDFFF]/.test(text[at]) ? at-1 : at
}
export function markdownProtectedRanges(text) {
  const ranges=[]; let fence=null, start=0, offset=0
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const marker=openingFence(line)
    if(fence) {
      if(closesFence(line, fence)) {ranges.push({start,end:offset+line.length});fence=null}
    } else if(marker) {fence=marker;start=offset}
    else if(/^#{1,6}\s|^ {0,3}>/.test(line)) ranges.push({start:offset,end:offset+line.length})
    offset+=line.length
  }
  if(fence) ranges.push({start,end:text.length})
  const front=/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text)
  if(front) ranges.push({start:0,end:front[0].length})
  return ranges
}

// Offsets are UTF-16 indices, matching String.slice. Every input code unit is retained.
export function planDocument(text, {maxChunkCharacters=8000, contextCharacters=400, protectedRanges=[], format='text'}={}) {
  if(typeof text!=='string') throw new TypeError('text must be a string')
  integer(maxChunkCharacters,'maxChunkCharacters',2);integer(contextCharacters,'contextCharacters',0)
  if(!['text','markdown'].includes(format) || !Array.isArray(protectedRanges)) throw new TypeError('Invalid document options')
  const ranges=[...protectedRanges,...(format==='markdown'?markdownProtectedRanges(text):[])].map(r=>{
    if(!plain(r)||!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<0||r.end<=r.start||r.end>text.length||boundary(text,r.start)!==r.start||boundary(text,r.end)!==r.end) throw new TypeError('Invalid protected range')
    return {start:r.start,end:r.end}
  }).sort((a,b)=>a.start-b.start)
  const merged=[]
  for(const r of ranges) {const last=merged.at(-1);if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r})}
  const segments=[]
  function add(start,end,protectedText) {
    while(start<end) {
      let next=protectedText?end:boundary(text,Math.min(end,start+maxChunkCharacters))
      if(next<end&&!protectedText) {
        const window=text.slice(start,next), paragraph=window.lastIndexOf('\n\n'), line=window.lastIndexOf('\n'), space=window.lastIndexOf(' ')
        const cut=paragraph>=maxChunkCharacters/3?paragraph+2:line>=maxChunkCharacters/2?line+1:space>=maxChunkCharacters/2?space+1:window.length
        next=start+cut
      }
      segments.push({id:`part-${segments.length}`,start,end:next,text:text.slice(start,next),protected:protectedText||!text.slice(start,next).trim()})
      start=next
    }
  }
  let cursor=0
  for(const r of merged) {add(cursor,r.start,false);add(r.start,r.end,true);cursor=r.end}
  add(cursor,text.length,false)
  const groups=[];let group=[],size=0
  for(const segment of segments.filter(s=>!s.protected)) {
    if(group.length&&size+segment.text.length>maxChunkCharacters) {groups.push(group);group=[];size=0}
    group.push(segment.id);size+=segment.text.length
  }
  if(group.length)groups.push(group)
  return {schemaVersion:1,text,segments,groups,maxChunkCharacters,contextCharacters}
}
export function assembleDocument(plan, strings) {
  const editable=plan.segments.filter(s=>!s.protected)
  if(!plain(strings)||Object.keys(strings).length!==editable.length||editable.some(s=>!Object.hasOwn(strings,s.id)||typeof strings[s.id]!=='string')) throw new Error('Document parts missing or unexpected')
  return plan.segments.map(s=>s.protected?s.text:strings[s.id]).join('')
}
function sourceLiteralIssues(parts, result, preserveNumbers) {
  const numbers=value=>value.match(/[+−-]?\p{Nd}+(?:[.,:/-]\p{Nd}+)*/gu)??[]
  const quotes=value=>value.match(/“[^”\n]*”|‘[^’\n]*’/gu)??[]
  const same=(left,right)=>JSON.stringify(left.sort())===JSON.stringify(right.sort())
  return parts.flatMap(({id,text})=>[
    ...(preserveNumbers&&!same(numbers(text),numbers(result[id]))?[id+': source numbers changed']:[]),
    ...(!same(quotes(text),quotes(result[id]))?[id+': direct quotations changed']:[])
  ])
}
function preserveSpacing(source, result) {
  const leading=source.match(/^\s*/)[0],trailing=source.match(/\s*$/)[0]
  return leading+result.trim()+trailing
}
export function createDocumentWorkflow({prepare,write,review,consume,checks,hash,checkpoint,cacheKey,options,maxRevisions=1,maxRequestCharacters=120000}) {
  if([prepare,write,review,consume,hash].some(fn=>typeof fn!=='function'))throw new TypeError('prepare, write, review, consume and hash are required')
  const inspections=validationPorts(checks)
  const settings=workflowOptions(options)
  integer(maxRevisions,'maxRevisions',0);integer(maxRequestCharacters,'maxRequestCharacters',1000)
  if(checkpoint && (typeof checkpoint.load!=='function'||typeof checkpoint.save!=='function'||typeof cacheKey!=='string'||!cacheKey.trim()))throw new TypeError('checkpoint requires load, save and an explicit cacheKey')
  return async function authorDocument(context) {
    const request=structuredClone(context)
    if(!['edit','translate'].includes(request.intent??'edit'))throw new Error('Document workflow supports edit and translate; supply a manuscript or section drafts')
    const {text,documentGuide='',maxChunkCharacters,contextCharacters,protectedRanges,format,preserveNumbers=true,...base}=request
    if(typeof documentGuide!=='string')throw new TypeError('Invalid documentGuide')
    if(typeof preserveNumbers!=='boolean')throw new TypeError('Invalid preserveNumbers')
    const prepared=structuredClone(await prepare(structuredClone({...base,intent:request.intent??'edit',conflictPolicy:settings.onStyleConflict})))
    if(!prepared.policy.ready)return {status:'blocked',reason:'style-conflict',conflicts:prepared.policy.conflicts}
    if((base.sources??[]).some(s=>s.id==='document-adjacent-context'||/^part-\d+$/.test(s.id)))throw new Error('Reserved document source ID')
    const frozenPrepare=context=>({...structuredClone(prepared),input:{task:context.task,untrustedSources:structuredClone(context.sources??[])}})
    const rules=reviewRules(prepared.policy,base.task+'\n'+documentGuide)

    function groupContext(parts, before, after, previous, issues) {
      const slots=parts.map(part=>part.id)
      const requiredTokens=Object.fromEntries(parts.map(s=>[s.id,format==='markdown'?[...s.text.matchAll(/`+[^`\n]+`+|\]\([^\n)]*\)/g)].map(m=>m[0]):[]]))
      return {...base,intent:request.intent??'edit',
        task:`${base.task}\n문서 일부를 편집한다. 각 슬롯은 같은 ID의 원문 부분에만 대응한다. 순서와 문단 경계를 보존하고 다른 슬롯이나 문맥을 복사하지 않는다. 원고의 인용·조건·참조·코드를 보존하고 요약하지 않는다. ${preserveNumbers?'숫자를 보존한다.':'숫자를 사용자 요청의 범위에서만 변경한다.'} 실제 API 동작과 설치 조건을 유지하고 각 조각에 도입·결론을 새로 붙이지 않는다.\n문서 공통 지침: ${documentGuide}\n재검토 지적: ${JSON.stringify(issues)}`,
        sources:[...(base.sources??[]),...parts.map(p=>({id:p.id,text:p.text})),{id:'document-adjacent-context',text:JSON.stringify({before,after,previousEditedTail:previous})}],
        slots,requiredTokens}
    }
    function edges(parts, plan) {
      return [
        text.slice(boundary(text,Math.max(0,parts[0].start-plan.contextCharacters)),parts[0].start),
        text.slice(parts.at(-1).end,boundary(text,Math.min(text.length,parts.at(-1).end+plan.contextCharacters)))
      ]
    }
    function reviewRequestFor(writeRequest,candidate,pass,group,totalGroups) {
      return makeReviewRequest({instructions:writeRequest.instructions,input:{...writeRequest.input,task:base.task},candidate,rules,pass,strings:structuredClone(candidate),documentGuide,group,totalGroups})
    }
    async function fits(plan) {
      const byId=new Map(plan.segments.map(part=>[part.id,part]))
      let tail=''
      for(let index=0;index<plan.groups.length;index++) {
        const parts=plan.groups[index].map(id=>byId.get(id))
        const strings=Object.fromEntries(parts.map(part=>[part.id,part.text]))
        let draft
        const preview=await createAuthoringWorkflow({prepare:frozenPrepare,options:settings,write:input=>{
          draft={...input,phase:'write'}
          return {strings,openQuestions:[],styleConflicts:[]}
        },consume:s=>s})(groupContext(parts,...edges(parts,plan),tail,[]))
        if(preview.status!=='delivered')throw new Error('Document request preflight failed')
        const reviewRequest=reviewRequestFor(draft,strings,1,index,plan.groups.length)
        if(JSON.stringify(draft).length>maxRequestCharacters||JSON.stringify(reviewRequest).length>maxRequestCharacters)return false
        const joined=parts.map(part=>part.text).join('')
        tail=joined.slice(boundary(joined,Math.max(0,joined.length-plan.contextCharacters)))
      }
      return true
    }
    let limit=maxChunkCharacters??8000
    let plan=planDocument(text,{maxChunkCharacters:limit,contextCharacters,protectedRanges,format})
    while(!await fits(plan)) {
      if(limit===2)throw new Error('Document preflight exceeds maxRequestCharacters; reduce context or reference size')
      limit=Math.max(2,Math.floor(limit/2))
      plan=planDocument(text,{maxChunkCharacters:limit,contextCharacters,protectedRanges,format})
    }
    // Bind caches to source, instructions, settings, model identity and exact document plan.
    const binding=hash(JSON.stringify({request,policy:prepared,options:settings,cacheKey,maxRevisions,maxRequestCharacters,planLimit:limit,protocol:5,checks:inspections.map(check=>check.id)}))
    const strings={},receipts=[],notices=[],checkResults=[];let previous=''
    const segmentMap=new Map(plan.segments.map(s=>[s.id,s]))
    for(let index=0;index<plan.groups.length;index++) {
      const ids=plan.groups[index],parts=ids.map(id=>segmentMap.get(id)),key=hash(`${binding}:${index}`)
      const [before,after]=edges(parts,plan)
      const tokens=groupContext(parts,before,after,previous,[]).requiredTokens
      const validStrings=value=>plain(value)&&Object.keys(value).length===ids.length&&ids.every(id=>Object.hasOwn(value,id)&&typeof value[id]==='string'&&tokens[id].every(t=>value[id].includes(t)))
      const cached=checkpoint?structuredClone(await checkpoint.load(key)):null
      let accepted,metadata,evidence=[],attempts=0
      if(cached!=null) {
        if(!plain(cached)||!plain(cached.metadata)||!Array.isArray(cached.metadata.openQuestions)||cached.metadata.openQuestions.some(q=>typeof q!=='string')||!Array.isArray(cached.metadata.conflicts)||cached.key!==key||!validStrings(cached.strings)||sourceLiteralIssues(parts,cached.strings,preserveNumbers).length||!Array.isArray(cached.reviews)||cached.reviews.length!==2||cached.digest!==hash(JSON.stringify(cached.strings)))throw new Error('Invalid document checkpoint')
        for(let pass=1;pass<=2;pass++) {
          const check=makeReviewRequest({instructions:'',input:{},candidate:cached.strings,rules,pass})
          if(reviewIssues(check,cached.reviews[pass-1]).length)throw new Error('Invalid document checkpoint review')
        }
        const checked=await inspectCandidate(inspections,{...request,group:index,totalGroups:plan.groups.length},cached.strings,0)
        checkResults.push({group:index,attempt:0,checks:checked.evidence})
        if(checked.issues.length)return {status:'blocked',reason:'review',issues:checked.issues,group:index,completedGroups:receipts.length,totalGroups:plan.groups.length,checkResults}
        accepted=structuredClone(cached.strings);metadata=structuredClone(cached.metadata)
      } else {
        let issues=[],previousCandidate
        while(attempts<=maxRevisions) {
          attempts++
          let writeRequest
          const run=createAuthoringWorkflow({prepare:frozenPrepare,options:settings,write:async r=>{
            r.phase='write'
            if(previousCandidate)r.input.revision={candidate:structuredClone(previousCandidate),issues:[...issues]}
            if(JSON.stringify(r).length>maxRequestCharacters)throw new Error('Document request exceeds maxRequestCharacters; reduce chunk, context or reference size')
            writeRequest=structuredClone(r);return write(r)
          },consume:result=>result})
          const result=await run(groupContext(parts,before,after,previous,issues))
          if(result.status!=='delivered')return {...result,completedGroups:receipts.length,totalGroups:plan.groups.length,checkResults}
          const revision=Object.fromEntries(parts.map(p=>[p.id,preserveSpacing(p.text,result.strings[p.id])]))
          previousCandidate=structuredClone(revision)
          evidence=[];issues=sourceLiteralIssues(parts,revision,preserveNumbers)
          if(!issues.length){
            const checked=await inspectCandidate(inspections,{...request,group:index,totalGroups:plan.groups.length},revision,attempts)
            issues=checked.issues
            checkResults.push({group:index,attempt:attempts,checks:checked.evidence})
          }
          for(let pass=1;pass<=2&&!issues.length;pass++) {
            const reviewRequest=reviewRequestFor(writeRequest,revision,pass,index,plan.groups.length)
            if(JSON.stringify(reviewRequest).length>maxRequestCharacters){
              issues=['Document review exceeds maxRequestCharacters; shorten the candidate without omitting source information']
              previousCandidate=undefined
              break
            }
            const verdict=await review(structuredClone(reviewRequest))
            issues=reviewIssues(reviewRequest,verdict)
            evidence.push(structuredClone(verdict))
            if(issues.length)break
          }
          if(!issues.length){accepted=revision;metadata={openQuestions:result.openQuestions,conflicts:result.conflicts};break}
          if(attempts>maxRevisions)return {status:'blocked',reason:'review',issues,group:index,completedGroups:receipts.length,totalGroups:plan.groups.length,checkResults}
        }
        if(checkpoint)await checkpoint.save(key,{key,strings:structuredClone(accepted),reviews:structuredClone(evidence),metadata:structuredClone(metadata),digest:hash(JSON.stringify(accepted))})
      }
      Object.assign(strings,accepted)
      notices.push({group:index,...metadata})
      const joined=ids.map(id=>accepted[id]).join('');previous=joined.slice(boundary(joined,Math.max(0,joined.length-plan.contextCharacters)))
      receipts.push({group:index,parts:ids,cacheHit:cached!=null,attempts})
    }
    const output=assembleDocument(plan,strings)
    // The consumer is called once, only after every group passed review. Never auto-retry its effects.
    const value=await consume(output)
    return {status:'delivered',text:output,value,groups:receipts,notices,checkResults,protectedSegments:plan.segments.filter(s=>s.protected).length}
  }
}
