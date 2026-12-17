// Builds public/geo.json and data/plants.json from raw downloads.
// Usage: node tools/build-geo.mjs <dir with SE1..4.json, ne.json, lakes.json, lines.json, plants.json>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('Pass the directory holding the raw geo files');
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const round = (n) => Math.round(n * 1e4) / 1e4;
const BBOX = [-2, 51.5, 36, 72.5];

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const k = Math.cos((ay * Math.PI) / 180);
    const dx = (bx - ax) * k, dy = by - ay, len2 = dx * dx + dy * dy;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = (pts[i][0] - ax) * k, py = pts[i][1] - ay;
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
// A closed ring has equal ends, so split it at its far point before simplifying.
function ringSimplify(ring, tol) {
  const pts = ring.map(([x, y]) => [x, y]);
  let far = 0, best = -1;
  pts.forEach(([x, y], i) => { const d = Math.hypot(x - pts[0][0], y - pts[0][1]); if (d > best) { best = d; far = i; } });
  return [...simplify(pts.slice(0, far + 1), tol), ...simplify(pts.slice(far), tol).slice(1)].map((p) => p.map(round));
}
const size = (ring) => {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
};
function slim(geometry, tol, minSize) {
  const coordinates = polys(geometry)
    .filter((p) => size(p[0]) > minSize)
    .map((p) => p.map((r) => ringSimplify(r, tol)).filter((r) => r.length > 3));
  return { type: 'MultiPolygon', coordinates: coordinates.filter((p) => p.length) };
}
const overlaps = (g) => polys(g).some((p) => p[0].some(([x, y]) => x > BBOX[0] && x < BBOX[2] && y > BBOX[1] && y < BBOX[3]));
const fc = (features) => ({ type: 'FeatureCollection', features });

const rawZones = [1, 2, 3, 4].map((n) => ({ id: `SE${n}`, geometry: read(`SE${n}.json`).features[0].geometry }));
const inRing = ([x, y], r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const zoneOf = (p) => rawZones.find((z) => polys(z.geometry).some((poly) => inRing(p, poly[0])))?.id ?? null;

// Coastal and offshore plants can sit just outside the zone outline: use the nearest zone.
const nearestZone = (p) => {
  let best = null, min = Infinity;
  for (const z of rawZones) for (const poly of polys(z.geometry)) for (const q of poly[0]) {
    const d = Math.hypot((q[0] - p[0]) * Math.cos((p[1] * Math.PI) / 180), q[1] - p[1]);
    if (d < min) { min = d; best = z.id; }
  }
  return best;
};

const zones = fc(rawZones.map((z) => ({ type: 'Feature', properties: { id: z.id }, geometry: slim(z.geometry, 0.008, 0.002) })));
const land = fc(read('ne.json').features
  .filter((f) => f.properties.ADM0_A3 !== 'SWE' && overlaps(f.geometry))
  .map((f) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polys(f.geometry).filter((p) => overlaps({ type: 'Polygon', coordinates: p })).map((p) => p.map((r) => r.map((q) => q.map(round)))) } })));
const lakes = fc(read('lakes.json').features
  .filter((f) => polys(f.geometry).some((p) => p[0].some(([x, y]) => x > 4 && x < 32 && y > 54 && y < 70)))
  .map((f) => ({ type: 'Feature', properties: {}, geometry: f.geometry })));

// Power lines: join ways end to end so a line crossing a zone border is one path.
const key = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
const ways = read('lines.json').elements
  .filter((e) => e.geometry)
  .map((e) => ({ kv: /4\d{5}|38\d{4}/.test(e.tags.voltage) ? 400 : 220, pts: e.geometry.map((g) => [g.lon, g.lat]) }));
