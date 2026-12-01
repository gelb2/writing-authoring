import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,cpSync,symlinkSync,lstatSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {lifecycle} from '../bin/lifecycle.mjs'
function setup(fn){const dir=mkdtempSync(path.join(tmpdir(),'writing-lifecycle-'));try{
 const root=path.join(dir,'package'),target=path.join(dir,'project');mkdirSync(path.join(root,'skills/write-with-voice'),{recursive:true});mkdirSync(target)
 const release=(version,text)=>{writeFileSync(path.join(root,'package.json'),JSON.stringify({version}));writeFileSync(path.join(root,'skills/write-with-voice/SKILL.md'),text)}
 release('0.3.0','old');return fn({dir,root,target,release})
}finally{rmSync(dir,{recursive:true,force:true})}}
for(const client of ['codex','claude'])test(`${client}: install/update/rollback/remove preserves consumer files`,()=>setup(({root,target,release})=>{
 const opts={client,target},dest=path.join(target,client==='codex'?'.agents':'.claude','skills/write-with-voice')
 for(const name of ['AGENTS.md','CLAUDE.md','package.json','package-lock.json','voice.md'])writeFileSync(path.join(target,name),'user '+name)
 assert.equal(lifecycle('install',{...opts,dryRun:true},root).dryRun,true);assert.equal(existsSync(dest),false)
 lifecycle('install',opts,root);release('0.4.0','new');lifecycle('update',opts,root)
 assert.equal(readFileSync(path.join(dest,'SKILL.md'),'utf8'),'new')
 lifecycle('rollback',opts,root);assert.equal(readFileSync(path.join(dest,'SKILL.md'),'utf8'),'old')
 assert.equal(lifecycle('doctor',opts,root).version,'0.3.0')
 lifecycle('uninstall',opts,root);assert.equal(existsSync(dest),false)
 for(const name of ['AGENTS.md','CLAUDE.md','package.json','package-lock.json','voice.md'])assert.equal(readFileSync(path.join(target,name),'utf8'),'user '+name)
}))
for(const mutation of ['edit','extra','prototype-name','empty-directory','symlink'])test(`user ${mutation} blocks every destructive lifecycle action`,()=>setup(({root,target,release,dir})=>{
 const opts={client:'codex',target},dest=path.join(target,'.agents/skills/write-with-voice');lifecycle('install',opts,root)
 if(mutation==='edit')writeFileSync(path.join(dest,'SKILL.md'),'user edit')
 if(mutation==='prototype-name')writeFileSync(path.join(dest,'__proto__'),'user note')
 if(mutation==='extra')writeFileSync(path.join(dest,'notes.md'),'user note')
 if(mutation==='empty-directory')mkdirSync(path.join(dest,'my-notes'))
 if(mutation==='symlink')symlinkSync(dir,path.join(dest,'linked'),'dir')
 release('0.4.0','new')
 for(const cmd of ['update','rollback','uninstall'])assert.throws(()=>lifecycle(cmd,opts,root))
 assert.equal(existsSync(dest),true)
}))
test('legacy installation requires explicit exact adoption',()=>setup(({root,target})=>{
 const opts={client:'codex',target},dest=path.join(target,'.agents/skills/write-with-voice');mkdirSync(path.dirname(dest),{recursive:true});cpSync(path.join(root,'skills/write-with-voice'),dest,{recursive:true})
 assert.throws(()=>lifecycle('uninstall',opts,root),/Managed/)
 lifecycle('adopt',opts,root);assert.equal(lifecycle('doctor',opts,root).managed,true)
}))
test('unknown record version and tampered rollback paths fail closed',()=>setup(({root,target,release})=>{
 const opts={client:'codex',target},dest=path.join(target,'.agents/skills/write-with-voice'),file=path.join(dest,'.writing-authoring-install.json');lifecycle('install',opts,root);release('0.4.0','new');lifecycle('update',opts,root)
 const r=JSON.parse(readFileSync(file));r.previous.files['../../AGENTS.md']='YQ==';writeFileSync(file,JSON.stringify(r));assert.throws(()=>lifecycle('rollback',opts,root),/Invalid snapshot/)
 r.schemaVersion=999;writeFileSync(file,JSON.stringify(r));assert.throws(()=>lifecycle('uninstall',opts,root),/Unsupported/)
}))
test('lock and immutable version protect installed content',()=>setup(({root,target,release})=>{
 const opts={client:'codex',target},parent=path.join(target,'.agents/skills');lifecycle('install',opts,root)
 release('0.3.0','changed');assert.throws(()=>lifecycle('update',opts,root),/immutable/)
 release('0.4.0','changed');mkdirSync(path.join(parent,'.writing-authoring-lock'));assert.throws(()=>lifecycle('update',opts,root),/busy/)
 assert.equal(readFileSync(path.join(parent,'write-with-voice/SKILL.md'),'utf8'),'old')
}))

test('dangling installation record symlink is preserved by all commands',()=>setup(({root,target,dir})=>{
 const opts={client:'codex',target},dest=path.join(target,'.agents/skills/write-with-voice');mkdirSync(path.dirname(dest),{recursive:true});cpSync(path.join(root,'skills/write-with-voice'),dest,{recursive:true})
 const record=path.join(dest,'.writing-authoring-install.json');symlinkSync(path.join(dir,'missing'),record)
 for(const cmd of ['install','doctor','adopt','update','rollback','uninstall'])assert.throws(()=>lifecycle(cmd,opts,root),/Symlink/)
 assert.equal(lstatSync(record).isSymbolicLink(),true)
}))
