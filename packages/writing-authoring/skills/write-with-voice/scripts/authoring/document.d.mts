import type {DocumentPlanOptions,DocumentPlan,ProtectedRange,DocumentCallbacks,DocumentContext,DocumentResult,Context,Prepared,Awaitable} from '../contracts.mjs'
export function markdownProtectedRanges(text:string):ProtectedRange[]
export function planDocument(text:string,options?:DocumentPlanOptions):DocumentPlan
export function assembleDocument(plan:DocumentPlan,strings:Record<string,string>):string
export function createDocumentWorkflow<T>(config:DocumentCallbacks<T> & {prepare(context:Context):Awaitable<Prepared>;hash(value:string):string}):(context:DocumentContext)=>Promise<DocumentResult<T>>
