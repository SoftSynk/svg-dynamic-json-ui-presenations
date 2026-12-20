import test from 'node:test';
import assert from 'node:assert/strict';
import {get,search,starter} from '../../agent/catalog.mjs';
import {componentList} from '../../frontend/interactive/components.mjs';
import {htmlEntries} from '../../frontend/interactive/catalog.mjs';
import {compose} from '../../frontend/interactive/authoring.mjs';
import {parseHtml} from '../../frontend/interactive/profiles.mjs';
import {visualizeRows} from '../../frontend/interactive/visualize.mjs';
import {contracts} from '../../rendering-engine/contract.generated.mjs';
import {parsePresentation} from '../../rendering-engine/index.mjs';
import templates from '../../templates/registry.json' with {type:'json'};

function all(options={}){
  const entries=[];
  let next=0;
  do {
    const page=search({...options,offset:next});
    entries.push(...page.items);
    next=page.next;
    assert.ok(entries.length<=page.total);
    if(next===undefined)assert.equal(entries.length,page.total);
    else assert.equal(next,entries.length);
  } while(next!==undefined);
  return entries;
}

test('agent catalog covers both component registries and both template collections',()=>{
  const ids=options=>all(options).map(({id})=>id);
  assert.deepEqual(ids({mode:'html',kind:'component'}),componentList.map(({type})=>'html:'+type));
  assert.deepEqual(ids({mode:'html',kind:'template'}),htmlEntries.filter(({group})=>group==='composition').map(({id})=>'html:'+id));
  assert.deepEqual(ids({mode:'json',kind:'component'}),Object.keys(contracts).map(type=>'json:'+type));
  assert.deepEqual(ids({mode:'json',kind:'template'}),templates.map(({id})=>'json:'+(id==='comparison'?'template-comparison':id)));
  assert.equal(new Set(ids()).size,ids().length);
});

test('search prioritizes exact names, matches all words and indexes every Visualize alias',()=>{
  assert.deepEqual(search({q:'MeTriC',limit:2}).items.map(({id})=>id),['html:metric','json:metric']);
  assert.equal(search({q:' COMPARISON ',mode:'json'}).items[0].id,'json:comparison');
  assert.equal(search({q:'JSON:TEMPLATE-COMPARISON'}).items[0].id,'json:template-comparison');
  assert.equal(search({q:'service weekly',mode:'html',kind:'template'}).items[0].id,'html:composition');
  assert.equal(search({q:'visualize trace spans',mode:'html'}).items[0].id,'html:request-waterfall');
  for(const {id,names} of visualizeRows){
    for(const q of names){
      assert.ok(all({q,mode:'html'}).some(entry=>entry.id==='html:'+id),q);
    }
  }
  assert.ok(search().items.every(item=>Object.keys(item).length===3));
  assert.deepEqual(search({offset:500}),{total:all().length,items:[]});
  assert.deepEqual(search({q:'no matches here'}),{total:0,items:[]});
  for(const invalid of [null,[],{q:0},{mode:'svg'},{kind:'block'},{limit:0},{limit:51},{offset:-1},{offset:1.5},{unexpected:true}]){
    assert.throws(()=>search(invalid));
  }
});

test('every entry has an isolated component example or template and a valid build starter',async()=>{
  for(const {id,kind} of all()){
    const detail=await get({id});
    assert.equal(detail.id,id);
    assert.equal(detail.kind,kind);
    const doc=await starter(id);
    const html=id.startsWith('html:');
    if(html)parseHtml(compose(doc));
    else parsePresentation(JSON.stringify(doc));
    assert.deepEqual(detail.example,kind==='template'?doc:html?doc.blocks[0]:doc.slides[0].root,id);
    if(kind==='component')assert.equal(detail.example.type,id.split(':')[1]);
  }
  const {example}=await get({id:'html:metric'});
  example.data.label='Changed';
  assert.notEqual((await get({id:'html:metric'})).example.data.label,'Changed');
  await assert.rejects(()=>get({id:'../../package.json'}),/catalog ID/);
  await assert.rejects(()=>starter('json:missing'),/catalog ID/);
});
