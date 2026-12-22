import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { arrange } from '../public/js/labels.js';
import { cutFlow, kpis, stamp } from '../public/js/parts.js';
import { findPlace, suggestPlaces } from '../public/js/place.js';
import { filterPlants, readFilters, writeFilters } from '../public/js/plants.js';
import { PRICE_COLORS, priceColor } from '../public/js/price.js';
import { dayPicture } from '../lib/picture.js';
import { compareDays, tomorrowHtml } from '../public/js/parts.js';
import { runCost } from '../public/js/run.js';
import { TOWNS, slugOf } from '../public/js/towns.js';
import { kmBetween } from '../public/js/stretch.js';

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

test('consumption that is two hours old is normal, not delayed', () => {
  const at = (m) => kpis({ production: [{ t: now - (m + 180) * min, total: 20000, use: 17000, netExport: 3000 }, { t: now - m * min, total: 21000, use: 18000, netExport: 3000 }, { t: now - 30 * min, total: 21000, use: null, netExport: null }], flows: null, carbon: null }, 'sv', now);
  assert.doesNotMatch(at(120), /Försenad/);
  assert.match(at(155), /Försenad/);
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

const day = (start, ore) => Array.from({ length: 96 }, (_, i) => ({ t: start + i * 15 * min, end: start + (i + 1) * 15 * min, ore: typeof ore === 'function' ? ore(i / 4) : ore }));
const midnight = Date.parse('2026-12-16T23:00:00Z');

test('says what a run costs now and at the best time, in kronor with tax', () => {
  const rows = day(midnight, (h) => (h >= 20 && h < 23 ? 50 : 150));
  // (150 + 36) x 1.25 = 232.5 öre, and (50 + 36) x 1.25 = 107.5 öre.
  const c = runCost(rows, now, { kwh: 2, hours: 1.5 }, false);
  assert.deepEqual([c.now, c.best, c.from, c.wait], [4.65, 2.15, midnight + 20 * 60 * min, true]);
  assert.equal(runCost(rows, now, { kwh: 2, hours: 1.5 }, true).now, 4.41);
  assert.equal(runCost(day(midnight, 100), now, { kwh: 1, hours: 2 }, false).wait, false);
  assert.equal(runCost(rows, now, { kwh: 1, hours: 12 }, false), null);
});

test('compares tomorrow with today, and says when prices are on their way', () => {
  const zones = (a, b, c, d) => ({ SE1: day(midnight, a), SE2: day(midnight, b), SE3: day(midnight, c), SE4: day(midnight, d) });
  const text = (tomorrow, at = now) => tomorrowHtml({ prices: { zones: zones(100, 100, 100, 100), tomorrow } }, 'sv', { now: at }).replace(/<[^>]+>/g, ' ');
  assert.match(text(null, now - 3 * 60 * min), /omkring kl\. 13/);
  assert.match(text(null, now + 3 * 60 * min), /inte kommit än/);
  assert.match(text(zones(80, 80, 101, 130)), /billigare i Luleå och Sundsvall och dyrare i Malmö/);
  assert.match(text(zones(50, 60, 70, 80)), /billigare i hela landet/);
  assert.equal(compareDays(2, 4), 0);
});

test('every town with a page exists, has its own address and is not a suburb of another', () => {
  const places = JSON.parse(fs.readFileSync(new URL('../public/places.json', import.meta.url), 'utf8'));
  const found = TOWNS.map((n) => places.filter((p) => p[0] === n).sort((a, b) => b[6].length - a[6].length)[0]);
  assert.equal(TOWNS.length, 50);
  assert.ok(found.every(Boolean));
  assert.equal(new Set(TOWNS.map(slugOf)).size, 50);
  for (const [i, a] of found.entries()) for (const b of found.slice(i + 1)) assert.ok(kmBetween({ lat: a[2], lon: a[3] }, { lat: b[2], lon: b[3] }) > 14, `${a[0]} ${b[0]}`);
});

test('draws the picture of the day as a whole PNG with the right colors', async () => {
  const { inflateSync } = await import('node:zlib');
  const png = dayPicture({ SE1: day(midnight, 20), SE2: day(midnight, 20), SE3: day(midnight, 20), SE4: day(midnight, 350) }, 'sv');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  const size = png.readUInt32BE(33), raw = inflateSync(png.subarray(41, 41 + size));
  const pixel = (x, y) => { const p = [0, 0, 0]; for (let i = 0; i <= x; i++) for (let c = 0; c < 3; c++) p[c] = (p[c] + raw[y * 3601 + 1 + i * 3 + c]) & 255; return `#${Buffer.from(p).toString('hex')}`; };
  assert.equal(pixel(910, 80), PRICE_COLORS[0]);
  assert.equal(pixel(800, 575), PRICE_COLORS[4]);
});

test('energy colors are used for energy types only', () => {
  const css = fs.readFileSync(new URL('../public/site.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /#3987e5|#199e70|#9085e9|#d95926/i);
});
