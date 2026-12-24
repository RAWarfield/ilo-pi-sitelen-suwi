import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import type {Block,Diagnostic,GlyphResolver,LayoutResult,Node,Report,PenStyle} from './contracts.js';
import {defaultMeld} from './meld-policy.js';
import {options,defaults} from './commands.js';
import {wrap} from './blocks.js';
import {assetContent} from './artwork.js';
import {groupContent} from './groups.js';
import {enclose} from './enclosures.js';
import {represent} from './representation.js';
import {documentContent} from './document.js';
/** Composition root: connects independent features via typed ports.
 * The parser and SVG serializer never depend on layout implementations.
 */
export function layout(nodes:Node[],glyphs:GlyphResolver,profile:DefaultProfile=BUILTIN_DEFAULTS):LayoutResult{
 const diagnostics:Diagnostic[]=[];
 const report:Report=(node,message,severity='error')=>diagnostics.push({severity,message,span:node.span});
 function block(node:Node,inherited?:{pen?:PenStyle;roundness?:number;infixLimit?:number;frameEnvelope?:[number,number]}):Block{
  const o=options(node,diagnostics,profile);
  const explicitMeld=o.meld;
  if(node.kind==='group'||node.kind==='spacer'){if(explicitMeld?.mode)report(node,'Meld applies to an individual glyph or enclosure, not a group or spacer.','warning');o.meld=undefined}
  else o.meld??=defaultMeld(profile);
  o.pen??=inherited?.pen??(profile.penWeight===BUILTIN_DEFAULTS.penWeight?undefined:{weight:profile.penWeight});o.roundness??=inherited?.roundness??profile.roundness;o.infixLimit??=inherited?.infixLimit;o.frameEnvelope??=inherited?.frameEnvelope;
  const style={pen:o.pen,roundness:o.roundness,infixLimit:o.infixLimit,frameEnvelope:o.frameEnvelope};
  if(o.attach&&node.children.length!==2)report(node,'B needs exactly two immediate children.');
  if(o.overflow===2&&node.kind==='spacer')report(node,'Masking an invisible spacer has no visible effect.','warning');
  if(o.arrangement&&node.children.length===0&&!o.phonetic)report(node,'D needs a group or container.','warning');
  if(node.kind==='group'&&(o.phonetic||o.variant!==undefined))report(node,'X needs a word or enclosure.','warning');
  if(o.orientation&&['group','spacer','capsule'].includes(node.kind))report(node,'C requires a glyph with a defined orientable component.','warning');
  if(node.kind==='group'){
   if(o.warp)report(node,'Four deformation offsets require a single vector glyph or frame. Use one strength value for a group.','warning');
   const children=node.children.map(n=>block(n,style)),wrapped=wrap(node,o,groupContent(children,o,report,'v',profile));
   if(node.modifiers.every(m=>['h','v','#','|','$','z','&&'].includes(m.command)))wrapped.laneChildren=children;
   return wrapped;
  }
  if(node.kind==='container'||node.kind==='cartouche'||node.kind==='capsule'){
   // Keep the measured safe interior of the actual frame.
   const inner=groupContent(node.children.map(n=>block(n,style)),o,report,'v',profile);
   const content=enclose(node,o,inner,glyphs,report,profile);
   if(o.warp&&!content.deformable)report(node,'This enclosure does not have warp-ready vector artwork.','warning');
   return wrap(node,o,content,false);
  }
  const content=represent(node,o,glyphs,assets=>{if(o.orientation)report(node,'Apply C to individual syllable glyphs, not a multi-syllable word.','warning');if(explicitMeld?.mode)report(node,'Apply meld to individual syllables when a word contains multiple syllable glyphs.','warning');return groupContent(assets.map(a=>wrap(node,defaults(profile),assetContent(a,o.pen,explicitMeld?.mode===0?explicitMeld:defaultMeld(profile)))),o,report,'v',profile)},report);
  if(o.warp&&!content.deformable)report(node,'Four deformation offsets require a single vector glyph.','warning');
  return wrap(node,o,content);
 }
 const lines:Block[][]=[[]];
 for(const node of nodes){if(node.kind==='linebreak')lines.push([]);else lines.at(-1)!.push(block(node))}
 const result=documentContent(lines,(bs,cursor)=>groupContent(bs,defaults(profile),report,cursor,profile),profile);
 return {...result,diagnostics};
}
