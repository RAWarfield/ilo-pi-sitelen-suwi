/** Abstract command illustrations. Labels are placeholders for word glyphs,
 * not real catalog entries. No parser or layout dependencies. */
import {capsulePath,capsuleBasePath} from './capsule-shape.js';
export interface Diagram {label:string;description:string;svg:string}
type Word='one'|'two'|'three'|'four';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const rect=(x:number,y:number,w:number,h:number,cls='diagram-ink',rx=9)=>`<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const line=(x1:number,y1:number,x2:number,y2:number,cls='diagram-guide')=>`<path class="${cls}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
const path=(d:string,cls='diagram-stroke')=>`<path class="${cls}" d="${d}"/>`;
const dot=(x:number,y:number,r=3,cls='diagram-dot')=>`<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
const text=(x:number,y:number,value:string,cls='diagram-label')=>`<text class="${cls}" x="${x}" y="${y}" text-anchor="middle">${esc(value)}</text>`;
const mark=(x:number,y:number,label:Word)=>text(x,y+4,label,'diagram-mark');
const arrow=(x:number,y:number,X:number,Y:number)=>{const a=Math.atan2(Y-y,X-x),s=6;return path(`M${x} ${y}L${X} ${Y}M${X-s*Math.cos(a-.55)} ${Y-s*Math.sin(a-.55)}L${X} ${Y}L${X-s*Math.cos(a+.55)} ${Y-s*Math.sin(a+.55)}`,'diagram-arrow')};
const block=(x:number,y:number,w:number,h:number,label:Word,cls='diagram-ink',rx=8)=>rect(x,y,w,h,cls,rx)+mark(x+w/2,y+h/2,label);
const frame=(x:number,y:number,w:number,h:number,label:Word,rx=12)=>rect(x,y,w,h,'diagram-ink',rx)+mark(x+w/2,y+13,label);
const slot=(x:number,y:number,w:number,h:number)=>rect(x,y,w,h,'diagram-dash',0);
const svg=(body:string,desc:string,w=280,h=108)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(desc)}" focusable="false">${body}</svg>`;
const make=(label:string,description:string,body:string,w=280,h=108):Diagram=>({label,description,svg:svg(body,description,w,h)});
const pair=(before:string,after:string)=>before+arrow(126,54,153,54)+after;
// The orientation dot moves with the artwork; word labels stay upright.
const oriented=(x:number,y:number,w:number,h:number,corner:'tl'|'tr'|'bl'|'br'='tl')=>
 block(x,y,w,h,'one')+dot(x+(corner.endsWith('l')?9:w-9),y+(corner.startsWith('t')?9:h-9),3);
