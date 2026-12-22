import test from 'node:test';
import assert from 'node:assert/strict';
import { nuclearOutput, outagesFor, parseCarbon, parseCuts, parseFlows, parseOutages, parseProduction, priceAt } from '../lib/derive.js';

const svk = (rows) => ({ Data: ['1', '2', '3', '5', '6', '7', '8'].map((id, i) => ({ id, data: rows.map((r, x) => ({ x, y: r[i] })) })) });

test('drops consumption and net export while cross-border readings are missing', () => {
  // The values Svenska kraftnät served on 16 December 2026.
  const pts = parseProduction(svk([
    [24039, 5383, 8702, 8507, 1447, 18100, 5939],
    [24010, 5383, 8697, 8485, 1445, 18314, 5696],
    [24081, 5383, 8907, 8346, 1445, 24432, -351],
    [23913, 5383, 8760, 8331, 1439, 24265, -352],
  ]), 4831);
  assert.deepEqual(pts.map((p) => p.netExport), [5939, 5696, null, null]);
  assert.deepEqual(pts.map((p) => p.use), [18100, 18314, null, null]);
  assert.equal(pts[3].total, 23913);
});

test('drops the flat reading that stands in for missing cross-border data, however small the fall', () => {
  const day = (...nets) => svk(nets.map((n) => [21000, 5000, 9000, 6000, 1000, 21000 - n, n]));
  const net = (raw, live) => parseProduction(raw, live).map((p) => p.netExport);
  // 22 December 2026, 07:30 to 08:30.
  assert.deepEqual(net(day(3108, 2875, -298, -297, -296), 2249), [3108, 2875, null, null, null]);
  // 17 December 2026: a fall of less than 3,000 MW used to get through.
  assert.deepEqual(net(day(2600, 2500, -300, -301), 1600), [2600, 2500, null, null]);
  assert.deepEqual(parseProduction(day(2500, -300), 1600).map((p) => p.use), [18500, null]);
  // Exchange that really falls to the same level, a little at a time, is kept.
  assert.deepEqual(net(day(500, 250, 20, -180, -310), -500), [500, 250, 20, -180, -310]);
  assert.deepEqual(net(day(900, -310), -350), [900, -310]);
});

test('accepts a real swing that the live flows agree with', () => {
  const pts = parseProduction(svk([[20000, 5000, 9000, 5000, 1000, 15000, 5000], [20000, 5000, 9000, 5000, 1000, 19500, 500]]), 400);
  assert.equal(pts[1].netExport, 500);
});

test('reads flows as export from Sweden, whichever way round the link is listed', () => {
  const f = (OutAreaElspotId, InAreaElspotId, Value) => ({ OutAreaElspotId, InAreaElspotId, Value, MeasureDate: 1 });
  const r = parseFlows([f('FI', 'SE1', -1482), f('SE4', 'PL', 100), f('NO4', 'SE1', 219), f('LT', 'SE4', 732), f('SE4', 'DK2', -1035), f('SE2', 'SE3', 6356), f('DK1', 'DE', 5)]);
  assert.deepEqual(Object.fromEntries(r.links.map((l) => [l.area, l.export])), { FI: 1482, PL: 100, NO4: -219, LT: 732, DK2: 1035 });
  assert.deepEqual(r.sections, [{ from: 'SE2', to: 'SE3', mw: 6356 }]);
  assert.equal(r.netExport, 1482 + 100 - 219 + 732 + 1035);
});

test('keeps only outages in force, newest message per unit', () => {
  const msg = (publicationDate, unavailableCapacity, eventStop = '2026-12-20T00:00:00Z') => ({
    isOutdated: false, eventStatus: 1, unavailabilityType: 2, publicationDate,
    productionUnits: [{ name: 'Ringhals block 3', eic: 'R3', areaName: 'SE3', fuelType: 14, installedCapacity: 1081, timePeriods: [{ unavailableCapacity, eventStart: '2026-12-01T00:00:00Z', eventStop }] }],
  });
  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(parseOutages([msg('2026-12-10T00:00:00Z', 1081), msg('2026-12-12T00:00:00Z', 500)], now)[0].unavailable, 500);
  assert.equal(parseOutages([msg('2026-12-10T00:00:00Z', 1081, '2026-12-15T00:00:00Z')], now).length, 0);
});

test('matches outages to plants by place and zone', () => {
  const o = [{ plant: 'Ringhals block 4', zone: 'SE3' }, { plant: 'Öresundsverket, Malmö', zone: 'SE4' }];
  assert.equal(outagesFor({ name: 'Ringhals kärnkraftverk', zone: 'SE3' }, o).length, 1);
  assert.equal(outagesFor({ name: 'Öresundsverket', zone: 'SE4' }, o).length, 1);
  assert.equal(outagesFor({ name: 'Ringhals kärnkraftverk', zone: 'SE4' }, o).length, 0);
});

