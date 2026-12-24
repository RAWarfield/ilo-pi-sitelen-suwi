import type {Asset,Content,Rect,Warp,FrameStyle} from './contracts.js';
import {assetSample,drawingContour} from './contours.js';
import {unmapShape} from './shape-map.js';
import {identity} from './affine.js';
import {capsuleContains,capsuleBaseContains,capsuleInterior} from './capsule-shape.js';
import {rect} from './geometry.js';

export interface InfixConstraints {rectangular:boolean;lockSize:boolean;lockPosition:boolean;physicalAspect?:number;adaptiveAspect?:boolean;physicalSize?:{w:number;h:number};limit?:number;clearance?:number;compact?:boolean;compactMax?:number;distortionPenalty?:number}
export const INFIX_SCALE=.75;
/** Original rectangular policy remains available verbatim via &0. */
export function infixArea(box:Rect,p:readonly number[]):Rect{
 const scale=Math.min(INFIX_SCALE,p[2],p[3]);
 return rect(box.x+box.w*(p[0]+(p[2]-scale)/2),
  box.y+box.h*(p[1]+(p[3]-scale)/2),box.w*scale,box.h*scale);
}
const N=48;
type Region={contains:(u:number,v:number)=>boolean;center:[number,number]};
/** Select the connected white interior nearest the catalog's safe-area
 * center (not decorative white pockets in a container's head or ribs).
 * Erode a physical clearance from black identifying marks, accounting
 * for the intended frame scale and fixed-radius ink. */
export function interiorRegion(a:Asset,p:readonly number[],warp?:Warp,physicalSize?:{w:number;h:number},frameStyle?:FrameStyle,clearanceUnits=3.5):Region|undefined{
 const seed:[number,number]=[p[0]+p[2]/2,p[1]+p[3]/2],free=new Uint8Array(N*N);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const u=(i+.5)/N,v=(j+.5)/N;
  const [x,y]=unmapShape(u,v,warp,frameStyle);
  if(assetSample(a,x,y)===1)free[j*N+i]=1;
 }
 const clearance=(n:number)=>Math.max(2,Math.min(6,Math.ceil(clearanceUnits*N/Math.max(1,n))));
 return connectedRegion(free,seed,physicalSize?[clearance(physicalSize.w),clearance(physicalSize.h)]:[2,2]);
}
function connectedRegion(free:Uint8Array,seed:[number,number],clearance:[number,number]=[2,2]):Region|undefined{
 let start=-1,best=Infinity;
 for(let k=0;k<free.length;k++)if(free[k]){
  const d=Math.hypot((k%N+.5)/N-seed[0],(Math.floor(k/N)+.5)/N-seed[1]);
  if(d<best){best=d;start=k}
 }
 if(start<0)return;
 const connected=new Uint8Array(N*N),queue=[start];connected[start]=1;
 for(let i=0;i<queue.length;i++){
  const k=queue[i],x=k%N,y=Math.floor(k/N);
  for(const j of [x>0?k-1:-1,x<N-1?k+1:-1,y>0?k-N:-1,y<N-1?k+N:-1]){
   if(j>=0&&free[j]&&!connected[j]){connected[j]=1;queue.push(j)}
  }
 }
 const safe=new Uint8Array(N*N),[rx,ry]=clearance;
 const offsets:Array<[number,number]>=[];
 for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++)if((x/rx)**2+(y/ry)**2<=1.01)offsets.push([x,y]);
 for(const k of queue){const x=k%N,y=Math.floor(k/N);
  if(offsets.every(([dx,dy])=>x+dx>=0&&x+dx<N&&y+dy>=0&&y+dy<N&&connected[(y+dy)*N+x+dx]))safe[k]=1;
 }
 return {center:seed,contains:(u,v)=>u>=0&&v>=0&&u<1&&v<1&&safe[Math.floor(v*N)*N+Math.floor(u*N)]===1};
}
export function capsuleRegion(aspect=1):Region{
 const free=new Uint8Array(N*N),p=capsuleInterior(aspect);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const u=(i+.5)/N,v=(j+.5)/N;
  if(v<p[1]+p[3]&&!capsuleBaseContains(u,v,aspect)&&capsuleContains(u,v,aspect))free[j*N+i]=1;
 }
 return connectedRegion(free,[.5,p[1]+p[3]/2])!;
}
/** Sample the true silhouette of the infix, rather than the whole fit
 * rectangle. Coordinates are normalized to its own unwarped layout box. */
