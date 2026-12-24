import type {Affine,Rect,Asset} from './contracts.js';
/** Shared numeric affine transforms; column-vector convention. */
export const identity:Affine=[1,0,0,1,0,0];
export function multiply(p:Affine,q:Affine):Affine{
 const [a,b,c,d,e,f]=p,[g,h,i,j,k,l]=q;
 return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}
export function inverse(m:Affine):Affine{
 const [a,b,c,d,e,f]=m,det=a*d-b*c;
 return [d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det];
}
export function point(m:Affine,x:number,y:number):[number,number]{
 return [m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
}
export function viewBoxMatrix(asset:Asset,box:Rect):Affine{
 const [x,y,w,h]=asset.viewBox,sx=box.w/w,sy=box.h/h;
 return [sx,0,0,sy,box.x-x*sx,box.y-y*sy];
}
export function hasNaturalInkScale(m:Affine,reference:number):boolean{
 const [a,b,c,d]=m;
 const x=Math.hypot(a,b),y=Math.hypot(c,d);
 // Rigid motion/reflection at original size may use the exact source paths.
 return Math.abs(x/reference-1)<.001&&Math.abs(y/reference-1)<.001&&Math.abs((a*c+b*d)/(x*y))<.001;
}
