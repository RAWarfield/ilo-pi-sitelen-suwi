import type {Block,Direction,Options} from './contracts.js';
import {hasOffset,snapDelta} from './cursor-snap.js';

/** A plain parenthesis may spell a lane of otherwise-flat cursor notation.
 * Layer modifiers do not decide whether that lane is flattened for geometry.
 * Scope information is carried separately to the painter. */
function singleLane(b:Block):{axis:Direction;children:Block[]}|undefined{
 const children=b.laneChildren;
 if(!children?.length||children.some(c=>c.options.overflow!==0||hasOffset(snapDelta(c))))return;
 const axis=children[0].options.direction??'v';
 let d=axis;
 for(const c of children.slice(0,-1)){d=c.options.direction??d;if(d!==axis)return}
 return {axis,children};
}
export interface LanePaintScope {start:number;count:number;owner:Block}
export interface LaneMembers {members:Block[];paintScopes:LanePaintScope[]}
export function transparentLanes(blocks:Block[],o:Options,initial:Direction):LaneMembers{
 const identity={members:blocks,paintScopes:[]};
 if(o.arrangement!==0||o.attach||o.gapExplicit||!blocks.length)return identity;
 const first=singleLane(blocks[0]),outer=blocks[0].options.direction??initial;
 if(!first||first.axis===outer)return identity;
 const members:Block[]=[],paintScopes:LanePaintScope[]=[];let cursor=outer;
 for(const b of blocks){
  cursor=b.options.direction??cursor;
  const lane=singleLane(b);
  if(lane?.axis===first.axis&&cursor===outer){
   // Explicit Z is scoped to this parenthesis in the paint pass. This
   // must not turn a transparent lane into a differently sized rectangle.
   if(b.options.layerExplicit||lane.children.some(c=>c.options.layerExplicit)){
    paintScopes.push({start:members.length,count:lane.children.length,owner:b});
   }
   for(const [i,c] of lane.children.entries()){
    const direction=i===lane.children.length-1?cursor:first.axis;
    members.push({...c,spanSuppressed:c.spanSuppressed||i===0&&lane.children.length>1,options:{...c.options,direction}});
   }
  }else members.push({...b,options:{...b.options,direction:cursor}});
 }
 return {members,paintScopes};
}
