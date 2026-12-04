import type {CandidateCheck} from '../contracts.mjs'
export interface PhraseRule {id:string;pattern:string;message:string;severity?:'block'|'review'}
export interface RulePack {schemaVersion:1;id:string;description?:string;rules:PhraseRule[]}
export interface RuleFinding {ruleId:string;severity:'block'|'review';message:string;path:string;line:number;excerpt:string}
export function validateRulePack(pack:unknown):RulePack
export function matchesPath(glob:string,path:string):boolean
export function inspectText(text:string,packs:RulePack[],options?:{path?:string}):RuleFinding[]
export function createRuleCheck(options:{id?:string;packsFor(surface:string):RulePack[]}):CandidateCheck
