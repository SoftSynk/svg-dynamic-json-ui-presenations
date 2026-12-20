// Keep full-resolution reference images lazy until Compare is enabled.
// Pass --components to regenerate only the component previews.
import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {renderJSON} from '../rendering-engine/index.mjs';
import {createCatalog} from '../studio/catalog.mjs';
import templates from '../templates/registry.json' with {type:'json'};

const directory=new URL('../frontend/public/thumbnails/',import.meta.url);
const viewport={width:360,height:240};
const componentsOnly=process.argv.includes('--components');

// These collapse or turn tall and narrow on smaller slides.
const widths={'app-screen':480,'record-list':480,table:480,connector:500,comparison:530,row:500,grid:500};

// Show just the rendered component, centered without the slide title or padding.
async function showComponent(page,raw,type){
  const {svg}=renderJSON(raw,{width:widths[type]??360,slideIndex:0});
  await page.setContent('<style>body{margin:0;background:#fff}svg{display:block}</style>'+svg);
  await page.evaluate(async({width,height})=>{
    const margin=20,maxScale=3;
    const svg=document.querySelector('svg');
    const component=svg.querySelector('[data-node]');
    const canvas=svg.querySelector(':scope > rect');
    svg.style.backgroundColor=canvas?.getAttribute('fill')??'#fff';
    // Keep document-level definitions such as embedded diagram fonts.
    const definitions=svg.querySelectorAll(':scope > defs, :scope > style');
    svg.replaceChildren(...definitions,component);
    await document.fonts.ready;
    const box=component.getBBox();
    const scale=Math.min(maxScale,(width-margin*2)/box.width,(height-margin*2)/box.height);
    const w=width/scale,h=height/scale;
    svg.setAttribute('viewBox',[box.x+(box.width-w)/2,box.y+(box.height-h)/2,w,h].join(' '));
    svg.setAttribute('width',width);
    svg.setAttribute('height',height);
  },viewport);
}

await mkdir(directory,{recursive:true});
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport});
  await page.context().setOffline(true);
  for(const entry of createCatalog(templates).entries){
    if(componentsOnly&&entry.category!=='component')continue;
    const raw=await readFile(new URL('../'+entry.source,import.meta.url),'utf8');
    if(entry.category==='component')await showComponent(page,raw,entry.title);
    else{
      const {svg}=renderJSON(raw,{width:entry.category==='reference'?'original':840,slideIndex:0});
      await page.setContent('<style>body{margin:0}svg{display:block;width:360px;height:auto}</style>'+svg);
      await page.evaluate(()=>document.fonts.ready);
    }
    await page.screenshot({type:'jpeg',quality:88,path:fileURLToPath(new URL('json-'+entry.id+'.jpg',directory))});
  }
}finally{await browser.close();}
