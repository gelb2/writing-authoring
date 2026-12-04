import {openingFence, closesFence} from './markdown.mjs'
// Preserve offsets and never rewrite source. Ignore Markdown syntax/data, not its prose.
export function proseLines(text) {
  // An unclosed first divider is ordinary Markdown, not metadata.
  let fence = null, yaml = /^---\r?\n(?:[^]*?\r?\n)?(?:---|\.\.\.)[^\S\n]*(?:\r?\n|$)/.test(text)
  return text.split(/\r?\n/).map((line, index) => {
    if (yaml) { if (index > 0 && /^(---|\.\.\.)\s*$/.test(line)) yaml = false; return '' }
    if (fence) { if (closesFence(line, fence)) fence=null; return '' }
    const marker = openingFence(line)
    if (marker) { fence=marker; return '' }
    if (/^\s*>/.test(line)) return ''
    return line.replace(/`+[^`]*`+/g, m=>' '.repeat(m.length)).replace(/\]\([^)]*\)/g,m=>' '.repeat(m.length))
  })
}
export function auditTextWithRules(text, ruleSet, { profile = 'public', file = '<text>' } = {}) {
  if (typeof text !== 'string') throw new TypeError('text must be a string')
  if (!ruleSet.profiles.includes(profile)) throw new Error(`Unknown profile: ${profile}`)
  const findings=[];let opening=true
  proseLines(text).forEach((line,index)=>{
    const prose=line.trim();if(!prose)return
    for(const rule of ruleSet.rules){
      if(!rule.profiles.includes(profile)||(rule.openingOnly&&!opening))continue
      const re=new RegExp(rule.pattern,'gu')
      const target=rule.openingOnly?line.trimStart():line
      const offset=line.length-target.length
      for(const hit of target.matchAll(re)) findings.push({ruleId:rule.id,file,line:index+1,column:offset+hit.index+1,excerpt:hit[0],message:rule.message,severity:'review'})
    }
    if(!/^#{1,6}\s/.test(prose))opening=false
  })
  return {profile,file,findings,requiresReview:findings.length>0,scope:'Known phrase checks only; factuality, meaning and voice need source comparison.'}
}
