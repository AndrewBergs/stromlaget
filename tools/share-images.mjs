// Draws the pictures shown when someone shares a link: public/share-sv.png and share-en.png.
// They carry no figures, since a shared picture is never updated.
// Usage: node tools/share-images.mjs <path to a Chromium-based browser>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const browser = process.argv[2];
const geo = JSON.parse(fs.readFileSync('public/geo.json', 'utf8'));
const plants = JSON.parse(fs.readFileSync('data/plants.json', 'utf8'));
const COLORS = { water: '#3987e5', wind: '#199e70', nuclear: '#9085e9' };
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
const top = merc(69.4), scale = 590 / (top - merc(55));
const at = ([lon, lat]) => [700 + (lon - 10.5) * scale, 20 + (top - merc(lat)) * scale].map((v) => Math.round(v * 10) / 10);
const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat();
const area = (f) => `<path d="${rings(f.geometry).map((r) => `M${r.map((c) => at(c).join(' ')).join('L')}Z`).join('')}"/>`;
const lines = (f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map((l) => `M${l.map((c) => at(c).join(' ')).join('L')}`).join('');
const font = fs.readFileSync('node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2').toString('base64');
const shade = { SE1: '#5c4a2c', SE2: '#6f562a', SE3: '#836128', SE4: '#966c22' };

const page = (title, text) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:G;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:400 900}
body{margin:0;width:1200px;height:630px;background:#0a1a1f;color:#edf3ee;font-family:G;position:relative;overflow:hidden}
svg.map{position:absolute;inset:0}h1{position:absolute;left:72px;top:196px;margin:0;font-size:104px;font-weight:800;letter-spacing:-.03em;line-height:1}
p{position:absolute;left:76px;top:330px;margin:0;font-size:40px;line-height:1.3;color:#a9bcb8;width:560px}.z{position:absolute;left:76px;top:88px;color:#f3c94b}</style>
<svg class="map" width="1200" height="630"><g fill="#122a30">${geo.land.features.map(area).join('')}</g>
${geo.zones.features.map((f) => `<g fill="${shade[f.properties.id]}" stroke="#0a1a1f" stroke-width="2">${area(f)}</g>`).join('')}
<g fill="#0a1a1f">${geo.lakes.features.map(area).join('')}</g>
<path d="${geo.lines.features.map(lines).join('')}" fill="none" stroke="#c9dcd6" stroke-opacity=".35"/>
${plants.map((p) => { const [x, y] = at([p.lon, p.lat]); return `<circle cx="${x}" cy="${y}" r="${Math.max(2.5, Math.sqrt(p.mw) * 0.2)}" fill="${COLORS[p.fuel] ?? '#d95926'}"/>`; }).join('')}</svg>
<svg class="z" viewBox="0 0 12 28" width="34" height="80"><path d="M7 1 2 9l4 4-3 6 4 3-1 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>
<h1>${title}</h1><p>${text}</p>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
for (const [lang, text] of [['sv', 'Sveriges el just nu: var den görs, vart den går och vad den kostar.'], ['en', 'Sweden’s electricity right now: where it is made, where it goes and what it costs.']]) {
  const html = path.join(dir, `${lang}.html`);
  fs.writeFileSync(html, page('Strömläget', text));
  execFileSync(browser, ['--headless=new', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--hide-scrollbars', '--window-size=1200,630', '--virtual-time-budget=2000', `--screenshot=${path.resolve(`public/share-${lang}.png`)}`, `file://${html}`], { stdio: 'ignore', timeout: 60_000 });
}
fs.rmSync(dir, { recursive: true, force: true });
