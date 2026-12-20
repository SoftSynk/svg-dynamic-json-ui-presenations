// Run node testing/component-thumbnails.mjs, optionally followed by block types to refresh.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {componentEntries} from '../frontend/interactive/catalog.mjs';
import {componentDocument,componentList} from '../frontend/interactive/components.mjs';
import {runner} from '../frontend/interactive/build.mjs';
import {playback} from '../frontend/interactive/player.mjs';

const directory=new URL('../frontend/public/thumbnails/',import.meta.url);
const standalone=new Set(componentEntries.map(({id})=>id));
const wanted=new Set(process.argv.slice(2));
const blocks=componentList.filter(({type})=>!standalone.has(type)&&(!wanted.size||wanted.has(type)));
for(const type of wanted)if(!blocks.some(block=>block.type===type))throw new Error('Unknown block thumbnail: '+type);
const viewport={width:360,height:240};
// Set a natural width before fitting so native controls and responsive layouts can size themselves.
const widths={
  heading:235,text:306,quote:306,badge:90,metric:195,
  'number-input':205,'color-input':160,'date-input':248,toggle:254,
  grid:430,row:380,controls:480,dashboard:680,icon:166,link:96,tooltip:130,button:188,
  checkbox:264,'file-input':280,
};
const frame=await runner('composition');
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport,locale:'en-US',colorScheme:'light',reducedMotion:'reduce'});
  await page.context().setOffline(true);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{
    if(/^https?:/.test(request.url()))errors.push('Unexpected network request: '+request.url());
  });
  const inner=page.frameLocator('iframe');
  await mkdir(directory,{recursive:true});
  for(const {type} of blocks){
    const {doc,state}=componentDocument(type);
    await page.setContent(playback(doc,state,'all',frame));
    const content=inner.locator('#content');
    const countLeaves=node=>node.children?.reduce((count,child)=>count+countLeaves(child),0)??1;
    await content.locator('.composition-view > :first-child').nth(countLeaves(doc.data.blocks[0])-1).waitFor({state:'attached'});
    const alerts=await inner.locator('[role=alert]').filter({hasText:/\S/}).allTextContents();
    if(errors.length||alerts.length)throw new Error(type+' · '+[...errors,...alerts].join('\n'));
    await content.evaluate(async (root,{width,viewport})=>{
      const doc=root.ownerDocument;
      await doc.fonts.ready;
      doc.body.style.overflow='hidden';
      for(const id of ['title','summary'])doc.getElementById(id).style.display='none';
      const main=root.parentElement;
      Object.assign(main.style,{
        position:'absolute',margin:'0',padding:'0',width:width+'px',transformOrigin:'top left',
      });
      // The templates can repaint after the column resizes.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const height=root.getBoundingClientRect().height;
      const scale=Math.min((viewport.width-48)/width,(viewport.height-32)/height,1.4);
      main.style.left=(viewport.width-width*scale)/2+'px';
      main.style.top=(viewport.height-height*scale)/2+'px';
      main.style.transform='scale('+scale+')';
    },{width:widths[type]??312,viewport});
    await page.screenshot({
      type:'jpeg',quality:88,path:fileURLToPath(new URL('block-'+type+'.jpg',directory)),
    });
  }
  console.log('Rendered '+blocks.length+' standalone block thumbnails.');
}finally{
  await browser.close();
}
