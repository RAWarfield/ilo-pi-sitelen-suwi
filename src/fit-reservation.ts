import type {Block,Rect,Warp,PaintHint} from './contracts.js';
import type {Contour} from './contours.js';
import {drawingContour} from './contours.js';
import {identity} from './affine.js';

/** Explicit allocation and post-placement transformations keep rectangular
 * placement: do not silently eat a user's padding, margins or fit regions.
 * A normal scaled glyph still participates in optical spacing. */
export function reservesFit(b:Block,legacy=true):boolean{
 const o=b.options;
 return b.source.kind==='spacer'||!!o.padding?.some(x=>x!==0)||o.margin.some(x=>x!==0)
  ||o.fit!==0||o.aspect!==undefined||o.weight!==1||b.source.modifiers.some(m=>(legacy?['@','f','q','%']:['f','q','%']).includes(m.command))
  ||legacy&&(!!b.source.frameModifiers?.some(m=>m.command==='@')||o.translate.some(x=>x!==0))||o.overflow!==0;
}
export function blockContour(b:Block,slot:Rect,warp?:Warp,hint?:PaintHint):Contour|undefined{
 return drawingContour(b.paint(slot,warp,hint).drawing,identity,false,false);
}
