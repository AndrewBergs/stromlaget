import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { arrange } from '../public/js/labels.js';
import { cutFlow, kpis, stamp } from '../public/js/parts.js';
import { findPlace, suggestPlaces } from '../public/js/place.js';
import { filterPlants, readFilters, writeFilters } from '../public/js/plants.js';
import { PRICE_COLORS, priceColor } from '../public/js/price.js';

const now = Date.parse('2026-12-17T12:00:00Z'), min = 60_000;

test('labels move aside for what matters more, and are left out when nothing is free', () => {
  const item = (id, more) => ({ id, w: 20, h: 10, x: 50, y: 50, tries: [[0, 0], [30, 0]], ...more });
  const at = arrange([item('a'), item('b'), item('c'), item('d', { must: true })], [], [0, 0, 100, 100]);
  assert.deepEqual(at.get('a'), [0, 0]);
  assert.deepEqual(at.get('b'), [30, 0]);
  assert.equal(at.get('c'), null);
  assert.ok(at.get('d'), 'a price is never left out');
  assert.deepEqual(arrange([item('a')], [[40, 40, 60, 60]], [0, 0, 100, 100]).get('a'), [30, 0], 'keeps clear of controls');
});

test('marks a reading as delayed only past its limit, and says how old it is', () => {
  const at = (m) => stamp(now - m * min, 'sv', { now, limit: 90 }).replace(/<[^>]+>/g, '');
  assert.equal(at(0), '13.00 · nu');
  assert.equal(at(90), '11.30 · 1 h 30 min sedan');
  assert.match(at(95), /Försenad$/);
  assert.match(stamp(now - 95 * min, 'en', { now, limit: 90 }), /<svg.*Delayed/);
});

test('the four key figures keep their order and stand up to missing data', () => {
  const point = (m, total) => ({ t: now - m * min, total, use: total - 1000, netExport: 1000 });
  const html = kpis({ production: [point(200, 20000), point(20, 21000)], flows: null, carbon: null }, 'sv', now);
  assert.deepEqual([...html.matchAll(/<h3>([^<]+)/g)].map((m) => m[1]), ['Produktion', 'Förbrukning', 'Netto till utlandet', 'Koldioxid']);
  assert.match(html, /21,0 GW/);
  assert.match(html, /Upp 1,0 GW sedan/);
  const none = kpis({ production: null, flows: null, carbon: null }, 'en', now);
  assert.equal(none.match(/<li>/g).length, 4);
  assert.doesNotMatch(none, /NaN|undefined|null/);
});

test('the cut diagram says which way the power goes, or that it is unknown', () => {
  const snap = { prices: null, flows: { sections: [{ from: 'SE1', to: 'SE2', mw: 1500 }, { from: 'SE2', to: 'SE3', mw: -400 }] } };
  const html = cutFlow(snap, 'en', now);
  assert.match(html, /1\.5 GW.*Cut 1, south.*400 MW.*Cut 2, north.*Not available/s);
});

test('price steps sit at 50, 100, 200 and 300 öre', () => {
  assert.deepEqual([-5, 49.9, 50, 150, 200, 299, 300, 900].map((v) => PRICE_COLORS.indexOf(priceColor(v))), [0, 0, 1, 2, 3, 3, 4, 4]);
  assert.ok(!PRICE_COLORS.includes(priceColor(null)), 'no price is not a cheap price');
});

test('suggests places that start with the text first, larger before smaller, with or without accents', () => {
  const places = [['Ör', 'Kronoberg', 57, 14, 4, 0, [1]], ['Örebro', 'Örebro', 59, 15, 3, 0, [70001, 1, 1]], ['Norra Ör', 'X', 59, 15, 3, 0, [2]]];
  assert.deepEqual(suggestPlaces(places, 'or').map((p) => p[0]), ['Örebro', 'Ör', 'Norra Ör']);
  assert.deepEqual(suggestPlaces(places, '700 02').map((p) => p[0]), ['Örebro']);
  assert.deepEqual(suggestPlaces(places, 'zz'), []);
  const twice = [['örebro', 'Örebro', 59, 15, 3, 0, [1]], places[1]];
  assert.deepEqual(suggestPlaces(twice, 'ore').map((p) => p[0]), ['Örebro']);
  assert.equal(findPlace(twice, 'Örebro, Örebro')[0], 'Örebro');
});

test('filters and sorts plants, and the address keeps the choices', () => {
  const list = [{ name: 'Åby', type: 'wind', mw: 50, zone: 'SE2', out: 0 }, { name: 'Alfta', type: 'wind', mw: 90, zone: 'SE2', out: 10 }, { name: 'Älv', type: 'water', mw: 70, zone: 'SE1', out: 0 }];
  const pick = (q) => filterPlants(list, readFilters(q)).map((p) => p.name);
  assert.deepEqual(pick(''), ['Alfta', 'Älv', 'Åby']);
  assert.deepEqual(pick('?sortera=name.upp'), ['Alfta', 'Åby', 'Älv']);
  assert.deepEqual(pick('?typ=vind&omrade=SE2&ur-drift=1'), ['Alfta']);
  assert.deepEqual(pick('?sok=aby'), ['Åby']);
  const q = 'sok=a&typ=vatten,vind&omrade=SE1&ur-drift=1&sortera=zone.upp';
  assert.equal(writeFilters(readFilters(q)), q);
  assert.equal(writeFilters(readFilters('?typ=x&omrade=SE9&sortera=y')), '');
});

test('both languages have the same texts', async () => {
  const { TEXT } = await import('../public/js/i18n.js');
  const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${at}${k}.`) : [at + k])).sort();
  assert.deepEqual(keys(TEXT.sv), keys(TEXT.en));
});

test('the visit counter never gets what follows ? or #', async () => {
  const calls = [];
  Object.assign(globalThis, { window: { va: (...a) => calls.push(a) }, document: { createElement: () => ({}), head: { append() {} } } });
  try { await import('../public/js/count.js'); } finally { delete globalThis.window; delete globalThis.document; }
  const [, clean] = calls.find(([name]) => name === 'beforeSend');
  assert.equal(clean({ type: 'pageview', url: 'https://x/#ort=Malung%2C+Dalarna' }).url, 'https://x/');
  assert.equal(clean({ type: 'pageview', url: 'https://x/kraftverk?sok=abc&typ=vind#q' }).url, 'https://x/kraftverk');
});

test('energy colors are used for energy types only', () => {
  const css = fs.readFileSync(new URL('../public/site.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /#3987e5|#199e70|#9085e9|#d95926/i);
});
