// A stud longer than the stock (the knee wall and the gable studs of a steep mono-pitch roof on rafters, monorafters.js
// and rafterparts.js): two pieces butt-jointed, the ends cut square and tight so that the compression passes in contact,
// a lap piece (*skarvlask*) of the same section beside the joint, screwed into both pieces. The screws each side of the
// joint carry the wind moment and shear there (the group about its centroid); the stud itself is checked as one
// member over its whole length by the caller (the lap is as strong as the stud where it is joined). Rules
// structure.stud_splice.
import { screw } from './planks.js';
import { clsOf } from '../common.js';

/** The longest piece of a 45 × t stud that fits the stock (mm): the stock less its end trims and a kerf. */
export const studMax = (cat, t) => cat.maxLengthOf('structural', `45x${t}`) - 2 * cat.endTrim - cat.kerf;

/**
 * Where and how a stud of length L (mm, foot to the top at its lower edge) is spliced: null when it fits the stock;
 * else the joint x above the foot, the lap half length, the screws of one side (offsets across the depth t and up from
 * the joint) and the check of the most loaded screw under the wind q (design, N/mm = kN/m, the stud as a simple beam).
 * The joint as low as both pieces allow (the wind moment is smallest near the foot); the shortest lap that passes.
 * ok false: no lap passes, or the stud needs more than one joint (the error is the caller's).
 * @param {any} h @param {{ L: number, top?: number, t: number, q: number, duration: string }} o top: the length at the
 *   higher edge of a sloping top (the lap stays under the lower one)
 */
export function spliceOf(h, { L, top = L, t, q, duration }) {
  const S = h.rules.structure, P = S.stud_splice, max = studMax(h.b.cat, t);
  if (top <= max) return null;
  const Rd = screw(S, 'structural_screw_6', clsOf(h, t), 45, 35, h, duration), rows = Math.max(1, Math.min(P.max_rows, Math.floor((t - 2 * P.a4_mm) / P.a2_mm) + 1));
  const across = [...Array(rows).keys()].map((i) => (rows === 1 ? t / 2 : P.a4_mm + (i * (t - 2 * P.a4_mm)) / (rows - 1)));
  let best = null;
  for (const half of P.half_mm) {
    const x = Math.max(top - max, half + P.min_foot_mm);
    if (x > max || x + half > L - 45) continue;
    const ups = []; for (let z = P.a3_mm; z <= half - P.a4_mm; z += P.a1_mm) ups.push(z);
    const pts = across.flatMap((c) => ups.map((z) => [c, z])), n = pts.length, cc = t / 2, zc = ups.reduce((s, z) => s + z, 0) / ups.length;
    const M = (q * x * (L - x)) / 2 / 1e6, V = Math.abs((q * (L / 2 - x)) / 1000), Mc = M + (V * zc) / 1000;   // kNm, kN
    const Ip = pts.reduce((s, [c, z]) => s + (c - cc) ** 2 + (z - zc) ** 2, 0);
    const F = Math.max(...pts.map(([c, z]) => Math.hypot(V / n + (Mc * 1000 * Math.abs(z - zc)) / Ip, (Mc * 1000 * Math.abs(c - cc)) / Ip)));
    const r = { x, half, pts, n, M, V, F, Rd, u: F / Rd, ok: F <= Rd, max };
    best = r;
    if (r.ok) break;
  }
  return best ?? { x: top - max, half: 0, pts: [], n: 0, M: 0, V: 0, F: 0, Rd, u: Infinity, ok: false, max, tooLong: true };
}

/** The check row of a splice for a strength result (kN per screw). */
export const spliceCheck = (r) => ({ check: `lap of a spliced stud: the most loaded of ${r.n} screws 6 × 80 each side of the joint (wind moment ${r.M.toFixed(2)} kNm, shear ${r.V.toFixed(2)} kN)`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: Math.round(r.F * 100) / 100, limit: Math.round(r.Rd * 100) / 100, u: r.u, unit: 'kN' });

/**
 * The parts of a spliced stud: the lower piece, the upper piece (the caller draws each with put(name, z0, z1, piece))
 * and the lap beside the joint (lap(z0, z1)); screw(across, z) for every screw of both sides.
 * @param {{ z0: number, sp: any, put: (piece: number, z0: number, z1: number) => void, lap: (z0: number, z1: number) => void, screw: (across: number, z: number) => void }} o
 */
export function drawSplice({ z0, sp, put, lap, screw: at }) {
  const zj = z0 + sp.x;
  put(0, z0, zj); put(1, zj, Infinity);
  lap(zj - sp.half, zj + sp.half);
  for (const [c, z] of sp.pts) for (const k of [-1, 1]) at(c, zj + k * z);
}
