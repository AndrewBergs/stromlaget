// The map page: holds the figures on screen, writes the panel and tells the map what to draw.
import { COLORS, TEXT, ZONES, formatters, summary } from './i18n.js';
import { lineChart } from './charts.js';
import { keepFresh } from './fresh.js';
import { startMap } from './map.js';
import { outagesFor } from './outages.js';
import { levelHtml, priceLegend, readings, refreshAges } from './parts.js';
import { against, priceColor } from './price.js';
import { setUpPlace } from './place.js';
import { setUpReplay } from './replay.js';
import { readLink } from './share.js';

const lang = document.documentElement.lang;
const T = TEXT[lang], f = formatters(lang);
const $ = (id) => document.getElementById(id);
const data = (id) => JSON.parse($(id).textContent);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const write = (e, text) => { if (e.textContent !== text) e.textContent = text; };
const phone = matchMedia('(max-width: 860px)');

let live = data('snap');
// What is on screen: the latest figures, or a moment from the past while replaying.
let snap = live, past = null, hzRows = null, map = null, pinned = null;
const plants = data('plants');
const pay = $('pay');
try { pay.checked = localStorage.getItem('skatt') === '1'; } catch { /* storage is off */ }
const view = () => ({ snap, past, pay: pay.checked, now: past ?? Date.now() });

function hertz() {
  if (!hzRows || past) return;
  const hz = hzRows.at(-1)[1];
  write($('hz'), f.num(hz, 2));
  write($('hz-word'), `${hz < 49.95 ? T.slow : hz > 50.05 ? T.fast : T.steady}.`);
  const v = hzRows.map((r) => r[1]);
  lineChart($('hz-line'), { lang, series: [{ key: 'hz', label: T.frequency, color: '#edf3ee', points: hzRows }], y: [Math.min(49.85, ...v), Math.max(50.15, ...v)], ticks: [49.9, 50, 50.1], band: [49.9, 50.1], height: 84, fmt: (x) => `${f.num(x, 3)} Hz`, tickFmt: (x) => f.num(x, 1), xTicks: 4 });
}
const askHertz = () => fetch('/api/frequency').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then((rows) => { hzRows = rows; hertz(); ages(); }).catch(() => { if (!hzRows) write($('hz-word'), `${T.unavailable}.`); });

const ages = () => { if (!past) refreshAges(readings(live, hzRows), lang); };

