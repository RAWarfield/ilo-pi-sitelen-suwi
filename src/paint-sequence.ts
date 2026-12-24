import type {Drawing} from './contracts.js';
/** Back-to-front paint order for a scene group, shared by all consumers. */
export function paintChildren(group:Extract<Drawing,{kind:'group'}>):Drawing[]{
 return group.paintOrder?group.paintOrder.map(i=>group.children[i]):group.children;
}
/** Actual relative visual layers, including nested groups and punctuation.
 * Masks do not participate. A group is painted as a contiguous sequence. */
export function paintRanks(drawing:Drawing):ReadonlyMap<Drawing,number>{
 const ranks=new Map<Drawing,number>();
 const visit=(d:Drawing)=>{
  if(d.kind==='group')paintChildren(d).forEach(visit);
  else ranks.set(d,ranks.size);
 };
 visit(drawing);return ranks;
}
