// A screw of the rules in shear, and the load a joist hanger brings into the planks it hangs on.
import { shearOf } from '../../structure/screws.js';
import { clsOf } from '../common.js';

/** The design capacity of a screw of the rules (kN) in wood of class cls (of two members the less dense): t1 under the head, t2 in the other member. */
export const screw = (S, id, cls, t1, t2, h, duration, end) => shearOf(S, { ...S.fasteners[id], cls, t1, t2, serviceClass: h.loads.serviceClass, duration, end });
/** The most used of a list of checks. */
export const worst = (rows) => rows.reduce((a, x) => (!a || x.u > a.u ? x : a), null);

/**
 * The screws between the inner planks of a header made on site: two rows, or three in a hard case, at the widest
 * spacing that passes the share of one plank on (the load spread over the header).
 * @returns {{ step: number, rows: number, F: number, R: number } | null} mm, kN per screw
 */
export function plyScrews(h, H, width, ts) {
  const S = h.rules.structure, n = H.kind === 'solid' ? (H.plies ?? 2) - (H.sandwich ? 1 : 0) : 1;
  if (n < 2 || !H.sums) return null;
  const C = S.combination, L = (width + (H.jacks ?? 1) * ts) / 1000, q = (S.safety.gamma_d[h.loads.safetyClass] * Math.max(C.g_610a * H.sums.G, C.g_610b * H.sums.G + C.q * H.sums.Q)) / L;
  const R = screw(S, 'structural_screw_6', H.cls, ts, 35, h, S.snow.duration), F = (/** @type {number[]} */ [step, rows]) => (((q * (H.sandwich ? H.sandwich.share : 1)) / n) * step) / 1000 / rows, tries = [[300, 2], [200, 2], [150, 2], [150, 3], [100, 3]], best = tries.find((x) => F(x) <= R) ?? tries[4];
  return { step: best[0], rows: best[1], F: F(best), R };
}

/**
 * What a joist hanger hangs on is often two planks: half of its load goes to the second one through screws ø6 beside the
 * hanger, drawn and counted: at least two, as many as it needs. along: the way along the planks from the
 * hanger where they run on; up: from the middle of the hanger to the middle of the planks.
 * @returns {{ n: number, F: number, R: number }}
 */
export function secondPlank(h, { F, duration, pos, n, axis, size, depth, along = axis, up = 0 }) {
  const R = screw(h.rules.structure, 'structural_screw_6', clsOf(h, depth), 45, 35, h, duration), num = Math.max(2, 2 * Math.ceil(F / 2 / R / 2)), dir = n.map((x) => -x);
  for (let i = 0; i < num / 2; i++) for (const row of [-1, 1]) {
    // beside the hanger, two above each other
    const t = size[0] / 2 + 35 + 60 * i;
    h.b.screw({ pos: pos.map((x, k) => x + along[k] * t + (k === 2 ? up + (row * depth) / 5 : 0)), dir, through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'two planks together beside a joist hanger' });
  }
  return { n: num, F: F / 2, R };
}
