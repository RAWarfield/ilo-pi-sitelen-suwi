import type {Rect} from './contracts.js';

/** Neutral phonetic capsule, based on Gabel's syllables lesson:
 * https://jonathangabel.com/toki-pona/syllables-2/
 * A domed body tapers to a flared, bilobed foot. The short basal stroke
 * identifies the phonetic enclosure and is not part of its meldable outline.
 * All consumers use the same shape. Tall capsules reserve proportionally
 * shorter crown and foot regions, extending the middle rather than the foot. */
type XY=readonly [number,number];
type Curve=readonly [XY,XY,XY];
const start:XY=[.5,0];
const curves:readonly Curve[]=[
 [[.77,0],[.90,.16],[.90,.36]],
 [[.90,.57],[.85,.72],[.83,.80]],
 [[.96,.80],[1,.83],[1,.90]],
 [[1,.97],[.92,1],[.80,1]],
 [[.66,1],[.54,.96],[.50,.88]],
 [[.46,.96],[.34,1],[.20,1]],
 [[.08,1],[0,.97],[0,.90]],
 [[0,.83],[.04,.80],[.17,.80]],
 [[.15,.72],[.10,.57],[.10,.36]],
 [[.10,.16],[.23,0],start]
];
const basal:readonly XY[]=[[.27,.88],[.50,.88],[.73,.88]];
// The normal fitting search envelope stops above the identifying foot.
export const CAPSULE_INTERIOR=[.10,.06,.80,.76] as const;
// Rectangular mode does not run the contour search, so use a rectangle
// wholly inside the domed body rather than the larger search envelope.
export const CAPSULE_RECTANGULAR_INTERIOR=[.20,.17,.60,.61] as const;
const ratio=(aspect:number)=>Math.min(1,Math.max(.001,aspect));
const bendY=(v:number,aspect:number)=>{
 const r=ratio(aspect);
 return v<=.36?v*r:v>=.80?1-(1-v)*r:.36*r+(v-.36)/.44*(1-.56*r);
};
const unbendY=(v:number,aspect:number)=>{
 const r=ratio(aspect);
 return v<=.36*r?v/r:v>=1-.20*r?1-(1-v)/r:.36+(v-.36*r)/(1-.56*r)*.44;
};
export function capsuleInterior(aspect:number,rectangular=false):readonly number[]{
 const [x,y,w,h]=rectangular?CAPSULE_RECTANGULAR_INTERIOR:CAPSULE_INTERIOR;
 const top=bendY(y,aspect),bottom=bendY(y+h,aspect);
 return [x,top,w,bottom-top];
}
const inBox=(b:Rect,p:XY):XY=>[b.x+p[0]*b.w,b.y+bendY(p[1],b.w/b.h)*b.h];
type MapPoint=(x:number,y:number)=>XY;
const local:MapPoint=(x,y)=>[x,y];
const format=(p:XY)=>p.map(v=>String(Math.round(v*1000)/1000)).join(' ');
export function capsulePath(box:Rect,map:MapPoint=local):string{
 const p=(q:XY)=>format(map(...inBox(box,q)));
 return 'M'+p(start)+curves.map(c=>'C'+c.map(p).join(' ')).join('')+'Z';
}
export function capsuleBasePath(box:Rect,map:MapPoint=local):string{
 return basal.map((p,i)=>(i?'L':'M')+format(map(...inBox(box,p)))).join('');
}
const normalized:XY[]=[start];
let a=start;
for(const [b,c,d] of curves){
 for(let i=1;i<=16;i++){
  const t=i/16,s=1-t;
  normalized.push([s*s*s*a[0]+3*s*s*t*b[0]+3*s*t*t*c[0]+t*t*t*d[0],
   s*s*s*a[1]+3*s*s*t*b[1]+3*s*t*t*c[1]+t*t*t*d[1]]);
 }
 a=d;
}
normalized.pop(); // the last point equals start
/** Sampling is shared by docking, fitting and the outline-only meld pass. */
export const capsuleBoundary=(b:Rect):XY[]=>normalized.map(p=>inBox(b,p));
export function capsuleContains(u:number,v:number,aspect=1):boolean{
 if(u<0||u>1||v<0||v>1)return false;
 v=unbendY(v,aspect);
 let result=false;
 for(let i=0,j=normalized.length-1;i<normalized.length;j=i++){
  const [x,y]=normalized[i],[X,Y]=normalized[j];
  if((y>v)!==(Y>v)&&u<(X-x)*(v-y)/(Y-y)+x)result=!result;
 }
 return result;
}
/** Mark the basal identifying stroke as protected ink, not outline ink. */
export function capsuleBaseContains(u:number,v:number,aspect=1):boolean{
 return u>=basal[0][0]&&u<=basal[2][0]&&Math.abs(unbendY(v,aspect)-basal[1][1])<=.018;
}
