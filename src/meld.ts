import type {Drawing} from './contracts.js';
import type {DefaultProfile} from './default-profile.js';
import {chooseMeldArcs,inCut} from './meld-arc.js';
import {makeBoundary,contactIndex,nearBounds,surfaces,type Boundary,type MeldLeaf,type XY} from './meld-outline.js';
import {glyphComponents} from './glyph-components.js';
import {cutOutline,outlineContact,type OutlineCut} from './meld-ink.js';
import {paintRanks} from './paint-sequence.js';
export interface MeldPaint {mode:number;outlineCuts?:ReadonlyMap<number,OutlineCut>;capsuleStroke?:XY[][]}
export type MeldPaints=ReadonlyMap<MeldLeaf,MeldPaint>;
function hasMeld(d:Drawing):boolean{
 return d.kind==='group'?d.children.some(hasMeld):d.kind==='asset'||d.kind==='capsule'?!!d.meld?.mode:false;
}
/** One final paint-only pass. Contacts can come from any neighbor's original
 * exterior silhouette, but only the target's declared capsule loops are cut.
 * Interior artwork, heads, fill, geometry, and layers are not edited. */
export function resolveMelds(drawing:Drawing,profile:Pick<DefaultProfile,'meldTolerance'|'meldLayer'>):MeldPaints{
 const result=new Map<MeldLeaf,MeldPaint>();
 if(!hasMeld(drawing))return result;
 const all=surfaces(drawing),neighbors=all.map(s=>makeBoundary(s)).filter((b):b is Boundary=>!!b),tolerance=profile.meldTolerance;
 const indexes=new Map<Boundary,(p:XY)=>boolean>(),ranks=paintRanks(drawing);
 for(const surface of all){
  const leaf=surface.leaf,spec=leaf.meld;if(!spec?.mode)continue;
  const filter=spec.mode===3?0:(spec.layer??profile.meldLayer),rank=ranks.get(leaf)!;
  const candidates=spec.mode===3?[]:neighbors.filter(o=>o.surface.leaf!==leaf&&(!surface.owner||surface.owner!==o.surface.owner)&&(!filter||Math.sign(ranks.get(o.surface.leaf)!-rank)===filter));
  const contacts=(b:Boundary,allowed:(s:number)=>boolean)=>{
   const tests=candidates.filter(o=>nearBounds(b.bounds,o.bounds,tolerance)).map(o=>{let f=indexes.get(o);if(!f){f=contactIndex(o,tolerance);indexes.set(o,f)}return f});
   return b.samples.slice(0,-1).filter(p=>allowed(p.s)&&surface.visible(p.p)&&tests.some(f=>f(p.p)));
  };
  if(leaf.kind==='asset'){
   const parts=glyphComponents(leaf.asset).outlines,outlineCuts=new Map<number,OutlineCut>();
   for(const [i,part] of parts.entries()){
    if(!part.chains.length)continue;
    const b=makeBoundary(surface,part.definition.loop);if(!b)continue;
    const cuts=chooseMeldArcs(b,spec,spec.mode===3?[]:contacts(b,outlineContact(part,b,tolerance)),tolerance);
    if(!cuts.length)continue;
    const plan=cutOutline(part,b,cuts);if(plan)outlineCuts.set(i,plan);
   }
   if(outlineCuts.size)result.set(leaf,{mode:spec.mode,outlineCuts});
  }else{
   const b=makeBoundary(surface);if(!b)continue;
   const cuts=chooseMeldArcs(b,spec,contacts(b,()=>true),tolerance);if(!cuts.length)continue;
   const capsuleStroke:XY[][]=[];let run:XY[]=[];
   const flush=()=>{if(run.length)capsuleStroke.push(run);run=[]};
   for(const p of b.samples){if(cuts.some(cut=>inCut(cut,p.s,b.length)))flush();else run.push(p.p)}
   flush();result.set(leaf,{mode:spec.mode,capsuleStroke});
  }
 }
 return result;
}
