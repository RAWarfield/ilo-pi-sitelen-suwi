import type {Block,Rect,Size} from './contracts.js';
/** When a new frame sits alongside an explicitly completed multi-lane
 * group, its two cross-axis edges are both relevant. Prefer the trailing
 * edge when the author makes the new frame shorter than that group.
 * Nothing about the prior group is rewritten. */
export function groupCrossOffset(incoming:Block,prior:Block|undefined,previous:Rect|undefined,size:Size,horizontal:boolean,manual:boolean):number{
 if(manual||!previous||prior?.source.kind!=='group'||!incoming.crossSpan)return 0;
 const priorCross=horizontal?previous.h:previous.w,nextCross=horizontal?size.h:size.w;
 return Math.max(0,priorCross-nextCross);
}
