import type {MeldSpec} from './contracts.js';
import {advanceArc,angleDistance,bearing,chooseBearing,wrap,type Boundary,type SamplePoint} from './meld-outline.js';
export interface ArcCut {start:number;extent:number}
const clockwise=(b:Boundary,a:number,z:number):ArcCut=>b.clockwise?{start:a,extent:advanceArc(a,z,b.length)}:{start:z,extent:advanceArc(z,a,b.length)};
function shortest(b:Boundary,a:number,z:number):ArcCut{
 const cw=clockwise(b,a,z),other={start:wrap(cw.start+cw.extent,b.length),extent:b.length-cw.extent};
 return cw.extent<=other.extent?cw:other;
}
export function inCut(cut:ArcCut,s:number,total:number):boolean{
 return cut.extent>=total-1e-7||advanceArc(cut.start,s,total)<cut.extent;
}
/** Arc selection is independent of contact detection and ink rendering. */
export function chooseMeldArc(b:Boundary,spec:MeldSpec,contacts:readonly SamplePoint[],tolerance:number):ArcCut|undefined{
 if(spec.mode===0)return;
 if(spec.mode===3){
  const a=chooseBearing(b,spec.start),z=chooseBearing(b,spec.end);if(!a||!z)return;
  const same=wrap(spec.end-spec.start,360)===0;
  if(same)return spec.end===spec.start?undefined:{start:a.s,extent:b.length};
  const cut=clockwise(b,a.s,z.s);return cut.extent>1e-6?cut:undefined;
 }
 if(!contacts.length)return;
 if(spec.mode===2){
  const end=chooseBearing(b,spec.corner);if(!end)return;
  let start:SamplePoint|undefined;
  if(spec.contact!==undefined)start=chooseBearing(b,spec.contact,contacts);
  else start=contacts.reduce((best,p)=>shortest(b,p.s,end.s).extent<shortest(b,best.s,end.s).extent?p:best);
  if(!start)return;
  const cut=shortest(b,start.s,end.s);return cut.extent>1e-6?cut:undefined;
 }
 if(spec.contacts){
  const a=chooseBearing(b,spec.contacts[0],contacts),z=chooseBearing(b,spec.contacts[1],contacts);if(!a||!z)return;
  const cut=clockwise(b,a.s,z.s);return cut.extent>1e-6?cut:undefined;
 }
 if(contacts.length<2)return;
 // Exclude the largest contact-free gap: the shortest continuous arc
 // containing all contacts, including any exposed bridge between them.
 let largest=-1,start=0;
 for(let i=0;i<contacts.length;i++){
  const a=contacts[i],z=contacts[(i+1)%contacts.length],gap=advanceArc(a.s,z.s,b.length);
  if(gap>largest){largest=gap;start=z.s}
 }
 const extent=b.length-largest;
 // A tiny tangent or essentially full circumference does not establish a
 // meaningful automatic interval. Explicit endpoint modes remain available.
 return extent>=Math.max(1,tolerance*1.25)&&largest>=Math.max(tolerance*.8,b.length*.015)?{start,extent}:undefined;
}

/** Automatic contacts on opposing faces must not erase an untouched side
 * just to connect them. Use normalized (aspect-independent) bearings to
 * separate such regions; preserve the original single-bridge behavior when
 * there is no pair of clearly separated sides. Explicit arcs never split. */
export function chooseMeldArcs(b:Boundary,spec:MeldSpec,contacts:readonly SamplePoint[],tolerance:number):ArcCut[]{
 const single=()=>{const cut=chooseMeldArc(b,spec,contacts,tolerance);return cut?[cut]:[]};
 if(spec.mode!==1||spec.contacts||contacts.length<2)return single();
 const gaps=contacts.flatMap((a,i)=>{
  const z=contacts[(i+1)%contacts.length],extent=advanceArc(a.s,z.s,b.length);
  return extent>=Math.max(tolerance*2,b.length*.015)&&angleDistance(bearing(b,a.p),bearing(b,z.p))>75?[{a,z}]:[];
 });
 if(gaps.length<2)return single();
 return gaps.flatMap((g,i)=>{
  const start=g.z.s,end=gaps[(i+1)%gaps.length].a.s,extent=advanceArc(start,end,b.length);
  return extent>=Math.max(1,tolerance*1.25)?[{start,extent}]:[];
 });
}
