// "What does it cost to run it?": the cheapest time for a car, a wash or a sauna, in kronor.
// The choice is kept in the visitor's own browser and nowhere else.
import { TEXT, formatters } from './i18n.js';
import { withTax } from './price.js';
import { stretches } from './stretch.js';

/** Typical use. A visitor can change both figures. */
export const RUNS = { dish: { kwh: 1, hours: 3 }, wash: { kwh: 1, hours: 2 }, dry: { kwh: 2, hours: 3 }, car: { kwh: 20, hours: 2 }, sauna: { kwh: 8, hours: 2 } };

/** What a run costs now and at the cheapest time ahead, in kronor with energy tax and VAT. Null when prices run out. */
export function runCost(rows, now, { kwh, hours }, north) {
  const best = stretches(rows, now, hours)?.low;
  if (!best) return null;
  const until = rows.filter((r) => r.end > now)[0].t + hours * 3_600_000 + 1;
  const first = stretches(rows.filter((r) => r.t < until), now, hours).low;
  const kr = (s) => (withTax(s.ore, s.from, north) * kwh) / 100;
  // A gain of a few öre is not worth waiting for.
  const wait = best.from !== first.from && kr(first) - kr(best) >= 0.05;
  return { now: kr(first), best: kr(best), from: best.from, to: best.to, wait };
}

const KEY = 'kor';
function saved() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (RUNS[v?.what] && v.kwh > 0 && v.kwh <= 200 && v.hours >= 0.25 && v.hours <= 12) return v;
  } catch { /* nothing saved, or storage is off */ }
  return { what: 'dish', ...RUNS.dish };
}

/** The controls and the answer. `changed()` runs when the visitor picks something else. */
export function runBox(lang, changed) {
  const T = TEXT[lang].run, f = formatters(lang);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let pick = saved();
  const box = el('div', 'run'), what = el('select'), kwh = el('input'), hours = el('input');
  for (const k of Object.keys(RUNS)) what.append(new Option(T.what[k], k));
  for (const [i, max, step] of [[kwh, 200, 0.1], [hours, 12, 0.25]]) { i.type = 'number'; i.min = step; i.max = max; i.step = step; i.inputMode = 'decimal'; }
  const field = (text, input) => { const l = el('label', '', text); l.append(input); return l; };
  const fields = el('div', 'run-in'); fields.append(field(T.title, what), field('kWh', kwh), field(T.hours, hours));
  const list = el('dl', 'run-out'), note = el('p', 'note', T.note);
  const row = () => { const d = el('div'), dt = el('dt'), dd = el('dd'); d.append(dt, dd); list.append(d); return { d, dt, dd }; };
  const best = row(), first = row();
  box.append(fields, list, note);
  const fill = () => { what.value = pick.what; kwh.value = pick.kwh; hours.value = pick.hours; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pick)); } catch { /* storage is off */ } changed(); };
  what.addEventListener('change', () => { pick = { what: what.value, ...RUNS[what.value] }; fill(); save(); });
  // Prices come in quarters, so the time is rounded to one.
  const typed = () => { if (!kwh.checkValidity() || !(kwh.valueAsNumber > 0) || !(hours.valueAsNumber >= 0.25 && hours.valueAsNumber <= 12)) return; pick = { ...pick, kwh: kwh.valueAsNumber, hours: Math.round(hours.valueAsNumber * 4) / 4 }; save(); };
  kwh.addEventListener('input', typed); hours.addEventListener('input', typed);
  fill();
  return {
    el: box,
    hours: () => pick.hours,
    paint(rows, now, north) {
      const c = runCost(rows, now, pick, north), kr = (v) => `${f.num(v, Math.max(c.now, c.best) < 20 ? 2 : 0)} kr`;
      list.hidden = !c; note.textContent = c ? T.note : rows.length ? T.short : TEXT[lang].unavailable;
      if (!c) return;
      best.d.hidden = !c.wait; first.d.classList.toggle('only', !c.wait);
      if (c.wait) { best.dt.textContent = T.start(f.time(c.from), f.day(c.from) !== f.day(now)); best.dd.textContent = kr(c.best); }
      first.dt.textContent = c.wait ? T.now : T.nowBest; first.dd.textContent = kr(c.now);
    },
  };
}
