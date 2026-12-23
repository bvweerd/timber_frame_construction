// Where the pipes of a floor heating lie: the free floor of every room (never under a wall, so no bolt, plug or screw
// of a bottom plate meets a pipe), the loops as a snake with its return along one side, and the way from the manifold
// through the doorways. Plan geometry only; the heat is in floorheating.js.
import { rectangles } from './slab.js';
import { subtract } from './layers.js';

const across = (w) => [Math.min(...w.layers.map((l) => l.p)), Math.max(...w.layers.map((l) => l.q))];
/** The box [x0, x1, y0, y1] of a wall with its finishes, `gap` wider all round. */
export function wallBox(w, gap = 0) {
  const [p, q] = across(w), pts = [[0, p], [w.len, p], [w.len, q], [0, q]].map(([u, v]) => [0, 1].map((k) => w.a[k] + w.u[k] * u + w.v[k] * v));
  const xs = pts.map((x) => x[0]), ys = pts.map((x) => x[1]);
  return [Math.min(...xs) - gap, Math.max(...xs) + gap, Math.min(...ys) - gap, Math.max(...ys) + gap];
}
const areaOf = (rs) => rs.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0), 0) / 1e6;
/** The floor of a room clear of the walls (and the stairs opening), and of the `fixed` units on it, as boxes [x0, x1, y0, y1]. */
export function freeFloor(lv, poly, gap, holes = [], fixed = []) {
  const cut = [...fixed, ...lv.walls.map((w) => wallBox(w, gap)), ...holes.map(([x0, x1, y0, y1]) => [x0 - gap, x1 + gap, y0 - gap, y1 + gap])];
  return rectangles(poly).flatMap(([x0, y0, x1, y1]) => subtract([x0, x1, y0, y1], cut));
}

/** The largest box in a floor of boxes, then the largest in what is left, and so on, down to `least` wide. @param {number[][]} rs @param {number} least */
export function largest(rs, least) {
  const out = [];
  for (let left = rs; left.length;) {
    const xs = [...new Set(left.flatMap((r) => [r[0], r[1]]))].sort((p, q) => p - q), ys = [...new Set(left.flatMap((r) => [r[2], r[3]]))].sort((p, q) => p - q);
    const full = xs.slice(1).map((x, i) => ys.slice(1).map((y, j) => { const c = [(x + xs[i]) / 2, (y + ys[j]) / 2]; return left.some((r) => c[0] > r[0] && c[0] < r[1] && c[1] > r[2] && c[1] < r[3]); }));
    let best = null;
    for (let i = 0; i < full.length; i++) {
      const open = ys.slice(1).map(() => true);
      for (let k = i; k < full.length; k++) {
        for (const j of open.keys()) open[j] &&= full[k][j];
        for (let j = 0, from = 0; j <= open.length; j++) if (!open[j]) { const w = xs[k + 1] - xs[i], h = ys[j] - ys[from]; if (Math.min(w, h) >= least && (!best || w * h > best.a)) best = { a: w * h, box: [xs[i], xs[k + 1], ys[from], ys[j]] }; from = j + 1; }
      }
    }
    if (!best) break;
    const { box } = best; out.push(box); left = left.flatMap((r) => subtract(r, [box]));
  }
  return out;
}

/**
 * A snake over a box, spacing s, starting and ending at the corner nearest to `from`: an even number of runs along
 * `axis`, the return beside their ends. Returns the points in the order of the water.
 */
