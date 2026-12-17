// Decides which map labels fit. Knows nothing about the map, so it can be tested on its own.

const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/**
 * Places labels in order of importance. Each item has its size, its point, and the offsets it may
 * try, best first. The first free one wins, and the one used last time is tried before the others so
 * labels do not jump about. When nothing is free the label is left out, unless it is one that `must`
 * show: then it takes the least crowded offset.
 * Boxes are [left, top, right, bottom]. Returns a Map from id to an offset, or null for left out.
 */
export function arrange(items, taken, view, gap = 3) {
  const boxes = [...taken], out = new Map();
  const outside = (b) => (b[2] - b[0]) * (b[3] - b[1]) - overlap(b, view);
  for (const it of items) {
    const at = ([dx, dy]) => [it.x + dx - it.w / 2 - gap, it.y + dy - it.h / 2 - gap, it.x + dx + it.w / 2 + gap, it.y + dy + it.h / 2 + gap];
    let best = null, least = Infinity;
    for (const t of it.last ? [it.last, ...it.tries] : it.tries) {
      const b = at(t), cost = outside(b) * 2 + boxes.reduce((n, o) => n + overlap(b, o), 0);
      if (cost < least) { least = cost; best = t; }
      if (cost < 0.5) break;
    }
    const keep = least < 0.5 || it.must;
    out.set(it.id, keep ? best : null);
    if (keep) boxes.push(at(best));
  }
  return out;
}
