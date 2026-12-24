import type {Affine,Asset,Drawing,InkGeometry,InkSample,Rect,Warp,PenStyle,FrameStyle} from './contracts.js';
import {capsulePath,capsuleBasePath} from './capsule-shape.js';
import {penWeight} from './pen-style.js';
import {glyphComponents} from './glyph-components.js';
import type {OutlineCut} from './meld-ink.js';
import {activeWarp} from './deformation.js';
import {mapShape} from './shape-map.js';
import {hasNaturalInkScale,identity,inverse,multiply,point,viewBoxMatrix} from './affine.js';
/** Ink stroke reconstruction: transform the centerline but not its pen radius.
 * All coordinates for the reconstructed outline are in logical document
 * units (not screen pixels), so export and preview zoom remain equivalent.
 */
const n=(v:number)=>String(Math.round(v*1000)/1000);
const full=(v:number)=>String(v);
const coord=(x:number,y:number)=>n(x)+' '+n(y);
const disk=([x,y,r]:InkSample)=>'M'+coord(x+r,y)+' A'+n(r)+' '+n(r)+' 0 1 1 '+coord(x-r,y)+' A'+n(r)+' '+n(r)+' 0 1 1 '+coord(x+r,y)+'Z';
/** Convex hull of the two endpoint disks, using their shared outer tangents.
 * Combined with round disks this exactly sweeps a linearly varying radius
 * along each straight centerline segment.
 */
