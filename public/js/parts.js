// Small pieces of markup that the server writes first and the browser then keeps up to date.
// Everything in them is our own text and numbers, never anything a visitor has typed.
import { TEXT, ZONES, formatters } from './i18n.js';
import { NORTH_ZONES, PRICE_COLORS, PRICE_LIMITS, priceColor, withTax } from './price.js';
import { dayMean, stretches } from './stretch.js';

const MIN = 60_000;

const svg = (body, size = 16) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICON = {
  late: svg('<path d="M8 2.5 14.5 13.5h-13zM8 6.5v3.2M8 11.7v.1"/>'),
  ok: svg('<path d="m3 8.5 3.2 3.2L13 5"/>'),
  down: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
  pause: svg('<path d="M5.5 3.5v9M10.5 3.5v9"/>'),
  chevron: svg('<path d="m4 10 4-4 4 4"/>'),
  search: svg('<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>'),
  // Far below, below, about, above and far above the average.
  level: ['<path d="m4 3.5 4 4 4-4M4 8.5l4 4 4-4"/>', '<path d="m4 6 4 4 4-4"/>', '<path d="M3.5 8h9"/>', '<path d="m4 10 4-4 4 4"/>', '<path d="m4 7.5 4-4 4 4M4 12.5l4-4 4 4"/>'].map((b) => svg(b)),
};

/**
 * After how many minutes each reading counts as delayed. Production normally runs 30 to 90 minutes late.
 * Consumption waits for cross-border readings, which come an hour at a time: up to two hours old is normal.
 */
export const LATE = { production: 90, use: 150, flows: 15, freq: 5, cuts: 45 };

export function agoText(t, lang, now = Date.now()) {
  const A = TEXT[lang].age, m = Math.max(0, Math.round((now - t) / MIN));
  if (m < 2) return A.now;
  return m < 60 ? A.min(m) : A.hour(Math.floor(m / 60), m % 60);
}

/** A clock time, how old it is, and a mark when it is later than usual. */
export function stamp(t, lang, { now = Date.now(), limit = Infinity } = {}) {
  if (t == null) return TEXT[lang].unavailable;
  const f = formatters(lang), late = now - t > limit * MIN;
  const clock = `${f.day(t) === f.day(now) ? '' : `${f.day(t)} `}${f.time(t)}`;
  return `${late ? ICON.late : ''}<time datetime="${new Date(t).toISOString()}">${clock}</time> · ${agoText(t, lang, now)}${late ? ` · <b>${TEXT[lang].age.late}</b>` : ''}`;
}

/** The time of every reading on the page, by name. */
export function readings(snap, freq = null) {
  const use = snap.production?.findLast((p) => p.use !== null);
  return { production: snap.production?.at(-1)?.t ?? null, use: use?.t ?? null, flows: snap.flows?.asOf ?? null, cuts: snap.cuts?.asOf ?? null, freq: freq?.at(-1)?.[0] ?? null };
}
export const age = (key, times, lang, now) => `<span class="age" data-age="${key}">${stamp(times[key], lang, { now, limit: LATE[key] })}</span>`;

/** Updates every age on the page. */
export function refreshAges(times, lang) {
  for (const e of document.querySelectorAll('[data-age]')) {
    const html = stamp(times[e.dataset.age], lang, { limit: LATE[e.dataset.age] });
    if (e.dataset.html !== html) { e.innerHTML = html; e.dataset.html = html; }
  }
}

// ---- The four key figures

const QUARTERS = 24; // six hours

function spark(points) {
  if (points.length < 2) return '<svg class="spark" viewBox="0 0 96 32" aria-hidden="true"></svg>';
  const v = points.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), t0 = points[0][0], t1 = points.at(-1)[0];
  const xy = points.map(([t, y]) => [2 + (90 * (t - t0)) / (t1 - t0), hi === lo ? 16 : 28 - (24 * (y - lo)) / (hi - lo)].map((n) => n.toFixed(1)));
  return `<svg class="spark" viewBox="0 0 96 32" aria-hidden="true"><path d="M${xy.map((p) => p.join(' ')).join('L')}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${xy.at(-1)[0]}" cy="${xy.at(-1)[1]}" r="2.5" fill="currentColor"/></svg>`;
}