export function infixSamples(inner:Content):[number,number][]{
 const b=rect(0,0,inner.natural.w,inner.natural.h),shape=drawingContour(inner.draw(b).drawing,identity,false);
 if(!shape)return [[.5,.5]];
 const s=shape.bounds,points:[number,number][]=[];
 for(let y=0;y<28;y++)for(let x=0;x<28;x++){
  const px=s.x+(x+.5)*s.w/28,py=s.y+(y+.5)*s.h/28;
  if(shape.sample(px,py))points.push([px/b.w,py/b.h]);
 }
 return points.length?points:[[.5,.5]];
}
/** Deterministic bounded search: maximize useful occupancy, penalize
 * distortion and off-center placement, never consume protected frame ink.
 * An explicit size/position is a hard constraint, not a cost. */
export function fitInterior(box:Rect,p:readonly number[],region:Region|undefined,samples:[number,number][],locks:InfixConstraints,onFallback?:()=>void):Rect{
 const legacy=infixArea(box,p),s=Math.min(legacy.w/box.w,locks.limit??(locks.compactMax===undefined||locks.compactMax===.90?1:locks.compactMax));
 const base=locks.rectangular?legacy:rect(legacy.x+(legacy.w-box.w*s)/2,legacy.y+(legacy.h-box.h*s)/2,box.w*s,box.h*s);
 if(locks.rectangular||!region)return base;
 const baseSize=base.w/box.w,cx=(base.x-box.x+base.w/2)/box.w,cy=(base.y-box.y+base.h/2)/box.h;
 const available=[.95,.90,.85,.80,.75,.70,.65,.60,.55,.50,.45,.40,.35,.30,.25,.20,.10,baseSize,...(locks.limit!==undefined?[locks.limit]:[]),...(locks.compactMax!==undefined&&locks.compactMax!==.90?[locks.compactMax]:[])];
 // Broad frames keep the established .75 nominal infix scale across
 // appended siblings. Reclaim width or height primarily when one safe
 // dimension was overly restrictive under the old square-box policy.
 const broad=p[2]>=.75&&p[3]>=.75&&!locks.adaptiveAspect;
 const maxCompact=locks.compact?(locks.compactMax??.90):locks.compactMax!==.90?locks.compactMax:undefined;
 const sxValues=locks.lockSize?[baseSize]:available.filter(n=>n<=(locks.limit??maxCompact??(broad||p[2]<.75?.75:.80)));
 const syValues=locks.lockSize?[baseSize]:available.filter(n=>n<=(locks.limit??maxCompact??(broad||p[3]<.75?.75:.80)));
 const offsets=locks.lockPosition?[0]:[0,-.045,.045,-.09,.09,-.135,.135];
 let best=-Infinity,result=base;
 for(const sx of sxValues)for(const sy of syValues){
  // Preserve recognizability while allowing useful nonuniform fit.
  if(Math.max(sx/sy,sy/sx)>(locks.compact?2.5:locks.adaptiveAspect?3:1.65))continue;
  // Broad frames preserve their established nominal uniform scaling.
  // Narrow frames may reclaim room, but judge distortion in final ink
  // coordinates rather than the pre-stretch normalized fit box.
  const distortion=Math.abs(Math.log(sx/sy*(broad?1:(locks.physicalAspect??1))));
  const upper=sx*sy-(locks.compact?(locks.distortionPenalty??.15):broad?.12:.45)*distortion;
  if(upper<=best)continue;
  for(const dx of offsets)for(const dy of offsets){
   const x=cx+dx-sx/2,y=cy+dy-sy/2,score=upper-.35*Math.hypot(dx,dy);
   if(score<=best)continue;
   if(samples.every(([u,v])=>region.contains(x+u*sx,y+v*sy))){
    best=score;result=rect(box.x+x*box.w,box.y+y*box.h,sx*box.w,sy*box.h);
   }
  }
 }
 if(best===-Infinity)onFallback?.();
 return result;
}

export function containsPlaced(region:Region|undefined,samples:[number,number][],relative:Rect):boolean{
 if(!region)return false;
 return samples.every(([u,v])=>region.contains((relative.x+u*relative.w)/100,(relative.y+v*relative.h)/100));
}
