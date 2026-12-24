import type {Affine,Drawing,Rect} from './contracts.js';
import {identity,multiply} from './affine.js';
import type {MeldPaints} from './meld.js';
import {paintChildren} from './paint-sequence.js';
import {SVG_MARGIN} from './canvas.js';
import {renderCapsule,strokePreservingArtwork} from './ink.js';
/** Pure serialization; only trusted vendored asset fragments are accepted. */
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const n=(x:number)=>Number.isFinite(x)?String(Math.round(x*10000)/10000):'0';
const boxAttrs=(b:Rect)=>`x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}"`;
export function renderSvg(drawing:Drawing,bounds:Rect,melds?:MeldPaints):string{
 let serial=0,meldSerial=0;const defs:string[]=[];
 function draw(d:Drawing,parent:Affine=identity,asMask=false):string{
  switch(d.kind){
   case 'asset':{const cut=asMask?undefined:melds?.get(d);return `<svg ${boxAttrs(d.box)} viewBox="${d.asset.viewBox.map(n).join(' ')}" preserveAspectRatio="none" overflow="visible" data-glyph="${esc(d.asset.id)}"${d.asset.component?' data-component-part="'+d.asset.component.role+'"':''}${cut?' data-meld="'+cut.mode+'"':''}${d.warp?' data-warp="'+d.warp.join(' ')+'"':''}${d.frameStyle?' data-roundness="'+n(d.frameStyle.strength)+'"':''}>${strokePreservingArtwork(d.asset,d.box,parent,d.warp,d.pen,d.frameStyle,cut?.outlineCuts,cut?'meld-'+meldSerial++:undefined)}</svg>`;}
   case 'capsule':{const cut=asMask?undefined:melds?.get(d),art=renderCapsule(d.box,parent,d.pen,cut?.capsuleStroke);return cut?'<g data-meld="'+cut.mode+'">'+art+'</g>':art;}
   case 'placeholder':return `<g><rect ${boxAttrs(d.box)} rx="4" fill="none" stroke="#b54a42" stroke-dasharray="5 3"/><text x="${n(d.box.x+d.box.w/2)}" y="${n(d.box.y+d.box.h/2)}" text-anchor="middle" dominant-baseline="middle" font-size="${n(Math.min(14,d.box.w/Math.max(4,d.label.length))*1.4)}" fill="#b54a42">${esc(d.label)}</text></g>`;
   case 'group':{
    const current=d.matrix?multiply(parent,d.matrix):parent;
    let attrib=d.transform?' transform="'+esc(d.transform)+'"':'';
    if(d.clip){const id='clip-'+serial++;defs.push(`<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><rect ${boxAttrs(d.clip)}/></clipPath>`);attrib+=' clip-path="url(#'+id+')"'}
    if(d.mask){const id='mask-'+serial++;const shape=draw(d.mask,current,true);defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="${n(bounds.x-100)}" y="${n(bounds.y-100)}" width="${n(bounds.w+200)}" height="${n(bounds.h+200)}" mask-type="alpha">${shape}</mask>`);attrib+=' mask="url(#'+id+')"'}
    return '<g'+attrib+'>'+paintChildren(d).map(child=>draw(child,current,asMask)).join('')+'</g>';
   }
  }
 }
 const body=draw(drawing),m=SVG_MARGIN;const width=bounds.w+m*2,height=bounds.h+m*2;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="${[bounds.x-m,bounds.y-m,width,height].map(n).join(' ')}" role="img" aria-label="Sitelen sitelen composition"><defs>${defs.join('')}</defs>${body}</svg>`;
}
