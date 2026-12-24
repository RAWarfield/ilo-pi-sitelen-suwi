import type {InkSample} from './contracts.js';
import type {OutlineComponent} from './glyph-components.js';
import {closestOnSegment,distance,sourceArc,advanceArc,type Boundary,type XY} from './meld-outline.js';
import {inCut,type ArcCut} from './meld-arc.js';
export interface OutlineCut {kept:InkSample[][];removed:InkSample[][]}
interface Tagged {p:InkSample;u:number;knot:boolean}
const cache=new WeakMap<OutlineComponent,Tagged[][]>();
/** Parameterize only explicitly declared outline centerlines against their
 * own capsule loop. Nearest-segment projection is an arc coordinate, NOT a
 * classification of artwork. Protected components are never an input. */
function tags(component:OutlineComponent):Tagged[][]{
 const prior=cache.get(component);if(prior)return prior;
 const loop=component.definition.loop,step=.4;
 const result=component.chains.map(chain=>{
  const samples:Array<{p:InkSample;knot:boolean}>=[];
  for(let i=0;i<chain.length;i++){
   const b=chain[i];if(!i){samples.push({p:b,knot:true});continue}
   const a=chain[i-1],count=Math.max(1,Math.ceil(distance([a[0],a[1]],[b[0],b[1]])/step));
   for(let j=1;j<=count;j++){
    const t=j/count,p:InkSample=j===count?b:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];samples.push({p,knot:j===count});
   }
  }
  return samples.map(({p,knot})=>{
   const xy:XY=[p[0],p[1]];let best=Infinity,u=0;
   for(let i=0;i<loop.length;i++){
    const d=closestOnSegment(xy,loop[i],loop[(i+1)%loop.length]);
    if(d.distance<best){best=d.distance;u=i+d.t}
   }
   return {p,u,knot};
  });
 });
 cache.set(component,result);return result;
}
/** The target must have actual editable capsule ink at the contact. Hidden
 * or protected head/branch portions of its source contour are excluded. */
export function outlineContact(component:OutlineComponent,b:Boundary,tolerance:number):(s:number)=>boolean{
 const positions=tags(component).flatMap(chain=>chain.map(p=>sourceArc(b,p.u))).sort((a,z)=>a-z);
 if(!positions.length)return ()=>false;
 const eps=Math.max(1.5,tolerance);
 return s=>{
  let lo=0,hi=positions.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(positions[mid]<s)lo=mid+1;else hi=mid}
  const a=positions[(lo+positions.length-1)%positions.length],z=positions[lo%positions.length];
  return Math.min(advanceArc(a,s,b.length),advanceArc(s,z,b.length))<=eps;
 };
}
/** Return new fragments ONLY for one declared outline component. Neither
 * protected source paths nor protected centerlines are reachable here. */
export function cutOutline(component:OutlineComponent,b:Boundary,cuts:readonly ArcCut[]):OutlineCut|undefined{
 const kept:InkSample[][]=[],removed:InkSample[][]=[];
 for(const chain of tags(component)){
  let run:Tagged[]=[],cutting=false;
  const flush=()=>{if(!run.length)return;(cutting?removed:kept).push(run.filter((p,i)=>i===0||i===run.length-1||p.knot).map(p=>p.p));run=[]};
  for(const p of chain){
   const next=cuts.some(cut=>inCut(cut,sourceArc(b,p.u),b.length));
   if(run.length&&cutting!==next)flush();
   cutting=next;run.push(p);
  }
  flush();
 }
 return removed.length?{kept,removed}:undefined;
}
