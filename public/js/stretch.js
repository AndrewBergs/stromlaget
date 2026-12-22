// Sums over the price list, and distances. Shared by the server and the browser.
/** The cheapest and dearest unbroken stretch of `hours` from `now` on. */
export function stretches(rows, now, hours = 3) {
  const ahead = rows.filter((r) => r.end > now);
  const need = hours * 3_600_000;
  let low = null, high = null;
  for (let i = 0; i < ahead.length; i++) {
    let sum = 0, time = 0, j = i;
    while (j < ahead.length && time < need && (j === i || ahead[j].t === ahead[j - 1].end)) { const d = ahead[j].end - ahead[j].t; sum += ahead[j].ore * d; time += d; j++; }
    if (time < need) break;
    const s = { from: ahead[i].t, to: ahead[j - 1].end, ore: sum / time };
    if (!low || s.ore < low.ore) low = s;
    if (!high || s.ore > high.ore) high = s;
  }
  return low && { low, high };
}

export const kmBetween = (a, b) => Math.hypot((a.lon - b.lon) * 111.3 * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * 111.3);

/** The mean price of a day, weighted by how long each price lasts. */
export function dayMean(rows) {
  const time = rows.reduce((n, r) => n + r.end - r.t, 0);
  return time ? rows.reduce((n, r) => n + r.ore * (r.end - r.t), 0) / time : null;
}
