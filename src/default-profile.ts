import {normalizeCommandDefaults,type CommandDefaults} from './command-profile.js';
/** Tunable policy values, in nominal glyph units (100 = one word) or fractions.
 * This module has no DOM, glyph, or layout dependencies. Built-in values are
 * immutable and constitute the comparison baseline. */
export const BUILTIN_DEFAULTS=Object.freeze({
 gap:-4, dockRange:1, crossRange:1, overlap:7.5, frameOverlap:13, headOverlap:28,
 whitespaceWeight:.30, collisionWeight:1, layerBias:0, deformation:.50,
 spanStrength:1, spanMinRatio:1.24, spanMaxRatio:2.5, horizontalAspect:1.9,
 verticalAspect:1.65, eAspect:1.30, spanCrossRatio:.85, spanCrossMax:1.70,
 frameMin:92, frameMultiCross:120, infixMax:.90, infixClearance:3.5, infixDistortion:.15,
 penWeight:.68, roundness:.74,
 bandWidth:1, periodHeight:.17, clauseHeight:.23, bandOverlap:2, bandTuck:.38, bandLayerBias:0,
 sentenceGap:-1, columnGap:16,
 meldMode:0, meldLayer:0, meldTolerance:2, meldCorner:315, meldStart:315, meldEnd:45
});
export type NumericProfile=Readonly<{[K in keyof typeof BUILTIN_DEFAULTS]:number}>;
export type DefaultProfile=NumericProfile&{readonly commandDefaults?:CommandDefaults};
export type GeometryProfile=Omit<NumericProfile,'layerBias'|'bandLayerBias'|'meldMode'|'meldLayer'|'meldTolerance'|'meldCorner'|'meldStart'|'meldEnd'>;
export type SettingKey=keyof NumericProfile;
export interface Setting {key:SettingKey;label:string;min:number;max:number;step:number;help:string;choices?:ReadonlyArray<{value:number;label:string}>}
const setting=(key:SettingKey,label:string,min:number,max:number,step:number,help:string):Setting=>({key,label,min,max,step,help});
export const SETTINGS:ReadonlyArray<{label:string;settings:ReadonlyArray<Setting>}>= [
 {label:'Spacing & contact',settings:[
  setting('gap','Nominal gap',-30,25,1,'Directional contour gap in nominal units. Negative values overlap. For G1 this is the initial gap; + fixes box spacing.'),
  setting('dockRange','Along-lane search',0,3,.05,'G1 only: multiplier for the distance a new glyph can slide along the cursor axis.'),
  setting('crossRange','Across-lane search',0,3,.05,'G1 only: multiplier for how far incoming glyphs may stagger across the cursor axis.'),
  setting('overlap','Ordinary overlap',0,35,.5,'G1 only: target contact overlap in nominal units for ordinary neighboring glyphs.'),
  setting('frameOverlap','Frame overlap',0,50,1,'G1 only: target overlap for a frame tucking against a preceding word.'),
  setting('headOverlap','Head tuck overlap',0,75,1,'G1 only: target overlap when the renderer detects a projecting container head.'),
  setting('whitespaceWeight','Seam whitespace penalty',0,2,.05,'G1 only: weight on gaps along shared contour scanlines. Higher values favor close seams.'),
  setting('collisionWeight','Collision protection',.1,4,.05,'G1 only: weight on hidden identifying ink and excessive overlap. Lower permits deeper tucks.'),
  {...setting('layerBias','Glyph layering',-1,1,1,'Paint order only: positioning and size are unchanged. Z overrides; explicit overlay arrangements keep source order.'),choices:[{value:0,label:'Frames behind words'},{value:1,label:'Incoming behind'},{value:-1,label:'Incoming in front'}]},
  setting('deformation','Automatic bending',0,1,.05,'Strength of local contour bending during G1 docking. ^ overrides it.')
 ]},
 {label:'Container size & span',settings:[
  setting('spanStrength','Automatic lane span',0,1,.05,'How much a new frame fills a completed lane or group; backslash command overrides it.'),
  setting('spanMinRatio','Minimum span trigger',1,2,.01,'Completed extent / incoming extent before spanning kicks in.'),
  setting('spanMaxRatio','Maximum span trigger',1.5,5,.05,'Reject spans longer than this multiple, unless explicitly requested.'),
  setting('horizontalAspect','Horizontal span aspect',1,3.5,.05,'Preferred maximum width / height for horizontal spans; higher is shallower.'),
  setting('verticalAspect','Vertical span aspect',1,3.5,.05,'Preferred maximum height / width for vertical spans; lower is wider.'),
  setting('eAspect','e span aspect',1,3.5,.05,'Separate preferred width / height for horizontally spanning e frames.'),
  setting('spanCrossRatio','Cross extent from prior lane',0,1.5,.05,'Fraction of the preceding cross extent used as a frame size floor.'),
  setting('spanCrossMax','Maximum cross growth',1,3,.05,'Maximum cross extent relative to the incoming frame’s natural size.'),
  setting('frameMin','Minimum frame size',60,160,1,'Frame extent floor in nominal units. $ overrides.'),
  setting('frameMultiCross','Multi-infix cross extent',60,200,1,'Minimum shorter axis for wide or tall multi-infix frames. $ overrides.')
 ]},
 {label:'Infix & artwork',settings:[
  setting('infixMax','Maximum infix occupancy',.20,.95,.05,'Maximum normalized size in contour-fit containers. &1/… overrides; &0 retains rectangular fit.'),
  setting('infixClearance','Infix ink clearance',0,12,.5,'Safety clearance around identifying frame ink, before pen-weight adjustment.'),
  setting('infixDistortion','Infix aspect penalty',0,1,.05,'Higher discourages distorting infixes in the contour-fit search.'),
  setting('penWeight','Pen weight',.20,1.50,.01,'Relative source pen weight. # overrides.'),
  setting('roundness','Frame roundness',0,1,.01,'Radial corner rounding. | overrides.')
 ]},
 {label:'Outline meld',settings:[
  {...setting('meldMode','Default meld mode',0,3,1,'Erase only the selected glyph’s exterior stroke. Explicit && overrides the mode.'),choices:[{value:0,label:'Off'},{value:1,label:'Contact to contact'},{value:2,label:'Contact to corner'},{value:3,label:'Manual arc'}]},
  {...setting('meldLayer','Contact layers',-1,1,1,'Only count outlines on the chosen side of the target in actual paint order. Z and default layering determine that order. &&>, &&<, &&* override; manual arcs ignore contacts.'),choices:[{value:0,label:'Any layer'},{value:1,label:'Above only'},{value:-1,label:'Below only'}]},
  setting('meldTolerance','Contact tolerance',.25,8,.25,'Distance in nominal glyph units at which nearby exterior outlines count as touching.'),
  {...setting('meldCorner','Corner endpoint',45,315,90,'Virtual corner for contact-to-corner mode.'),choices:[{value:45,label:'Top right (45°)'},{value:135,label:'Bottom right (135°)'},{value:225,label:'Bottom left (225°)'},{value:315,label:'Top left (315°)'}]},
  setting('meldStart','Manual arc start',-360,360,1,'Start bearing in fit-block coordinates: 0 top, 90 right.'),
  setting('meldEnd','Manual arc end',-360,360,1,'End bearing; manual mode erases clockwise from start to end.')
 ]},
 {label:'Punctuation & document',settings:[
  setting('bandWidth','Band width',.65,1.15,.01,'Fraction of measured body width (centered when changed); explicit * overrides.'),
  setting('periodHeight','Period height / body',.05,.28,.01,'Height relative to the sentence body, subject to existing size limits.'),
  setting('clauseHeight','la height / body',.05,.35,.01,'Height relative to clause body, subject to existing size limits.'),
  setting('bandOverlap','Band seam overlap',0,20,1,'Directional baseline contact overlap in units.'),
  setting('bandTuck','Maximum band tuck',0,.85,.01,'G1 only: maximum band tuck as a fraction of band height.'),
  {...setting('bandLayerBias','Punctuation layering',-1,1,1,'Paint order only: spacing, scale and tuck never change this choice. Z overrides.'),choices:[{value:0,label:'Behind text'},{value:-1,label:'In front of text'}]},
  setting('sentenceGap','Gap between sentences',-20,25,1,'Gap between completed clauses on the same source line.'),
  setting('columnGap','Gap between columns',0,60,1,'Gap between different source lines.')
 ]}
];
export const PROFILE_KEY='sitelen-editor:defaults:v1';
export const flatSettings=SETTINGS.flatMap(g=>g.settings);
/** Numeric domains express renderer semantics, not the preferred range
 * or precision of a slider. Signed distances can request a gap rather
 * than contact; fractions used by bounded deformation/interpolation must
 * remain within their mathematical domains. */
