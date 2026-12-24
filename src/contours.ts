import type {Affine,Asset,Drawing,Rect,Warp,FrameStyle} from './contracts.js';
import {identity,inverse,multiply,point} from './affine.js';
import {capsuleContains,capsuleBaseContains} from './capsule-shape.js';
import {union} from './geometry.js';
import {activeWarp,warpBounds} from './deformation.js';
import {unmapShape} from './shape-map.js';

/** Sampled optical shape; 0=transparent, 1=opaque face, 2=border ink,
 * 3=protected interior ink. The underlying artwork remains vector SVG. */
export type Sample=0|1|2|3;
export interface Contour {bounds:Rect; sample:(x:number,y:number)=>Sample}
const inside=(b:Rect,x:number,y:number)=>x>=b.x&&y>=b.y&&x<b.x+b.w&&y<b.y+b.h;
const masks=new WeakMap<Asset,Uint8Array>();
function mask(a:Asset):Uint8Array|undefined{
 if(!a.contour)return;
 let m=masks.get(a);if(!m){
  m=Uint8Array.from(atob(a.contour.data),c=>c.charCodeAt(0));masks.set(a,m);
 }
 return m;
}
function transformedRect(b:Rect,m:Affine):Rect{
 const ps=[point(m,b.x,b.y),point(m,b.x+b.w,b.y),point(m,b.x,b.y+b.h),point(m,b.x+b.w,b.y+b.h)];
 const x=Math.min(...ps.map(p=>p[0])),y=Math.min(...ps.map(p=>p[1]));
 return {x,y,w:Math.max(...ps.map(p=>p[0]))-x,h:Math.max(...ps.map(p=>p[1]))-y};
}
function primitive(b:Rect,m:Affine,local:(x:number,y:number)=>Sample):Contour{
 const bounds=transformedRect(b,m),inv=inverse(m);
 return {bounds,sample:(x,y)=>{if(!inside(bounds,x,y))return 0;
  const [u,v]=point(inv,x,y);return inside(b,u,v)?local(u,v):0;
 }};
}
export function assetSample(a:Asset,u:number,v:number):Sample{
 if(u<0||u>=1||v<0||v>=1)return 0;
 const data=mask(a),n=a.contour?.size??0;if(!data||!n)return 1;
 const i=Math.min(n-1,Math.floor(u*n)),j=Math.min(n-1,Math.floor(v*n)),k=j*n+i;
 return ((data[k>>2]>>((k&3)*2))&3) as Sample;
}
function assetContour(a:Asset,b:Rect,m:Affine,warp?:Warp,frameStyle?:FrameStyle):Contour{
 if(!activeWarp(warp)&&!frameStyle)return primitive(b,m,(x,y)=>assetSample(a,(x-b.x)/b.w,(y-b.y)/b.h));
 const bounds=transformedRect(activeWarp(warp)?warpBounds(b,warp):b,m),inv=inverse(m);
 return {bounds,sample:(x,y)=>{
  if(!inside(bounds,x,y))return 0;
  const [px,py]=point(inv,x,y),[u,v]=unmapShape((px-b.x)/b.w,(py-b.y)/b.h,warp,frameStyle);
  return assetSample(a,u,v);
 }};
}
export function combineContours(shapes:Contour[],visible=true):Contour|undefined{
 if(!shapes.length)return;
 if(shapes.length===1)return shapes[0];
 const bounds=union(shapes.map(s=>s.bounds));
 return {bounds,sample:(x,y)=>{
  if(!inside(bounds,x,y))return 0;
  // Samples of the topmost visible child, matching SVG painter order.
  let result:Sample=0;
  for(let i=shapes.length-1;i>=0;i--){const s=shapes[i].sample(x,y);if(visible&&s)return s;if(s>result)result=s}
  return result;
 }};
}
export function drawingContour(d:Drawing,parent:Affine=identity,visible=true,styled=true):Contour|undefined{
 switch(d.kind){
  case 'asset':return assetContour(d.asset,d.box,parent,d.warp,styled?d.frameStyle:d.frameStyle?.bodyFit?{...d.frameStyle,strength:0}:undefined);
  case 'placeholder':return primitive(d.box,parent,()=>1);
  case 'capsule':{
   const b=d.box;
   return primitive(b,parent,(x,y)=>{
    const u=(x-b.x)/b.w,v=(y-b.y)/b.h;
    return capsuleBaseContains(u,v,b.w/b.h)?3:capsuleContains(u,v,b.w/b.h)?1:0;
   });
  }
  case 'group':{
   const m=d.matrix?multiply(parent,d.matrix):parent;
   const children=visible&&d.paintOrder?d.paintOrder.map(i=>d.children[i]):d.children;
   const combined=combineContours(children.map(c=>drawingContour(c,m,visible,styled)).filter((s):s is Contour=>!!s),visible);
   if(!combined||(!d.clip&&!d.mask))return combined;
   const inv=inverse(m),clip=d.clip,maskShape=d.mask?drawingContour(d.mask,m,visible,styled):undefined;
   return {bounds:combined.bounds,sample:(x,y)=>{
    if(clip&&!inside(clip,...point(inv,x,y)))return 0;
    if(d.mask&&!maskShape?.sample(x,y))return 0;
    return combined.sample(x,y);
   }};
  }
 }
}
