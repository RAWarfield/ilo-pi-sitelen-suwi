import {bindProfileControls} from './profile-controls.js';
import {profileKey,type DefaultProfile} from './default-profile.js';
import {createGalleryInputs,type GalleryExample,type GalleryInputs} from './gallery-inputs.js';
import type {GalleryRequest,GalleryResult} from './gallery-worker.js';
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const status=el('status'),list=el('examples'),all=el<HTMLButtonElement>('copy-all'),filter=el<HTMLInputElement>('structure-only'),baselineToggle=el<HTMLInputElement>('show-baseline'),search=el<HTMLInputElement>('find-example');
const resetAll=el<HTMLButtonElement>('reset-all-examples'),count=el('example-change-count'),download=el<HTMLAnchorElement>('download-inputs');
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,className?:string):HTMLElementTagNameMap[K]=>{
 const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(className)x.className=className;return x;
};
const clipboard=async(value:string,button:HTMLButtonElement)=>{
 const original=button.textContent;try{await navigator.clipboard.writeText(value)}
 catch{const input=make('textarea');input.value=value;document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok){button.textContent='Copy failed';setTimeout(()=>button.textContent=original,1200);return}}
 button.textContent='Copied';setTimeout(()=>button.textContent=original,1200);
};
interface Card {card:HTMLElement;source:HTMLTextAreaElement;reset:HTMLButtonElement;image:HTMLDivElement;original:HTMLDivElement;originalFigure:HTMLElement;size:HTMLElement;originalSize:HTMLElement;example:GalleryExample;requested?:string;rendered?:string;error?:boolean}
const cards:Card[]=[];
let generation=0,timer=0,worker:Worker|undefined,inputs:GalleryInputs|undefined,downloadUrl:string|undefined;
const inputFor=(e:GalleryExample)=>inputs?.value(e.id)??(filter.checked?e.structural:e.input);
function updateInput(c:Card){
 const notation=inputFor(c.example);
 if(c.source.value!==notation)c.source.value=notation; // don't disturb the typing caret
 c.reset.disabled=!inputs?.changed(c.example.id);
}
function updateExport(){
 if(!inputs)return;
 count.textContent=inputs.count()+' of '+cards.length+' changed from default in this mode'+(inputs.saved?'':' · browser storage unavailable');
 resetAll.disabled=!inputs.count();
 const url=URL.createObjectURL(new Blob([inputs.all()+'\n'],{type:'text/plain;charset=utf-8'}));
 if(downloadUrl)URL.revokeObjectURL(downloadUrl);
 downloadUrl=url;download.href=url;download.download=inputs.mode==='structural'?'gallery-structural.txt':'gallery-examples.txt';
}
function syncInputs(){for(const c of cards)updateInput(c);updateExport();applySearch()}
function add(example:GalleryExample){
 const card=make('article'),title=make('h2');card.dataset.id=example.id;
 title.append(make('span',example.id,'number'),document.createTextNode(example.sentence));
 const pair=make('div',undefined,'pair'),ref=make('figure'),out=make('figure'),originalFigure=make('figure',undefined,'original');
 const referenceUrl='https://jonathangabel.com/images/t47_tokipona/tokisona/tokisona'+example.id+'_l.jpg';
 const link=make('a','Gabel');link.href=referenceUrl;link.target='_blank';link.rel='noopener';
 const rc=make('figcaption');rc.append(link);ref.append(rc);
 const refBox=make('div',undefined,'image-box'),im=make('img');im.src='assets/gabel-reference/'+example.id+'.jpg';im.alt='Original Gabel drawing: '+example.sentence;im.loading='lazy';refBox.append(im);ref.append(refBox);
 const original=make('div',undefined,'image-box'),originalSize=make('small','','size-label');originalFigure.append(make('figcaption','Default Settings'),original,originalSize);
 const image=make('div',undefined,'image-box'),size=make('small','','size-label');out.append(make('figcaption','Editor Settings'),image,size);
 pair.append(ref,originalFigure,out);
 const source=make('textarea',undefined,'source'),actions=make('div',undefined,'card-actions'),copy=make('button','Copy input'),reset=make('button','Reset');
 source.value=inputFor(example);source.rows=2;source.spellcheck=false;source.autocomplete='off';source.setAttribute('autocapitalize','off');source.setAttribute('aria-label','Example '+example.id+' notation');
 copy.type=reset.type='button';reset.title='Restore this example to its original input in this mode';reset.setAttribute('aria-label','Reset example '+example.id);
 const c:Card={card,source,reset,image,original,originalFigure,size,originalSize,example};
 source.addEventListener('input',()=>{
  inputs?.set(example.id,source.value);updateInput(c);updateExport();applySearch();schedule(controls.profile,140,example.id);
 });
 source.addEventListener('blur',applySearch);
 reset.addEventListener('click',()=>{
  inputs?.reset(example.id);updateInput(c);updateExport();applySearch();schedule(controls.profile,0,example.id);
 });
 copy.addEventListener('click',()=>clipboard(inputFor(example),copy));
 actions.append(copy,reset);card.append(title,pair,source,actions);list.append(card);
 cards.push(c);updateInput(c);
}
function picture(target:HTMLElement,svg:string,alt:string,size:HTMLElement){
 const dims=svg.match(/^<svg[^>]* width="([^"]+)" height="([^"]+)"/);
 size.textContent=dims?Math.round(Number(dims[1]))+' × '+Math.round(Number(dims[2]))+' SVG units':'';
 const im=make('img');im.alt=alt;
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
 const release=()=>URL.revokeObjectURL(url);im.addEventListener('load',release,{once:true});im.addEventListener('error',release,{once:true});
 im.src=url;target.replaceChildren(im);
}
function showResult(target:HTMLElement,svg:string|undefined,error:string|undefined,alt:string,size:HTMLElement){
 if(svg)picture(target,svg,alt,size);
 else{size.textContent='';target.replaceChildren(make('span',error??'Render failed','loading'))}
}
function applySearch(){
 const q=search.value.trim().toLowerCase();
 for(const c of cards)if(c.source!==document.activeElement)c.card.hidden=!!q&&!c.example.id.includes(q)&&!c.example.sentence.toLowerCase().includes(q)&&!inputFor(c.example).toLowerCase().includes(q);
}
function updateRenderStatus(){
 const finished=cards.filter(c=>c.rendered===c.requested&&c.requested!==undefined),errors=finished.filter(c=>c.error).length;
 status.textContent=finished.length+' / '+cards.length+' rendered'+(errors?' · '+errors+' render error'+(errors===1?'':'s'):'');
}
/** A render is current only for its exact input, profile and baseline mode.
 * Debouncing and generations discard stale worker results while completed
 * unaffected cards remain visible and are not rendered again. */
