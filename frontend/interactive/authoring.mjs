import {byteLength,checkedJsonMember,escapeText,maxSourceBytes,parseHtml,sourceFor,validateDoc} from './profiles.mjs';
import {inlineMark,volumeProgram} from './inline.mjs';

function checkJSON(key,value,ancestors) {
  checkedJsonMember(key,value);
  if(value===null||['string','boolean','number'].includes(typeof value)) return;
  if(typeof value!=='object'||ancestors.has(value)) throw new Error('Use only JSON values without circular references.');

  const prototype=Object.getPrototypeOf(value);
  const array=Array.isArray(value);
  if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)
    throw new Error('Use plain objects and arrays in the composition.');
  ancestors.add(value);
  const keys=Reflect.ownKeys(value);
  if(array&&keys.length!==value.length+1) throw new Error('Use arrays with a value at every index.');
  for(const key of keys){
    if(array&&key==='length') continue;
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if(typeof key!=='string'||!descriptor.enumerable||!Object.hasOwn(descriptor,'value')||
      array&&(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length))
      throw new Error('Use enumerable data properties and array indices.');
    checkJSON(key,descriptor.value,ancestors);
  }
  ancestors.delete(value);
}

/**
 * Create an editable Interactive HTML v1 section from JSON-compatible data.
 * The same validation and source limits used by Studio apply to the result.
 * @param {{title: string, blocks: object[]}} draft
 * @returns {string}
 */
export function compose(draft) {
  return composeDocument(draft).source;
}

/** Keep the document validated during the round trip for diagnostics and playback.
 * @param {{title: string, blocks: object[]}} draft
 * @returns {{source: string, doc: ReturnType<typeof parseHtml>}}
 */
export function composeDocument(draft) {
  checkJSON('',draft,new Set());
  if(!draft||typeof draft!=='object'||Object.keys(draft).length!==2||
    typeof draft.title!=='string'||!Array.isArray(draft.blocks)) throw new Error('Use a JSON object with only title and blocks.');
  const source=sourceFor({id:'composition',title:draft.title,data:{blocks:draft.blocks}});
  const doc=parseHtml(source);
  if(!draft.title.isWellFormed()||doc.title!==draft.title)
    throw new Error('Use a title that can be preserved as plain UTF-8 text.');
  return {source,doc};
}

/** The shadow root has no body, shows its title as an h2 and follows the color scheme of its page. */
function inlineStyles(styles) {
  const title=styles.match(/^h1(\{[^}]+\})/m)?.[1];
  if(!title)throw new Error('Missing title styles.');
  return '\n:host{color-scheme:inherit}\nmain{overflow-wrap:anywhere}\nmain>h2'+title;
}

/** `adapted` is false only to recognize fragments exported before the inline styles were added. */
function assemble(doc,frame,adapted) {
  validateDoc(doc);
  const raw=sourceFor(doc);
  let result;
  if(doc.id==='request-volume'){
    result=raw.replace('</section>',()=>volumeProgram+'\n</section>');
  } else {
    const script=frame.match(/<script>([\s\S]+?)<\/script>/)?.[1];
    const styles=frame.match(/<style>([\s\S]+?)<\/style>/)?.[1]?.replaceAll(':root',':host');
    if(!script||!styles)throw new Error('Missing runtime or styles.');
    const css=adapted?styles+inlineStyles(styles):styles;
    result=raw.replace('</section>',()=>inlineMark+'<template>'+escapeText(css)+'</template>\n<script>\n'+
      '(() => { const __studioHost = document.getElementById("viz-'+doc.id+'");\n'+script+'})();\n</script>\n</section>');
  }
  if(byteLength(result)>=maxSourceBytes) throw new Error('Inline output must be smaller than 1 MB. Reduce the embedded data.');
  return result;
}

export function fragment(doc,frame) {
  return assemble(doc,frame,true);
}

/** Compare against trusted local bytes, current or from the previous inline format, before discarding the compiled program.
 * Unrecognized imports remain available as text in the editor. */
export async function editableSource(raw,loadRunner) {
  if(byteLength(raw)>maxSourceBytes)return raw;
  // A literal marker in the JSON data is ordinary text.
  const marker=raw.indexOf(inlineMark,raw.indexOf('</script>'));
  if(marker<0)return raw;
  const source=raw.slice(0,marker)+'</section>\n';
  const doc=parseHtml(source);
  const frame=await loadRunner(doc);
  // The previous format is smaller, so an older export near the size limit still matches.
  if(![false,true].some(adapted=>raw===assemble(doc,frame,adapted)))throw new Error('Unsupported inline program or version. Keep the original and import its editable section.');
  return source;
}
