import type {Direction,Rect} from './contracts.js';
import type {DockGrid} from './docking-grid.js';
/** Directional contact is a one-dimensional geometric operation. Compare
 * the trailing and leading silhouettes on common cross-axis scanlines.
 * The minimum separation is first contact; nothing optimizes alignment,
 * changes artwork, or moves a previously committed participant. */
export interface ContactShape {slot:Rect;grid?:DockGrid;reserved:boolean}
export function contourGap(old:DockGrid,next:DockGrid,axis:Direction):number|undefined{
 const h=axis==='h',a=old.bounds,b=next.bounds;
 const low=Math.max(h?a.y:a.x,h?b.y:b.x),high=Math.min(h?a.y+a.h:a.x+a.w,h?b.y+b.h:b.x+b.w);
 if(high<=low)return;
 const az=h?old.right:old.bottom,bz=h?next.left:next.top,ap=h?a.y:a.x,bp=h?b.y:b.x,ae=h?a.h:a.w,be=h?b.h:b.w;
 // Visit the union of both grids' cross-axis cell boundaries so narrow
 // contacts are not skipped by an arbitrary shared sample interval.
 const cuts=[low,high];
 for(const [p,e,n] of [[ap,ae,az.length],[bp,be,bz.length]])for(let i=1;i<n;i++){const c=p+e*i/n;if(c>low&&c<high)cuts.push(c)}
 cuts.sort((x,y)=>x-y);
 let result=Infinity;
 for(let i=1;i<cuts.length;i++){
  if(cuts[i]<=cuts[i-1])continue;
  const c=(cuts[i]+cuts[i-1])/2,ai=Math.min(az.length-1,Math.floor((c-ap)*az.length/ae)),bi=Math.min(bz.length-1,Math.floor((c-bp)*bz.length/be));
  const x=az[ai]+(h?a.x:a.y),y=bz[bi]+(h?b.x:b.y);
  if(Number.isFinite(x)&&Number.isFinite(y))result=Math.min(result,y-x);
 }
 return Number.isFinite(result)?result:undefined;
}
export function directionalPosition(previous:readonly ContactShape[],next:ContactShape,axis:Direction,gap:number,minPosition:number):number{
 const h=axis==='h',start=h?next.slot.x:next.slot.y;
 let position=-Infinity,fallback=-Infinity;
 for(const p of previous){
  const end=h?p.slot.x+p.slot.w:p.slot.y+p.slot.h,extent=h?p.slot.w:p.slot.h;
  fallback=Math.max(fallback,end+Math.max(gap,-extent/2));
  const low=Math.max(h?p.slot.y:p.slot.x,h?next.slot.y:next.slot.x),high=Math.min(h?p.slot.y+p.slot.h:p.slot.x+p.slot.w,h?next.slot.y+next.slot.h:next.slot.x+next.slot.w);
  if(high<=low)continue;
  const target=Math.max(gap,-Math.min(extent,h?next.slot.w:next.slot.h)/2);
  const current=p.reserved||next.reserved||!p.grid||!next.grid?undefined:contourGap(p.grid,next.grid,axis);
  position=Math.max(position,current===undefined?end+target:start+target-current);
 }
 // No shared projection (or no outline): advance from the logical box.
 return Math.max(minPosition,Number.isFinite(position)?position:Number.isFinite(fallback)?fallback:start);
}
