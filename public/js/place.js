// "Your area": everything happens in the browser. What is typed is never sent anywhere.
import { TEXT, ZONES, formatters } from './i18n.js';
import { lineChart } from './charts.js';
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
  return places.find((p) => full(p) === q) ?? most(places.filter((p) => p[0].toLowerCase() === q)) ?? most(places.filter((p) => p[0].toLowerCase().startsWith(q))) ?? null;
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

export function setUpPlace({ lang, getSnap, paid, onShow, onMove }) {
  const T = TEXT[lang], P = T.place, f = formatters(lang);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let places = null, chosen = null;
  const store = (key) => ({ get: () => { try { return localStorage.getItem(key); } catch { return null; } }, set: (v) => { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* storage is off */ } } });
  const home = store('ort'), length = store('timmar');

  async function load() {
    if (places) return places;
    places = await fetch(new URL('../places.json', import.meta.url)).then((r) => r.json());
    $('place-list').replaceChildren(...places.map((p) => { const o = el('option'); o.value = `${p[0]}, ${p[1]}`; return o; }));
    return places;
  }

  // Controls are made once: figures change every minute, and that must not close a menu or lose focus.
  const head = el('div'), now = el('ul', 'rows prices'), usual = el('p', 'note'), best = el('ul', 'rows prices'), tax = el('p', 'note');
  const pick = el('label', 'pick', P.run), hours = el('select');
  for (let n = 1; n <= 8; n++) hours.append(new Option(P.hours(n), n));
  hours.value = /^[1-8]$/.test(length.get() ?? '') ? length.get() : 3;
  hours.addEventListener('change', () => { length.set(hours.value); paint(); });
  pick.append(hours);
  const more = el('details'), plot = el('div', 'plot'), plotNote = el('p', 'note'), cutsLine = el('p');
  more.append(el('summary', '', P.more), plotNote, plot, cutsLine);
  more.open = !matchMedia('(max-width: 860px)').matches;
  more.addEventListener('toggle', () => paint());
  const tools = el('p', 'pair'), show = el('button', 'btn', P.map), send = el('button', 'btn', T.share.button), forget = el('button', 'quiet', P.forget);
  for (const b of [show, send, forget]) b.type = 'button';
  show.addEventListener('click', () => onShow({ lat: chosen[2], lon: chosen[3] }));
  shareButton(send, lang, () => ({ ort: `${chosen[0]}, ${chosen[1]}` }));
  forget.addEventListener('click', () => { chosen = null; home.set(null); clearLink(); $('place-in').value = ''; paint(); $('place-in').focus(); });
  tools.append(show, send, forget);
  const body = [head, now, usual, pick, best, tax, more, tools];

  function paint() {
    const out = $('place-out');
    if (!chosen) { out.replaceChildren(); onMove(null); return; }
    const [name, , lat, lon, n, border, , north] = chosen, zone = `SE${n}`, snap = getSnap(), t = Date.now(), pay = paid();
    const ore = (v, at) => (pay ? withTax(v, at, north) : v);
    const rows = [...(snap.prices?.zones[zone] ?? []), ...(snap.prices?.tomorrow?.[zone] ?? [])];
    const price = rows.find((r) => r.t <= t && t < r.end);
    head.replaceChildren(el('p', 'place-name', name), el('p', 'note', `${P.area(zone, ZONES[zone])}${border ? `. ${P.border}` : ''}`));
    const line = (label, value) => { const li = el('li'); li.append(el('span', '', label), el('b', '', value)); return li; };
    now.replaceChildren(...(price ? [line(P.now, f.ore(ore(price.ore, t)))] : []));
    const average = snap.usual?.zones[zone];
    usual.textContent = price && average !== undefined ? P.usual(T.usual[against(price.ore, average) + 2], f.ore(ore(average, t)), snap.usual.days) : '';
    const len = Number(hours.value), found = stretches(rows, t, len);
    const day = (x) => (f.day(x) === f.day(t) ? P.today : P.tomorrow);
    best.replaceChildren(...(found
      ? [line(P.cheap(day(found.low.from), f.time(found.low.from), f.time(found.low.to)), f.ore(ore(found.low.ore, found.low.from))), line(P.dear(day(found.high.from), f.time(found.high.from), f.time(found.high.to)), f.ore(ore(found.high.ore, found.high.from)))]
      : [el('li', 'note', rows.length ? P.short(len) : T.unavailable)]));
    tax.textContent = pay ? `${P.payNote}${north ? ` ${P.north}` : ''}` : T.priceNote.replace(/\.$/, '');
    const cuts = snap.cuts?.list.filter((c) => kmBetween({ lat, lon }, c) <= 25);
    const k = cuts && f.num(cuts.reduce((s, c) => s + (c.customers ?? 0), 0));
    cutsLine.textContent = !cuts ? T.unavailable : !cuts.length ? P.cutsNone : cuts.length === 1 ? P.cutsOne(k) : P.cutsNear(cuts.length, k);
    const ahead = rows.filter((r) => r.end > t);
    plot.hidden = plotNote.hidden = ahead.length < 2;
    plotNote.textContent = `${P.chart}, ${T.ore}`;
    if (!out.contains(tools)) out.replaceChildren(...body);
    if (ahead.length > 1 && more.open) lineChart(plot, { lang, step: true, height: 120, xTicks: 4, fmt: (v) => f.ore(v), tickFmt: (v) => f.num(v), label: P.chart, end: ahead.at(-1).end, x: [ahead[0].t, ahead.at(-1).end], series: [{ key: zone, label: zone, color: '#f3c94b', points: ahead.map((r) => [r.t, ore(r.ore, r.t)]) }] });
    onMove({ lat, lon, name });
  }

  $('place-in').addEventListener('focus', () => load().catch(() => {}), { once: true });
  $('place-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const hit = findPlace(await load().catch(() => []), $('place-in').value);
    clearLink();
    if (!hit) { chosen = null; $('place-out').replaceChildren(el('p', '', P.none)); onMove(null); return; }
    chosen = hit; home.set(`${hit[0]}, ${hit[1]}`); paint();
  });
  /** Shows a place without remembering it, for links from someone else. */
  const open = (text) => load().then(() => { const hit = findPlace(places, text); if (hit) { chosen = hit; $('place-in').value = `${hit[0]}, ${hit[1]}`; paint(); } }).catch(() => {});
  const first = readLink(location.hash).place ?? home.get();
  if (first) open(first);
  return { paint, open };
}
