// Local acceptance host for the static build. Mirrors the documented subpath and cache policy.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
const mount = '/studio/';
const host = '127.0.0.1';
const port = Number(process.env.STUDIO_TEST_PORT ?? 4178);
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};
const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
const commonHeaders = {
  'Content-Security-Policy': policy,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};
const files = new Map();

// Snapshot one small release at startup so concurrent requests always see the same build.
async function loadDirectory(relative = '') {
  for (const entry of await readdir(join(directory, relative), { withFileTypes: true })) {
    const name = relative + entry.name;
    if (entry.isDirectory()) {
      await loadDirectory(name + '/');
    } else if (entry.isFile()) {
      const body = await readFile(join(directory, name));
      const etag = '"' + createHash('sha256').update(body).digest('base64url') + '"';
      const immutable = /^assets\/[^/]+-[\w-]{8,}\.[a-z0-9]+$/.test(name);
      const runner = /^interactive-[a-z]+\.html$/.test(name);
      files.set(mount + name, { body, headers: {
        ...commonHeaders,
        ...(runner ? { 'Content-Security-Policy': "frame-ancestors 'self'" } : {}),
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        'Content-Type': mimeTypes[extname(name)] ?? 'application/octet-stream',
        'Content-Length': body.length,
        ETag: etag,
      } });
    }
  }
}

await loadDirectory();
if (!files.has(mount + 'index.html')) throw new Error('Build frontend/dist before serving the studio.');
files.set(mount, files.get(mount + 'index.html'));

const server = createServer((request, response) => {
  const errorHeaders = { ...commonHeaders, 'Cache-Control': 'no-store' };
  if (![host + ':' + server.address().port, 'localhost:' + server.address().port].includes(request.headers.host)) {
    response.writeHead(400, errorHeaders).end();
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { ...errorHeaders, Allow: 'GET, HEAD' }).end();
    return;
  }
  let path;
  try {
    path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400, errorHeaders).end();
    return;
  }
  if (path === '/' || path === mount.slice(0, -1)) {
    response.writeHead(308, { ...commonHeaders, Location: mount }).end();
    return;
  }
  const entry = files.get(path);
  if (!entry) {
    response.writeHead(404, errorHeaders).end();
    return;
  }
  const validators = request.headers['if-none-match']?.split(',').map(tag => tag.trim().replace(/^W\//, ''));
  if (validators?.includes('*') || validators?.includes(entry.headers.ETag)) {
    response.writeHead(304, entry.headers).end();
    return;
  }
  response.writeHead(200, entry.headers).end(request.method === 'HEAD' ? undefined : entry.body);
});

server.listen(port, host, () => console.log(`Visual Studio is running at http://${host}:${server.address().port}${mount}`));
