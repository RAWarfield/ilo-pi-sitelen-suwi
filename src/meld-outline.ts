import type {Affine,Asset,Drawing,Rect} from './contracts.js';
import {identity,inverse,multiply,point,viewBoxMatrix} from './affine.js';
import {mapShape} from './shape-map.js';
import {drawingContour} from './contours.js';
import {BOUNDARY_DATA} from './meld-boundary-data.js';
import {capsuleBoundary} from './capsule-shape.js';
import {glyphKey} from './glyph-key.js';
export type XY=readonly [number,number];
export type MeldLeaf=Extract<Drawing,{kind:'asset'|'capsule'}>;
export interface Surface {leaf:MeldLeaf;parent:Affine;visible:(p:XY)=>boolean;owner?:Drawing}
export interface SamplePoint {u:number;s:number;p:XY}
export interface Boundary {
 surface:Surface;source:ReadonlyArray<XY>;samples:SamplePoint[];length:number;clockwise:boolean;
 bounds:Rect;center:XY;half:XY;
}
export const distance=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function closestOnSegment(p:XY,a:XY,b:XY){
 const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
 const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
 const q:XY=[a[0]+dx*t,a[1]+dy*t];
 return {t,distance:distance(p,q)};
}
export const lerp=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const sourceCache=new WeakMap<Asset,ReadonlyArray<XY>>();
export function sourceBoundary(asset:Asset):ReadonlyArray<XY>{
 let loop=sourceCache.get(asset);if(loop)return loop;
 loop=asset.component?.boundary??BOUNDARY_DATA[glyphKey(asset)]??[];
 sourceCache.set(asset,loop);return loop;
}
function rectBounds(ps:ReadonlyArray<XY>):Rect{
 const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 return {x,y,w:Math.max(.00001,Math.max(...xs)-x),h:Math.max(.00001,Math.max(...ys)-y)};
}
/** Collect each actual glyph once, in logical order. Painter order is
 * deliberately not read. Clipping/masks still constrain visible contacts. */
