// A town's own page. The server writes it first, and the browser keeps it up to date.
import { TEXT, ZONES, formatters } from './i18n.js';
import { lineChart } from './charts.js';
import { keepFresh } from './fresh.js';
import { ICON, compareDays, hoursHtml, levelHtml } from './parts.js';
import { against, withTax } from './price.js';
import { runBox } from './run.js';
import { dayMean, kmBetween, stretches } from './stretch.js';

/** The parts of the page that change, by the id of the element they go in. */
export function townParts(snap, town, lang, { now = Date.now(), pay = false } = {}) {
  const T = TEXT[lang], P = T.place, M = T.tomorrow, W = T.town, f = formatters(lang), { zone, north, name } = town;
  const today = snap.prices?.zones[zone] ?? [], next = snap.prices?.tomorrow?.[zone] ?? null, rows = [...today, ...(next ?? [])];
  const ore = (v, t = now) => f.ore(pay ? withTax(v, t, north) : v);
  const price = rows.find((r) => r.t <= now && now < r.end), best = stretches(rows, now, 3), mean = dayMean(today);
  const when = (s) => `${f.time(s.from)}–${f.time(s.to)}`, day = (t) => (f.day(t) === f.day(now) ? P.today : P.tomorrow);
  const cell = (label, s) => `<div><dt>${label}</dt><dd>${s ? ore(s.ore, s.from) : '–'}</dd><dd class="note">${s ? when(s) : ''}</dd><dd class="note">${s ? day(s.from) : ''}</dd></div>`;
  const usual = snap.usual?.zones[zone];
  const cuts = snap.cuts?.list.filter((c) => kmBetween(town, c) <= 25), k = cuts && f.num(cuts.reduce((n, c) => n + (c.customers ?? 0), 0));
  let ahead = `<p>${M.wait}</p>`;
  if (next) {
    const [a, b] = [today, next].map((r) => dayMean(pay ? r.map((x) => ({ ...x, ore: withTax(x.ore, x.t, north) })) : r)), way = compareDays(a, b), low = stretches(next, 0, 3)?.low;
    ahead = `<p class="fig">${f.ore(b)}</p><p class="level">${ICON.level[way + 2]}${way ? (way < 0 ? M.down : M.up)(f.ore(Math.abs(b - a))) : M.flat}</p>${low ? `<p class="note">${M.best(f.time(low.from), f.time(low.to))}, ${ore(low.ore, low.from)}</p>` : ''}`;
  }
  return {
    lead: [W.lead(name, zone, ZONES[zone]), price ? W.now(ore(price.ore)) : W.none, mean !== null ? W.avg(ore(mean)) : ''].filter(Boolean).join(' '),
    trio: cell(P.now, price && { ore: price.ore, from: price.t, to: price.end }) + cell(P.cheapest, best?.low) + cell(P.dearest, best?.high),
    level: price && usual !== undefined ? `${levelHtml(against(price.ore, usual), lang)} (${ore(usual)})` : '',
    ahead, tax: `${pay ? P.payNote : T.priceNote}${pay && north ? ` ${P.north}` : ''}`,
    cuts: !cuts ? T.unavailable : !cuts.length ? P.cutsNone : cuts.length === 1 ? P.cutsOne(k) : P.cutsNear(cuts.length, k),
    hours: today.length ? hoursHtml(today, next, lang, north, pay) : `<p>${T.unavailable}</p>`,
  };
}

function start() {
  const lang = document.documentElement.lang, T = TEXT[lang], f = formatters(lang), $ = (id) => document.getElementById(id);
  const town = JSON.parse($('town').textContent), pay = $('pay');
  let snap = JSON.parse($('snap').textContent);
  try { pay.checked = localStorage.getItem('skatt') === '1'; } catch { /* storage is off */ }
  const run = runBox(lang, () => paint());
  $('run').replaceChildren(run.el);
  function paint() {
    const now = Date.now();
    for (const [id, html] of Object.entries(townParts(snap, town, lang, { now, pay: pay.checked }))) {
      const e = $(id);
      if (e.dataset.html !== html) { e.innerHTML = html; e.dataset.html = html; }
    }
    const rows = [...(snap.prices?.zones[town.zone] ?? []), ...(snap.prices?.tomorrow?.[town.zone] ?? [])];
    run.paint(rows, now, town.north);
    if (rows.length > 1) lineChart($('plot'), { lang, step: true, height: 200, xTicks: 6, fmt: (v) => f.ore(v), tickFmt: (v) => f.num(v), label: `${town.name}, ${T.ore}`, end: rows.at(-1).end, x: [rows[0].t, rows.at(-1).end], marker: { t: now }, series: [{ key: town.zone, label: town.zone, color: '#f3c94b', points: rows.map((r) => [r.t, pay.checked ? withTax(r.ore, r.t, town.north) : r.ore]) }] });
    else $('plot').innerHTML = `<p class="wait">${T.unavailable}</p>`;
  }
  pay.addEventListener('change', () => { try { localStorage.setItem('skatt', pay.checked ? '1' : '0'); } catch { /* storage is off */ } paint(); });
  paint();
  setInterval(paint, 60_000);
  keepFresh({ lang, asOf: () => snap.generatedAt, busy: () => !!document.querySelector('.plot :focus, .plot:hover'), onFresh(s) { snap = s; paint(); } });
}
if (globalThis.document?.getElementById('town')) start();
