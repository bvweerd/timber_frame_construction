// Floor heating in floors that are no rectangle: a hall with the pipes of the other rooms running through it, a landing
// around the stairs. One loop round a tree of cells covers any shape (spanning tree coverage: every cell of two by two
// pipe spacings hangs on the tree, and the pipe walks round it, so supply and return end beside each other and no pipe
// crosses). And the strips of the pipes that pass through a room, clear of its walls and spread over the floor that is
// left. Plan geometry only; mm, boxes [x0, x1, y0, y1].
import { subtract } from './layers.js';
import { crossings, lengthOf, meets, PITCH } from './heatinglayout.js';

const hit = (a, b) => a[0] < b[1] - 1 && a[1] > b[0] + 1 && a[2] < b[3] - 1 && a[3] > b[2] + 1;
const size = (rs) => rs.reduce((s, r) => s + (r[1] - r[0]) * (r[3] - r[2]), 0) / 1e6;

/** The strips of floor the passing pipes take, each moved off the walls. @param {any[]} legs [{ pts, pipes }] @param {number[][]} walls */
export function bandsOf(legs, walls) {
  return legs.flatMap(({ pts, pipes }) => pts.slice(1).flatMap((q, i) => {
    const p = pts[i], k = Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]) ? 0 : 1, w = pipes * PITCH + PITCH, c = p[1 - k];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1) return [];
    const box = (s) => { const u = [Math.min(p[k], q[k]) - PITCH, Math.max(p[k], q[k]) + PITCH], v = [c + s - w / 2, c + s + w / 2]; return k ? [...v, ...u] : [...u, ...v]; };
    // the least shift that keeps it off the walls (their ends may stand beside it: only what it overlaps for most)
    const off = (s) => size(walls.flatMap((W) => { const b = box(s), o = [Math.max(b[0], W[0]), Math.min(b[1], W[1]), Math.max(b[2], W[2]), Math.min(b[3], W[3])]; return o[0] < o[1] && o[2] < o[3] ? [o] : []; }));
    let best = 0, least = off(0);
    for (let s = PITCH / 2; s <= w / 2 && least > 0; s += PITCH / 2) for (const x of [s, -s]) if (off(x) < least - 1e-4) { best = x; least = off(x); }
    return [{ box: box(best), axis: k ? 'y' : 'x', pipes }];
  }));
}

/** The strips spread over the free floor beside them, up to 150 mm a pipe. @param {any[]} bands @param {number[][]} free @param {number[][]} taken the floor of the loops */
export function spread(bands, free, taken) {
  const out = bands.map((b) => ({ ...b, box: [...b.box] })), step = PITCH / 2;
  for (const b of out) {
    // a strip that it already meets (a corner, a branch) does not hold it back
    const k = b.axis === 'x' ? 2 : 0, most = b.pipes * 150, others = [...taken, ...out.filter((x) => x !== b && !hit(x.box, b.box)).map((x) => x.box)];
    for (let going = true; going && b.box[k + 1] - b.box[k] + step <= most;) {
      going = false;
      for (const [i, sg] of [[k, -1], [k + 1, 1]]) {
        const add = [...b.box]; if (sg < 0) { add[k + 1] = b.box[k]; add[k] -= step; } else { add[k] = b.box[k + 1]; add[k + 1] += step; }
        // the ends of the strip may lie in a doorway or on another strip: the middle decides
        const e = k ? 0 : 2, inner = [...add]; if (inner[e + 1] - inner[e] > 4 * PITCH) { inner[e] += 2 * PITCH; inner[e + 1] -= 2 * PITCH; }
        if (others.some((o) => hit(inner, o)) || subtract(inner, free).length || b.box[k + 1] - b.box[k] + step > most) continue;
        b.box[i] += sg * step; going = true;
      }
    }
  }
  return out;
}

