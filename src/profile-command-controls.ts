import type {Command,Modifier,MeldLayer} from './contracts.js';
import type {DefaultProfile} from './default-profile.js';
import {commandText,scopeKey,SCOPE_COMMANDS,type CommandScope} from './command-profile.js';
import {displayedCommands,displayedString,updateCommandString,updateCommandValue} from './profile-command-values.js';
import {REFERENCE_ENTRIES} from './notation-reference.js';
import {validate} from './command-registry.js';

type Choice={value:number;label:string};
type Field={name:string;min:number;max:number;step:number;initial:number;choices?:Choice[]};
type Form={label:string;fields:Field[];prefix?:number[];contact?:boolean};
const number=(name:string,min:number,max:number,step:number,initial:number):Field=>({name,min,max,step,initial});
const select=(name:string,labels:string[],initial=0):Field=>({name,min:0,max:labels.length-1,step:1,initial,choices:labels.map((label,value)=>({label,value}))});
const choose=(name:string,values:Choice[],initial:number):Field=>({name,min:Math.min(...values.map(v=>v.value)),max:Math.max(...values.map(v=>v.value)),step:1,initial,choices:values});
const angle=(n:string)=>number(n,-360,360,1,0),percent=(n:string,value=100)=>number(n,1,250,1,value);
const distance=(n:string,value=0)=>number(n,-100,100,1,value);
const form=(label:string,fields:Field[],prefix?:number[],contact=false):Form=>({label,fields,prefix,contact});
const corners=[45,135,225,315].map((value,i)=>({value,label:['Top right','Bottom right','Bottom left','Top left'][i]+' ('+value+'°)'}));
const forms:Partial<Record<Command,Form[]>>={
 d:[form('Arrangement',[select('Mode',['Cursor','Clockwise','Overlay','Free'])])],
 q:[form('Weight',[number('Weight',.1,3,.05,1)])],
 '%':[form('Width / height',[number('Width',.1,4,.05,1),number('Height',.1,4,.05,1)])],
 '*':[form('Uniform',[percent('Scale (%)')]),form('Independent axes',[percent('Width (%)'),percent('Height (%)')])],
 r:[form('Rotation',[angle('Degrees')])],
 '~':[form('Reflection',[select('Axis',['Left/right','Top/bottom','Both'])])],
 f:[form('Fit',[select('Mode',['Stretch','Contain','Cover','Natural size','Fit width','Fit height'])])],
 '@':[form('Translation',[distance('X'),distance('Y')])],
 '@@':[form('Off',[],[0]),form('On',[],[1])],
 g:[form('Directional contact',[],[0]),form('Explicit docking',[],[1])],
 '=':[form('Alignment',[choose('X',[{value:-1,label:'Left'},{value:0,label:'Center'},{value:1,label:'Right'}],0),choose('Y',[{value:-1,label:'Top'},{value:0,label:'Center'},{value:1,label:'Bottom'}],0)])],
 '+':[form('Fixed gap',[distance('Gap')])],
 '++':[form('All sides',[distance('Padding')]),form('Horizontal / vertical',[distance('Horizontal'),distance('Vertical')]),form('Four sides',['Top','Right','Bottom','Left'].map(n=>distance(n)))],
 '+++':[form('All sides',[distance('Margin')]),form('Horizontal / vertical',[distance('Horizontal'),distance('Vertical')]),form('Four sides',['Top','Right','Bottom','Left'].map(n=>distance(n)))],
 z:[form('Layer',[number('Z',-5,5,1,0)])],
 y:[form('Overflow',[select('Mode',['Allow overflow','Clip to slot','Mask with previous glyph'])])],
 b:[form('Anchors',[angle('First bearing'),angle('Second bearing')])],
 '^':[form('Automatic strength',[number('Strength (%)',0,100,1,50)]),form('Explicit edges',['Left','Top','Right','Bottom'].map(n=>number(n+' (%)',-12,12,.5,0)))],
 '&':[form('Rectangular',[],[0]),form('Contour-aware',[],[1]),form('Limit infix',[number('Maximum (%)',1,100,1,90)],[1])],
 '&&':[form('Off',[],[0],true),form('Contact to contact',[],[1],true),form('Selected contacts',[angle('Start'),angle('End')],[1],true),form('Contact to corner',[choose('Corner',corners,315)],[2],true),form('Selected contact to corner',[angle('Contact'),choose('Corner',corners,315)],[2],true),form('Manual arc',[angle('Start'),angle('End')],[3])],
 '#':[form('Pen weight',[number('Weight (%)',20,150,1,68)])],
 '|':[form('Roundness',[number('Roundness (%)',0,100,1,74)])],
 '\\':[form('Span',[number('Span (%)',0,100,1,100)])],
 '$':[form('Uniform extent',[number('Minimum',0,300,1,92)]),form('Minimum / cross extent',[number('Minimum',0,300,1,92),number('Multi-infix cross extent',0,300,1,120)])]
};
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const option=(label:string,value:string)=>{const e=make('option',label);e.value=value;return e};
const mod=(command:Command,args:number[],meldLayer?:MeldLayer):Modifier=>({command,args,span:{start:0,end:0},...(meldLayer===undefined?{}:{meldLayer})});
function matches(f:Form,m:Modifier){const prefix=f.prefix??[];return m.args.length===prefix.length+f.fields.length&&prefix.every((v,i)=>v===m.args[i])}
/** A command string and parameter controls share one validated profile
 * snapshot. Text is committed on change or Enter, controls update live.
 * Optional forms remain inherited until selected, not silent zero overrides. */
