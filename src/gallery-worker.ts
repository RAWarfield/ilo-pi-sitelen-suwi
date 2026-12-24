import {compile} from './engine.js';
import {loadGlyphs} from './catalog-loader.js';
import {BUILTIN_DEFAULTS,profileKey,type DefaultProfile} from './default-profile.js';
export interface GalleryJob {id:string;notation:string}
export interface GalleryRequest {generation:number;jobs:GalleryJob[];profile:DefaultProfile;baseline:boolean}
export interface GalleryResult {generation:number;id:string;svg?:string;baseline?:string;baselineError?:string;error?:string}
const context=self as unknown as {onmessage:((e:MessageEvent<GalleryRequest>)=>void)|null;postMessage:(m:GalleryResult)=>void};
const resolver=loadGlyphs();
let generation=0;
const original=new Map<string,string>();
let lastKey='',latest=new Map<string,string>();
function render(notation:string,glyphs:Awaited<typeof resolver>,profile:DefaultProfile,map:Map<string,string>){
 let svg=map.get(notation);
 if(!svg){const r=compile(notation,glyphs,profile),errors=r.diagnostics.filter(d=>d.severity==='error');if(errors.length)throw Error(errors.map(d=>d.message).join('; '));svg=r.svg}
 // Keep the two modes and recent edits cached without unbounded growth.
 map.delete(notation);map.set(notation,svg);
 if(map.size>128)map.delete(map.keys().next().value!);
 return svg;
}
context.onmessage=async({data:r})=>{
 generation=r.generation;
 const k=profileKey(r.profile);if(k!==lastKey){latest=new Map();lastKey=k}
 const isOriginal=k===profileKey(BUILTIN_DEFAULTS);
 const map=isOriginal?original:latest;
 for(const job of r.jobs){
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  if(generation!==r.generation)return;
  const result:GalleryResult={generation:r.generation,id:job.id};
  try{
   const glyphs=await resolver;if(generation!==r.generation)return;
   try{result.svg=render(job.notation,glyphs,r.profile,map)}catch(e){result.error=String(e)}
   if(r.baseline)try{result.baseline=render(job.notation,glyphs,BUILTIN_DEFAULTS,original)}catch(e){result.baselineError=String(e)}
  }catch(e){result.error=String(e);if(r.baseline)result.baselineError=String(e)}
  if(generation===r.generation)context.postMessage(result);
 }
};
