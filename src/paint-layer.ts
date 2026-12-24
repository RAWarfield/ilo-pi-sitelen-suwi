import type {Node,Options,Placed} from './contracts.js';
import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import {chooseInsertion} from './layer-choice.js';

/** Layer policy only reads notation roles, source order and explicit layer
 * controls. No geometry, contours, positions, scale or other default is
 * an input. Positive numeric Z always paints above lower Z. */
export type PaintRole='punctuation'|'frame'|'word';
export function paintRole(kind:Node['kind']):PaintRole{
 return kind==='punctuation'?'punctuation':kind==='container'||kind==='cartouche'||kind==='capsule'?'frame':'word';
}
const rank:Record<PaintRole,number>={punctuation:0,frame:1,word:2};

export function bandBehind(o:Pick<Options,'layer'|'layerExplicit'>,profile:Pick<DefaultProfile,'bandLayerBias'>=BUILTIN_DEFAULTS):boolean{
 // Punctuation normally sits underneath its completed clause. Manual Z
 // and the explicit front/behind setting override this even if unscaled,
 // translated, rotated, or too far apart to overlap.
 return o.layerExplicit?o.layer<0:profile.bandLayerBias>=0;
}
export function paintOrder(children:Placed[],automatic:boolean,profile:Pick<DefaultProfile,'layerBias'>=BUILTIN_DEFAULTS):Placed[]{
 if(!automatic||children.some(c=>c.overflow===2))return [...children].sort((a,b)=>a.layer-b.layer);
 const ordered:Placed[]=[];
 for(const next of children){
  const choice=chooseInsertion(ordered,next,(i,front)=>{
   const prior=ordered[i];
   // In the semantic default, frames sit below words and punctuation
   // below both. Equal roles favor the earlier source glyph. Explicit
   // equal-Z ties retain the original stable source-order convention.
   const wantsFront=profile.layerBias<0||profile.layerBias===0&&rank[next.paintRole??'word']>rank[prior.paintRole??'word'];
   return front===wantsFront?0:1;
  },.0001);
  ordered.splice(choice.index,0,next);
 }
 return ordered;
}
