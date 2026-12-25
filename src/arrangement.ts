import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Block,Rect,Size,Options,Direction,Warp} from './contracts.js';
import {rect, safe, union} from './geometry.js';
import {advance} from './spacing.js';
import {blockContour,reservesFit} from './fit-reservation.js';
import {groupCrossOffset} from './group-edge-alignment.js';
import {spanContainer,spanAlongGroup} from './lane-span.js';
import {edgeCandidates} from './deformation.js';
import {DockingState,type DockItem,type Bounds} from './docking.js';
import {directionalPosition,type ContactShape} from './directional-contact.js';
import {makeDockGrid,moveGrid} from './docking-grid.js';
import {snappedSlots,addOffset,snapDelta,shiftRect,type Offset} from './cursor-snap.js';
/** Produces slots only. Knows nothing of glyph artwork or text parsing. */
export interface SlotPlan {preferred:Size;slots:(area:Rect)=>Rect[];warps?:Array<Warp|undefined>;spans?:boolean[];cursorOffset?:Offset;unshiftedNatural?:Size}
const weighted=(b:Block):Size=>({w:b.preferred.w*Math.sqrt(b.options.weight),h:b.preferred.h*Math.sqrt(b.options.weight)});
/** Scope-local cursor: the first glyph sets the sweep axis (default V).
 * Its direction packs siblings along that axis. The opposite direction
 * completes the current lane and starts the next lane at its leading edge.
 * The direction persists at this level until another explicit modifier.
 */
