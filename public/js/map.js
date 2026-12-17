import { COLORS, TEXT, ZONES, formatters, href, liveText, summary } from './i18n.js';
import { lineChart } from './charts.js';
import { setUpPlace } from './place.js';
import { setUpReplay } from './replay.js';
import { FROM, GLYPHS, addDetail } from './detail.js';
import { NORTH_ZONES, withTax } from './price.js';
import { outagesFor } from './outages.js';
import { readLink } from './share.js';
import { keepFresh } from './fresh.js';

const lang = document.documentElement.lang;
const T = TEXT[lang], f = formatters(lang);
const $ = (id) => document.getElementById(id);
const data = (id) => JSON.parse($(id).textContent);
let now = data('snap');
// What is on screen: the latest figures, or a moment from the past while replaying.
let snap = now, past = null;
const plants = data('plants');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const file = (name) => new URL(`../${name}`, import.meta.url);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// Live frequency does not depend on the map, so it starts first.
let latestHz = null;
function hertz(rows) {
  latestHz = rows;
  if (past) return;
  const hz = rows.at(-1)[1];
  $('hz').textContent = f.num(hz, 2);
  $('hz-word').textContent = `${hz < 49.95 ? T.slow : hz > 50.05 ? T.fast : T.steady}.`;
  lineChart($('hz-line'), { lang, series: [{ key: 'hz', label: T.frequency, color: '#edf3ee', points: rows }], y: [Math.min(49.85, ...rows.map((r) => r[1])), Math.max(50.15, ...rows.map((r) => r[1]))], ticks: [49.9, 50, 50.1], band: [49.9, 50.1], height: 84, fmt: (v) => `${f.num(v, 3)} Hz`, tickFmt: (v) => f.num(v, 1), xTicks: 4 });
}

const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const every = (ms, fn) => { const run = () => { if (!document.hidden) fn().catch(() => {}); }; run(); setInterval(run, ms); };
every(15_000, async () => hertz(await get('/api/frequency')));

// Links abroad, drawn from Sweden outwards. Approximate routes.
const LINKS = {
  'SE1>NO4': [[[17.5, 67.7], [17.4, 68.45]]],
  'SE1>FI': [[[21.9, 65.85], [24.6, 65.8]], [[20.4, 66.7], [23.6, 66.3], [26, 65]]],
  'SE2>NO4': [[[15.2, 65.6], [14, 66.1]]],
  'SE2>NO3': [[[13.6, 63.35], [11.6, 63.2]]],
  'SE3>NO1': [[[12.9, 59.45], [11.3, 59.3]], [[11.9, 58.6], [11.3, 59.15]]],
  'SE3>FI': [[[18.1, 60.4], [19.6, 60.9], [21.4, 61.15]]],
  'SE3>DK1': [[[12.1, 57.55], [11, 57.4], [10.2, 57.05]]],
  'SE4>DK2': [[[13, 56], [12.5, 56.04], [12.2, 55.85]]],
  'SE4>LT': [[[16, 56.75], [18, 56.4], [21.1, 55.7]]],
  'SE4>PL': [[[14.8, 56.15], [15.6, 55.2], [16.9, 54.5]]],
  'SE4>DE': [[[13.1, 55.45], [12, 54.6], [10.8, 53.9]]],
};
const COUNTRY_AT = { NO: [10.2, 61.6], FI: [26.2, 63], LT: [22.6, 55.6], PL: [17.4, 53.9], DK: [9.3, 56.1], DE: [10.4, 53.5] };
const ZONE_AT = { SE1: [19.6, 67.35], SE2: [15.6, 64.2], SE3: [14.9, 59.5], SE4: [14.1, 56.35] };
const CUT_AT = { SE1SE2: [18.9, 64.95], SE2SE3: [16.2, 61.35], SE3SE4: [14.6, 57.75] };