export function snake([x0, x1, y0, y1], s, axis, from) {
  const L = axis === 'x' ? [x0, x1] : [y0, y1], D = axis === 'x' ? [y0, y1] : [x0, x1], f = axis === 'x' ? from : [from[1], from[0]];
  const n = Math.max(2, 2 * Math.floor((Math.floor((D[1] - D[0]) / s) + 1) / 2)), rest = (D[1] - D[0] - (n - 1) * s) / 2;
  const nearL = Math.abs(f[0] - L[0]) <= Math.abs(f[0] - L[1]), nearD = Math.abs(f[1] - D[0]) <= Math.abs(f[1] - D[1]);
  const l = (v) => (nearL ? L[0] + v : L[1] - v), d = (v) => (nearD ? D[0] + v : D[1] - v), len = L[1] - L[0], pts = [];
  // the first run starts beside the return and the last one ends in it
  for (let i = 0; i < n; i++) { const row = d(rest + i * s), a = l(i === n - 1 ? 0 : s), b = l(len); pts.push(...(i % 2 ? [[b, row], [a, row]] : [[a, row], [b, row]])); }
  if (n > 2) pts.push([l(0), d(rest)]);
  return axis === 'x' ? pts : pts.map(([p, q]) => [q, p]);
}
export const lengthOf = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/** Does the straight pipe a–b meet a box? @param {number[]} a @param {number[]} b @param {number[]} box [x0, x1, y0, y1] */
export function meets(a, b, [x0, x1, y0, y1]) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[a[0], b[0] - a[0], x0, x1], [a[1], b[1] - a[1], y0, y1]]) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-9;
}

/** The way of a pair of pipes inside one room, along the walls, clear of them. */
export function route(p, q, boxes, rects) {
  const xs = [p[0], q[0], ...rects.flatMap((r) => [r[0], (r[0] + r[1]) / 2, r[1]])], ys = [p[1], q[1], ...rects.flatMap((r) => [r[2], (r[2] + r[3]) / 2, r[3]])];
  const ways = [...xs.map((x) => [p, [x, p[1]], [x, q[1]], q]), ...ys.map((y) => [p, [p[0], y], [q[0], y], q]), ...xs.flatMap((x) => ys.flatMap((y) => [[p, [x, p[1]], [x, y], [q[0], y], q], [p, [p[0], y], [x, y], [x, q[1]], q]]))];
  const ok = ways.filter((w) => w.slice(1).every((b, i) => !boxes.some((B) => meets(w[i], b, B)))).sort((a, b) => lengthOf(a) - lengthOf(b))[0];
  return ok ? ok.filter((x, i) => !i || Math.hypot(x[0] - ok[i - 1][0], x[1] - ok[i - 1][1]) > 1) : null;
}

/** The doorways between rooms: for each door the two rooms and a point on both sides of the wall. */
export function doorways(lv, rooms, openings, clear) {
  const inRoom = (p, poly) => rectangles(poly).some(([x0, y0, x1, y1]) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1), out = [];
  for (const o of openings.filter((x) => x.kind === 'door')) {
    const w = lv.walls.find((x) => x.id === o.wall); if (!w || w.exterior) continue;
    const [p, q] = across(w), at = (v) => [0, 1].map((k) => w.a[k] + w.u[k] * (w.len / 2 + o.centre) + w.v[k] * v), ends = [at(p - clear), at(q + clear)];
    const rs = ends.map((e) => rooms.findIndex((r) => inRoom(e, r.poly)));
    if (rs[0] >= 0 && rs[1] >= 0 && rs[0] !== rs[1]) out.push({ id: o.id, wall: w.id, rooms: rs, ends, width: o.width });
  }
  // rooms that are open to each other: a point on their common edge where no wall stands
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) for (const [x0, y0, x1, y1] of rectangles(rooms[i].poly)) for (const [X0, Y0, X1, Y1] of rectangles(rooms[j].poly)) {
    for (const [k, c, lo, hi] of [[0, x1 === X0 ? x1 : x0 === X1 ? x0 : null, Math.max(y0, Y0), Math.min(y1, Y1)], [1, y1 === Y0 ? y1 : y0 === Y1 ? y0 : null, Math.max(x0, X0), Math.min(x1, X1)]]) {
      if (c == null || hi - lo < 600) continue;
      for (let u = lo + 300; u <= hi - 300; u += 100) {
        const e = [-clear, clear].map((d) => (k ? [u, c + d] : [c + d, u])), first = inRoom(e[0], rooms[i].poly) ? e : [e[1], e[0]];
        if (lv.walls.some((w) => meets(e[0], e[1], wallBox(w, clear)))) continue;
        out.push({ id: null, wall: null, rooms: [i, j], ends: first, width: hi - lo }); break;
      }
    }
  }
  return out;
}

