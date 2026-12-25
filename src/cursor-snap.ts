import type {Block,Rect,Size} from './contracts.js';
import {safe} from './geometry.js';
export type Offset=[number,number];
const zero:Offset=[0,0];
export const snapDelta=(b:Block):Offset=>b.options.cursorSnap?(b.options.cursorTranslation??b.options.translate):zero;
export const addOffset=(a:Offset,b:Offset):Offset=>[a[0]+b[0],a[1]+b[1]];
export const shiftRect=(r:Rect,[x,y]:Offset):Rect=>({...r,x:r.x+x,y:r.y+y});
export const hasOffset=(a:Offset)=>a[0]!==0||a[1]!==0;
/** Explicit cursor shifts are cumulative at the current lane scope. They
 * never change previously assigned slot sizes, or normalize away a negative
 * shift by moving earlier blocks. Leading overflow stays visible. */
export function snappedSlots(blocks:Block[],slots:Rect[]):{slots:Rect[];preferred:Size;offset:Offset}|undefined{
 let offset:Offset=[0,0],changed=false,w=0,h=0;
 const shifted=slots.map((slot,i)=>{
  const placed=shiftRect(slot,offset),delta=snapDelta(blocks[i]),reservation=shiftRect(placed,delta);
  changed||=hasOffset(delta);
  w=Math.max(w,reservation.x+reservation.w);h=Math.max(h,reservation.y+reservation.h);
  offset=addOffset(offset,delta);return placed;
 });
 if(!changed)return;
 return {slots:shifted,preferred:{w:safe(w),h:safe(h)},offset};
}
