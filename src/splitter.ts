/** UI component has no editor or renderer dependency. */
export function bindSplitter(workspace:HTMLElement,divider:HTMLElement){
 let split=45;let active=false;
 const vertical=()=>matchMedia('(max-width: 700px)').matches;
 const apply=(size:number)=>{split=Math.min(80,Math.max(20,size));workspace.style.setProperty('--split',split+'%');divider.setAttribute('aria-valuenow',String(Math.round(split)));divider.setAttribute('aria-orientation',vertical()?'horizontal':'vertical')};
 divider.addEventListener('pointerdown',e=>{active=true;divider.setPointerCapture(e.pointerId);divider.classList.add('dragging');e.preventDefault()});
 divider.addEventListener('pointermove',e=>{if(!active)return;const r=workspace.getBoundingClientRect();apply(vertical()?(e.clientY-r.top)/r.height*100:(e.clientX-r.left)/r.width*100)});
 const stop=()=>{active=false;divider.classList.remove('dragging')};
 divider.addEventListener('pointerup',stop);divider.addEventListener('pointercancel',stop);divider.addEventListener('lostpointercapture',stop);
 divider.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(e.key)){apply(e.key==='Home'?20:e.key==='End'?80:split+(['ArrowLeft','ArrowUp'].includes(e.key)?-2:2));e.preventDefault()}});
 window.addEventListener('resize',()=>apply(split));apply(split);
}
