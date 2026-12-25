import type {Command,Modifier,Node,Direction} from './contracts.js';
import {parse} from './parser.js';
import {validate} from './command-registry.js';
import type {DefaultProfile} from './default-profile.js';

export type CommandScope='general'|'containers'|'punctuation';
export const COMMAND_SCOPES:readonly CommandScope[]=['general','containers','punctuation'];
export type CommandDefaults=Readonly<Partial<Record<CommandScope,string>>>;
const shared:Command[]=['q','%','*','r','~','f','@','@@','g','=','++','+++','z','y','^','&&','#'];
export const SCOPE_COMMANDS:Readonly<Record<CommandScope,readonly Command[]>>={
 general:['h','v','d',...shared,'+','b'],
 containers:['d',...shared,'+','b','&','|','\\','$'],
 punctuation:[...shared,'+']
};
export const scopeKey=(c:Command)=>c==='h'||c==='v'?'direction':c;
/** Convert even very small finite JS numbers to the notation's decimal
 * spelling (scientific notation is not part of the command grammar). */
function num(n:number):string{
 const raw=String(n);if(!/e/i.test(raw))return raw.replace('.',';');
 const [mantissa,exponent]=raw.toLowerCase().split('e'),negative=mantissa.startsWith('-'),body=negative?mantissa.slice(1):mantissa;
 const [whole,fraction='']=body.split('.'),digits=whole+fraction,position=whole.length+Number(exponent);
 const decimal=position<=0?'0;'+('0'.repeat(-position))+digits:position>=digits.length?digits+'0'.repeat(position-digits.length):digits.slice(0,position)+';'+digits.slice(position);
 return (negative?'-':'')+decimal;
}
export function commandText(m:Modifier):string{
 const layer=m.meldLayer===undefined?'':m.meldLayer===1?'>':m.meldLayer===-1?'<':'*';
 return m.command.toUpperCase()+layer+m.args.map(num).join('/');
}
const memo=new Map<string,readonly Modifier[]>();
export function readCommands(scope:CommandScope,raw:string):readonly Modifier[]{
 const compact=raw.replace(/\s/g,'');if(!compact)return [];
 const cacheKey=scope+'\0'+compact,cached=memo.get(cacheKey);if(cached)return cached;
 const result=parse('_'+compact),node=result.nodes[0];
 if(result.diagnostics.length||result.nodes.length!==1||node?.kind!=='spacer'||node.span.end!==compact.length+1)throw Error('Enter only commands and parameters, without glyphs.');
 const seen=new Set<string>();
 for(const m of node.modifiers){
  if(!SCOPE_COMMANDS[scope].includes(m.command))throw Error(m.command.toUpperCase()+' is not a default for this section.');
  const key=scopeKey(m.command);if(seen.has(key))throw Error('Repeated '+m.command.toUpperCase()+'.');seen.add(key);
  const error=validate(m);if(error)throw Error(error);
 }
 const sorted=node.modifiers.sort((a,b)=>SCOPE_COMMANDS[scope].indexOf(a.command)-SCOPE_COMMANDS[scope].indexOf(b.command));
 if(memo.size>300)memo.clear();memo.set(cacheKey,sorted);return sorted;
}
export function normalizeCommandDefaults(raw:unknown):CommandDefaults{
 if(raw===undefined)return Object.freeze({});
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Expected a command-defaults object.');
 const out:Partial<Record<CommandScope,string>>={};
 for(const scope of COMMAND_SCOPES){const v=(raw as Record<string,unknown>)[scope];if(v===undefined||v==='')continue;if(typeof v!=='string')throw Error('Expected a command string for '+scope+'.');// Migrate only serialized settings from the short-lived K spelling.
  // The editor and the command-string input do not accept K as notation.
  const s=readCommands(scope,v.replace(/k(?=[01](?![0-9;/]))/gi,'G')).map(commandText).join('');if(s)out[scope]=s;}
 return Object.freeze(out);
}
export function configured(profile:DefaultProfile,scope:CommandScope):readonly Modifier[]{
 return readCommands(scope,profile.commandDefaults?.[scope]??'');
}
const scopeOnly=new Set<Command>(['h','v','d','b','+']);
const actualGlyph=(n:Node)=>n.kind==='word'||n.kind==='container'||n.kind==='cartouche'||n.kind==='capsule'||n.kind==='punctuation';
export function initialDirection(profile:DefaultProfile):Direction{
 return configured(profile,'general').find(m=>m.command==='h'||m.command==='v')?.command==='h'?'h':'v';
}
export function scopeDefaults(profile:DefaultProfile,count:number):Modifier[]{
 return configured(profile,'general').filter(m=>m.command==='d'||m.command==='+'||m.command==='b'&&count===2);
}
export const mergeModifiers=(base:readonly Modifier[],explicit:readonly Modifier[]):Modifier[]=>{
 const overridden=new Set(explicit.map(m=>scopeKey(m.command)));
 return [...base.filter(m=>!overridden.has(scopeKey(m.command))),...explicit];
};
/** Category settings replace the general command of the same kind. A
 * group's transforms are not applied a second time to its children. */
export function defaultModifiers(node:Node,profile:DefaultProfile,category?:CommandScope):readonly Modifier[]{
 const scoped=category??(node.kind==='container'||node.kind==='cartouche'||node.kind==='capsule'?'containers':node.kind==='punctuation'?'punctuation':'general');
 const global=configured(profile,'general'),specific=scoped==='general'?[]:configured(profile,scoped);
 const merged=mergeModifiers(global,specific);
 const group=node.kind==='group'||node.kind==='container'||node.kind==='cartouche'||node.kind==='capsule';
 return merged.filter(m=>{
  if(m.command==='h'||m.command==='v')return false;
  if(m.command==='b')return group&&node.children.length===2;
  if(m.command==='d')return group;
  if(m.command==='+')return group||scoped==='punctuation';
  if(m.command==='@@'||m.command==='g')return actualGlyph(node)||node.kind==='group'||node.kind==='spacer';
  return actualGlyph(node)&&!scopeOnly.has(m.command);
 });
}
