import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectModule,inspectArchitecture} from '../architecture-boundary.mjs'
const file='packages/writing-authoring/skills/write-with-voice/scripts/authoring/probe.mjs'
test('pure runtime and declaration dependencies remain inside core and authoring',()=>{
 const result=inspectArchitecture();assert.ok(result.files.length>10);assert.ok(result.files.some(file=>file.endsWith('/contracts.d.mts')));assert.deepEqual(result.issues,[])
})
test('boundary guard detects import, re-export, computed loading, type edges and ambient host access',()=>{
 for(const source of ["import fs from 'node:fs'","export * from '../adapters/host.mjs'","import('host-sdk')","import(sdk)","require('../adapters/host.mjs')","globalThis['fetch']('url')","process.env.KEY","new Function('return host')()","eval('host')","/** doc */\nexport {value} from '../core.mjs'"]){assert.ok(inspectModule(file,source).length,source)}
 assert.ok(inspectModule(file,"export type Host=import('../adapters/host.mjs').Host").length)
 assert.ok(inspectModule(file.replace('authoring/probe.mjs','contracts.d.mts'),"import type {Host} from 'host-sdk'").length)
 assert.deepEqual(inspectModule(file,"import {value} from '../core/policy.mjs'; export {other} from './other.mjs'"),[])
 assert.ok(inspectModule(file,"import './missing.mjs'",{exists:()=>false}).length)
 assert.deepEqual(inspectModule(file,"const source = \"import fs from 'node:fs'\"; // process.env.IGNORED\n"),[])
})
