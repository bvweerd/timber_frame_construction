// A post through the floor where the wall below runs across the wall above: the pack of studs stands along its own wall, the
// studs under it along theirs, so only the crossing of the two walls touches – 95 × 95 mm of a pack 270 long. Too small across
// the grain for the load: a steel plate between the floor board and the squash blocks, as long as both packs, spreads it.
import { percentOf } from '../../core/rounding.js';
import { refOf } from './plan.js';

/**
 * The plate over the squash blocks under post p of lower wall q (its load from wall p.fromAbove), or null where the walls
 * are in line or the crossing carries it. Its thickness as a plate that overhangs its support by c with an even pressure:
 * c = t·√(fy / (3·σ·γM0)), EN 1993-1-8 (6.5).
 * @param {any} h ground storey @param {any} hU the upper storey @param {any} q @param {any} p
 * @returns {{ t: number, along: number, across: number } | null} mm: thickness, along wall q, across it
 */
export function crossPlate(h, hU, q, p) {
  const S = h.rules.structure, T = S.timber, X = S.bearing_plate, w = hU?.walls.find((x) => x.id === p.fromAbove); if (!w || Math.abs(q.u[0] * w.u[0] + q.u[1] * w.u[1]) > 0.5) return null;
  const P = [q.a[0] + q.u[0] * p.u, q.a[1] + q.u[1] * p.u], top = (w.posts ?? []).find((x) => !x.header && Math.hypot(w.a[0] + w.u[0] * x.u - P[0], w.a[1] + w.u[1] * x.u - P[1]) < 300); if (!top) return null;
  const tU = refOf(w).t, tL = refOf(q).t, U = 2 * top.half, L = 2 * p.half, cls = h.b.cat.findSection(refOf(w).stud ?? '45x95', ['structural'])?.item?.class ?? 'C24';
  const f = (T.k_c_90.continuous.solid * T.kmod[h.loads.serviceClass][S.snow.duration] * T[cls].f_c_90_k) / T[cls].gamma_M;
  if ((p.N * 1000) / (tU * (Math.min(U, tL) + 2 * T.bearing_extra_mm) * f) <= 1) return null;
  // the larger overhang, with the pressure of the pack on that side
  const need = Math.max(...[[U, tL, tU], [L, tU, tL]].map(([l, on, width]) => (Math.max(0, l - on) / 2) * Math.sqrt((3 * p.N * 1000) / (l * width) / X.f_y))), t = X.cross_mm.find((x) => x >= need) ?? null, name = p.wall.replace(/ on wall \S+/, '').replace(/ \(from .*$/, '');
  if (!t) { h.b.message('warning', `Post through the floor: ${name} on wall ${w.id} stands across wall ${q.id}; no steel plate of the rules spreads its ${p.N.toFixed(1)} kN (design) over the studs below – ask the engineer, or put a wall in line below.`, 'storey.postCross'); return null; }
  h.b.message('info', `Post through the floor: ${name} on wall ${w.id} stands across wall ${q.id}; a steel plate ${Math.round(L)} × ${Math.round(U)} × ${t} mm S235 on the squash blocks spreads its ${p.N.toFixed(1)} kN (design) – the timber alone touches on ${Math.round(Math.min(U, tL))} × ${Math.round(tU)} mm; the plate is used for ${percentOf((need / t) ** 2)} % (EN 1993-1-8, 6.2.5).`, 'storey.postCross');
  return { t, along: L, across: U };
}
