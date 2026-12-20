import {byteLength,maxStateBytes} from './source-json.mjs';

/** Read an optional host capability. A missing or blocked host is the same as no capability. */
function capability(name) {
  try{return window.openai?.[name];}catch{return undefined;}
}

/** Optional adapter for generated inline fragments. All host capabilities are feature detected. */
export function hostView(host,mount,validate) {
  const id=host.dataset.template;
  const title=host.querySelector('h2').textContent;
  const shadow=host.attachShadow({mode:'open'});
  const style=document.createElement('style');
  style.textContent=host.querySelector('template').content.textContent;
  const main=document.createElement('main');
  const output=document.createElement('p');
  output.id='summary';
  output.setAttribute('role','status');
  const label=document.createElement('h2');
  label.textContent=title;
  const content=document.createElement('div');
  content.id='content';
  main.append(label,content,output);
  shadow.append(style,main);
  const unavailable='Check the source data or reopen the editable copy in Studio.';
  let data;
  try {
    data=JSON.parse(host.querySelector('script[type="application/json"]').textContent);
    validate(id,data);
  } catch {
    output.textContent=unavailable;
    return;
  }
  const doc={id,title,data};
  // Count outstanding writes for each encoded view. Readers can revisit a view before its first write settles.
  const pending=new Map();
  let controller,previous;

  /** Encode a saved view, or return null when it belongs to another template, version or size. */
  function compatible(snapshot) {
    try {
      const state=snapshot?.privateContent;
      if(state?.id!==id||state.version!==1||!state.view||typeof state.view!=='object'||Array.isArray(state.view))return null;
      const encoded=JSON.stringify(state.view);
      return byteLength(encoded)<maxStateBytes?encoded:null;
    } catch {return null;}
  }

  function save(view) {
    const encoded=JSON.stringify(view);
    if(encoded===previous)return;
    const choice=id==='choice'?data.options[view.index]?.title:null;
    const message={modelContent:choice?{choice}:null,privateContent:{version:1,id,view}};
    if(byteLength(JSON.stringify(message))>=maxStateBytes)return;
    previous=encoded;
    pending.set(encoded,(pending.get(encoded)??0)+1);
    const settled=()=>{
      const remaining=pending.get(encoded)-1;
      if(remaining)pending.set(encoded,remaining);
      else pending.delete(encoded);
    };
    try{Promise.resolve(window.openai?.setWidgetState?.(message)).then(settled,settled);}catch{settled();}
  }

  // Remount only for a different view and never echo an incoming update.
  async function show(encoded) {
    if(encoded===previous||pending.has(encoded))return;
    previous=encoded;
    controller?.abort();
    controller=new AbortController();
    const signal=controller.signal;
    content.replaceChildren();
    output.textContent='';
    let ready=false;
    try {
      const cleanup=await mount(content,doc,{state:JSON.parse(encoded),signal,
        followUp:typeof capability('sendFollowUpMessage')==='function' ? async prompt=>{
          if(signal.aborted||navigator.userActivation?.isActive===false)throw new Error('A follow-up needs a user action.');
          return window.openai.sendFollowUpMessage({prompt,title:'Review this choice'});
        } : null,
        summary(text){if(!signal.aborted)output.textContent=text;},
        save(view){if(ready&&!signal.aborted)save(view);},
      });
      if(typeof cleanup==='function') {
        if(signal.aborted)cleanup();
        else signal.addEventListener('abort',cleanup,{once:true});
      }
      ready=true;
    } catch {
      if(signal.aborted)return;
      if(encoded!=='{}')return show('{}');
      controller.abort();
      content.replaceChildren();
      output.textContent=unavailable;
    }
  }
  function update(event){
    const globals=event.detail?.globals;
    if(!globals||!Object.hasOwn(globals,'widgetState'))return;
    // An empty host state resets the view. An unusable one leaves it alone.
    const next=globals.widgetState==null?'{}':compatible(globals.widgetState);
    if(next!==null)show(next);
  }
  window.addEventListener('openai:set_globals',update);
  window.addEventListener('pagehide',event=>{
    // Safari and Firefox can restore this page from memory with its listeners intact.
    if(event.persisted)return;
    window.removeEventListener('openai:set_globals',update);
    controller?.abort();
  });
  show(compatible(capability('widgetState'))??'{}');
}