test('finds the price for a moment', () => {
  assert.equal(priceAt([{ t: 0, end: 10, ore: 5 }, { t: 10, end: 20, ore: 7 }], 10), 7);
  assert.equal(priceAt([], 10), null);
});

const REACTORS = [
  { slug: 'forsmarks-karnkraftverk', name: 'Forsmarks Kärnkraftverk', zone: 'SE3', fuel: 'nuclear', mw: 3271 },
  { slug: 'ringhals-karnkraftverk', name: 'Ringhals kärnkraftverk', zone: 'SE3', fuel: 'nuclear', mw: 2190 },
  { slug: 'oskarshamns-karnkraftverk', name: 'Oskarshamns kärnkraftverk', zone: 'SE3', fuel: 'nuclear', mw: 1450 },
];
const DOWN = [{ plant: 'Ringhals block 3', zone: 'SE3', unavailable: 1081 }, { plant: 'Ringhals block 4', zone: 'SE3', unavailable: 565 }];

test('works out Forsmark and Ringhals within 3% of what Vattenfall showed at the same time', () => {
  const r = nuclearOutput(5383, 1448, REACTORS, DOWN);
  assert.equal(r['oskarshamns-karnkraftverk'].measured, true);
  assert.ok(Math.abs(r['forsmarks-karnkraftverk'].mw - 3433) / 3433 < 0.03);
  assert.ok(Math.abs(r['ringhals-karnkraftverk'].mw - 563) / 563 < 0.03);
});

test('does not guess when the reactors in service cannot explain the total', () => {
  assert.deepEqual(Object.keys(nuclearOutput(6900, 1448, REACTORS, DOWN)), ['oskarshamns-karnkraftverk']);
  assert.deepEqual(nuclearOutput(5383, null, REACTORS, DOWN), {});
});

test('carbon falls back to the forecast and says so', () => {
  const r = parseCarbon({ unix_seconds: [1, 2, 3], co2eq: [20.6, null, null], co2eq_forecast: [null, 22.6, null] });
  assert.deepEqual(r, [{ t: 1000, g: 20.6, forecast: false }, { t: 2000, g: 22.6, forecast: true }]);
});

test('keeps Swedish cuts that have started, with rounded positions', () => {
  const o = { country: 'SE', lat: 57.64719, lon: 12.38173, area: 'Härryda', operator: 'X', customers: 7, kind: 'unplanned', start: '2026-12-16T04:22:00Z', etr: null };
  const r = parseCuts({ generatedAt: '2026-12-16T11:20:00Z', sources: [{ country: 'SE', ok: true, operators: 'X' }], outages: [o, { ...o, country: 'GB' }, { ...o, start: '2026-12-17T00:00:00Z' }] }, Date.parse('2026-12-16T12:00:00Z'));
  assert.equal(r.list.length, 1);
  assert.deepEqual([r.list[0].lat, r.list[0].lon, r.customers, r.list[0].planned], [57.65, 12.38, 7, false]);
});

test('gives only the sum while a reactor is climbing after a stop', () => {
  // 16 December 2026, 13:00: the notice for half of Ringhals 4 ended, but its output had not returned.
  const r = nuclearOutput(5383, 1448, REACTORS, DOWN.slice(0, 1));
  assert.deepEqual(r['forsmarks-karnkraftverk'], { together: 3935 });
  assert.deepEqual(r['ringhals-karnkraftverk'], { together: 3935 });
});

const { archiveDay, dayStart, settledDay } = await import('../lib/derive.js');
const { validDay } = await import('../lib/history.js');
const { findPlace } = await import('../public/js/place.js');
const { stretches } = await import('../public/js/stretch.js');
const { frameAt } = await import('../public/js/replay.js');

test('reads an archived day: fuels grouped, shares ignored, import turned into negative export', () => {
  const power = { unix_seconds: [100], production_types: [['Nuclear', 4800], ['Hydro water reservoir', 9000], ['Wind onshore', 3000], ['Wind offshore', 100], ['Wind onshore share', 14], ['Solar', 130], ['Solar share', 1], ['Others', 1500], ['Fossil gas', 2], ['Load', 20000]].map(([name, v]) => ({ name, data: [v] })) };
  const flows = { unix_seconds: [100], countries: [{ name: 'Norway', data: [2.153] }, { name: 'Finland', data: [-0.33] }, { name: 'sum', data: [1.823] }] };
  const [p] = archiveDay(power, flows);
  assert.deepEqual([p.nuclear, p.water, p.wind, p.other, p.total], [4800, 9000, 3100, 1632, 18532]);
  assert.deepEqual(p.countries, { NO: -2153, FI: 330 });
  assert.equal(p.netExport, -1823);
  assert.equal(p.use, 20355);
});

