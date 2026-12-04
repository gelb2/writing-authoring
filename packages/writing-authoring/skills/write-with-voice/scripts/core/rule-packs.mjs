// Phrase rules owned by the host or selected from this package. No filesystem or application imports.
import {proseLines} from './audit.mjs'
import {visibleText} from './source-text.mjs'

const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const text=value=>typeof value==='string'&&!!value.trim()
const identifier=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)
const only=(value,keys)=>object(value)&&Object.keys(value).every(key=>keys.includes(key))
const CODE=/\.(?:[cm]?[jt]sx?|swift|kts?|java|dart|vue|svelte)$/i

export function validateRulePack(pack) {
  if(!only(pack,['schemaVersion','id','description','rules'])||pack.schemaVersion!==1||!identifier(pack.id)||!Array.isArray(pack.rules)||!pack.rules.length)throw new Error('Invalid rule pack: '+(pack?.id??'unknown'))
  const ids=new Set()
  for(const rule of pack.rules) {
    if(!only(rule,['id','pattern','message','severity'])||!identifier(rule.id)||ids.has(rule.id)||!text(rule.pattern)||!text(rule.message)||![undefined,'block','review'].includes(rule.severity))throw new Error(`Invalid or duplicate rule: ${pack.id}/${rule?.id}`)
    new RegExp(rule.pattern,'giu')
    ids.add(rule.id)
  }
  return pack
}

export function matchesPath(glob,path) {
  if(!text(glob)||/[\\{}!]/.test(glob)||glob.startsWith('/'))throw new Error('Use a relative path pattern with *, ** or ?: '+glob)
  const pattern=glob.match(/\*\*\/|\*\*|\*|\?|[^*?]/gu).map(part=>({'**/':'(?:.*/)?','**':'.*','*':'[^/]*','?':'[^/]'})[part]??part.replace(/[.+^$()|[\]]/g,'\\$&')).join('')
  return new RegExp('^'+pattern+'$','u').test(path.normalize('NFC'))
}

// Join wrapped prose lines so a sentence split over two lines is still one sentence.
function prose(value) {
  return proseLines(value).join('\n').replace(/[*_~]/g,'').replace(/(?<=\S[^\S\n]*)\n(?=[^\S\n]*[^\s#|>-])/g,'\r')
}

export function inspectText(value,packs,{path=''}={}) {
  if(typeof value!=='string')throw new TypeError('text must be a string')
  const clean=value.replace(/\r\n?/g,'\n').replace(/\p{Cf}/gu,'').normalize('NFC')
  const target=CODE.test(path)?visibleText(clean):prose(clean)
  const findings=[]
  for(const pack of packs)for(const rule of pack.rules)for(const hit of target.matchAll(new RegExp(rule.pattern,'giu'))) {
    if(!hit[0])continue
    findings.push({ruleId:pack.id+'/'+rule.id,severity:rule.severity??'block',message:rule.message,path,line:target.slice(0,hit.index).split(/[\n\r]/).length,excerpt:hit[0].replace(/\s+/g,' ').trim()})
  }
  return findings.sort((a,b)=>a.line-b.line)
}

// Adapts rule packs to the existing candidate check port.
export function createRuleCheck({id='writing-rules',packsFor}) {
  return {id,inspect:({context,candidate})=>{
    const packs=packsFor(context.surface??'ui')
    return {issues:Object.entries(candidate).flatMap(([slot,value])=>inspectText(value,packs).filter(finding=>finding.severity==='block').map(finding=>`${slot}: ${finding.message} (${finding.excerpt})`))}
  }}
}
