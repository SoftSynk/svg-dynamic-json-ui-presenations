import {el,div,button,field,stat,numeric,table,select,choices,markChoice} from '../dom.mjs';
import {tabset} from './controls.mjs';
import {dateOK,viewFor} from './samples.mjs';

const sum=(rows,key)=>rows.reduce((acc,row)=>acc+row[key],0);
const values=(rows,key)=>[...new Set(rows.map(r=>r[key]))].sort();
const amount=(v,key)=>(key==='revenue'?'$':'')+numeric(v);

function breakdown(rows,field,key='orders',style='Bar',{all='All orders',format=v=>amount(v,key)}={}) {
  const groups=field?values(rows,field).map(name=>[name,sum(rows.filter(r=>r[field]===name),key)]):[[all,sum(rows,key)]];
  const max=Math.max(...groups.map(pair=>pair[1]))||1;
  if(style==='Table') return table(['Group',key],groups.map(([name,n])=>[name,format(n)]),'Breakdown');
  return div('stack',groups.map(([name,n])=>{
    const bar=div('order-bar');
    bar.style.width=n/max*100+'%';
    return div('order-row',div('between',name,el('strong',{},format(n))),div('order-track',bar));
  }));
}

/** Wording and bars for the configured measure. A custom key never takes on the sample's units. */
function measureView(data) {
  const view=viewFor(data),{custom,measure}=view;
  return {...view,total:custom?measure.label:'All orders',
    bars:(rows,group)=>breakdown(rows,group,measure.key,'Bar',custom?{all:'All rows',format:numeric}:{})};
}

export function analysis(root,{id,data},api) {
  const {rows}=data;
  let key=api.state.key||'orders';
  function render(panel) {
    panel.replaceChildren(stat(key==='orders'?'Orders':'Revenue · USD',amount(sum(rows,key),key)),breakdown(rows,'region',key));
    api.summary(key+' · '+amount(sum(rows,key),key));
  }
  if(id==='tabs') {
    root.append(...tabset(['Orders','Revenue'],Number(key==='revenue'),(panel,i,save)=>{
      key=i?'revenue':'orders';render(panel);
      if(save) api.save({key});
    },api.scope));
  } else {
    const {custom,dimensions,measure,total,bars}=measureView(data);
    const options=[...dimensions.map(({key,label})=>[key,label]),['','No breakdown']];
    let group=options.some(([key])=>key===api.state.group)?api.state.group:dimensions[0].key;
    const detail=div('stack',bars(rows,group));
    root.append(select(custom?'Group by':'Group orders by',options,group,v=>{
      group=v;detail.replaceChildren(bars(rows,group));api.save({group});
    }),stat(total,numeric(sum(rows,measure.key)),'Across every group'),detail);
  }
}

/** Filters over the orders rows. `name` is the wording for chips, and `test` marks a date bound. */
const orderFilters={
  region:{key:'region',label:'Region',name:'region'},
  channel:{key:'channel',label:'Channel',name:'channel'},
  from:{key:'from',label:'From',name:'from',test:(row,date)=>row.date>=date},
  to:{key:'to',label:'Through',name:'through',test:(row,date)=>row.date<=date},
};

/** Accept only known filters whose saved value still exists in the source. */
function filterState(rows,filters,saved,initial={}) {
  return Object.fromEntries(filters.map(({key,test})=>{
    const value=saved[key];
    const valid=value===''||(test?dateOK(value):rows.some(r=>r[key]===value));
    return [key,valid?value:initial[key]??''];
  }));
}

/** Controls and removable chips for the given filters; other view state never becomes a chip. */
function filterBar(rows,filters,state,change) {
  const inputs={},controls=div('controls'),chips=div('controls');
  for(const {key,label,test} of filters) {
    const control=test?field(label,el('input',{type:'date',value:state[key],onchange:e=>change(key,e.target.value)})):
      select(label,[['','All'],...values(rows,key)],state[key],v=>change(key,v));
    inputs[key]=control.querySelector('input,select');
    controls.append(control);
  }
  function sync({disabled=false,invalidDates=false}={}) {
    for(const {key,test} of filters) {
      inputs[key].disabled=disabled;
      if(test) inputs[key].setAttribute('aria-invalid',String(invalidDates));
    }
    const active=filters.filter(({key})=>state[key]);
    chips.hidden=disabled||!active.length;
    // Custom dimensions can share values such as Yes and No, so their chips also show the label.
    chips.replaceChildren(...active.map(({key,label,name,test})=>
      button((test||!name?label+' ':'')+state[key]+' ×',()=>{
        inputs[key].value='';change(key,'');inputs[key].focus();
      },{'aria-label':'Clear '+(name??label)+' '+state[key]})));
  }
  return {controls,chips,sync};
}

