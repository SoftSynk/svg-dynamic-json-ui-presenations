#!/usr/bin/env node
import {readFile,stat,writeFile,mkdtemp,rename,rm} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {htmlEntries,entryFor} from '../interactive/catalog.mjs';
import {example,sourceFor,parseHtml,maxSourceBytes} from '../interactive/profiles.mjs';
import {runner} from '../interactive/build.mjs';
import {playback} from '../interactive/player.mjs';
import {compose,editableSource,fragment} from '../interactive/authoring.mjs';
import {componentList,componentExample} from '../interactive/components.mjs';
import {unknownFields} from './unknown-fields.mjs';

const usage='Usage: node frontend/scripts/interactive.mjs list | template ID | components | component TYPE | '
  +'compose input.json [output.html] | check input.html | inline input.html output.html | export input.html output.html [--all] [--days=7|30]';
const load=doc=>runner(entryFor(doc.id).group);
/** Warnings use stderr so that stdout stays usable as source or status. */
const warn=doc=>unknownFields(doc).forEach(message=>console.error(message));

async function save(input,output,body) {
  const a=await stat(input);
  const b=await stat(output).catch(error=>{if(error.code!=='ENOENT') throw error;});
  if(resolve(input)===resolve(output)||b&&a.dev===b.dev&&a.ino===b.ino)throw new Error('Choose a different output path.');
  const dir=await mkdtemp(join(dirname(resolve(output)),'.studio-'));
  try {
    const temp=join(dir,'document.html');
    await writeFile(temp,body,{flag:'wx',mode:0o600});
    await rename(temp,output);
  } finally {await rm(dir,{recursive:true,force:true});}
}

async function readSource(input) {
  const meta=await stat(input);
  const sizeError='Choose a UTF-8 file no larger than 1 MB.';
  if(!meta.isFile()||meta.size>maxSourceBytes) throw new Error(sizeError);
  const bytes=await readFile(input);
  if(bytes.length>maxSourceBytes) throw new Error(sizeError);
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

async function main([command,input,output,...flags]){
  if(command==='list'&&!input)return console.log(JSON.stringify(htmlEntries,null,2));
  if(command==='template'&&input&&!output)return process.stdout.write(sourceFor(example(input)));
  if(command==='components'&&!input)return console.log(JSON.stringify(componentList,null,2));
  if(command==='component'&&input&&!output)return console.log(JSON.stringify(componentExample(input),null,2));
  if(command==='compose'&&input&&!flags.length){
    const draft=JSON.parse(await readSource(input));
    const source=compose(draft);
    warn({id:'composition',data:draft});
    if(!output) return process.stdout.write(source);
    return save(input,output,source);
  }
  if(!['check','export','inline'].includes(command)||!input||(command==='check'?!!output:!output)
    ||flags.some(arg=>command!=='export'||!['--all','--days=7','--days=30'].includes(arg))
    ||flags.filter(arg=>arg.startsWith('--days')).length>1) throw new Error(usage);
  const raw=await readSource(input);
  const doc=parseHtml(await editableSource(raw,load));
  if(command==='check'){
    warn(doc);
    return console.log('Valid · '+doc.id+' · v1');
  }
  if(doc.id!=='request-volume'&&flags.some(f=>f.startsWith('--days')))throw new Error('Only request-volume supports --days.');
  const frame=await load(doc);
  const state=doc.id==='request-volume'?{days:flags.includes('--days=30')?30:7}:{};
  const scope=doc.id==='request-volume'&&!flags.includes('--all')?'selected':'all';
  await save(input,output,command==='inline'?fragment(doc,frame):playback(doc,state,scope,frame));
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
