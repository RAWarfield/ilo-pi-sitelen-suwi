import fs from 'node:fs';
import {parse} from '../dist/js/parser.js';
import {layout} from '../dist/js/layout.js';
import {createResolver} from '../dist/js/glyphs.js';
import {identity,multiply,point} from '../dist/js/affine.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../assets/'+name,import.meta.url),'utf8'));
const glyphs=createResolver(read('catalog.json'));
export const galleryExamples=read('gallery-examples.json');
export const referenceTargets=read('gallery-targets.json');

/** Review-only adapter. It uses the same composition engine and extracts
 * each semantic leaf's world rectangle. Targets never enter the renderer.
 * Reference bounds are hand marked against the ink crop in 0..100 units. */
export function worldBounds(d,m=identity){
 if(d.kind==='asset'){
  const b=d.box,ps=[point(m,b.x,b.y),point(m,b.x+b.w,b.y),point(m,b.x,b.y+b.h),point(m,b.x+b.w,b.y+b.h)];
  return [{id:d.asset.id,bounds:[Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))]}];
 }
 return d.kind==='group'?d.children.flatMap(c=>worldBounds(c,d.matrix?multiply(m,d.matrix):m)):[];
}
export function reviewComposition(source,target){
 const parsed=parse(source);
 const scene=layout(parsed.nodes,glyphs),b=scene.bounds;
 if(parsed.diagnostics.length||scene.diagnostics.length)throw new Error('Invalid review input: '+source);
 const leaves=worldBounds(scene.drawing);
 if(leaves.length!==target.boxes.length)throw new Error(`Example ${target.id}: expected ${target.boxes.length} semantic components, got ${leaves.length}`);
 for(let i=0;i<leaves.length;i++){const expected=target.labels?.[i],actual=leaves[i].id;if(expected&&actual!==expected&&!actual.startsWith(expected+'-'))throw new Error(`Example ${target.id}: component ${i+1} is ${actual}, expected ${expected}`);}
 const boxes=leaves.map(leaf=>({id:leaf.id,bounds:leaf.bounds.map((v,j)=>(v-(j%2?b.y:b.x))/(j%2?b.h:b.w)*100)}));
 const errors=boxes.map((box,i)=>({...box,reference:target.boxes[i],edgeErrors:box.bounds.map((v,j)=>v-target.boxes[i][j])}));
 const edges=errors.flatMap(e=>e.edgeErrors);
 const rms=Math.sqrt(edges.reduce((s,v)=>s+v*v,0)/edges.length),max=Math.max(...edges.map(Math.abs));
 const aspect=b.w/b.h,aspectError=100*Math.log(aspect/target.aspect);
 // These are explicit approximate geometry criteria, separate from the
 // visual contact/containment review. The 10% edge margin accommodates
 // glyph shape differences and the intentional top-left anchor.
 return {id:target.id,rms,max,aspect,aspectError,pass:rms<=4&&max<=10.05&&Math.abs(aspectError)<=8,errors};
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).pathname===new URL(import.meta.url).pathname){
 const rows=galleryExamples.map((e,i)=>reviewComposition(e.input,referenceTargets[i]));
 for(const r of rows)console.log(r.id,r.pass?'PASS':'FAIL','RMS',r.rms.toFixed(2),'max',r.max.toFixed(2),'aspect',r.aspectError.toFixed(2));
 if(rows.some(r=>!r.pass))process.exitCode=1;
}
