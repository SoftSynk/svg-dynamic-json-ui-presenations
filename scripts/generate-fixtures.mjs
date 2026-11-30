import { readdir, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { renderNormalized,parsePresentation } from '../rendering-engine/index.mjs';
const root=new URL('../',import.meta.url);const src=new URL('examples/json/',root),out=new URL('examples/svg/',root);await mkdir(out,{recursive:true});const index=[];
const catalog = JSON.parse(await readFile(new URL('templates/registry.json', root), 'utf8'));
const referenceSources = new Set(catalog.filter(entry => entry.category === 'reference').map(entry => entry.source));
for(const file of (await readdir(src)).filter(f=>f.endsWith('.json')).sort()){
  const name=file.slice(0,-5), source = `examples/json/${file}`;
  const doc=parsePresentation(await readFile(new URL(file,src),'utf8'));
  const modes = [[840,'light']];
  if (!referenceSources.has(source)) {
    modes.push([360,'light']);
    if (!name.startsWith('component-')) modes.push([840,'dark']);
  }
  for(let i=0;i<doc.slides.length;i++)for(const [width,theme] of modes){const {svg,height}=renderNormalized(doc,{width,theme,slideIndex:i});const filename=`${name}--s${i+1}--${width}--${theme}.svg`;await writeFile(new URL(filename,out),svg+'\n');index.push({source,svg:`examples/svg/${filename}`,width,height,theme,slide:i+1});}
}
await writeFile(new URL('examples/fixture-index.json',root),JSON.stringify(index,null,2)+'\n');console.log(`Generated ${index.length} SVG fixtures`);

await mkdir(new URL('reference-assets/svg/',root),{recursive:true});for(const name of ['architecture','comparison','dashboard','analytics','executive']){const f=`${name}--s1--840--light.svg`;await copyFile(new URL(f,out),new URL(`reference-assets/svg/${f}`,root));}
