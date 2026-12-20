import {button,div,el,field} from '../dom.mjs';
import {componentFor} from '../components.mjs';
import * as board from '../board/index.mjs';
import {tabset} from '../board/controls.mjs';
import * as lab from '../lab/index.mjs';
import * as product from '../product/index.mjs';
import * as diagnostics from '../diagnostics/index.mjs';
import * as analytics from '../analytics/index.mjs';
import * as maps from '../maps/index.mjs';
import {mountPrimitive} from './primitive-view.mjs';
import {dashboard} from './dashboard.mjs';

const modules={board,lab,product,diagnostics,analytics,maps};
// The frame and inline hosts accept views below 16,384 bytes, including the host's own envelope.
const maxSavedBytes=16000;
const encoder=new TextEncoder();
const isObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);

/** Views keyed by block ID. The stored type keeps a reused ID from restoring another component's view. */
function viewStore(saved,known,save) {
  let blocks=isObject(saved)?{...saved}:{};
  return {
    read({id,type}) {
      const entry=Object.hasOwn(blocks,id)?blocks[id]:null;
      return entry?.type===type&&isObject(entry.view)?structuredClone(entry.view):{};
    },
    drop(id) {delete blocks[id];},
    /** Replace one view, or return false and keep every earlier view when the total is too large. */
    write({id,type},view) {
      const current=Object.fromEntries(Object.entries(blocks).filter(([key])=>known.has(key)));
      const next={...current,[id]:{type,view:structuredClone(view)}};
      if(encoder.encode(JSON.stringify({blocks:next})).length>maxSavedBytes)return false;
      blocks=next;
      save({blocks});
      return true;
    },
  };
}

