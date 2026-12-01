import ts from 'typescript'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const project=fileURLToPath(new URL('../',import.meta.url))
const runtime='packages/writing-authoring/skills/write-with-voice/scripts'
const slash=value=>value.split(path.sep).join('/')
const pure=file=>new RegExp('^'+runtime+'/(core|authoring)/').test(slash(file))
export function inspectModule(file,source,{exists=()=>true}={}) {
 const result=[],name=slash(file),ast=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS)
 const report=(node,reason)=>result.push({file:name,line:ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1,reason})
 const edge=(node,specifier)=>{
  if(!specifier||!ts.isStringLiteralLike(specifier)){report(node,'Computed module dependency');return}
  const target=specifier.text
  if(!target.startsWith('./')&&!target.startsWith('../')){report(node,'External dependency: '+target);return}
  const resolved=slash(path.normalize(path.join(path.dirname(name),target)))
  if(!pure(resolved)&&resolved!==runtime+'/contracts.mjs'){report(node,'Dependency crosses core boundary: '+target);return}
  const declaration=resolved.replace(/\.mjs$/,'.d.mts')
  if(!exists(resolved)&&!exists(declaration))report(node,'Missing dependency: '+target)
 }
 const visit=node=>{
  if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node)){if(node.moduleSpecifier)edge(node,node.moduleSpecifier)}
  if(ts.isImportTypeNode(node))edge(node,ts.isLiteralTypeNode(node.argument)?node.argument.literal:node.argument)
  if(ts.isCallExpression(node)){
   if(node.expression.kind===ts.SyntaxKind.ImportKeyword)edge(node,node.arguments[0])
   if(ts.isIdentifier(node.expression)&&['require','eval','Function'].includes(node.expression.text))report(node,'Ambient module or code loader: '+node.expression.text)
  }
  if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='Function')report(node,'Ambient code loader: Function')
  if((ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node))&&ts.isIdentifier(node.expression)&&['process','globalThis','global','Deno','Bun'].includes(node.expression.text))report(node,'Host global access: '+node.expression.text)
  ts.forEachChild(node,visit)
 }
 for(const error of ast.parseDiagnostics)result.push({file:name,line:1,reason:ts.flattenDiagnosticMessageText(error.messageText,' ')})
 visit(ast)
 return result
}
export function inspectArchitecture(root=project) {
 const files=[]
 const walk=dir=>{for(const entry of readdirSync(path.join(root,dir),{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(/\.(mjs|mts)$/.test(file))files.push(file)}}
 for(const dir of ['core','authoring'])walk(path.join(runtime,dir))
 files.push(path.join(runtime,'contracts.d.mts'))
 return {files:files.map(slash),issues:files.flatMap(file=>inspectModule(file,readFileSync(path.join(root,file),'utf8'),{exists:target=>existsSync(path.join(root,target))}))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const result=inspectArchitecture();console.log(JSON.stringify(result,null,2));if(result.issues.length)process.exitCode=1
}
