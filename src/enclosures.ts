import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Asset,Content,Drawing,GlyphResolver,Node,Options,Rect,Report,Warp,PenStyle,MeldSpec,OrientationSpec} from './contracts.js';
import {orientArtwork,orientableComponent} from './head-components.js';
import {expand,rect,union,withInsets} from './geometry.js';
import {penWeight} from './pen-style.js';
import {selectPremadeFrame} from './frame-selection.js';
import {frameEnvelope} from './frame-envelope.js';
import {frameStyleFor} from './frame-style.js';
import {fittedInterior,permitsAutomaticBodyWarp} from './frame-body-fit.js';
import {activeWarp,warpBounds} from './deformation.js';
import {frameTransform,type FrameTransform} from './frame-transform.js';
import {capsuleInterior} from './capsule-shape.js';
import {fitInterior,interiorRegion,infixSamples,capsuleRegion,containsPlaced,type InfixConstraints} from './enclosure-fit.js';
export {INFIX_SCALE,infixArea} from './enclosure-fit.js';
/** Explicit child geometry is resolved within its own parent. Keep its
 * legacy scale and/or centering if the author specifies these variables. */
function constraints(node:Node,o:Options,profile:GeometryProfile):InfixConstraints{
 const mods=node.children.flatMap(n=>n.modifiers.map(m=>m.command));
 return {rectangular:o.enclosureFit===false,lockSize:mods.some(c=>['%','f','q'].includes(c))||node.children.length===1&&mods.includes('*')||!!o.padding?.some(n=>n!==0),
  lockPosition:mods.includes('@')||mods.includes('='),limit:o.infixLimit,clearance:profile.infixClearance*penWeight(o.pen),compactMax:profile.infixMax,distortionPenalty:profile.infixDistortion};
}
export function containerContent(frame:Asset,inner:Content,locks:InfixConstraints,onFallback?:()=>void,manualWarp=false,pen?:PenStyle,roundness?:number,meld?:MeldSpec,orientation?:OrientationSpec,frameOnly?:FrameTransform):Content{
 const sourceHint=frame.inner??[.12,.12,.76,.76],samples=infixSamples(inner);
 locks={...locks,compact:true};
 // Resolve body geometry from the actual unscaled slot. This cache is
 // local to the selected vector; no slot can trigger another X lookup.
 const cache=new Map<string,{styled:ReturnType<typeof frameStyleFor>;p:readonly number[];region:ReturnType<typeof interiorRegion>;rigid:Rect;warps:Map<string,Rect>}>();
 return {natural:inner.natural,deformable:!!frame.ink&&!!frame.faces,draw:(outer,warp,hint)=>{
  const box=frameOnly?frameOnly.baseBox(outer):outer;
  const key=box.w.toFixed(3)+'/'+box.h.toFixed(3);
  let g=cache.get(key);
  if(!g){
   const styled=frameStyleFor(frame,roundness,box),p=fittedInterior(styled?.bodyFit,sourceHint);
   const region=locks.rectangular?undefined:interiorRegion(frame,p,undefined,locks.physicalSize,styled,locks.clearance);
   const rigid=fitInterior(rect(0,0,100,100),p,region,samples,locks,onFallback);
   g={styled,p,region,rigid,warps:new Map()};cache.set(key,g);
  }
  const {styled,p,rigid}=g;
  if(!manualWarp&&!permitsAutomaticBodyWarp(styled?.bodyFit,warp))warp=undefined;
  let relative=rigid;
  if(activeWarp(warp)){
   const warpKey=warp.join(','),cached=g.warps.get(warpKey);
   if(cached)relative=cached;
   else{
    const region=locks.rectangular?undefined:interiorRegion(frame,p,warp,locks.physicalSize,styled,locks.clearance);
    if(!manualWarp){if(!containsPlaced(region,samples,rigid))warp=undefined}
    else{relative=fitInterior(rect(0,0,100,100),p,region,samples,locks);g.warps.set(warpKey,relative)}
   }
  }
  const content=inner.draw(rect(box.x+box.w*relative.x/100,box.y+box.h*relative.y/100,box.w*relative.w/100,box.h*relative.h/100),undefined,hint);
  const frameBounds=activeWarp(warp)?warpBounds(box,warp):box;
  const original={kind:'asset' as const,asset:frame,box,pen,...(meld?{meld}:{}),frameStyle:styled,...(activeWarp(warp)?{warp}:{})};
  const oriented=orientArtwork(original,orientation);
  const framePaint=oriented??{drawing:original,bounds:frameBounds};
  const finished=frameOnly?frameOnly.finish(framePaint,box,outer,hint):framePaint;
  return {drawing:{kind:'group',children:[finished.drawing,content.drawing]},bounds:union([...(frameOnly?[]:[frameBounds]),finished.bounds,content.bounds])};
 }};
}
export function capsuleContent(inner:Content,locks:InfixConstraints,onFallback?:()=>void,pen?:PenStyle,meld?:MeldSpec,frameOnly?:FrameTransform):Content{
 const samples=infixSamples(inner),cache=new Map<number,Rect>();
 return {natural:frameOnly?.natural??inner.natural,draw:(outer,_warp,hint)=>{
  const box=frameOnly?frameOnly.baseBox(outer):outer;
  const aspect=Math.min(1,Math.max(.001,box.w/box.h));
  let target=cache.get(aspect);
  if(!target){
   target=fitInterior(rect(0,0,100,100),capsuleInterior(aspect,locks.rectangular),capsuleRegion(aspect),samples,locks,onFallback);
   cache.set(aspect,target);
  }
  const content=inner.draw(rect(box.x+box.w*target.x/100,box.y+box.h*target.y/100,box.w*target.w/100,box.h*target.h/100),undefined,hint);
  const framePaint={drawing:{kind:'capsule' as const,box,pen,...(meld?{meld}:{})},bounds:box};
  const finished=frameOnly?frameOnly.finish(framePaint,box,outer,hint):framePaint;
  return {drawing:{kind:'group',children:[finished.drawing,content.drawing]},bounds:union([finished.bounds,content.bounds])};
 }};
}
export function enclose(node:Node,o:Options,inside:Content,glyphs:GlyphResolver,report:Report,profile:GeometryProfile=BUILTIN_DEFAULTS,frameOptions?:Options):Content{
 const pad=o.padding??[0,0,0,0],natural=expand(inside.natural,pad),locks=constraints(node,o,profile);
 let warned=false;
 const onFallback=()=>{if(!warned&&(locks.lockSize&&locks.lockPosition)){
  warned=true;report(node,'Manual infix geometry does not fit the safe outline; keeping the requested geometry.','warning');
 }};
 const padded:Content={natural,draw:(b,_warp,hint)=>{
  const sx=b.w/natural.w,sy=b.h/natural.h;
  return inside.draw(withInsets(b,[pad[0]*sy,pad[1]*sx,pad[2]*sy,pad[3]*sx]),undefined,hint);
 }};
 if(node.kind==='capsule'){
  if(o.variant!==undefined&&o.variant!==0)report(node,'Capsule has no alternate artwork.');
  return capsuleContent(padded,locks,onFallback,o.pen,o.meld,frameTransform(natural,frameOptions));
 }
 const n=node.kind==='cartouche'?'cartouche':node.value!;
 if(o.phonetic)report(node,'Bare X is for word syllabification; use numbered X variants for a frame.');
 // Resolve the fixed artwork once. The ratios below are solely for geometry and infix fitting.
 const ratio=padded.natural.w/padded.natural.h;
 const envelope=frameEnvelope(node,o,natural,profile);
 const frameOnly=frameTransform(envelope,frameOptions);
 const frameChangesAllocation=!!node.frameModifiers?.some(m=>m.command!=='@'||o.docking);
 const finalRatio=(o.aspect??(envelope.w/envelope.h))*o.scale[0]/o.scale[1];
 locks.physicalAspect=finalRatio/ratio;
 const w=o.aspect?Math.sqrt(envelope.w*envelope.h*o.aspect):envelope.w;
 const h=o.aspect?Math.sqrt(envelope.w*envelope.h/o.aspect):envelope.h;
 locks.physicalSize={w:w*o.scale[0],h:h*o.scale[1]};
 const frame=selectPremadeFrame(glyphs,n,o.variant);
 if(!frame){report(node,'No container '+n+(o.variant!==undefined?' X'+o.variant:'')+'.');return padded}
 if(o.orientation&&!orientableComponent(frame,o.orientation.index))report(node,'No orientable component '+o.orientation.index+' for '+frame.id+'.','warning');
 const regular=containerContent(frame,padded,locks,onFallback,!!o.warp,o.pen,o.roundness,o.meld,o.orientation,frameOnly);
 const stretched=new Map<string,Content>();
 return {...regular,natural:frameOnly?.natural??envelope,dockingDepth:n==='tawa'&&o.enclosureFit!==false&&(/tawa-(single|vertical)$/.test(frame.id))?.42:undefined,crossSpan:!frameChangesAllocation,preferredSpanAspect:n==='e'?Math.max(profile.eAspect,ratio*1.25):undefined,draw:(box,warp,hint)=>{
  if(!hint?.span||frameChangesAllocation)return regular.draw(box,warp,hint);
  const width=box.w*o.scale[0],height=box.h*o.scale[1],actual=width/height;
  const key=[width.toFixed(3),height.toFixed(3)].join('/');
  let c=stretched.get(key);
  if(!c){
   const local={...locks,adaptiveAspect:true,physicalAspect:actual/ratio,physicalSize:{w:width,h:height}};
   c=containerContent(frame,padded,local,onFallback,!!o.warp,o.pen,o.roundness,o.meld,o.orientation,frameOnly);
   stretched.set(key,c);
  }
  return c.draw(box,warp,hint);
 }};
}
