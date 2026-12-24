// The wind barrier and the cladding of the eaves walls carried up past the top plate, where something stands between the
// plate and the rafters: heel posts, heel blocks, the ends of the joists. The roof is ventilated through the gap above.
import { ROLE } from '../../core/roles.js';
import { cladShape, windBarrier } from './facade.js';

/** How far the layers outside the framing stand out from it (mm). @param {any} h */
export const outsideDepth = (h) => { const ext = h.walls.find((w) => w.exterior); return ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0; };

/**
 * Both eaves of strip s, from z0 to z1. Returns the area (m²).
 * @param {any} h @param {any} R @param {any} s @param {{ name: string, z0: number, z1: number, note: string, skip?: { sd: number, a0: number, a1: number }[], sides?: number[] }} o
 *   skip: places along the eaves where a dormer has its own front
 */
export function carryUp(h, R, s, { name, z0, z1, note, skip = [], sides = [-1, 1] }) {
  const { b } = h, A = R.A, lo = outsideDepth(h), clad = h.walls.find((w) => w.exterior)?.layers.find((l) => l.kind === 'cladding');
  // the boards at the outside, the wind barrier on the framing, the ventilated cavity between them
  const board = Math.min(lo, clad?.t ?? 22), barrier = windBarrier(h.project), wind = barrier.t;
  let m2 = 0;
  for (const sd of sides) {
    const c = sd > 0 ? s.c1 + lo - board : s.c0 - lo, cw = sd > 0 ? s.c1 : s.c0 - wind;
    let from = s.a0;
    for (const d of [...skip.filter((x) => x.sd === sd).sort((x, y) => x.a0 - y.a0), { a0: s.a1, a1: s.a1 }]) {
      if (d.a0 - from > 1) {
        cladShape(b, { name, role: ROLE.cladding, poly: [[from, z0], [d.a0, z0], [d.a0, z1], [from, z1]].map(([a, z]) => A.p(a, c, z)), n: R.F.across, axis: R.F.along, t: Math.max(1, board), colour: '#c8b48c', layer: 'cladding' }, A.d(0, sd, 0));
        if (lo > board + wind) b.shape({ name: 'Wind barrier (eaves)', role: ROLE.windBarrier, poly: [[from, z0], [d.a0, z0], [d.a0, z1], [from, z1]].map(([a, z]) => A.p(a, cw, z)), n: R.F.across, axis: R.F.along, t: wind, colour: '#e9e4da', layer: 'sheets' });
        m2 += ((d.a0 - from) * (z1 - z0)) / 1e6;
      }
      from = Math.max(from, d.a1);
    }
  }
  if (clad) b.quantity(`cladding_panel_${clad.board}`, m2, note);
  b.quantity(barrier.id, m2, note);
  if (clad && lo > board + wind) b.quantity('batten_28x70', (m2 / 0.6) * 1.1, `nailing battens of the cladding ${note}`);
  return m2;
}
