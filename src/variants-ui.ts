import type {Catalog,GlyphResolver} from './contracts.js';
import {variantGroups,variantSvg,type VariantGroup} from './variant-catalog.js';
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,content?:string)=>{
 const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;
};
const scopeLabels={word:'Word',enclosure:'Enclosure',cartouche:'Cartouche',punctuation:'Punctuation'} as const;
/** Variant artwork and filtering are independent of the text editor. Cards
 * are populated once when the dialog is opened, not on each live render. */
export function bindVariants(dialog:HTMLDialogElement,trigger:HTMLButtonElement,close:HTMLButtonElement,search:HTMLInputElement,host:HTMLElement,status:HTMLElement){
 let groups:VariantGroup[]|undefined,loaded=false;
 const cards:{group:VariantGroup;card:HTMLElement}[]=[];
 function filter(){
  const q=search.value.trim().toLowerCase();let items=0,visible=0;
  for(const {group,card} of cards){
   const match=!q||group.name.toLowerCase().includes(q)||group.label.toLowerCase().includes(q)||group.items.some(v=>v.syntax.toLowerCase().includes(q)||v.scope.includes(q));
   card.hidden=!match;if(match){items+=group.items.length;visible++}
  }
  status.textContent=visible?items+' glyph '+(items===1?'form':'forms')+' · '+visible+' '+(visible===1?'group':'groups'):'No matching glyphs';
 }
 function render(){
  if(loaded||!groups)return;loaded=true;
  const fragment=document.createDocumentFragment();
  for(const group of groups){
   const card=make('section','variant-group');card.dataset.name=group.name;if(group.items.length>1)card.classList.add('multiple');
   const heading=make('h3','variant-title',group.label),items=make('div','variant-items');
   for(const item of group.items){
    const f=make('figure','variant-figure');f.dataset.x=String(item.index);f.dataset.scope=item.scope;
    const img=make('img','variant-image');img.loading='eager';img.decoding='async';img.alt=group.label+' '+scopeLabels[item.scope]+' X'+item.index;
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(variantSvg(item.asset));
    const caption=make('figcaption','variant-caption');caption.append(make('code',undefined,'X'+item.index),make('span','variant-kind',scopeLabels[item.scope]));
    f.title=item.syntax;f.append(img,caption);items.append(f);
   }
   card.append(heading,items);fragment.append(card);cards.push({group,card});
  }
  host.replaceChildren(fragment);filter();
 }
 trigger.addEventListener('click',()=>{dialog.showModal();render();search.focus()});
 close.addEventListener('click',()=>dialog.close());
 search.addEventListener('input',filter);
 return {
  load(catalog:Catalog,resolver:GlyphResolver){groups=variantGroups(catalog,resolver);if(dialog.open)render()},
  fail(){status.textContent='Glyph catalog unavailable'}
 };
}
