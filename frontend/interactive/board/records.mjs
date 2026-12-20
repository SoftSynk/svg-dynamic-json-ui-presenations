import {csvParseRows} from 'd3';
import {el,div,button,field,stat,numeric,table,select} from '../dom.mjs';
import {validate} from './samples.mjs';
import {tabset} from './controls.mjs';

const namespace='http://www.w3.org/2000/svg';
/** Trend line with gaps for missing values. Strokes keep their weight while the plot stretches to fit. */
function trendLine(values,caption) {
  const valid=values.filter(v=>v!==null),min=Math.min(...valid),max=Math.max(...valid);
  const svg=document.createElementNS(namespace,'svg');
  for(const [name,value] of Object.entries({viewBox:'0 0 100 100',preserveAspectRatio:'none',role:'img','aria-label':caption}))svg.setAttribute(name,value);
  const path=(className,d)=>{
    const item=document.createElementNS(namespace,'path');
    item.setAttribute('class',className);item.setAttribute('d',d);svg.append(item);
  };
  const points=values.map((v,i)=>v===null?null:[(100*i/Math.max(1,values.length-1)).toFixed(2),(94-88*(v-min)/(max-min||1)).toFixed(2)]);
  path('metric-grid','M0 6H100M0 50H100M0 94H100');
  path('metric-line',points.map((p,i)=>p?(points[i-1]?'L':'M')+p.join(' '):'').join(''));
  // A zero-length segment with a round cap stays circular at every aspect ratio.
  path('metric-points',points.map(p=>p?'M'+p.join(' ')+'h0':'').join(''));
  const last=points.at(-1);
  if(last)path('metric-points metric-latest','M'+last.join(' ')+'h0');
  return svg;
}

export function metrics(root,{data},api) {
  const {labels,metrics}=data;
  root.append(...tabset(metrics.map(m=>m.label),api.state.index??0,(panel,index,save)=>{
    const {label,values,unit}=metrics[index];
    const format=v=>v===null?'Missing':numeric(v)+unit;
    const last=values.at(-1),prior=values.at(-2);
    const delta=last==null||prior==null?'Previous comparison unavailable':(last>=prior?'+':'')+
      numeric(last-prior)+(unit==='%'?' pp':unit)+' vs previous';
    const history=table(['Period',label],labels.map((l,i)=>[l,format(values[i])]),'History · gaps indicate missing observations');
    history.classList.add('metric-history');
    panel.replaceChildren(stat(label+' · '+labels.at(-1),format(last),delta),div('metric-chart',
      trendLine(values,label+' by period. Exact values follow.'),
      div('between muted',el('span',{},labels[0]),el('span',{},labels.at(-1)))),history);
    api.summary(label+' · '+format(last)+' · '+delta);
    if(save) api.save({index});
  },api.scope));
}

/** `key` is the column that identifies a record. Without one, records keep their position in the source. */
function recordTable(root,columns,rows,api,key=-1) {
  const stored=api.state;
  const s={
    query:typeof stored.query==='string'?stored.query.slice(0,240):'',
    col:Number.isInteger(stored.col)&&stored.col>=0&&stored.col<columns.length?stored.col:0,
    direction:stored.direction===-1?-1:1,
    selected:key>=0?typeof stored.selected==='string'?stored.selected:null:
      Number.isInteger(stored.selected)&&stored.selected>=0?stored.selected:null,
  };
  const search=el('input',{type:'search',value:s.query,maxlength:240});
  const content=div('stack');
  const indexed=rows.map((cells,i)=>key<0?{cells,id:i,name:i+1}:{cells,id:String(cells[key]),name:cells[key]});
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
  function render(save=true) {
    const visible=indexed.filter(r=>r.cells.join(' ').toLowerCase().includes(s.query.toLowerCase()))
      .sort((a,b)=>{
        const x=a.cells[s.col],y=b.cells[s.col];
        return s.direction*(typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x),String(y)));
      });
    const active=visible.find(r=>r.id===s.selected);
    if(!active) s.selected=null;
    const headers=columns.map((name,i)=>button(name+(i===s.col?s.direction===1?' ↑':' ↓':''),()=>{
      s.direction=i===s.col?-s.direction:1;s.col=i;render();content.querySelectorAll('th button')[i].focus();
    }));
    const grid=table([...headers,'Details'],visible.map(({cells,id,name})=>[...cells.map(v=>String(v??'—')),
      button('View',()=>{s.selected=id;render();content.querySelector('[aria-pressed=true]').focus();},
        {'aria-label':'View record '+name,'aria-pressed':String(s.selected===id)})]),visible.length+' matching records');
    grid.querySelectorAll('th')[s.col]?.setAttribute('aria-sort',s.direction===1?'ascending':'descending');
    grid.classList.add('record-table');
    columns.forEach((_,i)=>{
      if(!i||!visible.length||!visible.every(r=>typeof r.cells[i]==='number'))return;
      grid.querySelectorAll('tr').forEach(row=>row.children[i].classList.add('record-number'));
    });
    content.replaceChildren(grid);
    if(active) content.prepend(div('card record-detail',el('strong',{},'Record '+active.name),
      ...columns.map((c,i)=>div('between',el('span',{class:'muted'},c),el('span',{},String(active.cells[i]??'—'))))));
    if(!visible.length) content.append('No matching records.');
    if(save) api.save(s);
  }
  search.oninput=()=>{s.query=search.value;render();};
  root.replaceChildren(field('Find a record',search),content);
  render(false);
}

