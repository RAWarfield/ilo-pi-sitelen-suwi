/** Presentation preference only; independent of renderer and layout profiles. */
export type Theme='day'|'night';
export const THEME_KEY='sitelen-editor:theme:v1';
export const parseTheme=(value:string|null):Theme=>value==='night'?'night':'day';
export const toggleTheme=(theme:Theme):Theme=>theme==='night'?'day':'night';

interface ThemeRoot {dataset:DOMStringMap}
type ThemeStore=Pick<Storage,'getItem'|'setItem'>;
interface ThemeButton {setAttribute(name:string,value:string):void;addEventListener(type:'click',fn:()=>void):void}
export function bindTheme(root:ThemeRoot,buttons:readonly ThemeButton[],storage:ThemeStore|undefined,listen:(fn:(event:{key:string|null;newValue:string|null})=>void)=>void){
 let theme:Theme='day';
 try{theme=parseTheme(storage?.getItem(THEME_KEY)??null)}catch{}
 function set(next:Theme){
  theme=next;root.dataset.theme=theme;
  for(const b of buttons)b.setAttribute('aria-pressed',String(theme==='night'));
 }
 function change(){set(toggleTheme(theme));try{storage?.setItem(THEME_KEY,theme)}catch{}}
 set(theme);for(const b of buttons)b.addEventListener('click',change);
 listen(e=>{if(e.key===THEME_KEY||e.key===null)set(parseTheme(e.newValue))});
 return {get theme(){return theme}};
}
if(typeof document!=='undefined'){
 let storage:Storage|undefined;try{storage=window.localStorage}catch{}
 bindTheme(document.documentElement,Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]')),storage,fn=>window.addEventListener('storage',fn));
}
