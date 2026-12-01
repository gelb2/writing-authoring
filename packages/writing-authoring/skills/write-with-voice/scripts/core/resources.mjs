function textValue(text) {
  if(typeof text!=='string')throw new TypeError('text must be a string')
  if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text))throw new Error('Invalid resource character')
  return text
}
const xml=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
const quoted=text=>JSON.stringify(text)
export function encodeText(text,format) {
  textValue(text)
  if(format==='html-text'||format==='xml-text')return xml(text)
  if(format==='ios-string'||format==='json-string')return quoted(text)
  if(format==='swift-string')return '"'+text.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\n','\\n').replaceAll('\r','\\r').replaceAll('\t','\\t')+'"'
  if(format==='android-string')return '"'+xml(text.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll("'","\\'").replaceAll('\n','\\n').replaceAll('\r','\\r').replaceAll('\t','\\t').replace(/^([@?])/,'\\$1'))+'"'
  throw new Error('Unknown text encoding')
}
export function renderStringResources(strings,{format,pluralGroups={}}={}) {
  if(!strings||typeof strings!=='object'||Array.isArray(strings)||Object.values(strings).some(s=>typeof s!=='string'))throw new TypeError('Invalid strings')
  if(!pluralGroups||typeof pluralGroups!=='object'||Array.isArray(pluralGroups))throw new TypeError('Invalid plural groups')
  const used=new Set(),names=new Set(Object.keys(strings)),groups=Object.entries(pluralGroups)
  for(const [key,variants] of groups) {
    if(names.has(key)||!variants||typeof variants!=='object'||Array.isArray(variants)||!Object.hasOwn(variants,'other'))throw new Error('Plural group requires a unique name and other variant')
    for(const [quantity,slot] of Object.entries(variants)) {
      if(!['zero','one','two','few','many','other'].includes(quantity)||typeof slot!=='string'||!Object.hasOwn(strings,slot)||used.has(slot))throw new Error('Invalid plural variant')
      used.add(slot)
    }
  }
  if(format==='json')return JSON.stringify({strings,pluralGroups},null,2)
  if(format==='ios-strings') {
    if(groups.length)throw new Error('Use String Catalog or stringsdict for iOS plurals; flat strings cannot represent them')
    return Object.entries(strings).map(([key,value])=>`${encodeText(key,'ios-string')} = ${encodeText(value,'ios-string')};`).join('\n')+'\n'
  }
  if(format==='android-xml') {
    for(const key of [...names,...groups.map(([key])=>key)])if(!/^[a-z][a-z0-9_]*$/.test(key))throw new Error('Invalid Android resource name')
    return '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'+Object.entries(strings).filter(([key])=>!used.has(key)).map(([key,value])=>`  <string name="${key}">${encodeText(value,'android-string')}</string>`).join('\n')+'\n'+groups.map(([key,variants])=>`  <plurals name="${key}">\n`+Object.entries(variants).map(([q,slot])=>`    <item quantity="${q}">${encodeText(strings[slot],'android-string')}</item>`).join('\n')+'\n  </plurals>').join('\n')+'\n</resources>\n'
  }
  throw new Error('Unknown resource format')
}
