// The inside of a sauna (room type sauna): its choices, the floor inside its lining, and where the benches and the heater
// stand. The furnishing (furnish.js) draws it and the generator (generate/house/sauna.js) counts it, both from here.
// Rules: framing.house.sauna, in the layout as `sauna`. Pure; mm.
import { grow } from './geometry.js';

/** The wall of the plan the benches or the heater stand against, as the shower (core/finishes.js SIDES). */
const SIDES = ['front', 'back', 'left', 'right'];

/** The choices of a sauna with the proposal for what is not chosen. @param {any} room @param {any} R framing.house.sauna */
export function saunaOf(room, R) {
  const s = room?.sauna ?? {}, n = (/** @type {any} */ v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  return { height: n(s.height) ?? R.height_mm, ownHeight: n(s.height), heater: n(s.heater), hard: Math.max(0, n(s.hard) ?? 0), door: s.door === 'wood' ? 'wood' : 'glass', benchWall: SIDES.includes(s.benchWall) ? s.benchWall : null, heaterWall: SIDES.includes(s.heaterWall) ? s.heaterWall : null, gap: s.gap !== 'none', foil: s.foil !== 'none' };
}

/** The thickness of the lining on the walls. @param {any} R @param {boolean} gap */
export const liningOf = (R, gap) => (gap ? R.lining.gap_mm : 0) + R.lining.frame_mm + R.lining.batten_mm + R.lining.panel_mm;

const sideOf = (/** @type {number[]} */ [x, y]) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'left' : 'right') : y > 0 ? 'front' : 'back');
const hits = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > p[1]) !== (d > p[1]) && p[0] < ((c - a) * (p[1] - b)) / (d - b) + a) r = !r; } return r; };
/** A box lies in an orthogonal polygon. */
const fits = (b, poly) => [b[0] + 2, (b[0] + b[2]) / 2, b[2] - 2].every((x) => [b[1] + 2, (b[1] + b[3]) / 2, b[3] - 2].every((y) => inside([x, y], poly))) && !poly.some((p) => p[0] > b[0] + 2 && p[0] < b[2] - 2 && p[1] > b[1] + 2 && p[1] < b[3] - 2);
const boxOf = (p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];

/** The heater of the rules for so many m³ (uninsulated surfaces counted in): the smallest whose range holds them, or null. */
export const heaterFor = (R, m3) => R.heaters.find((h) => m3 >= h.m3[0] - 1e-6 && m3 <= h.m3[1] + 1e-6) ?? (m3 < R.heaters[0].m3[0] ? R.heaters[0] : null);

/**
 * The floor inside a lining t mm thick. Where the room has a niche or a neck narrower than twice the lining, the largest
 * part that is left: `cut` is true and `net` the floor the lining goes round, without what was lost.
 */
