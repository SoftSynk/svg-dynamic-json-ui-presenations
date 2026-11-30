import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};
const publicFiles = new Set([
  '/design-system/studio.css',
  '/playground/index.html',
  '/playground/offline.html',
  '/playground/app.mjs',
  '/playground/diagram-font.generated.mjs',
  '/playground/diagram-font.mjs',
  '/playground/markup.mjs',
  '/playground/shared.mjs',
  '/playground/source.mjs',
  '/playground/style.css',
  '/studio/catalog.mjs',
  '/studio/session.mjs',
  '/templates/registry.json',
]);
const publicAssets = [
  /^\/rendering-engine\/[a-z][a-z0-9.-]*\.mjs$/,
  /^\/examples\/json\/[a-z0-9-]+\.json$/,
  /^\/examples\/svg\/[a-z0-9-]+\.svg$/,
];
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const server = createServer(async (request, response) => {
  const boundPort = server.address().port;
  if (![host + ':' + boundPort, 'localhost:' + boundPort].includes(request.headers.host)) {
    response.writeHead(400, headers).end();
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    let path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (path === '/' || path === '/playground') {
      response.writeHead(302, { ...headers, Location: '/playground/' }).end();
      return;
    }
    if (path === '/playground/') path += 'index.html';
    if (!publicFiles.has(path) && !publicAssets.some(pattern => pattern.test(path))) {
      response.writeHead(404, headers).end();
      return;
    }

    const expected = resolve(root, '.' + path);
    const file = await realpath(expected);
    if (file !== expected || !(await stat(file)).isFile()) {
      response.writeHead(404, headers).end();
      return;
    }
    const body = await readFile(file);
    response.writeHead(200, { ...headers, 'Content-Type': mime[extname(file)], 'Content-Length': body.length });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404, headers).end();
  }
});

server.listen(port, host, () => {
  console.log('Visual Studio: http://' + host + ':' + server.address().port);
});