const ends = new Map();
ways.forEach((w, i) => [w.pts[0], w.pts.at(-1)].forEach((p) => { const k = key(p); ends.set(k, [...(ends.get(k) ?? []), i]); }));
const used = new Set();
const chains = [];
ways.forEach((w, i) => {
  if (used.has(i)) return;
  used.add(i);
  let pts = [...w.pts];
  for (const side of ['tail', 'head']) {
    for (;;) {
      const k = key(side === 'tail' ? pts.at(-1) : pts[0]);
      const next = (ends.get(k) ?? []).find((j) => !used.has(j) && ways[j].kv === w.kv);
      if (next === undefined) break;
      used.add(next);
      let q = ways[next].pts;
      if (side === 'tail') { if (key(q[0]) !== k) q = [...q].reverse(); pts = pts.concat(q.slice(1)); }
      else { if (key(q.at(-1)) !== k) q = [...q].reverse(); pts = q.slice(0, -1).concat(pts); }
    }
  }
  chains.push({ kv: w.kv, pts });
});
const lines = fc(chains.map((c) => ({ type: 'Feature', properties: { kv: c.kv }, geometry: { type: 'LineString', coordinates: simplify(c.pts, 0.003).map((p) => p.map(round)) } })));

// The same lines to within a couple of metres, for when the map is zoomed in.
const fine = (n) => Math.round(n * 1e5) / 1e5;
fs.writeFileSync('public/lines.json', JSON.stringify(fc(chains.map((c) => ({ type: 'Feature', properties: { kv: c.kv }, geometry: { type: 'LineString', coordinates: simplify(c.pts, 0.00002).map((p) => p.map(fine)) } })))));

const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.3 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111.3);
const REACH = 110;
const sections = [];
for (const [a, b] of [['SE1', 'SE2'], ['SE2', 'SE3'], ['SE3', 'SE4']]) {
  for (const c of chains) {
    const pts = simplify(c.pts, 0.004);
    const zs = pts.map(zoneOf);
    const cut = pts.findIndex((_, i) => i && ((zs[i - 1] === a && zs[i] === b) || (zs[i - 1] === b && zs[i] === a)));
    if (cut < 0) continue;
    let s = cut, e = cut, d = 0;
    while (s > 0 && d < REACH) { d += km(pts[s], pts[s - 1]); s--; }
    d = 0;
    while (e < pts.length - 1 && d < REACH) { d += km(pts[e], pts[e + 1]); e++; }
    let path = pts.slice(s, e + 1).map((p) => p.map(round));
    if (zs[cut - 1] === b) path.reverse();
    sections.push({ from: a, to: b, path });
  }
}

// Plants of 30 MW and up.
const FUEL = { hydro: 'water', wind: 'wind', nuclear: 'nuclear' };
const mw = (s) => { const m = /^([\d.,]+)\s*(GW|MW|kW)/.exec(s ?? ''); return m ? Number(m[1].replace(',', '.')) * { GW: 1000, MW: 1, kW: 0.001 }[m[2]] : 0; };
const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// OpenStreetMap writes the word for the plant with and without a capital. Swedish has none inside a name.
const tidy = (name) => name.replace(/(?<=\S )(Kärnkraft|Vindkraft|Kraft)(?=\p{L})/gu, (w) => w.toLowerCase()).replace('kraftstaton', 'kraftstation');
const seen = new Set();
const plants = read('plants.json').elements
  .map((e) => ({ name: e.tags.name, mw: Math.round(mw(e.tags['plant:output:electricity'])), source: e.tags['plant:source'] ?? '', operator: e.tags.operator ?? null, lon: round(e.center?.lon ?? e.lon), lat: round(e.center?.lat ?? e.lat) }))
  .filter((p) => p.name && p.mw >= 30)
  .sort((a, b) => b.mw - a.mw)
  .map((p) => {
    let slug = slugify(p.name);
    while (seen.has(slug)) slug += '-2';
    seen.add(slug);
    return { slug, ...p, name: tidy(p.name), fuel: FUEL[p.source] ?? (p.source === 'solar' ? 'solar' : 'other'), zone: zoneOf([p.lon, p.lat]) ?? nearestZone([p.lon, p.lat]) };
  });

