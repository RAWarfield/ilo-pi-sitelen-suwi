import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import {isMeldArgs,meldFromArgs} from './meld-policy.js';
import type {Command, Modifier, Diagnostic, Insets, Node, Options} from './contracts.js';
export const COMMANDS:Readonly<Record<Command,{counts:number[];test?:(a:number[])=>boolean;description:string}>>={
 x:{counts:[0,1],test:a=>a.every(v=>Number.isInteger(v)&&v>=0),description:'Syllables / numbered glyph'},
 h:{counts:[0],description:'Horizontal cursor; first H makes rows'},v:{counts:[0],description:'Vertical cursor; first V makes columns'},
 d:{counts:[1],test:a=>[0,1,2,3].includes(a[0]),description:'Arrangement (0 cursor, 1 clockwise, 2 overlay, 3 free)'},
 q:{counts:[1],test:a=>a[0]>0,description:'Relative weight'},
 '%':{counts:[2],test:a=>a.every(v=>v>0),description:'Aspect ratio'},
 '*':{counts:[1,2],test:a=>a.every(v=>v>0),description:'Scale fit block (%)'},
 r:{counts:[1],description:'Rotate whole fit block (degrees, clockwise)'},'~':{counts:[1],test:a=>[0,1,2].includes(a[0]),description:'Reflection'},
 f:{counts:[1],test:a=>[0,1,2,3,4,5].includes(a[0]),description:'Fit'},
 c:{counts:[1,2],test:a=>a.length===1||(Number.isInteger(a[0])&&a[0]>=0),description:'Component orientation: Cangle or Cindex/angle'},
 '@':{counts:[2],description:'Translation'},'=':{counts:[2],test:a=>a.every(v=>[-1,0,1].includes(v)),description:'Alignment'},
 '+':{counts:[1],description:'Fixed child gap (overrides docking)'},'++':{counts:[1,2,4],description:'Padding'},'+++':{counts:[1,2,4],description:'Margin'},
 z:{counts:[1],test:a=>Number.isInteger(a[0]),description:'Override paint layer'},
 y:{counts:[1],test:a=>[0,1,2].includes(a[0]),description:'Overflow'},
 b:{counts:[2],description:'Attachment anchors'},
 '^':{counts:[1,4],test:a=>a.length===1?a[0]>=0&&a[0]<=100:a.every(n=>Math.abs(n)<=12),description:'Deformation: ^0 rigid, ^100 full auto, ^left/top/right/bottom signed inward edge percentages (±12)'},
 '&':{counts:[1,2],test:a=>[0,1].includes(a[0])&&(a.length===1||(a[0]===1&&a[1]>=10&&a[1]<=95)),description:'Enclosure fit: &0 rectangular, &1 contour-aware (default), &1/80 maximum infix percentage'},
 '&&':{counts:[1,2,3],test:isMeldArgs,description:'Outline meld: &&0 off; &&1 contacts; &&1/start/end selected contacts; &&2/corner or &&2/contact/corner; &&3/start/end manual clockwise arc. Prefix mode with > (above), < (below), or * (any) to override contact layer filter'},
 '#':{counts:[1],test:a=>a[0]>=20&&a[0]<=150,description:'Pen weight (% of original source; #100 original, #68 default)'},
 '|':{counts:[1],test:a=>a[0]>=0&&a[0]<=100,description:'Frame body roundness (|0 original, |74 default, |100 strongest)'},
 '\\':{counts:[1],test:a=>a[0]>=0&&a[0]<=100,description:'Incoming enclosure span (0 off, 100 fills the preceding lane or explicit group; default 100)'},
 '$':{counts:[1,2],test:a=>a.every(v=>v>=0&&v<=300),description:'Frame envelope: $0 intrinsic size; $92/120 default minimum / multi-infix cross extent'}
};
export const inset=(a:number[]):Insets=>a.length===4?[a[0],a[1],a[2],a[3]]:a.length===2?[a[1],a[0],a[1],a[0]]:[a[0],a[0],a[0],a[0]];
export function defaults(profile:GeometryProfile=BUILTIN_DEFAULTS):Options{return {phonetic:false,arrangement:0,weight:1,scale:[1,1],rotate:0,fit:0,translate:[0,0],align:[0,0],gap:profile.gap,margin:[0,0,0,0],layer:0,overflow:0}}
export function validate(mod:Modifier):string|undefined {
 const def=COMMANDS[mod.command];
 if(!def.counts.includes(mod.args.length)||mod.args.some(n=>!Number.isFinite(n)||Math.abs(n)>10000)||def.test&&!def.test(mod.args))return 'Invalid argument(s) for '+mod.command.toUpperCase()+' ('+def.description+').';
}
export function options(node:Node,diagnostics:Diagnostic[],profile:GeometryProfile=BUILTIN_DEFAULTS):Options {
 const o=defaults(profile);const seen=new Set<string>();
 for(const m of node.modifiers){
  const c=m.command,a=m.args,n=a[0];const invalid=validate(m);
  if(invalid){diagnostics.push({severity:'error',message:invalid,span:m.span});continue}
  const key=c==='h'||c==='v'?'direction':c;
  if(seen.has(key))diagnostics.push({severity:'warning',message:'Repeated '+key+'; last value used.',span:m.span});
  seen.add(key);
  switch(c){
   case 'h':case 'v':o.direction=c;break;
   case 'x':o.phonetic=a.length===0;o.variant=n;break;
   case 'd':o.arrangement=n;break;case 'q':o.weight=n;break;case '%':o.aspect=n/a[1];break;
   case '*':o.scale=[n/100,(a[1]??n)/100];break;case 'r':o.rotate=n;break;case '~':o.reflect=n;break;
   case 'f':o.fit=n;break;case 'c':o.orientation={index:a.length===2?n:0,angle:a.at(-1)!};break;
   case '@':o.translate=[n,a[1]];break;case '=':o.align=[n,a[1]];break;
   case '+':o.gap=n;o.gapExplicit=true;break;case '++':o.padding=inset(a);break;case '+++':o.margin=inset(a);break;
   case 'z':o.layer=n;o.layerExplicit=true;break;case 'y':o.overflow=n;break;case 'b':o.attach=[n,a[1]];break;
   case '&&':o.meld=meldFromArgs(a,m.meldLayer);break;
   case '&':o.enclosureFit=n===1;o.infixLimit=a.length===2?a[1]/100:undefined;break;
   case '$':o.frameEnvelope=[n,a[1]??n];break;
   case '#':o.pen={weight:n/100,explicit:true};break;
   case '|':o.roundness=n/100;break;
   case '\\':o.laneSpan=n/100;break;
   case '^':if(a.length===1){o.deformation=n/100;o.warp=undefined}else{o.warp=[a[0]/100,a[1]/100,a[2]/100,a[3]/100];o.deformation=0}break;
  }
 }
 return o;
}
