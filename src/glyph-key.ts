import type {Asset} from './contracts.js';
/** Asset IDs can repeat (word and syllable); bind definitions to source artwork. */
export function glyphKey(asset:Asset):string{
 let h=2166136261;
 for(let i=0;i<asset.markup.length;i++)h=Math.imul(h^asset.markup.charCodeAt(i),16777619)>>>0;
 return asset.id+'|'+h;
}
