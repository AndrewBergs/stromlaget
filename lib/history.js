// Past days: what the archives keep, plus what only exists if we save it ourselves.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveDay, dayAverages, daysBefore, stockholmDate, usualPrices } from './derive.js';
import { getJson, pricesFor, settled, snapshot, frequency } from './sources.js';

// Vercel lets a site write to the temporary folder only.
const DATA = process.env.DATA_DIR ?? (process.env.VERCEL ? path.join(os.tmpdir(), 'stromlaget') : fileURLToPath(new URL('../data/', import.meta.url)));
const dir = (name) => { const d = path.join(DATA, name); fs.mkdirSync(d, { recursive: true }); return d; };
const QUARTER = 15 * 60_000;

/** The first day with prices in the archive we use. */
export const FIRST_DAY = '2022-11-01';

// ---- Saving

let savedUntil = null;

/** One line per quarter: link flows, cuts, reactors, power cuts and minute-average frequency. */
export async function record(now = Date.now()) {
  savedUntil ??= readSaved(stockholmDate(new Date(now))).flatMap((r) => r.hz).at(-1)?.[0] ?? 0;
  const [s, hz] = await Promise.all([snapshot(), frequency()]);
  const minutes = new Map();
  for (const [t, v] of hz ?? []) {
    const m = Math.floor(t / 60_000) * 60_000;
    if (m > savedUntil && m < now - 60_000) minutes.set(m, [...(minutes.get(m) ?? []), v]);
  }
  const row = {
    t: now,
    links: s.flows?.links.map((l) => [l.zone, l.area, l.export]) ?? null,
    sections: s.flows?.sections.map((x) => [x.from, x.to, x.mw]) ?? null,
    nuclear: Object.fromEntries(Object.entries(s.nuclear ?? {}).filter(([, v]) => v.mw !== undefined).map(([k, v]) => [k, v.mw])),
    cuts: s.cuts?.list.map((c) => [c.lat, c.lon, c.customers, c.planned ? 1 : 0]) ?? null,
    hz: [...minutes].map(([m, v]) => [m, Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1000) / 1000]),
  };
  if (row.hz.length) savedUntil = row.hz.at(-1)[0];
  fs.appendFileSync(path.join(dir('history'), `${stockholmDate(new Date(row.t))}.ndjson`), `${JSON.stringify(row)}\n`);
  return row;
}

const averagesFile = () => path.join(dir('history'), 'prices.json');
const readAverages = () => { try { return JSON.parse(fs.readFileSync(averagesFile(), 'utf8')); } catch { return {}; } };

/** Keeps the average price of each of the last 30 days. Fetches only days that are missing. */
export async function saveAverages(today = stockholmDate(), load = pricesFor) {
  const saved = readAverages(), days = daysBefore(today, 30);
  const missing = days.filter((d) => !saved[d]);
  if (!missing.length) return 0;
  let added = 0;
  try {
    for (const d of missing) { saved[d] = dayAverages(await load(d)); added++; }
  } finally {
    if (added) fs.writeFileSync(averagesFile(), JSON.stringify(Object.fromEntries(days.filter((d) => saved[d]).map((d) => [d, saved[d]]))));
  }
  return added;
}

/** Fills every source, and yesterday for replay, so the first visitor does not have to wait. */
export function warmUp() {
  for (const job of [current(), frequency(), archive(stockholmDate(new Date(Date.now() - 86_400_000)))]) job.catch(() => {});
}

export function startRecorder() {
  const tick = () => Promise.all([record(), saveAverages()]).catch((e) => console.error(`[record] ${e.message}`));
  tick();
  const wait = QUARTER - (Date.now() % QUARTER);
  setTimeout(() => { tick(); setInterval(tick, QUARTER); }, wait);
}

