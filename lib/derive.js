// Pure functions that turn raw source responses into the numbers shown on the site.

import { outagesFor } from '../public/js/outages.js';

export { outagesFor };

const TZ = 'Europe/Stockholm';

/** SVK series ids on the production endpoint. 7 and 8 depend on cross-border readings. */
const SVK = { total: '1', nuclear: '2', water: '3', thermal: '4', wind: '5', other: '6', use: '7', netExport: '8' };

/** Largest believable change in net export between two points, in MW. */
export const MAX_JUMP = 3000;

export function stockholmDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// What net export reads before the cross-border readings have arrived: somewhere near -350 MW, and almost
// the same from one quarter to the next. Real exchange never stands that still for long.
const EMPTY = { from: -700, to: 100, drift: 15, step: 300 };

/** How many quarters at the end hold that empty reading instead of a real one. */
function emptyTail(points, live) {
  const v = points.map((p) => p.netExport).filter((x) => x !== null), inside = (x) => x >= EMPTY.from && x <= EMPTY.to;
  let i = v.length;
  while (i > 0 && inside(v[i - 1]) && (i === v.length || Math.abs(v[i] - v[i - 1]) <= EMPTY.drift)) i--;
  const run = v.length - i;
  if (!run) return 0;
  // Reached in small steps, or confirmed by the live flows, a single low value is real. Three alike are not.
  if (run < 3 && i > 0 && Math.abs(v[i] - v[i - 1]) <= EMPTY.step) return 0;
  if (run === 1 && live !== null && Math.abs(v[i] - live) <= 500) return 0;
  return run;
}

/**
 * SVK publishes production before its cross-border readings have arrived. Until they do,
 * net export reads about -350 MW and consumption is several GW too high. Production is
 * usable for those quarters, but consumption and net export are not.
 */
export function parseProduction(raw, liveNetExport = null) {
  const series = Object.fromEntries(raw.Data.map((s) => [s.id, new Map(s.data.map((d) => [d.x, d.y]))]));
  const get = (name, t) => series[SVK[name]]?.get(t);
  const points = [...(series[SVK.total]?.keys() ?? [])].sort((a, b) => a - b).map((t) => ({
    t,
    total: get('total', t),
    water: get('water', t) ?? 0,
    wind: get('wind', t) ?? 0,
    nuclear: get('nuclear', t) ?? 0,
    other: (get('thermal', t) ?? 0) + (get('other', t) ?? 0),
    use: get('use', t) ?? null,
    netExport: get('netExport', t) ?? null,
  })).filter((p) => p.total > 0);

  let empty = emptyTail(points, liveNetExport);
  for (const p of points.toReversed()) if (empty > 0 && p.netExport !== null) { p.netExport = null; p.use = null; empty--; }

  let last = null;
  for (const p of points) {
    if (p.netExport === null) { p.use = null; continue; }
    const nearLast = last === null || Math.abs(p.netExport - last) <= MAX_JUMP;
    const nearLive = liveNetExport !== null && Math.abs(p.netExport - liveNetExport) <= MAX_JUMP / 2;
    if (nearLast || nearLive) last = p.netExport;
    else { p.netExport = null; p.use = null; }
  }
  return points;
}

/**
 * Statnett gives each flow as Out -> In, positive in that direction, with exceptions: the
 * two links that meet SE4 from Lithuania and eastern Denmark carry the opposite sign.
 * Inferred on 16 December 2026 from Energy-Charts' physical flows (2-3 hours older) and SVK's
 * net export (about 80 minutes older). Recheck against readings from the same time.
 */
const REVERSED = new Set(['LT>SE4', 'SE4>DK2']);

const NEIGHBOUR = { NO1: 'NO', NO3: 'NO', NO4: 'NO', DK1: 'DK', DK2: 'DK', FI: 'FI', LT: 'LT', PL: 'PL', DE: 'DE' };

export function parseFlows(raw) {
  const links = [], sections = [];
  let asOf = 0;
  for (const f of raw) {
    const a = f.OutAreaElspotId, b = f.InAreaElspotId;
    const seA = a.startsWith('SE'), seB = b.startsWith('SE');
    if (!seA && !seB) continue;
    asOf = Math.max(asOf, f.MeasureDate);
    const mw = REVERSED.has(`${a}>${b}`) ? -f.Value : f.Value;
    if (seA && seB) sections.push({ from: a, to: b, mw: Math.round(mw) });
    else links.push({ zone: seA ? a : b, area: seA ? b : a, country: NEIGHBOUR[seA ? b : a], export: Math.round(seA ? mw : -mw) || 0 });
  }
  const countries = {};
  for (const l of links) countries[l.country] = (countries[l.country] ?? 0) + l.export;
  return { asOf, links, sections, countries, netExport: links.reduce((s, l) => s + l.export, 0) };
}

