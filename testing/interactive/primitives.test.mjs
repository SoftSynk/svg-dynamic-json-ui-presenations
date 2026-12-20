import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {after,before,test} from 'node:test';
import {fileURLToPath} from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import {chromium} from 'playwright';
import {primitives,validatePrimitive} from '../../frontend/interactive/composition/primitives.mjs';

const source = new URL('../../frontend/interactive/',import.meta.url);
const read = path => readFile(new URL(path,source),'utf8');
const starter = type => structuredClone(primitives.find(item=>item.type === type).data);
const rejects = (type,data,pattern=/^Check /) => assert.throws(()=>validatePrimitive(type,data),error => {
  assert.match(error.message,pattern,type + ' ' + error.message);
  return true;
},type + ' accepted ' + JSON.stringify(data)?.slice(0,160));
const inputs = primitives.filter(item=>item.family === 'Inputs').map(item=>item.type);
const markup = '<img src=x onerror=alert(1)></script><script>alert(2)</script>';

test('every primitive has a distinct type, complete metadata and a valid plain starter',async () => {
  const taken = new Set([...JSON.parse(await read('registry.json')).map(entry=>entry.id),'stack','grid','panel','disclosure','switcher']);
  assert.equal(new Set(primitives.map(item=>item.type)).size,primitives.length);
  for (const item of primitives) {
    assert.deepEqual(Object.keys(item),['type','title','family','description','data']);
    assert.match(item.type,/^[a-z]+(-[a-z]+)*$/);
    assert.ok(!taken.has(item.type),item.type);
    assert.ok([item.title,item.family,item.description].every(text=>text.trim()));
    assert.deepEqual(JSON.parse(JSON.stringify(item.data)),item.data);
    assert.equal(validatePrimitive(item.type,item.data),undefined);
  }
  for (const type of ['heading','text','callout','metric','divider','list','table','progress','badge','facts','code','checklist',
    'slider','number-input','select','segmented','toggle','date-input','text-input']) assert.ok(primitives.some(item=>item.type === type),type);
});

test('every primitive rejects other containers, unknown fields and missing required fields',() => {
  const optional = {callout:['tone'],quote:['source'],code:['language'],badge:['tone'],metric:['context'],
    'text-area':['description'],'number-input':['step','unit'],slider:['step','unit'],'date-input':['min','max'],toggle:['description']};
  for (const {type} of primitives) {
    for (const value of [undefined,null,[],'text',7,true,new Date(0),new Map(),Object.create(starter(type))]) rejects(type,value);
    for (const key of ['onclick','html','class','style','href','src','expression','__proto__','constructor']) {
      rejects(type,JSON.parse(JSON.stringify(starter(type)).replace(/\}$/,(type === 'divider' ? '' : ',') + JSON.stringify(key) + ':"x"}')));
    }
    rejects(type,{...starter(type),[Symbol('hidden')]:1});
    for (const key of Object.keys(starter(type))) {
      const {[key]:_,...rest} = starter(type);
      if (optional[type]?.includes(key)) validatePrimitive(type,rest);
      else rejects(type,rest);
      for (const value of [null,undefined,{},()=>1,NaN]) rejects(type,{...starter(type),[key]:value});
    }
  }
  for (const type of ['constructor','toString','__proto__','script','stack',undefined,null,{}]) rejects(type,{},/registered primitive/);
});

test('nested records are strict, dense and bounded',() => {
  for (const [type,key] of [['facts','items'],['bars','items'],['steps','items'],['checklist','items'],['search-list','items'],
    ['select','options'],['segmented','options']]) {
    const data = starter(type);
    const [first] = data[key];
    rejects(type,{...data,[key]:[{...first,onclick:'x'},...data[key].slice(1)]},/onclick/);
    rejects(type,{...data,[key]:[...data[key],null]});
    rejects(type,{...data,[key]:[]});
    const sparse = [...data[key]];
    sparse.length += 1;
    rejects(type,{...data,[key]:sparse});
    rejects(type,{...data,[key]:Array.from({length:201},(_,i)=>({...first,label:'Item ' + i}))});
  }
  for (const type of ['bars','checklist','select','segmented']) {
    const key = type === 'bars' || type === 'checklist' ? 'items' : 'options';
    const data = starter(type);
    rejects(type,{...data,[key]:[...data[key],data[key][0]]},/different label/);
  }
  rejects('list',{items:Array(3)});
  rejects('list',{items:['Valid',4]});
  rejects('list',{items:Array(201).fill('Item')});
});

