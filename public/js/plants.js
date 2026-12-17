// Search, filters and sorting in the list of plants. The choices sit in the address, so a filtered list can be shared.
import { TEXT } from './i18n.js';

const TYPES = { vatten: 'water', vind: 'wind', karnkraft: 'nuclear', ovrigt: 'other' };
const SORTS = ['mw', 'name', 'zone', 'out', 'type'];
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Reads the choices from an address. Anything unknown is ignored. */
export function readFilters(search) {
  const q = new URLSearchParams(search), zone = q.get('omrade') ?? '', [sort, dir] = (q.get('sortera') ?? '').split('.');
  return {
    text: q.get('sok') ?? '', types: (q.get('typ') ?? '').split(',').map((t) => TYPES[t]).filter(Boolean),
    zone: /^SE[1-4]$/.test(zone) ? zone : '', out: q.get('ur-drift') === '1',
    sort: SORTS.includes(sort) ? sort : 'mw', up: SORTS.includes(sort) ? dir === 'upp' : false,
  };
}

/** The address for a set of choices, without those left at their start value. */
export function writeFilters(c) {
  const q = new URLSearchParams(), word = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v, k]));
  if (c.text.trim()) q.set('sok', c.text.trim());
  if (c.types.length) q.set('typ', c.types.map((t) => word[t]).join());
  if (c.zone) q.set('omrade', c.zone);
  if (c.out) q.set('ur-drift', '1');
  if (c.sort !== 'mw' || c.up) q.set('sortera', `${c.sort}.${c.up ? 'upp' : 'ner'}`);
  return String(q).replaceAll('%2C', ',');
}

/** The plants to show, in order. Each has name, type, mw, zone and out. */
export function filterPlants(list, c) {
  const q = fold(c.text.trim()), by = new Intl.Collator('sv');
  const order = { mw: (a, b) => a.mw - b.mw, out: (a, b) => a.out - b.out, name: (a, b) => by.compare(a.name, b.name), zone: (a, b) => by.compare(a.zone, b.zone), type: (a, b) => by.compare(a.type, b.type) }[c.sort];
  return list.filter((p) => (!q || fold(p.name).includes(q)) && (!c.types.length || c.types.includes(p.type)) && (!c.zone || p.zone === c.zone) && (!c.out || p.out > 0))
    .sort((a, b) => (c.up ? 1 : -1) * order(a, b) || b.mw - a.mw || by.compare(a.name, b.name));
}

function start() {
  const lang = document.documentElement.lang, P = TEXT[lang].plants, $ = (id) => document.getElementById(id);
  const body = document.querySelector('#plants tbody');
  const rows = [...body.rows].map((row) => ({ row, name: row.dataset.name, type: row.dataset.type, mw: Number(row.dataset.mw), zone: row.dataset.zone, out: Number(row.dataset.out) }));
  const types = [...document.querySelectorAll('[data-type]')].filter((b) => b.tagName === 'BUTTON'), heads = [...document.querySelectorAll('[data-sort]')];
  // Text columns start from A, figures from the largest.
  const natural = (key) => ['name', 'zone', 'type'].includes(key);
  let c = readFilters(location.search);

  function draw() {
    const list = filterPlants(rows, c), shown = new Set(list);
    body.replaceChildren(...list.map((p) => p.row), ...rows.filter((p) => !shown.has(p)).map((p) => p.row));
    for (const p of rows) p.row.hidden = !shown.has(p);
    $('shown').textContent = P.shown(list.length, rows.length);
    $('none').hidden = list.length > 0; $('plants').hidden = !list.length;
    const n = c.types.length + !!c.zone + c.out;
    $('morebtn').textContent = P.filter(n);
    $('clear').hidden = !n && !c.text.trim();
    for (const b of types) b.setAttribute('aria-pressed', c.types.includes(b.dataset.type));
    for (const b of heads) { const th = b.parentElement; if (b.dataset.sort === c.sort) th.setAttribute('aria-sort', c.up ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort'); }
    if ($('q').value !== c.text) $('q').value = c.text;
    $('zone').value = c.zone; $('onlyout').checked = c.out; $('sort').value = c.sort;
    const q = writeFilters(c);
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}`);
  }
  const change = (more) => { c = { ...c, ...more }; draw(); };
  $('q').addEventListener('input', (e) => change({ text: e.target.value }));
  $('filters').addEventListener('submit', (e) => e.preventDefault());
  for (const b of types) b.addEventListener('click', () => { const t = b.dataset.type; change({ types: c.types.includes(t) ? c.types.filter((x) => x !== t) : [...c.types, t] }); });
  $('zone').addEventListener('change', (e) => change({ zone: e.target.value }));
  $('onlyout').addEventListener('change', (e) => change({ out: e.target.checked }));
  $('sort').addEventListener('change', (e) => change({ sort: e.target.value, up: natural(e.target.value) }));
  for (const b of heads) b.addEventListener('click', () => { const key = b.dataset.sort; change({ sort: key, up: c.sort === key ? !c.up : natural(key) }); });
  $('clear').addEventListener('click', () => { c = { ...c, text: '', types: [], zone: '', out: false }; draw(); $('q').focus(); });
  $('morebtn').addEventListener('click', () => { const on = !$('filters').classList.contains('open'); $('filters').classList.toggle('open', on); $('morebtn').setAttribute('aria-expanded', on); });
  draw();
}
if (globalThis.document) start();
