import type {RuleSet,AuditResult} from '../contracts.mjs'
export function auditTextWithRules(text:string,rules:RuleSet,options?:{profile?:string;file?:string}):AuditResult