test('text, numbers, dates and choices reject unusable values with the field named',() => {
  for (const text of ['','  ','x'.repeat(161),'null\0byte','\ud800','two\nlines']) rejects('heading',{text},/heading\.text/);
  validatePrimitive('text',{text:'First line\n\nSecond line'});
  validatePrimitive('heading',{text:markup});
  rejects('text',{text:'x'.repeat(10001)});
  rejects('callout',{text:'Note',tone:'red'},/info, success, warning/);
  rejects('badge',{text:'Draft',tone:'constructor'});
  for (const value of [Infinity,NaN,1e13,'',true]) rejects('metric',{label:'Orders',value});
  for (const value of [0,-4.5,'4.2k']) validatePrimitive('metric',{label:'Orders',value});
  for (const value of [-1,100.1,'72',Infinity]) rejects('progress',{label:'Task',value});
  rejects('bars',{label:'Amounts',items:[{label:'Loss',value:-2}]});
  for (const rows of [[],[['Online']],[['Online',1,2]],[['Online',null]],[['Online',Infinity]],[['Online',{html:'x'}]]]) {
    rejects('table',{columns:['Channel','Orders'],rows,caption:'Orders'},/table\.rows/);
  }
  rejects('table',{columns:Array(13).fill('A'),rows:[Array(13).fill(1)],caption:'Wide'});
  rejects('table',{columns:['A'],rows:Array(501).fill([1]),caption:'Long'});
  rejects('steps',{items:[{label:'One',status:'current'},{label:'Two',status:'current'}]},/one current/);

  for (const type of ['slider','number-input']) {
    const base = {label:'Amount',value:0,min:0,max:1};
    validatePrimitive(type,{...base,value:0.3,step:0.1});
    validatePrimitive(type,{...base,min:-2,value:-1});
    for (const bad of [{value:0.35,step:0.1},{value:2},{min:1},{min:3,max:2},{step:0},{step:-1},{step:5},{step:1e-9},{max:Infinity},{value:'0'}]) {
      rejects(type,{...base,...bad});
    }
  }
  for (const value of ['2024-02-30','2024-6-1','June',20240601]) rejects('date-input',{label:'Date',value});
  validatePrimitive('date-input',{label:'Date',value:''});
  rejects('date-input',{label:'Date',value:'2024-05-31',min:'2024-06-01'});
  rejects('date-input',{label:'Date',value:'',min:'2024-06-02',max:'2024-06-01'});
  for (const value of ['red','#fff','url(x)','#364ba5;']) rejects('color-input',{label:'Color',value});
  for (const type of ['select','segmented']) {
    rejects(type,{...starter(type),value:'Elsewhere'},/label of one option/);
    rejects(type,{...starter(type),options:starter(type).options.slice(0,1)});
  }
  rejects('toggle',{label:'On',value:'true'});
  rejects('text-input',{label:'Name',value:'x'.repeat(501)});
});

