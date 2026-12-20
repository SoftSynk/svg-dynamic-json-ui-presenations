import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,writeFile,link} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {example,parseHtml,sourceFor,checkedState} from '../../frontend/interactive/profiles.mjs';
import {runner,groups} from '../../frontend/interactive/build.mjs';
import {htmlEntries} from '../../frontend/interactive/catalog.mjs';
import {jsonSnapshot,companionHtml} from '../../frontend/interactive/companions.mjs';
import {fragment,editableSource} from '../../frontend/interactive/authoring.mjs';
import {playback} from '../../frontend/interactive/player.mjs';
import {windowRows} from '../../frontend/interactive/board/samples.mjs';
const fixture=name=>readFile(new URL('../fixtures/interactive/'+name,import.meta.url),'utf8');
const json=id=>readFile(new URL('../../examples/json/'+id+'.json',import.meta.url),'utf8');
const runtimes=new Map();
const frame=group=>{
  if(!runtimes.has(group))runtimes.set(group,runner(group));
  return runtimes.get(group);
};

test('catalog, recognized local inline programs and negative fixtures cover all ten families',async()=>{
  assert.equal(htmlEntries.length,69);
  assert.equal(new Set(htmlEntries.map(entry=>entry.id)).size,htmlEntries.length);
  assert.equal(new Set(htmlEntries.map(entry=>entry.family)).size,10);
  assert.deepEqual(groups.toSorted(),[...new Set(htmlEntries.map(entry=>entry.group))].sort());
  for(const {id,group} of htmlEntries){
    const doc=example(id);
    assert.deepEqual(parseHtml(sourceFor(doc)),doc,id);
    assert.throws(()=>parseHtml(sourceFor({...doc,data:{}})),id);
    assert.throws(()=>parseHtml(sourceFor(doc).replace('data-version="1"','data-version="2"')));
    const runtime=await frame(group);
    const inline=fragment(doc,runtime);
    const reopen=async raw=>parseHtml(await editableSource(raw,()=>runtime));
    assert.deepEqual(await reopen(inline),doc,id);
    await assert.rejects(()=>reopen(inline.replace('<script>','<script>/* changed */')),id);
    const image=await readFile(new URL('../../frontend/public/thumbnails/'+id+'.jpg',import.meta.url));
    assert.equal(image.readUInt16BE(),0xffd8);
  }
});

test('inline fragments from the previous format reopen and altered programs or styles are rejected',async()=>{
  // Frozen copy of the earlier export format, kept separate from the current generator.
  const previous=(doc,runtime)=>{
    const part=name=>runtime.split('<'+name+'>')[1].split('</'+name+'>')[0];
    const css=part('style').replaceAll(':root',':host')
      .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
    return sourceFor(doc).replace('</section>',()=>'<!--visual-studio-inline-v1--><template>'+css+'</template>\n<script>\n'+
      '(() => { const __studioHost = document.getElementById("viz-'+doc.id+'");\n'+part('script')+'})();\n</script>\n</section>');
  };
  for(const id of ['choice','trend','composition']){
    const doc=example(id);
    doc.title='Plan <A> & "B" · 日本';
    const runtime=await frame(htmlEntries.find(entry=>entry.id===id).group);
    const reopen=raw=>editableSource(raw,()=>runtime);
    const older=previous(doc,runtime),current=fragment(doc,runtime);
    assert.notEqual(older,current);
    for(const raw of [older,current]){
      assert.equal(await reopen(raw),sourceFor(doc),id);
      for(const altered of [raw.replace('<script>\n(() =>','<script>\nalert(1);(() =>'),
        raw.replace('</template>','\nmain{color:red}</template>'),raw+'<!-- -->']){
        assert.notEqual(altered,raw);
        await assert.rejects(()=>reopen(altered),/Unsupported inline program/,id);
      }
    }
    const partial=current.replace('\n:host{color-scheme:inherit}','');
    assert.notEqual(partial,current);
    await assert.rejects(()=>reopen(partial),/Unsupported inline program/,id);
  }
});

test('hash policies cover exact program and style bytes for every family',async()=>{
  for(const group of groups){
    const runtime=await frame(group);
    for(const name of ['script','style']){
      const text=runtime.split('<'+name+'>')[1].split('</'+name+'>')[0];
      assert.ok(runtime.includes("'sha256-"+createHash('sha256').update(text).digest('base64')+"'"));
    }
    assert.ok(!runtime.includes("'unsafe-eval'"));
    assert.ok(!runtime.includes("'unsafe-inline'"));
  }
});

