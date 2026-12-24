# sitelen suwi editor (WIP)

A browser-local TypeScript application for composing sitelen sitelen using the annotated Toki Pona notation developed in the referenced conversation. Type on the left; SVG updates on the right. The first cursor H or V determines row or column layout (default V); its state persists within the level. Fit blocks have no default padding. H/V supplies the nominal lane and direction; each incoming glyph is docked against the already placed neighbors on both axes using both sides’ actual contours. Earlier glyphs stay fixed. A local `+` command explicitly overrides docking with a fixed gap. Overlapping glyphs use adaptive paint order unless the author specifies `Z`. Filled containers retain the size of the unframed composition; their infixes now fit the actual connected interior, keeping a 75% nominal scale for broad frames and reclaiming useful asymmetric space in narrow frames while limiting final rendered distortion and preserving physical clearance. Incoming glyphs may bend locally at their facing edges, and sentence-ending punctuation docks against the full lower silhouette instead of a single closest point. A lighter document-unit pen, gently rounded frame bodies, optional lane-spanning frames, and shallower punctuation give a less tiled default style. Pen thickness stays constant under ordinary stretching; very tiny default glyphs receive a readability safeguard. Each glyph stays its own size, and a source newline starts a new document column. The fit block remains the independent allocation for %, Q, F, clipping, padding, margins and spacers. The \* command scales the entire fit block (including inner padding and contents), reserving the correct space before the next glyph; intentional scaling changes geometry without proportionally stretching pen thickness. Drag the divider, zoom independently of the composition, and download a standalone vector SVG. The Notation dialog is an expandable command/effect table with minimal abstract SVG diagrams. The separate Variants dialog shows all authored word, enclosure, cartouche and punctuation artwork, indexed using actual X lookups and excluding syllables.

## Run locally

Requires Node.js 20+ and Python 3 (for the simple static HTTP server).

```sh
npm ci
npm test       # strict TypeScript build + automated tests
npm start      # http://localhost:8000
```

The release ZIP also contains the built `dist/` directory, so you can serve it without Node or installing dependencies: `python3 -m http.server 8000 -d dist`.

## Examples

```text
miV sonaH janV pona
(miV sona)H (janV pona)
(miH sona)V pona
onaV li[paliV muteH pona]H e[kiliV suwi].
{ponaX}H <sonjaX>
tawaX1[tomo]
(miH _H sona)+10
(janH pona)B90/270
(sina pona ala pona)D1?
(oXH pana)*50 e[pona]H tawa[ma]*100/150.
teloV li[pona].
tokiH ponaV li[tokiH pona].
nasinH ponaV li[mute].
oXH sonaV e[sina].
(oXH pana)^0*50 e[pona]&0^0H tawa[ma]&0^0*100/150.+0^0
```

## Automatic geometry and overrides

| Control                                        | Effect                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `&0` / `&1` / `&1/60`                          | Original rectangular fitting / automatic contour fitting / automatic fitting with maximum infix scale of 60%. Applies to an enclosing frame, not its sibling cursor.                                                                                                                 |
| `#68`, `#100`                                  | Pen weight as percentage of original source (68 default, 100 original; 20–150 allowed). Inherited by descendants unless overridden. Explicit pen weight bypasses the tiny-glyph safeguard.                                                                                           |
| `\|0`, `\|74`, `\|100`                         | Original frame body, default rounding, maximum rounding. Only applies to frame bodies with a derived white face; inherited through groups.                                                                                                                                           |
| `\0`, `\50`, `\100`                            | No automatic lane span / halfway fit / full prior lane fit. Default 100 for an eligible incoming frame at the start of a new lane. Bare glyphs and explicitly sized blocks never span.                                                                                               |
| `^0` / `^100`                                  | Rigid outline / full strength of automatic local deformation. Default is 50% strength; automatic edge bending is accepted only if it improves contact with negligible movement. On a group, sets the default for its immediate children.                                             |
| `^left/top/right/bottom`                       | Four explicit normalized edge displacements, in percent (−12 to +12). Positive pulls the middle of that edge inward, negative extends it. Locks all four edges; only a single vector glyph or frame supports this form.                                                              |
| `C90` / `C0/90`                                | Orient the defined primary head, neck, foot or vowel independently of the capsule and infixes; the angle is an absolute local bearing, clockwise from the top. Index 0 names the primary component.                                                                                  |
| `Xn`                                           | Select an authored artwork variant. Without X, every enclosure uses X0 regardless of its contents or aspect ratio.                                                                                                                                                                   |
| `*`, `%`, `F`, `Q`, `R`, `@`, `++`, `+++`, `Z` | Existing geometry/layer overrides retain their meaning. Explicit allocation/position reserves the relevant slot, explicit scale prevents automatic outward expansion. Child scale or fit constrains enclosure size; explicit child translation/alignment constrains infix centering. |
| `+n`                                           | Fixed gap in the local group (including `+0`); disables automatic placement/deformation of the group's members unless four manual edge values are specified. On a terminal punctuation mark it sets the gap to the body, e.g. `.+0^0*100/65`.                                        |

