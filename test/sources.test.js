import test from 'node:test';
import assert from 'node:assert/strict';
import { frequency, snapshot } from '../lib/sources.js';

test('a source that has just failed is tried again without holding up the page', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const net = t.mock.method(globalThis, 'fetch', async () => { throw new Error('down'); });
  await frequency();
  const tries = net.mock.callCount();
  t.mock.timers.tick(2 * 60_000);
  net.mock.mockImplementation(() => new Promise(() => {})); // never answers
  const first = await Promise.race([frequency().then(() => 'page'), new Promise((r) => { setImmediate(r, 'waiting'); })]);
  assert.equal(first, 'page');
  assert.ok(net.mock.callCount() > tries, 'it is tried again');
});

test('a hanging source that is not vital holds up a page only briefly', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  t.mock.method(globalThis, 'fetch', async (url) => (String(url).includes('co2eq') ? new Promise(() => {}) : Promise.reject(new Error('down'))));
  const page = snapshot().then(() => 'page'), turn = () => new Promise((r) => { setImmediate(r, 'waiting'); });
  for (let i = 0; i < 20; i++) await turn();
  assert.equal(await Promise.race([page, turn()]), 'waiting');
  t.mock.timers.tick(1500);
  assert.equal(await Promise.race([page, turn().then(turn)]), 'page');
});
