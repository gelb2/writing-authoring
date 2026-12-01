import type {WorkflowCallbacks,WritingContext,Prepared,Awaitable,WorkflowResult} from '../contracts.mjs'
export function createAuthoringWorkflow<T>(config:WorkflowCallbacks<T> & {prepare(context:WritingContext):Awaitable<Prepared>}): (context:WritingContext)=>Promise<WorkflowResult<T>>
export type {WritingContext,WriteRequest,Written,WorkflowOptions,WorkflowResult} from '../contracts.mjs'
