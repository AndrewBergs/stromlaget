import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { against, withTax } from '../public/js/price.js';
import { dayAverages, daysBefore, sourceAlerts, usualPrices } from '../lib/derive.js';
import { summary } from '../public/js/i18n.js';
import { stretches } from '../public/js/stretch.js';
import { link, readLink } from '../public/js/share.js';

test('adds energy tax, then VAT on both, with the year taken in Stockholm', () => {
  assert.equal(withTax(100, Date.parse('2026-12-17T12:00:00Z')), 170);
  assert.equal(withTax(100, Date.parse('2026-12-31T22:59:00Z')), 170);
  assert.equal(withTax(100, Date.parse('2026-12-31T23:00:00Z')), 170.25);
  assert.equal(withTax(100, Date.parse('2026-12-17T12:00:00Z'), true), 158);
  assert.equal(withTax(-10, Date.parse('2026-12-17T12:00:00Z')), 32.5);
});

test('calls a price usual when the difference is small in öre or in per cent', () => {
  assert.deepEqual([[9, 1], [108, 100], [130, 100], [150, 100], [80, 100], [40, 100], [-20, 5]].map(([a, b]) => against(a, b)), [0, 0, 1, 2, -1, -2, -2]);
});

test('averages the 30 days before today and says nothing with fewer than 20', () => {
  const days = daysBefore('2026-03-05', 40);
  assert.deepEqual([days[0], days[4]], ['2026-03-04', '2026-02-28']);
  const byDay = Object.fromEntries(days.map((d, i) => [d, { SE1: i < 30 ? 50 : 900 }]));
  assert.deepEqual(usualPrices({ ...byDay, '2026-03-05': { SE1: 900 } }, '2026-03-05'), { days: 30, zones: { SE1: 50 } });
  assert.equal(usualPrices(Object.fromEntries(Object.entries(byDay).slice(0, 19)), '2026-03-05'), null);
  assert.equal(usualPrices({}, '2026-03-05'), null);
  assert.deepEqual(dayAverages({ SE1: [{ t: 0, end: 1, ore: 10 }, { t: 1, end: 4, ore: 30 }] }), { SE1: 25 });
});

test('fetches only missing days and keeps what it got when a source fails', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avg-'));
  process.env.DATA_DIR = dir;
  const { saveAverages } = await import('../lib/history.js?averages');
  const asked = [];
  const load = (limit) => async (d) => { if (asked.length === limit) throw new Error('down'); asked.push(d); return { SE1: [{ t: 0, end: 1, ore: 5 }] }; };
  await assert.rejects(saveAverages('2026-12-17', load(3)));
  assert.equal(await saveAverages('2026-12-17', load(99)), 27);
  assert.equal(new Set(asked).size, 30);
  assert.equal(await saveAverages('2026-12-18', load(99)), 1);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'history', 'prices.json')))).length, 30);
  fs.rmSync(dir, { recursive: true });
  delete process.env.DATA_DIR;
});

test('the tax switch changes every shown price but not the comparison', () => {
  const row = (ore) => [{ t: 0, end: 1e15, ore }];
  const snap = { prices: { zones: { SE1: row(100), SE4: row(200) } }, usual: { days: 30, zones: { SE1: 40, SE4: 200 } } };
  const now = Date.parse('2026-12-17T12:00:00Z');
  const a = summary(snap, 'en', now), b = summary(snap, 'en', now, false, true);
  assert.deepEqual([a.prices.SE1, b.prices.SE1, b.prices.SE4, b.spot.SE1], [100, 158, 295, 100]);
  assert.deepEqual([a.usual, b.usual], [{ SE1: 'far above average', SE4: 'about average' }, { SE1: 'far above average', SE4: 'about average' }]);
  assert.match(b.gap, /^With tax and VAT.*158.*295/);
});

test('finds the cheapest time for any length, or nothing when prices run out', () => {
  const h = 3_600_000, rows = [5, 1, 9, 9].map((ore, i) => ({ t: i * h, end: (i + 1) * h, ore }));
  assert.deepEqual([1, 2, 4].map((n) => stretches(rows, 0, n).low.from / h), [1, 0, 0]);
  assert.equal(stretches(rows, 0, 5), null);
});

test('share links survive a round trip and never clash with a plant link', () => {
  const url = link({ ort: 'Malung, Dalarna' }, 'https://x/en');
  assert.ok(!url.split('#')[0].includes('Malung'));
  assert.equal(readLink(new URL(url).hash).place, 'Malung, Dalarna');
  assert.deepEqual(readLink(new URL(link({ dag: '2026-12-16', tid: '18:30' }, 'https://x/')).hash), { place: null, day: '2026-12-16', time: '18:30' });
  assert.deepEqual(readLink('#forsmarks-karnkraftverk'), { place: null, day: null, time: null });
  assert.deepEqual(readLink('#dag=2026-1&tid=x'), { place: null, day: null, time: null });
});

test('reports a source after three bad checks, once, and closes it when it is back', () => {
  const row = (state) => [{ key: 'flows', state }, { key: 'wind', state: 'ok' }];
  let s = sourceAlerts(row('late'), {}, []);
  s = sourceAlerts(row('down'), s.bad, []);
  assert.equal(s.report.length, 0);
  s = sourceAlerts(row('down'), s.bad, []);
  assert.deepEqual(s.report.map((r) => r.key), ['flows']);
  s = sourceAlerts(row('down'), s.bad, ['flows']);
  assert.deepEqual([s.report.length, s.solved], [0, []]);
  assert.deepEqual(sourceAlerts(row('ok'), s.bad, ['flows']), { bad: {}, report: [], solved: ['flows'] });
});
