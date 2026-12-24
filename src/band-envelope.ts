import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Size} from './contracts.js';

/** Sentence and clause bars are authored as proportions of the already
 * committed text body, not fixed-height ordinary letters. A taller body
 * can support a stronger baseline; the width cap keeps narrow columns
 * from getting an oversized band. Explicit scale bypasses this policy. */
export function defaultBandHeight(kind:string|undefined,body:Size,nominalHeight:number,profile:GeometryProfile=BUILTIN_DEFAULTS):number{
 if(kind==='.')return Math.max(nominalHeight*.60,Math.min(body.h*profile.periodHeight,body.w*.30));
 if(kind==='la')return Math.max(nominalHeight*.65,Math.min(body.h*profile.clauseHeight,body.w*.27));
 return nominalHeight*.60;
}