type NumericDomain='signed'|'nonnegative'|'positive'|'fraction'|'occupancy';
const domains:Record<Exclude<SettingKey,'layerBias'|'bandLayerBias'|'meldMode'|'meldLayer'|'meldCorner'>,NumericDomain>={
 gap:'signed',dockRange:'nonnegative',crossRange:'nonnegative',overlap:'signed',frameOverlap:'signed',headOverlap:'signed',
 whitespaceWeight:'nonnegative',collisionWeight:'nonnegative',deformation:'fraction',
 spanStrength:'fraction',spanMinRatio:'nonnegative',spanMaxRatio:'nonnegative',horizontalAspect:'positive',
 verticalAspect:'positive',eAspect:'positive',spanCrossRatio:'nonnegative',spanCrossMax:'positive',
 frameMin:'nonnegative',frameMultiCross:'nonnegative',infixMax:'occupancy',infixClearance:'nonnegative',infixDistortion:'nonnegative',
 penWeight:'positive',roundness:'fraction',bandWidth:'positive',periodHeight:'nonnegative',clauseHeight:'nonnegative',
 bandOverlap:'signed',bandTuck:'nonnegative',sentenceGap:'signed',columnGap:'signed',
 meldTolerance:'nonnegative',meldStart:'signed',meldEnd:'signed'
};
/** Accept exact finite values, including ones beyond a slider's displayed
 * limits. Retain only genuine domain constraints and the numeric safety
 * limit of JavaScript (rather than silently clamping or rounding). */