/** The pipe round a tree of cells: a closed line through the quarters of every cell. @param {number[][]} cells [i, j] @param {string} axis runs along it @param {number[]} from the cell the spine lies near */
function around(cells, axis, from) {
  const key = (i, j) => `${i},${j}`, at = new Map(cells.map((c, n) => [key(c[0], c[1]), n])), root = cells.map((_, n) => n), find = (n) => (root[n] === n ? n : (root[n] = find(root[n])));
  const links = cells.flatMap(([i, j], n) => [[i + 1, j, 'x'], [i, j + 1, 'y']].flatMap(([a, b, k]) => { const m = at.get(key(a, b)); return m == null ? [] : [{ n, m, k, far: axis === 'x' ? Math.abs(i - from[0]) : Math.abs(j - from[1]) }]; }));
  const joined = new Set();
  for (const l of links.sort((p, q) => Number(p.k !== axis) - Number(q.k !== axis) || p.far - q.far)) { const [a, b] = [find(l.n), find(l.m)]; if (a !== b) { root[a] = b; joined.add(`${l.n}-${l.m}`); } }
  const next = new Map(), q = (i, j, a, b) => key(2 * i + a, 2 * j + b), join = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) next.set(x, [...(next.get(x) ?? []), y]); };
  for (const [n, [i, j]] of cells.entries()) {
    const R = at.get(key(i + 1, j)), U = at.get(key(i, j + 1)), Lf = at.get(key(i - 1, j)), D = at.get(key(i, j - 1));
    if (joined.has(`${n}-${R}`)) { join(q(i, j, 1, 0), q(i + 1, j, 0, 0)); join(q(i, j, 1, 1), q(i + 1, j, 0, 1)); } else join(q(i, j, 1, 0), q(i, j, 1, 1));
    if (joined.has(`${n}-${U}`)) { join(q(i, j, 0, 1), q(i, j + 1, 0, 0)); join(q(i, j, 1, 1), q(i, j + 1, 1, 0)); } else join(q(i, j, 0, 1), q(i, j, 1, 1));
    if (!joined.has(`${Lf}-${n}`)) join(q(i, j, 0, 0), q(i, j, 0, 1));
    if (!joined.has(`${D}-${n}`)) join(q(i, j, 0, 0), q(i, j, 1, 0));
  }
  const start = /** @type {string} */ (next.keys().next().value), line = [start];
  for (let prev = '', cur = start; ;) { const [a, b] = next.get(cur), to = a === prev ? b : a; if (to === start) break; line.push(to); prev = cur; cur = to; }
  return line.map((x) => x.split(',').map(Number));
}
/** The points of a line where it turns. */
const turns = (pts) => pts.filter((p, i) => { const a = pts[i - 1], b = pts[i + 1]; return !a || !b || Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1; });

/** Open the closed line where it lies nearest to the pipes that pass, and lead both ends there. @param {number[][]} ring @param {any[]} legs @param {number[][]} boxes */
function enter(ring, legs, boxes) {
  const spots = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = Math.abs(a[0] - b[0]) > 1 ? 1 : 0;       // the ends leave square to the pipe
    return legs.flatMap((l) => (l.pts.length > 1 ? l.pts.slice(1).map((q, n) => ({ p: l.pts[n], q, n, l })) : [{ p: l.pts[0], q: l.pts[0], n: 0, l }]).map(({ p, q, n }) => {
      const clamp = (j) => Math.min(Math.max(mid[j], Math.min(p[j], q[j])), Math.max(p[j], q[j])), at = [clamp(0), clamp(1)], side = Math.abs(at[1 - k] - mid[1 - k]);
      return { i, mid, k, at, d: Math.abs(at[k] - mid[k]) + 3 * side, feed: [...l.before, ...l.pts.slice(0, n + 1), at] };
    }));
  }).sort((a, b) => a.d - b.d).slice(0, 60);
  for (const { i, mid, k, at, feed } of spots) {
    const a = ring[i], t = Math.sign(a[1 - k] - mid[1 - k]) * (PITCH / 2), beside = (p, s) => (k ? [p[0] + s, p[1]] : [p[0], p[1] + s]), turn = Math.abs(at[1 - k] - mid[1 - k]) > 1;
    const way = (s) => [beside(at, s), ...(turn ? [k ? [at[0] + s, mid[1] + Math.sign(at[1] - mid[1]) * (PITCH + s)] : [mid[0] + Math.sign(at[0] - mid[0]) * (PITCH + s), at[1] + s], k ? [mid[0] + s, mid[1] + Math.sign(at[1] - mid[1]) * (PITCH + s)] : [mid[0] + Math.sign(at[0] - mid[0]) * (PITCH + s), mid[1] + s]] : []), beside(mid, s)];
    if (turn && Math.abs(at[k] - mid[k]) < 3 * PITCH) continue;
    const pts = turns([...way(-t), ...ring.slice(i + 1), ...ring.slice(0, i + 1), ...way(t).reverse()]);
    if (pts.some((p, n) => n && boxes.some((B) => meets(pts[n - 1], p, B))) || crossings([pts])) continue;
    return { pts, feed, at };
  }
  return null;
}

