// "Your area": everything happens in the browser. What is typed is never sent anywhere.
import { TEXT, ZONES, formatters } from './i18n.js';
import { lineChart } from './charts.js';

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

export function setUpPlace({ lang, getSnap, onShow, onMove }) {
  const T = TEXT[lang], P = T.place, f = formatters(lang);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let places = null, chosen = null;
  const store = { get: () => { try { return localStorage.getItem('ort'); } catch { return null; } }, set: (v) => { try { if (v) localStorage.setItem('ort', v); else localStorage.removeItem('ort'); } catch { /* storage is off */ } } };

  async function load() {
    if (places) return places;
    places = await fetch('/places.json').then((r) => r.json());
    $('place-list').replaceChildren(...places.map((p) => { const o = el('option'); o.value = `${p[0]}, ${p[1]}`; return o; }));
    return places;
  }

  function paint() {
    const out = $('place-out');
    if (!chosen) { out.replaceChildren(); onMove(null); return; }
    const [name, , lat, lon, n, border] = chosen, zone = `SE${n}`, snap = getSnap(), now = Date.now();
    const rows = [...(snap.prices?.zones[zone] ?? []), ...(snap.prices?.tomorrow?.[zone] ?? [])];
    const price = rows.find((r) => r.t <= now && now < r.end);
    const parts = [el('p', 'place-name', name), el('p', 'note', `${P.area(zone, ZONES[zone])}${border ? `. ${P.border}` : ''}`)];
    const list = el('ul', 'rows prices');
    const line = (label, value, sub) => { const li = el('li'), s = el('span', '', label); if (sub) s.append(' ', el('small', '', sub)); li.append(s, el('b', '', value)); list.append(li); };
    if (price) line(P.now, f.ore(price.ore));
    const best = stretches(rows, now);
    if (best) {
      const day = (t) => (f.day(t) === f.day(now) ? P.today : P.tomorrow);
      line(P.cheap(day(best.low.from), f.time(best.low.from), f.time(best.low.to)), f.ore(best.low.ore));
      line(P.dear(day(best.high.from), f.time(best.high.from), f.time(best.high.to)), f.ore(best.high.ore));
    }
    parts.push(list);
    const plot = el('div', 'plot');
    const ahead = rows.filter((r) => r.end > now);
    if (ahead.length > 1) parts.push(el('p', 'note', `${P.chart}, ${T.ore}`), plot);
    const cuts = snap.cuts?.list.filter((c) => kmBetween({ lat, lon }, c) <= 25);
    if (cuts) { const k = f.num(cuts.reduce((s, c) => s + (c.customers ?? 0), 0)); parts.push(el('p', '', !cuts.length ? P.cutsNone : cuts.length === 1 ? P.cutsOne(k) : P.cutsNear(cuts.length, k))); }
    const tools = el('p', 'pair'), show = el('button', 'btn', P.map), forget = el('button', 'btn', P.forget);
    show.type = forget.type = 'button';
    show.addEventListener('click', () => onShow({ lat, lon }));
    forget.addEventListener('click', () => { chosen = null; store.set(null); $('place-in').value = ''; paint(); $('place-in').focus(); });
    tools.append(show, forget);
    out.replaceChildren(...parts, tools);
    if (ahead.length > 1) lineChart(plot, { lang, step: true, height: 120, xTicks: 4, fmt: (v) => f.ore(v), tickFmt: (v) => f.num(v), label: P.chart, end: ahead.at(-1).end, x: [ahead[0].t, ahead.at(-1).end], series: [{ key: zone, label: zone, color: '#f3c94b', points: ahead.map((r) => [r.t, r.ore]) }] });
    onMove({ lat, lon, name });
  }

  $('place-in').addEventListener('focus', () => load().catch(() => {}), { once: true });
  $('place-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const hit = findPlace(await load().catch(() => []), $('place-in').value);
    if (!hit) { chosen = null; $('place-out').replaceChildren(el('p', '', P.none)); onMove(null); return; }
    chosen = hit; store.set(`${hit[0]}, ${hit[1]}`); paint();
  });
  const last = store.get();
  if (last) load().then(() => { chosen = findPlace(places, last); if (chosen) { $('place-in').value = last; paint(); } }).catch(() => {});
  return paint;
}
