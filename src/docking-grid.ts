import type {Contour,Sample} from './contours.js';
import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Direction,Rect} from './contracts.js';

export interface DockGrid {
 bounds:Rect;nx:number;ny:number;pixels:Uint8Array;
 left:Float32Array;right:Float32Array;top:Float32Array;bottom:Float32Array;
}
/** Cache each painted glyph's silhouette once. Candidate positions translate
 * this grid; they never repaint or resample the original vector artwork. */
export function makeDockGrid(shape:Contour|undefined):DockGrid|undefined{
 if(!shape)return;
 const b=shape.bounds,nx=Math.max(4,Math.min(64,Math.ceil(b.w/2))),ny=Math.max(4,Math.min(64,Math.ceil(b.h/2)));
 const pixels=new Uint8Array(nx*ny),left=new Float32Array(ny).fill(NaN),right=new Float32Array(ny).fill(NaN),
  top=new Float32Array(nx).fill(NaN),bottom=new Float32Array(nx).fill(NaN);
 const sx=b.w/nx,sy=b.h/ny;
 let occupied=0;
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const s=shape.sample(b.x+(x+.5)*sx,b.y+(y+.5)*sy);
  pixels[y*nx+x]=s;if(!s)continue;occupied++;
  if(Number.isNaN(left[y]))left[y]=x*sx;
  right[y]=(x+1)*sx;
  if(Number.isNaN(top[x]))top[x]=y*sy;
  bottom[x]=(y+1)*sy;
 }
 if(!occupied)return;
 return {bounds:b,nx,ny,pixels,left,right,top,bottom};
}
export function moveGrid(g:DockGrid,dx:number,dy:number):DockGrid{
 return {...g,bounds:{...g.bounds,x:g.bounds.x+dx,y:g.bounds.y+dy}};
}
export function gridSample(g:DockGrid,x:number,y:number):Sample{
 const b=g.bounds,i=Math.floor((x-b.x)*g.nx/b.w),j=Math.floor((y-b.y)*g.ny/b.h);
 return i<0||j<0||i>=g.nx||j>=g.ny?0:g.pixels[j*g.nx+i] as Sample;
}
function edge(g:DockGrid,c:number,axis:Direction,leading:boolean):number{
 const b=g.bounds,h=axis==='h',pos=h?b.y:b.x,extent=h?b.h:b.w;
 const a=h?(leading?g.left:g.right):(leading?g.top:g.bottom);
 const i=Math.floor((c-pos)*a.length/extent);
 return i<0||i>=a.length?NaN:a[i]+(h?b.x:b.y);
}
/** Match trailing and leading contours on shared scanlines, rather than
 * using the extrema of the fit rectangles. Positive gap is white space;
 * a small negative gap is intentional tucking. */
export function contactLoss(old:DockGrid,next:DockGrid,axis:Direction,headTuck=false,frameTuck=false,profile:GeometryProfile=BUILTIN_DEFAULTS):number{
 const h=axis==='h',a=old.bounds,b=next.bounds;
 const low=Math.max(h?a.y:a.x,h?b.y:b.x),high=Math.min(h?a.y+a.h:a.x+a.w,h?b.y+b.h:b.x+b.w);
 const shorter=Math.min(h?a.h:a.w,h?b.h:b.w);
 if(high<=low||high-low<shorter*.12)return 18;
 const gaps:number[]=[];
 const count=Math.max(6,Math.min(24,Math.ceil((high-low)/4)));
 for(let i=0;i<count;i++){
  const c=low+(i+.5)*(high-low)/count,aa=edge(old,c,axis,false),bb=edge(next,c,axis,true);
  if(Number.isFinite(aa)&&Number.isFinite(bb))gaps.push(bb-aa);
 }
 if(!gaps.length)return 18;
 gaps.sort((a,b)=>a-b);
 const q=gaps[Math.floor((gaps.length-1)*.22)];
 const meanWhite=gaps.reduce((sum,g)=>sum+Math.min(35,Math.max(0,g)),0)/gaps.length;
 // Target visible contact at a modest overlap. Penalize excessive nesting
 // more strongly than residual white space in curved corners.
 const target=-Math.min(headTuck?profile.headOverlap:frameTuck?profile.frameOverlap:profile.overlap,Math.min(h?a.w:a.h,h?b.w:b.h)*(headTuck?.32*profile.headOverlap/28:frameTuck?.16*profile.frameOverlap/13:.10*profile.overlap/7.5));
 return Math.abs(q-target)*(q<target?1.6:1)+meanWhite*profile.whitespaceWeight+
  4*(1-Math.min(1,(high-low)/shorter));
}
/** Robust spread between corresponding edge gaps. A local bend should
 * reduce the wedge of whitespace, not merely translate the closest point. */
export function edgeMismatch(old:DockGrid,next:DockGrid,axis:Direction):number{
 const h=axis==='h',a=old.bounds,b=next.bounds;
 const low=Math.max(h?a.y:a.x,h?b.y:b.x),high=Math.min(h?a.y+a.h:a.x+a.w,h?b.y+b.h:b.x+b.w);
 if(high<=low)return 12;
 const gaps:number[]=[];
 for(let i=0;i<20;i++){
  const c=low+(i+.5)*(high-low)/20,p=edge(old,c,axis,false),q=edge(next,c,axis,true);
  if(Number.isFinite(p)&&Number.isFinite(q))gaps.push(q-p);
 }
 if(gaps.length<4)return 12;
 gaps.sort((a,b)=>a-b);const med=gaps[Math.floor(gaps.length/2)];
 return gaps.reduce((sum,g)=>sum+Math.min(25,Math.abs(g-med)),0)/gaps.length;
}
export interface PairDamage {oldCovered:number;newCovered:number;overlap:number}
/** Both paint orders on the same intersection samples, with protected
 * interior strokes substantially more costly than outer-boundary ink. */
export function gridDamage(old:DockGrid,next:DockGrid):PairDamage{
 const a=old.bounds,b=next.bounds,x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),
  r=Math.min(a.x+a.w,b.x+b.w),bottom=Math.min(a.y+a.h,b.y+b.h);
 if(r<=x||bottom<=y)return {oldCovered:0,newCovered:0,overlap:0};
 const nx=Math.max(1,Math.min(32,Math.ceil((r-x)/3))),ny=Math.max(1,Math.min(32,Math.ceil((bottom-y)/3)));
 let oc=0,nc=0,overlap=0;
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const px=x+(i+.5)*(r-x)/nx,py=y+(j+.5)*(bottom-y)/ny,
   o=gridSample(old,px,py),n=gridSample(next,px,py);
  if(!o||!n)continue;overlap++;
  // Keep outer seams inexpensive enough to overlap. Interior ink is a
  // protected identity feature, not a generic whitespace penalty.
  oc+=o===3?.55:o===2?.004:0;
  nc+=n===3?.55:n===2?.004:0;
 }
 const area=(r-x)*(bottom-y)/(nx*ny);
 return {oldCovered:oc*area,newCovered:nc*area,overlap:overlap*area};
}
