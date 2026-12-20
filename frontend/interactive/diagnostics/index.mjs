import {el, div, button, field, select, choices, range, numeric, stat} from '../dom.mjs';
import {dateKey,spanStatuses} from './samples.mjs';

const dayMs=86400000;
const dayKey=date=>date.toISOString().slice(0,10);
const step=(date,n)=>new Date(+date+n*dayMs);
const text=(value,max=120)=>typeof value==='string' ? value.slice(0,max) : '';
const ms=value=>numeric(value)+' ms';
const setPressed=(node,on)=>node.setAttribute('aria-pressed',String(on));

function calendar(root,{data},api) {
  const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:data.zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const timeFormatter=new Intl.DateTimeFormat('en-US',{timeZone:data.zone,hour:'numeric',minute:'2-digit'});
  const displayDay=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
  const displayMonth=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',year:'numeric'});
  const views=['day','week','month'];
  let mode=views.includes(api.state.view)?views.indexOf(api.state.view):1;
  let date=new Date(dateKey(api.state.date)?api.state.date:data.date);
  let selected=data.events.find(event=>event.id===api.state.selected)?.id??'';
  const events=data.events.map(event=>({
    ...event,
    from:dateFormatter.format(Date.parse(event.start)),
    through:dateFormatter.format(Date.parse(event.end)-1),
  })).toSorted((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  const now=data.now===undefined?null:Date.parse(data.now);
  const nowKey=now===null?null:dateFormatter.format(now);
  const progress=event=>now===null||now<Date.parse(event.start)?'':now<Date.parse(event.end)?' · In progress':' · Ended';
  const content=div('diagnostic-calendar');
  const detail=el('p',{class:'card',role:'status'});
  const label=el('h2');
  const view=choices('Calendar view',['Day','Week','Month'],mode,index=>{mode=index;draw();});
  root.append(view,div('between',label,div('controls',
    button('Previous',()=>navigate(-1)),button('Next',()=>navigate(1)))),
    el('p',{class:'muted'},'Times in '+data.zone),div('diagnostic-schedule',content),detail);
  draw();
  function navigate(direction) {
    if (mode===2) {
      const next=new Date(date);
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth()+direction);
      if (next.getUTCFullYear()>=0&&next.getUTCFullYear()<=9999) date=next;
    } else {
      const next=step(date,direction*(mode===0?1:7));
      if (next.getUTCFullYear()>=0&&next.getUTCFullYear()<=9999) date=next;
    }
    draw();
  }
  function draw() {
    const monday=(date.getUTCDay()+6)%7;
    const first=mode===2?step(date,1-date.getUTCDate()):mode===1?step(date,-monday):date;
    const nextMonth=new Date(first);
    nextMonth.setUTCMonth(first.getUTCMonth()+1,0);
    const length=mode===2?nextMonth.getUTCDate():mode===1?7:1;
    label.textContent=mode===2?displayMonth.format(first):displayDay.format(first)+(mode===1?' – '+displayDay.format(step(first,6)):'');
    content.dataset.view=views[mode];
    content.style.setProperty('--first-column',String((first.getUTCDay()+6)%7+1));
    content.replaceChildren(...Array.from({length},(_,index)=>{
      const current=step(first,index),key=dayKey(current);
      const today=events.filter(event=>event.from<=key&&event.through>=key);
      const rows=today.map(event=>{
        const overlap=today.some(other=>other!==event&&Date.parse(other.start)<Date.parse(event.end)&&Date.parse(event.start)<Date.parse(other.end));
        const from=event.from===key?timeFormatter.format(Date.parse(event.start)):'Midnight';
        const until=event.through===key?timeFormatter.format(Date.parse(event.end)):'Midnight';
        return button(div('',el('strong',{},event.title),
          el('span',{class:'muted'},from+' – '+until+(overlap?' · overlap':'')+(event.video?' · Video call':'')+progress(event)),
          mode===0&&event.detail?el('span',{class:'muted'},event.detail):null),
          ()=>{selected=event.id;refresh();},{'data-event':event.id,'data-tone':event.tone});
      });
      if (key===nowKey) {
        const later=today.findIndex(event=>Date.parse(event.start)>now);
        const marker=el('p',{class:'diagnostic-now'},'Now · '+timeFormatter.format(now));
        if (!rows.length) rows.push(el('p',{class:'muted'},'No events'));
        rows.splice(later<0?rows.length:later,0,marker);
      }
      return div('diagnostic-day',el('h3',{},displayDay.format(current)),rows.length?rows:el('p',{class:'muted'},'No events'));
    }));
    refresh();
  }
  function refresh() {
    content.querySelectorAll('[data-event]').forEach(item=>setPressed(item,item.dataset.event===selected));
    const active=events.find(event=>event.id===selected);
    const time=active ? active.title+' · '+active.from+' '+timeFormatter.format(Date.parse(active.start))+' – '+
      active.through+' '+timeFormatter.format(Date.parse(active.end))+' · '+data.zone : 'Select an event to see its time.';
    const tone=active?.tone;
    detail.textContent=time+(active?.video?' · Video call':'')+(active?progress(active):'')+
      (tone?' · '+tone[0].toUpperCase()+tone.slice(1)+' tone':'')+(active?.detail?' · '+active.detail:'');
    api.summary(label.textContent+' · '+time);
    api.save({view:views[mode],date:dayKey(date),selected});
  }
}

export function directDuration(span,children) {
  let used=0,end=span.start;
  for (const child of children) {
    const from=Math.max(span.start,child.start,end);
    const to=Math.min(span.end,child.end);
    if (to>from) {used+=to-from;end=to;}
  }
  return span.end-span.start-used;
}
const statusCue=status=>status&&el('span',{class:'diagnostic-status','data-status':status},spanStatuses[status]);

function waterfall(root,{data},api) {
  const byParent=new Map();
  for (const span of data.spans) {
    const parent=span.parent??null;
    if (!byParent.has(parent)) byParent.set(parent,[]);
    byParent.get(parent).push(span);
  }
  for (const items of byParent.values()) items.sort((a,b)=>a.start-b.start);
  const sorted=[];
  const inferred=new Set();
  function traverse(parent,depth,path) {
    const children=byParent.get(parent)??[];
    const longest=path&&children.reduce((best,item)=>!best||item.end-item.start>best.end-best.start?item:best,null);
    for (const span of children) {
      const critical=longest===span;
      if (critical) inferred.add(span.id);
      sorted.push({...span,depth,total:span.end-span.start,direct:directDuration(span,byParent.get(span.id)??[])});
      traverse(span.id,depth+1,critical);
    }
  }
  traverse(null,0,true);
  const records=new Map(sorted.map(item=>[item.id,item]));
  let query=text(api.state.query);
  let order=['start','total','direct'].includes(api.state.order)?api.state.order:'start';
  let zoom=[1,2,4,8].includes(api.state.zoom)?api.state.zoom:1;
  let selected=records.get(api.state.selected)??sorted[0];
  let page=Number.isInteger(api.state.page)?Math.max(0,api.state.page):0;
  const frameStart=Math.min(...sorted.map(item=>item.start));
  const frameEnd=Math.max(...sorted.map(item=>item.end));
  const results=div('diagnostic-timeline');
  const details=div('card stack diagnostic-detail');
  const counter=el('p',{class:'muted',role:'status'});
  const search=el('input',{type:'search',value:query,maxlength:120,oninput:event=>{query=event.target.value;page=0;draw();}});
  const previous=button('Previous spans',()=>{page--;draw();});
  const next=button('Next spans',()=>{page++;draw();});
  root.append(div('controls diagnostic-controls',field('Search spans',search),
    select('Sort spans',[['start','Nested start order'],['total','Longest total'],['direct','Longest direct']],order,value=>{order=value;page=0;draw();}),
    select('Timeline zoom',[1,2,4,8].map(value=>[value,value+'×']),zoom,value=>{zoom=Number(value);draw();})),
    results,div('between',counter,div('controls',previous,next)),details);
  draw();
  function classification(row) {
    return row.critical ? 'Recorded critical' : inferred.has(row.id) ? 'Inferred critical' : 'Other span';
  }
  function draw() {
    const term=query.toLowerCase().trim();
    const filtered=sorted.filter(item=>[item.name,item.id,item.service,spanStatuses[item.status]].join(' ').toLowerCase().includes(term));
    if (order!=='start') filtered.sort((a,b)=>b[order]-a[order]||a.start-b.start);
    page=Math.min(page,Math.max(0,Math.ceil(filtered.length/40)-1));
    const first=page*40;
    const rows=filtered.slice(first,first+40);
    const start=zoom===1?frameStart:Math.max(frameStart,Math.min(selected.start,frameEnd-(frameEnd-frameStart)/zoom));
    const duration=Math.max(1,(frameEnd-frameStart)/zoom);
    results.replaceChildren(...rows.map(row=>{
      const bar=div('diagnostic-track',div('diagnostic-span'));
      const left=Math.max(0,Math.min(100,100*(row.start-start)/duration));
      const right=Math.max(left,Math.min(100,100*(row.end-start)/duration));
      bar.firstElementChild.style.setProperty('--bar-left',left+'%');
      bar.firstElementChild.style.setProperty('--bar-width',(right-left)+'%');
      const item=button(div('',el('strong',{},row.name),el('span',{class:'muted'},(row.service?row.service+' · ':'')+ms(row.total)+' total · '+ms(row.direct)+' direct · '+classification(row)),
        statusCue(row.status),bar),
        ()=>{selected=row;draw();results.querySelector('[aria-pressed=true]')?.focus();},{'aria-pressed':String(row===selected)});
      if (row.critical||inferred.has(row.id)) item.dataset.critical='';
      item.style.setProperty('--span-depth',Math.min(5,row.depth)*10+'px');
      return item;
    }));
    counter.textContent=rows.length?(first+1)+'–'+(first+rows.length)+' of '+numeric(filtered.length)+' spans':'No matching spans';
    previous.disabled=page===0;
    next.disabled=first+rows.length>=filtered.length;
    if (document.activeElement===previous&&previous.disabled) (next.disabled?search:next).focus();
    if (document.activeElement===next&&next.disabled) (previous.disabled?search:previous).focus();
    details.replaceChildren(el('h2',{},selected.name),div('grid',stat('Total',ms(selected.total)),stat('Direct',ms(selected.direct)),
      stat('Critical path',classification(selected)),selected.service&&stat('Service',selected.service),
      selected.status&&stat('Status',statusCue(selected.status))),el('dl',{class:'diagnostic-attributes'},Object.entries(selected.attributes??{}).flatMap(([key,value])=>
      [el('dt',{},key),el('dd',{},String(value))])));
    api.summary(counter.textContent+' · '+selected.name+(selected.service?' · '+selected.service:'')+
      (selected.status?' · '+spanStatuses[selected.status]:'')+' · '+ms(selected.direct)+' direct, '+ms(selected.total)+' total');
    api.save({query,order,zoom,selected:selected.id,page});
  }
}

function flame(root,{data},api) {
  const names=new Map(data.frames.map(frame=>[frame.id,frame.name+(frame.category?' · '+frame.category:'')]));
  const categories=[...new Set(data.frames.map(frame=>frame.category).filter(Boolean))];
  const categoryOf=new Map(data.frames.map(frame=>[frame.id,frame.category]));
  const paint=(node,category)=>{
    node.dataset.category=category;
    node.style.setProperty('--category','var(--series-'+(categories.indexOf(category)%6+1)+')');
    return node;
  };
  const samples=data.samples.toSorted((a,b)=>a.start-b.start);
  const intervals=[];
  const totals=new Map();
  const first=samples[0].start;
  let end=first,idle=0;
  function add(sample) {
    intervals.push(sample);
    if (!sample.stack.length) idle+=sample.duration;
    for (const id of new Set(sample.stack)) {
      if (!totals.has(id)) totals.set(id,{self:0,inclusive:0});
      totals.get(id).inclusive+=sample.duration;
    }
    if (sample.stack.length) totals.get(sample.stack.at(-1)).self+=sample.duration;
  }
  for (const sample of samples) {
    if (end<sample.start) add({start:end,duration:sample.start-end,stack:[]});
    add(sample);
    end=sample.start+sample.duration;
  }
  let zoom=[1,2,4,8,16,32,64].includes(api.state.zoom)?api.state.zoom:1;
  let pan=Number.isInteger(api.state.pan)&&api.state.pan>=0&&api.state.pan<=100?api.state.pan:0;
  const initialSelection=intervals.find(item=>item.stack.length)?.stack.at(-1)??null;
  let selected=api.state.selected===null||totals.has(api.state.selected)?api.state.selected:initialSelection;
  let page=Number.isInteger(api.state.page)?Math.max(0,api.state.page):0;
  const plot=div('diagnostic-flame');
  const summary=div('grid diagnostic-stats');
  const label=el('p',{class:'muted',role:'status'});
  const prev=button('Previous samples',()=>{page--;draw();});
  const next=button('Next samples',()=>{page++;draw();});
  const panControl=range('Pan (%)',0,100,pan,1,value=>{pan=value;page=0;draw();});
  const panInput=panControl.querySelector('input');
  root.append(div('controls diagnostic-controls',
    select('Zoom',[1,2,4,8,16,32,64].map(value=>[value,value+'×']),zoom,value=>{zoom=Number(value);page=0;draw();}),
    panControl),
    summary,...(categories.length?[el('ul',{class:'diagnostic-legend','aria-label':'Frame categories'},
      categories.map(category=>paint(el('li',{},category),category)))]:[]),plot,div('between',label,div('controls',prev,next)));
  draw();
  function draw() {
    panInput.disabled=zoom===1;
    const width=(end-first)/zoom;
    const start=first+pan/100*(end-first-width);
    const shown=intervals.filter(item=>item.start+item.duration>start&&item.start<start+width);
    page=Math.min(page,Math.max(0,Math.ceil(shown.length/80)-1));
    const items=shown.slice(page*80,(page+1)*80);
    const depth=Math.min(128,Math.max(1,...items.map(item=>item.stack.length)));
    plot.style.setProperty('--flame-depth',String(depth));
    plot.replaceChildren(...items.flatMap(item=>{
      const ids=item.stack.length?item.stack:[null];
      return ids.map((id,index)=>{
        const name=names.get(id)??'Idle';
        const focusKey=item.start+'-'+index;
        const cell=button(name,()=>{
          selected=id;
          draw();
          plot.querySelector('[data-sample="'+focusKey+'"]')?.focus();
        },{
          'aria-label':name+' · '+ms(item.start)+' start · '+ms(item.duration)+' duration',
          'aria-pressed':String(selected===id),'data-sample':focusKey,title:name+' · '+ms(item.duration),
        });
        if (id===null) cell.dataset.idle='';
        if (categoryOf.get(id)) paint(cell,categoryOf.get(id));
        const left=Math.max(0,100*(item.start-start)/width);
        const right=Math.min(100,100*(item.start+item.duration-start)/width);
        cell.style.setProperty('--flame-left',left+'%');
        cell.style.setProperty('--flame-width',(right-left)+'%');
        cell.style.setProperty('--flame-top',index*29+'px');
        return cell;
      });
    }));
    const timing=totals.get(selected);
    summary.replaceChildren(stat('Idle',ms(idle)),stat('Self',ms(timing?.self??idle),names.get(selected)??'Idle'),
      stat('Inclusive',ms(timing?.inclusive??idle),names.get(selected)??'Idle'));
    label.textContent=items.length ? (page*80+1)+'–'+(page*80+items.length)+' of '+shown.length+' samples in view' : 'No samples in view';
    prev.disabled=page===0;
    next.disabled=(page+1)*80>=shown.length;
    api.summary(label.textContent+' · '+ms(idle)+' idle · '+ms(timing?.self??idle)+' self · '+ms(timing?.inclusive??idle)+' inclusive');
    api.save({zoom,pan,selected,page});
  }
}

function stack(root,{data},api) {
  const raw=el('details',{},el('summary',{},'Raw error'),el('pre',{},data.raw));
  const causes=data.causes??[];
  if (!causes.some(cause=>cause.frames.length)) {
    raw.open=true;
    root.append(raw);
    api.summary(data.raw);
    return;
  }
  let cause=Number.isInteger(api.state.cause)&&causes[api.state.cause]?api.state.cause:0;
  let active=Number.isInteger(api.state.active)?api.state.active:0;
  let page=Number.isInteger(api.state.page)?Math.max(0,api.state.page):0;
  const detail=div('card stack');
  const records=div('stack diagnostic-frames');
  const pages=el('p',{class:'muted',role:'status'});
  const previous=button('Previous frames',()=>{page--;draw();});
  const next=button('Next frames',()=>{page++;draw();});
  root.append(select('Cause',causes.map((item,index)=>[index,item.message]),cause,value=>{
    cause=Number(value);active=0;page=0;draw();
  }),records,div('between',pages,div('controls',previous,next)),detail,raw);
  draw();
  function draw() {
    const entry=causes[cause];
    page=Math.min(page,Math.max(0,Math.ceil(entry.frames.length/40)-1));
    const index=page*40;
    const shown=entry.frames.slice(index,index+40);
    let runtimeGroup=null;
    records.replaceChildren();
    shown.forEach((frame,n)=>{
      const item=button(frame.function+' · '+frame.file+':'+frame.line,()=>{
        active=index+n;selectFrame();
      },{'data-frame':index+n});
      if (frame.async) records.append(el('p',{class:'muted'},'Async boundary'));
      if (!frame.runtime||frame.async) runtimeGroup=null;
      if (frame.runtime) {
        if (!runtimeGroup) {
          runtimeGroup=el('details',{open:shown[active-index]?.runtime&&active-index>=n},el('summary',{},'Runtime frames'));
          records.append(runtimeGroup);
        }
        runtimeGroup.append(item);
      } else records.append(item);
    });
    pages.textContent=shown.length?(index+1)+'–'+(index+shown.length)+' of '+entry.frames.length+' frames':'No frames';
    previous.disabled=page===0;
    next.disabled=index+shown.length>=entry.frames.length;
    selectFrame();
  }
  function selectFrame() {
    const entry=causes[cause];
    const frame=entry.frames[active];
    records.querySelectorAll('[data-frame]').forEach(node=>setPressed(node,Number(node.dataset.frame)===active));
    detail.replaceChildren(el('h2',{},frame?.function??entry.message),
      frame?el('p',{class:'muted'},frame.file+':'+frame.line):null,
      frame?.source?.length?el('pre',{tabindex:0,'aria-label':'Source excerpt'},frame.source.join('\n')):null);
    api.summary(entry.message+(frame?' · '+frame.function:''));
    api.save({cause,active,page});
  }
}

const templates={calendar,'request-waterfall':waterfall,'flame-chart':flame,'stack-trace':stack};
export function mount(root,doc,api) {
  return templates[doc.id](root,doc,api);
}
