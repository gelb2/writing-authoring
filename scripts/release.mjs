import {checkDocumentMirrors} from './documents.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {writeZip} from './zip-store.mjs'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pkg=path.join(root,'packages/writing-authoring'),out=path.resolve(process.env.WRITING_RELEASE_DIR||path.join(root,'artifacts/release'))
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n'),hash=b=>createHash('sha256').update(b).digest('hex')
const manifest=()=>read(path.join(pkg,'package.json')),version=()=>manifest().version
function run(cmd,args,cwd=root){const r=spawnSync(cmd,args,{cwd,encoding:'utf8',shell:process.platform==='win32'&&cmd==='npm.cmd'});if(r.status!==0)throw new Error(`${cmd} failed (${r.status}): ${r.stderr}\n${r.stdout}`);return r.stdout}
const npm=(args,cwd)=>run(process.platform==='win32'?'npm.cmd':'npm',args,cwd)
function sourceFiles(files){
 return files.map(file=>({path:file.path,mode:file.mode,sha256:hash(fs.readFileSync(path.join(pkg,file.path)))})).sort((a,b)=>a.path.localeCompare(b.path))
}
function check(){
 const p=manifest(),v=p.version
 for(const host of ['claude','codex'])assert.equal(read(path.join(pkg,`.${host}-plugin/plugin.json`)).version,v)
 assert.equal(read(path.join(root,'.claude-plugin/marketplace.json')).plugins[0].version,v)
 assert.ok(fs.readFileSync(path.join(root,'README.md'),'utf8').includes(`https://img.shields.io/badge/version-${v}-blue`))
 assert.ok(fs.readFileSync(path.join(pkg,'README.md'),'utf8').includes(`https://img.shields.io/badge/version-${v}-blue`))
 for(const file of [path.join(root,'README.md'),path.join(pkg,'README.md'),path.join(pkg,'docs/INSTALLATION.md')]){
  const text=fs.readFileSync(file,'utf8').split('## 제작자의 변')[0]
  for(const match of text.matchAll(/writing-authoring-kit@(\d+\.\d+\.\d+(?:-[a-z0-9.]+)?)/g))assert.equal(match[1],v,'Installation version mismatch: '+path.relative(root,file))
 }
 assert.ok(fs.readFileSync(path.join(pkg,'LIFECYCLE.md'),'utf8').includes(`## ${v}`))
 const clean=file=>{const target=path.join(pkg,file);if(!fs.existsSync(target))return;if(fs.statSync(target).isDirectory()){for(const entry of fs.readdirSync(target))clean(path.join(file,entry));return}assert.ok(!/^(?:<<<<<<< |=======$|>>>>>>> )/m.test(fs.readFileSync(target,'utf8')),'Unresolved merge marker: '+file)}
 for(const file of p.files??[])clean(file)
 assert.equal(p.private,false,'Public release must not be private');assert.equal(p.publishConfig?.access,'public');assert.equal(p.publishConfig?.registry,'https://registry.npmjs.org/');assert.ok(p.repository?.url?.startsWith('git+https://github.com/'));assert.equal(p.license,'MIT');assert.ok(fs.readFileSync(path.join(pkg,'LICENSE'),'utf8').startsWith('MIT License'))
 for(const key of ['dependencies','optionalDependencies','peerDependencies'])assert.equal(Object.keys(p[key]||{}).length,0)
 for(const hook of ['preinstall','install','postinstall','prepare'])assert.equal(p.scripts?.[hook],undefined)
 checkDocumentMirrors(root)
 assert.ok(fs.readFileSync(path.join(pkg,'CHANGELOG.md'),'utf8').includes(`## ${v}`))
 console.log(`release check ${v}: PASS`)
}
function build(){
 check();fs.mkdirSync(out,{recursive:true})
 const entries=JSON.parse(npm(['pack',pkg,'--json','--pack-destination',out]))[0]
 const allowed=/^(bin\/|skills\/|agents\/|\.claude-plugin\/|\.codex-plugin\/|package\.json$|README\.md$|LIFECYCLE\.md$|NOTICE\.md$|LICENSE$|CHANGELOG\.md$|docs\/)/
 assert.ok(entries.files.every(f=>allowed.test(f.path)))
 assert.ok(entries.files.some(f=>f.path==='LICENSE'),'MIT license must be packed')
 for(const f of entries.files)assert.ok(!/(?:\/Users\/|\/home\/)[^\s/]+\//.test(fs.readFileSync(path.join(pkg,f.path),'utf8')),`Personal filesystem path: ${f.path}`)
 for(const [name,prefix] of [[`writing-authoring-${version()}.zip`,''],[`write-with-voice-${version()}.zip`,'skills/']]){
  const files=entries.files.filter(f=>!prefix||f.path.startsWith(prefix)).sort((a,b)=>a.path.localeCompare(b.path))
  const zipEntries=files.map(f=>({name:prefix?f.path.slice(prefix.length):'writing-authoring/'+f.path,data:fs.readFileSync(path.join(pkg,f.path))}))
  if(prefix)zipEntries.push({name:'write-with-voice/LICENSE',data:fs.readFileSync(path.join(pkg,'LICENSE'))})
  writeZip(path.join(out,name),zipEntries)
 }
 const files=[entries.filename,`writing-authoring-${version()}.zip`,`write-with-voice-${version()}.zip`]
 const artifacts=files.map(name=>({name,sha256:hash(fs.readFileSync(path.join(out,name)))}))
 const source=sourceFiles(entries.files)
 save(path.join(out,'manifest.json'),{version:version(),files:entries.files,source,sourceDigest:hash(JSON.stringify(source)),artifacts})
 fs.writeFileSync(path.join(out,'SHA256SUMS'),artifacts.map(a=>`${a.sha256}  ${a.name}`).join('\n')+'\n')
 console.log(`built ${version()} in ${out}`)
}
function verify(){
 check();const release=read(path.join(out,'manifest.json'));assert.equal(release.version,version())
 const current=sourceFiles(JSON.parse(npm(['pack',pkg,'--dry-run','--ignore-scripts','--json']))[0].files)
 assert.deepEqual(current,release.source,'Package source changed or build provenance missing; run release:build again')
 assert.equal(hash(JSON.stringify(current)),release.sourceDigest,'Build source digest mismatch; run release:build again')
 for(const a of release.artifacts)assert.equal(hash(fs.readFileSync(path.join(out,a.name))),a.sha256)
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'writing-release-')),logs=[]
 try{
  save(path.join(temp,'package.json'),{name:'isolated-consumer',private:true,type:'module'})
  const originals={'AGENTS.md':'user instructions','CLAUDE.md':'user voice','screen.swift':'Text("기존")','voice.md':'해요체로 쓴다.'}
  for(const [n,t] of Object.entries(originals))fs.writeFileSync(path.join(temp,n),t)
  const install=tar=>npm(['install','--offline','--ignore-scripts','--no-audit','--no-fund',tar],temp)
  const cli=path.join(temp,'node_modules/writing-authoring-kit/bin/cli.mjs')
  const lifecycle=(command,client)=>{const r=JSON.parse(run(process.execPath,[cli,command,'--client',client,'--target',temp],temp));logs.push({command,client,version:r.version??r.to});return r}
  let previous
  if(process.env.WRITING_PREVIOUS_TARBALL){install(path.resolve(process.env.WRITING_PREVIOUS_TARBALL));previous=run(process.execPath,[cli,'--version'],temp).trim();for(const c of ['codex','claude'])lifecycle('install',c)}
  install(path.join(out,release.artifacts.find(a=>a.name.endsWith('.tgz')).name))
  for(const c of ['codex','claude']){lifecycle(previous?'update':'install',c);assert.equal(lifecycle('doctor',c).version,version())}
  fs.copyFileSync(path.join(root,'scripts/release-consumer.mts'),path.join(temp,'check.mts'))
  run(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--module','NodeNext','--moduleResolution','NodeNext','--target','ES2022',path.join(temp,'check.mts')],temp)
  fs.copyFileSync(path.join(root,'scripts/release-consumer.mjs'),path.join(temp,'check.mjs'));run(process.execPath,['check.mjs'],temp)
  for(const c of ['codex','claude']){if(previous){lifecycle('rollback',c);assert.equal(lifecycle('doctor',c).version,previous)}lifecycle('uninstall',c)}
  for(const [n,t] of Object.entries(originals))assert.equal(fs.readFileSync(path.join(temp,n),'utf8'),t)
  npm(['uninstall','--offline','--ignore-scripts','--no-audit','--no-fund','writing-authoring-kit'],temp)
  save(path.join(out,'verification.json'),{passed:true,node:process.version,platform:process.platform,version:version(),sourceDigest:release.sourceDigest,command:'npm run release:verify',previous:previous??null,logs})
  console.log('packed install/types/runtime/preservation: PASS')
  console.log(previous ? `upgrade/rollback ${previous} -> ${version()}: PASS` : 'upgrade/rollback: NOT RUN (set WRITING_PREVIOUS_TARBALL)')
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
const cmd=process.argv[2]
if(cmd==='version'){
 const v=process.argv[3];if(!/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/.test(v||''))throw new Error('Explicit semver required')
 const old=version()
 checkDocumentMirrors(root)
 for(const file of ['package.json','.claude-plugin/plugin.json','.codex-plugin/plugin.json']){const p=path.join(pkg,file),d=read(p);d.version=v;save(p,d)}
 const market=path.join(root,'.claude-plugin/marketplace.json'),m=read(market);m.plugins[0].version=v;save(market,m)
 const guides=fs.readdirSync(path.join(pkg,'docs')).filter(name=>name.endsWith('.md'))
 for(const file of [path.join(root,'README.md'),path.join(pkg,'README.md'),...guides.map(name=>path.join(pkg,'docs',name))]){
  const original=fs.readFileSync(file,'utf8'),marker=original.indexOf('## 제작자의 변'),end=marker<0?original.length:marker
  const updated=original.slice(0,end).replaceAll(`Version ${old}`,`Version ${v}`).replaceAll(`version-${old}-blue`,`version-${v}-blue`).replaceAll(`writing-authoring-kit@${old}`,`writing-authoring-kit@${v}`).replaceAll(`-${old}.tgz`,`-${v}.tgz`).replaceAll(`-${old}.zip`,`-${v}.zip`)+original.slice(end)
  fs.writeFileSync(file,updated)
 }
 for(const name of guides)fs.copyFileSync(path.join(pkg,'docs',name),path.join(root,'docs/user',name))
 console.log('version synchronized; add LIFECYCLE release notes before check')
}else if(cmd==='check')check();else if(cmd==='build')build();else if(cmd==='verify')verify();else throw new Error('Use version/check/build/verify')
