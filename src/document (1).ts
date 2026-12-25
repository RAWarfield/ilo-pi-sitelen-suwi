import {BUILTIN_DEFAULTS,type DefaultProfile} from './default-profile.js';
import type {Block,Content,Direction,Drawing,Paint} from './contracts.js';
import {rect,union} from './geometry.js';
import {splitClauses,isClauseSeparator} from './clause-boundary.js';
import {bandBehind} from './paint-layer.js';
import {punctuationFit} from './punctuation-fit.js';
/** Document policy: source lines become separate, independently-sized columns.
 * A sentence closes with a punctuation band; additional sentences on the same
 * line stack vertically. Never center a sentence or column inside its peers.
 */
export function documentContent(lines:Block[][],group:(blocks:Block[],initial:Direction)=>Content,profile:DefaultProfile=BUILTIN_DEFAULTS):Paint{
 const columns=lines.filter(line=>line.length).map(blocks=>{
  const sentences=splitClauses(blocks);
  let cursor:Direction='v';
  const laid=sentences.map(bs=>{
   const last=bs.at(-1)!;const hasPunct=(last.source.kind==='punctuation'||isClauseSeparator(last))&&bs.length>1;
   const main=group(hasPunct?bs.slice(0,-1):bs,cursor);
   // Punctuation bands do not reset the root cursor state for the same line.
   for(const b of bs)cursor=b.options.direction??cursor;
   const mainPaint=main.draw(rect(0,0,main.natural.w,main.natural.h));
   const band=hasPunct?punctuationFit(mainPaint,main.natural,last,profile):undefined;
   const bandRect=band?.slot,bandExtent=band?.extent??bandRect;
   return {natural:{w:Math.max(main.natural.w,bandExtent?bandExtent.x+bandExtent.w:0),h:bandExtent?Math.max(main.natural.h,bandExtent.y+bandExtent.h):main.natural.h},draw:(x:number,y:number)=>{
    const a=x===0&&y===0?mainPaint:main.draw(rect(x,y,main.natural.w,main.natural.h));
    if(!band||!bandRect)return a;
    const p=last.paint(rect(x+bandRect.x,y+bandRect.y,bandRect.w,bandRect.h),band.warp,{rotateInSlot:true});
    return {drawing:{kind:'group',children:[a.drawing,p.drawing],...(bandBehind(last.options,profile)?{paintOrder:[1,0]}:{})} as Drawing,bounds:union([a.bounds,p.bounds])};
   }};

  });
  return {w:Math.max(...laid.map(s=>s.natural.w)),draw:(x:number)=>{
    let y=0;const paints=laid.map(s=>{const a=s.draw(x,y);y+=s.natural.h+profile.sentenceGap;return a});
    return {drawing:{kind:'group',children:paints.map(p=>p.drawing)} as Drawing,bounds:union(paints.map(p=>p.bounds))};
  }};
 });
 let x=0;const paints=columns.map(col=>{const a=col.draw(x);x+=col.w+profile.columnGap;return a});
 return {drawing:{kind:'group',children:paints.map(p=>p.drawing)},bounds:union(paints.map(p=>p.bounds))};
}
