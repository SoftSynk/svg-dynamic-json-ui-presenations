import {build} from 'esbuild';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const base=fileURLToPath(new URL('.',import.meta.url));
const families=['board','lab','product','diagnostics','analytics','maps'];
export const groups=[...families,'composition'];
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
const read=path=>readFile(new URL(path,import.meta.url),'utf8');

async function notices(metadata){
  const inputs=Object.values(metadata.outputs)[0].inputs;
  const packages=new Set(Object.keys(inputs).map(path=>path.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
  const entries=await Promise.all([...packages].sort().map(async name=>{
    const path='../node_modules/'+name+'/';
    const file=(await readdir(new URL(path,import.meta.url))).find(f=>/^licen[cs]e(\.(txt|md))?$/i.test(f));
    if(!file)throw new Error('Missing distribution notice for '+name);
    return name+' '+JSON.parse(await read(path+'package.json')).version+'\n'+(await read(path+file)).trim();
  }));
  return entries.length?'/*!\n'+entries.join('\n\n').replaceAll('*/','* /')+'\n*/\n':'';
}

/** Chart colors have one source. The frame shell keeps its own accessible surface and text pairs. */
async function palette(){
  const {light,dark}=JSON.parse(await read('../../design-system/tokens.json'));
  const valid=light.chart.length===6&&dark.chart.length===6&&[...light.chart,...dark.chart].every(value=>/^#[\da-f]{6}$/i.test(value));
  if(!valid)throw new Error('Interactive charts need six hex colors per theme in design-system/tokens.json.');
  return ':root{'+light.chart.map((value,i)=>'--series-'+(i+1)+':light-dark('+value+','+dark.chart[i]+')').join(';')+'}\n';
}

/** Reuse each family stylesheet in a composition, limited to its own blocks and sized by their column. */
async function styles(group){
  if(group!=='composition')return read(group+'/index.css');
  const scoped=await Promise.all(families.map(async family=>{
    const css=(await read(family+'/index.css')).replace(/@media\s*\((max-width:[^)]+)\)\s*\{/g,'@container ($1){');
    if(/@media[^{]*width/.test(css))throw new Error('Use a separate @media(max-width) rule in '+family+'/index.css so compositions can size it by column.');
    return ':where([data-group='+family+']){\n'+css+'\n}';
  }));
  return [...scoped,await read('composition/primitive.css'),await read('composition/index.css')].join('\n');
}

export async function runner(group) {
  if (!groups.includes(group)) throw new Error('Unknown runtime group.');
  const result=await build({
    absWorkingDir:base,
    stdin:{contents:`
      import {start} from './runtime.mjs';
      import {hostView} from './host.mjs';
      import {validate} from './${group}/samples.mjs';
      import {mount} from './${group}/index.mjs';
      if(typeof __studioHost!=='undefined')hostView(__studioHost,mount,validate);
      else start(mount,validate);
    `,resolveDir:base},
    bundle:true,write:false,format:'iife',target:'es2022',minify:true,legalComments:'inline',metafile:true,
  });
  const script=((await notices(result.metafile))+result.outputFiles[0].text).replace(/\r\n?/g,'\n').replace(/<\/script/gi,'<\\/script');
  // Browsers hash the parsed text, where every line ending is already a single newline.
  const css=((await palette())+(await read('runtime.css'))+'\n\n'+(await styles(group))).replace(/\r\n?/g,'\n');
  if (/<\/style/i.test(css)) throw new Error('Unexpected end tag in runtime stylesheet.');
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; font-src data:; script-src "+hash(script)+"; style-src "+hash(css);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Interactive preview</title><style>${css}</style></head>
<body><main><h1 id="title"></h1><div id="content"></div><p id="summary" role="status"></p></main>
<!--SNAPSHOT--><script>${script}</script></body></html>`;
}

/** The dev server and static release expose the same per-family frame documents. */
export function interactiveRunners() {
  return {
    name:'interactive-runners',
    configureServer(server) {
      server.middlewares.use(async (req,res,next)=>{
        const match=/^\/interactive-([a-z]+)\.html$/.exec(req.url);
        if (!match || !groups.includes(match[1])) return next();
        try {
          res.setHeader('Content-Type','text/html; charset=utf-8');
          res.end(await runner(match[1]));
        } catch (error) {next(error);}
      });
    },
    async generateBundle() {
      for (const group of groups) {
        this.emitFile({type:'asset',fileName:'interactive-'+group+'.html',source:await runner(group)});
      }
    },
  };
}
