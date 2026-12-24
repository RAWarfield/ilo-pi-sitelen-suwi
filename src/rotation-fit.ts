import type {Affine,Drawing,Options,Paint,Placed,Rect,Size} from './contracts.js';
import {rect,transform} from './geometry.js';
/** Rotate the allocation first, not just the drawing after cursor advance.
 * The rotated axis-aligned envelope is stable before siblings are laid out.
 * Reflections are applied in glyph-local axes; translation stays in
 * document coordinates after rotation and parent fitting. */
const zero=(n:number)=>Math.abs(n)<1e-12?0:n;
export function rotatedSize(size:Size,degrees:number):Size{
 const angle=degrees*Math.PI/180,c=Math.abs(zero(Math.cos(angle))),s=Math.abs(zero(Math.sin(angle)));
 return {w:size.w*c+size.h*s,h:size.w*s+size.h*c};
}
export function rotatedBox(box:Rect,degrees:number):Rect{
 const {w,h}=rotatedSize(box,degrees);
 return rect(box.x+(box.w-w)/2,box.y+(box.h-h)/2,w,h);
}
export function usesRotation(degrees:number):boolean{return degrees%360!==0}
function mapRect(b:Rect,from:Rect,to:Rect):Rect{
 const sx=to.w/from.w,sy=to.h/from.h;
 return rect(to.x+(b.x-from.x)*sx,to.y+(b.y-from.y)*sy,b.w*sx,b.h*sy);
}
function mapPaint(p:Paint,from:Rect,to:Rect):Paint{
 const sx=to.w/from.w,sy=to.h/from.h,m:Affine=[sx,0,0,sy,to.x-from.x*sx,to.y-from.y*sy];
 const same=m[0]===1&&m[3]===1&&m[4]===0&&m[5]===0;
 const drawing:Drawing=same?p.drawing:{kind:'group',children:[p.drawing],matrix:m,transform:'matrix('+m.join(' ')+')'};
 return {drawing,bounds:mapRect(p.bounds,from,to)};
}
/** Paint in the original local allocation; rotate this allocation as a
 * unit; map its oriented envelope into the committed parent slot. */
export function finishRotation(p:Paint,local:Rect,allocated:Rect,slot:Rect,o:Options):Placed{
 const rotated=transform(p.drawing,local,local,{...o,translate:[0,0],overflow:0},p.bounds);
 const mapped=mapPaint(rotated,rotatedBox(local,o.rotate),allocated);
 return transform(mapped.drawing,allocated,slot,{...o,rotate:0,reflect:undefined},mapped.bounds);
}
