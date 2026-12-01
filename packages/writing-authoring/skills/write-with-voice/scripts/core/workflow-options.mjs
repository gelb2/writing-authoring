export const defaults = Object.freeze({onStyleConflict:'package-default',onOpenQuestions:'continue'})
export function workflowOptions(value={}) {
  if (!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).some(k=>!Object.hasOwn(defaults,k))) throw new Error('Invalid workflow options')
  const options={...defaults,...value}
  if (!['package-default','block'].includes(options.onStyleConflict)||!['continue','block'].includes(options.onOpenQuestions)) throw new Error('Invalid workflow option value')
  return Object.freeze(options)
}