test('primitive styles stay scoped and contain no external resource',async () => {
  const css = (await read('composition/primitive.css')).replace(/\/\*[\s\S]*?\*\//g,'');
  assert.doesNotMatch(css,/url\(|@import|:root|:host|<|#[\da-f]{3,8}\b/i);
  for (const [,selectors] of css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)) {
    // Commas inside :is() and :not() belong to one selector.
    for (const selector of selectors.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g,'').split(',')) assert.match(selector.trim(),/^\.primitive/);
  }
  assert.doesNotMatch(await read('composition/primitive-view.mjs'),/innerHTML|insertAdjacent|outerHTML|\beval\b|new Function|import\(/);
});

let browser;
let html;
before(async () => {
  const {build} = createRequire(new URL('../package.json',source))('esbuild');
  const result = await build({absWorkingDir:fileURLToPath(source),bundle:true,write:false,format:'iife',target:'es2022',stdin:{
    resolveDir:fileURLToPath(source),contents:`
      import {mountPrimitive} from './composition/primitive-view.mjs';
      window.saved = {}; window.saves = 0; window.summaries = {};
      window.show = entries => entries.map(({block,state={}}) => {
        const root = document.createElement('section');
        root.id = block.id;
        document.getElementById('content').append(root);
        const cleanup = mountPrimitive(root,block,{state,signal:new AbortController().signal,
          summary(text){window.summaries[block.id]=text;},save(next){window.saves++;window.saved[block.id]=next;}});
        return typeof cleanup;
      });`}});
  const script = result.outputFiles[0].text;
  const {light,dark} = JSON.parse(await read('../../design-system/tokens.json'));
  const css = ':root{' + light.chart.map((value,i)=>'--series-' + (i+1) + ':light-dark(' + value + ',' + dark.chart[i] + ')').join(';') + '}\n'
    + await read('runtime.css') + '\n' + await read('composition/primitive.css');
  const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src data:; script-src ${hash(script)}; style-src ${hash(css)}"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Primitives</title><link rel="icon" href="data:,"><style>${css}</style></head><body><main><h1>Primitives</h1><div id="content"></div></main><script>${script}</script></body></html>`;
  browser = await chromium.launch();
});
after(()=>browser?.close());

async function open(t,entries,options={}) {
  const context = await browser.newContext({viewport:{width:800,height:900},...options});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror',error=>problems.push(error.message));
  page.on('console',message=>message.type() === 'error' && problems.push(message.text()));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems,[]);
  });
  await page.route('https://primitives.test/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://primitives.test/');
  page.kinds = await page.evaluate(list=>window.show(list),entries);
  return page;
}
const block = (type,data=starter(type),id=type) => ({id,type,data});
const saved = (page,id) => page.evaluate(key=>window.saved[key],id);
const summary = (page,id) => page.evaluate(key=>window.summaries[key],id);

test('every starter mounts twice with unique ids, linked descriptions and no save',async t => {
  const page = await open(t,['a','b'].flatMap(copy=>primitives.map(({type,data})=>({block:block(type,data,copy + '-' + type)}))));
  const state = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(node=>node.id);
    const missing = [...document.querySelectorAll('[aria-describedby],[aria-labelledby],[for]')].flatMap(node =>
      ['aria-describedby','aria-labelledby','for'].flatMap(name=>(node.getAttribute(name) ?? '').split(' ').filter(Boolean)))
      .filter(id=>!document.getElementById(id));
    return {duplicates:ids.length-new Set(ids).size,missing,empty:[...document.querySelectorAll('#content>section')].filter(node=>!node.children.length).length,
      saves:window.saves,summaries:Object.keys(window.summaries).length,checked:document.querySelectorAll('[type=radio]:checked').length};
  });
  assert.deepEqual(state,{duplicates:0,missing:[],empty:0,saves:0,summaries:inputs.length*2,checked:2});
  assert.equal(page.kinds.filter(kind=>kind === 'function').length,4);
});

