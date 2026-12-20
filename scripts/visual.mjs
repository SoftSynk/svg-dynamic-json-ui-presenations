#!/usr/bin/env node
import {once} from 'node:events';
import {parseArgs} from 'node:util';
import {defaultPort, execute, failure, needsDocument, readInput} from '../agent/service.mjs';
import {maxSourceBytes} from '../frontend/interactive/source-json.mjs';
import {readInputFile, writeOutput} from '../studio/cli-files.mjs';

async function read(path) {
  if (!path || path === '-') {
    if (process.stdin.isTTY) throw new Error('Supply a file or pipe a document to stdin.');
    return {bytes:await readInput(process.stdin)};
  }
  return readInputFile(path, maxSourceBytes);
}

async function main() {
  const option = {type:'string'};
  const flag = {type:'boolean'};
  const {values, positionals, tokens} = parseArgs({allowPositionals:true, tokens:true, options:{
    mode:option, kind:option, limit:option, offset:option, full:flag, format:option, slide:option,
    width:option, port:option, out:{...option, short:'o'}, force:flag, help:{...flag, short:'h'},
  }});
  const names = tokens.filter(t => t.kind === 'option').map(t => t.name);
  if (new Set(names).size !== names.length) throw new Error('Pass each option once.');
  const [command='help', ...args] = positionals;
  const {out, force, help, ...options} = values;
  if (help) return process.stdout.write((await execute('help')).body);
  if (command === 'serve') {
    if (args.length || names.some(key => key !== 'port')) throw new Error('Use serve [--port 4780].');
    const port = options.port ?? String(defaultPort);
    if (!/^\d+$/.test(port) || Number(port) > 65535) throw new Error('Choose port 0–65535.');
    const {createApi} = await import('../agent/server.mjs');
    const server = createApi();
    server.listen(Number(port), '127.0.0.1');
    await once(server, 'listening');
    console.log(JSON.stringify({ok:true, api:'http://127.0.0.1:' + server.address().port + '/v1'}));
    return;
  }
  const output = ['start','build'].includes(command);
  if (output && !out) throw new Error('Use -o PATH to save the result or -o - for stdout.');
  if (!output && out !== undefined || force && (!output || out === '-')) throw new Error('Use -o PATH and --force only with start or build.');
  const consumes = needsDocument(command);
  if (command === 'search') options.q = args.join(' ');
  else if (command === 'get' || command === 'start') {
    if (args.length !== 1) throw new Error('Pass one catalog ID. Try search metric.');
    options.id = args[0];
  } else if (args.length > (consumes ? 1 : 0)) throw new Error('Unexpected arguments. Run visual help.');
  const {bytes, input} = consumes ? await read(args[0]) : {};
  const {body, meta} = await execute(command, options, bytes);
  if (!output || out === '-') {
    if (meta?.warnings) console.error(JSON.stringify({warnings:meta.warnings}));
    process.stdout.write(body);
    return;
  }
  await writeOutput(out, body, {input, replace:force});
  console.log(JSON.stringify({ok:true, path:out, bytes:Buffer.byteLength(body), ...meta}));
}

main().catch(error => {
  console.error(JSON.stringify(failure(error)));
  process.exitCode = 1;
});
