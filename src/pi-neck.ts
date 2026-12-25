import type {Asset,Drawing,InkSample,Paint,Rect,OrientationSpec} from './contracts.js';
import {mapShape} from './shape-map.js';
import {rect,union} from './geometry.js';

type XY=readonly [number,number];
type PiSpec={axis:0|1;seam:number;bearing:number;mark:XY;diameter:number;length:number};
// Source landmarks identify the actual neck/shoulder intersection, not
// an arbitrary cut across the entire glyph. Coordinates are authored units.
const PI:Readonly<Record<string,PiSpec>>={
 'pi-single':{axis:0,seam:43.574,bearing:270,mark:[30.035,151.518],diameter:51.548,length:39.306},
 'pi-single-up':{axis:1,seam:43.256,bearing:0,mark:[150.959,29.737],diameter:51.548,length:39.293},
 'pi-horizontal':{axis:1,seam:43.12,bearing:0,mark:[253.747,29.6],diameter:51.546,length:39.293},
 'pi-double':{axis:1,seam:43.588,bearing:0,mark:[338.484,30.068],diameter:51.566,length:39.294},
 'pi-vertical':{axis:0,seam:147.4,bearing:270,mark:[44.68,256.453],diameter:56.88,length:143.947},
};
/** A two-dot neck is deliberately more prominent than its original
 * small source cap. The long X2 neck retains its authored extension.
 * Fit grows the capsule, not the neck. */
export const PI_HEAD_WIDTH=38;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const dot=(p:XY,q:XY)=>p[0]*q[0]+p[1]*q[1];
const lerp=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const bounds=(p:readonly XY[]):Rect=>{const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),x=Math.min(...xs),y=Math.min(...ys);return rect(x,y,Math.max(...xs)-x,Math.max(...ys)-y)};
const angle=(v:number)=>((v%360)+360)%360;
const normalized=(r:Rect,p:XY):number[]=>[(p[0]-r.x)/r.w,(p[1]-r.y)/r.h];

function clipBody(loop:readonly XY[],axis:0|1,seam:number):XY[]{
 const out:XY[]=[];let a=loop.at(-1)!;
 for(const b of loop){
  if((a[axis]>=seam)!==(b[axis]>=seam))out.push(lerp(a,b,(seam-a[axis])/(b[axis]-a[axis])));
  if(b[axis]>=seam)out.push(b);a=b;
 }
 return out;
}
/** Round the two artificial closure corners without replacing the
 * surrounding source curves. The same closed capsule is used at every C. */