export function parsePrices(rows) {
  return rows.map((r) => ({ t: Date.parse(r.time_start), end: Date.parse(r.time_end), ore: Math.round(r.SEK_per_kWh * 10000) / 100 }));
}

export const priceAt = (rows, t) => rows?.find((r) => r.t <= t && t < r.end)?.ore ?? null;

export function parseFrequency(raw) {
  return raw.Measurements
    .map((hz, i) => [raw.StartPointUTC + i * raw.PeriodTickMs, hz])
    .filter(([, hz]) => hz > 45 && hz < 55);
}

/** Outages in force at `now`, newest message winning when a unit appears more than once. */
export function parseOutages(items, now = Date.now()) {
  const units = new Map();
  for (const m of items) {
    if (m.isOutdated || m.eventStatus !== 1) continue;
    for (const u of [...(m.productionUnits ?? []), ...(m.generationUnits ?? [])]) {
      if (!u.areaName?.startsWith('SE')) continue;
      const p = u.timePeriods.find((x) => Date.parse(x.eventStart) <= now && now < Date.parse(x.eventStop) && x.unavailableCapacity > 0);
      if (!p) continue;
      const published = Date.parse(m.publicationDate);
      if (units.get(u.eic)?.published > published) continue;
      units.set(u.eic, {
        plant: u.productionUnitName ?? u.name,
        unit: u.productionUnitName ? `${u.productionUnitName}, ${u.name}` : u.name, zone: u.areaName, fuel: u.fuelType,
        installed: u.installedCapacity, unavailable: p.unavailableCapacity,
        until: Date.parse(p.eventStop), planned: m.unavailabilityType === 2, published,
      });
    }
  }
  return [...units.values()].sort((a, b) => b.unavailable - a.unavailable);
}

/** Carbon intensity in g CO2e per kWh. Measured values run an hour or more late, then a forecast takes over. */
export function parseCarbon(raw) {
  return raw.unix_seconds
    .map((t, i) => ({ t: t * 1000, g: raw.co2eq[i] ?? raw.co2eq_forecast[i] ?? null, forecast: raw.co2eq[i] == null }))
    .filter((p) => p.g !== null);
}

/** Swedish power cuts in force now. Positions are rounded to about 1 km, since some affect a single home. */
export function parseCuts(raw, now = Date.now()) {
  const km = (v) => Math.round(v * 100) / 100;
  const list = raw.outages
    .filter((o) => o.country === 'SE' && o.lat != null && o.lon != null && !(Date.parse(o.start) > now))
    .map((o) => ({ lat: km(o.lat), lon: km(o.lon), area: o.area ?? o.place ?? null, operator: o.operator, customers: o.customers ?? null, planned: o.kind === 'planned', until: Date.parse(o.etr) || null }));
  const operators = raw.sources.filter((s) => s.country === 'SE' && s.ok && !s.stale).map((s) => s.operators);
  return { asOf: Date.parse(raw.generatedAt), list, operators, customers: list.reduce((n, o) => n + (o.customers ?? 0), 0) };
}

const OKG = 'oskarshamns-karnkraftverk';

/**
 * Output per nuclear plant. Oskarshamn 3 is measured by its owner. The rest of the metered
 * Swedish total is Forsmark and Ringhals together, shared between them when that can be done safely.
 */
export function nuclearOutput(total, oskarshamn, plants, outages) {
  if (oskarshamn == null) return {};
  const out = { [OKG]: { mw: Math.round(oskarshamn), measured: true } };
  if (total == null || !outages) return out;
  const rest = plants.filter((p) => p.fuel === 'nuclear' && p.slug !== OKG)
    .map((p) => ({ slug: p.slug, on: Math.max(0, p.mw - outagesFor(p, outages).reduce((n, o) => n + o.unavailable, 0)) }));
  const on = rest.reduce((n, p) => n + p.on, 0), left = Math.max(0, total - oskarshamn);
  if (!on || left > on * 1.1) return out;
  // Sharing by capacity is only right when everything in service runs near full power. A
  // reactor still climbing after a stop breaks it, so then give the two plants' sum alone.
  const full = left >= on * 0.97;
  for (const p of rest) out[p.slug] = full ? { mw: Math.round((left * p.on) / on), measured: false } : { together: Math.round(left) };
  return out;
}

