import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import type {Block,Content,Direction,Options,Placed,Report} from './contracts.js';
import {arrange} from './arrangement.js';
import {compose} from './scene.js';
import {transparentLanes,type LanePaintScope} from './lane-groups.js';
import {paintRole} from './paint-layer.js';
/** Reconstitute a lane's explicit painter scope only after positions have
 * been allocated. All logical child positions remain as assigned. */
function scopedPaint(children:Placed[],scopes:LanePaintScope[],profile:DefaultProfile):Placed[]{
 if(!scopes.length)return children;
 const result:Placed[]=[];let i=0;
 for(const scope of scopes){
  result.push(...children.slice(i,scope.start));
  const owner=scope.owner,paint=compose(children.slice(scope.start,scope.start+scope.count),true,profile);
  result.push({...paint,layer:owner.options.layer,layerExplicit:owner.options.layerExplicit,overflow:0,paintRole:paintRole(owner.source.kind)});
  i=scope.start+scope.count;
 }
 result.push(...children.slice(i));return result;
}
/** Joins slot planning with block painters through the shared Block interface. */
export function groupContent(blocks:Block[],o:Options,report?:Report,initialDirection:Direction='v',profile:DefaultProfile=BUILTIN_DEFAULTS):Content{
 if(blocks[0]?.options.overflow===2)report?.(blocks[0].source,'Y2 has no preceding sibling to use as its mask.','warning');
 const {members,paintScopes}=transparentLanes(blocks,o,initialDirection);
 const plan=arrange(members,o,initialDirection,profile);
 return {natural:plan.preferred,cursorOffset:plan.cursorOffset,unshiftedNatural:plan.unshiftedNatural,draw:(area,_warp,hint)=>{
  const children=plan.slots(area).map((slot,i)=>members[i].paint(slot,plan.warps?.[i],{span:plan.spans?.[i],logical:hint?.logical,honorSnap:true}));
  return compose(scopedPaint(children,paintScopes,profile),o.arrangement===0&&!o.attach,profile);
 }};
}
