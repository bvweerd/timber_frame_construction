// The wind barrier and the cladding of the eaves walls carried up past the top plate, where something stands between the
// plate and the rafters: heel posts, heel blocks, the ends of the joists. The roof is ventilated through the gap above.
import { ROLE } from '../../core/roles.js';

/** How far the layers outside the framing stand out from it (mm). @param {any} h */
export const outsideDepth = (h) => { const ext = h.walls.find((w) => w.exterior); return ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0; };

/**
 * Both eaves of strip s, from z0 to z1. Returns the area (m²).
 * @param {any} h @param {any} R @param {any} s @param {{ name: string, z0: number, z1: number, note: string, skip?: { sd: number, a0: number, a1: number }[] }} o
 *   skip: places along the eaves where a dormer has its own front
 */
export function carryUp(h, R, s, { name, z0, z1, note, skip = [] }) {
  const { b } = h, A = R.A, lo = outsideDepth(h), clad = h.walls.find((w) => w.exterior)?.layers.find((l) => l.kind === 'cladding');
  let m2 = 0;
  for (const sd of [-1, 1]) {
    const c = sd > 0 ? s.c1 : s.c0 - lo;
    let from = s.a0;
    for (const d of [...skip.filter((x) => x.sd === sd).sort((x, y) => x.a0 - y.a0), { a0: s.a1, a1: s.a1 }]) {
      if (d.a0 - from > 1) {
        b.shape({ name, role: ROLE.cladding, poly: [[from, z0], [d.a0, z0], [d.a0, z1], [from, z1]].map(([a, z]) => A.p(a, c, z)), n: R.F.across, axis: R.F.along, t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' });
        m2 += ((d.a0 - from) * (z1 - z0)) / 1e6;
      }
      from = Math.max(from, d.a1);
    }
  }
  if (clad) b.quantity(`cladding_panel_${clad.board}`, m2, note);
  b.quantity('wind_barrier_gypsum_9', m2, note);
  return m2;
}
