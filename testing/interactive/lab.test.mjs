import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after,before,test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {runner} from '../../frontend/interactive/build.mjs';
import {entryFor} from '../../frontend/interactive/catalog.mjs';
import {playback} from '../../frontend/interactive/player.mjs';
import {example} from '../../frontend/interactive/profiles.mjs';

const frames=new Map();
let browser,directory;
let count=0;

before(async()=>{
  directory=await mkdtemp(join(tmpdir(),'studio-lab-contracts-'));
  browser=await chromium.launch();
});
after(async()=>{
  await browser?.close();
  if(directory)await rm(directory,{recursive:true,force:true});
});

async function open(t,id,{state={},data,reducedMotion='reduce',withoutWebGL=false}={}) {
  const group=entryFor(id).group;
  if(!frames.has(group))frames.set(group,await runner(group));
  const doc=example(id);
  if(data)doc.data=data;
  const target=join(directory,id+'-'+(++count)+'.html');
  await writeFile(target,playback(doc,state,'all',frames.get(group)));
  const context=await browser.newContext({offline:true,reducedMotion,viewport:{width:600,height:720}});
  if(withoutWebGL)await context.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...rest) {
      return type.startsWith('webgl')?null:native.call(this,type,...rest);
    };
  });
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
  return {inner,page,summary:inner.locator('#summary')};
}

test('calculator rejects invalid quantities and restores validated input, including zero',async t=>{
  const {inner,summary}=await open(t,'calculator',{state:{price:2,volume:0}});
  const units=inner.getByRole('spinbutton',{name:'Monthly units'});
  assert.match(await summary.textContent(),/^\$0\.00/);
  await units.fill('3.5');
  assert.match(await inner.getByRole('alert').textContent(),/whole number/);
  await units.fill('7');
  assert.match(await summary.textContent(),/^\$14\.00/);
});

test('scenario resets all assumptions and recomputes the impact',async t=>{
  const {inner,summary}=await open(t,'scenario',{state:{visitors:15000,price:42,conversion:4}});
  assert.deepEqual(await inner.locator('.value').allTextContents(),['$11,520.00','$25,200.00','$13,680.00']);
  assert.match(await summary.textContent(),/Conversion · % contributes the most/);
  await inner.getByRole('button',{name:'Restore baseline'}).press('Enter');
  assert.deepEqual(await inner.locator('.value').allTextContents(),['$11,520.00','$11,520.00','$0.00']);
  const fields=await inner.getByRole('slider').evaluateAll(items=>items.map(item=>Number(item.value)));
  assert.deepEqual(fields,[12000,32,3]);
});

test('a compatible briefing snapshot restores an answer and ignores stale steps and choices',async t=>{
  const saved=await open(t,'interactive-brief',{state:{step:1,answers:{0:77,1:1,24:1}}});
  assert.match(await saved.summary.textContent(),/Step 2 of 3.*Stagger existing shifts/);
  assert.equal(await saved.inner.getByRole('button',{name:'Stagger existing shifts'}).getAttribute('aria-pressed'),'true');
  await saved.inner.getByRole('button',{name:'Next'}).press('Enter');
  assert.match(await saved.summary.textContent(),/Step 3 of 3.*Stagger existing shifts/);
  const stale=await open(t,'interactive-brief',{state:{step:77,answers:{1:99}}});
  assert.match(await stale.summary.textContent(),/Step 1 of 3/);
});

test('tokenizer keyboard merges preserve UTF-8 bytes and choice prepares a local follow-up',async t=>{
  const original='café ☕';
  const {inner}=await open(t,'stepper',{data:{text:original,merges:[['c','a'],['f','é']]}});
  const next=inner.getByRole('button',{name:'Next'});
  await next.press('Enter');
  await next.press('Enter');
  assert.equal(await next.isDisabled(),true);
  const byteGroups=(await inner.locator('.token .muted').allTextContents()).flatMap(group=>group.split(' ').map(Number));
  assert.equal(Buffer.from(byteGroups).toString('utf8'),original);
  const choice=await open(t,'choice',{state:{index:1}});
  assert.match(await choice.summary.textContent(),/All teams at once/);
  await choice.inner.getByRole('button',{name:'Prepare follow-up'}).press('Enter');
  const output=choice.inner.getByRole('textbox',{name:'Follow-up for review'});
  assert.match(await output.inputValue(),/My choice is “All teams at once”/);
  assert.equal(await output.evaluate(item=>item.ownerDocument.activeElement===item),true);
});

test('the wave probe can be moved by keyboard and its two sources reconcile',async t=>{
  const {inner,summary}=await open(t,'waves',{state:{wavelength:80,probe:50}});
  const slider=inner.getByRole('slider',{name:'Probe position %',exact:true});
  await slider.press('ArrowRight');
  const report=await summary.textContent();
  assert.match(report,/Probe at 51%/);
  const [a,b,sum]=report.match(/A ([-\d.]+) · B ([-\d.]+) · Sum ([-\d.]+)/).slice(1).map(Number);
  assert.ok(Math.abs(a-Math.sin(2*Math.PI*408/80))<0.006);
  assert.ok(Math.abs(b-Math.cos(2*Math.PI*(800-408)/80))<0.006);
  assert.ok(Math.abs(sum-a-b)<0.015);
});

