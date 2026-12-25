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
import {defaultModifiers,mergeModifiers,initialDirection,scopeDefaults,type CommandScope} from './command-profile.js';
import {FRAME_TRANSFORMS} from './frame-scope.js';
import type {Command} from './contracts.js';
/** Composition root: connects independent features via typed ports.
 * The parser and SVG serializer never depend on layout implementations.
 */
export function layout(nodes:Node[],glyphs:GlyphResolver,profile:DefaultProfile=BUILTIN_DEFAULTS):LayoutResult{
 const diagnostics:Diagnostic[]=[];
 const report:Report=(node,message,severity='error')=>diagnostics.push({severity,message,span:node.span});
 function block(source:Node,inherited?:{pen?:PenStyle;roundness?:number;infixLimit?:number;frameEnvelope?:[number,number]},category?:CommandScope):Block{
  const base=defaultModifiers(source,profile,category),frameOnly=['container','cartouche','capsule'].includes(source.kind);
  const frameBase=frameOnly?base.filter(m=>FRAME_TRANSFORMS.has(m.command)&&!source.modifiers.some(e=>e.command===m.command)):[];
  const mods=mergeModifiers(base.filter(m=>!frameOnly||!FRAME_TRANSFORMS.has(m.command)),source.modifiers);
  const frameMods=mergeModifiers(frameBase,source.frameModifiers??[]);
  const node={...source,modifiers:mods,...(frameMods.length?{frameModifiers:frameMods}:{})};
  const o=options(node,diagnostics,profile),frameOptions=frameMods.length?options({...source,modifiers:frameMods},diagnostics,profile):undefined;
  if(frameOptions&&o.cursorSnap){
   // A frame-only translation is local to its enclosure. Its contribution
   // to an explicit outgoing snap follows the enclosing block transform.
   const x=frameOptions.translate[0]*o.scale[0]*(o.reflect===0||o.reflect===2?-1:1),y=frameOptions.translate[1]*o.scale[1]*(o.reflect===1||o.reflect===2?-1:1),a=o.rotate*Math.PI/180;
   o.cursorTranslation=[o.translate[0]+x*Math.cos(a)-y*Math.sin(a),o.translate[1]+x*Math.sin(a)+y*Math.cos(a)];
  }
  const explicitMeld=o.meld;
  if(node.kind==='group'||node.kind==='spacer'){if(explicitMeld?.mode)report(node,'Meld applies to an individual glyph or enclosure, not a group or spacer.','warning');o.meld=undefined}
  else o.meld??=defaultMeld(profile);
  const explicit=(c:Command)=>source.modifiers.some(m=>m.command===c);
  if(inherited?.pen&&!explicit('#'))o.pen=inherited.pen;
  if(inherited?.roundness!==undefined&&!explicit('|'))o.roundness=inherited.roundness;
  if(inherited?.infixLimit!==undefined&&!explicit('&'))o.infixLimit=inherited.infixLimit;
  if(inherited?.frameEnvelope&&!explicit('$'))o.frameEnvelope=inherited.frameEnvelope;
  o.pen??=(profile.penWeight===BUILTIN_DEFAULTS.penWeight?undefined:{weight:profile.penWeight});o.roundness??=profile.roundness;
  const style={pen:explicit('#')?o.pen:inherited?.pen,roundness:explicit('|')?o.roundness:inherited?.roundness,infixLimit:explicit('&')?o.infixLimit:inherited?.infixLimit,frameEnvelope:explicit('$')?o.frameEnvelope:inherited?.frameEnvelope};
  if(o.attach&&node.children.length!==2)report(node,'B needs exactly two immediate children.');
  if(o.overflow===2&&node.kind==='spacer')report(node,'Masking an invisible spacer has no visible effect.','warning');
  if(o.arrangement&&node.children.length===0&&!o.phonetic)report(node,'D needs a group or container.','warning');
  if(node.kind==='group'&&(o.phonetic||o.variant!==undefined))report(node,'X needs a word or enclosure.','warning');
  if(o.orientation&&['group','spacer','capsule'].includes(node.kind))report(node,'C requires a glyph with a defined orientable component.','warning');
  if(node.kind==='group'){
   if(o.warp)report(node,'Four deformation offsets require a single vector glyph or frame. Use one strength value for a group.','warning');
   const children=node.children.map(n=>block(n,style)),wrapped=wrap(node,o,groupContent(children,o,report,initialDirection(profile),profile));
   if(node.modifiers.every(m=>['h','v','#','|','$','z','&&','@@'].includes(m.command)||m.command==='g'&&(!source.modifiers.some(e=>e.command==='g')||m.args[0]===0&&!children.some(c=>c.options.docking))))wrapped.laneChildren=children;
   return wrapped;
  }
  if(node.kind==='container'||node.kind==='cartouche'||node.kind==='capsule'){
   // Keep the measured safe interior of the actual frame.
   const inner=groupContent(node.children.map(n=>block(n,style)),o,report,initialDirection(profile),profile);
   const content=enclose(node,o,inner,glyphs,report,profile,frameOptions);
   if(o.warp&&!content.deformable)report(node,'This enclosure does not have warp-ready vector artwork.','warning');
   return wrap(node,o,content,false);
  }
  const content=represent(node,o,glyphs,assets=>{if(o.orientation)report(node,'Apply C to individual syllable glyphs, not a multi-syllable word.','warning');if(explicitMeld?.mode)report(node,'Apply meld to individual syllables when a word contains multiple syllable glyphs.','warning');return groupContent(assets.map(a=>wrap(node,defaults(profile),assetContent(a,o.pen,explicitMeld?.mode===0?explicitMeld:defaultMeld(profile)))),o,report,initialDirection(profile),profile)},report);
  if(o.warp&&!content.deformable)report(node,'Four deformation offsets require a single vector glyph.','warning');
  return wrap(node,o,content);
 }
 const lines:Block[][]=[[]];
 let clauseHasBody=false;
 for(const node of nodes){
  if(node.kind==='linebreak'){lines.push([]);clauseHasBody=false;continue}
  const la:boolean=clauseHasBody&&node.kind==='word'&&node.value==='la'&&!node.modifiers.some(m=>m.command==='x'&&!m.args.length);
  lines.at(-1)!.push(block(node,undefined,la?'punctuation':undefined));
  clauseHasBody=!(la||node.kind==='punctuation'&&'.?!'.includes(node.value!));
 }
 const result=documentContent(lines,(bs,cursor)=>groupContent(bs,options({kind:'group',children:[],modifiers:scopeDefaults(profile,bs.length),span:{start:0,end:0}},diagnostics,profile),report,cursor,profile),profile);
 return {...result,diagnostics};
}
