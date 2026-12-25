import type {Affine,Asset,Drawing,OrientationSpec,Paint,Rect} from './contracts.js';
import {ORIENTABLE_COMPONENT_DATA} from './orientable-component-data.js';
import {glyphKey} from './glyph-key.js';
import {componentDefinition} from './glyph-components.js';
import {mapShape} from './shape-map.js';
import {point} from './affine.js';
import {rect,union} from './geometry.js';
import {activeWarp,warpBounds} from './deformation.js';
import {piNeckArtwork} from './pi-neck.js';
type XY=readonly [number,number];
/** Component definitions are source-bound and independent of X or layout.
 * Body and moving component have their own vector artwork, ink and contour. */
export interface OrientableComponent{
 role:'head'|'neck'|'foot'|'vowel';bearing:number;placement:'edge'|'interior';behind:boolean;
 paths?:number[];sharedPaths?:number[];subpaths?:Record<string,number[]>;cut?:number;bodyExtent?:number;bodyCompletion?:{paths:number[];cubic:number[]};body:Asset;head:Asset;
}
export type OrientableComponentIndex=Readonly<Record<string,OrientableComponent>>;
const componentCache=new WeakMap<Asset,OrientableComponent|undefined>();
export function orientableComponent(asset:Asset,index=0):OrientableComponent|undefined{
 if(index!==0)return;
 if(!componentCache.has(asset))componentCache.set(asset,ORIENTABLE_COMPONENT_DATA[glyphKey(asset)]);
 return componentCache.get(asset);
}
const bearing=(angle:number)=>((angle%360)+360)%360;
const directions=(angle:number):[XY,XY]=>{const a=angle*Math.PI/180;return [[Math.sin(a),-Math.cos(a)],[Math.cos(a),Math.sin(a)]]};
const dot=(a:XY,b:XY)=>a[0]*b[0]+a[1]*b[1];
const center=(b:Rect):XY=>[b.x+b.w/2,b.y+b.h/2];
const bbox=(ps:XY[]):Rect=>{const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return rect(x,y,Math.max(...xs)-x,Math.max(...ys)-y)};
/** Intersect a ray parallel to the desired outward bearing with the actual
 * capsule outline, rather than a rectangular fit-box edge. */