/** Production, consumption, net and carbon, in the order they explain each other. */
export function kpis(snap, lang, now = Date.now()) {
  const T = TEXT[lang], D = T.dash, f = formatters(lang);
  const rows = snap.production ?? [], series = (pick, list = rows) => list.map((p) => [p.t, pick(p)]).filter((p) => p[1] !== null).slice(-QUARTERS - 1);
  const signed = (mw) => `${mw > 0 ? '+' : mw < 0 ? '−' : ''}${f.power(mw)}`;
  const net = series((p) => p.netExport), done = snap.carbon?.filter((c) => c.t <= now) ?? [];
  const grams = (v) => `${f.num(v)} g`;
  const one = (label, points, value, unit, foot, show) => {
    // Compared with three hours earlier, or with the first reading of the day.
    const last = points.at(-1), then = last && (points.findLast((p) => p[0] <= last[0] - 180 * MIN) ?? points[0]);
    const gap = last && then !== last ? last[1] - then[1] : null;
    const still = gap !== null && show(Math.abs(gap)) === show(0);
    const trend = gap === null ? T.trend.none : still ? T.trend.flat(f.time(then[0])) : (gap > 0 ? T.trend.up : T.trend.down)(show(Math.abs(gap)), f.time(then[0]));
    return `<li><h3>${label}</h3><p class="fig">${value ?? '–'}${value && unit ? ` <small>${unit}</small>` : ''}</p>${spark(points)}<p class="trend">${gap === null ? '' : ICON.level[still ? 2 : gap > 0 ? 3 : 1]}${trend}</p><p class="age">${foot}</p></li>`;
  };
  const last = rows.at(-1), used = rows.findLast((p) => p.use !== null), c = done.at(-1);
  const at = (t, key) => stamp(t ?? null, lang, { now, limit: LATE[key] });
  const flow = snap.flows;
  const real = snap.carbon?.findLast((p) => !p.forecast);
  return [
    one(D.produced, series((p) => p.total), last && f.power(last.total), '', at(last?.t, 'production'), (v) => f.power(v)),
    one(D.used, series((p) => p.use), used && f.power(used.use), '', at(used?.t, 'use'), (v) => f.power(v)),
    one(D.net, flow ? [...net.filter((p) => p[0] < flow.asOf), [flow.asOf, flow.netExport]] : net, flow && signed(flow.netExport), flow ? (flow.netExport < 0 ? T.importWord : T.exportWord) : '', at(flow?.asOf, 'flows'), (v) => f.power(v)),
    one(T.carbon, series((p) => p.g, done), c && grams(c.g), c ? '/kWh' : '', c ? (c.forecast ? `${T.age.forecast[0].toUpperCase()}${T.age.forecast.slice(1)}, ${T.age.until(real ? f.time(real.t) : '–')}` : at(c.t)) : T.unavailable, grams),
  ].join('');
}

// ---- Price

/** Five fixed steps with their limits in figures. */
export const priceLegend = (lang, pay = false) => `<b>${TEXT[lang].legend(pay)}</b><ol>${PRICE_COLORS.map((c, i) => `<li><i style="background:${c}"></i>${i === 0 ? '0' : PRICE_LIMITS[i - 1]}${i === PRICE_COLORS.length - 1 ? '+' : ''}</li>`).join('')}</ol>`;

/** The icon and words for a comparison with the average, where `level` runs from -2 to 2. */
export const levelHtml = (level, lang) => `${ICON.level[level + 2]}${TEXT[lang].usual[level + 2]}`;

// ---- Flow through the cuts

const CUTS = [['SE1', 'SE2', 1], ['SE2', 'SE3', 2], ['SE3', 'SE4', 4]];

