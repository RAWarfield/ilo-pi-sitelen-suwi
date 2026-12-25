import type {Command,Modifier,MeldLayer} from './contracts.js';
import {BUILTIN_DEFAULTS,validateProfile,type DefaultProfile,type SettingKey} from './default-profile.js';
import {commandText,configured,mergeModifiers,readCommands,scopeKey,SCOPE_COMMANDS,type CommandScope} from './command-profile.js';

const make=(command:Command,args:number[],meldLayer?:MeldLayer):Modifier=>({command,args,span:{start:0,end:0},...(meldLayer===undefined?{}:{meldLayer})});
const tidy=(x:number)=>Number(x.toPrecision(15));
/** Existing numeric profile keys remain the source of truth for the
 * compatible built-in defaults. The command UI/string is a view of them,
 * not a second competing value. Old exports work without migration. */
const legacyKeys:Record<CommandScope,Partial<Record<Command,readonly SettingKey[]>>>={
 general:{'#':['penWeight'],'^':['deformation'],'&&':['meldMode','meldLayer','meldCorner','meldStart','meldEnd']},
 containers:{'&':['infixMax'],'|':['roundness'],'\\':['spanStrength'],'$':['frameMin','frameMultiCross']},
 punctuation:{}
};
export const COMMAND_CONTROL_KEYS=new Set<SettingKey>(Object.values(legacyKeys).flatMap(o=>Object.values(o).flat() as SettingKey[]));
function legacyValues(p:DefaultProfile,s:CommandScope):Modifier[]{
 if(s==='general'){
  const meld=p.meldMode===2?[2,p.meldCorner]:p.meldMode===3?[3,p.meldStart,p.meldEnd]:[p.meldMode];
  return [make('v',[]),make('@@',[0]),make('g',[0]),make('#',[tidy(p.penWeight*100)]),make('^',[tidy(p.deformation*100)]),make('&&',meld,p.meldLayer as MeldLayer)];
 }
 if(s==='containers')return [make('&',[1,tidy(p.infixMax*100)]),make('|',[tidy(p.roundness*100)]),make('\\',[tidy(p.spanStrength*100)]),make('$',[p.frameMin,p.frameMultiCross])];
 return [];
}
export function displayedCommands(p:DefaultProfile,s:CommandScope):readonly Modifier[]{
 return mergeModifiers(legacyValues(p,s),configured(p,s)).sort((a,b)=>SCOPE_COMMANDS[s].indexOf(a.command)-SCOPE_COMMANDS[s].indexOf(b.command));
}
export const displayedString=(p:DefaultProfile,s:CommandScope)=>displayedCommands(p,s).map(commandText).join('');
function resetLegacy(p:Record<string,unknown>,scope:CommandScope,c?:Command){
 for(const [k,keys] of Object.entries(legacyKeys[scope]))if(!c||c===k)for(const key of keys)p[key]=BUILTIN_DEFAULTS[key];
}
function storeLegacy(p:Record<string,unknown>,scope:CommandScope,m:Modifier):boolean{
 const [a,b,c]=m.args;
 if(scope==='general'){
  if(m.command==='v'||(m.command==='@@'||m.command==='g')&&a===0)return true;
  if(m.command==='#'){p.penWeight=a/100;return true}
  if(m.command==='^'&&m.args.length===1){p.deformation=a/100;return true}
  if(m.command==='&&'){
   p.meldMode=a;if(m.meldLayer!==undefined)p.meldLayer=m.meldLayer;
   if(a===2)p.meldCorner=((m.args.at(-1)!%360)+360)%360;
   if(a===3){p.meldStart=b;p.meldEnd=c}
   return !(a===1&&m.args.length===3||a===2&&m.args.length===3);
  }
 }
 if(scope==='containers'){
  if(m.command==='&'&&a===1){p.infixMax=b===undefined?BUILTIN_DEFAULTS.infixMax:b/100;return true}
  if(m.command==='|'){p.roundness=a/100;return true}
  if(m.command==='\\'){p.spanStrength=a/100;return true}
  if(m.command==='$'){p.frameMin=a;p.frameMultiCross=b??a;return true}
 }
 return false;
}
/** Paste replaces this scope's command settings; policies and the other
 * scopes are preserved. Omitting a mapped command restores its baseline. */
export function updateCommandString(profile:DefaultProfile,scope:CommandScope,text:string):DefaultProfile{
 const modifiers=readCommands(scope,text),draft:Record<string,unknown>={...profile};
 resetLegacy(draft,scope);
 const retained=modifiers.filter(m=>!storeLegacy(draft,scope,m));
 draft.commandDefaults={...profile.commandDefaults,[scope]:retained.map(commandText).join('')};
 return validateProfile(draft);
}
/** Individual slider/box updates preserve inactive parameters in the
 * legacy numeric profile, unlike a full string replacement. */
export function updateCommandValue(profile:DefaultProfile,scope:CommandScope,key:string,value?:Modifier):DefaultProfile{
 const draft:Record<string,unknown>={...profile},current=configured(profile,scope).filter(m=>scopeKey(m.command)!==key);
 if(value){if(!storeLegacy(draft,scope,value))current.push(value)}
 else if(key!=='direction')resetLegacy(draft,scope,key as Command);
 draft.commandDefaults={...profile.commandDefaults,[scope]:current.map(commandText).join('')};
 return validateProfile(draft);
}