export function worklist(root,{data},api){recordTable(root,data.columns,data.rows,api,data.columns.indexOf(data.rowKey));}

const reserved = new Set(['__proto__','constructor','prototype']);

function csv(text) {
  const field=/(?:"(?:[^"]|"")*"|[^",\r\n]*)(?:,|\r\n?|\n|$)/y;
  let offset=0;
  while(offset<text.length) {
    field.lastIndex=offset;
    if(!field.exec(text)||field.lastIndex<=offset)throw new Error('Malformed CSV near character '+(offset+1)+'.');
    offset=field.lastIndex;
  }
  const [header,...rows]=csvParseRows(text);
  const columns=header?.map(name=>name.trim());
  if(!columns?.length||new Set(columns).size!==columns.length||columns.some(name=>!name||reserved.has(name))) {
    throw new Error('Give every CSV column a supported, unique name.');
  }
  return rows.map((row,i)=>{
    if(row.length!==columns.length) throw new Error('Check the number of cells at row '+(i+2)+'.');
    return Object.fromEntries(columns.map((name,j)=>[name,row[j]]));
  });
}

function importRecords(text,name) {
  const records=/\.csv$/i.test(name)?csv(text):JSON.parse(text,(key,value)=>{
    if(reserved.has(key))throw new Error('Unsupported field name '+key+'.');
    return value;
  });
  // Keep oversized numeric values available for row-level diagnostics.
  const shape=Array.isArray(records)?records.map(record=>record&&typeof record==='object'&&!Array.isArray(record)?
    Object.fromEntries(Object.entries(record).map(([key,value])=>[key,
      typeof value==='number'&&(!Number.isFinite(value)||Math.abs(value)>1e12)?String(value):value])):record):records;
  validate('data-explorer',{records:shape});
  return records;
}

export function explorer(root,{data},api) {
  const panel=div('stack'),error=el('p',{role:'alert'});
  function load(records,localName) {
    const fields=[...new Set(records.flatMap(record=>Object.keys(record)))];
    const saved=localName?{}:api.state;
    let label=fields.includes(saved.label)?saved.label:fields[0];
    let value=fields.includes(saved.value)?saved.value:fields[1]??label;
    let tableState=saved.table&&typeof saved.table==='object'?saved.table:{};
    const result=div('stack');
    function save() {
      if(!localName)api.save({label,value,table:tableState});
    }
    function draw() {
      const invalid=[],valid=[];
      records.forEach((record,i)=>{
        const raw=Object.hasOwn(record,value)?record[value]:null;
        const decimal=typeof raw==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim());
        const n=typeof raw==='number'||decimal?Number(raw):NaN;
        if(!Number.isFinite(n)||Math.abs(n)>1e12)invalid.push(i+1);
        else valid.push([i+1,String(Object.hasOwn(record,label)?record[label]??'—':'—'),n]);
      });
      const list=div('stack');
      recordTable(list,['Row',label,value],valid,{state:tableState,save(next){tableState=next;save();}});
      const total=numeric(valid.reduce((sum,row)=>sum+row[2],0));
      const diagnostic=invalid.length?'Check '+value+' in data rows '+invalid.join(', '):'All numeric values valid.';
      result.replaceChildren(stat('Sum · '+value,total,valid.length+' valid records'),el('p',{},diagnostic),list);
      api.summary(total+' · '+valid.length+' valid records. '+diagnostic);
    }
    function picker(caption,initial,change) {
      const field=select(caption,fields,initial,next=>{change(next);tableState={};draw();save();});
      field.querySelector('select').setAttribute('aria-label',caption);
      return field;
    }
    panel.replaceChildren(div('controls',picker('Label',label,v=>{label=v;}),
      picker('Measure',value,v=>{value=v;})),result);
    if(localName)panel.prepend(el('p',{class:'muted'},localName+
      ' · Local preview only. Edit records in the source to keep these values on export.'));
    draw();
  }
  let revision=0;
  const input=el('input',{type:'file',accept:'.json,.csv',onchange:async()=>{
    const file=input.files[0],current=++revision;
    if(!file)return;
    input.value='';
    try {
      if(file.size>1e6)throw new Error('Choose a file up to 1 MB.');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if(current!==revision||api.signal.aborted)return;
      if(!/\.(csv|json)$/i.test(file.name))throw new Error('Choose a CSV or JSON file.');
      const records=importRecords(text,file.name);
      error.textContent='';load(records,file.name);
    } catch(err) {
      if(current===revision&&!api.signal.aborted)error.textContent='Could not open '+file.name+' · '+err.message;
    }
  }});
  root.append(field('Open local CSV or JSON',input),error,panel);
  load(data.records);
}