export async function mount(root,{data},api) {
  const {signal}=api;
  const known=new Set();
  const store=viewStore(api.state.blocks,known,api.save);
  const leaves=[];
  let ready=false;
  const announce=(...parts)=>{if(ready&&!signal.aborted)api.summary(parts.filter(Boolean).join(' · '));};

  function remember(block,view,notice) {
    const kept=store.write(block,view);
    notice.textContent=kept?'':'This change is not saved because the saved views are full. Earlier saved views are kept.';
  }

  function disclosure(block,headingLevel) {
    const saved=store.read(block);
    const notice=el('p',{class:'composition-notice',role:'status'});
    let open=saved.open===true;
    const details=el('details',{class:'composition-disclosure',open,'data-block':block.id,ontoggle:()=>{
      // Restoring an open section also fires this event.
      if(details.open===open)return;
      open=details.open;
      remember(block,{open},notice);
    }},el('summary',{class:'composition-title'},block.title),div('composition-stack',children(block,headingLevel)),notice);
    return details;
  }

  function switcher(block,headingLevel) {
    const saved=store.read(block);
    const ids=block.children.map(child=>child.id);
    const notice=el('p',{class:'composition-notice',role:'status'});
    const panes=children(block,headingLevel);
    const frame=div('composition-panes',panes);
    let compare=saved.compare===true&&ids.length>1;
    let shown=ids.filter(id=>Array.isArray(saved.shown)&&saved.shown.includes(id));
    if(!compare||!shown.length)shown=[shown[0]??ids[0]];
    const buttons=block.children.map(({id,title})=>button(title,()=>{
      if(!compare)shown=[id];
      else if(!shown.includes(id))shown=ids.filter(item=>item===id||shown.includes(item));
      else if(shown.length>1)shown=shown.filter(item=>item!==id);
      change();
    }));
    const toggle=el('input',{type:'checkbox',checked:compare,onchange:()=>{
      compare=toggle.checked;
      // Start a comparison with the next view. Return to the first visible view afterwards.
      const next=ids[(ids.indexOf(shown[0])+1)%ids.length];
      shown=compare?ids.filter(id=>id===shown[0]||id===next):[shown[0]];
      change();
    }});
    function draw() {
      frame.toggleAttribute('data-compare',compare);
      ids.forEach((id,i)=>{
        buttons[i].setAttribute('aria-pressed',String(shown.includes(id)));
        panes[i].hidden=!shown.includes(id);
      });
    }
    function change() {
      draw();
      remember(block,{shown,compare},notice);
      announce(block.title,block.children.filter(({id})=>shown.includes(id)).map(({title})=>title).join(', '));
    }
    draw();
    const picker=div('controls',buttons);
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label',block.title??'Views');
    return [div('between composition-switch',picker,ids.length>1?field('Compare views',toggle):null),frame,notice];
  }

  function tabGroup(block,headingLevel) {
    const ids=block.children.map(child=>child.id);
    const notice=el('p',{class:'composition-notice',role:'status'});
    const panes=children(block,headingLevel);
    // Save the child ID, so reordering the tabs keeps the same one selected.
    const [tabs,panel]=tabset(block.children.map(({title})=>title),ids.indexOf(store.read(block).selected),(_,index,save)=>{
      panes.forEach((pane,i)=>{pane.hidden=i!==index;});
      if(!save)return;
      remember(block,{selected:ids[index]},notice);
      announce(block.title,block.children[index].title);
    },block.id+':');
    tabs.setAttribute('aria-label',block.title??'Views');
    panel.className='composition-panes';
    panel.append(...panes);
    return [div('composition-switch',tabs),panel,notice];
  }

  const children=(block,headingLevel)=>block.children.map(child=>build(child,headingLevel));

  function build(block,headingLevel) {
    const {id,type,title}=block;
    known.add(id);
    const component=componentFor(type);
    // The disclosure summary labels the toggle without adding a heading.
    if(type==='disclosure')return disclosure(block,headingLevel);
    // Block IDs cannot contain a colon, so these never match an ID from a component or the page.
    const heading=title&&el('h'+headingLevel,{id:id+':title',class:'composition-title'},title);
    const childHeadingLevel=heading?Math.min(6,headingLevel+1):headingLevel;
    const container=component.kind==='container';
    const section=div((type==='panel'?'card ':'')+'composition-block',heading||null);
    section.dataset.block=id;
    if(heading||component.kind==='template') {
      section.setAttribute('role','group');
      if(heading)section.setAttribute('aria-labelledby',heading.id);
      else section.setAttribute('aria-label',component.title);
    }
    if(!container)leaves.push({block,component,section,headingLevel:childHeadingLevel});
    else if(type==='switcher')section.append(...switcher(block,childHeadingLevel));
    else if(type==='tab-group')section.append(...tabGroup(block,childHeadingLevel));
    else if(type==='dashboard') {
      const notice=el('p',{class:'composition-notice',role:'status'});
      section.append(dashboard({block,panes:children(block,childHeadingLevel),saved:store.read(block),
        save:view=>remember(block,view,notice),announce}),notice);
    }
    else section.append(div('composition-'+(['grid','row','controls'].includes(type)?type:'stack'),children(block,childHeadingLevel)));
    return section;
  }

  /** Give one component its own root, view, summary, ID scope and lifetime. */
  async function start({block,component,section,headingLevel}) {
    const {kind,group}=component;
    const template=kind==='template';
    const view=div('stack composition-view');
    if(template)view.dataset.group=group;
    const summary=el('p',{class:'composition-summary muted'});
    const notice=el('p',{class:'composition-notice',role:'status'});
    // Keep the keyboard order in sync with the card, with editing controls last.
    const editor=section.querySelector(':scope > .composition-dashboard-edit');
    const content=template?[view,summary,notice]:[view,notice];
    if(editor)editor.before(...content);
    else section.append(...content);
    const name=block.title??(template?component.title:null);
    const render=template?modules[group].mount:mountPrimitive;

    async function attempt(state) {
      const controller=new AbortController();
      const stop=()=>controller.abort();
      signal.addEventListener('abort',stop,{once:true,signal:controller.signal});
      let mounted=false;
      try {
        const cleanup=await render(view,{id:template?block.type:block.id,type:block.type,title:name??'',data:block.data,headingLevel},{
          signal:controller.signal,state,scope:block.id+':',followUp:api.followUp,
          summary(text) {
            // Charts repeat their summary whenever they repaint at a new width.
            if(controller.signal.aborted||text===summary.textContent)return;
            summary.textContent=text;
            announce(name,text);
          },
          // Mounting can report defaults. Only later changes belong in the saved view.
          save(next) {if(mounted&&!controller.signal.aborted)remember(block,next,notice);},
        });
        if(typeof cleanup==='function') {
          if(controller.signal.aborted)cleanup();
          else controller.signal.addEventListener('abort',cleanup,{once:true});
        }
        mounted=true;
      } catch(error) {
        stop();
        view.replaceChildren();
        summary.textContent='';
        throw error;
      }
    }

    const saved=store.read(block);
    try {
      try {await attempt(saved);}
      catch(error) {
        if(signal.aborted||!Object.keys(saved).length)throw error;
        // Reset this block only. Other blocks keep their saved views.
        store.drop(block.id);
        await attempt({});
      }
    } catch(error) {
      if(!signal.aborted)view.append(el('p',{role:'alert'},'This component could not start · '+String(error?.message||error).slice(0,300)));
    }
  }

  // Attach the layout first so charts can measure their column.
  // Both hosts place their title immediately before the content. The inline title is an h2.
  const headingLevel=root.previousElementSibling?.localName==='h2'?3:2;
  root.append(div('composition composition-stack',data.blocks.map(block=>build(block,headingLevel))));
  for(const leaf of leaves) {
    if(signal.aborted)return;
    await start(leaf);
  }
  ready=true;
}