/**
 * The way from the manifold to every room through the doorways, the shortest first. Map: room index → its points, its
 * length, and the legs [{ room, pts, before }] it runs through each room (`before`: the pipe from the manifold to it).
 */
export function feeds(rooms, doors, start, from, boxes) {
  const best = new Map([[from, { pts: [start], len: 0, doors: 0, legs: [] }]]), todo = [from];
  while (todo.length) {
    const i = /** @type {number} */ (todo.sort((a, b) => best.get(a).len - best.get(b).len).shift()), here = best.get(i);
    for (const d of doors) {
      const k = d.rooms.indexOf(i); if (k < 0) continue;
      const to = d.rooms[1 - k], way = route(here.pts.at(-1), d.ends[k], boxes, rooms[i].free); if (!way) continue;
      const pts = [...here.pts, ...way.slice(1), d.ends[1 - k]], len = lengthOf(pts);
      if (best.has(to) && best.get(to).len <= len) continue;
      best.set(to, { pts, len, doors: here.doors + (d.wall ? 1 : 0), legs: [...here.legs, { room: i, pts: way, before: here.pts, door: [d.ends[k], d.ends[1 - k]], width: d.width }] });
      if (!todo.includes(to)) todo.push(to);
    }
  }
  return best;
}

export const PITCH = 50;                      // pipes on their way lie this far apart
/** The point of a box nearest to a polyline, the nearest to its start first; with the pipe up to there. */
function nearest([x0, x1, y0, y1], leg) {
  let best = null;
  for (let i = 0; i < Math.max(1, leg.pts.length - 1); i++) {
    const a = leg.pts[i], b = leg.pts[i + 1] ?? a, n = Math.max(1, Math.ceil(lengthOf([a, b]) / 50));
    for (let k = 0; k <= n; k++) {
      const p = [0, 1].map((j) => a[j] + ((b[j] - a[j]) * k) / n), at = [Math.min(x1, Math.max(x0, p[0])), Math.min(y1, Math.max(y0, p[1]))], d = Math.hypot(at[0] - p[0], at[1] - p[1]);
      if (!best || d < best.d - 1) best = { d, at, feed: [...leg.before, ...leg.pts.slice(0, i + 1), p] };
    }
  }
  return best;
}
export const clean = (pts) => pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1);

/**
 * The parts of a room for loops, clear of the pipes that pass through it, each with the point where its pipes come in.
 * `legs`: the pipes in the room [{ pts, before, pipes }]; the last point of `own` is the entry of the room itself.
 */
export function regions(free, legs, own, spacing, boxes, bandsOf) {
  const least = 2 * spacing + 150, big = (rs) => largest(rs, least), at = own.at(-1);
  const all = [...legs], first = big(free), far = first.length ? first.filter((r) => nearest(r, { pts: [at], before: own }).d > 5 && areaOf([r]) >= 1.5) : [];
  // a part of the room away from its entry: a link of its own through the room
  if (far.length < first.length || !legs.length) for (const r of far.sort((p, q) => nearest(p, { pts: [at], before: own }).d - nearest(q, { pts: [at], before: own }).d)) {
    const to = nearest(r, { pts: [at], before: own }).at, way = route(at, to, boxes, free); if (way && way.length > 1) all.push({ pts: way, before: own.slice(0, -1), pipes: 4 });
  }
  const cut = free.flatMap((r) => subtract(r, bandsOf(all).map((b) => b.box)));
  const from = legs.length && !legs.some((l) => l.own) ? all : [...all, { pts: [at], before: own.slice(0, -1) }];
  return { links: all.slice(legs.length), parts: big(cut).map((box) => ({ box, ...from.map((l) => nearest(box, l)).sort((p, q) => p.d - q.d)[0] })) };
}