export function parseSaved(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    // A crash can leave half a line at the end: skip it, keep the rest.
    try { const r = JSON.parse(line); const old = rows.get(r.t); rows.set(r.t, old ? { ...r, hz: [...new Map([...old.hz, ...r.hz])] } : r); } catch { /* not a full line */ }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

function readSaved(day) {
  const file = path.join(dir('history'), `${day}.ndjson`);
  return fs.existsSync(file) ? parseSaved(fs.readFileSync(file, 'utf8')) : [];
}

// When hosted, a GitHub job keeps the history on a branch of its own.
const { RENDER_GIT_REPO_SLUG, VERCEL_GIT_REPO_OWNER: OWNER, VERCEL_GIT_REPO_SLUG: NAME } = process.env;
const REPO = RENDER_GIT_REPO_SLUG ?? (OWNER && NAME ? `${OWNER}/${NAME}` : null);
const REMOTE = process.env.HISTORY_URL ?? (REPO ? `https://raw.githubusercontent.com/${REPO}/history/history` : null);
const remote = new Map();

async function fetchSaved(day) {
  if (!REMOTE) return [];
  const old = remote.get(day);
  if (old && Date.now() - old.at < 5 * 60_000) return old.rows;
  try {
    const res = await fetch(`${REMOTE}/${day}.ndjson`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
    const rows = res.ok ? parseSaved(await res.text()) : [];
    remote.set(day, { at: Date.now(), rows });
    if (remote.size > 60) remote.delete(remote.keys().next().value);
    return rows;
  } catch (e) {
    console.error(`[history ${day}] ${e.message}`);
    return old?.rows ?? [];
  }
}

async function saved(day) {
  return [...readSaved(day), ...(await fetchSaved(day))].sort((a, b) => a.t - b.t);
}

// The 30-day average, read at most once an hour. The first visitor waits for it, but not for long.
let usual = { at: 0, value: null, pending: null };
async function usualNow() {
  if (Date.now() - usual.at > (usual.value ? 60 : 2) * 60_000) {
    usual.at = Date.now();
    const get = REMOTE ? fetch(`${REMOTE}/prices.json`, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))) : Promise.resolve();
    usual.pending = get.catch((e) => console.error(`[average prices] ${e.message}`))
      .then((far) => { usual.value = usualPrices({ ...readAverages(), ...far }, stockholmDate()) ?? usual.value; })
      .finally(() => { usual.pending = null; });
  }
  if (!usual.value && usual.pending) await Promise.race([usual.pending, new Promise((r) => { setTimeout(r, 2000).unref(); })]);
  return usual.value;
}

/** Everything the pages show about right now. */
export async function current() {
  const [now, average] = await Promise.all([snapshot(), usualNow()]);
  return { ...now, usual: average };
}

/** Resolves once nothing is being fetched in the background. */
export const idle = () => Promise.allSettled([settled(), usual.pending]);

// ---- Reading

export class Busy extends Error {}

// Energy-Charts allows bursts of four and then two a minute for each endpoint.
let turns = 4, refilled = Date.now();
export function takeTurn(now = Date.now()) {
  turns = Math.min(4, turns + (now - refilled) / 32_000);
  refilled = now;
  if (turns < 1) throw new Busy('Too many different days at once');
  turns -= 1;
}

export function validDay(day, today = stockholmDate()) {
  const t = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T12:00:00Z`) : NaN;
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === day && day >= FIRST_DAY && day <= today;
}

const loading = new Map();

async function archive(day) {
  const file = path.join(dir('cache'), `${day}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!loading.has(day)) {
    takeTurn();
    const q = `country=se&start=${day}&end=${day}`;
    const api = (name) => getJson(`https://api.energy-charts.info/${name}?${q}`);
    loading.set(day, Promise.all([api('public_power'), api('cbpf'), api('co2eq').catch(() => null), pricesFor(day)])
      .then(([power, flows, carbon, prices]) => {
        const value = { points: archiveDay(power, flows, carbon), prices };
        if (!value.points.length) throw new Error('The archive has nothing for this day');
        // Figures for the last couple of days are still being corrected, so keep only older ones.
        if (Date.now() - Date.parse(`${day}T12:00:00Z`) > 3 * 86_400_000) fs.writeFileSync(file, JSON.stringify(value));
        return value;
      })
      .finally(() => setTimeout(() => loading.delete(day), 3 * 60 * 60_000).unref()));
    loading.get(day).catch(() => loading.delete(day));
  }
  return loading.get(day);
}

export async function dayData(day) {
  const samples = await saved(day);
  if (day !== stockholmDate()) return { day, ...(await archive(day)), samples };
  const s = await snapshot();
  const points = (s.production ?? []).map((p) => ({ ...p, countries: null, carbon: s.carbon?.find((c) => c.t === p.t)?.g ?? null }));
  return { day, points, prices: s.prices?.zones ?? null, samples };
}