export function insideOf(net, t) {
  const inner = grow(net, -t), n = net.length, ccw = net.reduce((s, p, i) => { const q = net[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0, P = ccw ? net : [...net].reverse();
  const turned = inner.some((a, i) => { const b = inner[(i + 1) % n], p = P[i], q = P[(i + 1) % n]; return (b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) < -1e-6; });
  if (!turned) return { inner, net, cut: false };
  const part = largest(net, t); return part.length ? { inner: part, net: grow(part, t), cut: true } : { inner: [], net, cut: true };
}

/** The largest part of an orthogonal polygon that keeps t from its sides, as an outline (counter-clockwise); [] when nothing is left. */
function largest(net, t) {
  const axis = (k) => [...new Set(net.flatMap((p) => [p[k] - t, p[k] + t]).map((v) => Math.round(v * 10) / 10))].sort((a, b) => a - b), X = axis(0), Y = axis(1), e = t - 0.5;
  const free = (i, j) => { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; return i >= 0 && j >= 0 && i < X.length - 1 && j < Y.length - 1 && fits([x - e, y - e, x + e, y + e], net); };
  const seen = new Set(); let best = [], most = 0;
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
    if (seen.has(`${i},${j}`) || !free(i, j)) continue;
    const cells = [[i, j]]; seen.add(`${i},${j}`); let m = 0;
    for (const [a, b] of cells) { m += (X[a + 1] - X[a]) * (Y[b + 1] - Y[b]); for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (!seen.has(`${c},${d}`) && free(c, d)) { seen.add(`${c},${d}`); cells.push([c, d]); } }
    if (m > most) { most = m; best = cells; }
  }
  // the outline: the sides of the cells without a neighbour, one after the other from the lowest corner
  const has = new Set(best.map((c) => c.join())), next = new Map();
  for (const [a, b] of best) for (const [c, d, p, q] of [[a, b - 1, [a, b], [a + 1, b]], [a + 1, b, [a + 1, b], [a + 1, b + 1]], [a, b + 1, [a + 1, b + 1], [a, b + 1]], [a - 1, b, [a, b + 1], [a, b]]]) if (!has.has(`${c},${d}`)) next.set(p.join(), q);
  const ring = []; let at = best.length ? best.reduce((p, c) => (c[1] < p[1] || (c[1] === p[1] && c[0] < p[0]) ? c : p)) : null;
  for (let k = 0; at && k < next.size && !(k && at.join() === ring[0].join()); k++) { ring.push(at); at = next.get(at.join()); }
  return ring.map(([a, b]) => [X[a], Y[b]]).filter((p, i, r) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); });
}

/**
 * The floor inside the lining, the benches and the heater. The upper bench takes the longest free wall, the lower one
 * stands before it; the heater hangs near the door, clear of the benches, and not before a window that comes lower than
 * its top and a margin – unless the user chose that wall (heater.window). The longest bench that leaves a place for the
 * heater wins; without the lower bench before that is given up too.
 * @param {any} room @param {number[][]} net the free floor of the room (counter-clockwise)
 * @param {{ keep: any[], low?: any[] }} zones the floor kept free before doors, and before windows @param {any} R framing.house.sauna
 * @param {any} [H] the heater that is counted (R.heaters); null: none; without it the chosen one or a middle size, for a first plan
 * @param {((places: any[], last: boolean) => any) | null} [pick] chooses of the places of the heater { d: from the door, box, dir, window }; null: none of
 * them, look for another wall for the benches (not when `last`). Without it the place nearest a door
 * @returns {{ inner: number[][], net: number[][], cut: boolean, benches: any[], heater: any, pieces: any[] }}
 */
