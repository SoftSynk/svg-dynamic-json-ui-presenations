// Exercise the actual exported files with outbound network access disabled.
// Use --thumbnails to deliberately refresh the reviewed library images.
// Use --components to exercise each component as a standalone block in a composition.
import {chromium,firefox,webkit} from 'playwright';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {htmlEntries} from '../frontend/interactive/catalog.mjs';
import {example,parseHtml,sourceFor} from '../frontend/interactive/profiles.mjs';
import {runner} from '../frontend/interactive/build.mjs';
import {fragment,editableSource} from '../frontend/interactive/authoring.mjs';
import {playback} from '../frontend/interactive/player.mjs';
import {componentList,componentDocument} from '../frontend/interactive/components.mjs';
import assert from 'node:assert/strict';

const args=process.argv.slice(2);
const thumbs=args.includes('--thumbnails');
const components=args.includes('--components');
const filters=args.filter(arg=>!arg.startsWith('--'));
if(thumbs&&components)throw new Error('Thumbnail generation requires library examples.');
const entries=(components?componentList.map(({type})=>({
  id:type,group:'composition',doc:()=>componentDocument(type).doc,
})):htmlEntries.map(({id,group})=>({id,group,doc:()=>example(id)})));
for(const filter of filters){
  if(!entries.some(({id,group})=>id===filter||group===filter))throw new Error('Unknown entry or group: '+filter);
}
const selected=entries.filter(({id,group})=>!filters.length||filters.includes(group)||filters.includes(id));
const dir=await mkdtemp(join(tmpdir(),'studio-offline-'));
const images=fileURLToPath(new URL('../frontend/public/thumbnails/',import.meta.url));
if(thumbs)await mkdir(images,{recursive:true});
const engine=args.includes('--webkit')?webkit:args.includes('--firefox')?firefox:chromium;
const browser=await engine.launch().catch(async error=>{
  await rm(dir,{recursive:true,force:true});
  throw error;
});
const frames=new Map();
// Frame the same player output used in Studio, with room for the visible labels.
async function frameComponent(content,group){
  await content.evaluate(async (root,group)=>{
    const document=root.ownerDocument;
    const main=root.parentElement;
    document.getElementById('title').hidden=true;
    document.getElementById('summary').hidden=true;
    document.body.style.overflow='hidden';
    const usesWideLayout=root.querySelector('.ana-facets, .map-diagram-node');
    const targetWidth=usesWideLayout?700:group==='lab'?620:520;
    Object.assign(main.style,{
      position:'absolute',margin:'0',padding:'0',width:targetWidth+'px',transformOrigin:'top left',
    });

    // Responsive SVGs use a resize observer to redraw their axes and labels.
    await document.fonts.ready;
    for(let frame=0;frame<3;frame++)await new Promise(resolve=>requestAnimationFrame(resolve));
    let focus=root;
    if(group==='analytics'){
      focus=root.querySelector('.ana-frame')??root;
      for(const detail of root.querySelectorAll('.ana-controls, .ana-detail, .ana-note, .ana-table'))detail.hidden=true;
    }else if(group==='maps'&&root.querySelector('.map-svg')){
      focus=root.querySelector('.map-view');
      for(const row of focus.children){
        if(!row.matches('.map-svg, .map-legend, .map-milestones'))row.hidden=true;
      }
    }else if(group==='lab'){
      focus=root.querySelector('.sim-stage')??root;
    }

    const gutter=26;
    const availableWidth=window.innerWidth-2*gutter;
    const availableHeight=window.innerHeight-2*gutter;
    const mainBox=main.getBoundingClientRect();
    const focusBox=focus.getBoundingClientRect();
    const widthScale=availableWidth/focusBox.width;
    // For long UI examples, show the first panel or rows at a legible scale.
    const isPlot=focus!==root||Boolean(root.querySelector('.map-svg'));
    const heightScale=availableHeight/focusBox.height;
    const scale=Math.min(widthScale,isPlot?heightScale:Math.max(heightScale,widthScale*.85),1.45);
    const left=(window.innerWidth-focusBox.width*scale)/2-(focusBox.left-mainBox.left)*scale;
    const top=Math.max(gutter,(window.innerHeight-focusBox.height*scale)/2)-(focusBox.top-mainBox.top)*scale;
    Object.assign(main.style,{left:left+'px',top:top+'px',transform:'scale('+scale+')'});

    if(focus!==root){
      const offset=Math.max(0,focusBox.top-mainBox.top);
      const after=Math.max(0,mainBox.bottom-focusBox.bottom);
      // Keep just the measured plot or canvas and its legend.
      main.style.clipPath='inset('+offset+'px 0 '+after+'px)';
    }else if(focusBox.height*scale>availableHeight){
      const visible=availableHeight/scale;
      const fade=Math.max(0,visible-18/scale);
      main.style.maskImage='linear-gradient(#000 '+fade+'px, transparent '+visible+'px)';
    }
  },group);
}


