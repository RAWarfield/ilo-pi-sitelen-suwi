/** Given an already fixed painter sequence, choose where to insert the new
 * item. The callback measures overlap loss for each pair and orientation.
 * Existing order is immutable; explicit numeric Z is a hard constraint. */
export interface LayerKey {layer:number;layerExplicit?:boolean}
export function chooseInsertion(prior:readonly LayerKey[],next:LayerKey,
 loss:(i:number,newInFront:boolean)=>number,epsilon=1):{index:number;cost:number}{
 let lo=0,hi=prior.length;
 for(let i=0;i<prior.length;i++){
  const old=prior[i];
  if(old.layer<next.layer||old.layer===next.layer&&(old.layerExplicit||next.layerExplicit))lo=i+1;
  if(old.layer>next.layer){hi=i;break}
 }
 let total=0;
 for(let i=0;i<prior.length;i++)total+=loss(i,i<hi);
 let best=hi,bestCost=total;
 for(let i=hi-1;i>=lo;i--){
  total+=loss(i,false)-loss(i,true);
  if(total<bestCost-epsilon){bestCost=total;best=i}
 }
 return {index:best,cost:Math.max(0,bestCost)};
}
