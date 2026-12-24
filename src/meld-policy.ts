import type {MeldLayer,MeldSpec} from './contracts.js';
import type {DefaultProfile} from './default-profile.js';
export const corners=[45,135,225,315] as const;
const angle=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=360;
export const normAngle=(a:number)=>((a%360)+360)%360;
const corner=(n:number)=>angle(n)&&corners.some(c=>c===normAngle(n));
export function isMeldArgs(a:number[]):boolean{
 const [mode,p,q]=a;
 return mode===0?a.length===1:
  mode===1?a.length===1||a.length===3&&angle(p)&&angle(q):
  mode===2?a.length===2&&corner(p)||a.length===3&&angle(p)&&corner(q):
  mode===3?a.length===3&&angle(p)&&angle(q):false;
}
export function meldFromArgs(a:number[],layer?:MeldLayer):MeldSpec{
 const [mode,p,q]=a;
 const filter=layer===undefined?{}:{layer};
 switch(mode){
  case 1:return {mode:1,...filter,...(a.length===3?{contacts:[p,q] as [number,number]}:{})};
  case 2:return a.length===2?{mode:2,corner:normAngle(p),...filter}:{mode:2,corner:normAngle(q),contact:p,...filter};
  case 3:return {mode:3,start:p,end:q};
  default:return {mode:0};
 }
}
export function defaultMeld(p:DefaultProfile):MeldSpec|undefined{
 switch(p.meldMode){
  case 1:return {mode:1};
  case 2:return {mode:2,corner:p.meldCorner};
  case 3:return {mode:3,start:p.meldStart,end:p.meldEnd};
  default:return undefined;
 }
}
