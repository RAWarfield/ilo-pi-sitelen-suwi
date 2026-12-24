import {mkdir,copyFile,cp,readFile,writeFile,rm} from 'node:fs/promises';
await mkdir('dist/assets',{recursive:true});
for(const path of ['index.html','styles.css','gallery.html'])await copyFile(path,'dist/'+path);
await rm('dist/gallery.css',{force:true});
await copyFile('assets/catalog.json','dist/assets/catalog.json');
await copyFile('assets/LICENSE','dist/assets/LICENSE');

await copyFile('assets/GABEL-LICENSE.md','dist/assets/GABEL-LICENSE.md');

// Keep development notes in the source repository, never in public assets.
await rm('dist/decisions.md',{force:true});
const examples=JSON.parse(await readFile('assets/gallery-examples.json','utf8'));
await writeFile('dist/assets/gallery-examples.json',JSON.stringify(examples.map(({id,sentence,input,structural})=>({id,sentence,input,structural})),null,2)+'\n');
await copyFile('assets/gallery-examples.txt','dist/assets/gallery-examples.txt');
await copyFile('assets/gallery-structural.txt','dist/assets/gallery-structural.txt');
await cp('assets/gabel-reference','dist/assets/gabel-reference',{recursive:true});
