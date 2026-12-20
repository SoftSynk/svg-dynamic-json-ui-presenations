import {createServer} from 'node:http';
import {execute, failure, needsDocument, readInput, routes} from './service.mjs';
import {specification} from './openapi.mjs';
import {maxSourceBytes} from '../frontend/interactive/source-json.mjs';

function reject(status, message) {
  throw Object.assign(new Error(message), {status});
}

async function dispatch(req, port) {
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host) ||
      req.headers.origin !== undefined || req.headers['sec-fetch-site'] === 'cross-site') {
    reject(403, 'Use a local agent or command-line HTTP client.');
  }
  const [path] = req.url.split('?', 1);
  if (req.url === '/v1/openapi.json') {
    if (req.method !== 'GET') reject(405, 'Use GET.');
    return {type:'application/json', body:JSON.stringify(specification(port))};
  }
  const command = path === '/v1' || path === '/' ? 'help' : path.match(/^\/v1\/([a-z]+)$/)?.[1];
  if (!Object.hasOwn(routes, command)) reject(404, 'See GET /v1 for operations.');
  const post = needsDocument(command);
  if (req.method !== (post ? 'POST' : 'GET')) reject(405, post ? 'Use POST.' : 'Use GET.');
  const params = new URLSearchParams(req.url.slice(path.length));
  const args = Object.fromEntries(params);
  if (params.size !== Object.keys(args).length) reject(400, 'Pass each option once.');
  if (!post) return execute(command, args);

  const mime = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (!['application/json', 'text/html'].includes(mime)) reject(415, 'Send application/json or text/html.');
  if (Number(req.headers['content-length']) > maxSourceBytes) reject(413, 'Input exceeds ' + maxSourceBytes + ' bytes.');
  const body = await readInput(req);
  const section = body.toString('utf8').trimStart().startsWith('<');
  if (section !== (mime === 'text/html')) reject(400, 'The request body does not match its content type.');
  return execute(command, args, body);
}

/** Stateless local agent transport. The caller binds it to 127.0.0.1. */
export function createApi() {
  const server = createServer({requestTimeout:15000, headersTimeout:10000}, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    try {
      const {type, body, meta} = await dispatch(req, server.address().port);
      res.setHeader('Content-Type', type + '; charset=utf-8');
      if (meta) {
        res.setHeader('Content-Disposition', 'attachment');
        if (meta.warnings) res.setHeader('X-Studio-Warning-Count', meta.warnings.length);
      }
      res.end(body);
    } catch (error) {
      if (!req.complete) res.setHeader('Connection', 'close');
      const internal = error.code && !['ERR_ENCODING_INVALID_ENCODED_DATA','ERR_MODULE_NOT_FOUND'].includes(error.code);
      res.writeHead(error.status ?? (error.code === 'ERR_MODULE_NOT_FOUND' ? 503 : internal ? 500 : 400),
        {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(internal ? {ok:false, error:'Local operation failed.'} : failure(error)));
    }
  });
  return server;
}
