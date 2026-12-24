import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import type {GlyphResolver} from './contracts.js';
import {parse} from './parser.js';
import {layout} from './layout.js';
import {resolveMelds} from './meld.js';
import {renderSvg} from './svg.js';
import {canvasBounds as measureCanvas} from './canvas.js';
import {reconstructedInkBounds} from './ink.js';
/** The one orchestration boundary, shared by browser UI and tests. */
export function compile(source:string,resolver:GlyphResolver,profile:DefaultProfile=BUILTIN_DEFAULTS){
 const p=parse(source),l=layout(p.nodes,resolver,profile);
 const canvasBounds=measureCanvas(l.bounds,reconstructedInkBounds(l.drawing));
 const melds=resolveMelds(l.drawing,profile);
 return {svg:renderSvg(l.drawing,canvasBounds,melds),tree:p.nodes,scene:l.drawing,bounds:l.bounds,canvasBounds,diagnostics:[...p.diagnostics,...l.diagnostics].sort((a,b)=>a.span.start-b.span.start)};
}
