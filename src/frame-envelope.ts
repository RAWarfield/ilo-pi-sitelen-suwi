import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import type {Node,Options,Size} from './contracts.js';
/** The frame has its own preferred proportions rather than using the
 * infix's tight bounding box verbatim. This depends only on the current
 * parent and its own content, not on any earlier or later sibling.
 * Explicit child geometry and the legacy rectangular mode bypass it.
 * The author's outer * scale always applies to the whole allocation. */
export const FRAME_MIN_EXTENT=BUILTIN_DEFAULTS.frameMin;
export const MULTI_FRAME_CROSS_EXTENT=BUILTIN_DEFAULTS.frameMultiCross;
export function frameEnvelope(node:Node,o:Options,inside:Size,profile:GeometryProfile=BUILTIN_DEFAULTS):Size{
 if(o.enclosureFit===false||
  node.children.some(child=>child.modifiers.some(m=>['*','%','q','f','@','++','+++'].includes(m.command))))return inside;
 const [floor,cross]=o.frameEnvelope??[profile.frameMin,profile.frameMultiCross];
 let w=Math.max(inside.w,floor),h=Math.max(inside.h,floor);
 if(node.children.length>1){
  const ratio=inside.w/inside.h;
  if(ratio>1.25)h=Math.max(h,cross);
  if(ratio<.80)w=Math.max(w,cross);
 }
 return {w,h};
}