function schedule(profile:DefaultProfile,delay=140,priority?:string){
 if(!worker)return;
 window.clearTimeout(timer);
 const current=++generation,profileId=profileKey(profile),baseline=baselineToggle.checked;
 list.classList.toggle('with-baseline',baseline);
 const pending=cards.filter(c=>{
  c.requested=JSON.stringify([inputFor(c.example),profileId,baseline]);
  c.originalFigure.hidden=!baseline;
  const needs=c.rendered!==c.requested;
  c.card.classList.toggle('pending',needs);
  if(needs){
   delete c.card.dataset.rendered;
   if(!c.image.childNodes.length)c.image.append(make('span','Rendering…','loading'));
   if(baseline&&!c.original.childNodes.length)c.original.append(make('span','Rendering…','loading'));
  }else c.card.dataset.rendered=String(!c.error);
  return needs;
 });
 updateRenderStatus();
 const dispatch=()=>{
  if(current!==generation||!worker)return;
  const score=(c:Card)=>c.example.id===priority?-1:c.card.hidden?Number.MAX_SAFE_INTEGER:Math.abs(c.card.getBoundingClientRect().top);
  pending.sort((a,b)=>score(a)-score(b));
  worker.postMessage({generation:current,jobs:pending.map(c=>({id:c.example.id,notation:inputFor(c.example)})),profile,baseline} satisfies GalleryRequest);
 };
 // An empty request cancels any superseded work even if no cards need repaint.
 if(!pending.length)dispatch();else timer=window.setTimeout(dispatch,delay);
}
const controls=bindProfileControls(el('settings'),p=>schedule(p));
filter.addEventListener('change',()=>{inputs?.setMode(filter.checked?'structural':'input');syncInputs();schedule(controls.profile,0)});
baselineToggle.addEventListener('change',()=>schedule(controls.profile,0));
search.addEventListener('input',()=>{applySearch();if(cards.some(c=>c.rendered!==c.requested))schedule(controls.profile,0)});
resetAll.addEventListener('click',()=>{inputs?.resetAll();syncInputs();schedule(controls.profile,0)});
async function start(){
 try{
  const examples=await fetch('assets/gallery-examples.json').then(r=>{if(!r.ok)throw Error('Examples: '+r.status);return r.json() as Promise<GalleryExample[]>});
  let storage:Storage|undefined;try{storage=localStorage}catch{}
  inputs=createGalleryInputs(examples,storage);
  filter.checked=inputs.mode==='structural';
  examples.forEach(add);syncInputs();all.disabled=false;all.addEventListener('click',()=>{if(inputs)void clipboard(inputs.all(),all)});
  worker=new Worker(new URL('./gallery-worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data:r}:MessageEvent<GalleryResult>)=>{
   if(r.generation!==generation)return;
   const c=cards.find(x=>x.example.id===r.id);if(!c)return;
   c.card.classList.remove('pending');
   showResult(c.image,r.svg,r.error,'Editor Settings SVG: '+c.example.sentence,c.size);
   if(baselineToggle.checked)showResult(c.original,r.baseline,r.baselineError,'Default Settings SVG: '+c.example.sentence,c.originalSize);
   c.rendered=c.requested;c.error=!!r.error||!!r.baselineError||!r.svg||baselineToggle.checked&&!r.baseline;
   c.card.dataset.rendered=String(!c.error);updateRenderStatus();
  };
  worker.onerror=e=>{status.textContent='Gallery renderer error: '+e.message};
  schedule(controls.profile,0);
 }catch(e){status.textContent='Gallery error: '+e}
}
void start();
