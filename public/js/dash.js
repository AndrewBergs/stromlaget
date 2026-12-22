import { COLORS, FUELS, TEXT, ZONES, formatters, summary } from './i18n.js';
import { divergingBars, lineChart, niceTicks, stackedBars, table } from './charts.js';
import { keepFresh } from './fresh.js';
import { kpis, readings, refreshAges, tomorrowHtml } from './parts.js';
import { NORTH_ZONES, withTax } from './price.js';

const lang = document.documentElement.lang;
const T = TEXT[lang], D = T.dash, f = formatters(lang);
const data = (id) => JSON.parse(document.getElementById(id).textContent);
const part = (id) => { const s = document.getElementById(id); return { plot: s.querySelector('.plot'), tbl: s.querySelector('.tbl') }; };
const pay = document.getElementById('pay');
try { pay.checked = localStorage.getItem('skatt') === '1'; } catch { /* storage is off */ }
/** No figures from this source: say so, and offer a new try. */
function missing(id) {
  const box = part(id).plot, text = document.createElement('p'), again = document.createElement('button');
  text.textContent = T.unavailable; again.type = 'button'; again.className = 'btn'; again.textContent = T.retry;
  again.addEventListener('click', () => location.reload());
  text.className = 'wait'; text.append(again);
  box.replaceChildren(text);
  document.querySelector(`#${id} details`).hidden = true;
}
const found = (id) => { document.querySelector(`#${id} details`).hidden = false; };
const gw = (v) => `${f.num(v, 1)} GW`;

function draw(snap, freq) {
  const now = Date.now(), rows = snap.production, s0 = summary(snap, lang, now, false, pay.checked);
  for (const s of document.querySelectorAll('.chart:has(details)')) found(s.id);
  document.getElementById('tomorrow').innerHTML = tomorrowHtml(snap, lang, { now, pay: pay.checked });
  document.getElementById('kpis').innerHTML = kpis(snap, lang, now);
  document.getElementById('lead').textContent = [s0.detail, s0.gap].filter(Boolean).join(' ');
  document.getElementById('price-note').textContent = pay.checked ? T.payNote : T.priceNote;
  refreshAges(readings(snap, freq), lang);
  if (rows?.length > 1) {
    const s = part('c-supply');
    // Steadiest source at the bottom, so the others are read against a level base.
    const order = ['nuclear', 'water', 'wind', 'other'];
    lineChart(s.plot, { lang, stacked: true, legend: true, height: 300, fmt: gw, tickFmt: (v) => f.num(v), series: order.map((k) => ({ key: k, label: T.fuel[k], color: COLORS[k], points: rows.map((r) => [r.t, r[k] / 1000]) })) });
    table(s.tbl, [D.time, ...FUELS.map((k) => `${T.fuelShort[k]}, MW`)], rows.toReversed().map((r) => [f.time(r.t), ...FUELS.map((k) => f.num(r[k]))]));

    const n = part('c-net'), net = rows.map((r) => [r.t, r.netExport === null ? null : r.netExport / 1000]);
    lineChart(n.plot, { lang, zero: true, fmt: gw, tickFmt: (v) => f.num(v, Number.isInteger(v) ? 0 : 1), series: [{ key: 'net', label: D.net, color: '#edf3ee', points: net }] });
    table(n.tbl, [D.time, `${D.net}, MW`, `${D.used}, MW`], rows.toReversed().map((r) => [f.time(r.t), r.netExport === null ? '–' : f.num(r.netExport), r.use === null ? '–' : f.num(r.use)]));
  } else { missing('c-supply'); missing('c-net'); }

  if (snap.prices) {
    const p = part('c-price'), z = pay.checked ? Object.fromEntries(Object.entries(snap.prices.zones).map(([id, l]) => [id, l.map((r) => ({ ...r, ore: withTax(r.ore, r.t, NORTH_ZONES.has(id)) }))])) : snap.prices.zones, vals = Object.values(z).flat().map((r) => r.ore);
    const ticks = niceTicks(Math.min(0, ...vals), Math.max(...vals), 3);
    const multi = document.createElement('div'); multi.className = 'multi';
    p.plot.replaceChildren(multi);
    for (const [id, list] of Object.entries(z)) {
      const cell = document.createElement('div'), h = document.createElement('h3'), v = document.createElement('span'), c = document.createElement('div');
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
    const lo = Math.min(49.9, ...v), hi = Math.max(50.1, ...v);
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
keepFresh({
  lang, asOf: () => snap.generatedAt,
  // Someone reading a value under the pointer keeps it until they let go.
  busy: () => !!document.querySelector('.plot :focus, .plot:hover'),
  async onFresh(next) {
    const hz = await fetch('/api/frequency').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    snap = next; freq = hz ?? freq;
    draw(snap, freq);
  },
});
setInterval(() => refreshAges(readings(snap, freq), lang), 30_000);
pay.addEventListener('change', () => {
  try { localStorage.setItem('skatt', pay.checked ? '1' : '0'); } catch { /* storage is off */ }
  draw(snap, freq);
});
