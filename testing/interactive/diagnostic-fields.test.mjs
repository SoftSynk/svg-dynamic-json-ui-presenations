import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after,before,test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {runner} from '../../frontend/interactive/build.mjs';
import {samples,validate} from '../../frontend/interactive/diagnostics/samples.mjs';
import {playback} from '../../frontend/interactive/player.mjs';
import {example} from '../../frontend/interactive/profiles.mjs';

let browser,directory,frame;
let count=0;

before(async()=>{
  directory=await mkdtemp(join(tmpdir(),'studio-diagnostic-fields-'));
  [browser,frame]=await Promise.all([chromium.launch(),runner('diagnostics')]);
});
after(async()=>{
  await browser?.close();
  if(directory)await rm(directory,{recursive:true,force:true});
});

async function open(t,id,{data=samples[id],state={},width=900}={}) {
  const target=join(directory,id+'-'+(++count)+'.html');
  await writeFile(target,playback({...example(id),data},state,'all',frame));
  const context=await browser.newContext({offline:true,viewport:{width,height:720}});
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  t.after(async()=>{
    await context.close();
    assert.deepEqual(errors,[]);
  });
  await page.goto(pathToFileURL(target).href);
  const inner=page.frameLocator('iframe');
  await inner.locator('#content > *').first().waitFor();
  return {inner,summary:inner.locator('#summary')};
}
const color=(locator,property='backgroundColor',pseudo=null)=>
  locator.evaluate((node,[name,part])=>getComputedStyle(node,part)[name],[property,pseudo]);
const fits=inner=>inner.locator('html').evaluate(node=>node.scrollWidth<=node.clientWidth);

const calendar={zone:'America/New_York',date:'2024-06-28',now:'2024-06-29T03:30:00Z',events:[
  {id:'sync',title:'Design sync',start:'2024-06-28T13:00:00Z',end:'2024-06-28T14:00:00Z',tone:'green',video:true,detail:'Review the export flow.'},
  {id:'release',title:'Release',start:'2024-06-29T03:15:00Z',end:'2024-06-29T05:00:00Z',tone:'orange'},
  {id:'check',title:'Final check',start:'2024-06-29T03:45:00Z',end:'2024-06-29T03:50:00Z'},
]};
const waterfall={spans:[
  {id:'http',name:'GET /orders',start:0,end:120,service:'orders-api',status:'ok'},
  {id:'sql',parent:'http',name:'Read orders',start:10,end:90,service:'postgres',status:'error'},
  {id:'cache',parent:'http',name:'Read customer',start:20,end:35,service:'redis',status:'warning'},
]};
const flame={
  frames:[{id:'render',name:'renderOrder',category:'JavaScript'},{id:'layout',name:'layoutRows',category:'Layout'},{id:'other',name:'helper'}],
  samples:[{start:0,duration:2,stack:['render','layout']},{start:2,duration:2,stack:['render','other']}],
};

test('optional diagnostic fields are validated with specific messages',()=>{
  validate('calendar',calendar);
  validate('request-waterfall',waterfall);
  validate('flame-chart',flame);
  const event=patch=>({...calendar,events:[{...calendar.events[0],...patch}]});
  const span=patch=>({spans:[{...waterfall.spans[0],...patch}]});
  for(const now of ['10:30','2024-06-28T10:30',null])assert.throws(()=>validate('calendar',{...calendar,now}),/offset/);
  for(const detail of ['','x'.repeat(501),7])assert.throws(()=>validate('calendar',event({detail})),/detail/);
  assert.throws(()=>validate('calendar',event({video:'yes'})),/video/);
  for(const tone of ['pink',['green']])assert.throws(()=>validate('calendar',event({tone})),/tone/);
  for(const service of ['','x'.repeat(81)])assert.throws(()=>validate('request-waterfall',span({service})),/service/);
  for(const status of [200,'toString',['ok']])assert.throws(()=>validate('request-waterfall',span({status})),/status/);
  const frames=length=>Array.from({length},(_,i)=>({id:String(i),name:'Frame',category:'Group '+i}));
  const samplesFor=[{start:0,duration:1,stack:['0']}];
  validate('flame-chart',{frames:frames(24),samples:samplesFor});
  assert.throws(()=>validate('flame-chart',{frames:frames(25),samples:samplesFor}),/categories/);
  assert.throws(()=>validate('flame-chart',{frames:[{id:'0',name:'Frame',category:''}],samples:samplesFor}),/categories/);
});

