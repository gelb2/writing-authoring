export type TextEncoding = 'html-text'|'xml-text'|'ios-string'|'json-string'|'swift-string'|'android-string'
export function encodeText(text:string,format:TextEncoding):string
export function renderStringResources(strings:Record<string,string>,options:{format:'json'|'ios-strings'|'android-xml';pluralGroups?:Record<string,Partial<Record<'zero'|'one'|'two'|'few'|'many'|'other',string>> & {other:string}>}):string
