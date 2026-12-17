// "Your area": everything happens in the browser. What is typed is never sent anywhere.
import { TEXT, ZONES, formatters } from './i18n.js';
import { lineChart } from './charts.js';
import { comboBox } from './combobox.js';
import { levelHtml } from './parts.js';
import { against, withTax } from './price.js';
import { clearLink, readLink, shareButton } from './share.js';

/** Finds a place by name, "name, county" or five-digit postcode. */
export function findPlace(places, text) {
  const q = text.trim().toLowerCase();
  if (!q) return null;
  const digits = q.replace(/\s/g, '');
  if (/^\d{5}$/.test(digits)) {
    const code = Number(digits);
    return places.find((p) => { let v = 0; return p[6].some((d) => (v += d) === code); }) ?? null;
  }
  const full = (p) => `${p[0]}, ${p[1]}`.toLowerCase();
  const most = (list) => list.sort((a, b) => b[6].length - a[6].length)[0];
  return most(places.filter((p) => full(p) === q)) ?? most(places.filter((p) => p[0].toLowerCase() === q)) ?? most(places.filter((p) => p[0].toLowerCase().startsWith(q))) ?? null;
}

const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Up to eight places for the list under the field. Names that start with the text come first, larger places before smaller. */
export function suggestPlaces(places, text) {
  const q = fold(text.trim());
  if (!q) return [];
  if (/^\d{3} ?\d{2}$/.test(q)) { const hit = findPlace(places, q); return hit ? [hit] : []; }
  const at = (p) => { const n = `${fold(p[0])}, ${fold(p[1])}`; return n.startsWith(q) ? 0 : n.includes(` ${q}`) ? 1 : -1; };
  return places.map((p) => [at(p), p]).filter(([k]) => k >= 0).sort((a, b) => a[0] - b[0] || b[1][6].length - a[1][6].length)
    // The source lists a few places twice, once in lower case.
    .filter(([, p], i, all) => all.findIndex(([, o]) => `${o[0]},${o[1]}`.toLowerCase() === `${p[0]},${p[1]}`.toLowerCase()) === i).slice(0, 8).map(([, p]) => p);
}

/** The cheapest and dearest unbroken stretch of `hours` from `now` on. */
export function stretches(rows, now, hours = 3) {
  const ahead = rows.filter((r) => r.end > now);
  const need = hours * 3_600_000;
  let low = null, high = null;
  for (let i = 0; i < ahead.length; i++) {
    let sum = 0, time = 0, j = i;
    while (j < ahead.length && time < need && (j === i || ahead[j].t === ahead[j - 1].end)) { const d = ahead[j].end - ahead[j].t; sum += ahead[j].ore * d; time += d; j++; }
    if (time < need) break;
    const s = { from: ahead[i].t, to: ahead[j - 1].end, ore: sum / time };
    if (!low || s.ore < low.ore) low = s;
    if (!high || s.ore > high.ore) high = s;
  }
  return low && { low, high };
}

export const kmBetween = (a, b) => Math.hypot((a.lon - b.lon) * 111.3 * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * 111.3);

/**
 * The place block. `view()` returns { snap, now, past, pay }: the figures on screen, the moment they
 * describe, whether that is in the past, and whether to add tax.
 */
