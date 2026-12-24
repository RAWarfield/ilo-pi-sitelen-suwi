import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compile} from '../dist/js/engine.js';
import {createResolver} from '../dist/js/glyphs.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=process.argv[2]??'adjusted';
if(!['adjusted','structural'].includes(mode))throw Error('Use adjusted or structural.');
const dir=path.join(root,'gallery-review',mode);
fs.mkdirSync(dir,{recursive:true});
const read=name=>JSON.parse(fs.readFileSync(path.join(root,'assets',name),'utf8'));
const resolver=createResolver(read('catalog.json')),examples=read('gallery-examples.json');
for(const example of examples){
 const source=mode==='structural'?example.structural:example.input;
 const result=compile(source,resolver);
 if(result.diagnostics.length)throw Error(example.id+': '+JSON.stringify(result.diagnostics));
 fs.writeFileSync(path.join(dir,example.id+'.svg'),result.svg);
}
console.log('Generated',examples.length,'independent SVGs:',dir);
