const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const placeholderPattern=/%(?:\d+\$)?(?:[-+0 #]*\d*(?:\.\d+)?)?(?:(?:hh|ll|[hljztL])?[@sSdiuoxXfFeEgGaAcCp])|\$?\{(?:[A-Za-z_][\w.]*|\d+)\}/g
export function placeholders(text) {
  if(typeof text!=='string')throw new TypeError('text must be a string')
  return text.replace(/%%/g,'').match(placeholderPattern)??[]
}
const counts=tokens=>tokens.reduce((m,t)=>(m[t]=(m[t]??0)+1,m),Object.create(null))
export function normalizeTextContracts(slots, contracts={}) {
  if(!plain(contracts)||Object.keys(contracts).some(k=>!slots.includes(k)))throw new TypeError('Unknown text contract slot')
  return Object.fromEntries(slots.map(key=>{
    const c=Object.hasOwn(contracts,key)?contracts[key]:{}
    if(!plain(c)||Object.keys(c).some(k=>!['allowEmpty','maxLength','singleLine','placeholders','format'].includes(k)))throw new TypeError('Invalid text contract')
    if(c.allowEmpty!==undefined&&typeof c.allowEmpty!=='boolean'||c.singleLine!==undefined&&typeof c.singleLine!=='boolean'||c.maxLength!==undefined&&(!Number.isSafeInteger(c.maxLength)||c.maxLength<1)||c.placeholders!==undefined&&(!Array.isArray(c.placeholders)||c.placeholders.some(t=>typeof t!=='string'||!t))||c.format!==undefined&&!['plain','markdown','html'].includes(c.format))throw new TypeError('Invalid text contract value')
    return [key,{allowEmpty:false,format:'plain',...structuredClone(c)}]
  }))
}
export function validateText(strings, contracts) {
  const issues=[]
  for(const [key,c] of Object.entries(contracts)) {
    const text=strings[key]
    if(typeof text!=='string'){issues.push(`${key}: missing string`);continue}
    if(!c.allowEmpty&&!text.trim())issues.push(`${key}: empty text`)
    if(c.maxLength!==undefined&&[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].length>c.maxLength)issues.push(`${key}: exceeds ${c.maxLength} graphemes`)
    if(c.singleLine&&/[\r\n\u2028\u2029]/u.test(text))issues.push(`${key}: line break`)
    if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(text)||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text))issues.push(`${key}: invalid text character`)
    if(c.format==='plain'&&/<\/?[A-Za-z][^>]*>|<!--/u.test(text))issues.push(`${key}: markup in plain text`)
    if(c.placeholders) {
      const expected=counts(c.placeholders),actual=Object.create(null)
      // Mask whole custom tokens before parsing standard ones inside them (e.g. {{name}}).
      let remaining=text
      for(const token of [...new Set(c.placeholders)].filter(t=>!placeholders(t).includes(t)).sort((a,b)=>b.length-a.length)) {
        actual[token]=remaining.split(token).length-1
        remaining=remaining.split(token).join(' '.repeat(token.length))
      }
      Object.assign(actual,counts(placeholders(remaining)))
      if([...new Set([...Object.keys(expected),...Object.keys(actual)])].some(k=>expected[k]!==actual[k]))issues.push(`${key}: placeholder types or counts changed`)
    }
  }
  return issues
}