test('all 13 companions either reuse the source or explicitly request missing data',async()=>{
  const pairs=htmlEntries.filter(e=>e.companion);
  assert.equal(new Set(pairs.map(e=>e.companion)).size,13);
  for(const {id,companion} of pairs){
    const input=await json(companion);
    if(['frontier','scenario','timeline','request-volume'].includes(id)){
      await assert.rejects(companionHtml(companion,input),/sample/);
    }else{
      const target=parseHtml(await companionHtml(companion,input));
      assert.equal(target.id,id);
      assert.notDeepEqual(target.data,example(id).data);
    }
  }
  const roadmap=JSON.parse(await json('roadmap'));
  roadmap.slides[0].root.children.find(c=>c.type==='timeline').props.items.forEach((item,i)=>{item.time='2024-06-0'+(i+1);});
  const timeline=parseHtml(await companionHtml('roadmap',JSON.stringify(roadmap)));
  assert.equal(timeline.data.events[0].date,'2024-06-01');
  assert.deepEqual(timeline.data.events[0].depends,[]);
});

test('the first pair has correct ordered dates and exact data boundaries',async()=>{
  const doc=example('request-volume');
  const runtime=await frame('board');
  assert.equal(fragment(doc,runtime),await fixture('request-volume.inline.html'));
  const unsupported=await fixture('unknown-script.html.txt');
  assert.throws(()=>parseHtml(unsupported));
  for(const [days,total] of [[7,12240],[30,43140]]){
    const raw=jsonSnapshot(doc,{days});
    const snapshot=JSON.parse(raw);
    assert.equal(snapshot.data.metrics.requests,total);
    assert.equal(snapshot.data.series.length,days);
    const copy=parseHtml(await companionHtml('bindings',raw));
    assert.deepEqual(copy.data.rows,doc.data.rows.slice(-days));
    const selected=playback(doc,{days},'selected',runtime);
    assert.equal(selected.includes('2024-06-01'),days===30);
    assert.ok(playback(doc,{days},'all',runtime).includes('2024-06-01'));
  }
  const rows=doc.data.rows;
  rows.reverse();
  assert.equal(windowRows(rows,7)[0].date,'2024-06-24');
  rows.splice(2,1);
  assert.equal(windowRows(rows,7).length,0);
  assert.throws(()=>jsonSnapshot(doc,{}),/complete/);
  for(const row of [{date:'2024-06-30',requests:1},{date:'2024-02-30',requests:0},
    {date:'2024-06-28',requests:-1},{date:'2024-06-28',requests:1e12+1}]){
    assert.throws(()=>parseHtml(sourceFor({...doc,data:{rows:[...rows,row]}})),/Row/);
  }
});


test('source size, prototype keys, unknown attributes, wrappers and unverified content remain inert',()=>{
  const valid=sourceFor(example('request-volume'));
  for(const source of [valid+'<img>',valid+valid,valid.replace('section ','section onclick="false" '),
    valid.replace('rows','__proto__'),valid.replace('rows','constructor'),'<html>'+valid+'</html>','😀'.repeat(250001)]){
    assert.throws(()=>parseHtml(source));
  }
  assert.deepEqual(checkedState({label:'😀'.repeat(4096)}),{});
});

test('CLI uses strict UTF-8, prevents collisions and leaves no partial file on validation failure',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'studio-cli-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const cli=(...args)=>execFileSync(process.execPath,[fileURLToPath(new URL('../../frontend/scripts/interactive.mjs',import.meta.url)),...args],{encoding:'utf8',stdio:'pipe'});
  const source=join(dir,'source.html'),output=join(dir,'out.html'),alias=join(dir,'alias.html');
  await writeFile(source,cli('template','request-volume'));
  await link(source,alias);
  assert.throws(()=>cli('export',source,alias),/different/);
  cli('inline',source,output);
  assert.match(cli('check',output),/Valid/);
  cli('export',source,output);
  const bytes=await readFile(output,'utf8');
  assert.ok(bytes.includes('12,240'));
  await writeFile(source,new Uint8Array([255]));
  assert.throws(()=>cli('export',source,output));
  assert.equal(await readFile(output,'utf8'),bytes);
});
