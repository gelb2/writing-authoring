import { compilePolicy } from '../core/policy.mjs'

export function prepareAuthoring(context, { defaults, readStyles, render, baseDir }) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('context must be an object')
  const policy=compilePolicy(context, defaults, readStyles(context.styleSources ?? [],{baseDir}))
  const sources=context.sources ?? []
  if (!Array.isArray(sources) || sources.some(s=>!s || typeof s.id!=='string' || !s.id.trim() || typeof s.text!=='string') || new Set(sources.map(s=>s.id)).size!==sources.length) throw new Error('Invalid sources')
  return {policy,instructions:policy.ready ? render(policy) : null, input:{task:context.task,untrustedSources:sources.map(({id,text})=>({id,text}))}}
}
