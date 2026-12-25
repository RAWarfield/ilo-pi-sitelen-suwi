import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Direction,Rect,Warp} from './contracts.js';
import {makeDockGrid,moveGrid,contactLoss,edgeMismatch,gridDamage,type DockGrid} from './docking-grid.js';
import {chooseInsertion} from './layer-choice.js';
import type {Contour} from './contours.js';

export interface DockItem {slot:Rect;lane:number;grid?:DockGrid;reserved:boolean;warp?:Warp}
export interface Bounds {minX:number;maxX:number;minY:number;maxY:number}
export interface DockRequest {
 nominal:Rect;axis:Direction;lane:number;headTuck?:boolean;frameTuck?:boolean;
 primary?:DockItem;reserved:boolean;shape?:Contour;bounds:Bounds; alternatives?:Array<{shape:Contour;warp:Warp}>;
}
const intersects=(a:Rect,b:Rect)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const projection=(a:Rect,b:Rect,h:boolean)=>{
 const aa=h?a.y:a.x,bb=h?b.y:b.x,aw=h?a.h:a.w,bw=h?b.h:b.w;
 return Math.max(0,Math.min(aa+aw,bb+bw)-Math.max(aa,bb))/Math.min(aw,bw);
};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const automaticLayer={layer:0};

/** Incremental bounded 2D placement. The earlier slots and their order
 * are read-only. The incoming glyph may move on both axes, subject to the
 * explicit lane/direction, reserved fit regions and user-controlled gaps. */