export function setUpPlace({ lang, view, onShow, onMove }) {
  const T = TEXT[lang], P = T.place, f = formatters(lang);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let places = null, chosen = null, opening = false;
  const store = (key) => ({ get: () => { try { return localStorage.getItem(key); } catch { return null; } }, set: (v) => { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* storage is off */ } } });
  const home = store('ort'), length = store('timmar');
  const full = (p) => `${p[0]}, ${p[1]}`;

  async function load() {
    if (!places) {
      const r = await fetch(new URL('../places.json', import.meta.url));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      places = await r.json();
    }
    return places;
  }

  // Made once: figures change every minute, and that must not close a menu or lose focus.
  const out = $('place-out');
  const title = el('h3'), area = el('p', 'note'), grid = el('dl', 'trio'), level = el('p', 'level');
  const cells = ['now', 'low', 'high'].map(() => { const d = el('div'), dt = el('dt'), dd = el('dd'), when = el('dd', 'note'), day = el('dd', 'note'); d.append(dt, dd, when, day); grid.append(d); return { dt, dd, when, day }; });
  const more = el('details'), about = el('summary'), pick = el('label', 'pick', P.run), hours = el('select');
  for (let n = 1; n <= 8; n++) hours.append(new Option(P.hours(n), n));
  hours.value = /^[1-8]$/.test(length.get() ?? '') ? length.get() : 3;
  hours.addEventListener('change', () => { length.set(hours.value); paint(); });
  pick.append(hours);
  const short = el('p', 'note'), plotNote = el('p', 'note'), plot = el('div', 'plot'), tax = el('p', 'note'), cutsLine = el('p');
  const tools = el('p', 'pair'), show = el('button', 'btn', P.map), send = el('button', 'btn', T.share.button), forget = el('button', 'quiet', P.forget);
  for (const b of [show, send, forget]) b.type = 'button';
  show.addEventListener('click', () => onShow({ lat: chosen[2], lon: chosen[3] }));
  shareButton(send, lang, () => ({ ort: full(chosen) }));
  forget.addEventListener('click', () => { chosen = null; home.set(null); clearLink(); box.clear(); paint(); $('place-in').focus(); });
  tools.append(show, send, forget);
  more.append(about, pick, short, plotNote, plot, tax, cutsLine, tools);
  more.open = !matchMedia('(max-width: 860px)').matches;
  more.addEventListener('toggle', () => paint());

  function paint() {
    // Until a remembered place has loaded, its room stays reserved.
    if (opening) return;
    document.documentElement.classList.toggle('has-place', !!chosen);
    if (!chosen) { out.replaceChildren(); onMove(null); return; }
    const { snap, now, past, pay } = view(), [name, , lat, lon, n, border, , north] = chosen, zone = `SE${n}`;
    const ore = (v, at) => f.ore(pay ? withTax(v, at, north) : v);
    const rows = [...(snap.prices?.zones[zone] ?? []), ...(past ? [] : snap.prices?.tomorrow?.[zone] ?? [])];
    const price = rows.find((r) => r.t <= now && now < r.end);
    title.textContent = past ? P.ofPast(name, T.past.at(f.day(now), f.time(now))) : P.of(name);
    area.textContent = `${P.area(zone, ZONES[zone])}${border ? `. ${P.border}` : ''}`;
    // A replayed day is over, so its cheapest and dearest hours are picked from the whole day.
    const len = Number(hours.value), found = stretches(rows, past ? 0 : now, len);
    const day = (t) => (past ? f.day(t) : f.day(t) === f.day(now) ? P.today : P.tomorrow);
    const cell = (c, label, v) => { c.dt.textContent = label; c.dd.textContent = v ? ore(v.ore, v.from) : '–'; c.when.textContent = v ? `${f.time(v.from)}–${f.time(v.to)}` : ''; c.day.textContent = v ? day(v.from) : ''; };
    cell(cells[0], past ? P.then : P.now, price && { ore: price.ore, from: price.t, to: price.end });
    cell(cells[1], P.cheapest, found?.low);
    cell(cells[2], P.dearest, found?.high);
    const average = past ? undefined : snap.usual?.zones[zone];
    if (price && average !== undefined) level.innerHTML = levelHtml(against(price.ore, average), lang);
    else level.textContent = price || !rows.length ? '' : P.noPrice;
    if (price && average !== undefined) level.append(` (${ore(average, now)})`);
    about.textContent = P.about(name);
    short.textContent = found ? '' : rows.length ? P.short(len) : T.unavailable;
    tax.textContent = pay ? `${P.payNote}${north ? ` ${P.north}` : ''}` : T.priceNote.replace(/\.$/, '');
    const cuts = snap.cuts?.list.filter((c) => kmBetween({ lat, lon }, c) <= 25);
    const k = cuts && f.num(cuts.reduce((s, c) => s + (c.customers ?? 0), 0));
    cutsLine.textContent = !cuts ? (past ? `${T.cuts}: ${T.past.notSaved.toLowerCase()}` : T.unavailable) : !cuts.length ? P.cutsNone : cuts.length === 1 ? P.cutsOne(k) : P.cutsNear(cuts.length, k);
    const line = past ? rows : rows.filter((r) => r.end > now);
    plot.hidden = plotNote.hidden = line.length < 2;
    plotNote.textContent = `${past ? f.day(now) : P.chart}, ${T.ore}`;
    if (!out.contains(more)) out.replaceChildren(title, area, grid, level, more);
    if (line.length > 1 && more.open) lineChart(plot, { lang, step: true, height: 120, xTicks: 4, fmt: (v) => f.ore(v), tickFmt: (v) => f.num(v), label: P.chart, end: line.at(-1).end, x: [line[0].t, line.at(-1).end], marker: past && { t: now }, series: [{ key: zone, label: zone, color: '#f3c94b', points: line.map((r) => [r.t, pay ? withTax(r.ore, r.t, north) : r.ore]) }] });
    onMove({ lat, lon, name });
  }

  /** Shows a place. One from a shared link is not remembered. */
  function choose(p, remember = true) {
    chosen = p;
    $('place-in').value = full(p);
    if (remember) { home.set(full(p)); clearLink(); }
    paint();
  }
  // The answer must be seen without scrolling for it.
  const reveal = () => { const r = grid.getBoundingClientRect(); if (r.bottom + 24 > innerHeight || r.top < 96) title.scrollIntoView({ block: 'start' }); };
  const box = comboBox($('place-in'), {
    lang, empty: P.none,
    search: async (text) => suggestPlaces(await load(), text).map((p) => ({ value: p, label: p[0], sub: `${p[1]}, SE${p[4]}` })),
    choose: (p) => { choose(p); reveal(); },
  });
  $('place-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('place-in').value;
    if (!text.trim()) return $('place-in').focus();
    const list = await load().catch(() => null), hit = list && (findPlace(list, text) ?? suggestPlaces(list, text)[0]);
    // No match, or no list: the open list under the field says which, and offers a new try.
    if (!hit) { $('place-in').focus(); $('place-in').dispatchEvent(new Event('input')); return; }
    box.close(); choose(hit); reveal();
  });
  const open = (text) => {
    opening = !chosen;
    return load().then((list) => {
      opening = false;
      const hit = findPlace(list, text);
      if (hit) choose(hit, false); else { home.set(null); paint(); }
    }).catch(() => { opening = false; paint(); });
  };
  const first = readLink(location.hash).place ?? home.get();
  if (first) open(first);
  return { paint, open };
}
