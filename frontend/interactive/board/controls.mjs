import {el,div,button,field,stat,numeric,markChoice} from '../dom.mjs';
import {dateOK,windowFor} from './samples.mjs';

export function inputs(root,{data},api) {
  const {scope=''}=api;
  const stored=api.state.rate;
  const initial=Number.isFinite(stored)&&stored>=0&&stored<=100?stored:data.rate;
  const slider=el('input',{type:'range',min:0,max:100,step:0.01,value:initial});
  const text=el('input',{inputmode:'decimal',value:initial,'aria-describedby':scope+'rate-help'});
  const result=div('value');
  const hint=el('p',{id:scope+'rate-help',role:'status'});
  function change(save=true) {
    const value=Number(text.value);
    const pending=/^(?:\d{0,3}\.)?$/.test(text.value)&&(text.value==='.'||!text.value||value<=100);
    const valid=/^(?:\d{1,3}|\d{0,3}\.\d{1,2})$/.test(text.value)&&value<=100;
    hint.textContent=valid?'Per hour · 0 to 100':pending?'Enter a rate.':'Enter 0 to 100 with up to two decimals.';
    text.setAttribute('aria-invalid',String(!valid&&!pending));
    result.textContent=valid?numeric(value*data.hours):'—';
    if(valid) {
      slider.value=String(value);
      api.summary(result.textContent+' jobs over '+data.hours+' hours');
      if(save) api.save({rate:value});
    } else api.summary('Capacity unavailable until a rate is entered.');
  }
  slider.oninput=()=>{text.value=slider.value;change();};
  text.oninput=()=>change();
  root.append(div('card stack',field('Processing rate',slider),field('Jobs per hour',text),hint),
    div('card',div('muted','Capacity over '+data.hours+' hours'),result,'jobs'));
  change(false);
}

export function form(root,{data},api) {
  const old=api.state;
  const state={name:typeof old.name==='string'?old.name.slice(0,120):data.name,
    date:old.date===''||dateOK(old.date)?old.date:data.date,
    color:typeof old.color==='string'&&/^#[0-9a-f]{6}$/i.test(old.color)?old.color:data.color,
    active:typeof old.active==='boolean'?old.active:true,copy:old.copy===true};
  const output=div('card label-preview');
  const controls=div('grid native-controls');
  function draw() {
    output.textContent=state.name?.trim()&&dateOK(state.date)?
      [state.name,state.active?'Scheduled for '+state.date:'Paused',state.copy?'Copy included':'No copy'].join(' · '):
      'Provide a report name and a valid date.';
    output.style.setProperty('--label-color',state.color);
    api.summary(output.textContent);
  }
  for (const [key,type,label] of [['name','text','Report name'],['date','date','Delivery date'],['color','color','Label color'],
    ['active','checkbox','Enable schedule'],['copy','checkbox','Include a copy'],['local','file','Local attachment'],['owner','text','Owner (locked)']]) {
    const toggle=type==='checkbox';
    const input=el('input',{type,role:key==='active'?'switch':null,checked:toggle&&state[key],
      value:key==='owner'?'Operations':toggle?null:state[key],disabled:key==='owner',maxlength:120,required:key==='name'||key==='date'});
    input.oninput=()=>{
      if(type==='file') {api.summary(input.files.length?'Selected locally. No file was uploaded.':'Attachment cleared.');return;}
      state[key]=toggle?input.checked:input.value;
      draw();api.save(state);
    };
    controls.append(field(label,input));
  }
  output.setAttribute('role','status');
  root.append(controls,output);
  draw();
}