export class DockingState {
 private ordered:DockItem[]=[];
 constructor(private readonly profile:GeometryProfile=BUILTIN_DEFAULTS){}
 place(req:DockRequest):DockItem{
  const profile=this.profile,n=req.nominal,base=makeDockGrid(req.shape),h=req.axis==='h';
  // All collision checks use committed shapes, even across a row/column
  // boundary. Filter to the bounded search neighborhood once per glyph.
  const region={x:req.bounds.minX-2,y:req.bounds.minY-2,
   w:req.bounds.maxX-req.bounds.minX+n.w+4,h:req.bounds.maxY-req.bounds.minY+n.h+4};
  const near=this.ordered.filter(p=>intersects(p.grid?.bounds??p.slot,region)||p===req.primary);
  const layers=near.map(()=>automaticLayer);
  const contacts=near.flatMap(p=>{
   if(!p.grid||p.reserved)return [];
   if(p===req.primary)return [{p,axis:req.axis,weight:1}];
   if(p.lane===req.lane)return [];
   const cross:Direction=h?'v':'h',perp=projection(p.slot,n,cross==='h');
   // Diagonal corners with negligible shared projection are collision
   // constraints, not docking targets. Older lanes outside the search
   // neighborhood are excluded by the spatial filter.
   if(perp<.18)return [];
   const edge=h?p.slot.y+p.slot.h:p.slot.x+p.slot.w,lead=h?n.y:n.x;
   if(Math.abs(edge-lead)>28)return [];
   return [{p,axis:cross,weight:Math.min(1,perp*1.6)}];
  });
  function cost(grid:DockGrid,x:number,y:number,withShape=false,penalty=0):number{
   const g=moveGrid(grid,x-n.x,y-n.y);
   let contact=0,weight=0;
   for(const c of contacts){contact+=(contactLoss(c.p.grid!,g,c.axis,!!req.headTuck&&c.axis==='v',!!req.frameTuck&&c.p===req.primary,profile)+(withShape?.55*edgeMismatch(c.p.grid!,g,c.axis):0))*c.weight;weight+=c.weight}
   const damages=near.map(p=>p.grid?gridDamage(p.grid,g):{oldCovered:0,newCovered:0,overlap:0});
   const chosen=chooseInsertion(layers,automaticLayer,(i,front)=>front?damages[i].oldCovered+(req.headTuck&&(near[i]===req.primary||near[i].lane===req.lane-1)?Math.min(20,damages[i].overlap*.02):0):damages[i].newCovered,.0001);
   let collision=chosen.cost;
   for(let i=0;i<near.length;i++){
    const p=near[i],d=damages[i];
    // Do not silently consume intentionally reserved fit space. For
    // normal glyphs, gentle alpha overlap is allowed; deep intrusion is not.
    if(p.reserved){
     const a=p.slot,b={...n,x,y};
     const w=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
     const hh=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
     collision+=w*hh*.08;
    }else collision+=Math.max(0,d.overlap-Math.min(p.slot.w*p.slot.h,n.w*n.h)*(req.headTuck&&(p===req.primary||p.lane===req.lane-1)?.25:.11))*.035;
   }
   // Normalize contact among neighbors, preserve the intended lane with
   // a light displacement penalty and never gain by moving old glyphs.
   return penalty+(weight?contact/weight:0)+collision*profile.collisionWeight+Math.abs(h?x-n.x:y-n.y)*.06+Math.abs(h?y-n.y:x-n.x)*.18;
  }
  let bx=n.x,by=n.y,chosenGrid=base,warp:Warp|undefined;
  if(base&&!req.reserved&&near.length){
   let best=Infinity;
   const trial=(x:number,y:number,g=base,variant?:Warp,penalty=0)=>{
    x=clamp(x,req.bounds.minX,req.bounds.maxX);y=clamp(y,req.bounds.minY,req.bounds.maxY);
    if(variant&&(g.bounds.x+x-n.x<-.01||g.bounds.y+y-n.y<-.01))return;
    const s=cost(g,x,y,false,penalty);
    if(s<best-1e-7||(Math.abs(s-best)<1e-7&&Math.hypot(x-n.x,y-n.y)<Math.hypot(bx-n.x,by-n.y))){
     best=s;bx=x;by=y;chosenGrid=g;warp=variant;
    }
   };
   trial(n.x,n.y);
   // Coarse bounded grid followed by local refinement. Sampling is
   // deterministic, including at tiny explicit scales and fixed axes.
   const wx=req.bounds.maxX-req.bounds.minX,wy=req.bounds.maxY-req.bounds.minY;
   const nx=Math.min(8,Math.max(1,Math.ceil(wx/4))),ny=Math.min(8,Math.max(1,Math.ceil(wy/4)));
   for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++)trial(req.bounds.minX+wx*i/nx,req.bounds.minY+wy*j/ny);
   const cx=bx,cy=by,sx=Math.min(2,wx/Math.max(1,nx)),sy=Math.min(2,wy/Math.max(1,ny));
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)trial(cx+i*sx,cy+j*sy);
   // A local contour correction must not pull the entire glyph toward
   // its neighbor. Solve the original rigid translation once, then
   // limit any secondary correction to 1.5 units per axis while
   // evaluating genuinely better shapes.
   const ax=bx,ay=by,rigidCost=cost(base,ax,ay,false);
   let shapeCost=cost(base,ax,ay,true);
   for(const alt of req.alternatives??[]){
    const g=makeDockGrid(alt.shape);if(!g)continue;
    const penalty=alt.warp.reduce((a,b)=>a+Math.abs(b),0)*5;
    for(const dx of [0,-1.5,1.5])for(const dy of [0,-1.5,1.5]){
     const x=clamp(ax+dx,req.bounds.minX,req.bounds.maxX),y=clamp(ay+dy,req.bounds.minY,req.bounds.maxY);
     if(g.bounds.x+x-n.x<-.01||g.bounds.y+y-n.y<-.01)continue;
     const raw=cost(g,x,y,false),score=cost(g,x,y,true,penalty+.35*Math.hypot(x-ax,y-ay));
     if(raw<=rigidCost+.55&&score<shapeCost-.15){
      shapeCost=score;chosenGrid=g;warp=alt.warp;bx=x;by=y;
     }
    }
   }
  }
  const entry:DockItem={slot:{...n,x:bx,y:by},lane:req.lane,grid:chosenGrid?moveGrid(chosenGrid,bx-n.x,by-n.y):undefined,
   reserved:req.reserved,warp};
  return this.commit(entry);
 }
 commit(entry:DockItem):DockItem{
  // Maintain a hypothetical minimum-damage sequence for geometry only.
  // Actual layers are resolved separately, without contour information.
  const damage=this.ordered.map(p=>p.grid&&entry.grid?gridDamage(p.grid,entry.grid):{oldCovered:0,newCovered:0,overlap:0});
  const choice=chooseInsertion(this.ordered.map(()=>automaticLayer),automaticLayer,(i,front)=>front?damage[i].oldCovered:damage[i].newCovered,.0001);
  this.ordered.splice(choice.index,0,entry);
  return entry;
 }
}
