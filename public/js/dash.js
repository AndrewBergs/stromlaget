import { COLORS, FUELS, TEXT, ZONES, formatters } from './i18n.js';
import { divergingBars, lineChart, niceTicks, stackedBars, table } from './charts.js';
import { keepFresh } from './fresh.js';

const lang = document.documentElement.lang;
const T = TEXT[lang], D = T.dash, f = formatters(lang);
const data = (id) => JSON.parse(document.getElementById(id).textContent);
const part = (id) => { const s = document.getElementById(id); return { plot: s.querySelector('.plot'), tbl: s.querySelector('.tbl') }; };
const missing = (id) => { part(id).plot.textContent = `${T.unavailable}.`; document.querySelector(`#${id} details`).hidden = true; };
const gw = (v) => `${f.num(v, 1)} GW`;

function draw(snap, freq) {
  const now = Date.now(), rows = snap.production;
  if (rows?.length > 1) {
    const s = part('c-supply');
    // Steadiest source at the bottom, so the others are read against a level base.
    const order = ['nuclear', 'water', 'wind', 'other'];
    lineChart(s.plot, { lang, stacked: true, legend: true, height: 300, fmt: gw, tickFmt: (v) => f.num(v), series: order.map((k) => ({ key: k, label: T.fuel[k], color: COLORS[k], points: rows.map((r) => [r.t, r[k] / 1000]) })) });
    table(s.tbl, [D.time, ...FUELS.map((k) => `${T.fuelShort[k]}, MW`)], rows.toReversed().map((r) => [f.time(r.t), ...FUELS.map((k) => f.num(r[k]))]));

    const n = part('c-net'), net = rows.map((r) => [r.t, r.netExport === null ? null : r.netExport / 1000]);
    lineChart(n.plot, { lang, zero: true, fmt: gw, tickFmt: (v) => f.num(v), series: [{ key: 'net', label: D.net, color: '#f3c94b', points: net }] });
    table(n.tbl, [D.time, `${D.net}, MW`, `${D.used}, MW`], rows.toReversed().map((r) => [f.time(r.t), r.netExport === null ? '–' : f.num(r.netExport), r.use === null ? '–' : f.num(r.use)]));
  } else { missing('c-supply'); missing('c-net'); }

  if (snap.prices) {
    const p = part('c-price'), z = snap.prices.zones, vals = Object.values(z).flat().map((r) => r.ore);
    const ticks = niceTicks(Math.min(0, ...vals), Math.max(...vals), 3);
    const multi = document.createElement('div'); multi.className = 'multi';
    p.plot.replaceChildren(multi);
    for (const [id, list] of Object.entries(z)) {
      const cell = document.createElement('div'), h = document.createElement('h4'), v = document.createElement('span'), c = document.createElement('div');
      h.append(`${ZONES[id]} ${id}`);
      v.textContent = f.ore(list.find((r) => r.t <= now && now < r.end)?.ore ?? list.at(-1).ore);
      h.append(v); cell.append(h, c); multi.append(cell);
      lineChart(c, { lang, step: true, height: 180, xTicks: 3, ticks, y: [ticks[0], ticks.at(-1)], x: [list[0].t, list.at(-1).end], end: list.at(-1).end, marker: { t: now }, fmt: (q) => `${f.num(q)} öre`, tickFmt: (q) => f.num(q), series: [{ key: id, label: `${ZONES[id]} ${id}`, color: '#f3c94b', points: list.map((r) => [r.t, r.ore]) }] });
    }
    table(p.tbl, [D.time, ...Object.keys(z)], z.SE1.map((r, i) => [f.time(r.t), ...Object.values(z).map((l) => f.num(l[i].ore, 1))]));
  } else missing('c-price');

  if (areas) {
    const a = part('c-areas'), keys = ['nuclear', 'water', 'wind', 'other'];
    const list = Object.entries(areas.zones).map(([z, v]) => ({ label: `${ZONES[z]} ${z}`, ...v, total: keys.reduce((n, k) => n + v[k], 0) }));
    stackedBars(a.plot, list, { keys, colors: COLORS, names: T.fuel, fmt: (v) => `${f.num(v / 1000, 1)} GWh` });
    table(a.tbl, [T.area, ...keys.map((k) => `${T.fuelShort[k]}, MWh`), `${T.total}, MWh`], list.map((r) => [r.label, ...keys.map((k) => f.num(r[k])), f.num(r.total)]));
  } else missing('c-areas');

  if (freq?.length > 1) {
    const q = part('c-freq'), v = freq.map((r) => r[1]);
    const lo = Math.min(49.88, ...v), hi = Math.max(50.12, ...v);
    lineChart(q.plot, { lang, band: [49.9, 50.1], y: [lo, hi], ticks: [49.9, 50, 50.1], fmt: (x) => `${f.num(x, 3)} Hz`, tickFmt: (x) => f.num(x, 1), series: [{ key: 'hz', label: T.frequency, color: '#edf3ee', points: freq }] });
    table(q.tbl, [D.time, 'Hz'], freq.filter((_, i) => i % 6 === 0).toReversed().map((r) => [f.time(r[0]), f.num(r[1], 3)]));
  } else missing('c-freq');

  if (snap.carbon?.length > 1) {
    const c = part('c-carbon'), first = snap.carbon.find((r) => r.forecast);
    const top = niceTicks(0, Math.max(...snap.carbon.map((r) => r.g)), 4);
    lineChart(c.plot, { lang, height: 200, ticks: top, y: [0, top.at(-1)], marker: first && { t: first.t }, fmt: (v) => `${f.num(v, 1)} g`, tickFmt: (v) => f.num(v), series: [{ key: 'co2', label: T.carbon, color: '#edf3ee', points: snap.carbon.map((r) => [r.t, r.g]) }] });
    table(c.tbl, [D.time, 'g/kWh', D.kind], snap.carbon.map((r) => [f.time(r.t), f.num(r.g, 1), r.forecast ? D.fc : D.real]));
  } else missing('c-carbon');

  if (snap.flows) {
    const c = part('c-cables');
    const list = [...snap.flows.links].sort((a, b) => b.export - a.export).map((l) => ({ label: `${l.zone}–${l.area}`, value: l.export, country: T.country[l.country] }));
    divergingBars(c.plot, list, { fmt: (v) => f.num(v), left: `← ${T.importWord}`, right: `${T.exportWord} →` });
    table(c.tbl, [D.link, D.direction, 'MW'], list.map((l) => [`${l.label} (${l.country})`, l.value === 0 ? T.none : l.value > 0 ? T.exportWord : T.importWord, f.num(Math.abs(l.value))]));
  } else missing('c-cables');
}

const areas = data('areas');
let snap = data('snap'), freq = data('freq');
draw(snap, freq);
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
setInterval(async () => {
  if (document.hidden || document.querySelector('.plot :focus, .plot:hover')) return;
  try { [snap, freq] = await Promise.all([get('/api/snapshot'), get('/api/frequency')]); draw(snap, freq); } catch { /* keep the last drawing */ }
}, 60_000);
addEventListener('resize', () => snap.flows && draw(snap, freq));
// The tiles are drawn by the server, so an old copy is loaded again as soon as the server answers.
keepFresh({ lang, asOf: snap.generatedAt, onFresh: () => { location.reload(); return new Promise(() => {}); } });
