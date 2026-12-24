import type {Asset,Content,GlyphResolver,Node,Options,Report} from './contracts.js';
import {assetContent,invisible,placeholder} from './artwork.js';
import {orientableComponent} from './head-components.js';
/** Glyph selection only. Phonetic layout is supplied through a composition port. */
export function represent(node:Node,o:Options,glyphs:GlyphResolver,phonetic:(assets:Asset[])=>Content,report:Report):Content{
 const art=(a:Asset)=>{if(o.orientation&&!orientableComponent(a,o.orientation.index))report(node,'No orientable component '+o.orientation.index+' for '+a.id+'.','warning');return assetContent(a,o.pen,o.meld,o.orientation)};
 if(node.kind==='spacer')return invisible;
 if(node.kind==='punctuation'){
  const a=glyphs.punctuation(node.value!,o.variant??0);if(a)return art(a);
  report(node,'No punctuation variant for '+node.value+'.');return placeholder(node.value!);
 }
 if(o.phonetic){
  const syllables=glyphs.syllables(node.value!);
  if(syllables?.length)return syllables.length===1?art(syllables[0]):phonetic(syllables);
  report(node,'Cannot syllabify '+node.value+' using the available glyphs.');return placeholder(node.value!);
 }
 const a=glyphs.word(node.value!,o.variant??0);
 if(a)return art(a);
 report(node,'No word glyph for '+node.value+(o.variant!==undefined?' X'+o.variant:'' )+'.');return placeholder(node.value!);
}
