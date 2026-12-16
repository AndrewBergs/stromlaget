import { formatters } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
const html = (tag, text) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; };

/** Round tick values covering [lo, hi]. */
export function niceTicks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Times on round clock values. Stockholm is a whole number of hours from UTC. */
function timeTicks(a, b, most) {
  const offset = (Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }).format(a)) - new Date(a).getUTCHours() + 24) % 24 * 3_600_000;
  const step = [5, 10, 15, 30, 60, 120, 180, 240, 360, 720].map((m) => m * 60_000).find((s) => (b - a) / s <= most) ?? 86_400_000;
  const out = [];
  for (let t = Math.ceil((a + offset) / step) * step - offset; t <= b; t += step) out.push(t);
  return out;
}

const observer = globalThis.ResizeObserver && new ResizeObserver((es) => es.forEach((e) => { const c = e.target._chart; if (c && Math.abs(c.width - e.contentRect.width) > 1) lineChart(e.target, c.options); }));

/**
 * Line or stacked-area chart with a crosshair that also works from the keyboard.
 * Points are [time, value]; a null value leaves a gap.
 */
export function lineChart(box, options) {
  const { lang, series, stacked = false, step = false, height = 220, band, zero, marker, fmt, xTicks = 5, legend = false } = options;
  const f = formatters(lang);
  const width = box.clientWidth;
  box._chart = { width, options };
  observer?.observe(box);
  if (!width || !series[0].points.length) return;

  const times = series[0].points.map((p) => p[0]);
  const [x0, x1] = options.x ?? [times[0], times.at(-1)];
  const stacks = times.map(() => 0);
  const layers = series.map((s) => ({ ...s, vals: s.points.map(([, v], i) => { if (!stacked) return [0, v]; const a = stacks[i]; stacks[i] += v; return [a, stacks[i]]; }) }));
  const all = layers.flatMap((l) => l.vals.map((v) => v[1]).filter((v) => v !== null));
  const ticks = options.ticks ?? niceTicks(options.y?.[0] ?? Math.min(0, ...all), options.y?.[1] ?? Math.max(...all), height < 150 ? 3 : 4);
  const [y0, y1] = options.y ?? [ticks[0], ticks.at(-1)];
  const label = options.tickFmt ?? fmt;
  const m = { l: 10 + 7 * Math.max(...ticks.map((t) => label(t).length)), r: 8, t: 10, b: 22 };
  const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (width - m.l - m.r);
  const Y = (v) => m.t + (1 - (Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0)) * (height - m.t - m.b);

  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', tabindex: 0, 'aria-label': options.label ?? series.map((s) => s.label).join(', ') });
  if (band) root.append(svg('rect', { x: m.l, width: width - m.l - m.r, y: Y(band[1]), height: Y(band[0]) - Y(band[1]), fill: '#a9bcb8', opacity: 0.1 }));
  for (const t of ticks) {
    root.append(svg('line', { class: 'grid', x1: m.l, x2: width - m.r, y1: Y(t), y2: Y(t) }));
    root.append(svg('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, label(t)));
  }
  if (zero) root.append(svg('line', { x1: m.l, x2: width - m.r, y1: Y(0), y2: Y(0), stroke: '#a9bcb8' }));
  for (const t of timeTicks(x0, x1, xTicks)) {
    const x = X(t), near = 18;
    root.append(svg('text', { x, y: height - 4, 'text-anchor': x - m.l < near ? 'start' : width - m.r - x < near ? 'end' : 'middle' }, f.time(t)));
  }
  const trace = (vals, pick, reverse) => {
    let d = '', pen = false;
    const idx = vals.map((_, i) => i); if (reverse) idx.reverse();
    for (const i of idx) {
      const v = vals[i][pick];
      if (v === null) { pen = false; continue; }
      d += pen ? (step ? `H${X(times[i]).toFixed(1)}V${Y(v).toFixed(1)}` : `L${X(times[i]).toFixed(1)} ${Y(v).toFixed(1)}`) : `M${X(times[i]).toFixed(1)} ${Y(v).toFixed(1)}`;
      pen = true;
    }
    if (step && pen && !reverse && options.end) d += `H${X(options.end).toFixed(1)}`;
    return d;
  };
  for (const l of layers) {
    if (stacked) root.append(svg('path', { d: `${trace(l.vals, 1)}${trace(l.vals, 0, true).replace('M', 'L')}Z`, fill: l.color, stroke: '#0a1a1f', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    else root.append(svg('path', { d: trace(l.vals, 1), fill: 'none', stroke: l.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  if (marker && marker.t >= x0 && marker.t <= x1) root.append(svg('line', { x1: X(marker.t), x2: X(marker.t), y1: m.t, y2: height - m.b, stroke: '#a9bcb8', 'stroke-dasharray': '6 4', 'stroke-width': 1.5 }));

  const cross = svg('line', { y1: m.t, y2: height - m.b, stroke: '#edf3ee', visibility: 'hidden' });
  root.append(cross);
  const tip = html('div'); tip.className = 'tip'; tip.hidden = true;
  let cur = times.length - 1;
  const show = (i) => {
    cur = Math.max(0, Math.min(times.length - 1, i));
    const x = X(times[cur]);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    const rows = (stacked ? [...series].reverse() : series).map((s) => {
      const row = html('div'), key = html('i'), v = s.points[cur][1];
      key.style.background = s.color;
      row.append(key, html('b', v === null ? '–' : fmt(v)), html('span', s.label));
      return row;
    });
    tip.replaceChildren(html('span', f.time(times[cur])), ...rows);
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = `${x + 12 + w > width ? Math.max(0, x - w - 12) : x + 12}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  root.addEventListener('pointermove', (e) => {
    const t = x0 + ((e.clientX - root.getBoundingClientRect().left - m.l) / (width - m.l - m.r)) * (x1 - x0);
    let best = 0;
    times.forEach((q, i) => { if (Math.abs(q - t) < Math.abs(times[best] - t)) best = i; });
    show(best);
  });
  root.addEventListener('pointerleave', hide);
  root.addEventListener('blur', hide);
  root.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(cur + d); } else if (e.key === 'Escape') hide(); });

  const parts = [];
  if (legend) {
    const ul = html('ul'); ul.className = 'legend';
    for (const s of series) { const li = html('li'), k = html('i'); k.style.background = s.color; li.append(k, s.label); ul.append(li); }
    parts.push(ul);
  }
  const frame = html('div'); frame.style.position = 'relative'; frame.append(root, tip);
  box.replaceChildren(...parts, frame);
}

export function table(box, head, rows) {
  const t = html('table'), h = html('thead'), b = html('tbody'), tr = html('tr');
  for (const c of head) { const th = html('th', c); th.scope = 'col'; tr.append(th); }
  h.append(tr);
  for (const r of rows) { const row = html('tr'); r.forEach((c, i) => { const cell = html(i ? 'td' : 'th', c); if (!i) cell.scope = 'row'; row.append(cell); }); b.append(row); }
  t.append(h, b);
  box.replaceChildren(t);
}

/** One segmented bar per row, all on the same scale, with the row total at the end. */
export function stackedBars(box, rows, { keys, colors, names, fmt }) {
  const legend = html('ul'); legend.className = 'legend';
  for (const k of keys) { const li = html('li'), i = html('i'); i.style.background = colors[k]; li.append(i, names[k]); legend.append(li); }
  const max = Math.max(...rows.map((r) => r.total));
  const list = html('div'); list.className = 'stack';
  for (const r of rows) {
    const bar = html('div'); bar.className = 'bar'; bar.style.width = `${(r.total / max) * 100}%`;
    for (const k of keys) {
      if (!r[k]) continue;
      const i = html('i'); i.style.background = colors[k]; i.style.flexGrow = r[k]; i.title = `${names[k]}: ${fmt(r[k])}`;
      bar.append(i);
    }
    const track = html('div'); track.append(bar);
    list.append(html('span', r.label), track, html('b', fmt(r.total)));
  }
  box.replaceChildren(legend, list);
}

/** Horizontal bars either side of zero. */
export function divergingBars(box, rows, { fmt, left, right }) {
  const width = box.clientWidth;
  box._chart = null;
  const name = Math.min(150, width * 0.32), rowH = 32, top = 22, pad = 66;
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  const neg = Math.max(0, ...rows.map((r) => -r.value)), pos = Math.max(0, ...rows.map((r) => r.value));
  const k = (width - name - pad * 2) / (neg + pos || max), mid = name + pad + neg * k;
  const height = top + rows.length * rowH;
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': rows.map((r) => `${r.label} ${fmt(r.value)}`).join(', ') });
  root.append(svg('text', { x: mid - 8, y: 12, 'text-anchor': 'end' }, left), svg('text', { x: mid + 8, y: 12 }, right));
  rows.forEach((r, i) => {
    const y = top + i * rowH, w = Math.abs(r.value) * k, s = Math.sign(r.value) || 1, e = Math.min(4, w);
    root.append(svg('text', { x: 0, y: y + 20, class: 'strong' }, r.label));
    if (w > 0.5) root.append(svg('path', { d: `M${mid} ${y + 7}h${s * (w - e)}q${s * e} 0 ${s * e} ${e}v${18 - 2 * e}q0 ${e} ${-s * e} ${e}h${-s * (w - e)}z`, fill: s > 0 ? '#f3c94b' : '#3987e5' }));
    root.append(svg('text', { x: mid + s * (w + 8), y: y + 20, 'text-anchor': s > 0 ? 'start' : 'end' }, fmt(Math.abs(r.value))));
  });
  root.append(svg('line', { x1: mid, x2: mid, y1: top, y2: height, stroke: '#a9bcb8' }));
  box.replaceChildren(root);
}
