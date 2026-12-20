import {readFile} from 'node:fs/promises';
import {componentExample,componentList} from '../frontend/interactive/components.mjs';
import {htmlEntries} from '../frontend/interactive/catalog.mjs';
import {samples} from '../frontend/interactive/composition/examples.mjs';
import {visualizeRows} from '../frontend/interactive/visualize.mjs';
import {contracts} from '../rendering-engine/contract.generated.mjs';
import templates from '../templates/registry.json' with {type:'json'};

/** @typedef {'html'|'json'} Mode */
/** @typedef {'component'|'template'} Kind */
/** @typedef {{id: string, title: string, kind: Kind}} Result */

const aliasesByType=new Map(visualizeRows.map(({id,names})=>[id,['visualize',...names]]));
const readJson=async source=>JSON.parse(await readFile(new URL('../'+source,import.meta.url),'utf8'));

/** Create a catalog record from trusted, local authoring metadata. */
function record(mode,kind,type,title,{description,family,source,slug=type}={}){
  const id=mode+':'+slug;
  const names=[title,...(mode==='html'?aliasesByType.get(type)??[]:[])].map(name=>name.toLowerCase());
  const keywords=[id,type,description,family,...names].join(' ').toLowerCase();
  return {mode,type,description,source,names,keywords,result:{id,title,kind}};
}

const entries=[
  ...componentList.map(({type,title,description,family})=>record('html','component',type,title,{description,family})),
  ...htmlEntries.filter(({group})=>group==='composition').map(({id,title,description,family})=>
    record('html','template',id,title,{description,family})),
  ...Object.entries(contracts).map(([type,{purpose}])=>
    record('json','component',type,type,{description:purpose,source:'examples/json/component-'+type+'.json'})),
  ...templates.map(({id,title,source,category})=>
    record('json','template',id,title,{source,family:category,slug:Object.hasOwn(contracts,id)?'template-'+id:id})),
];
const entriesById=new Map(entries.map(entry=>[entry.result.id,entry]));

/**
 * Search names, aliases and descriptions. Every query word must match.
 * @param {{q?: string, mode?: Mode, kind?: Kind, limit?: number, offset?: number}} [options]
 * @returns {{total: number, items: Result[], next?: number}} Pass next as the following offset.
 */
export function search(options={}){
  if(!options||typeof options!=='object'||Array.isArray(options)||
    Object.keys(options).some(key=>!['q','mode','kind','limit','offset'].includes(key))){
    throw new Error('Use search options q, mode, kind, limit and offset.');
  }
  const {q='',mode,kind,limit=8,offset=0}=options;
  if(typeof q!=='string')throw new Error('q must be a string.');
  if(mode!==undefined&&!['html','json'].includes(mode))throw new Error('mode must be html or json.');
  if(kind!==undefined&&!['component','template'].includes(kind))throw new Error('kind must be component or template.');
  if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw new Error('limit must be an integer from 1 to 50.');
  if(!Number.isSafeInteger(offset)||offset<0)throw new Error('offset must be a nonnegative integer.');

  const query=q.trim().toLowerCase().replace(/\s+/g,' ');
  const words=query.split(' ');
  const ranked=[[],[],[],[]];
  for(const entry of entries){
    if(mode&&entry.mode!==mode||kind&&entry.result.kind!==kind)continue;
    if(entry.result.id===query)ranked[0].push(entry);
    else if(entry.type===query)ranked[1].push(entry);
    else if(entry.names.includes(query))ranked[2].push(entry);
    else if(words.every(word=>entry.keywords.includes(word)))ranked[3].push(entry);
  }

  const matches=ranked.flat();
  const items=matches.slice(offset,offset+limit).map(({result})=>({...result}));
  const next=offset+items.length;
  return {total:matches.length,items,...(next<matches.length&&{next})};
}

function find(id){
  if(typeof id!=='string'||!entriesById.has(id))throw new Error('Use a catalog ID returned by search, such as html:metric or json:dashboard.');
  return entriesById.get(id);
}

async function documentFor({mode,type,source,result:{kind,title}}){
  if(mode==='json')return readJson(source);
  return {title,blocks:kind==='template'?structuredClone(samples[type].blocks):[componentExample(type)]};
}

/**
 * Return one editable template document or a paste-ready component example.
 * @param {{id: string}} options
 * @returns {Promise<Result & {description?: string, example: object}>}
 */
export async function get({id}={}){
  const entry=find(id);
  const {mode,description,result:{kind}}=entry;
  const doc=await documentFor(entry);
  const example=kind==='template'?doc:mode==='html'?doc.blocks[0]:doc.slides[0].root;
  return {...entry.result,...(description&&{description}),example};
}

/**
 * Return an authoring document for a template or a complete document containing one component.
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function starter(id){
  return documentFor(find(id));
}
