import type {Command} from './contracts.js';
import {COMMANDS} from './commands.js';
import {DIAGRAMS,type Diagram} from './notation-diagrams.js';
export interface ReferenceEntry {
 symbol:string;effect:string;description:readonly string[];diagrams:readonly Diagram[];
 status?:'disabled'|'unavailable';
}
type Help=Omit<ReferenceEntry,'symbol'|'diagrams'>;
/** User-facing names and full explanations are separate from parser metadata. */
const help:Record<Command,Help>={
 x:{effect:'Glyph selection',description:[
  'X with a number selects an authored glyph variant. Indices start at X0; enclosure variants are selected separately from bare word glyphs. Without a numbered X, the enclosure uses X0 regardless of its contents or aspect ratio. Open Variants to see the available forms and their exact indices.',
  'Bare X spells a word using syllabic glyphs. This works on a word, not an enclosing frame.']},
 h:{effect:'Horizontal cursor',description:[
  'H places the next block to the right when the current level uses rows. The first H or V at a level sets the sweep (default V). If the level uses columns, H starts the next column at its top instead.',
  'The cursor persists at the same nesting level until changed. An enclosed group has its own cursor; adding a later glyph never resizes earlier siblings.']},
 v:{effect:'Vertical cursor',description:[
  'V places the next block below when the current level uses columns. The first H or V sets the sweep (default V). If the level uses rows, V starts the next row at its left edge.',
  'Cursor state persists at its own level and does not leak outward from nested groups.']},
 d:{effect:'Arrangement',description:['D0 follows the normal cursor. D1 arranges the immediate children clockwise (four children form a 2 × 2 layout); D2 overlays them with centered initial positions; D3 starts them centered for free positioning using translation. Applies to a group or enclosure, not an ordinary bare glyph.']},
 q:{effect:'Relative weight',description:['Q changes the preferred allocation of the selected block relative to its siblings. In normal cursor layout it changes length along the sweep axis only. Explicit arrangements use the square root of Q on both dimensions. Q1 is ordinary weight; values must be positive.']},
 '%':{effect:'Aspect ratio',description:['Sets width / height of the fit block while preserving its nominal area. Both values must be positive. The allocation changes before fit and scale; this is not a cursor command.']},
 '*':{effect:'Scale',description:['Scale the whole fit block, including any padding and contained glyphs, in percent. A single value scales both axes; two values scale width and height independently. The scaled allocation is reserved before the next glyph is positioned. Ordinary stretching does not proportionally thicken the pen.']},
 r:{effect:'Rotation',description:['Rotates the whole fitted block clockwise in degrees around its center. Negative values rotate counterclockwise. A quarter-turn swaps the reserved width and height; scale is resolved in local axes first, regardless of command order.']},
 '~':{effect:'Reflection',description:['Reflect the entire block. ~0 flips left/right, ~1 flips top/bottom, and ~2 flips both axes. Reflection is resolved in local coordinates before rotation.']},
 f:{effect:'Fit',description:['Controls how the natural artwork fits its allocation: F0 stretches to fill (default); F1 contains proportionally; F2 covers proportionally and can overflow; F3 uses natural size; F4 fits to width; F5 fits to height. Use alignment (=) to position the fitted artwork within remaining space.']},
 c:{effect:'Component orientation',description:[
  'C rotates the primary defined component independently of the capsule body and its children. Clockwise bearings are absolute in local glyph coordinates: C0 top, C90 right, C180 bottom, C270 left. Fractional and negative angles are allowed.',
  'C0/90 selects component index 0 and sets its bearing to 90 degrees. The currently defined primary component is index 0. Numbered X still selects the source artwork; C never selects a different variant. R and reflection subsequently transform the whole block.',
  'Defined components include prepositional heads, e and o heads, the neck of pi, cartouche and la feet, selected headed word glyphs, and rotatable i/u vowels. A vowel changes its attachment direction within the syllable capsule. A glyph without a defined component shows a warning and stays unchanged.']},
 '@':{effect:'Translation',description:['Move the selected block in nominal units after fitting, scaling and rotation. Positive X is right; positive Y is down. Negative values move left or up. Translation is independent of cursor direction and does not resize earlier glyphs.']},
 '=':{effect:'Alignment',description:['Align fitted artwork within its allocation. The two parameters are X and Y; −1 is leading (left or top), 0 is center, and 1 is trailing (right or bottom). Alignment is most visible when proportional fitting leaves unused space.']},
 '+':{effect:'Spacing',description:['Sets a fixed gap between immediate children, replacing the automatic optical docking for that scope. Positive values separate glyphs, negative values overlap them. +0 is an explicit zero gap. Applied to a closing punctuation mark, it controls the gap to the preceding body.']},
 '++':{effect:'Padding',description:['Reserve space inside the fit block around its artwork or contents. One value sets every side; two mean horizontal / vertical; four mean top / right / bottom / left. Padding is part of the block and scales with *.']},
 '+++':{effect:'Margin',description:['Reserve external space around the fit block. One value sets all sides; two mean horizontal / vertical; four mean top / right / bottom / left. Margin is outside the scaled block and does not alter its artwork.']},
 z:{effect:'Paint layer',description:['Overrides the relative paint layer within the current sibling scope. Larger integers paint in front of smaller ones; equal values use the normal stable paint order. Changing Z does not move, scale or rotate the glyph. It also determines the actual relative layers used by meld contact filters.']},
 y:{effect:'Overflow',description:['Y0 allows visible overflow (default). Y1 clips the selected artwork to its own allocated slot. Y2 uses the preceding sibling’s drawn silhouette as a mask for the selected glyph. It requires a preceding sibling; the preceding glyph itself is not altered.']},
 b:{effect:'Attachment anchors',description:['Attach exactly two immediate children at their chosen fit-block bearings. Bearings are clockwise from the top: 0° top, 90° right, 180° bottom, 270° left; −1 selects the center. The first angle selects a point on the first child and the second angle on the next child.']},
 '^':{effect:'Edge deformation',description:['^0 disables automatic local bending; ^100 allows its full strength. A single value from 0–100 controls automatic deformation and may apply to the immediate children of a group. The Layout Tuner default is 50.',
  'Four values give explicit left / top / right / bottom edge offsets in percent (−12 to +12). Positive values pull the middle of the edge inward; negative values extend it. These locks apply to a single vector glyph or frame, not a group.']},
 '&':{effect:'Enclosure fit',description:['&0 uses rectangular interior fitting. &1 uses the connected safe interior of the enclosing contour (default). &1/60 limits the maximum infix scale to 60%; the limit may be 10–95%. This controls the frame’s contents, not the cursor or sibling spacing.']},
 '&&':{effect:'Outline meld',description:[
  'Meld erases only the selected capsule outline. Heads, identifying inner marks, infixes, fill, layout and paint order remain intact. Joined strokes may retain attachment points. It does not alter the neighboring glyphs.',
  '&&0 disables meld. &&1 bridges detected contacts, separating opposing contact regions; &&1/315/45 selects contacts nearest those bearings and cuts clockwise between them. &&2/315 connects the nearest contact to a virtual corner; &&2/270/315 selects the contact by bearing first. &&3/315/45 specifies a manual clockwise arc; &&3/0/360 erases the entire editable outline.',
  'Prefix mode 1 or 2 with >, < or * to count only glyphs above, below, or on any actual paint layer. Without a prefix, the Layout Tuner Contact layers setting applies. Manual arcs ignore the filter.',
  'Bearings are relative to the oriented capsule: 0° top, 90° right, 180° bottom, 270° left. Corners: 45° top-right, 135° bottom-right, 225° bottom-left, 315° top-left. Contact modes do nothing without usable contacts.']},
 '#':{effect:'Pen weight',description:['Set the pen thickness as a percentage of the original source (20–150). #100 is the original thickness; #68 is the default. This can be inherited by children; explicit values bypass the tiny-glyph safeguard. It modifies ink, not the fit-block dimensions.']},
 '|':{effect:'Frame roundness',description:['Sets body rounding from 0 (original frame body) to 100 (strongest rounding); |74 is the default. Applies only to an eligible frame body, preserving the head and infix. A group can pass the setting to its children.']},
 '\\':{effect:'Enclosure span',description:['Controls how much an eligible incoming enclosure spans a completed lane or preceding group. \\0 turns spanning off, \\50 gives partial span, \\100 is full strength and the default. Bare glyphs and explicitly sized blocks do not span automatically. Earlier glyphs stay fixed.']},
 '$':{effect:'Frame envelope',description:['Sets the minimum enclosure envelope in nominal units (0–300). $0 uses intrinsic sizing; $92/120 is the default minimum frame extent and multi-infix cross extent. A second parameter independently controls that multi-infix extent.']}
};
const commands=Object.keys(COMMANDS) as Command[];
const structure:ReferenceEntry[]=[
 {symbol:'( )',effect:'Group',description:['Treat enclosed children as one block. Commands after the closing parenthesis apply to the group; the group maintains its own cursor.'],diagrams:DIAGRAMS.group},
 {symbol:'[ ]',effect:'Word enclosure',description:['Place children within an authored word frame. Put the frame word immediately before the opening bracket. Commands can attach to the frame before the bracket or after the closing bracket.'],diagrams:DIAGRAMS.enclosure},
 {symbol:'< >',effect:'Cartouche',description:['Enclose a sequence in a cartouche. Bare X on its contents spells syllables; numbered X after the cartouche selects a cartouche variant.'],diagrams:DIAGRAMS.cartouche},
 {symbol:'{ }',effect:'Capsule',description:['Enclose blocks in a phonetic capsule with a domed top and flared, two-lobed base, distinct from li and from the cartouche for names.'],diagrams:DIAGRAMS.capsule},
 {symbol:'_',effect:'Invisible spacer',description:['A spacer reserves a fit block but draws no glyph. Normal modifiers apply to it, making it useful for controlled empty space.'],diagrams:DIAGRAMS.spacer},
 {symbol:'Newline',effect:'New column',description:['A physical line break at the top document level starts a new column. Line breaks inside a group are treated as formatting whitespace.'],diagrams:DIAGRAMS.newline}
];
export const REFERENCE_ENTRIES:readonly ReferenceEntry[]=[...commands.map(c=>({symbol:c.toUpperCase(),...help[c],diagrams:DIAGRAMS[c]})),...structure];
