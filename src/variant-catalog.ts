import type {Asset,Catalog,GlyphResolver} from './contracts.js';
export type VariantScope='word'|'enclosure'|'cartouche'|'punctuation';
export interface VariantItem {index:number;scope:VariantScope;asset:Asset;syntax:string}
export interface VariantGroup {name:string;label:string;items:readonly VariantItem[]}
const punctuation:Readonly<Record<string,string>>={'.':'point','?':'question','!':'exclamation',',':'comma',':':'colon'};
const punctuationNames=new Set(Object.values(punctuation));
/** Read-only inventory of actual X lookups. No separate indexing table;
 * the same resolver determines what X selects in a composition. */
export function variantGroups(catalog:Catalog,resolver:GlyphResolver):VariantGroup[]{
 const words=Object.keys(catalog['word-glyphs']??{}),containerNames=Object.keys(catalog.containers??{}).map(k=>k.split('-')[0]);
 const names=[...new Set([...words,...containerNames.filter(n=>n!=='cartouche'&&!punctuationNames.has(n))])].sort((a,b)=>a.localeCompare(b));
 const groups:VariantGroup[]=[];
 const frames=(name:string,scope:VariantScope):VariantItem[]=>resolver.variants(name).flatMap((_,index)=>{
  const asset=resolver.container(name,index);
  return asset?[{index,scope,asset,syntax:scope==='cartouche'?'<...>X'+index:name+'X'+index+'[...]'}]:[];
 });
 for(const name of names){
  const item:VariantItem[]=[];
  const bare=resolver.word(name,0);if(bare)item.push({index:0,scope:'word',asset:bare,syntax:name+'X0'});
  item.push(...frames(name,'enclosure'));
  if(item.length)groups.push({name,label:name,items:item});
 }
 const cartouches=frames('cartouche','cartouche');if(cartouches.length)groups.push({name:'cartouche',label:'Cartouche',items:cartouches});
 for(const [symbol,label] of Object.entries(punctuation)){
  const items=[0,1].flatMap(index=>{const asset=resolver.punctuation(symbol,index);return asset?[{index,scope:'punctuation' as const,asset,syntax:symbol+'X'+index}]:[]});
  if(items.length)groups.push({name:label,label:symbol+'  '+label,items});
 }
 return groups;
}
/** A neutral thumbnail of an original, unmodified source vector. Quantity
 * and X indices come from the resolver; no renderer settings affect thumbnails. */
export function variantSvg(asset:Asset):string{
 const [x,y,w,h]=asset.viewBox;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet">${asset.markup}</svg>`;
}
