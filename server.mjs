/**
 * KavachKYC production server.
 * Zero-dependency Node static server with SPA fallback, gzip and health check.
 * The app itself is a fully client-side token-only demo workspace, so the server
 * only needs to deliver the built bundle reliably on any Node host (Railway, Docker, VM).
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DIST = resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.txt', '.xml', '.map']);
const IMMUTABLE = new Set(['.js', '.css', '.woff', '.woff2', '.ttf', '.png', '.jpg', '.jpeg', '.webp', '.svg']);

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function resolveSafe(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const normalized = normalize(decoded).replace(/^([/\\])+/, '');
  const target = resolve(join(DIST, normalized));
  if (target !== DIST && !target.startsWith(DIST + sep)) return null;
  return target;
}

async function serveFile(req, res, filePath, { spa = false } = {}) {
  let info;
  try {
    info = await stat(filePath);
  } catch {
    return false;
  }
  if (!info.isFile()) return false;

  const ext = extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl(ext, spa) });
    res.end();
    return true;
  }

  const headers = {
    'Content-Type': type,
    'ETag': etag,
    'Cache-Control': cacheControl(ext, spa),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  };

  const wantsGzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && info.size > 1024;
  if (wantsGzip) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
  } else {
    headers['Content-Length'] = info.size;
  }

  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  const stream = createReadStream(filePath);
  stream.on('error', () => res.destroy());
  if (wantsGzip) stream.pipe(createGzip({ level: 6 })).pipe(res);
  else stream.pipe(res);
  return true;
}

function cacheControl(ext, spa) {
  if (spa || ext === '.html') return 'no-cache';
  if (IMMUTABLE.has(ext)) return 'public, max-age=31536000, immutable';
  return 'public, max-age=3600';
}

const server = createServer(async (req, res) => {
  try {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    let pathname;
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    if (pathname === '/healthz' || pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'kavachkyc',
        mode: 'static-spa',
        privacy: 'token-only, zero raw PII in the matching layer',
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const safe = resolveSafe(pathname);
    if (!safe) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    // 1. Exact file (with automatic directory index).
    const direct = pathname.endsWith('/') ? join(safe, 'index.html') : safe;
    if (await serveFile(req, res, direct)) return;
    if (!extname(safe)) {
      const withHtml = `${safe}.html`;
      if (await serveFile(req, res, withHtml)) return;
    }

    // 2. SPA fallback for navigations (paths without a file extension).
    const acceptsHtml = (req.headers.accept || '').includes('text/html');
    if (!extname(safe) && (acceptsHtml || pathname === '/')) {
      if (await serveFile(req, res, join(DIST, 'index.html'), { spa: true })) return;
    }

    // 3. Not found.
    if (acceptsHtml && !extname(safe)) {
      if (await serveFile(req, res, join(DIST, 'index.html'), { spa: true })) return;
    }
    if (pathname.startsWith('/assets/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Asset not found');
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (error) {
    console.error('[kavachkyc] request failed:', error);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal error');
  }
});

if (!existsSync(join(DIST, 'index.html'))) {
  console.warn('[kavachkyc] dist/index.html not found — run `npm run build` before starting the server.');
}

server.listen(PORT, HOST, () => {
  const size = existsSync(DIST) ? statSync(DIST).isDirectory() : false;
  console.log(`[kavachkyc] serving ${size ? 'built app' : 'missing dist'} on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
