import type {Rect,Warp} from './contracts.js';
/** Four smooth edge controls, zero through the central identity region.
 * Positive values pull the edge inward, negative values extend it.
 * At ±.12 the map stays one-to-one; the taper prevents abrupt kinks. */
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const taper=(n:number)=>{const t=clamp(1-n/.36);return t*t*(3-2*t)};
const transverse=(n:number)=>Math.sin(Math.PI*clamp(n));
export function warpPoint(w:Warp,x:number,y:number):[number,number]{
 return [x+(w[0]*taper(x)-w[2]*taper(1-x))*transverse(y),
  y+(w[1]*taper(y)-w[3]*taper(1-y))*transverse(x)];
}
/** Fixed-point inverse; the bounded smooth displacement is contractive. */
export function unwarpPoint(w:Warp,x:number,y:number):[number,number]{
 let u=x,v=y;
 if(!w[1]&&!w[3]){
  const f=transverse(y);for(let i=0;i<7;i++)u=x-(w[0]*taper(u)-w[2]*taper(1-u))*f;return [u,v];
 }
 if(!w[0]&&!w[2]){
  const f=transverse(x);for(let i=0;i<7;i++)v=y-(w[1]*taper(v)-w[3]*taper(1-v))*f;return [u,v];
 }
 for(let i=0;i<10;i++){const [a,b]=warpPoint(w,u,v);u+=x-a;v+=y-b}
 return [u,v];
}
export function warpBounds(b:Rect,w:Warp):Rect{
 const l=Math.min(0,w[0])*b.w,t=Math.min(0,w[1])*b.h,
  r=Math.min(0,w[2])*b.w,bot=Math.min(0,w[3])*b.h;
 return {x:b.x+l,y:b.y+t,w:b.w-l-r,h:b.h-t-bot};
}
export const activeWarp=(w:Warp|undefined):w is Warp=>!!w?.some(n=>Math.abs(n)>1e-6);
/** Incoming facing edges only. Small discrete alternatives keep the
 * candidate search bounded and the earlier committed geometry immutable. */
export function edgeCandidates(axis:'h'|'v',hasPrimary:boolean,hasCross:boolean,strength:number):Warp[]{
 if(strength<=0)return [];
 const edges:number[]=[];
 if(hasPrimary)edges.push(axis==='h'?0:1);
 if(hasCross)edges.push(axis==='h'?1:0);
 const result:Warp[]=[];
 for(const edge of edges){for(const d of [-.12,.12,-.055,.055]){
  const w:Warp=[0,0,0,0];w[edge]=d*strength;result.push(w);
 }}
 if(edges.length===2){const w:Warp=[0,0,0,0];for(const edge of edges)w[edge]=-.065*strength;result.push(w)}
 return result;
}
