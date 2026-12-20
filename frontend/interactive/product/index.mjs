import {el, div, button, field, select, choices, markChoice, numeric, range} from '../dom.mjs';

const indexIn = (index,items) => Number.isInteger(index) && index >= 0 && index < items.length ? index : 0;
const heading = (title,sub) => div('product-heading',el('h2',{},title),el('p',{class:'muted'},sub));
const statusTone = text => /^(?:listed|live|published|active|ready|complete)$/i.test(text) ? 'good' : /review|pending|waiting/i.test(text) ? 'attention' : null;
const statusText = text => el('span',{class:'product-status','data-tone':statusTone(text)},text);

function catalogue(root,{data},api) {
  const statuses = [...new Set(data.rows.map(row=>row.status))];
  let tab = indexIn(api.state.tab,data.tabs);
  let status = statuses.includes(api.state.status) ? api.state.status : '';
  let query = typeof api.state.query==='string' ? api.state.query.slice(0,120) : '';
  let page = Number.isInteger(api.state.page) ? Math.max(0,api.state.page) : 0;
  const list = el('ul',{class:'product-records'});
  const tally = el('p',{class:'muted',role:'status'});
  const empty = el('p',{class:'card',hidden:true},'No apps match. Clear search or filters to see more apps.');
  const previous = button('Previous',()=>{page--; refresh();});
  const next = button('Next',()=>{page++; refresh();});
  const search = el('input',{type:'search',value:query,maxlength:120,oninput:event=>{
    query=event.target.value;page=0;refresh();
  }});
  root.append(
    choices('Catalogue tabs',data.tabs,tab,index=>{tab=index;page=0;refresh();}),
    div('controls product-controls',field(data.search,search),
      select('Status filter',[['','Any status'],...statuses],status,value=>{status=value;page=0;refresh();})),
    empty,list,div('between',tally,div('controls',previous,next)),
  );
  refresh();
  function refresh() {
    const term=query.toLowerCase().trim();
    const records=data.rows.filter(row=>(tab===0 || row.status===data.tabs[tab]) && (!status || row.status===status) &&
      [row.title,row.description,row.status].some(value=>value.toLowerCase().includes(term)));
    page=Math.min(page,Math.max(0,Math.ceil(records.length/data.pageSize)-1));
    const from=page*data.pageSize;
    const rows=records.slice(from,from+data.pageSize);
    list.replaceChildren(...rows.map(row=>el('li',{},div('',el('strong',{},row.title),el('p',{class:'muted'},row.description)),statusText(row.status))));
    empty.hidden=rows.length>0;
    list.hidden=!rows.length;
    tally.textContent=rows.length ? `${from+1}–${from+rows.length} of ${records.length} apps` : '0 apps';
    previous.disabled=page===0;
    next.disabled=from+rows.length>=records.length;
    if (document.activeElement===previous && previous.disabled) (next.disabled ? search : next).focus();
    if (document.activeElement===next && next.disabled) (previous.disabled ? search : previous).focus();
    api.summary(tally.textContent + (status ? ' · ' + status : ''));
    api.save({query,tab,status,page});
  }
}

function contained(root,{data},api) {
  const titleId=(api.scope??'')+'workspace-settings';
  let name=typeof api.state.name==='string' && api.state.name.trim() ? api.state.name.slice(0,80) : data.name;
  const preview=el('h3',{},name);
  const trigger=button('Open settings',()=>{
    input.value=name;
    dialog.showModal();
    input.focus();
  },{'aria-haspopup':'dialog'});
  const input=el('input',{type:'text',maxlength:80,required:true});
  const form=el('form',{class:'stack',onsubmit:event=>{
    event.preventDefault();
    if (!input.value.trim()) {
      input.setCustomValidity('Enter a workspace name.');
      input.reportValidity();
      return;
    }
    name=input.value.trim();
    draw();
    dialog.close();
  }});
  input.addEventListener('input',()=>input.setCustomValidity(''));
  const dialog=el('dialog',{class:'product-dialog','aria-labelledby':titleId,
    onclose:()=>trigger.focus()},form);
  form.append(el('h2',{id:titleId},'Workspace settings'),field('Workspace name',input),
    div('controls',button('Cancel',()=>dialog.close()),el('button',{type:'submit',class:'product-primary'},'Save settings')));
  root.append(div('product-device',heading(data.project,data.description),div('card stack',preview,trigger)),dialog);
  draw();
  function draw() {
    preview.textContent=name;
    api.summary(name + ' · ' + data.project);
    api.save({name});
  }
}

function workspace(root,{data},api) {
  let section=indexIn(api.state.section,data.sections);
  let selected=indexIn(api.state.selected,data.records);
  const list=div('product-list stack');
  const detail=div('card stack');
  const nav=choices('Workspace sections',data.sections,section,index=>{section=index;draw();});
  root.append(nav,div('product-split',list,detail));
  draw();
  function draw() {
    const records=data.records.map((row,index)=>({row,index})).filter(({row})=>row.section===data.sections[section]);
    const active=records.find(({index})=>selected===index) ?? records[0];
    selected=active?.index ?? -1;
    list.replaceChildren(...records.map(({row,index})=>button(row.title,()=>{
      selected=index;
      draw();
      list.querySelector('[aria-pressed=true]')?.focus();
    },{'aria-pressed':String(index===selected)})));
    if (!records.length) list.append(el('p',{class:'muted'},'No records in this section.'));
    detail.replaceChildren(active ? heading(active.row.title,active.row.description) : heading('No record selected','Choose a section with records.'));
    api.summary(active ? active.row.title + ' · ' + active.row.section : 'No record selected');
    api.save({section,selected});
  }
}