/**
 * Loops over a floor of any shape. @param {number[][]} floor boxes the pipes may use (they stay half a spacing inside)
 * @param {any[]} legs [{ pts, before }] the pipes they may join @param {{ s: number, axis: string, boxes: number[][], max: number, least: number }} o
 * @returns {{ pts: number[][], feed: number[][], at: number[], area: number, length: number, cells: number[][] }[]}
 */
export function fill(floor, legs, { s, axis, boxes, max, least }) {
  if (!floor.length) return [];
  const c = 2 * s, x0 = Math.min(...floor.map((r) => r[0])), x1 = Math.max(...floor.map((r) => r[1])), y0 = Math.min(...floor.map((r) => r[2])), y1 = Math.max(...floor.map((r) => r[3]));
  let grid = null;
  for (const fx of [0, 0.25, 0.5, 0.75]) for (const fy of [0, 0.25, 0.5, 0.75]) {
    const cells = []; for (let i = 0; x0 + (fx + i + 1) * c <= x1 + 1; i++) for (let j = 0; y0 + (fy + j + 1) * c <= y1 + 1; j++) { const x = x0 + (fx + i) * c, y = y0 + (fy + j) * c; if (!subtract([x + 1, x + c - 1, y + 1, y + c - 1], floor).length) cells.push([i, j]); }
    if (!grid || cells.length > grid.cells.length) grid = { cells, o: [x0 + fx * c, y0 + fy * c] };
  }
  const { cells, o } = /** @type {any} */ (grid), left = new Map(cells.map((x) => [x.join(), x])), out = [];
  const loop = (part) => {
    const mid = (x) => [o[0] + (x[0] + 0.5) * c, o[1] + (x[1] + 0.5) * c], near = (x) => Math.min(...legs.flatMap((l) => l.pts).map((p) => Math.hypot(p[0] - mid(x)[0], p[1] - mid(x)[1])));
    const from = part.reduce((a, b) => (near(b) < near(a) ? b : a)), ring = around(part, axis, from).map(([i, j]) => [o[0] + (i + 0.5) * s, o[1] + (j + 0.5) * s]), e = enter(ring, legs, boxes);
    return e && { ...e, area: (part.length * c * c) / 1e6, length: lengthOf(e.pts) + 2 * lengthOf(e.feed), cells: part.map(([i, j]) => [o[0] + i * c, o[0] + (i + 1) * c, o[1] + j * c, o[1] + (j + 1) * c]) };
  };
  while (left.size) {
    const group = connected(left);
    if ((group.length * c * c) / 1e6 < least) continue;
    // as few loops as stay within the longest: slices across the longer side
    for (let n = 1; n <= 4; n++) {
      const k = Math.max(...group.map((x) => x[0])) - Math.min(...group.map((x) => x[0])) >= Math.max(...group.map((x) => x[1])) - Math.min(...group.map((x) => x[1])) ? 0 : 1, sorted = [...group].sort((a, b) => a[k] - b[k]);
      const parts = Array.from({ length: n }, (_, i) => new Map(sorted.filter((x) => { const rank = sorted.findIndex((y) => y[k] === x[k]); return Math.min(n - 1, Math.floor((rank * n) / sorted.length)) === i; }).map((x) => [x.join(), x]))).flatMap((m) => { const g = []; while (m.size) g.push(connected(m)); return g; });
      const loops = parts.map(loop);
      if (loops.every((l) => l && l.length <= max)) { out.push(...loops); break; }
    }
  }
  return /** @type {any} */ (out);
}
/** Take one connected group of cells out of the map. @param {Map<string, number[]>} left */
function connected(left) {
  const first = /** @type {number[]} */ (left.values().next().value), group = [first]; left.delete(first.join());
  for (const [i, j] of group) for (const n of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const x = left.get(n.join()); if (x) { left.delete(n.join()); group.push(x); } }
  return group;
}

/** The free floor (m²) farther than `reach` from every pipe and strip. @param {number[][]} free @param {number[][][]} lines @param {number[][]} bands */
export function bare(free, lines, bands, reach = 250) {
  const near = [...bands.map(([a, b, c, d]) => [a - reach / 2, b + reach / 2, c - reach / 2, d + reach / 2]), ...lines.flatMap((pts) => pts.slice(1).map((q, i) => [Math.min(q[0], pts[i][0]) - reach, Math.max(q[0], pts[i][0]) + reach, Math.min(q[1], pts[i][1]) - reach, Math.max(q[1], pts[i][1]) + reach]))];
  return free.flatMap((r) => subtract(r, near));
}
export { size };
