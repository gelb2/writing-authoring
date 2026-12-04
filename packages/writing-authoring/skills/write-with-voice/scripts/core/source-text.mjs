// Find the Korean text a reader can see in source code. Comments and identifiers are blanked.
// Line breaks keep their positions so findings can point at the original line.
const HANGUL=/[가-힣]/
const blank=text=>text.replace(/[^\n]/g,' ')

export function visibleText(source) {
  let output='',outside='',index=0
  const flush=()=>{
    // Outside string literals, Korean appears as markup text between tags and expressions.
    output+=outside.split(/([<>{}])/).map(part=>HANGUL.test(part)?part:blank(part)).join('')
    outside=''
  }
  while(index<source.length) {
    const pair=source.slice(index,index+2),quote=source[index]
    let end
    if(pair==='//'&&source[index-1]!==':') {
      end=source.indexOf('\n',index)
      if(end<0)end=source.length
      flush();output+=blank(source.slice(index,end))
    } else if(pair==='/*') {
      end=source.indexOf('*/',index+2)
      end=end<0?source.length:end+2
      flush();output+=blank(source.slice(index,end))
    } else if(quote==='"'||quote==="'"||quote==='`') {
      end=literalEnd(source,index,quote)
      if(end<0){outside+=quote;index++;continue}
      const literal=source.slice(index,end)
      flush();output+=HANGUL.test(literal)?' '+literal.slice(1,-1).replace(/\$\{[^}]*\}/g,blank)+' ':blank(literal)
    } else {outside+=quote;index++;continue}
    index=end
  }
  flush()
  return output
}

function literalEnd(source,start,quote) {
  for(let index=start+1;index<source.length;index++) {
    if(source[index]==='\\'){index++;continue}
    if(source[index]===quote)return index+1
    // An apostrophe in markup text is not an open string.
    if(source[index]==='\n'&&quote!=='`')return -1
  }
  return -1
}
