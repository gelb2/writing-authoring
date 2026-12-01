import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,symlinkSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
const cli=fileURLToPath(new URL('../bin/cli.mjs',import.meta.url))
function run(...args){return spawnSync(process.execPath,[cli,...args],{encoding:'utf8'})}
for(const client of ['codex','claude'])test(`${client}: install/doctor/repeat preserve existing files`,()=>{
 const target=mkdtempSync(path.join(tmpdir(),'writing-install-'))
 try{
 writeFileSync(path.join(target,'AGENTS.md'),'User instructions unchanged')
 assert.equal(run('install','--client',client,'--target',target).status,0)
 assert.equal(run('doctor','--client',client,'--target',target).status,0)
 assert.equal(run('install','--client',client,'--target',target).status,0)
 const dest=path.join(target,client==='codex'?'.agents':'.claude','skills/write-with-voice/SKILL.md')
 writeFileSync(dest,'User edited skill')
 assert.equal(run('install','--client',client,'--target',target).status,2)
 assert.equal(readFileSync(dest,'utf8'),'User edited skill')
 assert.equal(readFileSync(path.join(target,'AGENTS.md'),'utf8'),'User instructions unchanged')
 }finally{rmSync(target,{recursive:true,force:true})}
})
test('symlink directory is refused without touching external target',()=>{
 const target=mkdtempSync(path.join(tmpdir(),'writing-symlink-')),external=mkdtempSync(path.join(tmpdir(),'writing-outside-'))
 try{symlinkSync(external,path.join(target,'.agents'),'dir');assert.equal(run('install','--client','codex','--target',target).status,2);assert.equal(existsSync(path.join(external,'skills')),false)}finally{rmSync(target,{recursive:true,force:true});rmSync(external,{recursive:true,force:true})}
})
test('CLI requires explicit target and reports file/option errors',()=>{
 assert.equal(run('install','--client','codex').status,2)
 assert.equal(run('audit','/does/not/exist').status,2)
 assert.equal(run('audit','--unknown').status,2)
})
test('CLI exit 1 for findings, 0 for clean text; never rewrites',()=>{
 const target=mkdtempSync(path.join(tmpdir(),'writing-audit-')),file=path.join(target,'copy.md')
 try{writeFileSync(file,'관리자 승인을 거칩니다.');const before=readFileSync(file);const r=run('audit',file,'--json');assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout)[0].findings[0].ruleId,'internal-process');assert.deepEqual(readFileSync(file),before);assert.equal(run('audit',file,'--profile','report').status,0)}finally{rmSync(target,{recursive:true,force:true})}
})
test('explicit target behind an OS-style parent symlink works',()=>{
 const parent=mkdtempSync(path.join(tmpdir(),'writing-parent-')),real=path.join(parent,'real'),alias=path.join(parent,'alias')
 try{mkdirSync(real);symlinkSync(real,alias,'dir');assert.equal(run('install','--client','codex','--target',alias).status,0);assert.equal(run('doctor','--client','codex','--target',alias).status,0)}finally{rmSync(parent,{recursive:true,force:true})}
})
