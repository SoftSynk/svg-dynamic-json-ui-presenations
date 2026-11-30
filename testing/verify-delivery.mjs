// Bounded concurrency smoke for the local subpath host, using the same assets as browsers.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const base = new URL(`http://127.0.0.1:${Number(process.env.STUDIO_TEST_PORT || 4178)}/studio/`);
const get = (url, init = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const entry = await get(base);
assert.equal(entry.status, 200);
const html = await entry.text();
const script = new URL(html.match(/<script[^>]+src="([^"]+)"/)[1], base);
const initial = await get(script);
assert.equal(initial.status, 200);
assert.match(initial.headers.get('cache-control'), /immutable/);
const digest = sha256(Buffer.from(await initial.arrayBuffer()));
const etag = initial.headers.get('etag');

const clients = 16;
const requestsPerClient = 12;
const start = performance.now();
await Promise.all(Array.from({ length: clients }, async (_, client) => {
  for (let i = 0; i < requestsPerClient; i++) {
    switch ((client + i) % 3) {
      case 0: {
        const page = await get(base);
        assert.equal(page.status, 200);
        assert.equal(await page.text(), html);
        break;
      }
      case 1: {
        const asset = await get(script);
        assert.equal(asset.status, 200);
        assert.equal(sha256(Buffer.from(await asset.arrayBuffer())), digest);
        break;
      }
      default: {
        const hit = await get(script, { headers: { 'If-None-Match': etag } });
        assert.equal(hit.status, 304);
        assert.equal((await hit.arrayBuffer()).byteLength, 0);
      }
    }
  }
}));
console.log(`Passed ${clients * requestsPerClient} requests from ${clients} concurrent loopback clients in ${Math.round(performance.now() - start)} ms.`);
console.log('Entry HTML, content-hashed JavaScript and conditional cache responses matched the same build.');