// One hue, dark to light. The scale runs from the day's lowest price to its highest.
function priceColor(ore) {
  const all = Object.values(snap.prices?.zones ?? {}).flat().map((r) => r.ore);
  if (ore == null || !all.length) return '#1a3138';
  const lo = Math.min(...all), k = Math.max(0, Math.min(1, (ore - lo) / (Math.max(...all) - lo || 1)));
  const a = [32, 52, 54], b = [150, 108, 34];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(' ')})`;
}

const phone = matchMedia('(max-width: 860px)');
const room = () => ($('replay').hidden ? 0 : phone.matches ? 300 : 110);
const home = () => ({ bounds: [[8.6, 53.4], [25.6, 69.2]], padding: phone.matches ? { top: 112, bottom: 20 + room(), left: 4, right: 4 } : { top: 40, bottom: 24 + room(), left: 24, right: 24 } });

const { maplibregl } = window;
maplibregl.setWorkerUrl(new URL('../vendor/maplibre-worker.js', import.meta.url).href);
const map = new maplibregl.Map({
  container: 'map',
  style: { version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'sea', type: 'background', paint: { 'background-color': '#0a1a1f' } }] },
  bounds: home().bounds, fitBoundsOptions: { padding: home().padding },
  minZoom: 2.6, maxZoom: 19, maxBounds: [[-12, 38], [46, 75]],
  dragRotate: false, pitchWithRotate: false, cooperativeGestures: phone.matches,
  attributionControl: false,
  locale: lang === 'sv' ? { 'Map.Title': 'Karta', 'NavigationControl.ZoomIn': 'Zooma in', 'NavigationControl.ZoomOut': 'Zooma ut', 'CooperativeGesturesHandler.WindowsHelpText': 'Håll ned Ctrl och rulla för att zooma', 'CooperativeGesturesHandler.MacHelpText': 'Håll ned ⌘ och rulla för att zooma', 'CooperativeGesturesHandler.MobileHelpText': 'Använd två fingrar för att flytta kartan', 'AttributionControl.ToggleAttribution': 'Visa källor', 'Map.Title': T.mapLabel, 'NavigationControl.ZoomIn': 'Zooma in', 'NavigationControl.ZoomOut': 'Zooma ut' } : {},
});
map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: `© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <a href="${href(lang, '/om')}">${T.allSources}</a>` }));

map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

const tags = new Map();
function tag(id, cls, at, strong, sub, anchor = 'center') {
  let t = tags.get(id);
  if (!t) {
    const node = el('div', `tag ${cls}`);
    node.append(el('b'), el('span'));
    t = { node, marker: new maplibregl.Marker({ element: node, anchor }).setLngLat(at).addTo(map) };
    // Plain text, not a control: MapLibre labels every marker as a button.
    node.removeAttribute('role'); node.removeAttribute('aria-label'); node.removeAttribute('tabindex');
    tags.set(id, t);
  }
  t.node.children[0].textContent = strong;
  t.node.children[1].textContent = sub;
  t.node.children[1].hidden = !sub;
}

const geo = await fetch(file('geo.json')).then((r) => r.json());
await new Promise((r) => (map.loaded() ? r() : map.once('load', r)));

if (phone.matches) map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
map.addSource('land', { type: 'geojson', data: geo.land });
map.addSource('zones', { type: 'geojson', data: geo.zones, promoteId: 'id' });
map.addSource('lakes', { type: 'geojson', data: geo.lakes });
map.addSource('lines', { type: 'geojson', data: geo.lines });
map.addSource('links', { type: 'geojson', data: { type: 'FeatureCollection', features: Object.values(LINKS).flat().map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } })) } });
const out = (p) => (past ? 0 : (p.outages ?? []).reduce((n, o) => n + o.unavailable, 0));
const plantData = () => ({ type: 'FeatureCollection', features: plants.map((p, i) => ({ type: 'Feature', id: i, properties: { i, mw: p.mw, left: snap.nuclear?.[p.slug]?.mw ?? Math.max(0, p.mw - out(p)), fuel: p.fuel }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })) });
map.addSource('plants', { type: 'geojson', data: plantData() });

const size = (prop) => ['interpolate', ['linear'], ['zoom'], 3, ['max', 1.2, ['*', 0.17, ['sqrt', ['get', prop]]]], 9, ['max', 5, ['*', 0.6, ['sqrt', ['get', prop]]]]];
const fuelColor = ['match', ['get', 'fuel'], ...Object.entries(COLORS).flat(), COLORS.other];
map.addLayer({ id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#122a30' } });
map.addLayer({ id: 'zones', type: 'fill', source: 'zones', paint: { 'fill-color': ['to-color', ['coalesce', ['feature-state', 'color'], '#1a3138']] } });
map.addLayer({ id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': '#0a1a1f' } });
map.addLayer({ id: 'borders', type: 'line', source: 'zones', maxzoom: 9, paint: { 'line-color': '#0a1a1f', 'line-width': 2 } });
map.addLayer({ id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': '#c9dcd6', 'line-opacity': ['match', ['get', 'kv'], 400, 0.34, 0.16], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 9, 1.6, 18, 4] } });
map.addLayer({ id: 'links', type: 'line', source: 'links', maxzoom: 9, paint: { 'line-color': '#c9dcd6', 'line-opacity': 0.4, 'line-width': 1.2 } });
map.addLayer({ id: 'plants-cap', type: 'circle', source: 'plants', paint: { 'circle-radius': size('mw'), 'circle-color': '#0a1a1f', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 13.5, 0], 'circle-stroke-color': fuelColor, 'circle-stroke-width': 1.5 } });
map.addLayer({ id: 'plants', type: 'circle', source: 'plants', filter: ['>', ['get', 'left'], 0], paint: { 'circle-radius': size('left'), 'circle-color': fuelColor, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 9, 1, 10, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 1], 11, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 1], 13.5, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 0.3]] } });

map.addSource('cuts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
map.addLayer({ id: 'cuts', type: 'circle', source: 'cuts', maxzoom: 12, layout: { visibility: 'none' }, paint: { 'circle-radius': ['max', 5, ['min', 16, ['*', 0.5, ['sqrt', ['get', 'n']]]]], 'circle-color': '#0a1a1f', 'circle-opacity': 0.7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });

// Nuclear and hydro are close in colour for some readers, so the three nuclear plants are named.
for (const p of plants.filter((q) => q.fuel === 'nuclear')) tag(p.slug, '', [p.lon, p.lat], p.name.split(' ')[0].replace(/s$/, (s) => (p.name.startsWith('Ringhals') ? s : '')), '', p.lon < 14 ? 'right' : 'left');

const showCuts = () => map.getSource('cuts').setData({ type: 'FeatureCollection', features: (snap.cuts?.list ?? []).map((o, i) => ({ type: 'Feature', properties: { i, n: o.customers ?? 1 }, geometry: { type: 'Point', coordinates: [o.lon, o.lat] } })) });
function paintNuclear() {
  for (const p of plants.filter((q) => q.fuel === 'nuclear')) {
    const n = snap.nuclear?.[p.slug], live = n?.mw !== undefined ? n : null, t = tags.get(p.slug).node.children[1];
    t.textContent = live ? `${live.measured ? '' : T.about}${f.power(live.mw)}` : '';
    t.hidden = !live;
  }
  map.getSource('plants').setData(plantData());
}

// ---- Zooming in: streets and houses from OpenStreetMap, and exact power lines.
let turbines = null;
function turbineIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.translate(24, 22); g.lineCap = 'round';
  for (const [w, color] of [[9, '#0a1a1f'], [4.5, '#5fd3a0']]) {
    g.strokeStyle = color; g.lineWidth = w; g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, 22);
    for (const a of [-90, 30, 150]) { g.moveTo(0, 0); g.lineTo(17 * Math.cos((a * Math.PI) / 180), 17 * Math.sin((a * Math.PI) / 180)); }
    g.stroke();
  }
  return g.getImageData(0, 0, 48, 48);
}
async function addTurbines() {
  if (turbines) return;
  turbines = { words: [], turbines: [] };
  const d = await fetch(file('turbines.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!d) { turbines = null; return; }
  turbines = d;
  map.addImage('turbine', turbineIcon(), { pixelRatio: 2 });
  map.addSource('turbines', { type: 'geojson', data: { type: 'FeatureCollection', features: d.turbines.map((t, i) => ({ type: 'Feature', properties: { i }, geometry: { type: 'Point', coordinates: [t[0], t[1]] } })) } });
  map.addLayer({ id: 'turbines', type: 'symbol', source: 'turbines', minzoom: 9, layout: { 'icon-image': 'turbine', 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.35, 13, 0.9, 17, 1.6] } }, 'plants-cap');
}
function turbineCard(i) {
  const [, , mw, height, year, model, operator] = turbines.turbines[i], W = turbines.words;
  const facts = [mw && `${f.num(mw, mw % 1 ? 1 : 0)} MW`, height && T.turbine.height(f.num(height)), year && T.turbine.year(year)].filter(Boolean);
  show(T.turbine.title, [el('p', '', W[model] ?? T.turbine.unknown), ...(facts.length ? [el('p', '', facts.join(', ').replace(/^./, (c) => c.toUpperCase()))] : []), ...(W[operator] ? [el('p', 'note', W[operator])] : [])]);
}

let detailed = false;
function zoomed() {
  const z = map.getZoom();
  map.getContainer().classList.toggle('near', z > 9);
  if (z > 8.5) addTurbines();
  // Keep each nuclear plant's name clear of its circle, which grows with the zoom.
  const k = 0.17 + (0.43 * (Math.max(3, Math.min(9, z)) - 3)) / 6;
  for (const p of plants.filter((q) => q.fuel === 'nuclear')) tags.get(p.slug).marker.setOffset([(p.lon < 14 ? -1 : 1) * (k * Math.sqrt(p.mw) + 6), 0]);
  if (detailed || z < FROM) return;
  detailed = true;
  addDetail(map, { below: 'lines', belowNames: 'plants-cap' });
  fetch(file('lines.json')).then((r) => (r.ok ? r.json() : null)).then((d) => d && map.getSource('lines').setData(d)).catch(() => {});
}
map.on('zoom', zoomed);
zoomed();

// ---- Moving light: flow along links and cuts, and the optional wind.
const canvas = map.getCanvasContainer().appendChild(el('canvas', 'flow'));
const ctx = canvas.getContext('2d');
const measure = (pts) => {
  const d = [0];
  for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * Math.cos((pts[i][1] * Math.PI) / 180), pts[i][1] - pts[i - 1][1]));
  return { pts, d, len: d.at(-1) };
};
const at = ({ pts, d }, s) => {
  let i = 1;
  while (i < d.length - 1 && d[i] < s) i++;
  const k = (s - d[i - 1]) / (d[i] - d[i - 1] || 1);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
};
const linkPaths = Object.fromEntries(Object.entries(LINKS).map(([k, v]) => [k, v.map(measure)]));
const cutPaths = {};
for (const s of geo.sections) (cutPaths[s.from + s.to] ??= []).push(measure(s.path));

let streams = [];
function setStreams() {
  streams = [];
  const add = (paths, mw) => {
    if (!paths || Math.abs(mw) < 20) return;
    for (const p of paths) streams.push({ ...p, dir: Math.sign(mw), gap: Math.max(0.1, Math.min(1.4, 75 / (Math.abs(mw) / paths.length))) });
  };
  for (const l of snap.flows?.links ?? []) add(linkPaths[`${l.zone}>${l.area.startsWith('FI') ? 'FI' : l.area}`], l.export);
  for (const s of snap.flows?.sections ?? []) add(cutPaths[s.from + s.to], s.mw);
}

let wind = null, gusts = [];
const windAt = (lon, lat) => {
  const x = (lon - wind.west) / wind.dx, y = (lat - wind.south) / wind.dy;
  const i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= wind.nx - 1 || j >= wind.ny - 1) return null;
  const a = x - i, b = y - j, g = (q, r) => wind.uv[r * wind.nx + q];
  return [0, 1].map((c) => (g(i, j)[c] * (1 - a) + g(i + 1, j)[c] * a) * (1 - b) + (g(i, j + 1)[c] * (1 - a) + g(i + 1, j + 1)[c] * a) * b);
};
const gust = () => ({ lon: wind.west + Math.random() * wind.dx * (wind.nx - 1), lat: wind.south + Math.random() * wind.dy * (wind.ny - 1), life: 30 + Math.random() * 60, trail: [] });

function fit() {
  const r = Math.min(devicePixelRatio, 2), { clientWidth: w, clientHeight: h } = map.getContainer();
  canvas.width = w * r; canvas.height = h * r; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  ctx.setTransform(r, 0, 0, r, 0, 0);
}
fit();
map.on('resize', fit);

function draw(now) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (wind && $('wind').getAttribute('aria-pressed') === 'true') {
    if (!gusts.length) gusts = Array.from({ length: phone.matches ? 260 : 520 }, gust);
    ctx.strokeStyle = 'rgb(237 243 238 / .28)'; ctx.lineWidth = 1; ctx.beginPath();
    gusts.forEach((g, n) => {
      const steps = still.matches && !g.trail.length ? 12 : still.matches ? 0 : 1;
      for (let s = 0; s < steps; s++) {
        const v = windAt(g.lon, g.lat);
        if (!v || (!still.matches && g.life-- < 0)) { gusts[n] = gust(); return; }
        g.trail.push([g.lon, g.lat]); if (g.trail.length > 12) g.trail.shift();
        g.lon += (v[0] * 0.0024) / Math.cos((g.lat * Math.PI) / 180); g.lat += v[1] * 0.0024;
      }
      g.trail.forEach((q, i) => { const p = map.project(q); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    });
    ctx.stroke();
  }
  // Up close the drawn routes are too rough to place light on.
  if (map.getZoom() > 9) return;
  ctx.fillStyle = '#fff3cf';
  const r = Math.max(1.3, map.getZoom() * 0.34);
  ctx.beginPath();
  for (const s of streams) {
    const shift = still.matches ? 0 : ((now / 1000) * 0.16 * s.dir) % s.gap;
    for (let d = shift < 0 ? shift + s.gap : shift; d < s.len; d += s.gap) {
      const p = map.project(at(s, d));
      ctx.moveTo(p.x + r, p.y); ctx.arc(p.x, p.y, r, 0, 7);
    }
  }
  ctx.fill();
}
const loop = (t) => { if (still.matches) return; draw(t); requestAnimationFrame(loop); };
map.on('move', () => still.matches && draw(0));
still.addEventListener('change', () => { gusts = []; still.matches ? draw(0) : requestAnimationFrame(loop); });

// ---- Text and labels.
// Every price on the page follows the same switch, so two figures never mean different things.
const pay = { boxes: [...document.querySelectorAll('.pay')], on: false };
try { pay.on = localStorage.getItem('skatt') === '1'; } catch { /* storage is off */ }
for (const b of pay.boxes) {
  b.checked = pay.on;
  b.addEventListener('change', () => {
    pay.on = b.checked;
    for (const o of pay.boxes) o.checked = pay.on;
    try { localStorage.setItem('skatt', pay.on ? '1' : '0'); } catch { /* storage is off */ }
    paint(); area.paint();
  });
}
function paint() {
  const s = summary(snap, lang, past ?? Date.now(), past !== null, pay.on);
  const when = (t) => (past ? T.past.at(f.day(t), f.time(t)) : T.mixAt(f.time(t)));
  $('price-h').textContent = past ? T.past.price : T.price;
  const h = $('headline');
  if (h.textContent !== s.headline.join('')) {
    const share = el('em', '', s.headline[1]);
    // The figure wears the color of its source, the same as in the bar below.
    share.style.color = COLORS[s.top] ?? 'inherit';
    h.replaceChildren(s.headline[0], share);
  }
  $('detail').textContent = s.detail;
  $('gap').textContent = s.gap ?? '';
  for (const m of s.mix ?? []) {
    document.querySelector(`#bar [data-k=${m.key}]`).style.flexGrow = m.share;
    const li = document.querySelector(`#mix [data-k=${m.key}]`);
    li.querySelector('b').textContent = f.power(m.mw);
    li.querySelector('small').textContent = f.pct(m.share);
  }
  if (s.at) $('mix-at').textContent = when(s.at);
  for (const z of Object.keys(ZONES)) {
    const ore = s.prices?.[z] ?? null, color = priceColor(s.spot?.[z] ?? null);
    map.setFeatureState({ source: 'zones', id: z }, { color });
    const li = document.querySelector(`#prices [data-z=${z}]`);
    li.querySelector('i').style.background = color;
    li.querySelector('b').textContent = ore === null ? '–' : f.ore(ore);
    li.querySelector('em').textContent = s.usual[z] ?? '';
    tag(z, 'zone', ZONE_AT[z], ore === null ? '–' : f.ore(ore), `${ZONES[z]} ${z}`);
  }
  $('price-note').textContent = pay.on ? T.payNote : T.priceNote;
  $('usual-note').textContent = !past && snap.usual ? T.usualNote(snap.usual.days) : '';
  const seen = new Set((snap.flows?.sections ?? []).map((x) => x.from + x.to));
  for (const k of Object.keys(CUT_AT)) if (tags.has(k)) tags.get(k).node.hidden = !seen.has(k);
  if (snap.flows) {
    const rows = Object.entries(snap.flows.countries).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    $('cables').replaceChildren(...rows.map(([c, mw]) => { const li = el('li'); li.append(el('span', '', T.country[c]), el('b', '', mw ? f.power(mw) : '0 MW'), el('small', '', mw ? (mw > 0 ? T.exportWord : T.importWord) : '')); return li; }));
    for (const [c, mw] of rows) tag(c, 'land', COUNTRY_AT[c], T.country[c], mw ? `${f.power(mw)} ${mw > 0 ? T.exportWord : T.importWord}` : T.none);
    for (const x of snap.flows.sections) tag(x.from + x.to, 'cut', CUT_AT[x.from + x.to], `${f.power(x.mw)} ${x.mw >= 0 ? '↓' : '↑'}`, '');
  }
  $('carbon').textContent = s.carbon ?? T.unavailable;
  $('cuts').textContent = s.cuts ?? (past ? T.past.notSaved : T.unavailable);
  $('cuts-note').textContent = past ? '' : s.cutsNote ?? '';
  paintNuclear();
  showCuts();
  setStreams();
  if (still.matches) draw(0);
}
paint();
if (!still.matches) requestAnimationFrame(loop);