export function saunaPlan(room, net, zones, R, H = R.heaters.find((h) => h.kw === saunaOf(room, R).heater) ?? R.heaters[1], pick = null) {
  const s = saunaOf(room, R), t = liningOf(R, s.gap), { inner, net: round, cut } = insideOf(net, t), xs = inner.map((p) => p[0]), ys = inner.map((p) => p[1]);
  if (!inner.length || Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 300) return { inner: [], net, cut, benches: [], heater: null, pieces: [] };
  // the doors of this room only: those of the rooms beside it do not reach inside the lining
  const keep = zones.keep.map((k) => k.entry ?? k).filter((k) => hits(k, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])), low = zones.low ?? [];
  const n = inner.length, B = R.bench, C = R.clearance_mm, [hw, hd, hh] = H?.size_mm ?? [0, 0, 0], behind = low.filter((w) => (w.z0 ?? 0) < C.floor + hh + R.window.over_heater_mm), beside = C.side + R.window.casing_mm;
  const edges = inner.map((a, i) => { const b = inner[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, L, u, inn: [-u[1], u[0]] }; }).filter((e) => e.L > 300);
  const at = (e, from, to, v0, v1) => boxOf([0, 1].map((i) => e.a[i] + e.u[i] * from + e.inn[i] * v0), [0, 1].map((i) => e.a[i] + e.u[i] * to + e.inn[i] * v1));
  const free = (b) => fits(b, inner) && !keep.some((k) => hits(k, b));
  // the free stretches of a wall for something `deep` deep
  const runs = (e, deep) => {
    const out = []; let from = null;
    for (let x = 0; x <= e.L + 1; x += 50) { const end = Math.min(x + 50, e.L), ok = end - x > 1 && free(at(e, x, end, 0, deep)); if (ok && from == null) from = x; if (from != null && (!ok || end >= e.L)) { const to = ok ? end : x; if (to - from >= B.sit_mm) out.push([from, to]); from = null; } }
    return out;
  };
  const uppers = edges.filter((e) => !s.benchWall || sideOf(e.inn) === s.benchWall).flatMap((e) => runs(e, B.depth_mm).map(([p, q]) => ({ e, p, q, box: at(e, p, q, 0, B.depth_mm) }))).sort((p, q) => q.q - q.p - (p.q - p.p) || farther(p, q, keep));
  /** The place of the heater. */
  const place = (taken, last = true) => {
    const places = []; if (!H) return null;
    for (const e of edges.filter((x) => !s.heaterWall || sideOf(x.inn) === s.heaterWall)) for (let x = C.side; x + hw + C.side <= e.L + 1; x += 50) {
      const box = at(e, x, x + hw, 0, hd), clear = at(e, x - C.side, x + hw + C.side, 0, hd + C.front);
      if (!free(box) || !fits(clear, inner) || taken.some((b) => hits(b, clear))) continue;
      const window = behind.some((w) => hits(w, at(e, x - beside, x + hw + beside, 0, hd))); if (window && !s.heaterWall) continue;
      const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], d = (window ? 1e6 : 0) + Math.min(1e5, ...keep.map((k) => Math.hypot((k[0] + k[2]) / 2 - c[0], (k[1] + k[3]) / 2 - c[1])));
      places.push({ d, box, dir: e.inn, window });
    }
    return !places.length ? null : pick ? pick(places, last) : places.reduce((a, b) => (b.d < a.d - 1 ? b : a));
  };
  let found = null, heater = null;
  // first the benches as long as they can be, with a lower one, where the air is right as well; then what fits
  const long = uppers.length ? 0.9 * (uppers[0].q - uppers[0].p) : 0;
  for (const [low, last] of [...(pick ? [[true, false]] : []), [true, true], [false, true]]) for (const x of uppers) {
    if (found) break;
    if (!last && x.q - x.p < long) continue;
    const front = at(x.e, x.p, x.q, B.depth_mm, B.depth_mm + B.low_depth_mm), taken = low ? [x.box, front] : [x.box];
    if (low && !free(front)) continue;
    const h = place(taken, last); if (h) { found = { x, low: low ? front : null }; heater = h; }
  }
  if (!found && uppers.length) { const x = uppers[0], front = at(x.e, x.p, x.q, B.depth_mm, B.depth_mm + B.low_depth_mm); found = { x, low: free(front) ? front : null }; }
  heater ??= found ? null : place([]);
  const benches = found ? [{ kind: 'benchTop', box: found.x.box, L: found.x.q - found.x.p, depth: B.depth_mm }, ...(found.low ? [{ kind: 'benchLow', box: found.low, L: found.x.q - found.x.p, depth: B.low_depth_mm }] : [])] : [], dir = found?.x.e.inn;
  return { inner, net: round, cut, benches, heater, pieces: [...benches.map((b) => ({ kind: b.kind, name: b.kind === 'benchTop' ? 'upper bench (lave)' : 'lower bench (lave)', mark: 'bench', box: b.box, dir })), ...(heater ? [{ kind: 'saunaHeater', name: 'sauna heater', mark: 'BA', box: heater.box, dir: heater.dir }] : [])] };
}

/** Of two benches of the same length the one farther from the doors first. */
function farther(p, q, keep) {
  const d = (x) => Math.min(1e5, ...keep.map((k) => Math.hypot((k[0] + k[2] - x.box[0] - x.box[2]) / 2, (k[1] + k[3] - x.box[1] - x.box[3]) / 2)));
  return d(q) - d(p);
}