export function cutFlow(snap, lang, now = Date.now()) {
  const T = TEXT[lang], f = formatters(lang);
  const price = (z) => snap.prices?.zones[z]?.find((r) => r.t <= now && now < r.end)?.ore ?? null;
  const area = (z) => `<li class="area" style="background:${priceColor(price(z))}"><span><b>${ZONES[z]}</b> ${z}</span><b>${price(z) === null ? '–' : f.ore(price(z))}</b></li>`;
  const cut = ([a, b, n]) => {
    const s = snap.flows?.sections.find((x) => x.from === a && x.to === b), mw = s?.mw ?? null, w = mw === null ? 0 : 2 + Math.min(14, Math.abs(mw) / 600);
    const arrow = mw === null ? '' : `<g${mw < 0 ? ' transform="rotate(180 24 28)"' : ''}><path d="M24 4V${44 - w / 2}" stroke-width="${w.toFixed(1)}"/><path d="M${24 - 8 - w / 2} ${40 - w / 2} 24 54 ${24 + 8 + w / 2} ${40 - w / 2}z" stroke="none" fill="currentColor"/></g>`;
    return `<li class="cut"><svg viewBox="0 0 48 56" width="48" height="56" stroke="currentColor" fill="none" aria-hidden="true">${arrow}</svg><span><b>${mw === null ? T.unavailable : f.power(mw)}</b><small>${T.flow.cut(n)}${mw === null ? '' : `, ${mw < 0 ? T.north : T.south}`}</small></span></li>`;
  };
  return Object.keys(ZONES).flatMap((z, i) => [area(z), ...(CUTS[i] ? [cut(CUTS[i])] : [])]).join('');
}

// ---- Tomorrow

const taxed = (rows, zone, pay) => (pay ? rows.map((r) => ({ ...r, ore: withTax(r.ore, r.t, NORTH_ZONES.has(zone)) })) : rows);

/** 1 when tomorrow is clearly dearer than today, -1 when clearly cheaper, 0 when about the same. */
export const compareDays = (today, next) => (Math.abs(next - today) < Math.max(3, Math.abs(today) * 0.05) ? 0 : Math.sign(next - today));

/** Tomorrow's average in each area next to today's, or when to expect it. Takes the same room either way. */
export function tomorrowHtml(snap, lang, { now = Date.now(), pay = false } = {}) {
  const T = TEXT[lang], M = T.tomorrow, f = formatters(lang), next = snap.prices?.tomorrow;
  if (!snap.prices) return `<p>${T.unavailable}</p>`;
  if (!next) {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }).format(now));
    return `<p>${hour < 14 ? M.wait : M.late}</p>`;
  }
  const rows = Object.keys(ZONES).map((z) => {
    const a = dayMean(taxed(snap.prices.zones[z], z, pay)), b = dayMean(taxed(next[z], z, pay));
    return { z, a, b, way: compareDays(a, b), low: stretches(next[z], 0, 3)?.low };
  });
  const names = (way) => new Intl.ListFormat(T.locale).format(rows.filter((r) => r.way === way).map((r) => ZONES[r.z]));
  const all = rows.every((r) => r.way === rows[0].way) ? rows[0].way : null;
  const line = all === 0 ? M.same : all ? M.all(all < 0 ? M.less : M.more) : M.some(names(-1), names(1));
  return `<p>${line}</p><ul class="days">${rows.map((r) => `<li><span>${ZONES[r.z]} <small>${r.z}</small></span><b>${f.ore(r.b)}</b><span class="level">${ICON.level[r.way + 2]}${r.way ? (r.way < 0 ? M.down : M.up)(f.ore(Math.abs(r.b - r.a))) : M.flat}</span><small>${r.low ? M.best(f.time(r.low.from), f.time(r.low.to)) : ''}</small></li>`).join('')}</ul>`;
}

/** The mean price of each hour, today and tomorrow, as table rows. */
export function hoursHtml(today, next, lang, north, pay) {
  const T = TEXT[lang], M = T.tomorrow, f = formatters(lang);
  const byHour = (rows) => { const m = new Map(); for (const r of rows ?? []) { const h = f.time(r.t).slice(0, 2); m.set(h, [...(m.get(h) ?? []), r]); } return m; };
  const a = byHour(today), b = byHour(next), sep = f.time(0).slice(2, 3);
  const cell = (rows) => `<td>${rows ? f.num(dayMean(pay ? rows.map((r) => ({ ...r, ore: withTax(r.ore, r.t, north) })) : rows)) : '–'}</td>`;
  return `<table><thead><tr><th scope="col">${M.hour}</th><th scope="col">${M.today}</th><th scope="col">${M.short}</th></tr></thead><tbody>${[...new Set([...a.keys(), ...b.keys()])].sort().map((h) => `<tr><th scope="row">${h}${sep}00</th>${cell(a.get(h))}${cell(b.get(h))}</tr>`).join('')}</tbody></table>`;
}
