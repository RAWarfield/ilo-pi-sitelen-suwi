import type {Asset,GlyphResolver} from './contracts.js';
/** Selection is a pure catalog lookup. The same word and X index always
 * identify the same artwork, independently of its contents and allocation. */
export function selectPremadeFrame(glyphs:GlyphResolver,name:string,index=0):Asset|undefined{
 return glyphs.container(name,index);
}