function paint() {
  const s = summary(snap, lang, past ?? Date.now(), past !== null, pay.checked);
  document.body.classList.toggle('in-past', past !== null);
  if ($('headline').textContent !== s.headline.join('')) {
    const share = el('em', '', s.headline[1]);
    // The figure wears the color of its source, the same as in the bar below.
    share.style.color = COLORS[s.top] ?? 'inherit';
    $('headline').replaceChildren(s.headline[0], share);
  }
  write($('detail'), s.detail); write($('gap'), s.gap ?? '');
  for (const m of s.mix ?? []) {
    document.querySelector(`#bar [data-k=${m.key}]`).style.flexGrow = m.share;
    const li = document.querySelector(`#mix [data-k=${m.key}]`);
    write(li.querySelector('b'), f.power(m.mw)); write(li.querySelector('small'), f.pct(m.share));
  }
  for (const e of document.querySelectorAll('.when')) write(e, past ? T.past.at(f.day(past), f.time(past)) : '');
  write($('price-h'), past ? T.past.price : T.price);
  write($('price-note'), pay.checked ? T.payNote : T.priceNote);
  write($('usual-note'), !past && snap.usual ? T.usualNote(snap.usual.days) : '');
  for (const z of Object.keys(ZONES)) {
    const ore = s.prices?.[z] ?? null, li = document.querySelector(`#prices [data-z=${z}]`), average = past ? undefined : snap.usual?.zones[z];
    li.querySelector('i').style.background = priceColor(ore);
    write(li.querySelector('b'), ore === null ? '–' : f.ore(ore));
    li.querySelector('em').innerHTML = average === undefined || s.spot?.[z] == null ? '' : levelHtml(against(s.spot[z], average), lang);
  }
  $('legend').innerHTML = priceLegend(lang, pay.checked);
  const rows = Object.entries(snap.flows?.countries ?? {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  $('cables').replaceChildren(...(rows.length ? rows.map(([c, mw]) => { const li = el('li'); li.append(el('span', '', T.country[c]), el('b', '', mw ? f.power(mw) : '0 MW'), el('small', '', mw ? (mw > 0 ? T.exportWord : T.importWord) : '')); return li; }) : [el('li', 'note', past ? T.past.notSaved : T.unavailable)]));
  write($('carbon'), s.carbon ?? T.unavailable);
  write($('cuts'), s.cuts ?? (past ? T.past.notSaved : T.unavailable));
  write($('cuts-note'), past ? '' : s.cutsNote ?? '');
  ages();
  map?.paint();
}

function update(s) {
  live = s;
  for (const p of plants) p.outages = s.outages ? outagesFor(p, s.outages) : null;
  if (!past) { snap = s; paint(); area.paint(); }
}

// ---- The panel works on its own, with or without the map.
const area = setUpPlace({
  lang, view,
  onShow(p) { map?.goTo(p); if (phone.matches) document.querySelector('.mapwrap').scrollIntoView({ block: 'start' }); },
  onMove(p) { pinned = p; map?.place(p); },
});

pay.addEventListener('change', () => {
  try { localStorage.setItem('skatt', pay.checked ? '1' : '0'); } catch { /* storage is off */ }
  paint(); area.paint();
});
paint();
askHertz();
setInterval(() => { if (!document.hidden) askHertz(); }, 15_000);
setInterval(ages, 30_000);

// ---- The sheet on phones holds the layers and the replay.
const sheet = $('controls'), sheetBtn = $('sheetbtn');
function openSheet(on) {
  sheet.classList.toggle('open', on);
  sheetBtn.setAttribute('aria-expanded', on);
  measure();
}
/** Tells the style sheet how much of the map's lower edge is taken, so that nothing else lands there. */
function measure() {
  const wrap = document.querySelector('.mapwrap'), m = wrap.getBoundingClientRect();
  const top = phone.matches ? sheet.getBoundingClientRect().top : $('replay').hidden ? m.bottom : $('replay').getBoundingClientRect().top;
  wrap.style.setProperty('--under', `${Math.round(Math.max(0, m.bottom - top))}px`);
  map?.refit();
}
sheetBtn.addEventListener('click', () => openSheet(!sheet.classList.contains('open')));
sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape' && phone.matches && sheet.classList.contains('open')) { openSheet(false); sheetBtn.focus(); } });
phone.addEventListener('change', measure);
new ResizeObserver(measure).observe($('replay'));
measure();

const replayAt = setUpReplay({
  lang,
  toggled(on) { if (phone.matches && on) openSheet(true); measure(); },
  show(frame, t) {
    snap = frame; past = t;
    paint(); area.paint();
    write($('hz'), frame.hz === null ? '–' : f.num(frame.hz, 2));
    write($('hz-word'), frame.hz === null ? T.past.notSaved : '');
    write($('sheet-name'), T.past.at(f.day(t), f.time(t)));
  },
  live() { snap = live; past = null; paint(); area.paint(); hertz(); write($('sheet-name'), T.sheet); },
});

/** Opens what a link points at: a plant, a place or a replayed moment. */
function follow(first) {
  const p = plants.find((q) => `#${q.slug}` === location.hash), l = readLink(location.hash);
  if (p) map?.open(p);
  if (l.day) replayAt(l.day, l.time);
  if (l.place && !first) area.open(l.place);
}
addEventListener('hashchange', () => follow(false));
keepFresh({ lang, asOf: () => live.generatedAt, onFresh: update });

const state = $('mapstate');
try {
  map = await startMap({ lang, plants, view });
  map.paint(); map.place(pinned);
  state.hidden = true;
} catch (e) {
  console.error(e);
  state.classList.add('failed');
  state.querySelector('p').textContent = T.mapError;
  state.querySelector('button').addEventListener('click', () => location.reload());
}
follow(true);
