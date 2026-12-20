import bindings from '../../examples/json/bindings.json' with {type:'json'};
import {parsePresentation} from '../../rendering-engine/index.mjs';
import {renderDraft} from '../../studio/session.mjs';
import {htmlEntries} from './catalog.mjs';
import {example, sourceFor, parseHtml} from './profiles.mjs';
import {selectedRows} from './board/samples.mjs';

export function jsonSnapshot(doc,state) {
  if (doc.id!=='request-volume') throw new Error('Only request volume supports dated JSON snapshots.');
  const rows=selectedRows(doc.data,state);
  const raw=structuredClone(bindings);
  const slide=raw.slides[0];
  const [,grid,chart]=slide.root.children;
  slide.root.children=[grid.children[0],chart];
  raw.title=doc.title+' · '+rows[0].date+' – '+rows.at(-1).date;
  slide.title=raw.title;
  raw.data={
    metrics:{requests:rows.reduce((sum,row)=>sum+row.requests,0)},
    series:rows.map(({date,requests})=>({label:date,values:{v:requests}})),
  };
  const source=JSON.stringify(raw,null,2);
  renderDraft(parsePresentation(source),{width:840});
  return source;
}

function findNode(node,type) {
  if (node.type===type) return node.props;
  for (const child of node.children || []) {
    const props=findNode(child,type);
    if (props) return props;
  }
}

export async function companionHtml(jsonId,rawJson) {
  const presentation=parsePresentation(rawJson);
  const entry=htmlEntries.find(item=>item.companion===jsonId);
  if (!entry) throw new Error('Choose an example with an interactive companion.');
  const doc=example(entry.id);
  const first=presentation.slides[0];
  const get=type=>{
    const props=findNode(first.root,type);
    if (!props) throw new Error('This copy is missing its '+type+' component.');
    return props;
  };
  if (entry.id==='request-volume') {
    const chart=get('chart');
    doc.data.rows=chart.data.map(point=>({date:point.label,requests:point.values.v}));
    if (!doc.data.rows.every(row=>/^\d{4}-\d{2}-\d{2}$/.test(row.date))) {
      throw new Error('This example uses weekday labels. The interactive starter supplies 30 dated sample rows.');
    }
  } else if (entry.id==='worklist') {
    const {columns,rows}=get('table');
    doc.data={columns,rows};
  } else if (entry.id==='metric-trends') {
    const {data,series}=get('chart');
    doc.data={labels:data.map(d=>d.label),metrics:series.map(s=>({
      label:s.label,unit:'',values:data.map(d=>d.values[s.key]??null),
    }))};
  } else if (entry.id==='catalogue') {
    const {search,tabs,rows}=get('record-list');
    doc.data={search,tabs,rows:rows.map(({title,description,status})=>({title,description,status})),pageSize:2};
  } else if (entry.id==='choice') {
    doc.data={question:first.title||presentation.title,options:get('comparison').items.map(item=>({
      title:item.title,reason:item.description,
    }))};
  } else if (entry.id==='interactive-brief') {
    doc.data={steps:presentation.slides.map(s=>({
      title:s.title||s.id,detail:s.subtitle||findNode(s.root,'hero')?.description||'',
    }))};
  } else if (entry.id==='tree') {
    const {items}=get('tree');
    const children=parent=>items.filter(item=>item.parent===parent).map(({id,label})=>({
      id,title:label,owner:parent?'Inside '+items.find(item=>item.id===parent).label:'Root',children:children(id),
    }));
    const roots=children(null);
    doc.data={root:roots.length===1?roots[0]:{id:'outline',title:presentation.title,owner:'Root',children:roots}};
  } else if (entry.id==='graph'||entry.id==='process') {
    const {nodes,edges}=get('flow');
    const mapped=new Map(nodes.map(({id,title,description})=>[id,{id,title,description:description||title,stage:0}]));
    for(let i=0;i<nodes.length;i++) {
      for(const {source,target} of edges) {
        const node=mapped.get(target);
        node.stage=Math.max(node.stage,mapped.get(source).stage+1);
      }
    }
    doc.data={start:nodes[0].id,nodes:[...mapped.values()],links:edges.map(({source,target,label})=>({
      from:source,to:target,label:label||mapped.get(target).title,
    }))};
  } else if(entry.id==='timeline') {
    const {items}=get('timeline');
    if(!items.every(item=>/^\d{4}-\d{2}-\d{2}$/.test(item.time))) {
      throw new Error('The source contains phase labels. Supply YYYY-MM-DD dates or open the dated sample with its own dependencies.');
    }
    doc.data={events:items.map((item,i)=>({id:'event-'+(i+1),title:item.title,phase:'Milestone '+(i+1),
      date:item.time,description:item.description||item.title,depends:[]}))};
  } else if (entry.id==='technical-illustration') {
    get('diagram');
    const {output}=renderDraft(presentation,{width:840});
    const nodes=presentation.slides.map((s,i)=>({id:'slide-'+i,title:s.title||s.id,stage:i,
      description:findNode(s.root,'diagram')?.description||s.subtitle||s.id}));
    const bytes=new TextEncoder().encode(output.svg);
    const src='data:image/svg+xml;base64,'+btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
    doc.data={start:nodes[0].id,nodes,backdrop:{src,alt:nodes[0].title},
      links:nodes.slice(1).map((node,i)=>({from:nodes[i].id,to:node.id,label:'Next'}))};
  } else {
    throw new Error('This is a layout companion. Use its editable sample data to get started.');
  }
  const source=sourceFor(doc);
  parseHtml(source);
  return source;
}
