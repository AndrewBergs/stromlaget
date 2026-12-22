// Prepares the picture with the day's prices, shown when someone shares a link. The parts that never change
// (map, words) and the letters for what does (date, prices) are drawn once here, in a browser, and kept as
// layers in public/share/. lib/picture.js then only has to color the areas and print the figures.
// Usage: node tools/share-day.mjs <path to a Chromium-based browser>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const geo = JSON.parse(fs.readFileSync('public/geo.json', 'utf8'));
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
const top = merc(69.4), scale = 590 / (top - merc(55));
const at = ([lon, lat]) => [740 + (lon - 10.5) * scale, 20 + (top - merc(lat)) * scale].map((v) => Math.round(v * 10) / 10);
const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat();
const area = (f) => `<path d="${rings(f.geometry).map((r) => `M${r.map((c) => at(c).join(' ')).join('L')}Z`).join('')}"/>`;
const lines = (f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map((l) => `M${l.map((c) => at(c).join(' ')).join('L')}`).join('');
const map = (fill, bare) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${bare ? '' : `<rect width="1200" height="630" fill="#0a1a1f"/><g fill="#122a30">${geo.land.features.map(area).join('')}</g>`}
${geo.zones.features.map((f) => `<g fill="${fill(f.properties.id)}" ${bare ? 'shape-rendering="crispEdges"' : 'stroke="#0a1a1f" stroke-width="2"'}>${area(f)}</g>`).join('')}
${bare ? '' : `<g fill="#0a1a1f">${geo.lakes.features.map(area).join('')}</g><path d="${geo.lines.features.map(lines).join('')}" fill="none" stroke="#c9dcd6" stroke-opacity=".3"/><g transform="translate(76 62) scale(2)"><path d="M7 1 2 9l4 4-3 6 4 3-1 5" fill="none" stroke="#f3c94b" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></g>`}</svg>`;
const font = fs.readFileSync('node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2').toString('base64');
const WORDS = {
  sv: { title: 'Elpriset', note: 'Dygnets snitt, spotpris utan skatt', site: 'Strömläget' },
  en: { title: 'Power price', note: 'Average for the day, spot price before tax', site: 'Strömläget' },
};
const NAMES = { SE1: 'Luleå', SE2: 'Sundsvall', SE3: 'Stockholm', SE4: 'Malmö' };

// Runs in the browser.
async function draw({ maps, words, names, font }) {
  await document.fonts.add(await new FontFace('G', `url(data:font/woff2;base64,${font})`, { weight: '400 900' }).load());
  const W = 1200, H = 630, el = () => Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
  const image = (svg) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  const text = (c, s, x, y, size, weight, color) => { c.font = `${weight} ${size}px G`; c.fillStyle = color; c.fillText(s, x, y); };
  const [black, white, ids] = await Promise.all(maps.map(image));
  const pixels = async (img, w) => { const c = el(); c.drawImage(img, 0, 0); if (w) { text(c, w.site, 112, 104, 34, 600, '#edf3ee'); text(c, w.title, 74, 214, 76, 700, '#edf3ee'); names.forEach((n, i) => text(c, n, 76, 372 + i * 54, 34, 400, '#a9bcb8')); text(c, w.note, 76, 582, 24, 400, '#a9bcb8'); } return c.getImageData(0, 0, W, H).data; };
  const n = W * H, id = await pixels(ids), out = {};
  const zone = new Uint8Array(n); for (let i = 0; i < n; i++) zone[i] = id[i * 4 + 3] > 127 ? Math.round(id[i * 4] / 60) : 0;
  // How much of an area's color shows through each pixel: the difference between a white and a black fill.
  const a = await pixels(black), b = await pixels(white), share = new Uint8Array(n);
  for (let i = 0; i < n; i++) share[i] = zone[i] ? b[i * 4] - a[i * 4] : 0;
  const pack = async (parts) => { const s = new Blob(parts).stream().pipeThrough(new CompressionStream('gzip')); const u = new Uint8Array(await new Response(s).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
  for (const [lang, w] of Object.entries(words)) { const p = await pixels(black, w), rgb = new Uint8Array(n * 3); for (let i = 0; i < n; i++) rgb.set(p.subarray(i * 4, i * 4 + 3), i * 3); out[`day-${lang}.gz`] = await pack([rgb]); }
  out['areas.gz'] = await pack([zone, share]);
  // Letters as coverage, 0 to 255.
  const glyphs = {}, bytes = []; let from = 0;
  for (const [name, size, weight, chars] of [['big', 76, 700, '0123456789 abcdefghijklmnopqrstuvwxyzADFJMNOS'], ['row', 40, 600, '0123456789 öre−-']]) {
    glyphs[name] = {};
    for (const ch of chars) {
      const c = el(); c.font = `${weight} ${size}px G`; const step = c.measureText(ch).width, w = Math.ceil(step) + 8, h = Math.ceil(size * 1.4);
      text(c, ch, 4, size, size, weight, '#fff');
      const d = c.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
      glyphs[name][ch] = { w, h, step, base: size, from }; bytes.push(m); from += m.length;
    }
  }
  out['letters.gz'] = await pack(bytes); out['letters.json'] = JSON.stringify(glyphs);
  document.body.textContent = `<<${JSON.stringify(out)}>>`;
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'share-')), html = path.join(dir, 'page.html');
const arg = { maps: [map(() => '#000'), map(() => '#fff'), map((z) => `rgb(${z[2] * 60} 0 0)`, true)], words: WORDS, names: Object.values(NAMES), font };
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body><script>(${draw})(${JSON.stringify(arg).replace(/</g, '\\u003c')}).catch((e) => { document.body.textContent = 'FAILED ' + e; });</script>`);
const dom = execFileSync(process.argv[2], ['--headless=new', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--virtual-time-budget=20000', '--dump-dom', `file://${html}`], { maxBuffer: 1 << 28, timeout: 60_000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
fs.rmSync(dir, { recursive: true, force: true });
const found = dom.match(/&lt;&lt;(\{.*\})&gt;&gt;/s);
if (!found) throw new Error(dom.match(/FAILED[^<]*/)?.[0] ?? 'The browser drew nothing');
fs.mkdirSync('public/share', { recursive: true });
for (const [name, v] of Object.entries(JSON.parse(found[1]))) fs.writeFileSync(`public/share/${name}`, name.endsWith('.json') ? v : Buffer.from(v, 'base64'));
