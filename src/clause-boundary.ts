import type {Block} from './contracts.js';
/** Bare root-level la separates a preceding clause; its full-width band
 * uses the same placement port as sentence punctuation. Enclosed la and
 * isolated la are still their ordinary authored glyphs. */
export function isClauseSeparator(b:Block):boolean{return b.source.kind==='word'&&b.source.value==='la'&&!b.options.phonetic}
export function isTerminalMark(b:Block):boolean{return b.source.kind==='punctuation'&&'.?!'.includes(b.source.value!)}
export function splitClauses(blocks:Block[]):Block[][]{
 const result:Block[][]=[];let current:Block[]=[];
 for(const b of blocks){
  // A romanization comma immediately after la is orthographic; the
  // clause separator already supplies the visible punctuation.
  if(!current.length&&b.source.kind==='punctuation'&&b.source.value===','&&result.length&&isClauseSeparator(result.at(-1)!.at(-1)!))continue;
  const hadBody=current.length>0;current.push(b);
  if(isTerminalMark(b)||(hadBody&&isClauseSeparator(b))){result.push(current);current=[]}
 }
 if(current.length)result.push(current);
 return result;
}
