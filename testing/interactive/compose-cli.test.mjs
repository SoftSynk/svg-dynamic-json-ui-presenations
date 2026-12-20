import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {link,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {htmlEntries} from '../../frontend/interactive/catalog.mjs';
import {example,parseHtml,sourceFor} from '../../frontend/interactive/profiles.mjs';
import {compose} from '../../frontend/interactive/authoring.mjs';
import {unknownFields} from '../../frontend/interactive/unknown-fields.mjs';

const script=fileURLToPath(new URL('../../frontend/scripts/interactive.mjs',import.meta.url));
const cli=(...args)=>execFileSync(process.execPath,[script,...args],{encoding:'utf8',stdio:'pipe'});
const title='Library renewal & audience reach';
const blocks=[
  {id:'overview',type:'grid',children:[
    {id:'members',type:'metric',data:{label:'Active memberships',value:1392,context:'As of 4 May'}},
    {id:'renewed',type:'progress',data:{label:'Renewed this quarter',value:67}},
  ]},
  {id:'print-projection',type:'calculator',title:'Estimate print costs',data:{price:0.047,volume:1600}},
  {id:'mailing-options',type:'switcher',children:[
    {id:'neighborhood',type:'text',title:'Neighborhoods',data:{text:'Include the North Annex.'}},
    {id:'existing',type:'text',title:'Existing members',data:{text:'Online-only records include a literal </script> marker.'}},
  ]},
];
const draft={title,blocks};

test('CLI lists composable blocks and prints valid examples',()=>{
  const list=JSON.parse(cli('components'));
  const types=new Set(list.map(entry=>entry.type));
  assert.equal(types.size,list.length);
  assert.ok(list.every(({title,family,description})=>title&&family&&description));
  for(const {id,group} of htmlEntries) assert.equal(types.has(id),group!=='composition',id);
  assert.ok(['text','metric','grid','switcher'].every(type=>types.has(type)));
  for(const type of ['calculator','grid','text']){
    const sample=JSON.parse(cli('component',type));
    assert.equal(sample.type,type);
    assert.ok(sample.id);
    assert.ok(type==='grid'?Array.isArray(sample.children):sample.data);
  }
  assert.throws(()=>cli('component','no-such-block'));
});

test('compose API preserves plain JSON and rejects values JSON.stringify would lose',()=>{
  assert.deepEqual(parseHtml(compose(draft)),{id:'composition',title,data:{blocks}});
  const circular={}; circular.self=circular;
  const sparse=Array(1);
  const accessor={get field(){throw new Error('should be rejected before invoking accessor');}};
  const invalid=[
    NaN, Infinity, 1n, undefined, new Date(), new Map(), sparse, circular, accessor,
    {[Symbol('field')]:'invisible'},
    JSON.parse('{"constructor":{}}'),
  ];
  for(const value of invalid){
    assert.throws(()=>compose({...draft,blocks:[
      {id:'projection',type:'calculator',data:{price:0.05,volume:400,extra:value}},
    ]}));
  }
  assert.throws(()=>compose({...draft,blocks:[{...blocks[1],extra:true}]}));
  assert.throws(()=>compose({...draft,title:'Unpaired \ud800'}));
});

test('a new composition can be checked, reimported from inline, and played with all its data',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'compose-cli-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const input=join(dir,'renewal.json'),source=join(dir,'source.html');
  const inline=join(dir,'inline.html'),player=join(dir,'player.html');
  await writeFile(input,JSON.stringify(draft));

  const output=cli('compose',input);
  assert.match(output,/data-template="composition" data-version="1"/);
  assert.ok(output.includes('\\u003c/script> marker'));
  assert.deepEqual(parseHtml(output),{id:'composition',title,data:{blocks}});
  cli('compose',input,source);
  assert.equal(await readFile(source,'utf8'),output);
  assert.equal(output,compose(draft));
  assert.match(cli('check',source),/Valid · composition · v1/);
  cli('inline',source,inline);
  assert.match(cli('check',inline),/Valid · composition · v1/);
  cli('export',source,player);
  const playback=await readFile(player,'utf8');
  assert.match(playback,/^<!doctype html>/);
  assert.ok(playback.includes('Include the North Annex.'));
  assert.ok(playback.includes('Online-only records'));
});

test('compose rejects invalid envelopes and content before replacing any file',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'compose-invalid-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const input=join(dir,'draft.json'),output=join(dir,'output.html'),alias=join(dir,'linked.html');
  await writeFile(output,'keep this file');
  await writeFile(input,JSON.stringify(draft));
  await link(input,alias);
  assert.throws(()=>cli('compose',input,alias),/different output/);
  const invalid=[
    JSON.stringify({...draft,html:'<script>'}),
    JSON.stringify({...draft,title:42}),
    '{"title":"Invalid","blocks":[],"__proto__":{}}',
    '{"title":"Invalid","blocks":[{"id":"x","type":"calculator","data":{"price":0,"volume":1e999}}]}',
    '{"title":"Invalid","blocks":[{"id":"x","type":"text","data":{"text":"safe","constructor":{}}}]}',
    JSON.stringify({...draft,blocks:[blocks[0],blocks[0]]}),
    JSON.stringify({...draft,title:'x'.repeat(161)}),
    ' '.repeat(1_000_001),
    new Uint8Array([0xff]),
  ];
  for(const raw of invalid){
    await writeFile(input,raw);
    assert.throws(()=>cli('compose',input,output));
    assert.equal(await readFile(output,'utf8'),'keep this file');
  }
});