export function dates(root,{data},api) {
  const shift=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
  const saved=api.state;
  const {earliest,presets,defaultDays}=windowFor(data);
  const bounded=data.earliest!==undefined;
  const latest=dateOK(saved.latest)&&saved.latest>data.latest?saved.latest:data.latest;
  const fixed=saved.rolling===0&&dateOK(saved.from)&&dateOK(saved.to)&&saved.from>=earliest&&saved.from<=saved.to&&saved.to<=latest;
  const rolling=fixed?0:presets.includes(saved.rolling)?saved.rolling:defaultDays;
  const state={latest,rolling,from:fixed?saved.from:null,to:fixed?saved.to:null};
  const limits={type:'date',min:bounded?earliest:null};
  const start=el('input',limits),end=el('input',limits);
  const warning=el('p',{role:'alert'}),report=div('card');
  const controls=div('controls',presets.map(n=>button('Last '+n+(n===1?' day':' days'),()=>{state.rolling=n;draw();})));
  function draw(save=true) {
    if(state.rolling) {
      state.to=state.latest;
      const first=shift(state.to,1-state.rolling);
      state.from=first<earliest?earliest:first;
    }
    start.value=state.from;end.value=state.to;
    markChoice(controls,presets.indexOf(state.rolling));
    warning.textContent='';
    report.replaceChildren(div('muted',state.rolling?'Rolling window':'Fixed dates'),
      el('h2',{},state.from+' – '+state.to),div('muted',bounded?'Available data · '+earliest+' – '+state.latest:'Latest data · '+state.latest));
    api.summary((state.rolling?'Rolling window':'Fixed dates')+' · '+state.from+' to '+state.to+' · Latest '+state.latest);
    if(save) api.save(state);
  }
  root.append(controls,div('controls',field('From',start),field('Through',end),
    button('Apply dates',()=>{
      if(!start.value||!end.value||start.value<earliest||start.value>end.value||end.value>state.latest) {
        warning.textContent='Use ordered dates '+(bounded?'from '+earliest+' ':'')+'through '+state.latest+'.';return;
      }
      Object.assign(state,{from:start.value,to:end.value,rolling:0});draw();
    })),warning,report,button('Refresh · add one day',()=>{
      if (state.latest<'9999-12-31') state.latest=shift(state.latest,1);
      draw();
    },{class:'board-action'}));
  draw(false);
}

export function surfaces(root,{data},api) {
  const {scope=''}=api;
  const detail=div('card stack status-detail');
  const tips=el('p',{id:scope+'help',role:'tooltip',hidden:true},'Each percentage is the share of planned tasks already completed.');
  const info=button('ⓘ',()=>{tips.hidden=false;},{'aria-label':'About completion','aria-describedby':scope+'help'});
  info.onfocus=info.onmouseenter=()=>{tips.hidden=false;};
  info.onblur=info.onmouseleave=()=>{tips.hidden=true;};
  info.onkeydown=e=>{if(e.key==='Escape') tips.hidden=true;};
  function draw(i) {
    const n=data.progress[i];
    markChoice(tiles,i);
    detail.replaceChildren(stat(data.projects[i],n+'%',n>=75?'On track':n<25?'At risk':'In progress'),
      el('meter',{min:0,max:100,value:n,'aria-label':'Completed tasks','data-tone':n>=75?'good':n<25?'risk':null},n+'%'));
    api.summary(data.projects[i]+' · '+n+'% complete');
  }
  const tiles=div('grid',data.projects.map((p,i)=>button(p,()=>{draw(i);api.save({project:i});})));
  root.append(div('between',el('h2',{},'Delivery status'),info),tips,tiles,detail);
  const project=api.state.project;
  draw(Number.isInteger(project)&&project>=0&&project<data.projects.length?project:0);
}

/** `scope` keeps tab and panel IDs unique when a page repeats a component. */
export function tabset(names,initial,change,scope='') {
  const tabs=div('controls');
  tabs.setAttribute('role','tablist');
  const panel=div('stack');
  panel.id=scope+'measure-panel';
  panel.setAttribute('role','tabpanel');
  panel.tabIndex=0;
  function activate(index,save=true) {
    [...tabs.children].forEach((tab,i)=>{
      tab.tabIndex=i===index?0:-1;
      tab.setAttribute('aria-selected',String(index===i));
    });
    panel.setAttribute('aria-labelledby',scope+'measure-'+index);
    change(panel,index,save);
  }
  names.forEach((name,i)=>{
    const tab=button(name,()=>activate(i),{role:'tab',id:scope+'measure-'+i,'aria-controls':panel.id});
    tab.onkeydown=e=>{
      const n=names.length;
      const index={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
      if(index===undefined) return;
      e.preventDefault();tabs.children[index].focus();activate(index);
    };
    tabs.append(tab);
  });
  activate(Number.isInteger(initial)&&initial>=0&&initial<names.length?initial:0,false);
  return [tabs,panel];
}