export function surfaces(d:Drawing,parent:Affine=identity,visible:(p:XY)=>boolean=()=>true,owner?:Drawing):Surface[]{
 if(d.kind==='asset'||d.kind==='capsule')return [{leaf:d,parent,visible,owner}];
 if(d.kind!=='group')return [];
 const m=d.matrix?multiply(parent,d.matrix):parent,clip=d.clip,inv=clip?inverse(m):undefined,
  mask=d.mask?drawingContour(d.mask,m,false):undefined;
 const allowed=(p:XY)=>{
  if(!visible(p))return false;
  if(clip&&inv){const [x,y]=point(inv,p[0],p[1]);if(x<clip.x||x>clip.x+clip.w||y<clip.y||y>clip.y+clip.h)return false}
  return !d.mask||!!mask?.sample(p[0],p[1]);
 };
 return d.children.flatMap(c=>surfaces(c,m,allowed,d.componentAssembly?d:owner));
}
export function makeBoundary(surface:Surface,explicitOutline?:ReadonlyArray<XY>):Boundary|undefined{
 const {leaf,parent}=surface,b=leaf.box;
 let source:ReadonlyArray<XY>,map:(p:XY)=>XY;
 if(leaf.kind==='asset'){
  const {asset,warp,frameStyle}=leaf;source=explicitOutline??sourceBoundary(asset);
  const [x,y,w,h]=asset.viewBox,m=multiply(parent,viewBoxMatrix(asset,b));
  map=p=>{const [u,v]=mapShape((p[0]-x)/w,(p[1]-y)/h,warp,frameStyle);return point(m,x+w*u,y+h*v)};
 }else{source=capsuleBoundary(b);map=p=>point(parent,p[0],p[1])}
 if(source.length<3)return;
 const mapped=source.map(map);
 const approximate=mapped.reduce((sum,p,i)=>sum+distance(p,mapped[(i+1)%mapped.length]),0);
 // Bounded adaptive sampling in document units. Large imported scales do
 // not produce unbounded work; transformed/warped edges get subdivisions.
 const step=Math.max(.8,approximate/700),samples:SamplePoint[]=[{u:0,s:0,p:mapped[0]}];
 let length=0,area=0;
 for(let i=0;i<source.length;i++){
  const a=source[i],z=source[(i+1)%source.length],count=Math.max(1,Math.min(128,Math.ceil(distance(mapped[i],mapped[(i+1)%mapped.length])/step)));
  for(let j=1;j<=count;j++){
   const t=j/count,p=map(lerp(a,z,t)),prev=samples.at(-1)!.p;
   length+=distance(prev,p);area+=prev[0]*p[1]-p[0]*prev[1];samples.push({u:i+t,s:length,p});
  }
 }
 if(length<.00001)return;
 const fit=rectBounds([point(parent,b.x,b.y),point(parent,b.x+b.w,b.y),point(parent,b.x+b.w,b.y+b.h),point(parent,b.x,b.y+b.h)]);
 const box=explicitOutline?rectBounds(samples.map(p=>p.p)):fit;
 const center:XY=[box.x+box.w/2,box.y+box.h/2],half:XY=[box.w/2,box.h/2];
 return {surface,source,samples,length,clockwise:area>=0,bounds:rectBounds(samples.map(p=>p.p)),center,half};
}
export const wrap=(x:number,n:number)=>((x%n)+n)%n;
export const advanceArc=(a:number,b:number,n:number)=>wrap(b-a,n);
export function sourceArc(b:Boundary,u:number):number{
 u=wrap(u,b.source.length);const ps=b.samples;
 let lo=0,hi=ps.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(ps[mid].u<=u)lo=mid;else hi=mid}
 const a=ps[lo],z=ps[hi],t=(u-a.u)/(z.u-a.u);return a.s+(z.s-a.s)*t;
}
export function bearing(b:Boundary,p:XY):number{
 const dx=(p[0]-b.center[0])/b.half[0],dy=(p[1]-b.center[1])/b.half[1];
 return wrap(Math.atan2(dx,-dy)*180/Math.PI,360);
}
export const angleDistance=(a:number,b:number)=>Math.min(wrap(a-b,360),wrap(b-a,360));
export function chooseBearing(b:Boundary,angle:number,indices?:readonly SamplePoint[]):SamplePoint|undefined{
 let best:SamplePoint|undefined,err=Infinity,radius=-1;
 for(const p of indices??b.samples.slice(0,-1)){
  const d=angleDistance(bearing(b,p.p),angle),r=distance(p.p,b.center);
  if(d<err-1e-6||Math.abs(d-err)<=1e-6&&r>radius){best=p;err=d;radius=r}
 }
 return best;
}
export const nearBounds=(a:Rect,b:Rect,gap:number)=>a.x<=b.x+b.w+gap&&a.x+a.w+gap>=b.x&&a.y<=b.y+b.h+gap&&a.y+a.h+gap>=b.y;
/** Spatial index of actual exterior polyline segments, not bounding boxes.
 * Visibility uses only clips/masks, never which glyph is painted on top. */
export function contactIndex(b:Boundary,tolerance:number):(p:XY)=>boolean{
 const cell=Math.max(4,tolerance*2,Math.max(b.bounds.w,b.bounds.h)/40),origin=b.bounds;
 const ix=(x:number)=>Math.floor((x-origin.x)/cell),iy=(y:number)=>Math.floor((y-origin.y)/cell);
 const buckets=new Map<string,Array<[XY,XY]>>();
 for(let i=1;i<b.samples.length;i++){
  const a=b.samples[i-1].p,z=b.samples[i].p;
  if(!b.surface.visible(lerp(a,z,.5)))continue;
  const seg:[XY,XY]=[a,z];
  for(let x=ix(Math.min(a[0],z[0]));x<=ix(Math.max(a[0],z[0]));x++)
   for(let y=iy(Math.min(a[1],z[1]));y<=iy(Math.max(a[1],z[1]));y++){
    const key=x+','+y,old=buckets.get(key);if(old)old.push(seg);else buckets.set(key,[seg]);
   }
 }
 return p=>{
  if(p[0]<origin.x-tolerance||p[0]>origin.x+origin.w+tolerance||p[1]<origin.y-tolerance||p[1]>origin.y+origin.h+tolerance)return false;
  for(let x=ix(p[0]-tolerance);x<=ix(p[0]+tolerance);x++)
   for(let y=iy(p[1]-tolerance);y<=iy(p[1]+tolerance);y++){
    for(const [a,z] of buckets.get(x+','+y)??[])if(closestOnSegment(p,a,z).distance<=tolerance)return true;
   }
  return false;
 };
}
