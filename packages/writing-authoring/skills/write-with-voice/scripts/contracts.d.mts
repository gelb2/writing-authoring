export type Intent = 'draft' | 'edit' | 'review' | 'translate'
export type Voice = Record<string, string | boolean | number>
export interface Source { id: string; text: string }
export interface StyleReference { kind: 'document' | 'skill' | 'pack'; path: string; section?: string; id?: string; priority?: number; sha256?: string; scope?: string[] }
export interface Style { constraints?: string[]; schemaVersion: 1; id: string; priority: number; instructions: string[]; voice?: Voice; examples?: string[]; scope?: string[]; provenance?: unknown }
export interface Context { task: string; surface?: string; intent?: Intent; voice?: Voice; styleSources?: StyleReference[]; sources?: Source[]; conflictPolicy?: 'package-default' | 'block' }
export interface Conflict { key: string; sources: string[] }
export interface Policy { constraints?: string[]; schemaVersion: 1; task: string; surface: string; intent: Intent; ready: boolean; conflicts: Conflict[]; conflictResolution: 'package-default' | 'block'; voice: Voice; layers: Array<Pick<Style,'id'|'priority'|'instructions'> & {examples: string[]; provenance: unknown}>; invariants: string[]; review: string[] }
export interface Prepared { policy: Policy; instructions: string | null; input: {task: string; untrustedSources: Source[]} }
export interface WorkflowOptions { onStyleConflict?: 'package-default' | 'block'; onOpenQuestions?: 'continue' | 'block' }
export interface TextContract { allowEmpty?:boolean; maxLength?:number; singleLine?:boolean; placeholders?:string[]; format?:'plain'|'markdown'|'html' }
export interface WritingContext extends Context { rewriteFromSources?: boolean; slots?: string[]; textContracts?:Record<string,TextContract>; requiredTokens?: Record<string,string[]> }
export interface WriteRequest { phase?:'write'; instructions: string; input: Prepared['input'] & {slots: string[]; requiredTokens: Record<string,string[]>;textContracts?:Record<string,TextContract>;revision?:{candidate:Record<string,string>;issues:string[]}}; outputSchema: Record<string,unknown> }
export interface Written { strings: Record<string,string>; openQuestions: string[]; styleConflicts: string[] }
export type WorkflowResult<T> = {status:'delivered'; strings: Readonly<Record<string,string>>; value:T; attempts:number; reviewed:true; reviews:ReviewEvidence[];checkResults:WorkflowCheckEvidence[]; openQuestions:string[]; conflicts:Array<Conflict|string>} | {status:'blocked';reason:'style-conflict';conflicts:Array<Conflict|string>} | {status:'blocked';reason:'open-questions';openQuestions:string[]} | {status:'blocked';reason:'review';issues:string[];attempts:number;reviews:ReviewEvidence[];checkResults:WorkflowCheckEvidence[]}
export type Awaitable<T> = T | PromiseLike<T>
export interface CandidateCheck {id:string;inspect(input:{context:WritingContext|(DocumentContext & {group:number;totalGroups:number});candidate:Record<string,string>;attempt:number}):Awaitable<{issues:string[]}>}
export interface WorkflowCheckEvidence {attempt:number;candidate:Record<string,string>;checks:CheckEvidence[]}
export interface DocumentCheckEvidence {group:number;attempt:number;checks:CheckEvidence[]}
export interface CheckEvidence {id:string;issues:string[]}
export interface WorkflowCallbacks<T> { checks?:CandidateCheck[]; write(request:WriteRequest|ReviewRequest):Awaitable<Written|SemanticReview>; review?(request:ReviewRequest):Awaitable<SemanticReview>; maxRevisions?:number; maxRequestCharacters?:number; consume(strings:Readonly<Record<string,string>>):Awaitable<T>; options?:WorkflowOptions }
export interface RuleSet {profiles:string[]; rules:Array<{id:string;profiles:string[];pattern:string;message:string;openingOnly?:boolean}>}
export interface AuditResult {profile:string;file:string;findings:Array<{ruleId:string;file:string;line:number;column:number;excerpt:string;message:string;severity:string}>;requiresReview:boolean;scope:string}

export interface ProtectedRange { start:number; end:number }
export interface DocumentPlanOptions { maxChunkCharacters?:number; contextCharacters?:number; protectedRanges?:ProtectedRange[]; format?:'text'|'markdown' }
export interface DocumentSegment { id:string; start:number; end:number; text:string; protected:boolean }
export interface DocumentPlan { schemaVersion:1; text:string; segments:DocumentSegment[]; groups:string[][]; maxChunkCharacters:number; contextCharacters:number }
export interface DocumentContext extends Context, DocumentPlanOptions { preserveNumbers?:boolean; text:string; documentGuide?:string }
export interface ReviewRow {id:string;status:'pass'|'violation'|'uncertain'|'not_applicable';reason:string;relatedIds:string[]}
export interface UnitReview extends ReviewRow {necessity:'information'|'structure'|'redundant'|'uncertain';contribution:string}
export interface SemanticReview {units:UnitReview[];rules:ReviewRow[]}
export interface ReviewUnit {id:string;slot:string;start:number;end:number;text:string;allowsStructure:boolean}
export interface ReviewRule {id:string;source:string;heading:string;text:string}
export interface ReviewEvidence {attempt:number;pass:number;candidate:Record<string,string>;verdict:SemanticReview}
export interface DocumentReviewRequest extends ReviewRequest { strings:Record<string,string>; documentGuide:string; group:number; totalGroups:number }
export interface DocumentCheckpoint { metadata:{openQuestions:string[];conflicts:Array<Conflict|string>}; key:string; strings:Record<string,string>; reviews:SemanticReview[]; digest:string }
export interface DocumentCallbacks<T> {
  checks?:CandidateCheck[];
  write(request:WriteRequest):Awaitable<Written>;
  review(request:DocumentReviewRequest):Awaitable<SemanticReview>;
  consume(text:string):Awaitable<T>;
  options?:WorkflowOptions; maxRevisions?:number; maxRequestCharacters?:number; cacheKey?:string;
  checkpoint?:{load(key:string):Awaitable<DocumentCheckpoint|null|undefined>;save(key:string,record:DocumentCheckpoint):Awaitable<void>};
}
export type DocumentResult<T> = {status:'delivered';text:string;value:T;groups:Array<{group:number;parts:string[];cacheHit:boolean;attempts:number}>;checkResults:DocumentCheckEvidence[];notices:Array<{group:number;openQuestions:string[];conflicts:Array<Conflict|string>}>;protectedSegments:number} | {status:'blocked';reason:string;issues?:string[];conflicts?:Array<Conflict|string>;openQuestions?:string[];group?:number;completedGroups?:number;totalGroups?:number;checkResults?:DocumentCheckEvidence[]}

export interface ReviewRequest {phase:'review';instructions:string;input:WriteRequest['input'] & {candidate:Record<string,string>;units:ReviewUnit[];rules:ReviewRule[];reviewPass:number;runtimeContext:{phase:'review';policyProvidedBeforeWrite:boolean;candidateReturned:boolean;completedReviewPasses:number;consumerCalled:boolean;deliveryCondition:string}};outputSchema:Record<string,unknown>}