const matching=(rows,filters,state)=>rows.filter(row=>filters.every(({key,test})=>
  !state[key]||(test?test(row,state[key]):row[key]===state[key])));
const noMatches='No matching orders. Clear a filter or choose different dates.';

export function filtered(root,doc,api) {
  if(doc.id==='linked-dashboard') return dashboard(root,doc,api);
  const {rows}=doc.data,{custom,dimensions,measure,total,bars}=measureView(doc.data);
  const filters=custom?dimensions:[orderFilters.region,orderFilters.channel];
  // The sample opens on its first row to show the chips. Other data starts unfiltered.
  const state=filterState(rows,filters,api.state,custom?{}:rows[0]);
  const panel=div('stack');
  const bar=filterBar(rows,filters,state,(key,value)=>{state[key]=value;render();api.save(state);});
  function render() {
    const visible=matching(rows,filters,state);
    bar.sync();
    api.summary(visible.length+' matching rows of '+rows.length+'.');
    panel.replaceChildren(...visible.length?[
      div('grid',stat(measure.label,numeric(sum(visible,measure.key))),stat(total+' · unfiltered',numeric(sum(rows,measure.key)))),
      bars(visible,dimensions[0].key),
    ]:[el('p',{role:'status'},custom?'No matching rows. Clear a filter.':noMatches)]);
  }
  root.append(bar.controls,bar.chips,panel);
  render();
}

const dashboardFilters=[orderFilters.region,orderFilters.from,orderFilters.to];
const measures={orders:'Orders',revenue:'Revenue · USD'};
const columns={date:'Date',region:'Region',channel:'Channel',...measures};
const blockDefaults=[{type:'Total',width:4},{type:'Breakdown',width:8},{type:'Records',width:12}];
const services={
  ready:{action:'Refresh',text:'Local extract refreshed'},
  stale:{action:'Invalidate',text:'Stale data · refresh required.'},
  error:{action:'Fail refresh',text:'Refresh failed · data unavailable.',blocked:true,role:'alert'},
  denied:{action:'Deny access',text:'Permission denied · data unavailable.',blocked:true,role:'alert'},
  empty:{action:'Empty result',text:'No rows returned.',blocked:true},
};

/** Rebuild the view from known keys so stale or foreign saved fields are dropped. */
function dashboardState(rows,saved) {
  const pick=(value,allowed)=>allowed.includes(value)?value:allowed[0];
  const text=(value,max)=>typeof value==='string'?value.slice(0,max):'';
  const arranged=Array.isArray(saved.blocks)&&saved.blocks.length===blockDefaults.length&&blockDefaults.every(({type})=>
    saved.blocks.some(b=>b?.type===type&&[4,6,8,10,12].includes(b.width)));
  return {
    ...filterState(rows,dashboardFilters,saved),
    metric:pick(saved.metric,Object.keys(measures)),
    group:pick(saved.group,['channel','region','']),
    sort:pick(saved.sort,Object.keys(columns)),direction:saved.direction===-1?-1:1,
    heading:text(saved.heading,140),chart:pick(saved.chart,['Bar','Table']),
    note:text(saved.note,280),noteScope:text(saved.noteScope,320),
    blocks:(arranged?saved.blocks:blockDefaults).map(({type,width})=>({type,width})),
  };
}

