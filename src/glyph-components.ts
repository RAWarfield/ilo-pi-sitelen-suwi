import type {Affine,Asset,InkSample} from './contracts.js';
import {glyphKey} from './glyph-key.js';
import {GLYPH_COMPONENT_DATA} from './glyph-component-data.js';
/** Explicit source-vector intervals; each fractional index interpolates only
 * the original linear centerline segment and its original pen radius. */
export type InkRun=readonly [chain:number,start:number,end:number];
export interface OutlineDefinition{
 readonly paths:readonly number[];
 readonly loop:readonly (readonly [number,number])[];
 readonly runs:readonly InkRun[];
 readonly inverse:Readonly<Record<string,Affine>>;
}
export interface GlyphComponentDefinition{
 readonly inkHash:number;
 readonly outlines:readonly OutlineDefinition[];
 readonly protectedPaths:readonly number[];
 readonly facePaths:readonly number[];
}
export type GlyphComponentIndex=Readonly<Record<string,GlyphComponentDefinition>>;
export interface OutlineComponent{
 readonly definition:OutlineDefinition;
 readonly chains:InkSample[][];
}
export interface GlyphComponents{
 readonly definition?:GlyphComponentDefinition;
 readonly outlines:readonly OutlineComponent[];
 readonly protectedInk:InkSample[][];
}
const definitionCache=new WeakMap<Asset,GlyphComponentDefinition|undefined>();
export function componentDefinition(asset:Asset):GlyphComponentDefinition|undefined{
 if(definitionCache.has(asset))return definitionCache.get(asset);
 const found=asset.component?.outline??GLYPH_COMPONENT_DATA[glyphKey(asset)];
 // A regenerated stroke graph must be recompiled against source definitions.
 // Mismatches fail closed: all ink stays protected.
 let h=2166136261;
 for(const chain of asset.ink?.chains??[]){
  h=Math.imul(h^chain.length,16777619)>>>0;
  for(const p of chain)for(const v of p)h=Math.imul(h^Math.round(v*1000),16777619)>>>0;
 }
 const result=found?.inkHash===h?found:undefined;definitionCache.set(asset,result);return result;
}
const cache=new WeakMap<Asset,GlyphComponents>();
function sample(chain:InkSample[],u:number):InkSample{
 const i=Math.min(chain.length-1,Math.max(0,Math.floor(u))),a=chain[i],b=chain[i+1];
 if(!b||u-i<1e-8)return a;
 const t=u-i;return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
}
export function sliceInk(chain:InkSample[],from:number,to:number):InkSample[]{
 if(to-from<1e-8)return [sample(chain,from)];
 const points=[sample(chain,from)];
 for(let i=Math.floor(from)+1;i<to-1e-8;i++)points.push(chain[i]);
 points.push(sample(chain,to));return points;
}
/** Exactly partition the original graph. Only explicitly enumerated intervals
 * are editable; every other centerline interval (and any unattached dot)
 * belongs to protected ink. No geometry-based runtime classification. */
export function glyphComponents(asset:Asset):GlyphComponents{
 const old=cache.get(asset);if(old)return old;
 const definition=componentDefinition(asset),ink=asset.ink?.chains??[];
 if(!definition){const result={outlines:[],protectedInk:ink};cache.set(asset,result);return result}
 const reserved=new Map<number,Array<readonly [number,number]>>();
 const outlines=definition.outlines.map(d=>{
  const chains=d.runs.map(([index,a,b])=>{
   const list=reserved.get(index)??[];list.push([a,b]);reserved.set(index,list);
   return sliceInk(ink[index],a,b);
  });
  return {definition:d,chains};
 });
 const protectedInk=ink.flatMap((chain,index)=>{
  const parts=reserved.get(index);if(!parts?.length)return [chain];
  const slots=[...parts].sort((a,b)=>a[0]-b[0]),out:InkSample[][]=[];
  let last=0;
  for(const [a,b] of slots){if(a>last+1e-8)out.push(sliceInk(chain,last,a));last=Math.max(last,b)}
  if(last<chain.length-1-1e-8)out.push(sliceInk(chain,last,chain.length-1));
  return out;
 });
 const result={definition,outlines,protectedInk};cache.set(asset,result);return result;
}
