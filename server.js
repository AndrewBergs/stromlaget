import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { areas, frequency, snapshot, status, wind } from './lib/sources.js';
import { Busy, FIRST_DAY, dayData, startRecorder, validDay, warmUp } from './lib/history.js';
import { render } from './lib/pages.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4650);
const ORIGIN = process.env.SITE_ORIGIN ?? process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${PORT}`;

const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const VENDOR = {
  '/vendor/maplibre.js': 'node_modules/maplibre-gl/dist/maplibre-gl-csp.js',
  '/vendor/maplibre-worker.js': 'node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js',
  '/vendor/maplibre.css': 'node_modules/maplibre-gl/dist/maplibre-gl.css',
  '/vendor/grotesk.woff2': 'node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2',
};

const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://tiles.openfreemap.org; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'geolocation=(), camera=(), microphone=()',
  ...(ORIGIN.startsWith('https:') && { 'strict-transport-security': 'max-age=31536000' }),
};

const files = new Map();
function staticFile(url) {
  const rel = VENDOR[url] ?? path.join('public', path.normalize(url));
  const full = path.join(root, rel);
  if (!VENDOR[url] && !full.startsWith(path.join(root, 'public') + path.sep)) return null;
  const type = TYPES[path.extname(full)];
  if (!type) return null;
  const stat = fs.statSync(full, { throwIfNoEntry: false });
  if (!stat?.isFile()) return null;
  const hit = files.get(full);
  if (hit?.mtime === stat.mtimeMs) return hit;
  const body = fs.readFileSync(full);
  const entry = { mtime: stat.mtimeMs, type, body, gz: type === TYPES['.woff2'] ? null : zlib.gzipSync(body), etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
  files.set(full, entry);
  return entry;
}

function send(req, res, code, type, body, extra = {}, gz = null) {
  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && type !== TYPES['.woff2'];
  const out = gzip ? gz ?? zlib.gzipSync(body) : Buffer.from(body);
  res.writeHead(code, { ...HEADERS, 'content-type': type, 'content-length': out.length, vary: 'accept-encoding', ...(gzip && { 'content-encoding': 'gzip' }), ...extra });
  res.end(req.method === 'HEAD' ? undefined : out);
}

const API = { '/api/snapshot': snapshot, '/api/frequency': frequency, '/api/wind': wind };

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'text/plain', 'Method not allowed', { allow: 'GET, HEAD' });
    let url;
    try { url = decodeURIComponent(new URL(req.url, ORIGIN).pathname); } catch { return send(req, res, 400, 'text/plain', 'Bad request'); }

    if (API[url]) {
      const data = await API[url]();
      return send(req, res, data ? 200 : 503, TYPES['.json'], JSON.stringify(data), { 'cache-control': 'no-store' });
    }
    if (url.startsWith('/api/day/')) {
      const day = url.slice(9);
      if (!validDay(day)) return send(req, res, 404, TYPES['.json'], JSON.stringify({ error: `Days from ${FIRST_DAY} to today` }));
      try {
        return send(req, res, 200, TYPES['.json'], JSON.stringify(await dayData(day)), { 'cache-control': 'no-store' });
      } catch (e) {
        console.error(`[day ${day}] ${e.message}`);
        return send(req, res, 503, TYPES['.json'], JSON.stringify({ busy: e instanceof Busy }), { 'retry-after': '60', 'cache-control': 'no-store' });
      }
    }
    if (path.extname(url)) {
      const f = staticFile(url);
      if (f) {
        const cache = { etag: f.etag, 'cache-control': 'public, max-age=0, must-revalidate' };
        if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, { ...HEADERS, ...cache }); return res.end(); }
        return send(req, res, 200, f.type, f.body, cache, f.gz);
      }
    }
    const page = await render(url, { origin: ORIGIN, snapshot, frequency, status, areas, firstDay: FIRST_DAY });
    if (page.redirect) { res.writeHead(301, { ...HEADERS, location: page.redirect }); return res.end(); }
    send(req, res, page.code, page.type ?? 'text/html; charset=utf-8', page.body, { 'cache-control': 'no-cache' });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(req, res, 500, 'text/plain; charset=utf-8', 'Något gick fel. Something went wrong.');
  }
});

server.listen(PORT, () => {
  console.log(ORIGIN);
  warmUp();
  if (process.env.RECORD !== '0') startRecorder();
});