function update(s) {
  now = s;
  for (const p of plants) p.outages = s.outages ? outagesFor(p, s.outages) : null;
  if (!past) { snap = s; paint(); }
  area.paint();
}
setInterval(() => { if (!document.hidden) get('/api/snapshot').then(update).catch(() => {}); }, 60_000);

$('wind').addEventListener('click', async (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  wind ??= await get('/api/wind').catch(() => null);
  if (still.matches) draw(0);
});

// ---- Plant card.
function show(title, parts) {
  const head = el('header'), close = el('button');
  close.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
  close.type = 'button'; close.setAttribute('aria-label', T.close);
  close.addEventListener('click', hide);
  head.append(el('h2', '', title), close);
  $('card').replaceChildren(head, ...parts);
  $('card').hidden = false;
}
function card(p) {
  const line = el('p', '', `${f.num(p.mw)} MW, ${T.fuel[p.fuel].toLowerCase()}, ${p.zone}`);
  const live = liveText(snap.nuclear?.[p.slug], lang);
  const list = el('ul', 'outs');
  for (const o of p.outages ?? []) list.append(el('li', '', `${o.unit}: ${T.outUntil(f.power(o.unavailable), `${f.day(o.until)} ${f.time(o.until)}`)}, ${o.planned ? T.planned : T.unplanned}`));
  const link = el('a', '', T.more);
  link.href = href(lang, `/kraftverk/${p.slug}`);
  const near = el('button', 'btn', T.closer);
  near.type = 'button';
  near.addEventListener('click', () => map[still.matches ? 'jumpTo' : 'flyTo']({ center: [p.lon, p.lat], zoom: 14.5 }));
  show(p.name, [line, ...(live ? [el('p', '', live)] : []), p.outages?.length ? list : el('p', 'note', p.outages ? T.noOutage : T.unavailable), near, link]);
}
function hide() {
  const inside = $('card').contains(document.activeElement);
  $('card').hidden = true;
  $('find').value = '';
  if (inside) $('find').focus();
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('card').hidden) hide(); });
const pick = (pt) => {
  const layers = ['cuts', 'plants-cap', 'turbines'].filter((l) => map.getLayer(l));
  const r = 12, hits = map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers });
  const gap = (h) => { const q = map.project(h.geometry.coordinates); return Math.hypot(q.x - pt.x, q.y - pt.y); };
  return hits.sort((a, b) => gap(a) - gap(b))[0];
};
map.on('click', (e) => { const h = pick(e.point); if (h) ({ cuts: () => cutCard(snap.cuts.list[h.properties.i]), turbines: () => turbineCard(h.properties.i), 'plants-cap': () => card(plants[h.properties.i]) })[h.layer.id](); else hide(); });
// The keyboard way to every plant. Focus stays in the list so that arrow keys keep working there.
$('find').addEventListener('change', (e) => { const p = plants.find((q) => q.slug === e.target.value); if (!p) return hide(); map.jumpTo({ center: [p.lon, p.lat], zoom: 9 }); card(p); });
map.on('mousemove', (e) => { map.getCanvas().style.cursor = pick(e.point) ? 'pointer' : ''; });
$('reset').addEventListener('click', () => { const h = home(); map.fitBounds(h.bounds, { padding: h.padding, animate: !still.matches }); });
// ---- Power cuts.
$('cutsbtn').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  map.setLayoutProperty('cuts', 'visibility', on ? 'visible' : 'none');
  if (!on) hide();
});
function cutCard(o) {
  show(o.area ?? T.cuts, [
    el('p', '', `${T.cutCard(o.customers)}, ${o.planned ? T.planned : T.unplanned}`),
    ...(o.until ? [el('p', '', T.cutUntil(`${f.day(o.until)} ${f.time(o.until)}`))] : []),
    ...(o.operator ? [el('p', 'note', o.operator)] : []),
  ]);
}