const fitExample=(mode:number,body:string,description:string)=>make(`one%2/1F${mode}`,description,body+slot(90,29,100,50));
const fittedFrame=(x:number,y:number,w:number,h:number,r=12)=>frame(x,y,w,h,'one',r)+block(x+w/2-23,y+30,46,38,'two');
const meldTarget=(mode:'full'|'bridge'|'corner'|'manual',label:Word)=>{
 const x=78,y=34,w=124,h=66;
 const body=mode==='full'?rect(x,y,w,h,'diagram-ink',20):mode==='bridge'?path('M112 34H98Q78 34 78 54V80Q78 100 98 100H182Q202 100 202 80V54Q202 34 182 34H168'):mode==='corner'?path('M143 34H98Q78 34 78 54V80Q78 100 98 100H182Q202 100 202 80V54Q202 34 182 34'):path('M98 34Q78 34 78 54V80Q78 100 98 100H182Q202 100 202 80V54Q202 34 182 34');
 const guides=mode==='bridge'?path('M112 34H168','diagram-erased'):mode==='corner'?path('M143 34H182','diagram-erased'):mode==='manual'?path('M98 34H182','diagram-erased'):'';
 const marks=mode==='bridge'?dot(112,34,3,'diagram-contact')+dot(168,34,3,'diagram-contact'):mode==='corner'?dot(143,34,3,'diagram-contact')+dot(182,34,3,'diagram-contact'):'';
 return rect(x,y,w,h,'diagram-paper',20)+body+mark(140,69,label)+guides+marks;
};
const filterDiagram=(operator:'>'|'<'|'*',description:string,top:boolean,bottom:boolean)=>{
 // one and three are above and below the target two in both geometry and
 // paint order; the dashed stroke indicates only the chosen cut(s).
 const target=rect(90,31,100,52,'diagram-paper',10)+
  path('M90 41Q90 31 100 31'+(top?'H108 M172 31':'H180')+'H180Q190 31 190 41V73Q190 83 180 83'+(bottom?'H172 M108 83':'H100')+'H100Q90 83 90 73V41')+
  (top?line(108,31,172,31,'diagram-erased'):'')+(bottom?line(108,83,172,83,'diagram-erased'):'')+mark(140,57,'two');
 return make(`oneZ1V twoZ0&&${operator}1 threeZ-1`,description,block(115,80,50,27,'three','diagram-shade')+target+block(118,2,44,32,'one'));
};
export const DIAGRAMS={
 x:[
  make('oneX0[two]','Numbered X selects an authored enclosure form.',rect(95,17,90,86)+rect(127,6,26,19,'diagram-ink',7)+mark(140,42,'one')+block(117,55,46,36,'two')),
  make('oneX1[two]','Another authored enclosure variant may put the head on the side.',rect(83,17,114,86)+rect(187,43,25,26,'diagram-ink',7)+mark(138,33,'one')+block(115,49,46,38,'two')),
  make('oneX','The word one is represented by individual syllables instead of one word glyph.',block(40,30,56,48,'one')+arrow(110,54,151,54)+block(161,33,47,42,'one')+block(218,33,47,42,'two'))
 ],
 h:[make('oneH two','The next glyph is placed to the right in a row.',block(82,31,46,46,'one')+arrow(131,54,147,54)+block(150,31,46,46,'two'))],
 v:[make('oneV two','The next glyph is placed below in a column.',block(117,2,46,46,'one')+arrow(140,50,140,57)+block(117,60,46,46,'two'))],
 d:[
  make('(oneH two)D0','The next block follows the current cursor.',block(68,30,48,48,'one')+arrow(121,54,159,54)+block(164,30,48,48,'two')),
  make('(one two three)D1','Three blocks arranged clockwise, beginning at the top.',block(117,4,46,36,'one')+block(172,66,46,36,'two')+block(62,66,46,36,'three')+arrow(165,39,185,62)+arrow(169,84,111,84)),
  make('(one two*55)D2','The blocks share a center; the smaller foreground block overlaps the first.',rect(95,12,90,84,'diagram-shade')+mark(140,23,'one')+block(115,30,50,48,'two')),
  make('(one@-38/0 two@38/0)D3','Centered initial placement; translations separate the blocks.',slot(116,30,48,48)+block(78,30,48,48,'one')+block(154,30,48,48,'two'))
 ],
 q:[make('oneH twoQ2','A larger relative weight reserves more length on the horizontal sweep.',block(48,33,55,42,'one')+arrow(107,54,121,54)+block(125,33,110,42,'two')+line(48,86,103,86)+line(125,86,235,86))],
 '%':[make('one%2/1','Aspect ratio adjusts width relative to height; the nominal area stays the same.',pair(block(43,27,54,54,'one'),block(174,35,76,38,'one')))],
 '*':[make('one++10*150/75','Scale the whole reserved block and its padding in local axes.',pair(slot(33,18,72,72)+block(45,30,48,48,'one'),slot(165,27,108,54)+block(183,36,72,36,'one'))),make('one*200[two]','Only the enclosure frame grows; the child stays its original size.',pair(frame(48,28,56,52,'one')+block(62,50,28,24,'two'),frame(155,4,112,100,'one')+block(197,45,28,24,'two'))),make('one[two]*200','After the bracket both frame and child grow.',pair(frame(48,28,56,52,'one')+block(62,50,28,24,'two'),frame(155,4,112,100,'one')+block(183,43,56,48,'two')))],
 r:[make('oneR90','Rotate the complete allocation clockwise.',pair(oriented(38,30,78,48),oriented(189,15,48,78,'tr')))],
 '~':[
  make('one~0','Reflect left to right.',pair(oriented(44,25,56,56),oriented(180,25,56,56,'tr'))),
  make('one~1','Reflect top to bottom.',pair(oriented(44,25,56,56),oriented(180,25,56,56,'bl'))),
  make('one~2','Reflect both axes.',pair(oriented(44,25,56,56),oriented(180,25,56,56,'br')))
 ],
 f:[
  fitExample(0,block(90,29,100,50,'one'),'Stretch changes the aspect to fill the allocated slot.'),
  fitExample(1,block(115,29,50,50,'one'),'Contain fits the entire shape proportionally.'),
  fitExample(2,block(90,4,100,100,'one'),'Cover fills both dimensions and can overflow.'),
  fitExample(3,block(105,19,70,70,'one'),'Natural fit retains the original size.'),
  fitExample(4,block(90,4,100,100,'one'),'Fit to width proportionally, even if height overflows.'),
  fitExample(5,block(115,29,50,50,'one'),'Fit to height proportionally.')
 ],
 c:[
  make('oneC0','The independently orientable head is attached at the top of one.',block(106,36,68,62,'one')+rect(126,13,28,25,'diagram-ink',7)),
  make('oneC90','Only the head moves to the right. The body does not rotate.',block(106,36,68,62,'one')+rect(172,52,25,28,'diagram-ink',7)),
  make('oneC180','The same body with its head at the bottom.',block(106,12,68,62,'one')+rect(126,72,28,25,'diagram-ink',7)),
  make('oneC270','The same body with its head on the left.',block(106,36,68,62,'one')+rect(83,52,25,28,'diagram-ink',7))
 ],
 '@':[make('one@20/15','Translation moves the glyph after allocation. Positive X is right; positive Y is down.',slot(84,18,65,65)+block(104,33,65,65,'one')+arrow(88,47,101,58))],
 '@@':[make('one@20/15H@@ two','After translating one, the next cursor follows the same offset.',slot(50,16,46,46)+block(70,31,46,46,'one')+arrow(120,54,135,54)+block(139,31,46,46,'two')+slot(119,16,46,46)),make('one@20/15H@@0 two','With snapping disabled, two remains aligned with the original cursor.',slot(50,16,46,46)+block(70,31,46,46,'one')+arrow(98,24,116,24)+block(119,16,46,46,'two'))],
 g:[make('oneH twoG0','Directional contact keeps two on the original horizontal axis.',block(65,27,66,54,'one','diagram-ink',20)+block(129,27,66,54,'two','diagram-ink',20)),make('oneH twoG1','Explicit docking can move two across the cursor axis as well.',block(65,27,66,54,'one','diagram-ink',20)+slot(131,27,66,54)+block(120,42,66,54,'two','diagram-ink',20)+arrow(164,32,153,44))],
 '=':[
  make('one%2/1F1=-1/0','Align the artwork to the left of its slot.',slot(80,24,120,60)+block(80,24,60,60,'one')),
  make('one%2/1F1=0/0','Center the artwork within its slot.',slot(80,24,120,60)+block(110,24,60,60,'one')),
  make('one%2/1F1=1/0','Align the artwork to the right of its slot.',slot(80,24,120,60)+block(140,24,60,60,'one'))
 ],
 '+':[make('(oneH two)+50','A fixed gap separates the two glyphs.',block(70,25,56,56,'one')+block(154,25,56,56,'two')+line(126,89,154,89)+arrow(140,89,129,89)+arrow(140,89,151,89))],
 '++':[make('one++10','Padding separates content from the inside edge of its reserved fit block.',slot(86,13,108,82)+block(102,29,76,50,'one')+arrow(88,54,100,54)+arrow(192,54,180,54))],
 '+++':[make('one+++10','Reserved margin surrounds the fit block rather than changing the glyph.',slot(74,10,132,88)+slot(96,21,88,66)+block(96,21,88,66,'one')+arrow(78,54,94,54)+arrow(202,54,186,54))],
 z:[make('(oneZ-1H twoZ1)+-25','The higher-Z block two paints over one.',rect(79,20,84,68,'diagram-shade')+mark(105,45,'one')+block(126,42,80,56,'two'))],
 y:[
  make('one%2/1F2Y0','An oversized glyph can overflow its reserved slot.',block(80,4,120,100,'one')+slot(80,24,120,60)),
  make('one%2/1F2Y1','The oversized glyph is clipped to the allocated slot.',rect(80,24,120,60,'diagram-ink',0)+mark(140,54,'one')+slot(80,24,120,60)),
  make('(one twoY2@35/0)D2','Only the portion of two inside the preceding sibling one remains visible.',rect(91,12,84,83,'diagram-shade',24)+mark(115,29,'one')+slot(137,34,76,44)+rect(137,34,38,44,'diagram-ink',3)+mark(156,56,'two'))
 ],
 b:[make('(one two)B45/225','The selected bearings on one and two meet at one attachment point.',block(72,43,66,57,'one')+block(138,6,66,37,'two')+dot(138,43,4,'diagram-contact')+line(116,57,138,43)+line(154,34,138,43))],
 '^':[
  make('oneH twoG1^100','Dashed guide shows the rigid edge; the same edge bends around the adjacent glyph.',block(69,24,59,59,'one','diagram-ink',18)+slot(128,24,82,59)+path('M128 24H196Q210 24 210 38V69Q210 83 196 83H128Q163 54 128 24Z','diagram-ink')+mark(180,54,'two')),
  make('one^0/8/0/0','The top edge bends inward while the other edges remain fixed.',slot(83,14,114,82)+path('M97 14Q140 39 183 14Q197 14 197 28V82Q197 96 183 96H97Q83 96 83 82V28Q83 14 97 14Z','diagram-ink')+mark(140,60,'one')+arrow(140,9,140,29))
 ],
 '&':[
  make('one[two]&0','Rectangular fitting within an irregular enclosure.',frame(75,8,130,92,'one',25)+slot(91,38,98,44)+block(110,43,60,34,'two')),
  make('one[two]&1','Contour-aware fitting adapts to the safe interior.',frame(75,8,130,92,'one',25)+block(90,35,100,53,'two','diagram-ink',18)),
  make('one[two]&1/60','Limit the maximum infix size independently from the enclosure.',frame(80,10,120,88,'one',17)+slot(91,41,98,49)+block(111,48,58,36,'two'))
 ],
 '&&':[
  make('one&&0','No portion of the outline is erased.',meldTarget('full','one')),
  make('oneH twoV three&&1','Outline of the selected glyph three melds between contacts with one and two.',meldTarget('bridge','three')+block(90,3,44,37,'one')+block(146,3,44,37,'two')),
  make('oneV two&&2/45','The cut on two terminates at the top-right virtual corner.',meldTarget('corner','two')+block(121,3,44,37,'one')+text(203,25,'45°')),
  make('one&&3/315/45','A manual clockwise arc is erased without needing contacts.',meldTarget('manual','one')+text(98,20,'315°')+text(182,20,'45°')),
  filterDiagram('>','Only the contact above two counts.',true,false),
  filterDiagram('<','Only the contact below two counts.',false,true),
  filterDiagram('*','Contacts on either side in paint order count.',true,true)
 ],
 '#':[make('one#40','Light pen; dimensions stay fixed.',block(107,19,66,66,'one','diagram-ink diagram-pen-light',13)),make('one#150','Heavy pen; dimensions stay fixed.',block(107,19,66,66,'one','diagram-ink diagram-pen-heavy',13))],
 '|':[make('one[two]|0','Original frame corners.',fittedFrame(90,10,100,88,2)),make('one[two]|100','Rounded frame corners.',fittedFrame(90,10,100,88,32))],
 '\\':[make('oneH twoV three[four]\\100','The incoming enclosure three spans the completed lane without moving one or two.',block(64,5,73,36,'one')+block(143,5,73,36,'two')+rect(64,49,152,55,'diagram-ink',12)+slot(64,49,73,55)+rect(114,53,52,20,'diagram-paper',0)+mark(140,62,'three')+block(117,74,46,27,'four'))],
 '$':[make('one[two]$150','The minimum frame envelope is larger than the intrinsic envelope shown by the dashed guide.',frame(72,10,136,88,'one',14)+slot(108,36,64,53)+block(119,45,42,35,'two'))],
 group:[make('(oneH two)','Two children are treated as one allocation.',slot(62,12,156,84)+block(72,23,62,62,'one')+block(146,23,62,62,'two'))],
 enclosure:[make('one[two]','Two is placed inside the authored word frame one.',fittedFrame(80,8,120,92,14))],
 cartouche:[make('<one>','One inside a cartouche.',path('M95 10H185Q195 10 195 22V80L204 96H76L85 80V22Q85 10 95 10Z','diagram-ink')+block(115,29,50,50,'one'))],
 capsule:[make('{one}','One inside a neutral rounded capsule.',path(capsulePath({x:94,y:5,w:92,h:98}),'diagram-ink')+path(capsuleBasePath({x:94,y:5,w:92,h:98}))+block(117,27,46,44,'one'))],
 spacer:[make('oneH _ two','The dashed reserved slot draws nothing between neighboring glyphs.',block(35,28,53,53,'one')+slot(111,28,58,53)+text(140,58,'_')+block(192,28,53,53,'two'))],
 newline:[make('one\ntwo','Each physical editor line begins its own column.',block(69,29,48,48,'one')+arrow(122,53,158,53)+block(164,29,48,48,'two')+line(140,14,140,93))]
} satisfies Record<string,Diagram[]>;
