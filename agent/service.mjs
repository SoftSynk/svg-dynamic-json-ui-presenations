import {get, search, starter} from './catalog.mjs';
import {expand} from './expand.mjs';
import {checkedJsonMember, maxSourceBytes} from '../frontend/interactive/source-json.mjs';
import {limits, parsePresentation, renderNormalized} from '../rendering-engine/index.mjs';
import {renderDeckFile} from '../studio/deck-file.mjs';

export const routes = {
  help: [], search: ['q', 'kind', 'mode', 'limit', 'offset'], get: ['id', 'full'],
  start: ['id'], check: [], build: ['format', 'slide', 'width'],
};
export const needsDocument = command => command === 'check' || command === 'build';
export const defaultPort = 4780;
export const guide = {
  version: 1,
  openapi: '/v1/openapi.json',
  cli: 'node scripts/visual.mjs COMMAND. Use -o PATH for start/build, -o - for raw stdout, --force to replace.',
  http: 'GET /v1/search?q=metric, /v1/get?id=html:metric or /v1/start?id=json:deck. POST a draft to /v1/check or /v1/build?format=html. Options use query parameters.',
  commands: [
    'search [terms] [--mode html|json] [--kind component|template] [--limit 8] [--offset 0]',
    'get ID [--full]  Inspect one example',
    'start ID -o draft.json  Materialize a complete sample for editing',
    'check [FILE|-]  Validate a JSON draft, deck or Studio section',
    'build [FILE|-] -o PATH [--format html|source|inline|svg] [--slide 1] [--width 840]',
    'serve [--port 4780]  Loopback only',
  ],
  formats: {html:'offline player (default)', source:'editable HTML section or JSON deck', inline:'HTML fragment', svg:'one JSON slide'},
  examples: [
    {title:'Launch',blocks:[['metric',{label:'Ready',value:7}],['progress',{label:'Tests',value:85}]]},
    {mode:'json',title:'Launch',blocks:[['text',{text:'Seven teams are ready.'}]]},
  ],
  skill: 'skills/visual-studio/SKILL.md',
};

const json = value => ({type:'application/json', body:JSON.stringify(value) + '\n'});
const invalidSize = () => Object.assign(new Error('Input exceeds ' + maxSourceBytes + ' bytes.'), {status:413});

// Large examples are typically tables of sample observations or complete slide decks.
function outline(example) {
  if (example.slides) return {slides:example.slides.map(slide => slide.title || slide.id)};
  if (example.data) {
    return {fields:Object.keys(example.data), ...(example.data.rows && {firstRow:example.data.rows[0]})};
  }
  return {fields:Object.keys(example)};
}

/** Bounded stream reader shared by standard input and loopback requests. */
export async function readInput(stream) {
  const parts = [];
  let size = 0;
  for await (const chunk of stream.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > maxSourceBytes) throw invalidSize();
    parts.push(chunk);
  }
  return Buffer.concat(parts, size);
}

function optionsFor(command, args) {
  if (!Object.hasOwn(routes, command)) throw new Error('Unknown command. Run visual help.');
  const options = {};
  for (const [key, value] of Object.entries(args)) {
    if (!routes[command].includes(key)) throw new Error('Unexpected option for ' + command + ': ' + key);
    if (['limit','offset','width','slide'].includes(key)) {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(key + ' must be an integer.');
      options[key] = Number(value);
    } else if (key === 'full') {
      if (!['true','false'].includes(String(value))) throw new Error('full must be true or false.');
      options.full = String(value) === 'true';
    } else options[key] = value;
  }
  return options;
}

function deck(document, format, {slide=1, width=840}) {
  const source = JSON.stringify(document);
  const meta = {mode:'json', slides:document.slides.length};
  if (format === 'html' || format === 'check') {
    // Run the same responsive layouts for preflight and export.
    const {html} = renderDeckFile(source, {startInPresentation:true});
    return format === 'check' ? {meta} : {meta, type:'text/html', body:html};
  }
  const doc = parsePresentation(source);
  if (format === 'source') return {meta, type:'application/json', body:source};
  if (format !== 'svg') throw new Error('JSON supports html, source or svg.');
  const {svg} = renderNormalized(doc, {width, slideIndex:slide-1});
  return {meta, type:'image/svg+xml', body:svg};
}

async function render(bytes, format, options) {
  if (bytes.length > maxSourceBytes) throw invalidSize();
  const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  let input = text;
  if (!text.trimStart().startsWith('<')) {
    const {mode, document} = expand(JSON.parse(text, checkedJsonMember));
    if (mode === 'json') {
      if (bytes.length > limits.bytes) throw new Error('JSON decks are limited to ' + limits.bytes + ' bytes.');
      return deck(document, format, options);
    }
    input = document;
  }
  const {interactive} = await import('./html.mjs');
  return interactive(input, format);
}

/** A successful response is compact JSON or the requested artifact bytes, never a JSON-wrapped player. */
export async function execute(command, args={}, bytes=Buffer.alloc(0)) {
  const options = optionsFor(command, args);
  if (command === 'help') return json(guide);
  if (command === 'search') return json(search(options));
  if (command === 'get') {
    const {example, ...entry} = await get(options);
    const size = Buffer.byteLength(JSON.stringify(example));
    if (!options.full && size > 1800) {
      return json({...entry, exampleBytes:size, outline:outline(example), hint:'Use start to save the draft or get --full for the example.'});
    }
    return json({...entry, example});
  }
  if (command === 'start') return {...json(await starter(options.id)), meta:{id:options.id}};
  const format = command === 'check' ? 'check' : options.format ?? 'html';
  if (command === 'build' && !Object.hasOwn(guide.formats, format)) throw new Error('Choose html, source, svg or inline.');
  if (format !== 'svg' && ('width' in options || 'slide' in options)) throw new Error('Only SVG accepts width and slide.');
  const result = await render(bytes, format, options);
  return command === 'check' ? json({ok:true, ...result.meta}) : result;
}

/** Keep validation messages small and include engine paths when available. */
export function failure(error) {
  const missing = error.code === 'ERR_MODULE_NOT_FOUND';
  const message = missing ? 'Install the locked frontend dependencies with npm --prefix frontend ci.' :
    error instanceof RangeError ? 'Input exceeds the supported limits.' : error.message;
  return {ok:false, error:message.slice(0,600), ...(error.path && !error.code && {path:String(error.path).slice(0,240)})};
}