// ---- Replay and your area.
const replayAt = setUpReplay({
  lang,
  // Keep the whole country clear of the panel, unless the visitor has zoomed in somewhere.
  toggled() { const far = map.getZoom() < 6; map.resize(); if (far) map.fitBounds(home().bounds, { padding: home().padding, animate: false }); },
  show(frame, t) {
    snap = frame; past = t;
    paint();
    $('hz').textContent = frame.hz === null ? '–' : f.num(frame.hz, 2);
    $('hz-word').textContent = frame.hz === null ? T.past.notSaved : '';
    $('hz-line').hidden = true;
  },
  live() {
    snap = now; past = null;
    paint();
    $('hz-line').hidden = false;
    if (latestHz) hertz(latestHz);
  },
});
let pin = null;
const area = setUpPlace({
  lang,
  getSnap: () => now,
  paid: () => pay.on,
  onShow({ lat, lon }) { map[still.matches ? 'jumpTo' : 'flyTo']({ center: [lon, lat], zoom: 10.5 }); if (phone.matches) document.querySelector('.mapwrap').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' }); },
  onMove(p) {
    pin?.remove(); pin = null;
    if (!p) return;
    const node = el('div', 'pin');
    pin = new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map);
    for (const a of ['role', 'tabindex', 'aria-label']) node.removeAttribute(a);
    node.setAttribute('aria-hidden', 'true');
  },
});

/** Opens what a link points at: a plant, a place or a replayed moment. */
function follow() {
  const p = plants.find((q) => `#${q.slug}` === location.hash), l = readLink(location.hash);
  if (p) { map.jumpTo({ center: [p.lon, p.lat], zoom: 12 }); card(p); }
  if (l.day) replayAt(l.day, l.time);
  return l;
}
follow();
addEventListener('hashchange', () => { const l = follow(); if (l.place) area.open(l.place); });
keepFresh({ lang, asOf: now.generatedAt, onFresh: update });
