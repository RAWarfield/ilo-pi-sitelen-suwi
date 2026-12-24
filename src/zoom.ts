/** Zoom controls operate on view state only; SVG file geometry is unaffected. */
export function bindZoom(viewport:HTMLElement,output:HTMLElement,range:HTMLInputElement,minus:HTMLElement,plus:HTMLElement,reset:HTMLElement,fit:HTMLElement){
 let w=200,h=200,z=100;
 const set=(n:number)=>{z=Math.round(Math.max(25,Math.min(300,n)));range.value=String(z);output.style.setProperty('--zoom',String(z/100));reset.textContent=z+'%'};
 range.addEventListener('input',()=>set(Number(range.value)));minus.addEventListener('click',()=>set(z-10));plus.addEventListener('click',()=>set(z+10));reset.addEventListener('click',()=>set(100));fit.addEventListener('click',()=>set(Math.min((viewport.clientWidth-48)/w,(viewport.clientHeight-48)/h)*100));
 set(100);
 return {dimensions:(width:number,height:number)=>{w=width;h=height;output.style.setProperty('--canvas-width',w+'px');output.style.setProperty('--canvas-height',h+'px')}};
}