for (const colorScheme of ['light','dark']) for (const width of [320,900]) test(`starters pass axe and fit ${width} px in ${colorScheme}`,async t => {
  const tones = ['badge','callout'].flatMap(type=>['neutral','info','success','warning'].filter(tone=>type === 'badge' || tone !== 'neutral')
    .map(tone=>({block:block(type,{text:'Ready for review',tone},type + '-' + tone)})));
  const page = await open(t,[...primitives.map(({type,data})=>({block:block(type,data)})),...tones],{colorScheme,viewport:{width,height:900},hasTouch:width === 320,isMobile:width === 320});
  const {violations} = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(violations.map(item=>item.id + ' ' + item.nodes.map(node=>node.target).join(' | ')),[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  if (width === 320) {
    assert.ok(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches));
    const small = await page.locator('button,select,textarea,input:not([type=checkbox],[type=radio]),.primitive label:has([type=checkbox],[type=radio])')
      .evaluateAll(nodes=>nodes.filter(node=>node.getBoundingClientRect().height < 43.5).map(node=>node.outerHTML));
    assert.deepEqual(small,[]);
  }
  if (process.env.PRIMITIVE_SHOTS) await page.screenshot({path:process.env.PRIMITIVE_SHOTS + '/' + colorScheme + '-' + width + '.png',fullPage:true});
});

test('keyboard changes save private state that restores one instance only',async t => {
  const page = await open(t,inputs.flatMap(type=>[{block:block(type)},{block:block(type,undefined,type + '-twin')}]));
  const at = id => page.locator('[id="' + id + '"]');
  await at('text-input').getByRole('textbox',{name:'Report name'}).fill(markup);
  await at('text-area').getByRole('textbox',{name:'Review note'}).fill('First\nSecond');
  await at('number-input').getByRole('spinbutton',{name:'Team size, people'}).press('ArrowUp');
  await at('slider').getByRole('slider',{name:'Discount'}).press('ArrowRight');
  await at('date-input').getByLabel('Delivery date').fill('2024-07-04');
  await at('color-input').getByLabel('Label color').fill('#112233');
  await at('select').getByRole('combobox',{name:'Delivery speed'}).selectOption('Express');
  await at('segmented').getByRole('radio',{name:'Pilot'}).press('ArrowRight');
  await at('toggle').getByRole('switch',{name:'Weekly summary'}).press('Space');
  await at('checklist').getByRole('checkbox',{name:'Confirm the owner'}).press('Space');
  await at('search-list').getByRole('searchbox',{name:'Search apps'}).fill('android');
  const expected = {'text-input':{value:markup},'text-area':{value:'First\nSecond'},'number-input':{value:9},slider:{value:20},
    'date-input':{value:'2024-07-04'},'color-input':{value:'#112233'},select:{value:'Express'},segmented:{value:'Phased'},
    toggle:{value:false},checklist:{checked:[0,2]},'search-list':{query:'android'}};
  assert.deepEqual(await page.evaluate(()=>window.saved),expected);
  assert.equal(await at('select').locator('p').textContent(),'Arrives the next working day for an added fee.');
  assert.deepEqual(await at('segmented').locator('p:visible').allTextContents(),['Teams join in three groups.']);
  assert.equal(await at('segmented-twin').getByRole('radio',{name:'Pilot'}).isChecked(),true);
  assert.equal(await at('slider').getByRole('slider').getAttribute('aria-valuetext'),'20%');
  assert.equal(await at('search-list').locator('li:visible').count(),2);
  assert.equal(await page.locator('img').count(),0);

  const restored = await open(t,inputs.map(type=>({block:block(type),state:expected[type]})));
  for (const type of inputs) assert.equal(await summary(restored,type),await summary(page,type),type);
  assert.equal(await restored.evaluate(()=>window.saves),0);
  assert.equal(await restored.getByRole('spinbutton').inputValue(),'9');
  assert.equal(await restored.getByRole('switch').isChecked(),false);
  assert.equal(await restored.getByRole('textbox',{name:'Report name'}).inputValue(),markup);
});

test('unfinished entries show one message, keep the last valid value and recover',async t => {
  const page = await open(t,[{block:block('number-input')},{block:block('date-input')},
    {block:block('number-input',{label:'Rate',value:0.3,min:0,max:1,step:0.1},'rate')}]);
  const size = page.getByRole('spinbutton',{name:'Team size, people'});
  await size.fill('20');
  await size.fill('');
  assert.equal(await size.getAttribute('aria-invalid'),'true');
  assert.equal(await page.locator('#number-input .primitive-error').textContent(),'Enter 1 to 50 people.');
  await size.fill('51');
  assert.deepEqual(await saved(page,'number-input'),{value:20});
  assert.match(await summary(page,'number-input'),/Enter 1 to 50/);
  await size.fill('50');
  assert.equal(await size.getAttribute('aria-invalid'),'false');
  assert.deepEqual(await saved(page,'number-input'),{value:50});
  const date = page.getByLabel('Delivery date');
  await date.fill('2025-01-01');
  assert.equal(await date.getAttribute('aria-invalid'),'true');
  assert.equal(await saved(page,'date-input'),undefined);
  await date.fill('');
  assert.deepEqual(await saved(page,'date-input'),{value:''});
  const rate = page.getByRole('spinbutton',{name:'Rate'});
  await rate.fill('0.35');
  assert.equal(await page.locator('#rate .primitive-error').textContent(),'Enter 0 to 1 in steps of 0.1.');
  await rate.fill('0.7');
  assert.deepEqual(await saved(page,'rate'),{value:0.7});
});

test('unusable saved state falls back to the starter',async t => {
  const states = [{value:{}},{value:null},{value:'Elsewhere\0'},{value:1e9,checked:[9],query:7},{checked:[0,0]},{checked:'0'},{checked:[-1.5]},{other:true}];
  const page = await open(t,[...inputs.map(type=>({block:block(type)})),
    ...states.flatMap((state,i)=>inputs.map(type=>({block:block(type,undefined,type + i),state})))]);
  for (const type of inputs) for (const i of states.keys()) assert.equal(await summary(page,type + i),await summary(page,type),type + ' ' + i);
});

test('markup stays text, long content fits and overflow gains a keyboard stop',async t => {
  const long = 'Unbroken'.repeat(14);
  const options = ['A','B','C'].map(label=>({label:label + ' ' + long.slice(0,70),description:markup}));
  const page = await open(t,[
    ...['heading','text','callout','badge'].map(type=>({block:block(type,{text:type === 'badge' ? markup.slice(0,60) : markup})})),
    {block:block('quote',{text:long,source:markup})},
    {block:block('code',{code:markup + long,language:markup.slice(0,40)})},
    {block:block('metric',{label:long,value:'9'.repeat(80),context:markup})},
    {block:block('facts',{items:[{label:long,value:long},{label:'Balance',value:-1234567.25}]})},
    {block:block('list',{items:[markup,long]})},
    {block:block('table',{columns:['Name','First','Second'],rows:[[markup,1200,long],['Plain',-3,long]],caption:'Wide records'})},
    {block:block('progress',{label:long,value:33.5})},
    {block:block('bars',{label:markup,items:[{label:long,value:0},{label:'Other',value:0}],unit:'ms'})},
    {block:block('steps',{items:[{label:long,status:'current',description:markup}]})},
    {block:block('select',{label:long,value:options[0].label,options})},
    {block:block('segmented',{label:long,value:options[0].label,options})},
    {block:block('toggle',{label:long,value:true})},
    {block:block('checklist',{label:markup,items:[{label:long}]})},
    {block:block('search-list',{label:long,items:[{label:long,description:markup}]})},
    {block:block('number-input',{label:long,value:1e12,min:0,max:1e12,step:1e6,unit:'units per working day'})},
  ],{viewport:{width:320,height:800}});
  assert.equal(await page.locator('#content :is(img,script,a)').count(),0);
  assert.equal(await page.locator('#heading h2').textContent(),markup);
  assert.equal(await page.locator('#code code').textContent(),markup + long);
  const [content,available] = await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);
  assert.ok(content <= available,content + ' > ' + available);
  assert.equal(await page.getByRole('group',{name:'Wide records'}).getAttribute('tabindex'),'0');
  assert.equal(await page.locator('#code pre').getAttribute('tabindex'),'0');
  assert.deepEqual(await page.locator('#table th').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).textAlign)),['left','right','left']);
  assert.deepEqual(await page.locator('#facts dd').last().textContent(),'-1,234,567.25');
  assert.deepEqual(await page.locator('.primitive-bar').evaluateAll(nodes=>nodes.map(node=>node.style.width)),['0%','0%']);
  const roomy = await open(t,[{block:block('table')}]);
  assert.equal(await roomy.locator('#table [tabindex]').count(),0);
});

test('mounting validates the block again',async t => {
  const page = await open(t,[]);
  for (const bad of [{id:'x',type:'script',data:{}},{id:'x',type:'heading',data:{text:'Hi',html:'x'}}]) {
    await assert.rejects(page.evaluate(item=>{window.show([{block:item}]);},bad),/registered primitive|heading\.html/);
  }
});
