import {REFERENCE_ENTRIES} from './notation-reference.js';
const create=<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,content?:string)=>{
 const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;
};
/** Owns only Notation dialog state; it cannot edit the composition. */
export function bindNotation(dialog:HTMLDialogElement,trigger:HTMLButtonElement,close:HTMLButtonElement,body:HTMLTableSectionElement){
 REFERENCE_ENTRIES.forEach((entry,i)=>{
  const row=create('tr','notation-row');
  const cmd=create('th','command-symbol');cmd.scope='row';
  const code=create('code',undefined,entry.symbol);cmd.append(code);
  const effect=create('td','command-effect',entry.effect);
  if(entry.status)effect.append(create('span','command-status',entry.status==='disabled'?'Disabled':'Not available'));
  const control=create('td','command-control'),button=create('button','command-expand');button.type='button';
  button.setAttribute('aria-label','Expand '+entry.effect);button.setAttribute('aria-expanded','false');
  const detailsId='command-details-'+i;button.setAttribute('aria-controls',detailsId);
  button.append(create('span','disclosure-chevron'));control.append(button);row.append(cmd,effect,control);
  const detail=create('tr','notation-detail');detail.id=detailsId;detail.hidden=true;
  const cell=create('td');cell.colSpan=3;
  const panel=create('div','command-panel');
  for(const description of entry.description)panel.append(create('p',undefined,description));

  const diagrams=create('div','command-diagrams');
  for(const d of entry.diagrams){
   const fig=create('figure','command-diagram'),image=create('div','diagram-art');
   image.innerHTML=d.svg;const caption=create('figcaption');caption.append(create('code',undefined,d.label));fig.append(image,caption);diagrams.append(fig);
  }
  panel.append(diagrams);cell.append(panel);detail.append(cell);
  const toggle=()=>{
   detail.hidden=!detail.hidden;button.setAttribute('aria-expanded',String(!detail.hidden));
   button.setAttribute('aria-label',(detail.hidden?'Expand ':'Collapse ')+entry.effect);
   row.classList.toggle('expanded',!detail.hidden);
  };
  button.addEventListener('click',toggle);
  row.addEventListener('click',e=>{if(e.target!==button&&!button.contains(e.target as Node))toggle()});
  body.append(row,detail);
 });
 trigger.addEventListener('click',()=>dialog.showModal());
 close.addEventListener('click',()=>dialog.close());
}