/** Starter data for a component with one change applied. */
const changed=(type,change)=>{
  const {data}=example(type);
  change(data);
  return data;
};

test('compose and check warn about unused component fields on stderr only',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'compose-warnings-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const input=join(dir,'draft.json'),source=join(dir,'source.html'),inline=join(dir,'inline.html');
  const run=(...args)=>{
    const {status,stdout,stderr}=spawnSync(process.execPath,[script,...args],{encoding:'utf8'});
    assert.equal(status,0,stderr);
    return {stdout,stderr};
  };
  const typos=[
    ['request-waterfall',data=>data.spans.slice(1).forEach(span=>{span.critcal=true;}),'.spans[1]','critcal',' (and 5 more like it)'],
    ['interactive-brief',data=>{data.steps[0].option=['A','B'];},'.steps[0]','option',''],
    ['trend',data=>{data.units='Orders';},'','units',''],
    ['pie',data=>{data.options={innerradius:0.4};},'.options','innerradius',''],
  ];
  const line=(path,field,more)=>'Warning: '+path+' has an unused field "'+field+'"'+more+'. Known fields: ';
  const misspelled={title,blocks:[{id:'group',type:'stack',children:
    typos.map(([type,change],i)=>({id:'block-'+i,type,data:changed(type,change)}))}]};
  const nested=typos.map(([,,path,field,more],i)=>line('blocks[0].children['+i+'].data'+path,field,more));
  const expectNested=stderr=>{
    const lines=stderr.trimEnd().split('\n');
    assert.equal(lines.length,nested.length,stderr);
    nested.forEach((start,i)=>assert.ok(lines[i].startsWith(start),lines[i]));
  };

  await writeFile(input,JSON.stringify(misspelled));
  const composed=run('compose',input);
  assert.equal(composed.stdout,compose(misspelled));
  expectNested(composed.stderr);
  expectNested(run('compose',input,source).stderr);
  assert.equal(await readFile(source,'utf8'),composed.stdout);
  assert.equal(run('inline',source,inline).stderr,'');
  for(const file of [source,inline]){
    const checked=run('check',file);
    assert.equal(checked.stdout,'Valid · composition · v1\n');
    expectNested(checked.stderr);
  }

  for(const [type,change,path,field,more] of typos){
    await writeFile(source,sourceFor({id:type,title,data:changed(type,change)}));
    const checked=run('check',source);
    assert.equal(checked.stdout,'Valid · '+type+' · v1\n');
    assert.ok(checked.stderr.startsWith(line('data'+path,field,more)),checked.stderr);
  }
  await writeFile(input,JSON.stringify(draft));
  assert.equal(run('compose',input).stderr,'');
});

test('field warnings accept every starter, optional setting and author-named field',()=>{
  for(const {id} of htmlEntries) assert.deepEqual(unknownFields(example(id)),[],id);
  const legitimate=[
    ['date-range',data=>Object.assign(data,{earliest:'2024-06-01',presets:[7,14],defaultDays:14})],
    ['worklist',data=>{data.rowKey='Order';}],
    ['calendar',data=>{data.now=data.events[0].start;Object.assign(data.events[0],{tone:'blue',video:true,detail:'Call'});}],
    ['request-waterfall',data=>Object.assign(data.spans[0],{service:'warehouse',status:'ok'})],
    ['flame-chart',data=>{data.frames[0].category='Rendering';}],
    ['pie',data=>{data.options={innerRadius:0.4,startAngle:-90,sweep:180,center:[0.5,0.6]};}],
    ['technical-illustration',data=>{data.backdrop={src:'data:image/svg+xml;base64,PHN2Zy8+',alt:'System'};}],
    ['technical-illustration',data=>{data.backdrop='data:image/svg+xml;base64,PHN2Zy8+';}],
    ['request-waterfall',data=>{data.spans[0].attributes={critcal:'yes','service.name':'reports'};}],
    ['data-explorer',data=>{data.records=[{Team:'Search',anything:4}];}],
    ['grouped-bars',data=>{Object.assign(data,{series:['2025','2026'],rows:[{label:'North',2025:4,2026:5}]});}],
    ['tree',data=>{data.root.children[0].children[0].children=[
      {id:'leaf',title:'Leaf',owner:'Team',children:[{id:'twig',title:'Twig',owner:'Team'}]}];}],
  ];
  for(const [id,change] of legitimate){
    const doc=parseHtml(sourceFor({id,title,data:changed(id,change)}));
    assert.deepEqual(unknownFields(doc),[],id);
  }
  for(const id of ['filters','labeled-select']){
    const data={dimensions:[{key:'team',label:'Team'}],measure:{key:'bugs',label:'Open bugs'},rows:[{team:'Search',bugs:5}]};
    const doc=parseHtml(sourceFor({id,title,data}));
    assert.deepEqual(unknownFields(doc),[]);
    doc.data.rows[0].bugz=1;
    assert.match(unknownFields(doc)[0],/rows\[0\] has an unused field "bugz"/);
  }
  assert.equal(unknownFields({id:'trend',data:changed('trend',data=>{data.blocks=1;})}).length,1);
  const many=changed('trend',data=>{for(let i=0;i<25;i++)data['extra-'+i]=i;});
  const warnings=unknownFields({id:'trend',data:many});
  assert.equal(warnings.length,21);
  assert.match(warnings.at(-1),/5 more unused fields/);
});