test('starters keep their default presentation',async t=>{
  for(const id of ['calendar','request-waterfall','flame-chart']){
    const {inner}=await open(t,id);
    assert.equal(await inner.locator('.diagnostic-now,.diagnostic-status,.diagnostic-legend,[data-tone],[data-category]').count(),0);
    assert.doesNotMatch(await inner.locator('#content').innerText(),/undefined|Service|Status|Video call|In progress|Ended/);
  }
});

test('calendar places now in its time zone and describes a selected call',async t=>{
  const {inner,summary}=await open(t,'calendar',{data:calendar,state:{view:'day'}});
  // 03:30 UTC is still the previous evening in New York.
  assert.match(await inner.locator('.diagnostic-day').innerText(),
    /Design sync[\s\S]*Video call · Ended\s+Review the export flow\.[\s\S]*Release[\s\S]*In progress[\s\S]*Now · 11:30\sPM[\s\S]*Final check/);
  const sync=inner.getByRole('button',{name:/Design sync/});
  assert.notEqual(await color(sync),await color(inner.getByRole('button',{name:/Final check/})));
  await sync.press('Enter');
  assert.equal(await sync.getAttribute('aria-pressed'),'true');
  assert.match(await inner.locator('#content [role=status]').textContent(),
    /America\/New_York · Video call · Ended · Green tone · Review the export flow\.$/);
  assert.match(await summary.textContent(),/Design sync/);
  await inner.getByRole('button',{name:'Next'}).click();
  assert.equal(await inner.locator('.diagnostic-now').count(),0);
});

test('calendar marks an empty current day, and long details fit a narrow month',async t=>{
  const detail='x'.repeat(500);
  const data={...calendar,now:'2024-06-27T16:00:00Z',events:[{...calendar.events[0],detail}]};
  const {inner}=await open(t,'calendar',{data,state:{view:'month',selected:'sync'},width:360});
  const day=inner.locator('.diagnostic-day',{has:inner.locator('.diagnostic-now')});
  assert.match(await day.textContent(),/Jun 27.*No events.*Now · 12:00\sPM/);
  assert.ok(await fits(inner));
});

test('waterfall finds spans by service or status and shows both as text',async t=>{
  const {inner,summary}=await open(t,'request-waterfall',{data:waterfall,width:360});
  const search=inner.getByRole('searchbox',{name:'Search spans'});
  const rows=inner.locator('.diagnostic-timeline button');
  assert.equal(await rows.count(),3);
  await search.fill('POSTGRES');
  assert.equal(await rows.count(),1);
  assert.match(await rows.innerText(),/Read orders[\s\S]*postgres · 80 ms total[\s\S]*Error/);
  await search.fill('warning');
  assert.match(await rows.innerText(),/Read customer[\s\S]*redis[\s\S]*Warning/);
  await rows.press('Enter');
  assert.match(await inner.locator('.diagnostic-detail').innerText(),/Service\s+redis\s+Status\s+Warning/);
  assert.match(await summary.textContent(),/Read customer · redis · Warning · 15 ms direct/);
  assert.ok(await fits(inner));
});

test('flame categories are named in the legend, frames and selection',async t=>{
  const {inner}=await open(t,'flame-chart',{data:flame,width:360});
  const legend=inner.getByRole('list',{name:'Frame categories'}).getByRole('listitem');
  assert.deepEqual(await legend.allTextContents(),['JavaScript','Layout']);
  assert.notEqual(await color(legend.nth(0),'backgroundColor','::before'),await color(legend.nth(1),'backgroundColor','::before'));
  const helper=inner.getByRole('button',{name:/^helper · 2 ms start/});
  const render=inner.getByRole('button',{name:/^renderOrder · JavaScript · 0 ms start/});
  assert.notEqual(await color(helper),await color(render));
  assert.equal(await render.textContent(),'renderOrder · JavaScript');
  await render.press('Enter');
  assert.equal(await render.getAttribute('aria-pressed'),'true');
  assert.match(await inner.locator('.diagnostic-stats').innerText(),/Inclusive\s+4 ms\s+renderOrder · JavaScript/);
  assert.ok(await fits(inner));
});