function roundShoulders(loop:XY[],seams:boolean[],radius:number):XY[]{
 const len=loop.length,marked=seams.flatMap((v,i)=>v?[i]:[]);
 if(marked.length!==2||radius<.01)return loop;
 // Rotate so neither trim wraps the array; the seam segment is straight,
 // and the opposite arc supplies a safe starting point.
 let start=0,best=-1;
 for(let i=0;i<len;i++){const d=Math.min(...marked.map(k=>Math.min((i-k+len)%len,(k-i+len)%len)));if(d>best){best=d;start=i}}
 const ps=[...loop.slice(start),...loop.slice(0,start)],ids=marked.map(i=>(i-start+len)%len).sort((a,b)=>b-a);
 for(const j of ids){
  const a=ps[j-1],b=ps[j],c=ps[j+1];if(!a||!b||!c)continue;
  const d1=Math.hypot(a[0]-b[0],a[1]-b[1]),d2=Math.hypot(c[0]-b[0],c[1]-b[1]);
  if(!d1||!d2||((a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]))/(d1*d2)<-.83)continue;
  const trim=(dir:number):{p:XY;i:number}=>{
   let i=j,remaining=radius;
   while(i+dir>=0&&i+dir<ps.length){
    const q=ps[i+dir],p=ps[i],d=Math.hypot(q[0]-p[0],q[1]-p[1]);
    if(d>=remaining)return {p:lerp(p,q,remaining/d),i:i+dir};
    remaining-=d;i+=dir;
   }return {p:ps[i],i};
  };
  const l=trim(-1),r=trim(1),curve=Array.from({length:13},(_,i)=>{
   const t=i/12,q=lerp(l.p,b,t),z=lerp(b,r.p,t);return lerp(q,z,t);
  });
  ps.splice(l.i+1,r.i-l.i-1,...curve);
 }
 return ps;
}
type Hit={p:XY;index:number;u:number};
function hit(loop:readonly XY[],n:XY,t:XY,v:number):Hit{
 let best:Hit|undefined,depth=-Infinity;
 for(let i=0;i<loop.length;i++){
  const a=loop[i],b=loop[(i+1)%loop.length],l=dot(a,t),r=dot(b,t);
  if(v<Math.min(l,r)||v>Math.max(l,r)||Math.abs(l-r)<1e-9)continue;
  const u=(v-l)/(r-l),p=lerp(a,b,u),d=dot(p,n);
  if(d>depth){best={p,index:i,u};depth=d;}
 }
 return best!;
}
function walk(loop:readonly XY[],a:Hit,b:Hit):XY[]{
 const result:XY[]=[a.p];let i=a.index;
 if(i===b.index&&a.u<=b.u){result.push(b.p);return result}
 do{i=(i+1)%loop.length;result.push(loop[i])}while(i!==b.index);
 result.push(b.p);return result;
}
const hash=(chains:InkSample[][])=>{
 let h=2166136261;
 for(const c of chains){h=Math.imul(h^c.length,16777619)>>>0;for(const p of c)for(const n of p)h=Math.imul(h^Math.round(n*1000),16777619)>>>0}
 return h;
};
/** Small optical mask of the very same closed vector face used for SVG
 * rendering. No opaque rectangular fallback for a reoriented neck. */
function contour(loop:readonly XY[],b:Rect,marks:readonly XY[],dotRadius:number):NonNullable<Asset['contour']>{
 const size=80,values=new Uint8Array(size*size),packed=new Uint8Array(size*size/4);
 for(let j=0;j<size;j++){
  const y=b.y+(j+.5)*b.h/size,xs:number[]=[];
  for(let i=0,k=loop.length-1;i<loop.length;k=i++){
   const a=loop[k],z=loop[i];if((a[1]>y)!==(z[1]>y))xs.push(a[0]+(z[0]-a[0])*(y-a[1])/(z[1]-a[1]));
  }
  xs.sort((a,z)=>a-z);
  for(let i=0;i<size;i++){const x=b.x+(i+.5)*b.w/size;
   if(xs.some((v,k)=>!(k%2)&&x>=v&&x<xs[k+1]))values[j*size+i]=marks.some(p=>Math.hypot(x-p[0],y-p[1])<dotRadius)?3:1;
  }
 }
 for(let i=0;i<values.length;i++){
  let v=values[i];if(v===1&&(!values[i-1]||!values[i+1]||!values[i-size]||!values[i+size]))v=2;
  packed[i>>2]|=v<<((i&3)*2);
 }
 return {size,data:btoa(String.fromCharCode(...packed))};
}

/** Build one continuous silhouette. The cap replaces only the attachment
 * arc of the capsule; its old location is closed, with no interior seam
 * or overlapping white patch to hide either dot. No child is transformed. */
