import type {Diagnostic, MeldLayer, Modifier, Node, ParseResult} from './contracts.js';
import {commandAt,wordAt} from './notation-symbols.js';
import {FRAME_TRANSFORMS} from './frame-scope.js';
/** Syntax only: no glyph data or positions. Recovery preserves valid siblings while typing. */
export function parse(text:string):ParseResult{
 const diagnostics:Diagnostic[]=[];let i=0;let count=0;
 const issue=(message:string,start:number,end=i)=>diagnostics.push({severity:'error',message,span:{start,end:Math.max(start+1,end)}});
 const skip=()=>{while(i<text.length&&/\s/.test(text[i]))i++};
 function modifiers():Modifier[]{
  const out:Modifier[]=[];
  while(i<text.length){
   const cmd=commandAt(text,i);if(!cmd)break;
   const start=i;i+=cmd.length;
   // A filter prefix belongs to the meld itself, never to Z or scale.
   let meldLayer:MeldLayer|undefined;
   if(cmd==='&&'&&/^[<>*]\d/.test(text.slice(i))){meldLayer=text[i]==='>'?1:text[i]==='<'?-1:0;i++}
   const args:number[]=[];
   const readNumber=()=>{const m=/^-?\d+(?:;\d+)?/.exec(text.slice(i));if(!m)return false;i+=m[0].length;args.push(Number(m[0].replace(';','.')));return true};
   if(readNumber())while(text[i]==='/'){i++;if(!readNumber()){issue('Expected a number after /.',i);break}}
   out.push({command:cmd,args,span:{start,end:i},...(meldLayer!==undefined?{meldLayer}:{})});
  }
  return out;
 }
 function list(close?:string,depth=0):Node[]{
  const nodes:Node[]=[];
  while(i<text.length){
   // Preserve physical line breaks at document scope; nested whitespace remains formatting.
   if(depth===0){
    while(i<text.length&&/[^\S\r\n]/.test(text[i]))i++;
    if(text[i]==='\r'||text[i]==='\n'){
     const start=i++;if(text[start]==='\r'&&text[i]==='\n')i++;
     nodes.push({kind:'linebreak',children:[],modifiers:[],span:{start,end:i}});continue;
    }
   }else skip();
   if(i>=text.length)break;if(close&&text[i]===close){i++;return nodes}
   if(++count>2000){issue('Composition is limited to 2,000 blocks.',i);i=text.length;break}
   const start=i, c=text[i];let kind:Node['kind']|undefined,value:string|undefined,children:Node[]=[];
   if(depth>48){issue('Nesting exceeds 48 levels.',i);i=text.length;break}
   if(c==='('||c==='<'||c==='{'){
    kind=c==='('?'group':c==='<'?'cartouche':'capsule';i++;children=list(c==='('?')':c==='<'?'>':'}',depth+1);
   }else if(c==='_'){kind='spacer';i++}
   else if(/[.!?,:]/.test(c)){kind='punctuation';value=c;i++}
   else{
    const word=wordAt(text,i);
    if(word){kind='word';value=word.toLowerCase();i+=word.length}
   }
   if(!kind){issue('Unexpected character '+JSON.stringify(c)+'.',start);i++;continue}
   let mods=modifiers(),frameModifiers:Modifier[]|undefined;
   if(kind==='word'&&text[i]==='['){
    kind='container';i++;children=list(']',depth+1);
    frameModifiers=mods.filter(m=>FRAME_TRANSFORMS.has(m.command));
    mods=[...mods.filter(m=>!FRAME_TRANSFORMS.has(m.command)),...modifiers()];
   }
   nodes.push({kind,value,children,modifiers:mods,...(frameModifiers?.length?{frameModifiers}:{}),span:{start,end:i}});
  }
  if(close)issue('Missing closing '+close+'.',Math.max(0,i-1),i);
  return nodes;
 }
 const nodes=list();return {nodes,diagnostics};
}
