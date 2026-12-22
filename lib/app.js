// Answers every request. server.js runs it as an ordinary server, api/index.js on Vercel.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dayPrices, areas, frequency, status, wind } from './sources.js';
import { dayPicture } from './picture.js';
import { Busy, FIRST_DAY, current, dayData, validDay } from './history.js';
import { render } from './pages.js';

const root = fileURLToPath(new URL('..', import.meta.url));
export const PORT = Number(process.env.PORT ?? 4650);
const { SITE_ORIGIN, RENDER_EXTERNAL_URL, VERCEL_PROJECT_PRODUCTION_URL: VERCEL_URL } = process.env;
export const ORIGIN = SITE_ORIGIN ?? RENDER_EXTERNAL_URL ?? (VERCEL_URL ? `https://${VERCEL_URL}` : `http://localhost:${PORT}`);

const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const VENDOR = {
  '/vendor/maplibre.js': 'node_modules/maplibre-gl/dist/maplibre-gl-csp.js',
  '/vendor/maplibre-worker.js': 'node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js',
  '/vendor/maplibre.css': 'node_modules/maplibre-gl/dist/maplibre-gl.css',
  '/vendor/grotesk.woff2': 'node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2',
};

const PACKED = new Set(['.woff2', '.png'].map((x) => TYPES[x])); // already compressed

const HEADERS = {
  'x-site': 'stromlaget', // lets sw.js tell our pages from the host's own "starting up" page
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
  const entry = { mtime: stat.mtimeMs, type, body, gz: PACKED.has(type) ? null : zlib.gzipSync(body), etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
  files.set(full, entry);
  return entry;
}

// One fingerprint for all files. Pages link to /v/<fingerprint>/…, so browsers can keep the files for
// good and still get new ones the moment anything changes. Scripts import each other by relative path.
const VERSION = (() => {
  const names = fs.readdirSync(path.join(root, 'public'), { recursive: true }).map(String).filter((n) => TYPES[path.extname(n)] && n !== 'sw.js').map((n) => `/${n.split(path.sep).join('/')}`);
  const h = createHash('sha1');
  for (const n of [...names.sort(), ...Object.keys(VENDOR)]) h.update(n).update(staticFile(n).body);
  return h.digest('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
})();
const asset = (url) => `/v/${VERSION}${url}`;

function send(req, res, code, type, body, extra = {}, gz = null) {
  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && !PACKED.has(type);
  const out = gzip ? gz ?? zlib.gzipSync(body) : Buffer.from(body);
  res.writeHead(code, { ...HEADERS, 'content-type': type, 'content-length': out.length, vary: 'accept-encoding', ...(gzip && { 'content-encoding': 'gzip' }), ...extra });
  res.end(req.method === 'HEAD' ? undefined : out);
}

// Drawing takes a moment, so the day's pictures are kept until the date changes.
const pictures = new Map();
function drawn(day, lang, zones) {
  const key = `${day}-${lang}`;
  if (!pictures.has(key)) {
    for (const k of pictures.keys()) if (!k.startsWith(day)) pictures.delete(k);
    pictures.set(key, dayPicture(zones, lang));
  }
  return pictures.get(key);
}

const API = { '/api/snapshot': current, '/api/frequency': frequency, '/api/wind': wind };

export async function handler(req, res) {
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
    const picture = url.match(/^\/bild\/(\d{4}-\d\d-\d\d)-(sv|en)\.png$/);
    if (picture) {
      const [, day, lang] = picture, p = await dayPrices();
      try {
        if (p?.day === day) return send(req, res, 200, TYPES['.png'], drawn(day, lang, p.zones), { 'cache-control': 'public, max-age=86400', 'vercel-cdn-cache-control': 'max-age=86400' });
      } catch (e) { console.error(`[picture] ${e.message}`); }
      // Another day, or no prices: the picture without figures.
      res.writeHead(302, { ...HEADERS, location: `/share-${lang}.png`, 'cache-control': 'no-store' }); return res.end();
    }
    if (path.extname(url)) {
      const [, version, rest] = url.match(/^\/v\/([A-Za-z0-9]+)(\/.+)$/) ?? [null, null, url];
      const f = staticFile(rest);
      if (f) {
        const cache = { etag: f.etag, 'cache-control': version === VERSION ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' };
        // Vercel can then serve these without starting the server.
        if (version === VERSION) cache['vercel-cdn-cache-control'] = 'max-age=31536000';
        if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, { ...HEADERS, ...cache }); return res.end(); }
        return send(req, res, 200, f.type, f.body, cache, f.gz);
      }
    }
    const page = await render(url, { origin: ORIGIN, asset, snapshot: current, frequency, status, areas, firstDay: FIRST_DAY });
    if (page.redirect) { res.writeHead(301, { ...HEADERS, location: page.redirect }); return res.end(); }
    send(req, res, page.code, page.type ?? 'text/html; charset=utf-8', page.body, { 'cache-control': 'no-cache' });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(req, res, 500, 'text/plain; charset=utf-8', 'Något gick fel. Something went wrong.');
  }
}
