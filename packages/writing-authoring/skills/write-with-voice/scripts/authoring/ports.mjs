// Host-owned extensions; no filesystem, SDK or application imports.
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)
export function validationPorts(checks=[]) {
  if(!Array.isArray(checks))throw new TypeError('checks must be an array')
  const ids=new Set()
  return checks.map(check=>{
    if(!object(check)||Object.keys(check).some(key=>!['id','inspect'].includes(key))||!validId(check.id)||ids.has(check.id)||typeof check.inspect!=='function')throw new TypeError('Invalid or duplicate check port')
    ids.add(check.id)
    return {id:check.id,inspect:check.inspect}
  })
}
export async function inspectCandidate(checks,context,candidate,attempt) {
  const issues=[],evidence=[]
  for(const check of checks) {
    const result=await check.inspect(structuredClone({context,candidate,attempt}))
    if(!object(result)||Object.keys(result).some(key=>key!=='issues')||!Array.isArray(result.issues)||result.issues.some(issue=>typeof issue!=='string'||!issue.trim()))throw new Error('Invalid check result: '+check.id)
    const findings=[...result.issues]
    evidence.push({id:check.id,issues:findings})
    issues.push(...findings.map(issue=>check.id+': '+issue))
    if(findings.length)break
  }
  return {issues,evidence}
}
