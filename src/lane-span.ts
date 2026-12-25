import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Block,Size} from './contracts.js';
/** A filled frame beginning a new lane can span the already committed
 * preceding lane. Never stretch bare glyphs or predict future siblings. */
export const DEFAULT_SPAN=BUILTIN_DEFAULTS.spanStrength;
export interface SpanAllocation {size:Size;spanned:boolean}
export function spanContainer(block:Block,size:Size,horizontal:boolean,completedAlong:number,completedCross:number,manualGap:boolean,scope?:number,profile:GeometryProfile=BUILTIN_DEFAULTS):SpanAllocation{
 const chosen=block.options.laneSpan??scope;
 const strength=chosen??(manualGap||block.spanSuppressed?0:profile.spanStrength);
 if(strength<=0||!['container','cartouche'].includes(block.source.kind)||!!block.source.frameModifiers?.some(m=>m.command!=='@'||block.options.docking)||block.source.modifiers.some(m=>['*','%','f','q','r','++','+++','y',...(block.options.docking?['@']:[])].includes(m.command)))return {size,spanned:false};
 const along=horizontal?size.w:size.h,cross=horizontal?size.h:size.w;
 // A small mismatch is not a gap to fill; avoid enormous implicit
 // stretching on a deliberately long prior lane.
 if(completedAlong<along*profile.spanMinRatio||(chosen===undefined&&completedAlong>along*profile.spanMaxRatio))return {size,spanned:false};
 const newAlong=along+(completedAlong-along)*strength;
 const limit=horizontal&&block.preferredSpanAspect!==undefined?block.preferredSpanAspect:Math.max(horizontal?profile.horizontalAspect:profile.verticalAspect,(along/cross)*1.18);
 const crossTarget=Math.min(cross*profile.spanCrossMax,Math.max(cross,completedCross*profile.spanCrossRatio,completedAlong/limit));
 const newCross=cross+(crossTarget-cross)*strength;
 return {size:horizontal?{w:newAlong,h:newCross}:{w:newCross,h:newAlong},spanned:true};
}

/** A frame beside a committed multi-lane parenthesized composition may
 * fill its cross edge, without changing any member of that composition.
 * This is intentionally not a two-way row-height or column-width solver. */
export function spanAlongGroup(block:Block,prior:Block|undefined,priorSize:Size|undefined,size:Size,horizontal:boolean,manualGap:boolean,scope?:number,profile:GeometryProfile=BUILTIN_DEFAULTS):SpanAllocation{
 if(!block.crossSpan||prior?.source.kind!=='group'||!priorSize)return {size,spanned:false};
 return spanContainer(block,size,!horizontal,horizontal?priorSize.h:priorSize.w,horizontal?size.w:size.h,manualGap,scope,profile);
}
