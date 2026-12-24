/** Browser-local sentence overrides. Original references remain immutable;
 * each mode has its own sparse map of edited inputs. This module has no DOM
 * or rendering dependencies and can be used with an injected storage port. */
export interface GalleryExample {id:string;sentence:string;input:string;structural:string}
export type InputMode='structural'|'input';
export const EXAMPLE_INPUTS_KEY='sitelen-editor:gallery-inputs:v1';
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
type Overrides=Record<InputMode,Record<string,string>>;
export function createGalleryInputs(examples:readonly GalleryExample[],storage?:StoragePort){
 const originals=new Map(examples.map(e=>[e.id,e]));
 const overrides:Overrides={structural:Object.create(null),input:Object.create(null)};
 let mode:InputMode='structural',saved=!!storage;
 try{
  const raw=storage?.getItem(EXAMPLE_INPUTS_KEY);
  if(raw){
   const data=JSON.parse(raw);
   if(data&&typeof data==='object'){
    if(data.mode==='input')mode='input';
    for(const m of ['structural','input'] as const)for(const e of examples){
     const value=data.overrides?.[m]?.[e.id];
     if(typeof value==='string'&&value!==e[m])overrides[m][e.id]=value;
    }
   }
  }
 }catch{/* Corrupt or unavailable storage must not prevent editing. */}
 const original=(id:string,m:InputMode)=>originals.get(id)?.[m];
 const value=(id:string,m=mode)=>overrides[m][id]??original(id,m)??'';
 const changed=(id:string,m=mode)=>Object.hasOwn(overrides[m],id);
 const save=()=>{
  try{if(storage){storage.setItem(EXAMPLE_INPUTS_KEY,JSON.stringify({mode,overrides}));saved=true}else saved=false}
  catch{saved=false}
 };
 return {
  get mode(){return mode}, get saved(){return saved},
  value,changed,
  count:(m=mode)=>Object.keys(overrides[m]).length,
  all:(m=mode)=>examples.map(e=>value(e.id,m)).join('\n'),
  setMode(next:InputMode){if(next!==mode){mode=next;save()}},
  set(id:string,next:string){
   if(!originals.has(id))return;
   if(next===original(id,mode))delete overrides[mode][id];
   else overrides[mode][id]=next;
   save();
  },
  reset(id:string){if(changed(id)){delete overrides[mode][id];save()}},
  resetAll(){if(Object.keys(overrides[mode]).length){overrides[mode]=Object.create(null);save()}}
 };
}
export type GalleryInputs=ReturnType<typeof createGalleryInputs>;