async function unchanged(canvas) {
  return canvas.evaluate(async canvas=>{
    const before=canvas.toDataURL();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return before===canvas.toDataURL();
  });
}

test('the spirograph starts still for reduced motion and can pause and restart by keyboard',async t=>{
  const still=await open(t,'trajectory',{state:{outer:99,inner:29,pen:10}});
  const canvas=still.inner.locator('canvas');
  assert.match(await still.summary.textContent(),/Outer radius 99 · Rolling radius 29 · Pen offset 10 · Still view/);
  assert.equal(await unchanged(canvas),true);
  await still.inner.getByRole('button',{name:'Play'}).press('Enter');
  const moving=await canvas.evaluate(async canvas=>{
    const before=canvas.toDataURL();
    for(let i=0;i<8;i++) {
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(canvas.toDataURL()!==before)return true;
    }
    return false;
  });
  assert.equal(moving,true);
  await still.inner.getByRole('button',{name:'Pause'}).press('Enter');
  assert.equal(await unchanged(canvas),true);
  await still.inner.getByRole('button',{name:'Restart'}).press('Enter');
  assert.equal(await unchanged(canvas),true);
});

test('without WebGL the gyro uses a labeled, still projection with adjustable tilt',async t=>{
  const {inner,summary}=await open(t,'space-model',{withoutWebGL:true,reducedMotion:'no-preference',state:{tilt:-20,spin:30}});
  assert.match(await summary.textContent(),/2D fallback · Tilt -20 degrees · Spin 30%/);
  assert.equal(await unchanged(inner.locator('canvas')),true);
  await inner.getByRole('slider',{name:'Tilt · degrees',exact:true}).press('ArrowRight');
  assert.match(await summary.textContent(),/2D fallback · Tilt -19 degrees/);
  assert.equal(await unchanged(inner.locator('canvas')),true);
});

test('data explorer handles quoted CSV and reports malformed or invalid rows without stale selection',async t=>{
  const {inner,summary}=await open(t,'data-explorer');
  const upload=inner.locator('input[type=file]');
  const select=label=>inner.getByRole('combobox',{name:label,exact:true});
  const file=async(name,value)=>upload.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(value)});
  await file('counts.csv','city,orders,cost\r\n"Oslo, West",2,9\r\nYork,0x4,8\r\nTokyo,0,-3\r\n');
  await inner.getByText('counts.csv · Local preview only.',{exact:false}).waitFor();
  assert.match(await summary.textContent(),/^2 · 2 valid records.*data rows 2/);
  await inner.getByRole('button',{name:'View record 1',exact:true}).press('Enter');
  assert.equal(await inner.getByRole('button',{name:'View record 1',exact:true}).getAttribute('aria-pressed'),'true');
  await select('Measure').selectOption('cost');
  assert.match(await summary.textContent(),/^14 · 3 valid records/);
  assert.equal(await inner.locator('[aria-pressed=true]').count(),0);
  await file('broken.csv','city,orders\n"unclosed,4\n');
  await inner.getByRole('alert').getByText(/Malformed CSV/).waitFor();
  assert.match(await summary.textContent(),/^14 · 3 valid records/);
  await file('counts.json','[{"city":"Oslo"},{"city":"Tokyo","orders":4},{"city":"Rome","orders":1e15}]');
  await inner.getByText('counts.json · Local preview only.',{exact:false}).waitFor();
  assert.equal(await select('Measure').inputValue(),'orders');
  assert.match(await summary.textContent(),/^4 · 1 valid records.*data rows 1, 3/);
});

test('data explorer restores source-record preferences with no invalid or hidden selection',async t=>{
  const {inner,summary}=await open(t,'data-explorer',{state:{label:'city',value:'growth',
    table:{query:'Tokyo',col:2,direction:-1,selected:0}}});
  assert.match(await summary.textContent(),/^49 · 4 valid records/);
  assert.equal(await inner.getByRole('combobox',{name:'Measure',exact:true}).inputValue(),'growth');
  assert.equal(await inner.getByRole('button',{name:'View record 4',exact:true}).count(),1);
  assert.equal(await inner.locator('[aria-pressed=true]').count(),0);
});

test('incomplete decimal input stays editable and a source date update advances only rolling windows',async t=>{
  const input=await open(t,'input-lab');
  const rate=input.inner.getByRole('textbox',{name:'Jobs per hour'});
  await rate.fill('.');
  assert.equal(await rate.getAttribute('aria-invalid'),'false');
  await rate.fill('0');
  assert.match(await input.summary.textContent(),/^0 jobs over 8 hours/);
  const data={latest:'2024-07-02'};
  const rolling=await open(t,'date-range',{data,state:{latest:'2024-06-30',rolling:7}});
  assert.match(await rolling.summary.textContent(),/Rolling window · 2024-06-26 to 2024-07-02/);
  const fixed=await open(t,'date-range',{data,state:{latest:'2024-06-30',rolling:0,from:'2024-06-01',to:'2024-06-07'}});
  assert.match(await fixed.summary.textContent(),/Fixed dates · 2024-06-01 to 2024-06-07 · Latest 2024-07-02/);
});