function dashboard(root,{data:{rows}},api) {
  const state=dashboardState(rows,api.state);
  const days=rows.map(r=>r.date).sort();
  let service='ready';
  const notice=div('stack'),grid=div('report-grid'),list=div('stack'),facts=div('stack');
  const status=el('p',{role:'status'},'Embedded extract · cached locally');
  const bar=filterBar(rows,dashboardFilters,state,(key,value)=>{state[key]=value;commit();});
  const grouping=select('Break down by',[['region','Region'],['channel','Channel'],['','No breakdown']],state.group,v=>{
    state.group=v;commit();
  });
  bar.controls.append(grouping);
  const [tabs,panel]=tabset(Object.values(measures),Object.keys(measures).indexOf(state.metric),(_,i,save)=>{
    state.metric=Object.keys(measures)[i];
    if(save) commit();
  },api.scope);
  tabs.setAttribute('aria-label','Metric');
  const blockControls=arrange(state.blocks,list,render,position=>{
    api.save(state);api.summary(position);
  });
  const scope=()=>[state.region||'All regions',(state.from||days[0])+' – '+(state.to||days.at(-1))].join(' · ');
  const simulation=choices('Refresh simulation',Object.values(services).map(s=>s.action),0,i=>setService(Object.keys(services)[i]));

  function commit() {render();api.save(state);}
  function setService(next) {
    service=next;
    markChoice(simulation,Object.keys(services).indexOf(next));
    status.textContent=services[next].text;
    render();
  }

  function records(visible) {
    const {sort,direction}=state;
    const sorted=visible.toSorted((a,b)=>direction*(sort in measures?a[sort]-b[sort]:a[sort].localeCompare(b[sort],'en')));
    const fields=Object.keys(columns);
    const headers=fields.map(key=>button([columns[key],el('span',{'aria-hidden':'true'},key===sort?direction===1?' ↑':' ↓':'')],()=>{
      state.direction=key===sort?-direction:1;state.sort=key;
      commit();
      grid.querySelectorAll('thead button')[fields.indexOf(key)].focus();
    }));
    const view=table(headers,sorted.map(r=>fields.map(key=>key in measures?amount(r[key],key):r[key])),'Filtered orders');
    view.querySelector('caption').className='sr-only';
    view.querySelectorAll('thead th')[fields.indexOf(sort)].setAttribute('aria-sort',direction===1?'ascending':'descending');
    view.querySelector('table').append(el('tfoot',{},el('tr',{},el('th',{scope:'row',colspan:3},'Total · '+numeric(visible.length)+' rows'),
      ...Object.keys(measures).map(key=>el('td',{},amount(sum(visible,key),key))))));
    const copy=el('textarea',{readonly:true,rows:6,'aria-label':'Visible rows as JSON',hidden:true});
    const copied=el('p',{role:'status'});
    return [view,div('controls',button('Copy visible rows',()=>{
      copy.value=JSON.stringify(sorted.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]]))),null,2);
      copy.hidden=false;copy.select();copied.textContent='Visible rows selected. Use Copy on your device.';
    }),copied),copy];
  }

  function render() {
    const {metric,group}=state,{blocked,text,role}=services[service];
    const invalidDates=!!state.from&&!!state.to&&state.from>state.to;
    const visible=blocked||invalidDates?[]:matching(rows,dashboardFilters,state);
    const total=amount(sum(visible,metric),metric);
    const messages=service==='ready'?[]:[text];
    if(!blocked&&invalidDates) messages.push('Choose a From date on or before Through.');
    else if(!blocked&&!visible.length) messages.push(noMatches);

    bar.sync({disabled:!!blocked,invalidDates});
    grouping.querySelector('select').disabled=!!blocked;
    tabs.hidden=adjust.hidden=!!blocked;
    panel.hidden=!visible.length;
    notice.hidden=!messages.length;
    notice.replaceChildren(...messages.length?[div('between card',el('p',{role:role||(invalidDates?'alert':'status')},messages.join(' ')),
      service==='ready'?null:button('Refresh data',()=>{
        setService('ready');tabs.querySelector('[aria-selected=true]').focus();
      }))]:[]);
    api.summary([...messages,...visible.length?[measures[metric]+' '+total+' · '+visible.length+' matching rows of '+rows.length+'.']:[]].join(' '));

    const content={
      Total:()=>[el('h2',{},measures[metric]),div('value',total),div('muted',scope())],
      Breakdown:()=>[el('h2',{},state.heading||measures[metric]+(group?' by '+group:'')),breakdown(visible,group,metric,state.chart)],
      Records:()=>[el('h2',{},'Records'),...records(visible)],
    };
    grid.replaceChildren(...visible.length?state.blocks.map(({type,width})=>{
      const block=div('card stack',...content[type]());
      block.style.gridColumn='span '+width;
      return block;
    }):[]);
    annotation.replaceChildren(...state.note&&visible.length?[el('p',{},state.note),
      div('muted','Note for '+state.noteScope+(state.noteScope===scope()?'':' · current view differs'))]:[]);
    annotation.hidden=!annotation.children.length;
    list.replaceChildren(...state.blocks.map((block,i)=>div('between',block.type,blockControls(block,i))));
    facts.replaceChildren(...blocked?[]:[
      el('p',{},'Embedded rows · '+numeric(rows.length)+' records · '+days[0]+' – '+days.at(-1)),
      el('p',{},'Sum of '+(metric==='revenue'?'revenue in USD':'orders')+(group?', grouped by '+group:'')+'. '+
        numeric(visible.length)+' of '+numeric(rows.length)+' source rows match '+scope()+'.')]);
  }

  const annotation=div('card dashboard-note');
  const adjust=el('details',{},el('summary',{},'Adjust layout and annotation'),div('stack',list,
    blockFields(state,commit,'Automatic'),
    field('Note on this view',el('textarea',{maxlength:280,rows:2,oninput:e=>{
      state.note=e.target.value;state.noteScope=scope();commit();
    }},state.note))));
  panel.append(annotation,grid);
  root.append(div('linked-dashboard stack',bar.controls,bar.chips,tabs,notice,panel,adjust,
    el('details',{},el('summary',{},'Inspect source and calculation'),div('stack',facts,simulation,status))));
  render();
}

