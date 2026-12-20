import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {request} from 'node:http';
import {after, before, test} from 'node:test';
import {createApi} from '../../agent/server.mjs';
import {inlineMark} from '../../frontend/interactive/inline.mjs';
import {example, sourceFor} from '../../frontend/interactive/profiles.mjs';

let server;
let port;
before(async () => {
  server = createApi();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
});
after(async () => {
  if (server?.listening) await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

async function call(path, {method = 'GET', body, headers} = {}) {
  return new Promise((resolve, reject) => {
    const req = request({host: '127.0.0.1', port, method, path, headers, agent: false}, async res => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        resolve({status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(chunks).toString('utf8')});
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('HTTP request took longer than five seconds.')));
    req.end(body);
  });
}

const post = (path, body, type = 'application/json') => call(path, {
  method: 'POST', body, headers: {'Content-Type': type},
});

function success(result, type) {
  assert.equal(result.status, 200, result.body);
  assert.equal(result.type?.split(';')[0], type);
  return result.body;
}

const responseJson = result => JSON.parse(success(result, 'application/json'));

test('HTTP discovery advertises the running server and working examples', async () => {
  const help = responseJson(await call('/v1'));
  const spec = responseJson(await call(help.openapi));
  assert.equal(spec.servers[0].url, 'http://127.0.0.1:' + port);
  assert.deepEqual(Object.keys(spec.paths).sort(), ['/v1','/v1/build','/v1/check','/v1/get','/v1/search','/v1/start']);
  const {content} = spec.paths['/v1/check'].post.requestBody;
  for (const {value} of Object.values(content['application/json'].examples)) {
    assert.equal(responseJson(await post('/v1/check', JSON.stringify(value))).ok, true);
  }
  assert.equal(responseJson(await post('/v1/check', content['text/html'].example, 'text/html')).ok, true);
  for (const file of ['dashboard', 'deck']) {
    const draft = await readFile(new URL('../../skills/visual-studio/examples/' + file + '.json', import.meta.url));
    const receipt = responseJson(await post('/v1/check', draft));
    assert.equal(receipt.ok, true);
    assert.equal(receipt.warnings, undefined);
  }
});

test('HTML builds retain all rows, accept sparse series and strip trusted inline code for editing', async () => {
  const build = async (raw, format) => success(await post('/v1/build?format=' + format, raw, 'text/html'), 'text/html');
  const doc = example('request-volume');
  const raw = sourceFor(doc);
  assert.match(await build(raw, 'html'), /2024-06-01/);
  assert.equal(await build(await build(raw, 'inline'), 'source'), raw);
  doc.data.rows = doc.data.rows.slice(0,1);
  assert.match(await build(sourceFor(doc), 'html'), /2024-06-01/);
  const marker = sourceFor({id:'composition', title:'Note', data:{blocks:[
    {id:'message',type:'text',data:{text:'sentinel'}},
  ]}}).replace('sentinel',inlineMark);
  assert.equal(responseJson(await post('/v1/check', marker, 'text/html')).ok, true);
});

test('loopback API supports bounded discovery and returns buildable starters', async () => {
  const help = responseJson(await call('/v1'));
  assert.equal(help.version, 1);
  assert.equal(typeof help.formats.svg, 'string');
  const results = responseJson(await call('/v1/search?q=metric&mode=html&kind=component&limit=1&offset=0'));
  assert.equal(results.items.length, 1);
  assert.equal(results.items[0].id, 'html:metric');
  const detail = responseJson(await call('/v1/get?id=html%3Ametric&full=true'));
  assert.equal(detail.example.type, 'metric');
  const draft = success(await call('/v1/start?id=html%3Ametric'), 'application/json');
  const section = success(await post('/v1/build?format=source', draft), 'text/html');
  assert.match(section, /data-template="composition"/);
  assert.deepEqual(responseJson(await post('/v1/check', section, 'text/html')), {
    ok: true, mode: 'html', profile: 'composition',
  });
});

test('loopback API builds raw SVG from a compact multi-slide JSON draft', async () => {
  const document = JSON.stringify({mode: 'json', title: 'Orders', slides: [
    {root: ['text', {text: 'First slide'}]},
    {root: ['text', {text: 'Second slide'}]},
  ]});
  assert.deepEqual(responseJson(await post('/v1/check', document)), {ok: true, mode: 'json', slides: 2});
  const svg = success(await post('/v1/build?format=svg&width=640&slide=2', document), 'image/svg+xml');
  assert.match(svg, /^<svg\b/);
  assert.match(svg, /\bwidth="640"/);
  assert.match(svg, /Second slide/);
});

test('loopback API rejects malformed, oversized and unauthorized requests', async () => {
  for (const [label, send, status] of [
    ['method', () => call('/v1/check'), 405],
    ['route', () => call('/v1/unknown'), 404],
    ['media type', () => post('/v1/check', '{}', 'text/plain'), 415],
    ['payload limit', () => post('/v1/check', ' '.repeat(1_000_001)), 413],
    ['duplicate query', () => call('/v1/search?limit=1&limit=2'), 400],
    ['unknown query', () => call('/v1/search?unknown=true'), 400],
    ['invalid draft', () => post('/v1/check', '{"blocks":[]}'), 400],
    ['foreign Host', () => call('/v1', {headers: {Host: 'example.test'}})],
    ['foreign Origin', () => call('/v1', {headers: {Origin: 'https://example.test'}})],
  ]) {
    const response = await send();
    if (status) assert.equal(response.status, status, label);
    else assert.ok(response.status >= 400 && response.status < 500, label);
    assert.equal(response.type?.split(';')[0], 'application/json', label);
    const failure = JSON.parse(response.body);
    assert.equal(failure.ok, false, label);
    assert.equal(typeof failure.error, 'string', label);
  }
});
