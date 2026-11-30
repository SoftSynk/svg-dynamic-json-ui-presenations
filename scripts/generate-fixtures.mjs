import { readdir, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { renderNormalized,parsePresentation } from '../rendering-engine/index.mjs';
const root=new URL('../',import.meta.url);const src=new URL('examples/json/',root),out=new URL('examples/svg/',root);await mkdir(out,{recursive:true});const index=[];
for(const file of (await readdir(src)).filter(f=>f.endsWith('.json')).sort()){const name=file.slice(0,-5);const doc=parsePresentation(await readFile(new URL(file,src),'utf8'));const modes=name.startsWith('component-')?[[840,'light'],[360,'light']]:[[840,'light'],[360,'light'],[840,'dark']];for(let i=0;i<doc.slides.length;i++)for(const [width,theme] of modes){const {svg,height}=renderNormalized(doc,{width,theme,slideIndex:i});const filename=`${name}--s${i+1}--${width}--${theme}.svg`;await writeFile(new URL(filename,out),svg+'\n');index.push({source:`examples/json/${file}`,svg:`examples/svg/${filename}`,width,height,theme,slide:i+1});}}
await writeFile(new URL('examples/fixture-index.json',root),JSON.stringify(index,null,2)+'\n');console.log(`Generated ${index.length} SVG fixtures`);

await mkdir(new URL('reference-assets/svg/',root),{recursive:true});for(const name of ['architecture','comparison','dashboard','analytics','executive']){const f=`${name}--s1--840--light.svg`;await copyFile(new URL(f,out),new URL(`reference-assets/svg/${f}`,root));}