export function piNeckArtwork(base:Extract<Drawing,{kind:'asset'}>,orientation?:OrientationSpec):Paint|undefined{
 const {asset,box}=base,s=PI[asset.id];if(!s||!asset.inner||!asset.faces?.[0]?.[0])return;
 if(orientation&&orientation.index!==0)return piNeckArtwork(base);
 const [x,y,w,h]=asset.viewBox;
 const map=(p:XY):XY=>{const [u,v]=mapShape((p[0]-x)/w,(p[1]-y)/h,base.warp,base.frameStyle);return [box.w*u,box.h*v]};
 const source=asset.faces[0][0].map(([u,v])=>[x+u*w,y+v*h] as XY);
 const clipped=clipBody(source,s.axis,s.seam);
 const body=roundShoulders(clipped.map(map),clipped.map(p=>Math.abs(p[s.axis]-s.seam)<1e-5),Math.min(10,box.w*.09,box.h*.09));
 const bearing=angle(orientation?.angle??s.bearing),rad=bearing*Math.PI/180,n:XY=[Math.sin(rad),-Math.cos(rad)],t:XY=[Math.cos(rad),Math.sin(rad)];
 const ts=body.map(p=>dot(p,t)),lo=Math.min(...ts),hi=Math.max(...ts),scale=Math.min(100/Math.max(w,h),box.w/w,box.h/h);
 const width=Math.min(PI_HEAD_WIDTH*Math.min(1,box.w/100,box.h/100),(hi-lo)*.85),half=width/2;
 const depth=Math.max(width*.91,s.length*scale+Math.max(0,width-s.diameter*scale)*.45);
 const middle=clamp(bearing===s.bearing?dot(map(s.mark),t):(lo+hi)/2,lo+half+.001,hi-half-.001);
 const left=hit(body,n,t,middle-half),right=hit(body,n,t,middle+half);
 const lr=walk(body,left,right),rl=walk(body,right,left);
 // Keep the inward route. Replace the outward arc by a projecting neck.
 const mean=(ps:XY[])=>ps.reduce((sum,p)=>sum+dot(p,n),0)/ps.length;
 const keep=mean(lr)<mean(rl)?lr:rl;
 const A=keep.at(-1)!,B=keep[0],start=dot(A,t),end=dot(B,t),baseDepth=Math.max(dot(A,n),dot(B,n));
 const pos=(cross:number,d:number):XY=>[t[0]*cross+n[0]*d,t[1]*cross+n[1]*d];
 const neck:XY[]=[A,pos(start,baseDepth+depth-half)];
 for(let i=1;i<=24;i++){
  const th=Math.PI*i/24;
  neck.push(pos(middle+(start-middle)*Math.cos(th),baseDepth+depth-half+half*Math.sin(th)));
 }
 neck.push(B);
 const loop=[...keep,...neck.slice(1,-1)],markA=pos(middle,baseDepth+depth-half*.60),markB=pos(middle,baseDepth+depth-half*1.60);
 const dots=[markA,markB],dotRadius=Math.max(2.4,width*.09),stroke=3.3335*(asset.ink?.reference??.5952381);
 const chains:InkSample[][]=[keep.map(([x,y])=>[x,y,stroke]),neck.map(([x,y])=>[x,y,stroke]),...dots.map(([x,y])=>[[x,y,dotRadius]] as InkSample[])];
 const b=bounds(loop),outline={paths:[1],loop,runs:[[0,0,chains[0].length-1] as const],inverse:{'1':[1,0,0,1,0,0] as [number,number,number,number,number,number]}};
 const fitted:Asset={id:asset.id,width:b.w,height:b.h,viewBox:[b.x,b.y,b.w,b.h],markup:'',inner:asset.inner,
  faces:[[loop.map(p=>normalized(b,p))]],faceRules:['nonzero'],contour:contour(loop,b,dots,dotRadius),
  ink:{reference:1,color:asset.ink?.color??'#231F20',chains},component:{role:'body',boundary:loop,outline:{inkHash:hash(chains),outlines:[outline],protectedPaths:[2,3],facePaths:[0]}}};
 const drawing:Drawing={kind:'asset',asset:fitted,box:rect(box.x+b.x,box.y+b.y,b.w,b.h),pen:base.pen,meld:base.meld};
 return {drawing,bounds:union([box,drawing.box])};
}
