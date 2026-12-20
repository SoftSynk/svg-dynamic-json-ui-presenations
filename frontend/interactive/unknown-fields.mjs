import {entryFor} from './catalog.mjs';
import {componentData,componentFor} from './components.mjs';
import {viewFor} from './board/samples.mjs';

const maxWarnings=20;
const isObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);

/** Optional settings that the component validators accept but the starters leave out. Keep in step with each `samples.mjs`. */
const dimension={key:'',label:''};
const breakdown={dimensions:[dimension],measure:dimension};
const optional={
  'date-range':{earliest:'',presets:[7],defaultDays:7},
  filters:breakdown,
  'labeled-select':breakdown,
  worklist:{rowKey:''},
  calendar:{now:'',events:[{detail:'',video:false,tone:''}]},
  'request-waterfall':{spans:[{service:'',status:''}]},
  'flame-chart':{frames:[{category:''}]},
  pie:{options:{innerRadius:0.58,startAngle:0,sweep:360,center:[0.5,0.5]}},
  'technical-illustration':{backdrop:{src:'',alt:''}},
};

/** Field names by level, merged across list items. Null means the level has no named fields to check. */
function describe(values) {
  const objects=values.flat().filter(isObject);
  if(!objects.length)return null;
  const names=new Set(objects.flatMap(Object.keys));
  return new Map([...names].map(name=>[name,describe(objects.filter(item=>Object.hasOwn(item,name)).map(item=>item[name]))]));
}

/** The starters are the field reference. Levels where authors choose the names stay open. */
function fieldsFor(type,data) {
  const fields=describe([componentData(type),optional[type]]);
  if(type==='filters'||type==='labeled-select'){
    const {custom,dimensions,measure}=viewFor(data);
    if(custom)fields.set('rows',new Map([...dimensions,measure].map(({key})=>[key,null])));
  }
  if(type==='request-waterfall')fields.get('spans').set('attributes',null);
  if(type==='data-explorer')fields.set('records',null);
  if(type==='tree')fields.get('root').set('children',fields.get('root'));
  // Rows use the author's series names as fields.
  if(fields.has('series'))fields.set('rows',null);
  return fields;
}

/**
 * Describe fields a full component does not use, for authors. Run on validated documents only.
 * Primitives and block envelopes already reject unknown fields. The same field repeated in a list is reported once.
 * @param {{id: string, data: object}} doc
 * @returns {string[]}
 */
export function unknownFields({id,data}) {
  const found=new Map();

  function walk(value,fields,path,place) {
    if(!fields)return;
    if(Array.isArray(value)){value.forEach((item,i)=>walk(item,fields,path+'['+i+']',place+'[]'));return;}
    if(!isObject(value))return;
    for(const [name,item] of Object.entries(value)){
      if(fields.has(name)){walk(item,fields.get(name),path+'.'+name,place+'.'+name);continue;}
      const key=JSON.stringify([place,name]);
      const seen=found.get(key);
      if(seen)seen.more++;
      else found.set(key,{path,name,known:[...fields.keys()],more:0});
    }
  }
  function inspect(type,value,path) {
    if(componentFor(type).kind==='template')walk(value,fieldsFor(type,value),path,path);
  }
  function blocks(list,path) {
    list.forEach((block,i)=>{
      const place=path+'['+i+']';
      if(block.children)blocks(block.children,place+'.children');
      else inspect(block.type,block.data,place+'.data');
    });
  }
  if(entryFor(id).group==='composition')blocks(data.blocks,'blocks');
  else inspect(id,data,'data');

  const warnings=[...found.values()].slice(0,maxWarnings).map(({path,name,known,more})=>
    'Warning: '+path+' has an unused field '+JSON.stringify(name.slice(0,40))+(more?' (and '+more+' more like it)':'')
      +'. Known fields: '+known.join(', ')+'.');
  if(found.size>maxWarnings)warnings.push('Warning: '+(found.size-maxWarnings)+' more unused fields.');
  return warnings;
}
