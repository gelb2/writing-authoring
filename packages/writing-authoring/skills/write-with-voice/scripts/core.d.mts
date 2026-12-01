export type * from './contracts.mjs'
import type {Intent,Voice,Source,StyleReference,Style,Context,Conflict,Policy,Prepared,WorkflowOptions,WritingContext,WriteRequest,Written,WorkflowResult,Awaitable,WorkflowCallbacks,RuleSet,AuditResult} from './contracts.mjs'
export function createAuthoringWorkflow<T>(config:WorkflowCallbacks<T> & {baseDir?:string;prepare?(context:WritingContext):Awaitable<Prepared>}): (context:WritingContext)=>Promise<WorkflowResult<T>>
export function compilePolicy(context:Context,defaults:Style,styles?:Style[]):Policy
export function prepareAuthoring(context:Context,options?:{baseDir?:string}):Prepared
export function readStyleSources(refs?:StyleReference[],options?:{baseDir?:string}):Style[]
export function renderInstructions(policy:Policy):string
export const ruleSet:RuleSet
export const profiles:readonly string[]
export function auditText(text:string,options?:{profile?:string;file?:string}):AuditResult
export function buildAuthoringPrompt(context:{task:string;sources:Source[];profile?:string;mode?:Intent;voiceSample?:string;constraints?:string[]}):{messages:Array<{role:string;content:string}>;outputSchema:Record<string,unknown>}
export {planDocument,assembleDocument,markdownProtectedRanges} from './authoring/document.mjs'
export function createDocumentWorkflow<T>(config:import('./contracts.mjs').DocumentCallbacks<T> & {baseDir?:string;prepare?(context:Context):Awaitable<Prepared>;hash?(value:string):string}):(context:import('./contracts.mjs').DocumentContext)=>Promise<import('./contracts.mjs').DocumentResult<T>>
export {encodeText,renderStringResources} from './core/resources.mjs'