export function cursorEdges(blocks:Block[],initial:Direction='v'):Direction[]{
 let direction=initial;
 return blocks.slice(0,-1).map(b=>{direction=b.options.direction??direction;return direction});
}
function lanePlan(blocks:Block[],initial:Direction,gap:number,manualGap:boolean,parentStrength?:number,parentSpan?:number,profile:GeometryProfile=BUILTIN_DEFAULTS):SlotPlan{
 // Fix the lane orientation from the first glyph immediately. Later input
 // cannot reinterpret earlier cursor movements or stretch earlier slots.
 const axis=blocks[0].options.direction??initial;
 const edges=cursorEdges(blocks,initial);
 const horizontal=axis==='h';
 const boxes:Rect[]=[],warps:Array<Warp|undefined>=[],spans:boolean[]=[];
 let along=0,cross=0,laneExtent=0,lane=0,laneEnd=0,laneMinCross=0,laneLength=0,completedAlong=0,completedCross=0;
 let previous:DockItem|undefined,physicalPrevious:DockItem|undefined;
 let carry:Offset=[0,0];
 let logicalPrevious:ContactShape|undefined,laneShapes:ContactShape[]=[],completedShapes:ContactShape[]=[];
 const hasDocking=blocks.some(b=>b.options.docking);
 const dock=new DockingState(profile);
 for(const [i,b] of blocks.entries()){
  const newLane=i>0&&edges[i-1]!==axis;
  if(newLane){
   completedAlong=laneLength;completedCross=laneExtent;laneLength=0;
   completedShapes=laneShapes;laneShapes=[];logicalPrevious=undefined;
   laneMinCross=cross+laneExtent*.5;
   cross=manualGap?cross+advance(laneExtent,gap):Math.max(laneMinCross,laneEnd+gap);
   along=0;laneExtent=0;laneEnd=cross;lane++;previous=undefined;physicalPrevious=undefined;
  }
  // Q changes this glyph's allocation along the sweep axis only.
  const size={w:safe(b.preferred.w*(horizontal?b.options.weight:1)),h:safe(b.preferred.h*(horizontal?1:b.options.weight))};
  const allocation=newLane?spanContainer(b,size,horizontal,completedAlong,completedCross,manualGap,parentSpan,profile):spanAlongGroup(b,blocks[i-1],previous?.slot,size,horizontal,manualGap,parentSpan,profile);
  const {w,h}=allocation.size,hint={span:allocation.spanned};spans.push(allocation.spanned);
  const frameTuck=!horizontal&&!!previous&&b.crossSpan&&blocks[i-1]?.source.kind==='word'&&!manualGap&&!reservesFit(b);
  // A shorter cap above a taller body can be tucked into the incoming
  // enclosure's empty leading contour; collision scoring still protects ink.
  const deepCap=frameTuck&&h>=previous!.slot.h*1.22&&previous!.slot.w/previous!.slot.h<1.6;
  const headTuck=deepCap||!!b.dockingDepth&&((!horizontal&&!!previous)||(horizontal&&newLane))&&!manualGap&&!reservesFit(b);
  const tuckDepth=b.dockingDepth??(deepCap?.55:.20);
  const groupOffset=b.options.docking?groupCrossOffset(b,blocks[i-1],previous?.slot,allocation.size,horizontal,manualGap||reservesFit(b)):0;
  const logicalNominal=horizontal?rect(along,cross+groupOffset,w,h):rect(cross+groupOffset,along,w,h);
  const nominal=shiftRect(logicalNominal,carry);
  if(manualGap){
   boxes.push(logicalNominal);warps.push(undefined);laneLength=Math.max(laneLength,along+(horizontal?w:h));along+=advance(horizontal?w:h,gap,!manualGap);
   laneExtent=Math.max(laneExtent,horizontal?h:w);carry=addOffset(carry,snapDelta(b));continue;
  }
  if(!b.options.docking){
   const reserved=reservesFit(b,false),grid=makeDockGrid(blockContour(b,logicalNominal,undefined,{...hint,logical:true}));
   const current:ContactShape={slot:logicalNominal,grid,reserved};
   const contactAxis:Direction=newLane?(horizontal?'v':'h'):axis;
   const primary=newLane?completedShapes:logicalPrevious?[logicalPrevious]:[];
   const minimum=newLane?laneMinCross:logicalPrevious?(horizontal?logicalPrevious.slot.x:logicalPrevious.slot.y)+.5:0;
   const pos=primary.length?directionalPosition(primary,current,contactAxis,gap,minimum):contactAxis==='h'?logicalNominal.x:logicalNominal.y;
   const x=contactAxis==='h'?pos:logicalNominal.x,y=contactAxis==='v'?pos:logicalNominal.y;
   const slot=rect(x,y,w,h),logicalGrid=grid?moveGrid(grid,x-logicalNominal.x,y-logicalNominal.y):undefined;
   const item:ContactShape={slot,grid:logicalGrid,reserved};laneShapes.push(item);logicalPrevious=item;
   // Explicit G1 may use the actual painted silhouettes of all preceding
   // glyphs. Without G1 there is no optimization or collision search.
   const physical=shiftRect(slot,carry),entry:DockItem={slot:physical,lane,reserved:reservesFit(b),grid:hasDocking?makeDockGrid(blockContour(b,physical,undefined,hint)):undefined};
   if(hasDocking)dock.commit(entry);
   physicalPrevious=entry;previous={...entry,slot};
   boxes.push(slot);warps.push(undefined);
   laneLength=Math.max(laneLength,horizontal?slot.x+slot.w:slot.y+slot.h);
   along=(horizontal?slot.x:slot.y)+advance(horizontal?slot.w:slot.h,gap,true);
   laneEnd=Math.max(laneEnd,horizontal?slot.y+slot.h:slot.x+slot.w);laneExtent=Math.max(laneExtent,horizontal?h:w);
   if(i===0||newLane)cross=horizontal?slot.y:slot.x;
   carry=addOffset(carry,snapDelta(b));continue;
  }
  const reserved=reservesFit(b),shape=blockContour(b,nominal,undefined,hint);
  // First glyph anchors the document. The first member of each new lane
  // pins its leading axis to zero, but may dock toward the completed lane.
  // Subsequent members can move on both axes without moving that anchor.
  const primExtent=previous?(horizontal?previous.slot.w:previous.slot.h):(horizontal?w:h);
  const crossExtent=horizontal?h:w;
  const rangeA=profile.dockRange*Math.min(headTuck&&!horizontal?80:frameTuck?30:20,primExtent*(headTuck&&!horizontal?tuckDepth:frameTuck?.30:.20)),rangeC=profile.crossRange*Math.min(16,crossExtent*.20);
  const crossRange=newLane?profile.crossRange*Math.min(headTuck?60:22,crossExtent*(headTuck?.38:.24)):rangeC;
  const primaryMin=previous?(horizontal?previous.slot.x:previous.slot.y)+primExtent*(headTuck&&!horizontal?1-tuckDepth:.55):0;
  let loA=previous?Math.max(primaryMin,along-rangeA):along,hiA=previous?along+rangeA*.45:along;
  let loC=Math.max(laneMinCross,cross-crossRange),hiC=cross+groupOffset+crossRange*.65;
  if(i===0||reserved){loA=hiA=along;loC=hiC=cross}
  if(previous?.reserved){loA=hiA=along}
  hiA=Math.max(loA,hiA);hiC=Math.max(loC,hiC);
  const localBounds:Bounds=horizontal?{minX:loA,maxX:hiA,minY:loC,maxY:hiC}:{minX:loC,maxX:hiC,minY:loA,maxY:hiA};
  const bounds:Bounds={minX:localBounds.minX+carry[0],maxX:localBounds.maxX+carry[0],minY:localBounds.minY+carry[1],maxY:localBounds.maxY+carry[1]};
  const strength=b.options.deformation??parentStrength??profile.deformation;
  const alternatives=(!reserved&&b.deformable&&!b.options.warp&&i>0)?
   edgeCandidates(axis,!!previous,lane>0,strength).filter(warp=>!b.source.modifiers.some(m=>m.command==='*')||warp.every(v=>v>=0)).flatMap(warp=>{
    const s=blockContour(b,nominal,warp,hint);return s?[{shape:s,warp}]:[];
   }):[];
  const entry=dock.place({nominal,axis,lane,headTuck,frameTuck,primary:physicalPrevious,reserved:reserved||!shape,
    shape,bounds,alternatives});
  const slot=shiftRect(entry.slot,[-carry[0],-carry[1]]);boxes.push(slot);warps.push(entry.warp);
  laneLength=Math.max(laneLength,horizontal?slot.x+slot.w:slot.y+slot.h);
  along=(horizontal?slot.x:slot.y)+advance(horizontal?slot.w:slot.h,gap,true);
  const end=horizontal?slot.y+slot.h:slot.x+slot.w;
  laneEnd=Math.max(laneEnd,end);laneExtent=Math.max(laneExtent,horizontal?h:w);
  // The first glyph in a docked lane establishes its cross anchor.
  if(!previous)cross=horizontal?slot.y:slot.x;
  physicalPrevious=entry;previous={...entry,slot};
  const logical:ContactShape={slot,grid:makeDockGrid(blockContour(b,slot,entry.warp,{...hint,logical:true})),reserved:reservesFit(b,false)};
  laneShapes.push(logical);logicalPrevious=logical;carry=addOffset(carry,snapDelta(b));
 }
 const natural=union(boxes),unshifted={w:natural.w,h:natural.h};
 const anchored=boxes.map(b=>rect(b.x-natural.x,b.y-natural.y,b.w,b.h));
 const snap=snappedSlots(blocks,anchored),preferred=snap?.preferred??unshifted;
 // The parent fits the entire completed scope. At natural size the
 // individual committed slots and any accumulated translations are exact.
 return {preferred,warps,spans,...(snap?{cursorOffset:snap.offset,unshiftedNatural:unshifted}:{}),slots:area=>(snap?.slots??anchored).map(b=>rect(
  area.x+b.x*(area.w/preferred.w),area.y+b.y*(area.h/preferred.h),
  b.w*(area.w/preferred.w),b.h*(area.h/preferred.h)
 ))};
}
function anchored(a:Rect,angle:number):[number,number]{
 if(angle===-1)return [a.x+a.w/2,a.y+a.h/2];
 const t=angle*Math.PI/180,dx=Math.sin(t),dy=-Math.cos(t);
 const k=1/Math.max(Math.abs(dx),Math.abs(dy));
 return [a.x+a.w/2+dx*k*a.w/2,a.y+a.h/2+dy*k*a.h/2];
}
function attachment(blocks:Block[],angles:[number,number]):SlotPlan{
 const [a,b]=blocks.map(weighted),first=rect(0,0,a.w,a.h),second=rect(0,0,b.w,b.h);
 const p=anchored(first,angles[0]),q=anchored(second,angles[1]);second.x=p[0]-q[0];second.y=p[1]-q[1];
 const u=union([first,second]);return {preferred:u,slots:area=>[first,second].map(r=>rect(area.x+(r.x-u.x)*area.w/u.w,area.y+(r.y-u.y)*area.h/u.h,r.w*area.w/u.w,r.h*area.h/u.h))};
}
export function arrange(blocks:Block[],o:Options,initialDirection:Direction='v',profile:GeometryProfile=BUILTIN_DEFAULTS):SlotPlan{
 if(!blocks.length)return {preferred:{w:100,h:100},slots:()=>[]};
 if(o.attach&&blocks.length===2)return attachment(blocks,o.attach);
 if(o.arrangement===2||o.arrangement===3){
  const sizes=blocks.map(weighted),preferred={w:Math.max(...sizes.map(s=>s.w)),h:Math.max(...sizes.map(s=>s.h))};
  return {preferred,slots:area=>sizes.map(s=>rect(area.x+(area.w-area.w*s.w/preferred.w)/2,area.y+(area.h-area.h*s.h/preferred.h)/2,area.w*s.w/preferred.w,area.h*s.h/preferred.h))};
 }
 if(o.arrangement===1&&blocks.length>1){
  // Clockwise is an explicit arrangement, but its slots must still use the
  // actual preferred fit sizes (including *). No fixed 100-unit cell.
  const sizes=blocks.map(weighted);let boxes:Rect[];
  if(blocks.length===4){
   const wLeft=Math.max(sizes[0].w,sizes[3].w),hTop=Math.max(sizes[0].h,sizes[1].h);
   boxes=[[0,0],[advance(wLeft,o.gap),0],[advance(wLeft,o.gap),advance(hTop,o.gap)],[0,advance(hTop,o.gap)]]
    .map(([x,y],i)=>rect(x,y,sizes[i].w,sizes[i].h));
  }else{
   const diameter=Math.max(...sizes.map(s=>Math.hypot(s.w,s.h)));
   const radius=Math.max(100,blocks.length*25,(diameter+o.gap)/(2*Math.sin(Math.PI/blocks.length)));
   boxes=sizes.map((s,i)=>{const t=2*Math.PI*i/blocks.length;
    return rect(radius*Math.sin(t)-s.w/2,-radius*Math.cos(t)-s.h/2,s.w,s.h)});
  }
  const natural=union(boxes),preferred={w:natural.w,h:natural.h};
  return {preferred,slots:a=>boxes.map(b=>rect(a.x+(b.x-natural.x)*a.w/preferred.w,a.y+(b.y-natural.y)*a.h/preferred.h,b.w*a.w/preferred.w,b.h*a.h/preferred.h))};
 }
 return lanePlan(blocks,initialDirection,o.gap,!!o.gapExplicit,o.deformation,o.laneSpan,profile);
}