function bridge(p:InkSample,q:InkSample):string{
 const [x,y,r]=p,[a,b,s]=q,dx=a-x,dy=b-y,len=Math.hypot(dx,dy);
 if(len<=Math.abs(r-s)+1e-8)return '';
 const ux=dx/len,uy=dy/len,t=(r-s)/len,k=Math.sqrt(Math.max(0,1-t*t));
 const nx=ux*t+uy*k,ny=uy*t-ux*k,mx=ux*t-uy*k,my=uy*t+ux*k;
 return 'M'+coord(x+r*nx,y+r*ny)+'L'+coord(a+s*nx,b+s*ny)+'L'+coord(a+s*mx,b+s*my)+'L'+coord(x+r*mx,y+r*my)+'Z';
}
export function transformedInk(ink:InkGeometry,m:Affine,asset?:Asset,warp?:Warp,weight=1,frameStyle?:FrameStyle):InkSample[][]{
 if(!asset||(!activeWarp(warp)&&!frameStyle))return ink.chains.map(chain=>chain.map(([x,y,r])=>{const p=point(m,x,y);return [p[0],p[1],r*ink.reference*weight]}));
 const [x0,y0,w,h]=asset.viewBox;
 const mapped=([x,y,r]:InkSample):InkSample=>{
  const [u,v]=mapShape((x-x0)/w,(y-y0)/h,warp,frameStyle),p=point(m,x0+w*u,y0+h*v);
  return [p[0],p[1],r*ink.reference*weight];
 };
 return ink.chains.map(chain=>chain.flatMap((p,i)=>{
  if(!i)return [mapped(p)];
  const a=chain[i-1],steps=Math.max(1,Math.ceil(40*Math.hypot((p[0]-a[0])/w,(p[1]-a[1])/h)));
  return Array.from({length:steps},(_,j)=>{const t=(j+1)/steps;return mapped([a[0]+(p[0]-a[0])*t,a[1]+(p[1]-a[1])*t,a[2]+(p[2]-a[2])*t])});
 }));
}
export function inkPath(chains:InkSample[][]):string{
 const parts:string[]=[],seen=new Set<string>();
 for(const chain of chains){
  for(let i=0;i<chain.length;i++){
   const p=chain[i],key=p.join(',');
   if(!seen.has(key)){parts.push(disk(p));seen.add(key)}
   if(i>0)parts.push(bridge(chain[i-1],p));
  }
 }
 return parts.join('');
}
function whiteArtwork(markup:string):string{
 // The source artwork uses explicit monochrome fill/stroke colors. Retain
 // white knockout paths, but remove dark source curves so stretched strokes
 // aren't drawn a second time underneath the corrected ink.
 return markup.replace(/#[\da-fA-F]{3,8}\b/g,s=>/^#(?:fff|ffffff)$/i.test(s)?s:'none');
}
/** White knockout faces are flattened once at asset preparation; warp
 * those same vector coordinates with the ink centerlines. */
function warpedFaces(asset:Asset,w?:Warp,frameStyle?:FrameStyle):string{
 const [x,y,ww,hh]=asset.viewBox;
 return (asset.faces??[]).map((face,i)=>{
  const d=face.map(loop=>loop.map((p,i)=>{const [u,v]=mapShape(p[0],p[1],w,frameStyle);return (i?'L':'M')+coord(x+ww*u,y+hh*v)}).join('')+'Z').join('');
  return '<path fill="white" fill-rule="'+(asset.faceRules?.[i]??'nonzero')+'" d="'+d+'"/>';
 }).join('');
}
/** At natural source scale keep the original authored markup byte-for-byte
 * except for a mask on the explicitly selected paths. Mask coordinates are
 * brought into each path's parent space; unselected paths remain untouched.
 * The white face paths are not masked. */
function naturalMeldArtwork(asset:Asset,cuts:ReadonlyMap<number,OutlineCut>,id:string):string{
 const components=glyphComponents(asset),parts=components.outlines,defs:string[]=[],masks=new Map<number,string>();
 const protectedSource=inkPath(components.protectedInk.map(chain=>chain.map(([x,y,r])=>[x,y,r+.65] as InkSample)));
 const [x,y,w,h]=asset.viewBox;
 for(const [i,cut] of cuts){
  const part=parts[i];if(!part)continue;
  const removed=inkPath(cut.removed.map(chain=>chain.map(([a,b,r])=>[a,b,r+1.4] as InkSample)));
  if(!removed)continue;
  for(const index of part.definition.paths){
   const name=id+'-'+i+'-'+index,inv=part.definition.inverse[String(index)];
   if(!inv)continue;
   // Bound the mask in the actual source parent's coordinates, including
   // rotated variants. Keep unrelated original shapes outside the mask.
   const corners=[[x-10,y-10],[x+w+10,y-10],[x+w+10,y+h+10],[x-10,y+h+10]].map(([a,b])=>point(inv,a,b));
   const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),left=Math.min(...xs),top=Math.min(...ys);
   defs.push('<mask id="'+name+'" maskUnits="userSpaceOnUse" x="'+n(left)+'" y="'+n(top)+'" width="'+n(Math.max(...xs)-left)+'" height="'+n(Math.max(...ys)-top)+'" mask-type="luminance"><g transform="matrix('+inv.map(full).join(' ')+')"><rect x="'+n(x-100)+'" y="'+n(y-100)+'" width="'+n(w+200)+'" height="'+n(h+200)+'" fill="white"/><path d="'+removed+'" fill="black"/><path d="'+protectedSource+'" fill="white"/></g></mask>');
   masks.set(index,name);
  }
 }
 let index=0;
 const body=asset.markup.replace(/<(?:path|rect|ellipse|circle|polygon|polyline|line)\b[^>]*\/>/g,element=>{
  const name=masks.get(index++);return name?'<g data-component="outline" mask="url(#'+name+')">'+element+'</g>':element;
 });
 return '<defs>'+defs.join('')+'</defs>'+body;
}
export function strokePreservingArtwork(asset:Asset,box:Rect,parent:Affine,warp?:Warp,pen?:PenStyle,frameStyle?:FrameStyle,cuts?:ReadonlyMap<number,OutlineCut>,maskId='meld'):string{
 const ink=asset.ink;if(!ink)return asset.markup;
 const m=multiply(parent,viewBoxMatrix(asset,box)),weight=penWeight(pen,m,ink.reference);
 if(!asset.component&&weight===1&&!activeWarp(warp)&&!frameStyle&&hasNaturalInkScale(m,ink.reference))return cuts?.size?naturalMeldArtwork(asset,cuts,maskId):asset.markup;
 const inv=inverse(m),components=glyphComponents(asset);
 const paint=(chains:InkSample[][],role:string)=>{
  if(!chains.length)return '';
  const path=inkPath(transformedInk({...ink,chains},m,asset,warp,weight,frameStyle));
  return '<path data-component="'+role+'" data-ink="constant-radius" data-pen="'+n(weight)+'" fill="'+ink.color+'" fill-rule="nonzero" d="'+path+'"/>';
 };
 // Protected ink does not receive (and cannot read) any meld result.
 // The independent outline paths alone accept per-component cut plans.
 const protectedPath=paint(components.protectedInk,'protected'),outlinePaths=components.outlines.map((part,i)=>paint(cuts?.get(i)?.kept??part.chains,'outline-'+i)).join('');
 return ((asset.component||activeWarp(warp)||frameStyle)?warpedFaces(asset,warp,frameStyle):whiteArtwork(asset.markup))+'<g transform="matrix('+inv.map(full).join(' ')+')">'+protectedPath+outlinePaths+'</g>';
}

