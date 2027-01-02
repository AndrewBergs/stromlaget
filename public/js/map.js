// The map itself. home.js decides what it shows and calls paint().
import { COLORS, TEXT, ZONES, formatters, href, liveText, summary } from './i18n.js';
import { FROM, GLYPHS, addDetail } from './detail.js';
import { comboBox } from './combobox.js';
import { arrange } from './labels.js';
import { ICON } from './parts.js';
import { priceColor } from './price.js';

const $ = (id) => document.getElementById(id);
const file = (name) => new URL(`../${name}`, import.meta.url);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 860px)');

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

// Where each kind of label may go, best first: [right, down] in pixels from its point.
const around = (xs, ys) => ys.flatMap((y) => xs.map((x) => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
const TRIES = {
  zone: around([0, -32, 32, -56, 56], [0, -24, 24, -48, 48]),
  cut: around([0, -14, 14, -28, 28, -56, 56, -84, 84], [0, -6, 6, -12, 12, -18, 18, -24, 24]),
  land: around([0, -24, 24, -48, 48, -72, 72], [0, -20, 20, -44, 44]),
};

/** Throws when the map cannot be drawn, for instance without WebGL. `view()` returns what to show. */
export async function startMap({ lang, plants, view }) {
  const T = TEXT[lang], f = formatters(lang);
  const { maplibregl } = window;
  const wrap = document.querySelector('.mapwrap');

  /** Room on each side so that no control covers the country. */
  function padding() {
    const m = wrap.getBoundingClientRect(), box = (id) => $(id).getBoundingClientRect();
    // With the sheet open on a phone the legend moves to the upper corner, beside the narrow north.
    const open = phone.matches && $('controls').classList.contains('open');
    const top = phone.matches ? (open ? 4 : 12) : box('tools').bottom - m.top + 12;
    const bottom = open ? m.bottom - box('controls').top + 28 : phone.matches ? m.bottom - box('legend').top + 4 : $('replay').hidden ? 24 : m.bottom - box('replay').top + 12;
    const side = phone.matches ? 4 : 24;
    const spare = Math.max(0, top + bottom - m.height + 160);
    return { top, bottom: Math.max(0, bottom - spare), left: side, right: side };
  }
  /** The same, and clear of an open card: above it on phones, beside it elsewhere. */
  function besideCard() {
    const p = padding(), m = wrap.getBoundingClientRect(), c = $('card').getBoundingClientRect();
    if (!c.width) return p;
    return phone.matches ? { ...p, bottom: Math.min(m.height - 80, m.bottom - c.top) } : { ...p, left: c.right - m.left + 24 };
  }
  const BOUNDS = [[8.6, 54.6], [25.6, 69.2]];

  maplibregl.setWorkerUrl(file('vendor/maplibre-worker.js').href);
  const map = new maplibregl.Map({
    container: 'map',
    style: { version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'sea', type: 'background', paint: { 'background-color': '#0a1a1f' } }] },
    bounds: BOUNDS, fitBoundsOptions: { padding: padding() },
    minZoom: 1.8, maxZoom: 19, maxBounds: [[-14, 36], [48, 76]],
    dragRotate: false, pitchWithRotate: false, cooperativeGestures: phone.matches,
    attributionControl: false,
    locale: {
      ...(lang === 'sv' && { 'Map.Title': 'Karta', 'NavigationControl.ZoomIn': 'Zooma in', 'NavigationControl.ZoomOut': 'Zooma ut', 'CooperativeGesturesHandler.WindowsHelpText': 'Håll ned Ctrl och rulla för att zooma', 'CooperativeGesturesHandler.MacHelpText': 'Håll ned ⌘ och rulla för att zooma', 'CooperativeGesturesHandler.MobileHelpText': 'Använd två fingrar för att flytta kartan', 'AttributionControl.ToggleAttribution': 'Visa källor' }),
    },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: `© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <a href="${href(lang, '/om')}">${T.allSources}</a>` }));
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  const foldSources = () => map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  foldSources(); // now, so the zoom buttons above it do not jump, and again once loaded

  const geo = await get(file('geo.json'));
  await new Promise((r) => (map.loaded() ? r() : map.once('load', r)));
  foldSources();

  const add = (id, data, more) => map.addSource(id, { type: 'geojson', data, ...more });
  const set = (features) => ({ type: 'FeatureCollection', features });
  add('land', geo.land); add('zones', geo.zones, { promoteId: 'id' }); add('lakes', geo.lakes); add('lines', geo.lines);
  add('links', set(Object.values(LINKS).flat().map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } }))));
  const plantData = () => {
    const { snap, past } = view(), out = (p) => (past ? 0 : (p.outages ?? []).reduce((n, o) => n + o.unavailable, 0));
    return set(plants.map((p, i) => ({ type: 'Feature', id: i, properties: { i, mw: p.mw, left: snap.nuclear?.[p.slug]?.mw ?? Math.max(0, p.mw - out(p)), fuel: p.fuel }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })));
  };
  add('plants', plantData());

  const size = (prop) => ['interpolate', ['linear'], ['zoom'], 3, ['max', 1.2, ['*', 0.17, ['sqrt', ['get', prop]]]], 9, ['max', 5, ['*', 0.6, ['sqrt', ['get', prop]]]]];
  const fuelColor = ['match', ['get', 'fuel'], ...Object.entries(COLORS).flat(), COLORS.other];
  map.addLayer({ id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#122a30' } });
  map.addLayer({ id: 'zones', type: 'fill', source: 'zones', paint: { 'fill-color': ['to-color', ['coalesce', ['feature-state', 'color'], '#18303a']] } });
  map.addLayer({ id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': '#0a1a1f' } });
  map.addLayer({ id: 'borders', type: 'line', source: 'zones', maxzoom: 9, paint: { 'line-color': '#0a1a1f', 'line-width': 2 } });
  map.addLayer({ id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': '#c9dcd6', 'line-opacity': ['match', ['get', 'kv'], 400, 0.34, 0.16], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 9, 1.6, 18, 4] } });
  map.addLayer({ id: 'links', type: 'line', source: 'links', maxzoom: 9, paint: { 'line-color': '#c9dcd6', 'line-opacity': 0.4, 'line-width': 1.2 } });
  map.addLayer({ id: 'plants-cap', type: 'circle', source: 'plants', paint: { 'circle-radius': size('mw'), 'circle-color': '#0a1a1f', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 13.5, 0], 'circle-stroke-color': fuelColor, 'circle-stroke-width': 1.5 } });
  map.addLayer({ id: 'plants', type: 'circle', source: 'plants', filter: ['>', ['get', 'left'], 0], paint: { 'circle-radius': size('left'), 'circle-color': fuelColor, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 9, 1, 10, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 1], 11, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 1], 13.5, ['case', ['==', ['get', 'fuel'], 'wind'], 0, 0.3]] } });
  add('cuts', set([]));
  map.addLayer({ id: 'cuts', type: 'circle', source: 'cuts', maxzoom: 12, layout: { visibility: 'none' }, paint: { 'circle-radius': ['max', 5, ['min', 16, ['*', 0.5, ['sqrt', ['get', 'n']]]]], 'circle-color': '#0a1a1f', 'circle-opacity': 0.7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });

  // ---- Labels
  const tags = new Map();
  function tag(id, kind, at, strong, sub) {
    let t = tags.get(id);
    if (!t) {
      const node = el('div', `tag ${kind}`);
      node.append(el('b'), el('span'));
      t = { id, kind, at, node, marker: new maplibregl.Marker({ element: node, anchor: 'center' }).setLngLat(at).addTo(map) };
      // Plain text, not a control: MapLibre labels every marker as a button.
      for (const a of ['role', 'aria-label', 'tabindex']) node.removeAttribute(a);
      tags.set(id, t);
    }
    const [b, span] = t.node.children;
    if (b.textContent === strong && span.textContent === sub && !t.node.hidden) return t;
    b.textContent = strong; span.textContent = sub; span.hidden = !sub; t.node.hidden = false;
    t.w = t.node.offsetWidth; t.h = t.node.offsetHeight;
    return t;
  }
  // Nuclear and hydro are close in color for some readers, so the three nuclear plants are named.
  const nuclear = plants.filter((q) => q.fuel === 'nuclear');
  const shortName = (p) => p.name.split(' ')[0].replace(/s$/, (s) => (p.name.startsWith('Ringhals') ? s : ''));

  let pin = null, waiting = false;
  /** The order here is the order of importance: prices, flows, plants, countries. */
  function fitLabels() {
    waiting = false;
    const z = map.getZoom(), near = z > 9, m = wrap.getBoundingClientRect();
    wrap.classList.toggle('near', near);
    const box = (e) => { const r = e?.getBoundingClientRect(); return r?.width ? [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top] : null; };
    const taken = [...(phone.matches ? [] : [...$('tools').children].map(box)), box($('controls').querySelector('#sheetbtn')), box(phone.matches && $('controls').classList.contains('open') ? $('controls') : null), box($('replay')), box($('legend')), box(wrap.querySelector('.fuels')), box($('card')), ...[...wrap.querySelectorAll('.maplibregl-ctrl-bottom-right > *')].map(box)].filter(Boolean);
    if (pin) { const q = map.project(pin.at); taken.push([q.x - 14, q.y - 36, q.x + 14, q.y + 2]); }
    // Plant circles grow with the zoom.
    const k = 0.17 + (0.43 * (Math.max(3, Math.min(9, z)) - 3)) / 6, dots = new Map(nuclear.map((p) => [p.slug, { r: k * Math.sqrt(p.mw) + 2, q: map.project([p.lon, p.lat]) }]));
    for (const { r, q } of dots.values()) taken.push([q.x - r, q.y - r, q.x + r, q.y + r]);
    const list = [];
    for (const kind of near ? ['plant'] : ['zone', 'cut', 'plant', 'land']) {
      for (const t of tags.values()) {
        if (t.kind !== kind || t.node.hidden) continue;
        const q = map.project(t.at);
        let tries = TRIES[kind];
        if (kind === 'plant') {
          const { r } = dots.get(t.id), x = r + 7 + t.w / 2, y = r + 4 + t.h / 2, side = t.at[0] < 14 ? -1 : 1;
          tries = [[side * x, 0], [-side * x, 0], [0, y], [0, -y], [side * x, y / 2], [side * x, -y / 2], [side * x, y], [side * x, -y], [side * (x + 12), y / 2], [side * (x + 12), y], [-side * x, y / 2], [-side * x, y]];
        }
        list.push({ id: t.id, w: t.w, h: t.h, x: q.x, y: q.y, tries, must: kind === 'zone', last: kind === 'plant' ? null : t.last });
      }
    }
    const placed = arrange(list, taken, [0, 0, m.width, m.height], phone.matches ? 2 : 3);
    for (const t of tags.values()) {
      const o = placed.get(t.id);
      t.node.classList.toggle('off', !o);
      if (o) { t.last = o; t.marker.setOffset(o); }
    }
  }
  const relabel = () => { if (!waiting) { waiting = true; requestAnimationFrame(fitLabels); } };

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
    const d = await get(file('turbines.json')).catch(() => null);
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
    if (z > 8.5) addTurbines();
    if (detailed || z < FROM) return;
    detailed = true;
    addDetail(map, { below: 'lines', belowNames: 'plants-cap' });
    get(file('lines.json')).then((d) => map.getSource('lines').setData(d)).catch(() => {});
  }
  map.on('zoom', zoomed);
  map.on('move', relabel);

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
  function setStreams(snap) {
    streams = [];
    const add = (paths, mw) => {
      if (!paths || Math.abs(mw) < 20) return;
      for (const p of paths) streams.push({ ...p, dir: Math.sign(mw), gap: Math.max(0.1, Math.min(1.4, 75 / (Math.abs(mw) / paths.length))) });
    };
    for (const l of snap.flows?.links ?? []) add(linkPaths[`${l.zone}>${l.area.startsWith('FI') ? 'FI' : l.area}`], l.export);
    for (const s of snap.flows?.sections ?? []) add(cutPaths[s.from + s.to], s.mw);
  }

  let paused = false;
  try { paused = localStorage.getItem('stilla') === '1'; } catch { /* storage is off */ }
  const frozen = () => still.matches || paused;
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

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (wind && $('wind').getAttribute('aria-pressed') === 'true') {
      if (!gusts.length) gusts = Array.from({ length: phone.matches ? 260 : 520 }, gust);
      ctx.strokeStyle = 'rgb(237 243 238 / .28)'; ctx.lineWidth = 1; ctx.beginPath();
      gusts.forEach((g, n) => {
        const steps = frozen() && !g.trail.length ? 12 : frozen() ? 0 : 1;
        for (let s = 0; s < steps; s++) {
          const v = windAt(g.lon, g.lat);
          if (!v || (!frozen() && g.life-- < 0)) { gusts[n] = gust(); return; }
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
      const shift = frozen() ? 0 : ((now / 1000) * 0.16 * s.dir) % s.gap;
      for (let d = shift < 0 ? shift + s.gap : shift; d < s.len; d += s.gap) {
        const p = map.project(at(s, d));
        ctx.moveTo(p.x + r, p.y); ctx.arc(p.x, p.y, r, 0, 7);
      }
    }
    ctx.fill();
  }
  // Anything that moves by itself can be stopped: by the system's setting or by the button.
  const pauseBtn = $('motion');
  // A computer without a graphics card can struggle with this. Under 20 frames a second for two seconds
  // running, the light stops as if the button was pressed. Pressing it starts the light again for good.
  let from = 0, last = 0, frames = 0, slow = 0, asked = false, next = 0;
  const run = () => { cancelAnimationFrame(next); next = requestAnimationFrame(loop); }; // never two at once
  const loop = (t) => {
    if (frozen()) return draw(0);
    draw(t);
    frames++;
    if (t - last > 1000) { from = t; frames = 0; } // just started, or back from another tab
    else if (t - from > 1000) {
      slow = (frames * 1000) / (t - from) < 20 ? slow + 1 : 0;
      from = t; frames = 0;
      if (slow > 1 && !asked) { paused = true; pauseBtn.setAttribute('aria-pressed', true); }
    }
    last = t;
    run();
  };
  pauseBtn.setAttribute('aria-pressed', paused);
  pauseBtn.hidden = still.matches;
  pauseBtn.addEventListener('click', () => {
    paused = !paused; gusts = []; asked = true;
    pauseBtn.setAttribute('aria-pressed', paused);
    try { if (paused) localStorage.setItem('stilla', '1'); else localStorage.removeItem('stilla'); } catch { /* storage is off */ }
    if (!paused) run();
  });
  map.on('move', () => frozen() && draw(0));
  still.addEventListener('change', () => { gusts = []; pauseBtn.hidden = still.matches; if (!frozen()) run(); });
  map.once('idle', run); // not while the map itself is being drawn

  // ---- Cards
  let opener = null;
  function show(title, parts) {
    const head = el('header'), close = el('button');
    close.innerHTML = ICON.down; close.type = 'button'; close.setAttribute('aria-label', T.close);
    close.addEventListener('click', hide);
    head.append(el('h2', '', title), close);
    $('card').replaceChildren(head, ...parts);
    $('card').hidden = false;
    relabel();
  }
  function hide() {
    const inside = $('card').contains(document.activeElement);
    $('card').hidden = true;
    find.clear();
    if (inside) { const back = opener ?? $('find'); (back.offsetParent ? back : $('sheetbtn')).focus(); find.close(); }
    opener = null;
    relabel();
  }
  const ended = (o) => `${f.day(o.until)} ${f.time(o.until)}`;
  function card(p) {
    const { snap } = view();
    const line = el('p', '', `${f.num(p.mw)} MW, ${T.fuel[p.fuel].toLowerCase()}, ${p.zone}${p.twin && p.operator ? `, ${p.operator}` : ''}`);
    const live = liveText(snap.nuclear?.[p.slug], lang);
    const list = el('ul', 'outs');
    for (const o of p.outages ?? []) list.append(el('li', '', `${o.unit}: ${T.outUntil(f.power(o.unavailable), ended(o))}, ${o.planned ? T.planned : T.unplanned}`));
    const more = el('a', 'btn', T.more), near = el('button', 'btn', T.closer), row = el('p', 'pair');
    more.href = href(lang, `/kraftverk/${p.slug}`);
    near.type = 'button';
    near.addEventListener('click', () => go([p.lon, p.lat], 14.5));
    row.append(near, more);
    show(p.name, [line, ...(live ? [el('p', '', live)] : []), p.outages?.length ? list : el('p', 'note', p.outages ? T.noOutage : T.unavailable), row]);
  }
  function cutCard(o) {
    show(o.area ?? T.cuts, [
      el('p', '', `${T.cutCard(o.customers)}, ${o.planned ? T.planned : T.unplanned}`),
      ...(o.until ? [el('p', '', T.cutUntil(ended(o)))] : []),
      ...(o.operator ? [el('p', 'note', o.operator)] : []),
    ]);
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('card').hidden) hide(); });

  const go = (center, zoom) => map[still.matches ? 'jumpTo' : 'flyTo']({ center, zoom, padding: besideCard() });
  const pick = (pt) => {
    const layers = ['cuts', 'plants-cap', 'turbines'].filter((l) => map.getLayer(l));
    const r = phone.matches ? 22 : 12, hits = map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers });
    const gap = (h) => { const q = map.project(h.geometry.coordinates); return Math.hypot(q.x - pt.x, q.y - pt.y); };
    return hits.sort((a, b) => gap(a) - gap(b))[0];
  };
  map.on('click', (e) => { const h = pick(e.point); if (h) ({ cuts: () => cutCard(view().snap.cuts.list[h.properties.i]), turbines: () => turbineCard(h.properties.i), 'plants-cap': () => card(plants[h.properties.i]) })[h.layer.id](); else if (!$('card').hidden) hide(); });
  map.on('mousemove', (e) => { map.getCanvas().style.cursor = pick(e.point) ? 'pointer' : ''; });

  // ---- Controls
  const toggle = (id, run) => $(id).addEventListener('click', (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); run(on); });
  toggle('wind', async () => { wind ??= await get('/api/wind').catch(() => null); if (frozen()) draw(0); });
  toggle('cutsbtn', (on) => { map.setLayoutProperty('cuts', 'visibility', on ? 'visible' : 'none'); if (!on && !$('card').hidden) hide(); });
  let moved = false;
  map.on('dragstart', () => { moved = true; });
  map.on('zoomstart', (e) => { if (e.originalEvent) moved = true; });
  const all = (animate = false) => { moved = false; map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); map.fitBounds(BOUNDS, { padding: padding(), animate: animate && !still.matches }); };
  $('reset').addEventListener('click', () => all(true));

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const find = comboBox($('find'), {
    lang, empty: T.plants.noName, openOnFocus: true,
    search(text) {
      const q = norm(text), name = (p) => norm(p.name);
      return plants.filter((p) => name(p).includes(q)).sort((a, b) => name(b).startsWith(q) - name(a).startsWith(q) || b.mw - a.mw).slice(0, 8)
        .map((p) => ({ value: p, label: p.name, sub: `${T.fuelShort[p.fuel]}, ${f.num(p.mw)} MW, ${p.zone}${p.operator ? `, ${p.operator}` : ''}` }));
    },
    choose(p) {
      moved = true; opener = $('find');
      if (phone.matches && $('controls').classList.contains('open')) $('sheetbtn').click();
      card(p); map.jumpTo({ center: [p.lon, p.lat], zoom: 9, padding: besideCard() });
      $('card').querySelector('button').focus({ preventScroll: true });
    },
  });

  new ResizeObserver(() => { map.resize(); fit(); if (!moved) all(); relabel(); }).observe(wrap);

  // ---- What home.js uses
  return {
    paint() {
      const { snap, past, pay } = view(), s = summary(snap, lang, past ?? Date.now(), past !== null, pay);
      for (const z of Object.keys(ZONES)) {
        const ore = s.prices?.[z] ?? null;
        map.setFeatureState({ source: 'zones', id: z }, { color: priceColor(ore) });
        tag(z, 'zone', ZONE_AT[z], ore === null ? '–' : f.ore(ore), `${ZONES[z]} ${z}`);
      }
      const sections = snap.flows?.sections ?? [], seen = new Set(sections.map((x) => x.from + x.to));
      for (const k of Object.keys(CUT_AT)) if (tags.has(k)) tags.get(k).node.hidden = !seen.has(k);
      for (const x of sections) tag(x.from + x.to, 'cut', CUT_AT[x.from + x.to], `${f.power(x.mw)} ${x.mw >= 0 ? '↓' : '↑'}`, '');
      for (const [c, mw] of Object.entries(snap.flows?.countries ?? {})) tag(c, 'land', COUNTRY_AT[c], T.country[c], mw ? `${f.power(mw)} ${mw > 0 ? T.exportWord : T.importWord}` : T.none);
      for (const p of nuclear) { const n = snap.nuclear?.[p.slug]; tag(p.slug, 'plant', [p.lon, p.lat], shortName(p), n?.mw === undefined ? '' : `${n.measured ? '' : T.about}${f.power(n.mw)}`); }
      map.getSource('plants').setData(plantData());
      map.getSource('cuts').setData(set((snap.cuts?.list ?? []).map((o, i) => ({ type: 'Feature', properties: { i, n: o.customers ?? 1 }, geometry: { type: 'Point', coordinates: [o.lon, o.lat] } }))));
      setStreams(snap);
      if (frozen()) draw(0);
      relabel();
    },
    /** After a control has opened or closed: keep the whole country clear of it. */
    refit() { if (!moved) all(); relabel(); },
    place(p) {
      if (!p) { pin?.marker.remove(); pin = null; return relabel(); }
      if (pin && pin.at[0] === p.lon && pin.at[1] === p.lat) return;
      pin?.marker.remove();
      const node = el('div', 'pin');
      node.innerHTML = '<svg width="28" height="36" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 35C10 28 2 22 2 14a12 12 0 0 1 24 0c0 8-8 14-12 21z" fill="#edf3ee" stroke="#0a1a1f" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#0a1a1f"/></svg>';
      pin = { at: [p.lon, p.lat], marker: new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map) };
      for (const a of ['role', 'tabindex', 'aria-label']) node.removeAttribute(a);
      node.setAttribute('aria-hidden', 'true');
      relabel();
    },
    goTo({ lat, lon }) { moved = true; go([lon, lat], 10.5); },
    open(p) { moved = true; card(p); map.jumpTo({ center: [p.lon, p.lat], zoom: 12, padding: besideCard() }); },
  };
}
