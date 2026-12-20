import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {link,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('../../scripts/visual.mjs',import.meta.url));
const run=(args,input)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',input,maxBuffer:4_000_000});
function success(args,input){
  const result=run(args,input);
  assert.equal(result.status,0,result.stderr||result.error?.message);
  assert.equal(result.stderr,'');
  return result.stdout;
}
function failure(args,message,input){
  const result=run(args,input);
  assert.equal(result.status,1,result.error?.message);
  assert.equal(result.stdout,'');
  const data=JSON.parse(result.stderr);
  assert.equal(data.ok,false);
  assert.match(data.error,message);
}
const read=path=>readFile(path,'utf8');
async function workspace(t){
  const dir=await mkdtemp(join(tmpdir(),'studio-agent-cli-'));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  return name=>join(dir,name);
}

test('CLI searches with filters and retrieves a full example on demand',()=>{
  const page=JSON.parse(success(['search','metric','--mode','html','--kind','component','--limit','1']));
  assert.equal(page.items[0].id,'html:metric');
  assert.equal(page.next,1);
  const next=JSON.parse(success(['search','metric','--mode','html','--kind','component','--limit','1','--offset','1']));
  assert.equal(next.total,page.total);
  assert.notEqual(next.items[0].id,page.items[0].id);
  const metric=JSON.parse(success(['get','html:metric']));
  assert.equal(metric.example.type,'metric');

  const args=['get','json:app-screen-patterns'];
  const summary=JSON.parse(success(args));
  const detail=JSON.parse(success([...args,'--full']));
  assert.equal(summary.example,undefined);
  assert.equal(summary.exampleBytes,Buffer.byteLength(JSON.stringify(detail.example)));
  assert.equal(detail.example.slides.length,2);
  failure(['search','--limit','51'],/limit.*1 to 50/i);
});

test('CLI starts a local draft, exports a playable HTML file and reopens the editable source',async t=>{
  const path=await workspace(t);
  const draft=path('draft.json'),player=path('player.html');
  assert.equal(JSON.parse(success(['start','html:metric','-o',draft])).ok,true);
  const input=JSON.parse(await read(draft));
  input.title='Delivery tracker';
  input.blocks[0].data.label='Orders delivered';
  input.blocks[0].data.value=25;
  await writeFile(draft,JSON.stringify(input));

  const check=JSON.parse(success(['check',draft]));
  assert.equal(check.ok,true);
  assert.equal(check.mode,'html');
  assert.equal(JSON.parse(success(['build',draft,'-o',player])).ok,true);
  const html=await read(player);
  assert.match(html,/^<!doctype html>/i);
  assert.match(html,/Delivery tracker/);
  assert.match(html,/Orders delivered/);

  const editable=success(['build',draft,'--format','source','-o','-']);
  assert.match(editable,/<section.*data-template="composition"/);
  assert.equal(success(['check','-'],editable),success(['check',draft]));
  assert.equal(success(['build','--format','source','-o','-'],editable),editable);
  const inline=success(['build',draft,'--format','inline','-o','-']);
  assert.match(inline,/visual-studio-inline-v1/);
  assert.equal(success(['build','-','--format','source','-o','-'],inline),editable);
});

test('CLI selects and sizes a JSON slide from a draft supplied on stdin',()=>{
  const input=JSON.stringify({
    mode:'json',title:'Delivery status',slides:[
      {root:['text',{text:'First shift'}]},
      {root:['text',{text:'Second shift'}]},
    ],
  });
  assert.deepEqual(JSON.parse(success(['check'],input)),{ok:true,mode:'json',slides:2});
  const svg=success(['build','-','--format','svg','--slide','2','--width','520','-o','-'],input);
  assert.match(svg,/^<svg[^>]*width="520"/);
  assert.match(svg,/Second shift/);
  assert.doesNotMatch(svg,/First shift/);
  failure(['build','--format','svg','--slide','3','-o','-'],/unknown slide/i,input);
  failure(['build','--format','svg','--width','319','-o','-'],/320.*1440/,input);
  failure(['build','--width','520','-o','-'],/only svg/i,input);
});

test('CLI preserves outputs after failure and refuses to clobber input or existing files',async t=>{
  const path=await workspace(t);
  const source=path('draft.json'),output=path('out.html'),alias=path('alias.json');
  const draft=JSON.stringify({title:'Updates',blocks:[['text','Three teams signed off.']]});
  await writeFile(source,draft);
  await writeFile(output,'keep this file');
  await link(source,alias);
  const build=(input,target,...options)=>['build',input,'--format','source','-o',target,...options];

  failure(build(source,output),/exist|--force/i);
  failure(build(source,source,'--force'),/input|different/i);
  failure(build(source,alias,'--force'),/input|different/i);
  assert.equal(await read(source),draft);
  assert.equal(await read(alias),draft);
  failure(build('-',output,'--force'),/JSON|property|position/i,'{invalid}');
  failure(['check','-'],/byte|large|limit/i,Buffer.alloc(1_000_001,32));
  failure(['check','-'],/UTF-8/i,Buffer.from([0xff]));
  assert.equal(await read(output),'keep this file');

  assert.equal(JSON.parse(success(build(source,output,'--force'))).ok,true);
  assert.match(await read(output),/Three teams signed off/);
  failure(['start','html:metric','-o',output],/exist|--force/i);
  assert.match(await read(output),/Three teams signed off/);
});