function variants(root,{data},api) {
  let current=indexIn(api.state.current,data.variants);
  const picks=data.variants.map((_,index)=>indexIn(api.state.picks?.[index],data.records));
  const view=div('product-variants');
  const name=el('p',{role:'status',class:'muted'});
  const picker=select('Variant',data.variants.map((variant,index)=>[index,variant.label]),current,index=>switchTo(Number(index)));
  const prev=button('Previous variant',()=>switchTo((current+data.variants.length-1)%data.variants.length));
  const next=button('Next variant',()=>switchTo((current+1)%data.variants.length));
  root.append(div('controls product-controls',picker,prev,next),view,name);
  draw();
  function switchTo(index) {
    current=index;
    picker.querySelector('select').value=String(current);
    draw();
  }
  function draw() {
    const variant=data.variants[current];
    view.dataset.layout=variant.layout;
    const records=data.records.map((record,index)=>button(div('',el('strong',{},record.title),el('p',{class:'muted'},record.description)),
      ()=>{picks[current]=index;markChoice(view,index);summarize();},{'aria-pressed':String(index===picks[current])}));
    view.replaceChildren(...records);
    summarize();
  }
  function summarize() {
    const record=data.records[picks[current]];
    name.textContent=data.variants[current].label + ' · ' + record.title + ' · ' + record.status;
    api.summary(name.textContent);
    api.save({current,picks});
  }
}

function design(root,{data},api) {
  let selected=indexIn(api.state.selected,data.components);
  const initial=data.components.map(({color,spacing,layout,visible})=>({color,spacing,layout,visible}));
  const edits=initial.map((value,index)=>{
    const saved=api.state.edits?.[index];
    return saved && typeof saved.color==='string' && /^#[0-9a-f]{6}$/i.test(saved.color) &&
      Number.isInteger(saved.spacing) && saved.spacing>=0 && saved.spacing<=40 && ['row','stack'].includes(saved.layout) &&
      typeof saved.visible==='boolean' ? {color:saved.color,spacing:saved.spacing,layout:saved.layout,visible:saved.visible} : value;
  });
  let pending={...edits[selected]};
  let original=false;
  const fields=div('controls product-controls');
  const stage=div('grid');
  const originalButton=button('Preview original',()=>{
    original=!original;
    originalButton.setAttribute('aria-pressed',String(original));
    draw();
  },{'aria-pressed':'false'});
  const apply=button('Apply changes',()=>{edits[selected]={...pending};draw();});
  const reset=button('Reset component',()=>{edits[selected]=initial[selected];pending={...initial[selected]};controlFields();draw();});
  root.append(select('Component',data.components.map((item,index)=>[index,item.title]),selected,value=>{
    selected=Number(value);pending={...edits[selected]};controlFields();draw();
  }),fields,div('controls',originalButton,reset,apply),stage);
  controlFields();
  draw();
  function controlFields() {
    fields.replaceChildren(
      range('Spacing',0,40,pending.spacing,1,value=>{pending.spacing=value;draw();}),
      field('Accent',el('input',{type:'color',value:pending.color,oninput:e=>{pending.color=e.target.value;draw();}})),
      select('Layout',[['row','Horizontal'],['stack','Stacked']],pending.layout,value=>{pending.layout=value;draw();}),
      field('Show content',el('input',{type:'checkbox',checked:pending.visible,onchange:e=>{pending.visible=e.target.checked;draw();}})),
    );
  }
  function draw() {
    stage.replaceChildren(...data.components.map((component,index)=>{
      const values=original ? initial[index] : index===selected ? pending : edits[index];
      const card=div('card product-design',el('span',{class:'product-swatch','aria-hidden':'true'}),
        heading(component.title,values.visible ? component.description : 'Content hidden'));
      card.dataset.layout=values.layout;
      card.style.setProperty('--component-accent',values.color);
      card.style.setProperty('--component-padding',values.spacing+'px');
      return card;
    }));
    const spacing=original ? initial[selected].spacing : pending.spacing;
    api.summary((original ? 'Original · ' : '') + data.components[selected].title + ' · ' + spacing + ' px spacing');
    api.save({selected,edits});
  }
}

function tileGrid(root,{data},api) {
  const groups=[...new Set(data.tiles.map(tile=>tile.category))];
  const grid=div('product-tiles');
  const detail=el('p',{class:'card',role:'status'});
  const legend=el('ul',{class:'product-legend','aria-label':'Tile categories'},groups.map((group,index)=>{
    const item=el('li',{},group);
    item.dataset.series=String(index%6+1);
    return item;
  }));
  root.append(grid,detail,legend);
  data.tiles.forEach((tile,index)=>{
    const item=button(div('',el('strong',{},tile.title),el('span',{class:'product-count'},numeric(tile.value))),()=>choose(index));
    item.dataset.series=String(groups.indexOf(tile.category)%6+1);
    grid.append(item);
  });
  choose(indexIn(api.state.selected,data.tiles));
  function choose(index) {
    const tile=data.tiles[index];
    markChoice(grid,index);
    detail.textContent=tile.title+' · '+tile.category+' · '+numeric(tile.value);
    api.summary(detail.textContent);
    api.save({selected:index});
  }
}

const templates={
  catalogue,
  contained,
  workspace,
  variants,
  'design-controls':design,
  'tile-grid':tileGrid,
};
export function mount(root,doc,api) {
  return templates[doc.id](root,doc,api);
}
