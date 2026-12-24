import {BUILTIN_DEFAULTS} from './default-profile.js';
import type {Affine,PenStyle} from './contracts.js';
/** Optically lighter ink is closer to the source handwritten artwork.
 * The numeric weight is a document-unit multiplier, not an SVG scale. */
export const DEFAULT_PEN=BUILTIN_DEFAULTS.penWeight;
export function penWeight(style:PenStyle|undefined,m?:Affine,reference=1):number{
 const weight=style?.weight??DEFAULT_PEN;
 if(style?.explicit||!m)return weight;
 // Only tiny default glyphs get further relief to keep small holes open.
 // This is deliberately independent of fit/arrangement. Explicit # locks
 // the requested thickness, including intentionally heavy miniature ink.
 const [a,b,c,d]=m;
 const trace=a*a+b*b+c*c+d*d,det=a*d-b*c;
 const small=Math.sqrt(Math.max(0,(trace-Math.sqrt(Math.max(0,trace*trace-4*det*det)))/2))/reference;
 return weight*Math.min(1,Math.max(.15,small/.40));
}