test('a settled day needs every hour', () => {
  const rows = Array.from({ length: 24 }, (_, h) => ({ timestamp: `2026-12-15T${String(h).padStart(2, '0')}:00:00`, hydro: 10, wind: 2, windOffshore: 1, nuclear: null, thermal: 1, solar: 0, energyStorage: 0, other: 0, total: 14 }));
  assert.deepEqual(settledDay(rows, '2026-12-15'), { water: 240, wind: 72, nuclear: 0, other: 24 });
  assert.equal(settledDay([...rows.slice(0, 23), { ...rows[23], total: 0 }], '2026-12-15'), null);
});

test('days start at midnight in Stockholm, summer and winter', () => {
  assert.equal(new Date(dayStart('2026-07-01')).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.equal(new Date(dayStart('2026-12-16')).toISOString(), '2026-12-15T23:00:00.000Z');
});

test('accepts only real days in range', () => {
  const ok = (d) => validDay(d, '2026-12-16');
  assert.deepEqual(['2026-12-16', '2022-11-01', '2026-02-30', '2022-10-31', '2026-12-17', '../../etc'].map(ok), [true, true, false, false, false, false]);
});

test('finds places by name, prefix and postcode', () => {
  const places = [['Berg', 'Dalarna', 60, 15, 3, 0, [70001]], ['Berg', 'Jämtland', 62, 14, 2, 0, [84001, 1, 1]], ['Göteborg', 'Västra Götaland', 57.7, 12, 3, 0, [41101, 2]]];
  assert.equal(findPlace(places, ' göteborg ')[4], 3);
  assert.equal(findPlace(places, 'Berg')[1], 'Jämtland');
  assert.equal(findPlace(places, 'berg, dalarna')[1], 'Dalarna');
  assert.equal(findPlace(places, '411 03')[0], 'Göteborg');
  assert.equal(findPlace(places, '99999'), null);
});

test('finds the cheapest unbroken hours ahead, not in the past', () => {
  const h = 3_600_000, rows = [1, 9, 9, 2, 3, 4, 20, 30, 40].map((ore, i) => ({ t: i * h, end: (i + 1) * h, ore }));
  const { low, high } = stretches(rows, 1.5 * h);
  assert.deepEqual([low.from / h, low.to / h, low.ore, high.from / h], [3, 6, 3, 6]);
  assert.equal(stretches(rows.slice(0, 2), 0), null);
});

test('replay leaves out what was never saved', () => {
  const day = { points: [{ t: 0, total: 1, netExport: 500, countries: { FI: 500 }, carbon: null }], prices: null, samples: [] };
  const a = frameAt(day, 0);
  assert.deepEqual([a.cuts, a.hz, a.carbon, a.flows.links, a.flows.sections, a.flows.netExport], [null, null, null, [], [], 500]);
  const b = frameAt({ ...day, samples: [{ t: 0, links: [['SE1', 'FI', 900], ['SE3', 'FI', -100]], sections: [], nuclear: {}, cuts: [[1, 2, 7, 0]], hz: [[0, 50.01]] }] }, 0);
  assert.deepEqual([b.flows.countries.FI, b.flows.netExport, b.cuts.customers, b.hz], [800, 800, 7, 50.01]);
});

test('lets four days through at once, then one about every half minute', async () => {
  const { takeTurn, Busy } = await import('../lib/history.js');
  const t = Date.now() + 1e9;
  for (let i = 0; i < 4; i++) takeTurn(t);
  assert.throws(() => takeTurn(t + 1000), Busy);
  assert.doesNotThrow(() => takeTurn(t + 33_000));
  assert.throws(() => takeTurn(t + 34_000), Busy);
});

test('skips a half-written line in saved history', async () => {
  const { parseSaved } = await import('../lib/history.js');
  assert.deepEqual(parseSaved('{"t":2,"hz":[]}\n{"t":1,"hz":[]}\n{"t":3,"h').map((r) => r.t), [1, 2]);
});

test('replay uses the nearest saved reading, up to a quarter of an hour away', () => {
  const min = 60_000, s = (t) => ({ t, links: [['SE1', 'FI', t / min]], sections: [], nuclear: {}, cuts: null, hz: [] });
  const day = (samples) => ({ points: [{ t: 60 * min, total: 1, netExport: 5, countries: null, carbon: null }], prices: null, samples });
  assert.equal(frameAt(day([s(48 * min), s(64 * min)]), 0).flows.netExport, 64);
  assert.deepEqual(frameAt(day([s(40 * min)]), 0).flows.links, []);
});
