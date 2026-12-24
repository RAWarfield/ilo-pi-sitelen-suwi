import type {Rect,Size,Insets,Options,Drawing,Placed,Affine,Paint} from './contracts.js';
export const MIN=0.5;
export const safe=(n:number)=>Math.max(MIN,Math.min(1e7,n));
export const rect=(x:number,y:number,w:number,h:number):Rect=>({x,y,w:safe(w),h:safe(h)});
export const withInsets=(b:Rect,i:Insets)=>rect(b.x+i[3],b.y+i[0],b.w-i[1]-i[3],b.h-i[0]-i[2]);
export const expand=(s:Size,i:Insets):Size=>({w:safe(s.w+i[1]+i[3]),h:safe(s.h+i[0]+i[2])});
export const union=(rs:Rect[]):Rect=>{
 if(!rs.length)return rect(0,0,1,1);
 const x=Math.min(...rs.map(b=>b.x)),y=Math.min(...rs.map(b=>b.y));
 return rect(x,y,Math.max(...rs.map(b=>b.x+b.w))-x,Math.max(...rs.map(b=>b.y+b.h))-y);
};
export function fit(slot:Rect,natural:Size,o:Options):Rect{
 const x=slot.w/natural.w,y=slot.h/natural.h;
 const f=o.fit;let w=slot.w,h=slot.h;
 if(f){const s=f===1?Math.min(x,y):f===2?Math.max(x,y):f===3?1:f===4?x:y;w=natural.w*s;h=natural.h*s;}
 return rect(slot.x+(slot.w-w)*(o.align[0]+1)/2,slot.y+(slot.h-h)*(o.align[1]+1)/2,w,h);
}
export function aspectSize(size:Size,ratio?:number):Size{
 if(!ratio)return size;
 const area=size.w*size.h;return {w:safe(Math.sqrt(area*ratio)),h:safe(Math.sqrt(area/ratio))};
}
/** Scale the fit coordinate system about its allocated top-left.  This
 * happens after fitting in unscaled units, but before rotation/reflection.
 * Pen radii remain fixed through the normal scene-matrix ink renderer. */
export function scaleRect(b:Rect,origin:Rect,scale:[number,number]):Rect{
 const [sx,sy]=scale;
 return rect(origin.x+(b.x-origin.x)*sx,origin.y+(b.y-origin.y)*sy,b.w*sx,b.h*sy);
}
export function scalePaint(paint:Paint,origin:Rect,scale:[number,number]):Paint{
 const [sx,sy]=scale;if(sx===1&&sy===1)return paint;
 const matrix:Affine=[sx,0,0,sy,origin.x*(1-sx),origin.y*(1-sy)];
 return {drawing:{kind:'group',children:[paint.drawing],transform:'matrix('+matrix.join(' ')+')',matrix},
  bounds:scaleRect(paint.bounds,origin,scale)};
}
export function transform(d:Drawing,b:Rect,slot:Rect,o:Options,ink:Rect=b):Placed{
 const cx=b.x+b.w/2,cy=b.y+b.h/2;
 const sx=o.reflect===0||o.reflect===2?-1:1,sy=o.reflect===1||o.reflect===2?-1:1;
 const angle=o.rotate*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle);
 const point=(x:number,y:number)=>({x:cx+o.translate[0]+co*(x-cx)*sx-si*(y-cy)*sy,y:cy+o.translate[1]+si*(x-cx)*sx+co*(y-cy)*sy});
 const ps=[point(ink.x,ink.y),point(ink.x+ink.w,ink.y),point(ink.x,ink.y+ink.h),point(ink.x+ink.w,ink.y+ink.h)];
 const x=Math.min(...ps.map(p=>p.x)),y=Math.min(...ps.map(p=>p.y));
 const bounds=rect(x,y,Math.max(...ps.map(p=>p.x))-x,Math.max(...ps.map(p=>p.y))-y);
 const t='translate('+o.translate.join(' ')+') translate('+cx+' '+cy+') rotate('+o.rotate+') scale('+sx+' '+sy+') translate('+(-cx)+' '+(-cy)+')';
 const a=co*sx,bb=si*sx,c=-si*sy,dd=co*sy;
 const matrix:Affine=[a,bb,c,dd,cx+o.translate[0]-a*cx-c*cy,cy+o.translate[1]-bb*cx-dd*cy];
 const drawing:Drawing={kind:'group',children:[{kind:'group',children:[d],transform:t,matrix}],...(o.overflow===1?{clip:slot}:{})};
 return {drawing,bounds:o.overflow===1?slot:bounds,layer:o.layer,layerExplicit:o.layerExplicit,overflow:o.overflow};
}
