import type {Asset,Catalog,GlyphResolver} from './contracts.js';
/** The catalog is an injected port, independent from the syntax and layout. */
const punct:Record<string,string>={'.':'point','?':'question','!':'exclamation',',':'comma',':':'colon'};
const prefer=['single','horizontal','vertical','double','single-side','double-side','narrow-side','single-up','side-single','side-horizontal','side-single-side','vertical-side'];
export function createResolver(catalog:Catalog):GlyphResolver{
 const words=catalog['word-glyphs']??{},syllables=catalog.syllables??{},containers=catalog.containers??{};
 const variants=(n:string)=>{
  if(n==='cartouche')return ['cartouche-round','cartouche-square','cartouche-round-vertical','cartouche-square-vertical','cartouche-round-double','cartouche-square-double'].filter(k=>containers[k]);
  return [...prefer.map(s=>n+'-'+s).filter(x=>containers[x]),...Object.keys(containers).filter(k=>k.startsWith(n+'-')&&!prefer.some(s=>k===n+'-'+s)).sort()];
 };
 // X0 is the canonical frame. Ratios and nested content are geometry,
 // never artwork selection. Unknown indices have no fallback.
 const select=(keys:string[],index=0)=>containers[keys[index]];
 function split(word:string):Asset[]|undefined{
  const result:Asset[]=[];let i=0;
  while(i<word.length){
   const m=/^(?:[jklmnpstw])?[aeiou]/.exec(word.slice(i));
   if(!m)return undefined;
   let s=m[0];i+=s.length;
   // n starts the next syllable if followed by a vowel; otherwise it closes this syllable
   if(word[i]==='n'&&!/[aeiou]/.test(word[i+1]??'')){s+='n';i++}
   if(!syllables[s])return undefined;result.push(syllables[s]);
  }
  return result;
 }
 return {word:(w,i)=>i===0?words[w]:undefined,syllables:split,container:(n,i)=>select(variants(n),i),punctuation:(s,i)=>containers[punct[s]+(i===0?'-single':i===1?'-double':'-invalid')],variants};
}
