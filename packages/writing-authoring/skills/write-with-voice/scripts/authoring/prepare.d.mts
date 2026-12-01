import type {Context,Style,StyleReference,Policy,Prepared} from '../contracts.mjs'
export function prepareAuthoring(context:Context,ports:{defaults:Style;readStyles(refs:StyleReference[],options:{baseDir?:string}):Style[];render(policy:Policy):string;baseDir?:string}):Prepared
