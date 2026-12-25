import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Block,Paint,Rect,Warp} from './contracts.js';
import {expand,rect,withInsets} from './geometry.js';
import {rotatedBox,usesRotation} from './rotation-fit.js';
import {drawingContour} from './contours.js';
import {gridDamage,makeDockGrid,moveGrid,type DockGrid} from './docking-grid.js';
import {defaultBandHeight} from './band-envelope.js';
import {identity} from './affine.js';
import {advance} from './spacing.js';
import {directionalPosition} from './directional-contact.js';
import type {Offset} from './cursor-snap.js';


/** Punctuation is a common baseline, not another ordinary glyph.
 * Reward sustained contact across the body width, rather than only its
 * closest point. Rounded endpoint whitespace is intentionally ignored. */
export function baselineContact(body:DockGrid,band:DockGrid,profile:GeometryProfile=BUILTIN_DEFAULTS):number{
 const low=Math.max(body.bounds.x,band.bounds.x),high=Math.min(body.bounds.x+body.bounds.w,band.bounds.x+band.bounds.w);
 if(high<=low)return 100;
 let total=0,count=0,contact=0;
 for(let i=0;i<36;i++){
  const x=low+(high-low)*(.06+.88*(i+.5)/36);
  const a=Math.floor((x-body.bounds.x)*body.nx/body.bounds.w),b=Math.floor((x-band.bounds.x)*band.nx/band.bounds.w);
  const p=body.bottom[a]+body.bounds.y,q=band.top[b]+band.bounds.y;
  if(!Number.isFinite(p)||!Number.isFinite(q))continue;
  const gap=q-p;
  // A small seam overlap joins the silhouettes. Do not bridge the
  // interior of any word merely to improve average contact.
  total+=Math.min(40,Math.max(0,gap+profile.bandOverlap)*1.8+Math.max(0,-gap-(profile.bandOverlap+3))*.85+Math.max(0,-gap-(profile.bandOverlap+9))*3);
  if(gap<=3-profile.bandOverlap&&gap>=-6-profile.bandOverlap)contact++;
  count++;
 }
 return count?total/count+3*(1-contact/count):100;
}

export interface BandPlan {slot:Rect;warp?:Warp;extent?:Rect}
/** A sentence-ending mark fits to the already committed bottom contours.
 * The sentence is read-only. Explicit gap, rotation and translation lock
 * the nominal placement. Existing scale remains relative to sentence width. */
export function punctuationFit(main:Paint,natural:{w:number;h:number},last:Block,profile:GeometryProfile=BUILTIN_DEFAULTS,cursor?:Offset,unshifted?:{w:number;h:number}):BandPlan{
 const o=last.options,explicit=last.source.modifiers.map(m=>m.command);
 const previous=makeDockGrid(drawingContour(main.drawing,identity,false));
 // Preserve ordinary full-width baseline. If explicit body geometry
 // extends beyond the logical box, the automatic band can span it too.
 const autoWidth=!explicit.includes('*')&&(!o.docking||!explicit.includes('@'));
 const left=autoWidth&&previous?Math.min(0,previous.bounds.x):0;
 const right=autoWidth&&previous?Math.max(natural.w,previous.bounds.x+previous.bounds.w):natural.w;
 const width=(right-left)*o.scale[0]*(autoWidth?profile.bandWidth:1);
 // Slightly flatter default band, while explicit * retains exact old height.
 const localHeight=(last.localPreferred??last.preferred).h;
 const height=explicit.includes('*')?localHeight:defaultBandHeight(last.source.value,natural,localHeight,profile);
 const baseline=cursor&&unshifted?unshifted.h+cursor[1]:natural.h;
 const y=o.gapExplicit?baseline+o.gap:advance(baseline,profile.gap,true);
 let nominal=rect(left+(autoWidth?(right-left-width)/2:cursor?.[0]??0),y,width,height);
 if(!o.docking&&!o.gapExplicit&&previous){
  // Bands retain their separate envelope policy, but are placed by the
  // same directional contact rule on Y. Fit/rotate first; authored @
  // is applied only in the final paint. No automatic bending.
  const grid=makeDockGrid(drawingContour(last.paint(nominal,undefined,{logical:true,rotateInSlot:true}).drawing,identity,false));
  const body={slot:rect(0,0,natural.w,natural.h),grid:previous,reserved:false};
  const target={slot:nominal,grid,reserved:false};
  nominal={...nominal,y:directionalPosition([body],target,'v',-profile.bandOverlap,Math.max(0,baseline-height/2))};
 }
 const fixed=!o.docking||o.gapExplicit||explicit.includes('@')||explicit.includes('r')||!!cursor;
 // Slot is the pre-rotation band. Reserve the oriented envelope separately
 // (without applying author translation or affecting earlier glyphs).
 const extent=usesRotation(o.rotate)?(()=>{
  const b=rotatedBox(withInsets(nominal,o.margin),o.rotate),size=expand(b,o.margin);
  return rect(b.x-o.margin[3],b.y-o.margin[0],size.w,size.h);
 })():undefined;
 let result:BandPlan={slot:nominal,extent};
 if(fixed)return result;
 if(!previous)return result;
 const strength=o.deformation??profile.deformation;
 const variants:Array<Warp|undefined>=[undefined];
 if(last.deformable&&!o.warp&&strength>0){
  if(!explicit.includes('*')){
   variants.push([0,-.12*strength,0,0]);
   // Paired edge displacement avoids pinching the stripe separation.
   variants.push([0,.08*strength,0,-.08*strength]);
  }
 }
 let best=Infinity;
 for(const warp of variants){
  const grid=makeDockGrid(drawingContour(last.paint(nominal,warp).drawing,identity,false));
  if(!grid)continue;
  const range=explicit.includes('*')?Math.min(12,height*.65):Math.min(20*Math.max(1,profile.bandTuck/.38,profile.bandOverlap/2),height*Math.max(.65,profile.bandTuck));
  for(let i=0;i<=24;i++){
   const dy=Math.max(natural.h-(explicit.includes('*')?8:Math.max(8,height*profile.bandTuck))-y,-range+i*2*range/24),g=moveGrid(grid,0,dy),damage=gridDamage(previous,g);
   // Geometric fit scores the minimum possible coverage, independent of
   // which layer the author selects. It never returns a layer decision.
   const cost=baselineContact(previous,g,profile)+Math.min(damage.newCovered,damage.oldCovered)*.18
      +Math.max(0,damage.overlap/Math.max(1,width)-7)*2+Math.abs(dy)*.10
      +(warp?warp.reduce((s,a)=>s+Math.abs(a),0)*12+.35:0);
   if(cost<best-1e-7){best=cost;result={slot:{...nominal,y:y+dy},warp}}
  }
 }
 return result;
}
