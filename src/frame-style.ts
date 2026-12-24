import {BUILTIN_DEFAULTS} from './default-profile.js';
import type {Asset,FrameStyle,Rect} from './contracts.js';
import {frameBodyFit,fitBodyPoint,unfitBodyPoint,headRoundnessFactor} from './frame-body-fit.js';
/** Bounded body-shape styling, independent of cursor docking, ink weight
 * and infix sizing. Uses the original largest white face as a body guide. */
export const DEFAULT_ROUNDNESS:number=BUILTIN_DEFAULTS.roundness;
const smooth=(a:number,b:number,n:number)=>{
 const t=Math.max(0,Math.min(1,(n-a)/(b-a)));return t*t*(3-2*t);
};
const outlines=new WeakMap<Asset,Rect|undefined>();
const polygonArea=(loop:number[][])=>Math.abs(loop.reduce((sum,p,i)=>{
 const q=loop[(i+1)%loop.length];return sum+p[0]*q[1]-q[0]*p[1];
},0))/2;
function bodyBounds(asset:Asset):Rect|undefined{
 if(outlines.has(asset))return outlines.get(asset);
 const face=asset.faces?.map(f=>({face:f,area:f.reduce((s,l)=>s+polygonArea(l),0)})).sort((a,b)=>b.area-a.area)[0];
 let result:Rect|undefined;
 if(face&&face.area>.22){
  const points=face.face.flat(),x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1])),
   w=Math.max(...points.map(p=>p[0]))-x,h=Math.max(...points.map(p=>p[1]))-y;
  if(w>.40&&h>.40)result={x,y,w,h};
 }
 outlines.set(asset,result);return result;
}
export function frameStyleFor(asset:Asset,strength=DEFAULT_ROUNDNESS,box?:Pick<Rect,'w'|'h'>):FrameStyle|undefined{
 if(!asset.inner)return;
 const fit=box?frameBodyFit(asset,box):undefined,measured=bodyBounds(asset);
 if(!fit&&(!measured||strength<=0))return;
 const body=measured??{x:0,y:0,w:1,h:1};
 const p=asset.inner;
 // Guard the head/side with the largest asymmetric inset; it is often a
 // prepositional identifying mark rather than the outline of the body.
 const left=(p[0]-body.x)/body.w,right=(body.x+body.w-p[0]-p[2])/body.w,
  top=(p[1]-body.y)/body.h,bottom=(body.y+body.h-p[1]-p[3])/body.h;
 let guard:FrameStyle['guard'];
 if(Math.max(Math.abs(top-bottom),Math.abs(left-right))>.12){
  if(Math.abs(top-bottom)>Math.abs(left-right)){
   if(top>bottom)guard={axis:'y',side:'low',start:p[1]-.06,end:p[1]+.15};
   else guard={axis:'y',side:'high',start:p[1]+p[3]-.15,end:p[1]+p[3]+.06};
  }else{
   if(left>right)guard={axis:'x',side:'low',start:p[0]-.06,end:p[0]+.15};
   else guard={axis:'x',side:'high',start:p[0]+p[2]-.15,end:p[0]+p[2]+.06};
  }
 }
 return {strength:measured?Math.max(0,Math.min(1,strength)):0,body,guard,bodyFit:fit};
}
/** Radial corner rounding, zero on cardinal extrema and central features.
 * Inward-only and smoothly tapered outside the selected body. */
function factor(s:FrameStyle,x:number,y:number):number{
 const b=s.body,u=(x-b.x-b.w/2)/(b.w/2),v=(y-b.y-b.h/2)/(b.h/2);
 const r=Math.hypot(u,v);
 if(r<=1||r>=1.85)return 1;
 // Blend points outside the normalized body ellipse inward. The smooth
 // saturation avoids kinks at diagonal rays or collapsing a corner.
 const excess=r-1,delta=.24*excess*excess/(excess*excess+.18*.18);
 const taper=1-smooth(1.45,1.85,r);
 const g=s.guard;
 const protection=g?(g.side==='low'?smooth(g.start,g.end,g.axis==='x'?x:y):1-smooth(g.start,g.end,g.axis==='x'?x:y)):1;
 return 1-s.strength*delta*taper*protection*headRoundnessFactor(s.bodyFit,x,y)/r;
}
export function stylePoint(s:FrameStyle|undefined,x:number,y:number):[number,number]{
 if(!s)return [x,y];
 const b=s.body,cx=b.x+b.w/2,cy=b.y+b.h/2,f=factor(s,x,y);
 return fitBodyPoint(s.bodyFit,cx+(x-cx)*f,cy+(y-cy)*f);
}
/** Radial mapping keeps the ray fixed, making inversion a small scalar
 * bisection rather than raster distortion or a coupled mesh solve. */
export function unstylePoint(s:FrameStyle|undefined,x:number,y:number):[number,number]{
 if(!s)return [x,y];
 [x,y]=unfitBodyPoint(s.bodyFit,x,y);
 const b=s.body,cx=b.x+b.w/2,cy=b.y+b.h/2,dx=x-cx,dy=y-cy;
 if(factor(s,x,y)===1)return [x,y];
 let lo=1,hi=1/(1-.22*s.strength);
 for(let i=0;i<12;i++){
  const m=(lo+hi)/2,f=factor(s,cx+dx*m,cy+dy*m);
  if(m*f<1)lo=m;else hi=m;
 }
 const m=(lo+hi)/2;return [cx+dx*m,cy+dy*m];
}
