import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import type {Drawing,Paint,Placed} from './contracts.js';
import {union} from './geometry.js';
import {paintOrder as orderPaint} from './paint-layer.js';
/** Local drawing order & masks. Logical sibling order never changes. */
export function compose(children:Placed[],automatic=false,profile:DefaultProfile=BUILTIN_DEFAULTS):Paint{
 const original=children.map((p,i)=>{
  if(p.overflow!==2||i===0)return p;
  return {...p,drawing:{kind:'group',children:[p.drawing],mask:children[i-1].drawing} as Drawing};
 });
 const index=new Map(original.map((p,i)=>[p,i]));
 const paintOrder=orderPaint(original,automatic,profile).map(p=>index.get(p)!);
 return {drawing:{kind:'group',children:original.map(p=>p.drawing),...(paintOrder.some((v,i)=>v!==i)?{paintOrder}:{})},bounds:union(children.map(p=>p.bounds))};
}
