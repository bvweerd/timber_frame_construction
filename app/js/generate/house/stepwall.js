// The insulated wall at the step of a tie roof over a storey and a half: the room of the higher roof strip looks out over
// the lower roof, so the framed gable there (stepgable.js) is a part of the envelope. Mineral wool between its studs (120),
// level cross battens 45 × 45 c/c 600 inside them with mineral wool between, flush with the end rafters, then the vapour
// barrier and plasterboard (practice, as the gables of an insulated storage attic).
import { uValue } from '../../physics/thermal.js';
import { CLEAR, underside } from './roofplan.js';
import { exposure } from './roofgable.js';
import { pieces } from './warmframe.js';
import { ROLE } from '../../core/roles.js';

const DEEP = 120, D2 = 45;

/**
 * The battens, the wool and the lining of the step at end e of strip g.s above strip nb.
 * @param {any} h @param {any} R the roof of this strip @param {any} g @param {number} e
 * @param {any} nb the lower strip @param {number[][]} knees the knee walls that end there (stepgable.js kneesAt) @param {number[]} studs the centres of the studs of the step @param {any} out roof output: out.steps for the energy balance
 */
export function stepWall(h, R, g, e, nb, knees, studs, out) {
  const { b, H } = h, { s, zU } = g, A = R.A, sg = e ? -1 : 1, E = e ? s.a1 : s.a0, x = (d) => E + sg * d, S = s.ends[e];
  const cm = (s.c0 + s.c1) / 2, cN = (nb.c0 + nb.c1) / 2, zN = (c) => underside(nb, H, R.tan)(c) + R.lift;
  const a0 = Math.min(x(CLEAR.wall), x(CLEAR.wall + D2)), sec = `45x${D2}`, stock = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf;
  b.begin(`Insulated wall at the step to roof strip ${nb.id + 1}`, 'cross battens 45 × 45 c/c 600 inside the studs above the lower roof, mineral wool between the studs and between the battens');
  // the width under the higher roof at height z, less that under the lower one
  const wide = (f, z, c0, c1, mid) => { const w = (f(mid) - z) / R.tan; return w > 0 ? [Math.max(c0, mid - w), Math.min(c1, mid + w)] : null; };
  const zLow = Math.min(zN(S.c0), zN(S.c1)), zTop = zU(cm);
  for (let z = zLow + 60, k = 0; z + 45 < zTop - 60; z += 600, k++) {
    const hi = wide(zU, z + 45, s.c0, s.c1, cm), lo = wide(zN, z, S.c0, S.c1, cN);
    if (!hi) break;
    const run = [Math.max(hi[0], S.c0) + 10, Math.min(hi[1], S.c1) - 10];
    let parts = lo ? [[run[0], lo[0] - 10], [lo[1] + 10, run[1]]] : [run];
    for (const [p, q, top] of knees) if (z < top + 5) parts = parts.flatMap(([u, v]) => (p > u && q < v ? [[u, p - 5], [q + 5, v]] : p <= u && q > u ? [[q + 5, v]] : p < v && q >= v ? [[u, p - 5]] : [[u, v]]));
    // longer than the stock: lapped over a stud, the next piece on top of it
    for (const [i, [p, q, dz0]] of parts.flatMap(([u, v]) => pieces(u, v, studs, stock).map(([x0, x1], j) => [x0, x1, j % 2 ? 45 : 0])).entries()) {
      const on = studs.filter((c) => c - 22.5 > p && c + 22.5 < q), zi = z + dz0;
      if (q - p < 150 || !on.length) continue;
      A.box('Cross batten of the wall at the step', sec, [a0, p, zi], [a0 + D2, q, zi + 45], { groups: ['structural'], role: ROLE.batten, origin: 'rule:roof.stepWall', element: `roof/${s.id}/stepWall/${e}/${k}/${i}`, note: 'level inside the studs of the gable above the lower roof, mineral wool between them' });
      for (const c of on) for (const dz of on.length > 1 ? [22.5] : [12, 33]) A.screw([x(CLEAR.wall + D2), c, zi + dz], [-sg, 0, 0], { through: D2, receive: DEEP, penetration: 45, type: 'structural_screw_6', label: 'cross batten – stud of the gable at the step' });
    }
  }
  b.end();
  stepLining(h, R, g, e, nb, out);
}

/** The wool, the lining and the U-value of that wall, also where its studs are the engineer's (stepgable.js). */
export function stepLining(h, R, g, e, nb, out) {
  const { b } = h, { s } = g;
  const area = exposure(h, R, g, e).reduce((t, q) => t + Math.abs(q.reduce((y, p, i) => { const r = q[(i + 1) % q.length]; return y + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2e6, 0);
  const why = `the wall of roof strip ${s.id + 1} above the lower roof of strip ${nb.id + 1}`;
  b.quantity(`mineral_wool_${DEEP}`, area, `${why}, between the studs`);
  b.quantity(`mineral_wool_${D2}`, area, `${why}, between the cross battens`);
  b.quantity('vapour_barrier_pe', area, `${why}, lapped onto that of both sloping ceilings`);
  b.quantity('gypsum_13', area, why);
  const PH = h.rules.physics, M = PH.materials, framed = (name, d) => ({ name, d, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / 600, lambdaFrame: M.timber.lambda });
  const Rsi = PH.surface.Rsi.wall, layers = [framed(`studs 45x${DEEP} + mineral wool ${DEEP}`, DEEP), framed(`cross battens 45x${D2} + mineral wool ${D2}`, D2), { name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true }, { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu }];
  out.steps = [...(out.steps ?? []), { A: area, U: uValue(layers, { Rsi, Rse: Rsi }).U, name: `Wall at the step to roof strip ${nb.id + 1}`, detail: `studs 45 × ${DEEP} + cross battens 45 × ${D2}, mineral wool` }];
  b.step('inside', `The wall above the lower roof at the step to roof strip ${nb.id + 1}: mineral wool ${DEEP} between the studs, cross battens 45 × ${D2} inside them flush with the end rafters, mineral wool ${D2} between them; the vapour barrier lapped onto that of both sloping ceilings and taped; the plasterboard after the airtightness test.`);
}
