import {BUILTIN_DEFAULTS,flatSettings,validateProfile,type DefaultProfile,type SettingKey} from './default-profile.js';
import {readProfile,saveProfile} from './profile-storage.js';
import {bindCommandSection} from './profile-command-controls.js';
import {COMMAND_CONTROL_KEYS} from './profile-command-values.js';
import {COMMAND_SCOPES,configured,type CommandScope} from './command-profile.js';
/** Pure profile state is separate from the renderer. Controls emit complete
 * validated snapshots; neither editor nor gallery can mutate engine defaults. */
export function bindProfileControls(host:HTMLElement,onChange:(profile:DefaultProfile)=>void){
 let profile=readProfile();
 const status=document.getElementById('profile-status')!;
 const commandSyncs:Array<()=>void>=[];
 const fields=new Map<SettingKey,{write:(value:number)=>void;reset:HTMLButtonElement}>();
 const make=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string)=>{
  const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;
 };
 function sync(){
  for(const [k,f] of fields){
   f.write(profile[k]);f.reset.disabled=profile[k]===BUILTIN_DEFAULTS[k];
  }
  for(const syncCommands of commandSyncs)syncCommands();
  const n=flatSettings.filter(s=>profile[s.key]!==BUILTIN_DEFAULTS[s.key]).length+COMMAND_SCOPES.reduce((sum,scope)=>sum+configured(profile,scope).length,0);
  status.textContent=n?n+' changed from Default Settings':'Using Default Settings';
 }
 function replace(next:DefaultProfile){
  profile=next;sync();
  if(!saveProfile(profile))status.textContent+=' · storage unavailable';
  onChange(profile);
 }
 function numericControls(section:HTMLElement,settings:typeof flatSettings){
  for(const s of settings){
   const row=make('div',undefined,'setting'),heading=make('div',undefined,'setting-heading');
   const label=make('label',s.label);label.htmlFor='setting-'+s.key;
   const reset=make('button','Reset','reset-setting');reset.type='button';reset.title='Restore '+s.label+' to '+(s.choices?.find(c=>c.value===BUILTIN_DEFAULTS[s.key])?.label??BUILTIN_DEFAULTS[s.key]);reset.setAttribute('aria-label',reset.title);
   heading.append(label,reset);row.append(heading);
   const help=make('small',s.help+' Default: '+(s.choices?.find(c=>c.value===BUILTIN_DEFAULTS[s.key])?.label??BUILTIN_DEFAULTS[s.key]));help.id='hint-'+s.key;
   const update=(value:number,input?:HTMLInputElement)=>{
    try{replace(validateProfile({...profile,[s.key]:value}))}
    catch(e){
     const message=e instanceof Error?e.message:String(e);
     if(input){input.setAttribute('aria-invalid','true');input.setCustomValidity(message)}
     status.textContent=message+' Previous setting retained.';
    }
   };
   reset.addEventListener('click',()=>update(BUILTIN_DEFAULTS[s.key]));
   if(s.choices){
    const select=make('select',undefined,'setting-choice');
    select.id='setting-'+s.key;select.setAttribute('aria-describedby',help.id);
    for(const c of s.choices){const option=make('option',c.label);option.value=String(c.value);select.append(option)}
    select.addEventListener('change',()=>update(Number(select.value)));
    row.append(select,help);fields.set(s.key,{write:value=>{select.value=String(value)},reset});
   }else{
    const controls=make('div',undefined,'setting-values'),range=make('input'),number=make('input');
    range.type='range';number.type='number';range.id='range-'+s.key;range.setAttribute('aria-label',s.label+' slider');number.id='setting-'+s.key;
    range.min=String(s.min);range.max=String(s.max);range.step=String(s.step);
    number.step='any';
    for(const input of [range,number])input.setAttribute('aria-describedby',help.id);
    range.addEventListener('input',()=>update(range.valueAsNumber));
    number.addEventListener('input',()=>{number.removeAttribute('aria-invalid');number.setCustomValidity('')});
    number.addEventListener('change',()=>update(number.valueAsNumber,number));
    number.addEventListener('keydown',e=>{if(e.key==='Enter')number.blur()});
    controls.append(range,number);row.append(controls,help);fields.set(s.key,{write:value=>{
     number.value=String(value);number.removeAttribute('aria-invalid');number.setCustomValidity('');
     // The slider is only the preferred quick-adjustment range; assigning
     // an out-of-range value to it must not feed a clamped value back.
     range.value=String(Math.max(s.min,Math.min(s.max,value)));
    },reset});
   }
   section.append(row);
  }
 }

 const category=(label:string,scope:CommandScope,open=false)=>{
  const section=make('details',undefined,'setting-group command-group');section.open=open;section.append(make('summary',label));
  commandSyncs.push(bindCommandSection(section,scope,()=>profile,replace,message=>{status.textContent=message+' Previous setting retained.'}));
  host.append(section);return section;
 };
 category('General command defaults','general',true);
 const containers=category('Container settings','containers');
 const punctuation=category('Punctuation settings','punctuation');
 const policies=make('details',undefined,'setting-group');policies.append(make('summary','Layout policies'),make('p','Directional contact is the default. Search ranges, overlap targets and collision penalties apply only when G1 docking is requested.','setting-subheading'));host.append(policies);
 const containerKeys=new Set<SettingKey>(['spanMinRatio','spanMaxRatio','horizontalAspect','verticalAspect','eAspect','spanCrossRatio','spanCrossMax','infixClearance','infixDistortion']);
 const bandKeys=new Set<SettingKey>(['bandWidth','periodHeight','clauseHeight','bandOverlap','bandTuck','bandLayerBias']);
 const remaining=flatSettings.filter(s=>!COMMAND_CONTROL_KEYS.has(s.key));
 containers.append(make('h3','Container layout policies','setting-subheading'));numericControls(containers,remaining.filter(s=>containerKeys.has(s.key)));
 punctuation.append(make('h3','Punctuation layout policies','setting-subheading'));numericControls(punctuation,remaining.filter(s=>bandKeys.has(s.key)));
 numericControls(policies,remaining.filter(s=>!containerKeys.has(s.key)&&!bandKeys.has(s.key)));
 document.getElementById('reset-profile')!.addEventListener('click',()=>replace(BUILTIN_DEFAULTS));
 document.getElementById('save-profile')!.addEventListener('click',()=>{
  const a=make('a'),url=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)+'\n'],{type:'application/json'}));a.href=url;a.download='sitelen-defaults.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const file=document.getElementById('import-profile') as HTMLInputElement;
 file.addEventListener('change',async()=>{
  try{if(file.files?.[0])replace(validateProfile(JSON.parse(await file.files[0].text())))}
  catch(e){status.textContent='Import failed: '+String(e)}
  finally{file.value=''}
 });
 sync();return {get profile(){return profile}};
}