/** Procedural capsule: transform the centerline, not the pen radius.
 * The identifying basal stroke is independent of the editable outline. */
export function renderCapsule(box:Rect,parent:Affine,pen?:PenStyle,surviving?:ReadonlyArray<ReadonlyArray<readonly [number,number]>>):string{
 const map=(x:number,y:number)=>point(parent,x,y),d=capsulePath(box,map);
 const attrs=' stroke="black" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+n(4*penWeight(pen))+'"';
 const outer=surviving?'<path data-fill="capsule" d="'+d+'" fill="white"/><path data-ink="capsule" d="'+surviving.map(run=>run.map(([x,y],i)=>(i?'L':'M')+coord(x,y)).join('')).join('')+'" fill="none"'+attrs+'/>':
  '<path data-ink="capsule" d="'+d+'" fill="white"'+attrs+'/>';
 return '<g transform="matrix('+inverse(parent).map(full).join(' ')+')">'+outer+'<path data-component="protected" data-ink="capsule-base" d="'+capsuleBasePath(box,map)+'" fill="none"'+attrs+'/></g>';
}

/** Explicitly compressed strokes can extend outside their source fit box.
 * Include the actual fixed-radius ink in the export canvas; do not count
 * descendants of explicit rectangular clipping or preceding-sibling masks.
 */
export function reconstructedInkBounds(drawing:Drawing,parent:Affine=identity):Rect[]{
 if(drawing.kind==='group'){
  if(drawing.clip||drawing.mask)return [];
  const m=drawing.matrix?multiply(parent,drawing.matrix):parent;
  return drawing.children.flatMap(child=>reconstructedInkBounds(child,m));
 }
 if(drawing.kind!=='asset'||!drawing.asset.ink)return [];
 const {asset,box}=drawing,ink=asset.ink!,m=multiply(parent,viewBoxMatrix(asset,box));
 const weight=penWeight(drawing.pen,m,ink.reference);
 if(!asset.component&&weight===1&&!activeWarp(drawing.warp)&&!drawing.frameStyle&&hasNaturalInkScale(m,ink.reference))return [];
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const chain of transformedInk(ink,m,asset,drawing.warp,weight,drawing.frameStyle))for(const [a,b,radius] of chain){
  left=Math.min(left,a-radius);top=Math.min(top,b-radius);
  right=Math.max(right,a+radius);bottom=Math.max(bottom,b+radius);
 }
 return Number.isFinite(left)?[{x:left,y:top,w:right-left,h:bottom-top}]:[];
}
