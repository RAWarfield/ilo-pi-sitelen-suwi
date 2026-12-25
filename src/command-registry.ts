import type {Command,Modifier} from './contracts.js';
import {isMeldArgs} from './meld-policy.js';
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
 '@':{counts:[2],description:'Translation'},'@@':{counts:[0,1],test:a=>!a.length||[0,1].includes(a[0]),description:'Snap the following cursor to this translation (@@ or @@1 on; @@0 off)'},g:{counts:[1],test:a=>[0,1].includes(a[0]),description:'Explicit docking: G1 enables contour optimization, G0 uses directional contact'},'=':{counts:[2],test:a=>a.every(v=>[-1,0,1].includes(v)),description:'Alignment'},
 '+':{counts:[1],description:'Fixed child gap (overrides docking)'},'++':{counts:[1,2,4],description:'Padding'},'+++':{counts:[1,2,4],description:'Margin'},
 z:{counts:[1],test:a=>Number.isInteger(a[0]),description:'Override paint layer'},
 y:{counts:[1],test:a=>[0,1,2].includes(a[0]),description:'Overflow'},
 b:{counts:[2],description:'Attachment anchors'},
 '^':{counts:[1,4],test:a=>a.length===1?a[0]>=0&&a[0]<=100:a.every(n=>Math.abs(n)<=12),description:'Deformation: ^0 rigid, ^100 full auto, ^left/top/right/bottom signed inward edge percentages (±12)'},
 '&':{counts:[1,2],test:a=>[0,1].includes(a[0])&&(a.length===1||(a[0]===1&&a[1]>0&&a[1]<=100)),description:'Enclosure fit: &0 rectangular, &1 contour-aware (default), &1/80 maximum infix percentage'},
 '&&':{counts:[1,2,3],test:isMeldArgs,description:'Outline meld: &&0 off; &&1 contacts; &&1/start/end selected contacts; &&2/corner or &&2/contact/corner; &&3/start/end manual clockwise arc. Prefix mode with > (above), < (below), or * (any) to override contact layer filter'},
 '#':{counts:[1],test:a=>a[0]>0,description:'Pen weight (% of original source; #100 original, #68 default)'},
 '|':{counts:[1],test:a=>a[0]>=0&&a[0]<=100,description:'Frame body roundness (|0 original, |74 default, |100 strongest)'},
 '\\':{counts:[1],test:a=>a[0]>=0&&a[0]<=100,description:'Incoming enclosure span (0 off, 100 fills the preceding lane or explicit group; default 100)'},
 '$':{counts:[1,2],test:a=>a.every(v=>v>=0),description:'Frame envelope: $0 intrinsic size; $92/120 default minimum / multi-infix cross extent'}
};
export function validate(mod:Modifier):string|undefined {
 const def=COMMANDS[mod.command];
 if(!def.counts.includes(mod.args.length)||mod.args.some(n=>!Number.isFinite(n)||Math.abs(n)>10000)||def.test&&!def.test(mod.args))return 'Invalid argument(s) for '+mod.command.toUpperCase()+' ('+def.description+').';
}
