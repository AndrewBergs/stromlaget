// Fetches each upstream source on demand and keeps the last good answer.
import fs from 'node:fs';
import { archiveDay, nuclearOutput, parseCarbon, parseCuts, parseFlows, parseFrequency, dayStart, parseOutages, parsePrices, parseProduction, settledDay, stockholmDate } from './derive.js';

const MIN = 60_000;
export const PLANTS = JSON.parse(fs.readFileSync(new URL('../data/plants.json', import.meta.url), 'utf8'));
const iso = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';

export async function getJson(url, timeout = 20_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const store = new Map();

// Production, flows and prices are what the pages are about. The rest can be filled in a minute later.
const VITAL = 6000, EXTRA = 1500;

/**
 * Returns a cached value, refreshing it once it is older than `ttl`. Nothing is fetched
 * unless a visitor asks. If a refresh fails the last good value is kept, with its own
 * time, and the error is shown on the status page. `wait` is how long a page may be held up for it.
 */
async function cached(key, ttl, load, wait = VITAL) {
  const s = store.get(key) ?? { value: null, fetchedAt: 0, triedAt: 0, error: null, pending: null };
  store.set(key, s);
  const due = Date.now() - s.triedAt > (s.error ? Math.min(ttl, MIN) : ttl);
  if (due && !s.pending) {
    s.triedAt = Date.now();
    s.pending = load()
      .then((v) => { s.value = v; s.fetchedAt = Date.now(); s.error = null; })
      .catch((e) => { s.error = e.message; console.error(`[${key}] ${e.message}`); })
      .finally(() => { s.pending = null; });
  }
  // Without a recent answer, wait a little, but never let one slow source hold up the page. An old
  // answer is common where the server only runs while someone is visiting. A source that has just
  // failed is tried again without waiting, or every page would be slow for as long as it is down.
  const old = Date.now() - s.fetchedAt > ttl + 5 * MIN;
  if (old && s.pending && !s.error) await Promise.race([s.pending, new Promise((r) => { setTimeout(r, wait).unref(); })]);
  return s.value;
}

/** Resolves once every refresh now under way has ended. */
export const settled = () => Promise.allSettled([...store.values()].map((s) => s.pending));

const flows = () => cached('flows', MIN, async () => parseFlows(await getJson('https://driftsdata.statnett.no/restapi/PhysicalFlowMap/GetFlow')));

const production = () => {
  const day = stockholmDate();
  return cached('production', 5 * MIN, async () => {
    try {
      const [raw, live] = await Promise.all([
        getJson(`https://www.svk.se/services/controlroom/v2/production?date=${day}&countryCode=SE`),
        flows(),
      ]);
      const points = parseProduction(raw, live?.netExport ?? null);
      if (!points.length) throw new Error('No production readings yet today');
      return points;
    } catch (e) {
      // A fresh enough answer beats switching source back and forth.
      const prev = store.get('production')?.value;
      if (prev && stockholmDate(new Date(prev.at(-1).t)) === day && Date.now() - prev.at(-1).t < 120 * MIN) throw e;
      console.error(`[production] ${e.message}, using Energy-Charts`);
      const q = `country=se&start=${day}&end=${day}`;
      const points = archiveDay(...await Promise.all([getJson(`https://api.energy-charts.info/public_power?${q}`), getJson(`https://api.energy-charts.info/cbpf?${q}`)]));
      if (!points.length) throw e;
      return Object.assign(points, { backup: true });
    }
  });
};

export async function pricesFor(day) {
  const [y, m, d] = day.split('-');
  const zones = await Promise.all(['SE1', 'SE2', 'SE3', 'SE4'].map(async (z) =>
    [z, parsePrices(await getJson(`https://www.elprisetjustnu.se/api/v1/prices/${y}/${m}-${d}_${z}.json`))]));
  return Object.fromEntries(zones);
}

const tomorrow = () => {
  const day = stockholmDate(new Date(dayStart(stockholmDate()) + 36 * 60 * MIN));
  return cached('tomorrow', 10 * MIN, async () => {
    const prev = store.get('tomorrow')?.value;
    if (prev?.day === day && prev.zones) return prev;
    // Set around 13:00; until then the file does not exist.
    return { day, zones: Date.now() > dayStart(stockholmDate()) + 12.9 * 60 * MIN ? await pricesFor(day).catch(() => null) : null };
  });
};

const prices = () => {
  const day = stockholmDate();
  return cached(`prices`, 10 * MIN, async () => {
    const prev = store.get('prices')?.value;
    if (prev?.day === day) return prev;
    return { day, zones: await pricesFor(day) };
  });
};

/** Today's prices alone, for the picture shown with shared links. */
export { prices as dayPrices };

const AREAS = ['44P', '45N', '46L', '47J'].map((a) => `areas=10Y1001A1001A${a}`).join('&');
const umm = () => cached('outages', 10 * MIN, async () => {
  const url = `https://ummapi.nordpoolgroup.com/messages?limit=2000&messageTypes=ProductionUnavailability&status=Active&${AREAS}`;
  return (await getJson(url, 40_000)).items;
}, EXTRA);

// Statnett serves at most one hour, with a new value about every 10 seconds. Keep that
// hour here and only ask for what is missing.
let hour = [];
const frequencyHour = () => cached('frequency', 10_000, async () => {
  const from = Math.max(hour.at(-1)?.[0] ?? 0, Date.now() - 60 * MIN + 5000);
  const raw = await getJson(`https://driftsdata.statnett.no/restapi/Frequency/BySecond?From=${iso(from)}`);
  const last = hour.at(-1)?.[0] ?? 0;
  const fresh = parseFrequency(raw).filter(([t], i) => i % 10 === 0 && t >= last + 10_000);
  hour = [...hour, ...fresh].filter(([t]) => t > Date.now() - 60 * MIN);
  if (!hour.length) throw new Error('No frequency readings');
  return hour;
});

// A 1.5 by 2 degree grid over Sweden and its seas.
export const GRID = { west: 6, south: 54, dx: 2, dy: 1.5, nx: 11, ny: 12 };
const wind = () => cached('wind', 60 * MIN, async () => {
  const lat = [], lon = [];
  for (let j = 0; j < GRID.ny; j++) for (let i = 0; i < GRID.nx; i++) { lat.push(GRID.south + j * GRID.dy); lon.push(GRID.west + i * GRID.dx); }
  const rows = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_100m,wind_direction_100m&wind_speed_unit=ms`);
  const uv = rows.map(({ current: c }) => {
    const a = (c.wind_direction_100m * Math.PI) / 180;
    return [-c.wind_speed_100m * Math.sin(a), -c.wind_speed_100m * Math.cos(a)].map((v) => Math.round(v * 10) / 10);
  });
  return { ...GRID, asOf: Date.parse(`${rows[0].current.time}Z`), uv };
});

const carbon = () => cached('carbon', 10 * MIN, async () => {
  const points = parseCarbon(await getJson(`https://api.energy-charts.info/co2eq?country=se&start=${stockholmDate()}&end=${stockholmDate()}`));
  if (!points.length) throw new Error('No carbon readings yet today');
  return points;
}, EXTRA);

const okg = () => cached('okg', 5 * MIN, async () => {
  const r = await getJson('https://okg.se/.netlify/functions/getReactorOutput');
  if (!Number.isFinite(r.value)) throw new Error('No reactor reading');
  return { mw: Math.max(0, r.value), t: Date.parse(r.timestamp) };
}, EXTRA);

const cuts = () => cached('cuts', 10 * MIN, async () => {
  const v = parseCuts(await getJson('https://powercut.io/api/now.json', 40_000));
  if (!v.operators.length) throw new Error('No Swedish grid company is reporting');
  return v;
}, EXTRA);

/** Live output counts only while it is recent: an old reading is worse than none. */
const recentReactor = (r) => (r && Date.now() - r.t < 60 * MIN ? r.mw : null);

export async function snapshot() {
  const [f, p, pr, o, c, k, r, tm] = await Promise.all([flows(), production(), prices(), umm(), carbon(), cuts(), okg(), tomorrow()]);
  const outages = o ? parseOutages(o) : null;
  return {
    generatedAt: Date.now(),
    flows: f,
    production: p,
    prices: pr && { ...pr, tomorrow: tm && tm.day > pr.day ? tm.zones : null },
    outages,
    carbon: c,
    cuts: k,
    nuclear: nuclearOutput(p?.at(-1)?.nuclear ?? null, recentReactor(r), PLANTS, outages),
  };
}

export const frequency = frequencyHour;

const EIC = { SE1: '44P', SE2: '45N', SE3: '46L', SE4: '47J' };

/** Production in each price area on the latest day that is settled in full. */
export const areas = () => cached('areas', 60 * MIN, async () => {
  for (let back = 1; back <= 5; back++) {
    const day = stockholmDate(new Date(dayStart(stockholmDate()) + (12 - 24 * back) * 60 * MIN));
    const from = dayStart(day), span = `start=${new Date(from).toISOString()}&end=${new Date(from + 25 * 60 * MIN).toISOString()}`;
    const zones = await Promise.all(Object.entries(EIC).map(async ([z, c]) =>
      [z, settledDay(await getJson(`https://api.opendata.esett.com/EXP16/Aggregate?${span}&mba=10Y1001A1001A${c}&resolution=hour`), day)]));
    if (zones.every(([, v]) => v)) return { day, zones: Object.fromEntries(zones) };
  }
  throw new Error('No settled day in the last five');
});

export { wind };

/** Each source with the age beyond which its newest data counts as late. */
const SOURCES = [
  { key: 'production', name: 'Svenska kraftnät', url: 'https://www.svk.se/om-kraftsystemet/kontrollrummet/', late: 180, asOf: (v) => v.at(-1).t },
  { key: 'flows', name: 'Statnett', url: 'https://driftsdata.statnett.no/', late: 15, asOf: (v) => v.asOf },
  { key: 'frequency', name: 'Statnett', url: 'https://driftsdata.statnett.no/', late: 5, asOf: (v) => v.at(-1)[0] },
  { key: 'prices', name: 'Elpriset just nu', url: 'https://www.elprisetjustnu.se/', late: 0, asOf: (v) => v.zones.SE3.findLast((r) => r.t <= Date.now())?.t, valid: (v) => v.day === stockholmDate() },
  { key: 'outages', name: 'Nord Pool UMM', url: 'https://umm.nordpoolgroup.com/', late: 60, asOf: () => store.get('outages').fetchedAt },
  { key: 'okg', name: 'OKG', url: 'https://www.okg.se/', late: 60, asOf: (v) => v.t },
  { key: 'carbon', name: 'Energy-Charts', url: 'https://www.energy-charts.info/', late: 360, asOf: (v) => v.findLast((p) => !p.forecast)?.t ?? null },
  { key: 'cuts', name: 'powercut.io', url: 'https://powercut.io/se/', late: 45, asOf: (v) => v.asOf },
  { key: 'areas', name: 'eSett', url: 'https://opendata.esett.com/', late: 4 * 24 * 60, asOf: (v) => dayStart(v.day) + 12 * 60 * MIN },
  { key: 'wind', name: 'Open-Meteo', url: 'https://open-meteo.com/', late: 150, asOf: (v) => v.asOf },
];

export async function status() {
  await Promise.all([snapshot(), frequency(), wind(), areas()]);
  return SOURCES.map(({ key, name, url, late, asOf, valid }) => {
    const s = store.get(key);
    const t = s?.value ? asOf(s.value) : null;
    const fresh = t !== null && (valid ? valid(s.value) : Date.now() - t < late * MIN);
    const spare = s?.value?.backup;
    return { key, name: spare ? 'Energy-Charts' : name, url: spare ? 'https://www.energy-charts.info/' : url, asOf: t, state: t === null ? 'down' : fresh ? 'ok' : 'late', error: s?.error ?? null };
  });
}
