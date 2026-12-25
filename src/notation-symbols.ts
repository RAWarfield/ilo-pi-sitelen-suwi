/** The lexical boundary between words and commands. No rendering or
 * command semantics belong here. Both the type system and the parser
 * derive their word alphabet from the same literal. */
export const TOKI_PONA_ALPHABET='aeijklmnopstuw';
type Characters<S extends string>=S extends `${infer Head}${infer Tail}`?Head|Characters<Tail>:never;
type LatinLetter=Characters<'abcdefghijklmnopqrstuvwxyz'>;
type WordLetter=Characters<typeof TOKI_PONA_ALPHABET>;
export type TokiPonaCharacter=WordLetter|Uppercase<WordLetter>;
export type CommandLetter=Exclude<LatinLetter,TokiPonaCharacter>;
type CommandOperator='%'|'*'|'~'|'@'|'@@'|'='|'+'|'++'|'+++'|'^'|'&'|'&&'|'#'|'|'|'\\'|'$';
export type AllowedCommandSymbol=CommandLetter|Exclude<CommandOperator,TokiPonaCharacter>;

/** Enumerate supported symbols; a word letter here is a compiler error.
 * Command is derived, never maintained as an independent union. */
export const COMMAND_SYMBOLS=Object.freeze([
 'x','h','v','d','q','%','*','r','~','f','c','@','@@','g','=','+','++','+++','z','y','b','^','&','&&','#','|','\\','$'
] as const satisfies readonly AllowedCommandSymbol[]);
export type Command=typeof COMMAND_SYMBOLS[number];

const wordPattern=new RegExp('^['+TOKI_PONA_ALPHABET+']+','i');
const longestFirst=[...COMMAND_SYMBOLS].sort((a,b)=>b.length-a.length);
export const wordAt=(text:string,offset:number):string|undefined=>wordPattern.exec(text.slice(offset))?.[0];
/** Case-insensitive maximal munch. The token set itself specifies which
 * operator combinations exist; there is no second hardcoded switch. */
export function commandAt(text:string,offset:number):Command|undefined{
 return longestFirst.find(symbol=>text.slice(offset,offset+symbol.length).toLowerCase()===symbol);
}