const issues=[];
const pages=new Map();
let current;

async function openPage(viewport,deviceScaleFactor){
  const page=await browser.newPage({viewport,deviceScaleFactor,reducedMotion:'reduce'});
  page.setDefaultTimeout(3500);
  page.on('pageerror',error=>issues.push([current,error.message]));
  page.on('console',event=>{
    if(event.type()==='error')issues.push([current,event.text().slice(0,200)]);
  });
  page.on('request',req=>{if(/^https?:/.test(req.url()))issues.push([current,'Network request']);});
  await page.context().setOffline(true);
  return page;
}

try {
  for (const {id,group,doc:documentFor} of selected) {
    current=id;
    const compositionThumb=thumbs&&group==='composition';
    try{
      const viewport=compositionThumb?{width:900,height:600}:{width:720,height:480};
      if(!pages.has(compositionThumb)){
        pages.set(compositionThumb,await openPage(viewport,compositionThumb?0.4:thumbs?0.5:1));
      }
      const page=pages.get(compositionThumb);
      const doc=documentFor();
      if(!frames.has(group))frames.set(group,await runner(group));
      const frame=frames.get(group);
      const out=playback(doc,{},'all',frame);
      const inline=fragment(doc,frame);
      assert.deepEqual(parseHtml(await editableSource(inline,()=>frame)),doc);
      assert.deepEqual(parseHtml(sourceFor(doc)),doc);
      const path=join(dir,id+'.html');
      await writeFile(path,out);
      await page.goto(pathToFileURL(path).href);
      const inner=page.frameLocator('iframe');
      const rendered=group==='composition'?'#content .composition-view > *':'#content > *';
      await inner.locator(rendered).first().waitFor({state:'attached'});
      if(thumbs){
        if(group!=='composition')await frameComponent(inner.locator('#content'),group);
        await page.screenshot({type:'jpeg',quality:88,path:join(images,id+'.jpg')});
        if(group!=='composition')await page.reload();
        await inner.locator(rendered).first().waitFor({state:'attached'});
      }
      if(args.includes('--sizes')) {
        for(const theme of ['light','dark']) {
          await page.emulateMedia({colorScheme:theme});
          for(const width of [320,360,736,768,840,1024,1280]){
            await page.setViewportSize({width,height:780});
            const extra=await inner.locator('main').evaluate(async main=>{
              await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
              return main.ownerDocument.documentElement.scrollWidth-innerWidth;
            });
            if(extra>1)issues.push([id,theme,width,'Overflow',extra]);
          }
        }
        await page.setViewportSize(viewport);
        await page.emulateMedia({colorScheme:'light'});
      }
      await inner.locator('#content').evaluate((root,requiresControl)=>{
        const visible=el=>el.getClientRects().length>0&&!el.disabled;
        const interactive=Array.from(root.querySelectorAll('input:not([type=file]),select,button,[role=button],summary')).filter(visible);
        const item=interactive.find(el=>el.matches('select,input:not([type=color])'))||
          interactive.find(el=>el.getAttribute('aria-pressed')!=='true')||interactive[0];
        if(!item){
          if(requiresControl)throw Error('No interactive element');
          return;
        }
        if(item.matches('select')){
          item.selectedIndex=(item.selectedIndex+1)%item.options.length;
          item.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(item.matches('input:not([type=checkbox],[type=radio])')){
          if(item.matches('[type=number],[type=range]'))item.value='0';
          else if(item.matches('[type=date]'))item.value='2024-06-12';
          else item.value='Review';
          item.dispatchEvent(new Event('input',{bubbles:true}));
          item.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(item.click)item.click();
        else item.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      },!components);
      const alerts=group==='composition'?'#summary[role=alert], #content [role=alert]':'#summary[role=alert]';
      const alert=await inner.locator(alerts).filter({hasText:/\S/}).allTextContents();
      if(alert.length)issues.push([id,...alert]);
      await writeFile(path,inline);
      await page.goto(pathToFileURL(path).href+'?inline');
      await page.locator(doc.id==='request-volume'?'output':rendered).first().waitFor({state:'attached'});
      const inlineAlert=group==='composition'?await page.locator(alerts).filter({hasText:/\S/}).allTextContents():[];
      if(inlineAlert.length)issues.push([id,'Inline',...inlineAlert]);
      console.log(id,Buffer.byteLength(out),Buffer.byteLength(inline));
    } catch(e) {
      issues.push([id,e.message.slice(0,220)]);
      // A timed-out navigation can still be running when the next example starts.
      const page=pages.get(compositionThumb);
      pages.delete(compositionThumb);
      await page?.close();
    }
  }
} finally {
  await browser.close();
  await rm(dir,{recursive:true,force:true});
}
assert.deepEqual(issues,[]);
console.log('Checked '+selected.length+(components?' composition blocks.':' HTML examples.'));
