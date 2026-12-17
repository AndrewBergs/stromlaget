// Replay of any day: turns a day from /api/day into snapshots the map already knows how to draw.
import { TEXT, formatters } from './i18n.js';
import { clearLink, shareButton } from './share.js';

const NEIGHBOUR = { NO1: 'NO', NO3: 'NO', NO4: 'NO', DK1: 'DK', DK2: 'DK', FI: 'FI', LT: 'LT', PL: 'PL', DE: 'DE' };

/** One moment as a snapshot. Parts that were never saved are null or empty, not guessed. */
export function frameAt(day, i) {
  const p = day.points[i];
  const gap = (x) => Math.abs(x.t - p.t);
  // GitHub's timer can run late, so accept the nearest reading within a quarter of an hour.
  const s = day.samples.filter((x) => gap(x) <= 15 * 60_000).sort((a, b) => gap(a) - gap(b))[0] ?? null;
  const links = s?.links?.map(([zone, area, mw]) => ({ zone, area, country: NEIGHBOUR[area], export: mw })) ?? [];
  const summed = {};
  for (const l of links) summed[l.country] = (summed[l.country] ?? 0) + l.export;
  const countries = links.length ? summed : p.countries ?? {};
  const net = links.length ? links.reduce((n, l) => n + l.export, 0) : p.netExport;
  return {
    production: [p],
    prices: day.prices && { zones: day.prices },
    flows: net === null ? null : { asOf: p.t, links, sections: s?.sections?.map(([from, to, mw]) => ({ from, to, mw })) ?? [], countries, netExport: net },
    nuclear: Object.fromEntries(Object.entries(s?.nuclear ?? {}).map(([k, mw]) => [k, { mw, measured: k.startsWith('oskarshamn') }])),
    cuts: s?.cuts ? { list: s.cuts.map(([lat, lon, customers, planned]) => ({ lat, lon, customers, planned: !!planned, area: null, operator: '', until: null })), operators: [], customers: s.cuts.reduce((n, c) => n + (c[2] ?? 0), 0) } : null,
    carbon: p.carbon == null ? null : [{ t: p.t, g: p.carbon, forecast: false }],
    outages: null,
    hz: day.samples.flatMap((x) => x.hz).findLast(([t]) => t <= p.t + 60_000 && t > p.t - 5 * 60_000)?.[1] ?? null,
  };
}

export function setUpReplay({ lang, show, live, toggled }) {
  const T = TEXT[lang], R = T.replay, f = formatters(lang);
  const $ = (id) => document.getElementById(id);
  const form = $('replay'), btn = $('replaybtn'), slider = $('re-time');
  let day = null, timer = null, asked = 0, startAt = null;
  const clock = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(t);
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date());
  const stop = () => { clearInterval(timer); timer = null; $('re-play').textContent = R.play; };
  const draw = () => {
    if (!day) return;
    const i = Number(slider.value), p = day.points[i];
    $('re-at').textContent = f.time(p.t);
    slider.setAttribute('aria-valuetext', f.time(p.t));
    show(frameAt(day, i), p.t);
  };
  async function load(tries = 0) {
    const turn = ++asked;
    stop();
    if (!tries) $('re-note').textContent = R.loading;
    const res = await fetch(`/api/day/${$('re-day').value}`).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (turn !== asked) return;
    if (data?.busy && tries < 8) {
      $('re-note').textContent = R.busy;
      setTimeout(() => { if (turn === asked && !form.hidden) load(tries + 1); }, 12_000);
      return;
    }
    if (!res?.ok || !data?.points?.length) { $('re-note').textContent = R.failed; return; }
    day = data;
    slider.max = day.points.length - 1;
    // A shared link names a time of day. Anything else starts at midnight.
    slider.value = Math.max(0, startAt ? day.points.findLastIndex((p) => clock(p.t) <= startAt) : 0);
    startAt = null;
    $('re-note').textContent = day.samples.length < day.points.length / 2 ? R.partial : '';
    draw();
  }
  const open = (on) => {
    form.hidden = !on;
    btn.setAttribute('aria-pressed', on);
    toggled(on);
    if (on) {
      $('re-day').max = today();
      $('re-day').value ||= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(Date.now() - 86_400_000);
      load();
    } else { stop(); asked++; day = null; live(); }
  };
  btn.addEventListener('click', () => { clearLink(); open(form.hidden); });
  shareButton($('re-share'), lang, () => ({ dag: $('re-day').value, tid: clock(day?.points[Number(slider.value)].t ?? Date.now()) }));
  $('re-live').addEventListener('click', () => { clearLink(); open(false); btn.focus(); });
  $('re-day').addEventListener('change', () => { if ($('re-day').checkValidity() && $('re-day').value) { clearLink(); load(); } });
  slider.addEventListener('input', () => { stop(); draw(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  $('re-play').addEventListener('click', () => {
    if (timer) return stop();
    if (!day) return;
    if (Number(slider.value) >= Number(slider.max)) slider.value = 0;
    $('re-play').textContent = R.pause;
    timer = setInterval(() => {
      if (Number(slider.value) >= Number(slider.max)) return stop();
      slider.value = Number(slider.value) + 1;
      draw();
    }, 250);
  });
  /** Opens a day from a link, at the given time. */
  return (date, time) => {
    $('re-day').max = today();
    if (date < $('re-day').min || date > today()) return;
    $('re-day').value = date; startAt = time;
    if (form.hidden) open(true); else load();
  };
}
