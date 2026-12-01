import path from 'node:path'
export function evaluationModels(value=process.env.WRITING_EVAL_MODELS ?? 'gpt-6-astra,gpt-6-sol') {
  const models=value.split(',').map(model=>model.trim())
  if(!models.length||models.some(model=>!model||! /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(model))||new Set(models).size!==models.length)throw new Error('WRITING_EVAL_MODELS must contain unique model IDs separated by commas')
  return models
}
export function installedRoot(value=process.env.WRITING_INSTALLED_ROOT) {
  if(typeof value!=='string'||!value.trim())throw new Error('WRITING_INSTALLED_ROOT must point to the installed package')
  return path.resolve(value)
}
