import {componentEntries,htmlEntries} from './catalog.mjs';
import {primitives,validatePrimitive} from './composition/primitives.mjs';
import * as board from './board/samples.mjs';
import * as lab from './lab/samples.mjs';
import * as product from './product/samples.mjs';
import * as diagnostics from './diagnostics/samples.mjs';
import * as analytics from './analytics/samples.mjs';
import * as maps from './maps/samples.mjs';

/** Limits for one composition. Top-level blocks are level 1; templates are the registered full components. */
export const limits={nodes:48,depth:5,templates:12,title:160,id:48};

const modules={board,lab,product,diagnostics,analytics,maps};
const reserved=new Set(['__proto__','constructor','prototype']);

const containers=[
  {type:'stack',title:'Stack',description:'Read blocks from top to bottom.',
    example:{title:'Rollout plan',children:[{type:'segmented'},{type:'progress'}]}},
  {type:'grid',title:'Grid',description:'Place blocks side by side. Columns wrap to fit the available width.',
    example:{title:'Operations overview',children:[{type:'metric'},{type:'facts'}]}},
  {type:'panel',title:'Panel',description:'Frame related blocks as one section.',
    example:{title:'Weekly report',children:[{type:'text-input'},{type:'toggle'}]}},
  {type:'disclosure',title:'Disclosure',description:'Keep supporting blocks closed until a reader opens them. Requires a title.',
    example:{title:'Release commands',children:[{type:'code'}]}},
  {type:'switcher',title:'Switcher',description:'Show one titled block at a time, or select several to compare. Every child requires a title.',
    example:{title:'Operations overview',children:[{type:'metric',title:'Shipping'},{type:'bars',title:'Traffic'}]}},
];

const registry=new Map([
  ...componentEntries.map(({id,title,family,description,group})=>({kind:'template',type:id,title,family,description,group})),
  ...primitives.map(({type,title,family,description,data})=>({kind:'primitive',type,title,family,description,data})),
  ...containers.map(item=>({kind:'container',family:'Layout',...item})),
].map(item=>[item.type,item]));

export const componentList=[...registry.values()].map(({type,title,family,description})=>({type,title,family,description}));

/** @param {string} type Registered template, primitive or container. */
export function componentFor(type) {
  const component=registry.get(type);
  if(component)return component;
  if(htmlEntries.some(entry=>entry.id===type))throw new Error('A composition cannot contain another composition. Use its blocks instead.');
  throw new Error('Unknown component type '+JSON.stringify(type)+'.');
}

/** Copy the reviewed sample data shared by standalone templates and composed blocks. */
export function componentData(type) {
  const {kind,group,data}=componentFor(type);
  const sample=kind==='template'?modules[group]?.samples[type]:data;
  if(!sample)throw new Error('Missing starter for '+type);
  return structuredClone(sample);
}

export function validateComponent(type,data) {
  const {kind,group}=componentFor(type);
  if(!isObject(data))throw new Error('Expected a data object.');
  if(kind==='template')modules[group].validate(type,data);
  else validatePrimitive(type,data);
}

/** A new block for pasting into `blocks` or `children`. Rename its IDs when the type is already in use. */
export function componentExample(type) {
  const {kind,title,example}=componentFor(type);
  if(kind==='container'){
    const children=example.children.map(({type,title})=>({
      ...componentExample(type),
      ...(title&&{title}),
    }));
    return {id:type,type,title:example.title,children};
  }
  // Primitives carry their own label or text, so a title above them would repeat it.
  return {id:type,type,...(kind==='template'&&{title}),data:componentData(type)};
}

function isObject(value) {
  return !!value&&typeof value==='object'&&!Array.isArray(value);
}

function rejectReserved(value) {
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)) {
    if(reserved.has(key))throw new Error('Unsupported key '+key+'.');
    rejectReserved(item);
  }
}

/** Check the whole tree before anything mounts. Errors start with the path and ID of their block. */
export function validateComposition(data) {
  if(!isObject(data)||Object.keys(data).length!==1||!Object.hasOwn(data,'blocks'))throw new Error('Supply only a blocks array.');
  const ids=new Map();
  let nodes=0,templates=0;

  function inspectList(list,path,depth,parent) {
    if(!Array.isArray(list)||!list.length)throw new Error(path+' · Add at least one block.');
    // Array.from visits missing items, which forEach would skip.
    Array.from(list).forEach((block,i)=>inspect(block,path+'['+i+']',depth,parent));
  }

  function inspect(block,path,depth,parent) {
    let place=path;
    const check=(ok,message)=>{if(!ok)throw new Error(place+' · '+message);};
    const attempt=action=>{
      try{return action();}catch(error){throw new Error(place+' · '+error.message);}
    };
    check(isObject(block),'Expected a block object.');
    const {id,type,title}=block;
    check(typeof id==='string'&&id.length<=limits.id&&/^[a-z][a-z0-9-]*$/.test(id)&&!reserved.has(id),
      'Use an id of 1–'+limits.id+' lowercase letters, digits or hyphens, starting with a letter.');
    place=path+' "'+id+'"';
    check(!ids.has(id),'This id is already used at '+ids.get(id)+'.');
    ids.set(id,path);
    check(++nodes<=limits.nodes,'Use up to '+limits.nodes+' blocks in total.');
    check(depth<=limits.depth,'Nest blocks up to '+limits.depth+' levels deep.');
    check(typeof type==='string','Add a component type.');
    const {kind}=attempt(()=>componentFor(type));
    const content=kind==='container'?'children':'data';
    const unknown=Object.keys(block).find(key=>!['id','type','title',content].includes(key));
    check(unknown===undefined,'Unsupported field '+JSON.stringify(unknown)+'. A '+type+' block accepts id, type, title and '+content+'.');
    check(!Object.hasOwn(block,'title')||typeof title==='string'&&title.trim()&&title.length<=limits.title,
      'Use a title of 1–'+limits.title+' characters.');
    check(title!==undefined||type!=='disclosure','A disclosure requires a title.');
    check(title!==undefined||parent!=='switcher','Every block in a switcher requires a title.');
    if(kind==='container'){inspectList(block.children,path+'.children',depth+1,type);return;}
    check(kind!=='template'||++templates<=limits.templates,'Use up to '+limits.templates+' full components. Primitives and containers do not count.');
    attempt(()=>{rejectReserved(block.data);validateComponent(type,block.data);});
  }
  inspectList(data.blocks,'blocks',1);
  return data;
}
