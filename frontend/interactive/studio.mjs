import { entryFor } from './catalog.mjs';
import { checkedState, example, sourceFor, validateDoc } from './profiles.mjs';
import { playback } from './player.mjs';
import { editableSource, fragment } from './authoring.mjs';
export { htmlEntries } from './catalog.mjs';
export { parseHtml } from './profiles.mjs';
export { jsonSnapshot, companionHtml } from './companions.mjs';

export async function htmlSource(id) {
  return sourceFor(example(id));
}

function runnerUrl(doc) {
  const path='./interactive-'+entryFor(doc.id).group+'.html';
  return new URL(path,document.baseURI).href;
}

async function loadRunner(doc) {
  const response=await fetch(runnerUrl(doc));
  if (!response.ok) throw new Error('The playback bundle is unavailable. Retry after reloading Studio.');
  return response.text();
}

export async function importSource(raw) {
  try { return await editableSource(raw,loadRunner); }
  catch { return raw; }
}

export async function inlineHtml(doc) {
  return fragment(doc,await loadRunner(doc));
}

export async function playerHtml(doc,state,scope='selected') {
  return playback(doc,state,scope,await loadRunner(doc));
}

export async function mountPreview(frame,doc,options) {
  const {signal}=options;
  if (signal.aborted) return;
  validateDoc(doc);
  const url=runnerUrl(doc);
  const {port1,port2}=new MessageChannel();
  let closed=false;
  const stop=message=>{
    close();
    options.onError(message);
  };
  const timeout=setTimeout(()=>stop('Preview timed out. Retry the preview.'),8000);
  const close=()=>{
    if(closed)return;
    closed=true;
    clearTimeout(timeout);
    port1.close();
    port2.close();
    frame.removeAttribute('src');
  };
  signal.addEventListener('abort',close,{once:true});
  let initialized=false;
  port1.onmessage=event=>{
    if (signal.aborted||closed) return;
    const {type,value}=event.data || {};
    if (type==='connected' && !initialized) {
      initialized=true;
      port1.postMessage({doc,theme:options.theme,state:checkedState(options.state),hideTitle:options.hideTitle===true});
    } else if (!initialized) {
      return;
    } else if (type==='ready') {
      clearTimeout(timeout);
      options.onReady();
    } else if (type==='height' && Number.isFinite(value)) {
      // The child measures its content; the element height also includes the frame border.
      options.onHeight(Math.min(12000,Math.max(120,value+frame.offsetHeight-frame.clientHeight)));
    } else if (type==='state') {
      // Drop unusable updates. Replacing them with {} would erase the last saved view.
      let next;
      try{next=checkedState(value);}catch{return;}
      if(next===value)options.onState(value);
    } else if (type==='error' && typeof value==='string') {
      clearTimeout(timeout);
      options.onError(value.slice(0,500));
    }
  };
  frame.setAttribute('sandbox','allow-scripts');
  let loaded=false;
  frame.addEventListener('load',()=>{
    if(closed||signal.aborted)return;
    // A replacement document has no port and would otherwise stay blank.
    if(loaded){stop('The preview was reloaded. Retry the preview.');return;}
    loaded=true;
    // Only transfer the empty port here. The opaque child must handshake before receiving data.
    frame.contentWindow.postMessage('studio:connect','*',[port2]);
  },{signal});
  frame.src=url;
}
