/** Shared data contracts. No runtime dependencies. All layout lengths are nominal glyph units (100 = 1). */
import type {Command} from './notation-symbols.js';
export type {Command} from './notation-symbols.js';
export interface Span { start:number; end:number }
export interface Diagnostic { severity:'error'|'warning'; message:string; span:Span }
export interface Modifier { command:Command; args:number[]; span:Span; meldLayer?:MeldLayer }
export type Direction='h'|'v';
export interface Node { kind:'word'|'group'|'container'|'cartouche'|'capsule'|'spacer'|'punctuation'|'linebreak'; value?:string; children:Node[]; modifiers:Modifier[]; frameModifiers?:Modifier[]; span:Span }
export interface ParseResult { nodes:Node[]; diagnostics:Diagnostic[] }
export type Size={w:number;h:number};
export type Rect=Size&{x:number;y:number};
export type Insets=[number,number,number,number];
export type InkSample=[number,number,number]; // source x, y, radius
export interface InkGeometry{reference:number;color:string;chains:InkSample[][]}
/** Normalized inward offsets of the left, top, right, bottom control edges. */
export interface PenStyle {weight:number;explicit?:boolean}
export interface FrameBodyFit {axis:'x'|'y';side:'low'|'high';end:number;anchor:number;crossLow:number;crossHigh:number;primary:number;cross:number}
export interface FrameStyle {strength:number;body:Rect;bodyFit?:FrameBodyFit;guard?:{axis:'x'|'y';side:'low'|'high';start:number;end:number}}
export type Warp=[number,number,number,number];
export type Affine=[number,number,number,number,number,number];
export interface OrientationSpec {index:number;angle:number}
export type Asset={id:string;width:number;height:number;viewBox:number[];markup:string;inner?:number[];ink?:InkGeometry;faces?:number[][][][];faceRules?:Array<'nonzero'|'evenodd'>;contour?:{size:number;data:string};component?:{role:'body'|'head';boundary:ReadonlyArray<readonly [number,number]>;outline?:import('./glyph-components.js').GlyphComponentDefinition}};
export type Catalog=Record<string,Record<string,Asset>>;
export interface GlyphResolver {
  word(word:string,index:number):Asset|undefined;
  syllables(word:string):Asset[]|undefined;
  container(name:string,index?:number):Asset|undefined;
  punctuation(symbol:string,index:number):Asset|undefined;
  variants(name:string):string[];
}
/** Relative to actual back-to-front painter order; 0 = any layer. */
export type MeldLayer=-1|0|1;
export type MeldSpec={mode:0}|{mode:1;contacts?:[number,number];layer?:MeldLayer}|{mode:2;corner:number;contact?:number;layer?:MeldLayer}|{mode:3;start:number;end:number};
export interface Options {
 direction?:Direction; variant?:number; phonetic:boolean; arrangement:number; weight:number; aspect?:number;
 scale:[number,number]; rotate:number; reflect?:number; fit:number;
 translate:[number,number]; cursorSnap?:boolean; docking?:boolean; cursorTranslation?:[number,number]; align:[number,number]; gap:number; gapExplicit?:boolean; padding?:Insets; margin:Insets;
 layer:number; layerExplicit?:boolean; overflow:number; orientation?:OrientationSpec; attach?:[number,number];
 enclosureFit?:boolean; infixLimit?:number; deformation?:number; warp?:Warp; pen?:PenStyle; roundness?:number; laneSpan?:number; frameEnvelope?:[number,number]; meld?:MeldSpec;
}
export type Drawing={kind:'asset';asset:Asset;box:Rect;warp?:Warp;pen?:PenStyle;frameStyle?:FrameStyle;meld?:MeldSpec}|{kind:'capsule';box:Rect;pen?:PenStyle;meld?:MeldSpec}|{kind:'group';children:Drawing[];componentAssembly?:boolean;paintOrder?:number[];transform?:string;matrix?:Affine;clip?:Rect;mask?:Drawing}|{kind:'placeholder';box:Rect;label:string};
export interface Placed { drawing:Drawing; bounds:Rect; layer:number; layerExplicit?:boolean; paintRole?:'punctuation'|'frame'|'word'; overflow:number }
export interface PaintHint {span?:boolean;rotateInSlot?:boolean; logical?:boolean; honorSnap?:boolean}
export interface Block {
 preferred:Size; localPreferred?:Size; options:Options; source:Node; laneChildren?:Block[]; deformable?:boolean; dockingDepth?:number; preferredSpanAspect?:number; crossSpan?:boolean; spanSuppressed?:boolean;
 paint:(slot:Rect,warp?:Warp,hint?:PaintHint)=>Placed;
}
export interface LayoutResult { drawing:Drawing; bounds:Rect; diagnostics:Diagnostic[] }

export interface Paint { drawing:Drawing; bounds:Rect }
export interface Content { natural:Size; cursorOffset?:[number,number]; unshiftedNatural?:Size; deformable?:boolean; dockingDepth?:number; preferredSpanAspect?:number; crossSpan?:boolean; draw:(box:Rect,warp?:Warp,hint?:PaintHint)=>Paint }
export type Report=(node:Node,message:string,severity?:Diagnostic['severity'])=>void;
