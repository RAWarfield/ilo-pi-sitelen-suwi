import type {Options,Paint,PaintHint,Rect,Size} from './contracts.js';
import {aspectSize,rect,safe,scalePaint,transform} from './geometry.js';
import {rotatedSize} from './rotation-fit.js';
export interface FrameTransform {
 natural:Size;
 baseBox:(outer:Rect)=>Rect;
 finish:(paint:Paint,base:Rect,outer:Rect,hint?:PaintHint)=>Paint;
}
/** The child fitting coordinate system is deliberately not transformed.
 * Reserve the oriented frame envelope, fit the children in the original
 * envelope centred within it, then transform only the frame's drawing. */
export function frameTransform(size:Size,o:Options|undefined):FrameTransform|undefined{
 if(!o)return;
 const aspect=aspectSize(size,o.aspect),factor:[number,number]=[aspect.w/size.w*o.scale[0],aspect.h/size.h*o.scale[1]];
 const scaled={w:safe(size.w*factor[0]),h:safe(size.h*factor[1])},natural=rotatedSize(scaled,o.rotate);
 return {natural,baseBox:outer=>{
  const w=outer.w*size.w/natural.w,h=outer.h*size.h/natural.h;
  return rect(outer.x+(outer.w-w)/2,outer.y+(outer.h-h)/2,w,h);
 },finish:(paint,base,outer,hint)=>{
  const cx=base.x+base.w/2,cy=base.y+base.h/2,origin=rect(cx,cy,1,1);
  const scaledPaint=scalePaint(paint,origin,factor);
  const frame=rect(cx-base.w*factor[0]/2,cy-base.h*factor[1]/2,base.w*factor[0],base.h*factor[1]);
  return transform(scaledPaint.drawing,frame,outer,hint?.logical&&!hint.honorSnap?{...o,translate:[0,0]}:o,scaledPaint.bounds);
 }};
}
