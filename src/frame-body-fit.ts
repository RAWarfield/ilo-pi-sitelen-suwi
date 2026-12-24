import type {Asset,FrameBodyFit,Rect,Warp} from './contracts.js';
import {glyphComponents} from './glyph-components.js';
/** A head/identifying band is derived from the explicitly protected ink
 * intervals and the authored interior rectangle. Its side is a source
 * property, not a choice based on children, scope or aspect. */
interface HeadBand {axis:'x'|'y';side:'low'|'high';end:number;anchor:number;crossLow:number;crossHigh:number}
const bands=new WeakMap<Asset,HeadBand|undefined>();
function bandFor(asset:Asset):HeadBand|undefined{
 if(bands.has(asset))return bands.get(asset);
 const [x,y,w,h]=asset.viewBox,p=asset.inner,points=glyphComponents(asset).protectedInk.flat();
 let result:HeadBand|undefined;
 if(p&&points.length&&w>0&&h>0){
  const xs=points.map(v=>(v[0]-x)/w),ys=points.map(v=>(v[1]-y)/h);
  const l=Math.max(0,Math.min(...xs)),r=Math.min(1,Math.max(...xs)),t=Math.max(0,Math.min(...ys)),b=Math.min(1,Math.max(...ys));
  const dx=Math.max(.001,r-l),dy=Math.max(.001,b-t);
  const scores=[
   {axis:'x' as const,side:'low' as const,end:r,anchor:(t+b)/2,crossLow:t,crossHigh:b,score:(p[0]-l)/dx},
   {axis:'x' as const,side:'high' as const,end:1-l,anchor:(t+b)/2,crossLow:t,crossHigh:b,score:(r-p[0]-p[2])/dx},
   {axis:'y' as const,side:'low' as const,end:b,anchor:(l+r)/2,crossLow:l,crossHigh:r,score:(p[1]-t)/dy},
   {axis:'y' as const,side:'high' as const,end:1-t,anchor:(l+r)/2,crossLow:l,crossHigh:r,score:(b-p[1]-p[3])/dy}
  ].sort((a,b)=>b.score-a.score);
  const q=scores[0];
  // Unclassifiable art stays rigid in selection and uses ordinary fitting;
  // this never fabricates another artwork or assumes a new head direction.
  if(q.score>.35&&q.end<.90){
   const low=Math.max(0,q.crossLow-.015),high=Math.min(1,q.crossHigh+.015);
   const anchor=low<.025&&high>.975?q.anchor:low<.025?low:high>.975?high:q.anchor;
   result={axis:q.axis,side:q.side,end:Math.min(.92,q.end+.025),anchor,crossLow:low,crossHigh:high};
  }
 }
 bands.set(asset,result);return result;
}
/** Preserve authored head proportions in the unscaled local fit region.
 * Fit the head into one nominal glyph, or uniformly reduce it for a
 * smaller nested slot. Extra space is distributed through the body. */
export function frameBodyFit(asset:Asset,box:Pick<Rect,'w'|'h'>):FrameBodyFit|undefined{
 const band=bandFor(asset);if(!band)return;
 const [, ,w,h]=asset.viewBox;
 const s=Math.min(100/w,100/h,box.w/w,box.h/h),sx=Math.min(1,w*s/box.w),sy=Math.min(1,h*s/box.h);
 return {...band,primary:band.axis==='x'?sx:sy,cross:band.axis==='x'?sy:sx};
}
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)};
const headDistance=(s:FrameBodyFit,p:number)=>s.side==='high'?1-p:p;
const crossFactor=(s:FrameBodyFit,d:number)=>s.cross+(1-s.cross)*smooth((d-s.end)/Math.min(.22,(1-s.end)*.75));
/** Keep the outer extrema anchored. The protected interval has a fixed
 * scale; body margins on either side of it absorb the remaining width.
 * This preserves the capsule silhouette rather than pinching its entire
 * shoulder when a head is narrower than an expanded body. */
function fitCross(s:FrameBodyFit,q:number,f:number,inverse=false):number{
 // A full-width head is part of the exterior. Its band can become
 // narrower than the body, with a smooth transition at the shoulder.
 if(s.crossLow<.025&&s.crossHigh>.975)return s.anchor+(q-s.anchor)*(inverse?1/f:f);
 const a=s.crossLow,b=s.crossHigh,A=s.anchor+(a-s.anchor)*f,B=s.anchor+(b-s.anchor)*f;
 const [l,r,L,R]=inverse?[A,B,a,b]:[a,b,A,B];
 if(q<=l)return l>1e-8?q*L/l:q;
 if(q>=r)return r<1-1e-8?R+(q-r)*(1-R)/(1-r):q;
 return L+(q-l)*(R-L)/Math.max(1e-8,r-l);
}
const primary=(s:FrameBodyFit,d:number)=>d<=s.end?d*s.primary:s.end*s.primary+(d-s.end)/(1-s.end)*(1-s.end*s.primary);
const inversePrimary=(s:FrameBodyFit,d:number)=>d<=s.end*s.primary?d/s.primary:s.end+(d-s.end*s.primary)/(1-s.end*s.primary)*(1-s.end);
export function fitBodyPoint(s:FrameBodyFit|undefined,x:number,y:number):[number,number]{
 if(!s)return [x,y];
 const p=s.axis==='x'?x:y,q=s.axis==='x'?y:x,d=headDistance(s,p),f=crossFactor(s,d);
 const mapped=primary(s,d),pp=s.side==='high'?1-mapped:mapped,qq=fitCross(s,q,f);
 return s.axis==='x'?[pp,qq]:[qq,pp];
}
export function unfitBodyPoint(s:FrameBodyFit|undefined,x:number,y:number):[number,number]{
 if(!s)return [x,y];
 const p=s.axis==='x'?x:y,q=s.axis==='x'?y:x,d=inversePrimary(s,headDistance(s,p)),f=crossFactor(s,d);
 const pp=s.side==='high'?1-d:d,qq=fitCross(s,q,f,true);
 return s.axis==='x'?[pp,qq]:[qq,pp];
}
export function headRoundnessFactor(s:FrameBodyFit|undefined,x:number,y:number):number{
 if(!s)return 1;
 const d=headDistance(s,s.axis==='x'?x:y);
 return smooth((d-s.end)/.16);
}
/** Only allow automatic bends on the edge opposite the head, where their
 * compact support cannot reach the protected band. Explicit ^ is separate. */
export function permitsAutomaticBodyWarp(s:FrameBodyFit|undefined,w:Warp|undefined):boolean{
 if(!s||!w)return true;
 const opposite=s.axis==='x'?(s.side==='low'?2:0):(s.side==='low'?3:1);
 return w.every((n,i)=>Math.abs(n)<1e-6||(i===opposite&&s.end*s.primary<=.64));
}
/** The interior hint is mapped through the same geometry as the artwork.
 * The safe-region search still checks the actual contour, not this hint. */
export function fittedInterior(s:FrameBodyFit|undefined,p:readonly number[]):readonly number[]{
 if(!s)return p;
 const [x,y,w,h]=p,ps:[[number,number],[number,number],[number,number],[number,number]]=[
  fitBodyPoint(s,x,y),fitBodyPoint(s,x+w,y),fitBodyPoint(s,x,y+h),fitBodyPoint(s,x+w,y+h)];
 const xs=ps.map(v=>v[0]),ys=ps.map(v=>v[1]),l=Math.min(...xs),t=Math.min(...ys);
 return [l,t,Math.max(...xs)-l,Math.max(...ys)-t];
}