Automatic geometry optimizes only the new block. The nested contents of an edited enclosing parent can refit to that parent; independently committed sibling geometry never reflows. Styling is not an instruction to move previously placed words. The new-lane frame may grow into available lane extent; it does not resize preceding words, and later words cannot change that allocation. The four edge controls are a bounded mesh approximation, not independent head rotation (use `C` for that). The phonetic capsule has contour fitting but does not support the authored-glyph edge warp.

## Architecture

The feature modules communicate through the types in `src/contracts.ts`; the only runtime compositions happen at `engine.ts`, `layout.ts`, and `ui.ts`. UI state is not part of the rendering engine.

| Component                                                          | Responsibility                                                                                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parser.ts`                                                        | Recoverable source syntax → unpositioned abstract tree.                                                                                            |
| `commands.ts`                                                      | Command schema, validation, and normalized options.                                                                                                |
| `glyphs.ts`                                                        | Catalog lookup, syllabification, alternative selection; implements GlyphResolver.                                                                  |
| `representation.ts`, `artwork.ts`                                  | Word, phonetic, spacer, punctuation lookups and asset-to-content adaptation.                                                                       |
| `arrangement.ts`                                                   | Pure scope-local cursor / clockwise / overlay / free / anchor slot planning.                                                                       |
| `geometry.ts`, `blocks.ts`                                         | Layout sizes, fit, explicit padding/margin, transformations, bounds.                                                                               |
| `spacing.ts`                                                       | Fixed gap policy for explicit arrangements and reserved fit allocations.                                                                           |
| `contours.ts`                                                      | Sample transformed source silhouettes and interior ink from compact derived masks.                                                                 |
| `fit-reservation.ts`                                               | Identifies explicit fit regions that retain manual placement, and exposes the painted contour.                                                     |
| `docking-grid.ts`                                                  | Cached scanline edges and protected-interior collision cost for both paint orders.                                                                 |
| `docking.ts`                                                       | Incremental bounded 2D docking against committed neighboring contours; evaluates geometry candidates and commits only the selected incoming shape. |
| `deformation.ts`                                                   | Smooth bounded edge mesh, inverse map, geometry bounds and candidate parameters.                                                                   |
| `pen-style.ts`                                                     | Pen factor and explicit miniature-stroke safeguard.                                                                                                |
| `frame-style.ts`, `shape-map.ts`                                   | Independent smooth frame rounding and shared forward/inverse mapping adapter.                                                                      |
| `lane-span.ts`                                                     | Bounded allocation of incoming frames across a completed lane.                                                                                     |
| `enclosure-fit.ts`                                                 | Connected safe interior extraction and constrained silhouette-fitting search.                                                                      |
| `punctuation-fit.ts`                                               | Independent sentence-ending band docking and optional small curvature.                                                                             |
| `lane-groups.ts`                                                   | Normalizes plain explicit row/column lane groups into equivalent flat cursor layout.                                                               |
| `layer-choice.ts`                                                  | Pure incremental painter insertion with explicit-layer constraints.                                                                                |
| `overlap-order.ts`                                                 | Incremental painter-order optimization, independent of positioning and honoring Z.                                                                 |
| `groups.ts`, `scene.ts`                                            | Group composition, local paint order and sibling masks.                                                                                            |
| `enclosures.ts`                                                    | Frame/content placement and phonetic capsule fitting.                                                                                              |
| `document.ts`                                                      | Physical source line columns, sentence boundaries, punctuation bands.                                                                              |
| `layout.ts`                                                        | Composition wiring using shared interfaces; no SVG serialization or DOM.                                                                           |
| `capsule-shape.ts`                                                 | Shared domed phonetic capsule outline, protected basal stroke and aspect-aware geometry.                                                           |
| `svg.ts`                                                           | Pure scene graph → inline, portable vector SVG.                                                                                                    |
| `ink.ts`, `affine.ts`                                              | Constant-radius vector ink reconstruction under nested transforms.                                                                                 |
| `engine.ts`                                                        | Public compile function (AST, scene graph, SVG, diagnostics).                                                                                      |
| `ui.ts`, `splitter.ts`, `zoom.ts`                                  | Browser adapter; resizing and zoom are independent UI modules.                                                                                     |
| `notation-reference.ts`, `notation-diagrams.ts`, `reference-ui.ts` | Expandable command explanations and independent abstract diagrams.                                                                                 |
| `variant-catalog.ts`, `variants-ui.ts`                             | Read-only catalog of original non-syllabic artwork mapped to actual X lookups.                                                                     |
| `index.html`, `styles.css`                                         | Semantic markup and independent styling. No embedded CSS or JS.                                                                                    |

Assets are vendored locally. The generated catalog embeds original paths (no external links in exported SVG). Updating the catalog is separate from application compilation. Run `python3 scripts/prepare-assets.py` then `python3 scripts/prepare-ink.py` `python3 scripts/prepare-contours.py` and `python3 scripts/prepare-faces.py` only when changing vector assets (requires Pillow, Inkscape, NumPy, SciPy, scikit-image 0.26 and svgpathtools). The ink step creates smoothed variable-radius medial-axis metadata, and the contour step creates 48×48 optical layout masks; the faces step flattens original white fills for nonlinear vector warping. Original path art is kept and used verbatim when native-size and rigid. Asset source: [sumpygump/sitelen-sitelen](https://github.com/sumpygump/sitelen-sitelen), commit `09073a9cc7b05b7379d8843961682963f992b563`, vector art by jan Same, glyph system by Jonathan Gabel. Original MIT license and source README in `assets/`. Interface inspired by [Olaf Janssen's renderer](https://olafjanssen.github.io/sitelen-sitelen-renderer/); no renderer implementation copied.

See [decisions.md](decisions.md) for every provisional implementation choice and known limitation.

### Reference comparison

Open **Gallery** in the editor. The 34 examples are rendered from their own annotations with the original vector library, side by side with Jonathan Gabel’s licensed reference drawings. Toggle **Show unscaled defaults** to compare the same structures without explicit `*` sizing. Edit an example’s input in its gallery card to update both comparison renders. Each mode stores its own overrides in the browser; reset individual cards or use Reset All Example Sentences to restore the currently selected mode. Copy, download or open the current edited inputs directly in the editor. Source files are `assets/gallery-examples.json` and the two plain-text lists.

Frame envelopes can be set with `$92/120` (default minimum size / multi-infix cross extent), or disabled independently with `$0`. The incoming-only span is controlled with `\0` through `\100`; explicit `*` overrides span for the current block. See `decisions.md` for the layout choices and limits.

### Component-by-component reference check (v13)

Run `npm test` for all 34 hand-marked reference geometry cases and renderer regression tests. The target bounds live in `assets/gallery-targets.json` and are review-only; the renderer does not load them. `npm run gallery:check` writes independent visual sheets for both adjusted and unscaled inputs. Periods and la now scale from a committed body by default, and explicit scaling continues to override them. Short side frames dock to both edges of a completed group without moving it.

### Tune the defaults

Open **Layout Tuner** from the editor. Start from the v13 baseline, then adjust any of the 33 values in the four policy groups. Gallery images are regenerated with the same engine as the editor; structural mode omits explicit scale commands. The original v13 comparison and reference stay unchanged. Editor Settings are saved locally in your browser and used by the editor. Night mode is a separate browser preference shared by both pages; it inverts preview artwork only, leaving SVG downloads and settings JSON unchanged. Export/import a JSON profile to keep or transfer a style; individual and global reset return to the v13 values. No per-sentence values or reference imagery are used by the renderer.

Layering is independent of geometry: choose glyph and punctuation layering in the gallery, or use Z in notation. Adjusting size, overlap or gap does not change layers. R rotates the whole fit allocation clockwise; scale is resolved in the glyph's local axes before rotation regardless of the command spelling order, so a quarter-turn swaps the allocated width and height.

### Outline meld

Layer-filter prefixes after `&&`: `&&>1` above only, `&&<1` below only, `&&*1` any layer; also apply to mode 2, such as `&&>2/315`. Unprefixed commands inherit the Contact layers tuner setting (any layer by default). Filters use actual final painter order, not raw local Z values; equal Z follows existing tie ordering. Manual arcs ignore the filter. Geometry and paint order remain unchanged.

`&&0` disables meld; `&&1` bridges detected contacts, preserving untouched sides between clearly opposing contact regions; `&&1/315/45` specifies the start and end contact bearings. `&&2/315` runs from the nearest contact to the top-left corner; `&&2/270/315` selects a contact near the left side. `&&3/315/45` manually erases the clockwise exterior arc. Bearings are in output fit-block coordinates, 0° top and clockwise; the corners are 45/135/225/315. No glyph other than the selected block's own exterior stroke is edited. Layout Tuner includes the default mode and parameters; the built-in default is Off.

### Glyph components

`assets/glyph-outline-definitions.json` enumerates all 296 source glyph variants. Each entry identifies original SVG elements by zero-based shape index, independent capsule outline groups, protected source paths, and face paths. Explicit source-coordinate exclusion regions protect integral heads, and merged outline/inner paths are limited to reviewed perimeter intervals. `scripts/prepare-glyph-components.py` compiles this manifest into fingerprinted immutable vector intervals and single-lap capsule loops. An open authored stroke can reference a declared source face for its arc coordinate, without making that face or its identifying head editable. The original artwork and catalog stay unchanged. `glyph-components.ts` partitions the original pressure-preserving graph into separate outline and protected paths; unmatched artwork or changed ink geometry fails closed. Meld receives only a particular outline component; protected ink is serialized separately, identically with or without meld. Natural-size original artwork uses masks only on declared source elements, with protected runs restored inside the mask. Source and target contact contours remain separate; corner bearings refer to the target capsule rather than the entire head-inclusive fit box.

To amend a glyph definition, edit its manifest entry, regenerate the component data, and run `npm test`. Tests cover all source variants, complete manual erasure, natural-source masking, unchanged protected vectors and all gallery inputs. Integrated heads and ambiguous junctions are deliberately retained rather than allowing their identification strokes to be removed.

### Phonetic capsule

The `{…}` enclosure uses a separate procedural Bézier outline inspired by the capsule examples in [Jonathan Gabel’s syllables lesson](https://jonathangabel.com/toki-pona/syllables-2/): a rounded crown, tapered body, bilobed flared foot, and identifying basal stroke. Tall frames extend the body instead of stretching the crown and foot. The SVG, optical contour, safe interior, notation illustration, and meld boundary all derive from that one shape. The basal stroke is protected from meld. The original catalog, li, and cartouche artwork are unchanged.

### Fixed enclosure identity

The default frame is always X0; numbered X alone chooses another authored form. Body fitting, head preservation, spanning, scaling, enclosing parents and layer changes never reselect or rotate it. Ordinary bracket nesting encloses the entire child, including any identifying head. Protected source ink defines a stable head band; the body expands around it without resizing the head in an enlarged unscaled slot. Explicit whole-block scale and rotation still transform the whole group.
