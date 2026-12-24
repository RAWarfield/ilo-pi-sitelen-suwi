import {readProfile} from './profile-storage.js';
import {PROFILE_KEY} from './default-profile.js';
import {SVG_MARGIN} from './canvas.js';
import type {GlyphResolver,Diagnostic} from './contracts.js';
import {compile} from './engine.js';
import {loadCatalog} from './catalog-loader.js';
import {createResolver} from './glyphs.js';
import {bindNotation} from './reference-ui.js';
import {bindVariants} from './variants-ui.js';
import {bindSplitter} from './splitter.js';
import {bindZoom} from './zoom.js';
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const source=el<HTMLTextAreaElement>('source'),output=el('output'),status=el('status'),diagnostics=el('diagnostics'),download=el<HTMLButtonElement>('download'),dialog=el<HTMLDialogElement>('help');
bindSplitter(el('workspace'),el('divider'));
const zoom=bindZoom(el('viewport'),output,el('zoom'),el('zoom-out'),el('zoom-in'),el('zoom-reset'),el('zoom-fit'));
let resolver:GlyphResolver|undefined,latestSvg='',raf=0,profile=readProfile();
window.addEventListener('storage',e=>{if(e.key===PROFILE_KEY){profile=readProfile();update()}});
const storageKey='sitelen-editor:source:v1';
try{const stored=localStorage.getItem(storageKey);if(stored!==null)source.value=stored}catch{}
const exampleText=new URLSearchParams(location.search).get('text');
if(exampleText!==null)source.value=exampleText;
function showDiagnostics(ds:Diagnostic[]){
 diagnostics.replaceChildren();diagnostics.hidden=!ds.length;
 for(const d of ds){
  const item=document.createElement('button');item.type='button';item.className=d.severity;
  const line=source.value.slice(0,d.span.start).split('\n').length;
  item.textContent=(d.severity==='error'?'Error':'Warning')+' · line '+line+': '+d.message;
  item.addEventListener('click',()=>{source.focus();source.setSelectionRange(d.span.start,d.span.end)});
  diagnostics.append(item);
 }
}
function update(){
 if(!resolver)return;
 try{
  const compiled=compile(source.value,resolver,profile);latestSvg=compiled.svg;
  output.innerHTML=compiled.svg;
  zoom.dimensions(compiled.canvasBounds.w+2*SVG_MARGIN,compiled.canvasBounds.h+2*SVG_MARGIN);
  showDiagnostics(compiled.diagnostics);
  const errors=compiled.diagnostics.filter(d=>d.severity==='error').length,warnings=compiled.diagnostics.length-errors;
  status.textContent=errors||warnings?[errors&&errors+' error'+(errors===1?'':'s'),warnings&&warnings+' warning'+(warnings===1?'':'s')].filter(Boolean).join(' · '):'Live';
  download.disabled=!!errors||!source.value.trim();
 }catch(e){status.textContent='Render failed';showDiagnostics([{severity:'error',message:String(e),span:{start:0,end:source.value.length}}]);download.disabled=true}
}
source.addEventListener('input',()=>{try{localStorage.setItem(storageKey,source.value)}catch{}cancelAnimationFrame(raf);raf=requestAnimationFrame(update)});
download.addEventListener('click',()=>{if(!latestSvg||download.disabled)return;const url=URL.createObjectURL(new Blob([latestSvg],{type:'image/svg+xml'})),a=document.createElement('a');a.href=url;a.download='sitelen-sitelen.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
bindNotation(dialog,el('reference'),el('close-help'),el('commands'));
const variants=bindVariants(el('variant-help'),el('variant-reference'),el('close-variants'),el('variant-search'),el('variant-list'),el('variant-status'));
loadCatalog().then(catalog=>{
 resolver=createResolver(catalog);variants.load(catalog,resolver);update();
}).catch(e=>{variants.fail();status.textContent='Glyph load error';showDiagnostics([{severity:'error',message:String(e),span:{start:0,end:0}}])});
