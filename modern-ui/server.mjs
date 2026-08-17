import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const port = Number(process.env.PORT ?? 3000);
const upstream = process.env.FIREFLY_UPSTREAM ?? 'http://app:8080';
const token = process.env.FIREFLY_ACCESS_TOKEN;
const dist = join(process.cwd(), 'dist');
const contentTypes = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
  if (url.pathname === '/healthz') { response.writeHead(200).end('ok'); return; }
  if (url.pathname.startsWith('/api/')) {
    if (!token) { response.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'FIREFLY_ACCESS_TOKEN is not configured.' })); return; }
    try {
      const body = ['GET', 'HEAD'].includes(request.method ?? 'GET') ? undefined : await readBody(request);
      const upstreamResponse = await fetch(`${upstream}${url.pathname}${url.search}`, { method: request.method, headers: { accept: request.headers.accept ?? 'application/json', authorization: `Bearer ${token}`, ...(request.headers['content-type'] ? { 'content-type': request.headers['content-type'] } : {}) }, body });
      response.writeHead(upstreamResponse.status, { 'content-type': upstreamResponse.headers.get('content-type') ?? 'application/json' });
      response.end(Buffer.from(await upstreamResponse.arrayBuffer()));
    } catch { response.writeHead(502, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Unable to reach Firefly III.' })); }
    return;
  }
  const requested = normalize(url.pathname === '/' ? 'index.html' : url.pathname).replace(/^[/\\]+/, '');
  const file = join(dist, requested);
  const target = file.startsWith(`${dist}/`) && existsSync(file) ? file : join(dist, 'index.html');
  response.writeHead(200, { 'content-type': contentTypes[extname(target)] ?? 'application/octet-stream' });
  createReadStream(target).pipe(response);
}).listen(port, '0.0.0.0', () => console.log(`Ledger UI listening on ${port}`));
