import {checkedState,escapeText,safeJSON,validateDoc} from './profiles.mjs';
import {selectedRows,windowRows} from './board/samples.mjs';

export function playback(doc,state,scope,frame) {
  validateDoc(doc);
  let selection=checkedState(state);
  const isVolume=doc.id==='request-volume';
  let source=doc;
  let fallback=doc.title;
  if (isVolume) {
    // A full export may contain incomplete periods. The player explains missing days.
    const rows=scope==='all' ? windowRows(doc.data.rows,selection.days===30?30:7) : selectedRows(doc.data,selection);
    if (scope!=='all') source={...doc,data:{rows:rows.map(({date,requests})=>({date,requests}))}};
    if (rows.length) {
      selection={days:rows.length,selection:rows.find(r=>r.date===selection.selection)?.date};
      fallback=rows.length+' days · '+rows.reduce((n,row)=>n+row.requests,0).toLocaleString('en-US')+' requests';
    }
  }
  const content=frame.replace('<!--SNAPSHOT-->',()=>'<script type="application/json" id="snapshot">'+
    safeJSON({doc:source,state:selection})+'</script>');
  const policy=frame.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!policy || content===frame) throw new Error('The interactive runtime is incomplete.');
  const title=escapeText(doc.title);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy} 'sha256-cUJBTUn3hFSs8fsaWRM802TijR3A0LtGMMZDG8cWZrs='; frame-src about:">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style></head><body>
<noscript>${escapeText(fallback)}</noscript>
<iframe title="${title}" sandbox="allow-scripts" width="100%" height="900" frameborder="0" srcdoc="${escapeText(content)}"></iframe></body></html>`;
}
