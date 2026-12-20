#!/usr/bin/env node
import {readInputFile,writeOutput} from '../../studio/cli-files.mjs';
import {htmlEntries,entryFor} from '../interactive/catalog.mjs';
import {example,sourceFor,parseHtml,maxSourceBytes} from '../interactive/profiles.mjs';
import {runner} from '../interactive/build.mjs';
import {playback} from '../interactive/player.mjs';
import {composeDocument,editableSource,fragment} from '../interactive/authoring.mjs';
import {componentList,componentExample} from '../interactive/components.mjs';
import {unknownFields} from '../interactive/unknown-fields.mjs';

const usage='Usage: node frontend/scripts/interactive.mjs list | template ID | components | component TYPE | '
  +'compose input.json [output.html] | check input.html | inline input.html output.html | export input.html output.html [--all] [--days=7|30]';
const load=doc=>runner(entryFor(doc.id).group);
/** Warnings use stderr so that stdout stays usable as source or status. */
const warn=doc=>unknownFields(doc).forEach(message=>console.error(message));

async function main([command,input,output,...flags]){
  if(command==='list'&&!input)return console.log(JSON.stringify(htmlEntries,null,2));
  if(command==='template'&&input&&!output)return process.stdout.write(sourceFor(example(input)));
  if(command==='components'&&!input)return console.log(JSON.stringify(componentList,null,2));
  if(command==='component'&&input&&!output)return console.log(JSON.stringify(componentExample(input),null,2));
  const composing=command==='compose';
  if(!['compose','check','export','inline'].includes(command)||!input||
    (!composing&&(command==='check'?!!output:!output))
    ||flags.some(arg=>command!=='export'||!['--all','--days=7','--days=30'].includes(arg))
    ||flags.filter(arg=>arg.startsWith('--days')).length>1) throw new Error(usage);
  const sizeError='Choose a UTF-8 file no larger than 1 MB.';
  const {bytes,input:file}=await readInputFile(input,maxSourceBytes,{notFile:sizeError,tooLarge:sizeError});
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const save=body=>writeOutput(output,body,{input:file,replace:true});
  if(composing){
    const {source,doc}=composeDocument(JSON.parse(raw));
    warn(doc);
    return output?save(source):process.stdout.write(source);
  }
  const doc=parseHtml(await editableSource(raw,load));
  if(command==='check'){
    warn(doc);
    return console.log('Valid · '+doc.id+' · v1');
  }
  if(doc.id!=='request-volume'&&flags.some(f=>f.startsWith('--days')))throw new Error('Only request-volume supports --days.');
  const frame=await load(doc);
  const state=doc.id==='request-volume'?{days:flags.includes('--days=30')?30:7}:{};
  const scope=doc.id==='request-volume'&&!flags.includes('--all')?'selected':'all';
  await save(command==='inline'?fragment(doc,frame):playback(doc,state,scope,frame));
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