export function bindCommandSection(host:HTMLElement,scope:CommandScope,get:()=>DefaultProfile,replace:(p:DefaultProfile)=>void,error:(message:string)=>void):()=>void{
 const caption=scope==='general'?'General':scope==='containers'?'Containers':'Punctuation';
 const title=make('label',caption+' command string','command-string-label');title.htmlFor='command-string-'+scope;
 const string=make('textarea',undefined,'command-string');string.id=title.htmlFor;string.rows=3;string.spellcheck=false;string.placeholder='Enter commands and their parameters';string.setAttribute('aria-label',caption+' command defaults');
 const help=make('small','Paste contiguous notation commands, then press Enter or leave the field. Pasted strings apply immediately. Explicit notation overrides the defaults. '+(scope==='general'?'Unset controls use their normal automatic behavior.':'Unset properties inherit General settings.'));host.append(title,string,help);
 const commit=()=>{try{replace(updateCommandString(get(),scope,string.value));string.removeAttribute('aria-invalid')}catch(e){string.setAttribute('aria-invalid','true');error(String(e instanceof Error?e.message:e))}};
 string.addEventListener('change',commit);string.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();string.blur()}});string.addEventListener('input',()=>string.removeAttribute('aria-invalid'));string.addEventListener('paste',()=>setTimeout(commit,0));
 const syncers:Array<(p:DefaultProfile)=>void>=[];
 for(const command of SCOPE_COMMANDS[scope]){
  if(command==='v')continue;
  const key=scopeKey(command),reference=REFERENCE_ENTRIES.find(r=>r.symbol===command.toUpperCase());
  const row=make('div',undefined,'setting command-setting'),heading=make('div',undefined,'setting-heading');
  const label=make('label',command==='h'?'H / V · Initial cursor':command.toUpperCase()+' · '+(reference?.effect??command));label.htmlFor='cmd-'+scope+'-'+key;
  const reset=make('button','Reset','reset-setting');reset.type='button';reset.setAttribute('aria-label','Reset '+caption+' '+command.toUpperCase());heading.append(label,reset);row.append(heading);
  const selectBox=make('select',undefined,'setting-choice');selectBox.id=label.htmlFor;const params=make('div',undefined,'command-parameters');row.append(selectBox,params);host.append(row);
  const apply=(m?:Modifier)=>{try{if(m){const e=validate(m);if(e)throw Error(e)}replace(updateCommandValue(get(),scope,key,m))}catch(e){error(e instanceof Error?e.message:String(e))}};
  reset.addEventListener('click',()=>apply());
  if(command==='h'){
   selectBox.append(option('Vertical (V)','v'),option('Horizontal (H)','h'));selectBox.addEventListener('change',()=>apply(mod(selectBox.value as Command,[])));
   syncers.push(p=>{const cur=displayedCommands(p,scope).find(m=>scopeKey(m.command)===key);selectBox.value=cur?.command??'v';reset.disabled=selectBox.value==='v'});continue;
  }
  const variants=forms[command];if(!variants)continue;
  selectBox.append(option(scope==='general'?'Automatic / unset':'Inherit general','-1'),...variants.map((f,i)=>option(f.label,String(i))));
  let index=-2,values:number[]=[],layer:MeldLayer|undefined,controls:Array<{write:(n:number)=>void}>=[],filter:HTMLSelectElement|undefined;
  function fire(){const f=variants![index];if(f)apply(mod(command,[...(f.prefix??[]),...values],f.contact?layer:undefined))}
  function rebuild(next:number,initial:number[],initialLayer?:MeldLayer){
   index=next;values=initial;layer=initialLayer;params.replaceChildren();controls=[];filter=undefined;if(next<0)return;
   const f=variants![next];
   for(const [i,field] of f.fields.entries()){
    const id=label.htmlFor+'-'+i,name=make('label',field.name,'parameter-name');name.htmlFor=id;params.append(name);
    if(field.choices){
     const box=make('select',undefined,'setting-choice');box.id=id;box.append(...field.choices.map(c=>option(c.label,String(c.value))));box.addEventListener('change',()=>{values[i]=Number(box.value);fire()});params.append(box);controls.push({write:n=>{box.value=String(n)}});continue;
    }
    const pair=make('div',undefined,'setting-values'),range=make('input'),box=make('input');
    range.type='range';range.min=String(field.min);range.max=String(field.max);range.step=String(field.step);range.setAttribute('aria-label',caption+' '+command.toUpperCase()+' '+field.name+' slider');
    box.type='number';box.id=id;box.step='any';range.addEventListener('input',()=>{values[i]=range.valueAsNumber;fire()});box.addEventListener('change',()=>{values[i]=box.valueAsNumber;fire()});box.addEventListener('keydown',e=>{if(e.key==='Enter')box.blur()});
    pair.append(range,box);params.append(pair);controls.push({write:n=>{box.value=String(n);range.value=String(Math.max(field.min,Math.min(field.max,n)))}});
   }
   if(f.contact){
    const n=make('label','Contact layers','parameter-name');filter=make('select',undefined,'setting-choice');filter.id=label.htmlFor+'-layer';n.htmlFor=filter.id;
    filter.append(option('Inherit contact filter',''),option('Any layer','0'),option('Above only','1'),option('Below only','-1'));filter.addEventListener('change',()=>{layer=filter!.value===''?undefined:Number(filter!.value) as MeldLayer;fire()});params.append(n,filter);
   }
  }
  selectBox.addEventListener('change',()=>{const next=Number(selectBox.value);if(next<0){apply();return}const f=variants[next];rebuild(next,f.fields.map(field=>field.initial),layer);fire()});
  syncers.push(p=>{
   let current=displayedCommands(p,scope).find(m=>m.command===command);
   if(current?.command==='@@'&&!current.args.length)current=mod('@@',[1]);
   const next=current?variants.findIndex(f=>matches(f,current!)):-1;
   const nextValues=current&&next>=0?current.args.slice(variants[next].prefix?.length??0):[];
   if(next!==index)rebuild(next,nextValues,current?.meldLayer);else{values=nextValues;layer=current?.meldLayer}
   selectBox.value=String(next);
   controls.forEach((c,i)=>c.write(values[i]));if(filter)filter.value=layer===undefined?'':String(layer);
   reset.disabled=!current;
  });
 }
 return ()=>{
  const p=get();string.value=displayedString(p,scope);string.removeAttribute('aria-invalid');
  for(const sync of syncers)sync(p);
 };
}
