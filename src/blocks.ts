import {finishRotation,rotatedSize,usesRotation} from './rotation-fit.js';
import {paintRole} from './paint-layer.js';
import type {Block,Content,Insets,Node,Options} from './contracts.js';
import {aspectSize,expand,fit,rect,safe,scalePaint,scaleRect,transform,withInsets} from './geometry.js';
/** Node-independent wrapper: preferred allocation, insets, fit, transforms. */
export function wrap(node:Node,o:Options,content:Content,applyPadding=true):Block{
 const pad:Insets=applyPadding?(o.padding??[0,0,0,0]):[0,0,0,0];
 const raw=expand(content.natural,pad),natural=aspectSize(raw,o.aspect);
 // * enlarges/shrinks the fit block, including its inner padding, before
 // the parent arranges siblings. External margins remain separate.
 const [sx,sy]=o.scale;
 const scaled={w:safe(natural.w*sx),h:safe(natural.h*sy)};
 const rotating=usesRotation(o.rotate);
 const preferred=expand(rotating?rotatedSize(scaled,o.rotate):scaled,o.margin);
 return {source:node,options:o,preferred,localPreferred:expand(scaled,o.margin),deformable:content.deformable,dockingDepth:content.dockingDepth,preferredSpanAspect:content.preferredSpanAspect,crossSpan:content.crossSpan,paint:(slot,warp,hint)=>{
  const allocated=withInsets(slot,o.margin);
  const position=hint?.logical&&!(hint.honorSnap&&o.cursorSnap)?{...o,translate:[0,0] as [number,number]}:o;
  // A document band has already committed its unrotated dimensions.
  // Rotate that fitted allocation rather than remapping a rotated glyph
  // into a wide horizontal slot. Ordinary lane arrangement is unchanged.
  const rotateBeforeFit=rotating&&!hint?.rotateInSlot;
  const target=rotateBeforeFit?rect(0,0,scaled.w,scaled.h):allocated;
  // Fit using pre-scale units, then scale the entire fitted content once.
  // This preserves F modes and explicit inner padding.
  const unscaled=rect(target.x,target.y,target.w/sx,target.h/sy);
  const b=fit(unscaled,raw,o),paint=content.draw(withInsets(b,pad),o.warp??warp,hint?.logical?{...hint,honorSnap:!!hint.honorSnap&&!!o.cursorSnap}:hint);
  const grown=scalePaint(paint,target,o.scale);
  const placed=rotateBeforeFit?finishRotation(grown,target,allocated,slot,position):transform(grown.drawing,rotating?allocated:scaleRect(b,target,o.scale),slot,position,grown.bounds);
  return {...placed,paintRole:paintRole(node.kind)};
 }};
}