/** Turns an archived Energy-Charts day into the same points the live site uses. Flow is positive for export. */
export function archiveDay(power, flows, carbon = null) {
  const pick = (names) => power.production_types.filter((s) => names.some((n) => s.name.startsWith(n))).map((s) => s.data);
  const sets = { water: pick(['Hydro']), wind: pick(['Wind onshore', 'Wind offshore']).slice(), nuclear: pick(['Nuclear']), other: pick(['Others', 'Fossil', 'Biomass', 'Waste', 'Solar']) };
  // "Wind onshore share" style series are percentages, not power.
  const shares = new Set(power.production_types.filter((s) => /share/i.test(s.name)).map((s) => s.data));
  const sum = (list, i) => list.filter((d) => !shares.has(d)).reduce((n, d) => n + (d[i] ?? 0), 0);
  const code = { Denmark: 'DK', Finland: 'FI', Germany: 'DE', Lithuania: 'LT', Norway: 'NO', Poland: 'PL' };
  const at = new Map(flows.unix_seconds.map((t, i) => [t, i]));
  const co2 = new Map((carbon?.unix_seconds ?? []).map((t, i) => [t, carbon.co2eq[i] ?? null]));
  return power.unix_seconds.map((t, i) => {
    const p = { t: t * 1000, ...Object.fromEntries(Object.entries(sets).map(([k, l]) => [k, Math.round(sum(l, i))])) };
    p.total = p.water + p.wind + p.nuclear + p.other;
    const j = at.get(t);
    const list = j === undefined ? [] : flows.countries.filter((c) => code[c.name] && c.data[j] != null).map((c) => [code[c.name], Math.round(-c.data[j] * 1000) || 0]);
    p.countries = list.length ? Object.fromEntries(list) : null;
    p.netExport = list.length ? list.reduce((n, [, v]) => n + v, 0) : null;
    p.use = p.netExport === null ? null : p.total - p.netExport;
    p.carbon = co2.get(t) ?? null;
    return p;
  }).filter((p) => p.nuclear > 0 && p.water > 0);
}

/** One price area's day from eSett's settled production, in MWh. Null unless every hour is in. */
export function settledDay(rows, day) {
  const list = rows.filter((r) => r.timestamp.slice(0, 10) === day);
  if (list.length < 23 || list.some((r) => !(r.total > 0))) return null;
  const add = (...keys) => Math.round(list.reduce((n, r) => n + keys.reduce((m, k) => m + (r[k] ?? 0), 0), 0));
  return { water: add('hydro'), wind: add('wind', 'windOffshore'), nuclear: add('nuclear'), other: add('thermal', 'solar', 'energyStorage', 'other') };
}

/** UTC start of a day in Stockholm. */
export function dayStart(day) {
  const noon = new Date(`${day}T12:00:00Z`);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(`${day}T00:00:00Z`)));
  return noon.getTime() - (12 + hour) * 3_600_000;
}

/** Average price in each area over one day, in öre. */
export const dayAverages = (zones) => Object.fromEntries(Object.entries(zones).map(([z, rows]) =>
  [z, Math.round((rows.reduce((n, r) => n + r.ore * (r.end - r.t), 0) / rows.reduce((n, r) => n + r.end - r.t, 0)) * 100) / 100]));

/** The `n` days before `today`, newest first. */
export const daysBefore = (today, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) - (i + 1) * 86_400_000).toISOString().slice(0, 10));

/** What power usually costs: the average of the last 30 days. Null with fewer than 20 of them. */
export function usualPrices(byDay, today) {
  const days = daysBefore(today, 30).map((d) => byDay?.[d]).filter(Boolean);
  if (days.length < 20) return null;
  return { days: days.length, zones: Object.fromEntries(Object.keys(days[0]).map((z) => [z, Math.round((days.reduce((n, d) => n + d[z], 0) / days.length) * 10) / 10])) };
}

/**
 * Which source problems to report. A source counts once it has failed `limit` checks in a row, so
 * a short hiccup says nothing. `open` holds the keys already reported.
 */
export function sourceAlerts(rows, before, open, limit = 3) {
  const bad = Object.fromEntries(rows.filter((r) => r.state !== 'ok').map((r) => [r.key, (before[r.key] ?? 0) + 1]));
  return { bad, report: rows.filter((r) => bad[r.key] >= limit && !open.includes(r.key)), solved: open.filter((k) => !bad[k]) };
}