/** Heading and chart choices for one block. */
function blockFields(s,change,placeholder) {
  return div('controls',field('Heading',el('input',{maxlength:140,value:s.heading,placeholder,oninput:e=>{
    s.heading=e.target.value;change();
  }})),select('Chart',['Bar','Table'],s.chart,v=>{s.chart=v;change();}));
}

/** Move and resize controls. `draw` rebuilds `list`, whose children follow block order. */
function arrange(blocks,list,draw,done) {
  function move(i,j,resize) {
    if(resize) blocks[i].width=blocks[i].width===12?4:blocks[i].width+2;
    else [blocks[i],blocks[j]]=[blocks[j],blocks[i]];
    draw();
    const controls=list.children[j].querySelectorAll('button');
    const used=resize?2:j>i?1:0;
    controls[controls[used].disabled?1-used:used].focus();
    done(blocks[j].type+' · position '+(j+1)+' of '+blocks.length+', '+blocks[j].width+' columns');
  }
  return ({type,width},i)=>div('controls arrange-controls',button('←',()=>move(i,i-1),{disabled:i===0,'aria-label':'Move '+type+' earlier'}),
    button('→',()=>move(i,i+1),{disabled:i===blocks.length-1,'aria-label':'Move '+type+' later'}),
    button(width+'/12',()=>move(i,i,true),{'aria-label':'Resize '+type+' · '+width+'/12 columns'}));
}

export function block(root,{data},api) {
  const s={heading:data.heading,chart:'Bar',...api.state};
  const title=el('h2'),plot=div('stack');
  function draw() {
    title.textContent=s.heading||'Untitled report';
    plot.replaceChildren(breakdown(data.rows,'region','revenue',s.chart));
  }
  root.append(blockFields(s,()=>{draw();api.save(s);},'Untitled report'),div('card stack',title,plot),
    el('details',{},el('summary',{},'Inspect source and calculation'),
      el('p',{},'Block revenue-01 · '+data.source+' · Updated '+data.updated),
      el('p',{},'Sum of revenue in USD, grouped by region. '+data.rows.length+' source rows.')));
  draw();
}

export function layout(root,{data:{rows}},api) {
  const grid=div('report-grid');
  const blocks=api.state.blocks||[{type:'Orders',width:6},{type:'Revenue',width:6},{type:'Region',width:12}];
  const controls=arrange(blocks,grid,draw,position=>{api.save({blocks});api.summary(position);});
  function draw() {
    grid.replaceChildren(...blocks.map(({type,width},i)=>{
      const block=div('card stack',el('h2',{},type),type==='Region'?breakdown(rows,'region'):
        div('value',amount(sum(rows,type.toLowerCase()),type.toLowerCase())),controls({type,width},i));
      block.style.gridColumn='span '+width;
      return block;
    }));
  }
  root.append(div('muted','Move cards in reading order. Select a width to cycle from 4 to 12 columns.'),grid);
  draw();
}
