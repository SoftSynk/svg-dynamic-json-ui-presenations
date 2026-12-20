import { el, div, button, field, table, numeric, markChoice } from '../dom.mjs';
import { windowRows } from './samples.mjs';
import {inputs,form,dates,surfaces} from './controls.mjs';
import {analysis,filtered,block,layout} from './orders.mjs';
import {metrics,worklist,explorer} from './records.mjs';

const shortDay=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});

function volume(root,{data},api) {
  const ranges = [7,30].map(n => windowRows(data.rows,n));
  let index = api.state.days === 30 && ranges[1].length ? 1 : 0;
  let selection = api.state.selection;
  const total = div('value');
  const interval = div('muted');
  const plot = div('volume-bars');
  const scale = div('volume-axis');
  scale.setAttribute('aria-hidden','true');
  const readout = div('volume-detail');
  const picker = el('select', {'aria-label':'Select date'});
  const dateField = field('Select date',picker);
  dateField.classList.add('volume-day-picker');
  const details = el('details',{},el('summary',{},'Daily values'));
  const controls = div('controls', [7,30].map((n,i)=>button(n+' days',()=>{
    index=i;
    selection=null;
    draw();
    save();
  },{disabled:!ranges[i].length})));
  function save() {api.save({days:index ? 30 : 7,selection});}
  function draw() {
    markChoice(controls,index);
    const rows = ranges[index];
    if (!rows.length) {
      const dates=new Set(data.rows.map(r=>r.date));
      const last=Date.parse([...dates].sort().at(-1));
      const missing=Array.from({length:7},(_,n)=>new Date(last-(6-n)*86400000).toISOString().slice(0,10)).filter(d=>!dates.has(d));
      root.replaceChildren(controls,el('p',{role:'alert'},'Missing days in the latest week · '+missing.join(', ')),
        table(['Date','Requests'],data.rows.map(row=>[row.date,numeric(row.requests)]),'Available days'));
      return;
    }
    const sum = rows.reduce((s,r)=>s+r.requests,0);
    const maximum = Math.max(1,...rows.map(row=>row.requests));
    total.textContent=numeric(sum);
    interval.textContent=rows[0].date+' – '+rows.at(-1).date;
    details.replaceChildren(el('summary',{},'Daily values · '+numeric(sum)+' total'),
      table(['Date','Requests'],rows.map(row=>[row.date,numeric(row.requests)]),'Daily requests'));
    dateField.hidden=rows.length!==30;
    if(!dateField.hidden) {
      picker.replaceChildren(...rows.map(row=>el('option',{value:row.date},row.date)));
      picker.onchange=()=>{
        selectDay(picker.selectedIndex);
        save();
      };
    }
    function selectDay(i) {
      selection=rows[i].date;
      if(!dateField.hidden)picker.value=selection;
      const description=selection+' · '+numeric(rows[i].requests)+' requests';
      markChoice(plot,i);
      readout.textContent=description;
      api.summary(numeric(sum)+' requests across '+rows.length+' days. '+description);
      [...details.querySelectorAll('tbody tr')].forEach((row,j)=>row.classList.toggle('highlight',i===j));
    }
    plot.replaceChildren(...rows.map((row,i)=>{
      const bar=el('span');
      bar.style.height=(100*row.requests/maximum)+'%';
      const item=button(bar,()=>{selectDay(i);save();},{'aria-label':row.date+' · '+numeric(row.requests)+' requests'});
      item.addEventListener('keydown',e=>{
        if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const next=Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowLeft'?-1:1)));
        plot.children[next].focus();
        selectDay(next);
        save();
      });
      return item;
    }));
    // Label every day of a week, or every sixth day of a month. Each bar already names its full date.
    scale.replaceChildren(...rows.map((row,i)=>el('span',{},rows.length<=7||i%6===2?shortDay.format(Date.parse(row.date)):'')));
    const current=rows.findIndex(row=>row.date===selection);
    selectDay(current<0?rows.length-1:current);
  }
  root.append(div('between',div('',total,interval),controls),div('volume-chart',plot,scale),readout,dateField,details);
  if(!ranges[1].length) root.append(div('muted','A 30-day view needs 30 consecutive days ending at the latest date.'));
  draw();
}
export function mount(root,doc,api) {
  const renderers={
    'request-volume':volume,'input-lab':inputs,'form-controls':form,'date-range':dates,
    'surface-kit':surfaces,'labeled-select':analysis,tabs:analysis,filters:filtered,
    'linked-dashboard':filtered,'dashboard-layout':layout,'editable-block':block,
    'metric-trends':metrics,worklist,'data-explorer':explorer,
  };
  return renderers[doc.id](root,doc,api);
}