export function validateSetting(s:Setting,value:unknown):number{
 if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)
  throw Error(s.label+' must be a finite number within the safe numeric range.');
 if(s.key==='layerBias'||s.key==='bandLayerBias'){
  // Keep older serialized layer weights compatible with current choices.
  if(value< -1||value>1)throw Error(s.label+' must be one of the listed choices.');
  return s.key==='layerBias'?Math.sign(value):value<0?-1:0;
 }
 if(s.choices){
  if(!s.choices.some(c=>c.value===value))throw Error(s.label+' must be one of the listed choices.');
  return value;
 }
 const domain=domains[s.key as keyof typeof domains];
 if(domain==='nonnegative'&&value<0)throw Error(s.label+' must be zero or greater.');
 if(domain==='positive'&&value<=0)throw Error(s.label+' must be greater than zero.');
 if(domain==='fraction'&&(value<0||value>1))throw Error(s.label+' must be between 0 and 1.');
 if(domain==='occupancy'&&(value<=0||value>1))throw Error(s.label+' must be greater than 0 and at most 1.');
 return value;
}
/** Old or partial files use defaults for absent keys. Import, storage and
 * direct input all validate against the same semantic domains. */
export function validateProfile(raw:unknown):DefaultProfile{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Expected a JSON object of layout settings.');
 const result={...BUILTIN_DEFAULTS} as {[K in SettingKey]:number};
 for(const s of flatSettings){
  if(!Object.hasOwn(raw,s.key))continue;
  result[s.key]=validateSetting(s,(raw as Record<string,unknown>)[s.key]);
 }
 const commandDefaults=normalizeCommandDefaults((raw as Record<string,unknown>).commandDefaults);
 return Object.freeze({...result,...(Object.keys(commandDefaults).length?{commandDefaults}:{})});
}
export function profileKey(p:DefaultProfile):string{return JSON.stringify([flatSettings.map(s=>p[s.key]),p.commandDefaults??{}])}
export function isBaseline(p:DefaultProfile){return flatSettings.every(s=>p[s.key]===BUILTIN_DEFAULTS[s.key])&&!Object.keys(p.commandDefaults??{}).length}
