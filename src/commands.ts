import {BUILTIN_DEFAULTS,type GeometryProfile} from './default-profile.js';
import {meldFromArgs} from './meld-policy.js';
import type {Diagnostic, Insets, Node, Options} from './contracts.js';
export {COMMANDS,validate} from './command-registry.js';
import {validate} from './command-registry.js';
export const inset=(a:number[]):Insets=>a.length===4?[a[0],a[1],a[2],a[3]]:a.length===2?[a[1],a[0],a[1],a[0]]:[a[0],a[0],a[0],a[0]];
export function defaults(profile:GeometryProfile=BUILTIN_DEFAULTS):Options{return {phonetic:false,arrangement:0,weight:1,scale:[1,1],rotate:0,fit:0,translate:[0,0],align:[0,0],gap:profile.gap,margin:[0,0,0,0],layer:0,overflow:0}}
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
   case '@':o.translate=[n,a[1]];break;case '@@':o.cursorSnap=a.length===0||n===1;break;case 'g':o.docking=n===1;break;case '=':o.align=[n,a[1]];break;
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
