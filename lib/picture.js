// The picture with the day's prices, shown when someone shares a link. The layers come from
// tools/share-day.mjs. The date is printed on it, so a picture that has been shared never becomes wrong.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { formatters } from '../public/js/i18n.js';
import { priceColor } from '../public/js/price.js';
import { dayMean } from '../public/js/stretch.js';

const W = 1200, H = 630, INK = [237, 243, 238], ZONES = ['SE1', 'SE2', 'SE3', 'SE4'];
const file = (name) => fs.readFileSync(new URL(`../public/share/${name}`, import.meta.url));
let layers = null;
const load = () => (layers ??= { sv: zlib.gunzipSync(file('day-sv.gz')), en: zlib.gunzipSync(file('day-en.gz')), areas: zlib.gunzipSync(file('areas.gz')), letters: zlib.gunzipSync(file('letters.gz')), set: JSON.parse(file('letters.json')) });

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}
function png(rgb) {
  const head = Buffer.alloc(13), rows = Buffer.alloc((W * 3 + 1) * H);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  for (let y = 0; y < H; y++) {
    const from = y * W * 3, to = y * (W * 3 + 1);
    rows[to] = 1; // each pixel as the difference from the one before it, which packs well
    for (let x = 0; x < W * 3; x++) rows[to + 1 + x] = rgb[from + x] - (x < 3 ? 0 : rgb[from + x - 3]);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

/** `zones` holds the day's prices by area. Returns a PNG, 1200 by 630. */
export function dayPicture(zones, lang) {
  const L = load(), f = formatters(lang), rgb = Buffer.from(L[lang]), n = W * H;
  const means = ZONES.map((z) => dayMean(zones[z])), colors = means.map((v) => priceColor(v).match(/\w\w/g).map((h) => parseInt(h, 16)));
  for (let i = 0; i < n; i++) {
    const z = L.areas[i], share = L.areas[n + i];
    if (z && share) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.min(255, rgb[i * 3 + c] + (colors[z - 1][c] * share) / 255);
  }
  const width = (s, set) => [...s].reduce((w, ch) => w + (set[ch]?.step ?? 0), 0);
  const write = (s, x, y, set) => {
    for (const ch of s) {
      const g = set[ch];
      if (!g) continue;
      const left = Math.round(x) - 4, up = y - g.base;
      for (let v = 0; v < g.h; v++) for (let u = 0; u < g.w; u++) {
        const a = L.letters[g.from + v * g.w + u] / 255, at = ((up + v) * W + left + u) * 3;
        if (a) for (let c = 0; c < 3; c++) rgb[at + c] += (INK[c] - rgb[at + c]) * a;
      }
      x += g.step;
    }
  };
  write(f.day(zones.SE3[0].t + 12 * 3_600_000), 74, 296, L.set.big);
  means.forEach((v, i) => { const s = f.ore(v).replace(/\s/g, ' '); write(s, 480 - width(s, L.set.row), 373 + i * 54, L.set.row); });
  return png(rgb);
}
