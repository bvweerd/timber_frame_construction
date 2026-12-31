// The inside of a sauna (room type sauna): its choices, the floor inside its lining, and where the benches and the heater
// stand. The furnishing (furnish.js) draws it and the generator (generate/house/sauna.js) counts it, both from here.
// Rules: framing.house.sauna, in the layout as `sauna`. Pure; mm.
import { grow } from './geometry.js';

/** The wall of the plan the benches or the heater stand against, as the shower (core/finishes.js SIDES). */
const SIDES = ['front', 'back', 'left', 'right'];

/** The choices of a sauna with the proposal for what is not chosen. @param {any} room @param {any} R framing.house.sauna */
export function saunaOf(room, R) {
  const s = room?.sauna ?? {}, n = (/** @type {any} */ v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  return { height: Math.max(0, n(s.height) ?? 0) || R.height_mm, ownHeight: Math.max(0, n(s.height) ?? 0) || null, heater: n(s.heater), hard: Math.max(0, n(s.hard) ?? 0), door: s.door === 'wood' ? 'wood' : 'glass', benchWall: SIDES.includes(s.benchWall) ? s.benchWall : null, heaterWall: SIDES.includes(s.heaterWall) ? s.heaterWall : null, gap: s.gap !== 'none', foil: s.foil !== 'none' };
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
 * The floor inside the lining, the benches and the heater. The upper bench takes the longest free wall, the lower one
 * stands before it; the heater hangs near the door, clear of the benches. The longest bench that leaves a place for the
 * heater wins; without the lower bench before that is given up too.
 * @param {any} room @param {number[][]} net the free floor of the room (counter-clockwise)
 * @param {{ keep: number[][] }} zones the floor kept free before doors @param {any} R framing.house.sauna
 * @returns {{ inner: number[][], benches: any[], heater: any, pieces: any[] }}
 */
export function saunaPlan(room, net, zones, R) {
  const keep = zones.keep.map((/** @type {any} */ k) => k.entry ?? k), s = saunaOf(room, R), t = liningOf(R, s.gap), xs = net.map((p) => p[0]), ys = net.map((p) => p[1]);
  const none = { inner: [], benches: [], heater: null, pieces: [] };
  if (Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 2 * t + 300) return none;
  const inner = grow(net, -t), n = inner.length, B = R.bench, C = R.clearance_mm, H = R.heaters.find((h) => h.kw === s.heater) ?? R.heaters[1], [hw, hd] = H.size_mm;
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
  /** The place of the heater nearest a door. */
  const place = (taken) => {
    let best = null;
    for (const e of edges.filter((x) => !s.heaterWall || sideOf(x.inn) === s.heaterWall)) for (let x = C.side; x + hw + C.side <= e.L + 1; x += 50) {
      const box = at(e, x, x + hw, 0, hd), clear = at(e, x - C.side, x + hw + C.side, 0, hd + C.front);
      if (!free(box) || !fits(clear, inner) || taken.some((b) => hits(b, clear))) continue;
      const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], d = Math.min(1e5, ...keep.map((k) => Math.hypot((k[0] + k[2]) / 2 - c[0], (k[1] + k[3]) / 2 - c[1])));
      if (!best || d < best.d - 1) best = { d, box, dir: e.inn };
    }
    return best;
  };
  let found = null, heater = null;
  for (const low of [true, false]) for (const x of uppers) {
    if (found) break;
    const front = at(x.e, x.p, x.q, B.depth_mm, B.depth_mm + B.low_depth_mm), taken = low ? [x.box, front] : [x.box];
    if (low && !free(front)) continue;
    const h = place(taken); if (h) { found = { x, low: low ? front : null }; heater = h; }
  }
  if (!found && uppers.length) { const x = uppers[0], front = at(x.e, x.p, x.q, B.depth_mm, B.depth_mm + B.low_depth_mm); found = { x, low: free(front) ? front : null }; }
  heater ??= found ? null : place([]);
  const benches = found ? [{ kind: 'benchTop', box: found.x.box, L: found.x.q - found.x.p, depth: B.depth_mm }, ...(found.low ? [{ kind: 'benchLow', box: found.low, L: found.x.q - found.x.p, depth: B.low_depth_mm }] : [])] : [], dir = found?.x.e.inn;
  return { inner, benches, heater, pieces: [...benches.map((b) => ({ kind: b.kind, name: b.kind === 'benchTop' ? 'upper bench (lave)' : 'lower bench (lave)', mark: 'bench', box: b.box, dir })), ...(heater ? [{ kind: 'saunaHeater', name: 'sauna heater', mark: 'BA', box: heater.box, dir: heater.dir }] : [])] };
}

/** Of two benches of the same length the one farther from the doors first. */
function farther(p, q, keep) {
  const d = (x) => Math.min(1e5, ...keep.map((k) => Math.hypot((k[0] + k[2] - x.box[0] - x.box[2]) / 2, (k[1] + k[3] - x.box[1] - x.box[3]) / 2)));
  return d(q) - d(p);
}