export function attachmentPoint(loop:readonly XY[],angle:number,cross?:number):XY{
 const [normal,tangent]=directions(angle);
 const ts=loop.map(p=>dot(p,tangent)),lo=Math.min(...ts),hi=Math.max(...ts);
 const t=Math.max(lo+(hi-lo)*.01,Math.min(hi-(hi-lo)*.01,cross??(lo+hi)/2));
 let best:XY|undefined,d=-Infinity;
 for(let i=0;i<loop.length;i++){
  const a=loop[i],z=loop[(i+1)%loop.length],ta=dot(a,tangent),tz=dot(z,tangent);
  if(Math.abs(ta-tz)<1e-9||t<Math.min(ta,tz)||t>Math.max(ta,tz))continue;
  const f=(t-ta)/(tz-ta),p:XY=[a[0]+(z[0]-a[0])*f,a[1]+(z[1]-a[1])*f],q=dot(p,normal);
  if(q>d){d=q;best=p}
 }
 return best??loop.reduce((a,b)=>dot(a,normal)>dot(b,normal)?a:b);
}
const sourceBox=(a:Asset):Rect=>rect(a.viewBox[0],a.viewBox[1],a.viewBox[2],a.viewBox[3]);
function contains(loop:readonly XY[],p:XY):boolean{
 let inside=false;
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const a=loop[i],b=loop[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
/** Position one rigid source-defined part. The unchanged capsule and child
 * fitting remain in the original local coordinate system. Subsequent R,
 * reflection, scaling, painting and meld remain ordinary scene features. */
export function orientArtwork(base:Extract<Drawing,{kind:'asset'}>,spec:OrientationSpec|undefined):Paint|undefined{
 const pi=piNeckArtwork(base,spec);if(pi)return pi;
 if(!spec)return;
 const component=orientableComponent(base.asset,spec.index);if(!component)return;
 const angle=bearing(spec.angle),native=bearing(component.bearing),delta=bearing(angle-native);
 if(delta<1e-8||delta>360-1e-8)return;
 const b=base.box,source=sourceBox(base.asset),headSource=sourceBox(component.head);
 const vowel=component.placement==='interior';
 // Vowels attach to the original main syllable capsule, not the final-n
 // subfix or a bounding rectangle around the entire syllable.
 const loop=vowel?(componentDefinition(base.asset)?.outlines[0]?.loop??component.body.component!.boundary):component.body.component!.boundary;
 const headCenter=center(headSource),[,nativeTangent]=directions(native);
 const map=(p:XY):XY=>{
  const [u,v]=mapShape((p[0]-source.x)/source.w,(p[1]-source.y)/source.h,base.warp,base.frameStyle);
  return [b.x+b.w*u,b.y+b.h*v];
 };
 const mappedLoop=loop.map(map);
 let sourceAnchor=attachmentPoint(loop,native,dot(headCenter,nativeTangent));
 if(component.cut!==undefined){
  // The original seam—not the extended, newly closed body—is the
  // attachment reference for integrated heads.
  sourceAnchor=native===90||native===270?[source.x+source.w*component.cut,headCenter[1]]:[headCenter[0],source.y+source.h*component.cut];
 }
 const target=attachmentPoint(mappedLoop,angle);
 // Uniform size is based on the source head and nominal fit, not its bearing.
 const scale=Math.min(b.w/source.w,b.h/source.h,base.asset.inner?100/Math.max(source.w,source.h):Infinity);
 const rad=delta*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad),[normal]=directions(angle);
 const seamWidth=native===90||native===270?headSource.h:headSource.w;
 const inset=component.cut!==undefined?Math.min(12,Math.max(3,scale*seamWidth*.12)):vowel?1.5:0;
 const matrix=(q:number,overlap:number,anchor:XY=target):Affine=>{
  const x=anchor[0]-normal[0]*overlap,y=anchor[1]-normal[1]*overlap;
  return [c*q,s*q,-s*q,c*q,x-q*(c*sourceAnchor[0]-s*sourceAnchor[1]),y-q*(s*sourceAnchor[0]+c*sourceAnchor[1])];
 };
 let m=matrix(scale,inset);
 if(vowel){
  // A narrow consonant can have less room on a different edge. Keep
  // the stem attached and uniformly reduce only the vowel if necessary.
  const samples=component.head.ink?.chains.flat()??[];
  const [,tangent]=directions(angle),ts=mappedLoop.map(p=>dot(p,tangent)),lo=Math.min(...ts),hi=Math.max(...ts);
  const anchors=[0,-.12,.12,-.24,.24,-.36,.36].map(f=>attachmentPoint(mappedLoop,angle,(lo+hi)/2+f*(hi-lo)));
  let best=0;
  fit:for(const f of [1,.92,.84,.76,.68,.60,.50,.40])for(const extra of [0,1.5,3,5,8,12])for(const anchor of anchors){
   const candidate=matrix(scale*f,inset+extra,anchor),inside=samples.filter(p=>contains(mappedLoop,point(candidate,p[0],p[1]))).length;
   const score=inside/Math.max(1,samples.length);
   if(score>best){best=score;m=candidate}
   if(score>=.985){m=candidate;break fit}
  }
 }
 const head:Drawing={kind:'group',children:[{kind:'asset',asset:component.head,box:headSource,pen:base.pen}],matrix:m,transform:'matrix('+m.join(' ')+')'};
 const body:Drawing={...base,asset:component.body};
 const moved=bbox([[headSource.x,headSource.y],[headSource.x+headSource.w,headSource.y],[headSource.x,headSource.y+headSource.h],[headSource.x+headSource.w,headSource.y+headSource.h]].map(p=>point(m,p[0],p[1])));
 return {drawing:{kind:'group',componentAssembly:true,children:component.behind?[head,body]:[body,head]},bounds:union([activeWarp(base.warp)?warpBounds(b,base.warp):b,moved])};
}