// Single wind turbines. Text that repeats is stored once.
const words = [], wordIds = new Map();
const word = (s) => { if (!s) return -1; if (!wordIds.has(s)) { wordIds.set(s, words.length); words.push(s); } return wordIds.get(s); };
const num = (s) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
const turbines = read('turbines.json').elements.filter((e) => e.lon != null && !/^(no|disused)$/.test(e.tags.power ?? '')).map((e) => {
  const t = e.tags, model = [t.manufacturer, t.model].filter(Boolean);
  return [fine(e.lon), fine(e.lat), Math.round(mw(t['generator:output:electricity']) * 100) / 100 || null, num(t.height), num((t.start_date ?? '').slice(0, 4)),
    word(model.length === 2 && model[1].startsWith(model[0]) ? model[1] : model.join(' ')), word(t.operator)];
});
fs.writeFileSync('public/turbines.json', JSON.stringify({ words, turbines }));

// Places and postcodes, each placed in a price area with the exact borders.
// Homes here pay less energy tax: lagen (1994:1776) om skatt på energi, 11 kap. 4 §. GeoNames says Malung.
const NORTH_COUNTIES = ['Norrbotten', 'Västerbotten', 'Jämtland'];
const NORTH_TOWNS = ['Sollefteå', 'Ånge', 'Örnsköldsvik', 'Ljusdal', 'Malung', 'Malung-Sälen', 'Mora', 'Orsa', 'Älvdalen', 'Torsby'];
const lowerTax = (county, town) => NORTH_COUNTIES.includes(county) || NORTH_TOWNS.includes(town);
const groups = new Map();
for (const line of fs.readFileSync(path.join(dir, 'postcodes.txt'), 'utf8').split('\n')) {
  const c = line.split('\t');
  if (c.length < 11) continue;
  const key = `${c[2]}|${c[3]}`;
  groups.set(key, [...(groups.get(key) ?? []), { code: Number(c[1].replace(/\s/g, '')), low: lowerTax(c[3], c[5]), lat: Number(c[9]), lon: Number(c[10]) }]);
}
const places = [...groups].map(([k, list]) => {
  const [name, county] = k.split('|');
  const mid = (f) => list.map((p) => p[f]).sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const lat = mid('lat'), lon = mid('lon');
  const zone = (p) => zoneOf(p) ?? nearestZone(p);
  const own = zone([lon, lat]);
  // Near a border if anywhere within about 15 km lies in another area.
  const border = [[0.27, 0], [-0.27, 0], [0, 0.135], [0, -0.135]].some(([x, y]) => { const z = zoneOf([lon + x, lat + y]); return z && z !== own; });
  return [name, county, Math.round(lat * 1e3) / 1e3, Math.round(lon * 1e3) / 1e3, Number(own[2]), border ? 1 : 0, list.map((p) => p.code).sort((a, b) => a - b).map((v, i, a) => (i ? v - a[i - 1] : v)), list.filter((p) => p.low).length * 2 > list.length ? 1 : 0];
}).sort((a, b) => a[0].localeCompare(b[0], 'sv'));
fs.writeFileSync('public/places.json', JSON.stringify(places));
console.log({ turbines: turbines.length, withMW: turbines.filter((t) => t[2]).length, GW: Math.round(turbines.reduce((n, t) => n + (t[2] ?? 0), 0) / 100) / 10, places: places.length, nearBorder: places.filter((p) => p[5]).length });

fs.writeFileSync('public/geo.json', JSON.stringify({ zones, land, lakes, lines, sections }));
fs.writeFileSync('data/plants.json', JSON.stringify(plants, null, 1));
console.log({ zones: zones.features.length, land: land.features.length, lines: lines.features.length, plants: plants.length, noZone: plants.filter((p) => !p.zone).map((p) => p.name), geoKB: Math.round(fs.statSync('public/geo.json').size / 1024) });
console.log('sections', ['SE1SE2', 'SE2SE3', 'SE3SE4'].map((k) => `${k}:${sections.filter((s) => s.from + s.to === k).length}`).join(' '));