/**
 * n loops over a box whose pipes come in at `at` on one of its sides: a strip along that side for the supplies and
 * returns, the loop farthest away in the outermost lane, so no pipe crosses another. Returns the pipes [{ pts, area }].
 */
export function loopsIn([x0, x1, y0, y1], at, n, s, axis) {
  const side = [[Math.abs(at[1] - y0), 'x', y0, 1], [Math.abs(at[1] - y1), 'x', y1, -1], [Math.abs(at[0] - x0), 'y', x0, 1], [Math.abs(at[0] - x1), 'y', x1, -1]].sort((p, q) => /** @type {number} */ (p[0]) - /** @type {number} */ (q[0]))[0];
  const flip = side[1] === 'y', edge = /** @type {number} */ (side[2]), dir = /** @type {number} */ (side[3]), [u0, u1] = flip ? [y0, y1] : [x0, x1], depth = flip ? x1 - x0 : y1 - y0;
  // local: u along the side, v from the side into the box
  const out = ([u, v]) => (flip ? [edge + dir * v, u] : [u, edge + dir * v]), e = flip ? at[1] : at[0], lanes = 2 * n * PITCH, w = (u1 - u0 - 2 * PITCH - (n - 1) * s) / n;
  if (w < s || depth - lanes < s) return null;
  const run = axis === (flip ? 'y' : 'x') ? 'x' : axis ? 'y' : w >= depth - lanes ? 'x' : 'y', loops = [];
  for (let k = 0; k < n; k++) {
    const a = u0 + PITCH + k * (w + s), b = a + w, right = (a + b) / 2 >= e, inside = e > a && e < b, near = right !== inside ? a : b, sg = near === a ? 1 : -1;
    const sn = snake([a, b, lanes, depth], s, run, [near, 0]);
    // the supply goes to the start of the snake, which lies behind its end when the runs go into the box
    const first = sn[0], last = sn.at(-1), via = run === 'x' ? [first] : [[first[0] - sg * PITCH, first[1]], first];
    loops.push({ sn, right: near >= e, ends: [{ u: via[0][0], tail: via }, { u: last[0], tail: [last], back: true }] });
  }
  for (const right of [true, false]) {
    const pipes = loops.filter((l) => l.right === right).flatMap((l) => l.ends).sort((p, q) => Math.abs(q.u - e) - Math.abs(p.u - e));
    pipes.forEach((p, rank) => { const v = rank * PITCH, u = e + (right ? 1 : -1) * Math.min(PITCH / 2 + (pipes.length - 1 - rank) * PITCH, Math.abs(p.u - e)); Object.assign(p, { way: [[u, 0], [u, v], [p.u, v]] }); });
  }
  return loops.map(({ sn, ends: [i, o] }) => { const pts = clean([.../** @type {any} */ (i).way, ...i.tail, ...sn.slice(1), .../** @type {any} */ (o).way.slice().reverse()].map(out)); return { pts, area: (w * (depth - lanes)) / 1e6 }; });
}

/** How often pipes cross: every pair of pieces that meet other than at their ends. */
export function crossings(lines) {
  const seg = lines.flatMap((pts, l) => pts.slice(1).map((q, i) => ({ l, i, a: pts[i], b: q }))), o = (a, b, c) => Math.sign(Math.round((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])));
  let n = 0;
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) { const p = seg[i], q = seg[j]; if (p.l === q.l && q.i - p.i < 2) continue; if (o(p.a, p.b, q.a) * o(p.a, p.b, q.b) < 0 && o(q.a, q.b, p.a) * o(q.a, q.b, p.b) < 0) n++; }
  return n;
}

export { areaOf };
