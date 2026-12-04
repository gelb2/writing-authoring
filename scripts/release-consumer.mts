function pass(request: {input:{units:Array<{id:string}>;rules:Array<{id:string}>}}) {
 return {units:request.input.units.map(u=>({id:u.id,status:'pass' as const,necessity:'information' as const,contribution:'Fixture value in requested slot',reason:'Fixture checks delivery',relatedIds:[request.input.rules[0].id]})),rules:request.input.rules.map(r=>({id:r.id,status:'pass' as const,reason:'Fixture checks protocol',relatedIds:[request.input.units[0].id]}))}
}
import {createAuthoringWorkflow,prepareAuthoring} from 'writing-authoring-kit';
import {compilePolicy} from 'writing-authoring-kit/core';
import {auditTextWithRules} from 'writing-authoring-kit/audit';
import {inspectText,validateRulePack} from 'writing-authoring-kit/rules';
void inspectText('문구',[validateRulePack({schemaVersion:1,id:'host',rules:[{id:'name',pattern:'이름',message:'확인'}]})]);
import {prepareAuthoring as pure} from 'writing-authoring-kit/authoring';
import {readStyleSources} from 'writing-authoring-kit/styles';
import {createAuthoringWorkflow as workflow} from 'writing-authoring-kit/workflow';
const run=createAuthoringWorkflow({review:pass,write:async()=>({strings:{body:'글'},openQuestions:[],styleConflicts:[]}),consume:s=>s.body});
await run({task:'글 작성'});
void [prepareAuthoring,compilePolicy,auditTextWithRules,pure,readStyleSources,workflow];
import {createDocumentWorkflow} from 'writing-authoring-kit';
import {planDocument,assembleDocument} from 'writing-authoring-kit/document';
const edit=createDocumentWorkflow({write:async ({input})=>({strings:Object.fromEntries(input.slots.map(id=>[id,input.untrustedSources.find(s=>s.id===id)!.text])),openQuestions:[],styleConflicts:[]}),review:pass,consume:text=>text});
await edit({task:'문서 편집',intent:'edit',text:'원문',format:'markdown',maxChunkCharacters:2000});
void [planDocument,assembleDocument];
import {encodeText,renderStringResources} from 'writing-authoring-kit/resources';
const xml=renderStringResources({message:'A&B'}, {format:'android-xml'});
void [xml,encodeText('문구','swift-string')];
const reviewed=createAuthoringWorkflow({write:async request=>request.phase==='review'?pass(request):{strings:{body:'저장'},openQuestions:[],styleConflicts:[]},consume:s=>s});
await reviewed({task:'버튼',textContracts:{body:{maxLength:4,singleLine:true,placeholders:[]}}});
import type {Prepared,WritingContext,DocumentContext,CandidateCheck} from 'writing-authoring-kit';
const prepared:Prepared=prepareAuthoring({task:'정책 준비'});
const hostPrepare=(_context:WritingContext)=>prepared;
const extra:CandidateCheck={id:'host-source',inspect:({candidate,attempt})=>({issues:attempt>0&&candidate.body?[]:['본문 누락']})};
const hostRun=createAuthoringWorkflow({prepare:hostPrepare,checks:[extra],review:pass,write:()=>({strings:{body:'본문'},openQuestions:[],styleConflicts:[]}),consume:s=>s.body});
const hostResult=await hostRun({task:'호스트 작성'});
if(hostResult.status==='delivered'||hostResult.status==='blocked'&&hostResult.reason==='review')void hostResult.checkResults;
const hostDocument=createDocumentWorkflow({prepare:(_context:DocumentContext)=>prepared,hash:s=>s,checks:[extra],write:async({input})=>({strings:Object.fromEntries(input.slots.map(id=>[id,'본문'])),openQuestions:[],styleConflicts:[]}),review:pass,consume:text=>text});
void hostDocument;
