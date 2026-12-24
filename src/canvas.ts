import type {Rect} from './contracts.js';
import {rect,union} from './geometry.js';
/** Minor pen overhang fits inside the fixed SVG margin, without moving
 * the origin when another glyph is added. Larger overflows still expand
 * that edge of the canvas; geometry deliberately translated is retained. */
export const SVG_MARGIN=8;
export function canvasBounds(layout:Rect,ink:Rect[]):Rect{
 const logical=union([layout,rect(0,0,.5,.5)]);
 if(!ink.length)return logical;
 const actual=union(ink),allowance=SVG_MARGIN-1;
 const x=actual.x<logical.x-allowance?actual.x:logical.x;
 const y=actual.y<logical.y-allowance?actual.y:logical.y;
 const r=logical.x+logical.w,b=logical.y+logical.h;
 const inkR=actual.x+actual.w,inkB=actual.y+actual.h;
 return rect(x,y,(inkR>r+allowance?inkR:r)-x,(inkB>b+allowance?inkB:b)-y);
}
