// Under the studs of an exterior wall of the upper storey that bring a load down on one spot – beside a wide window, under a
// truss – the rim joist of the floor is pressed across its grain. Where it is too narrow for it alone, short studs on end
// stand behind it on the top plate, between the joists (*stående klossar*); under a post the whole rim joist makes room for
// them (floorparts.js squashBlocks). Made after the joists, around whatever lies there.
import { ROLE } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';
import { studGroups } from './crawlload.js';
import { refOf } from './plan.js';

/** @param {any} h ground storey @param {any} fl its floor above @param {any} hU the upper storey */
export function rimBlocks(h, fl, hU) {
  if (fl.tie || fl.attic || fl.look) return;
  const { b, rules } = h, S = rules.structure, T = S.timber, e = T.bearing_extra_mm, F = fl.F, hj = fl.depth, d = 95, sec = `45x${d}`;
  const cls = b.cat.calcClass(`45x${hj}`), fc = (T.k_c_90.continuous.solid * T.kmod[h.loads.serviceClass][S.imposed.floor.duration] * T[cls].f_c_90_k) / T[cls].gamma_M;
  const lying = b.parts.filter((p) => p.element?.startsWith?.('storey/') && !/^storey\/rim\//.test(p.element)).map((p) => { const ps = [...p.bottom, ...p.top], ac = ps.map(F.ac); return { a0: Math.min(...ac.map((x) => x[0])), a1: Math.max(...ac.map((x) => x[0])), c0: Math.min(...ac.map((x) => x[1])), c1: Math.max(...ac.map((x) => x[1])), z0: Math.min(...ps.map((x) => x[2])), z1: Math.max(...ps.map((x) => x[2])) }; }).filter((x) => x.z1 > fl.z0 + 1 && x.z0 < fl.z0 + hj - 1);
  for (const w of h.walls.filter((x) => x.exterior)) {
    const up = hU.walls.find((x) => x.id === h.lineLoads(w).parts?.carrier), A = F.ac(w.a), B = F.ac(w.b), P = h.lineLoads(w).parts;
    if (!up || P.cant || Math.abs(A[1] - B[1]) > 1 || Math.abs(F.ac(up.a)[1] - A[1]) > 1 || refOf(w).t < 45 + d) continue;
    const at = (u) => F.ac([up.a[0] + up.u[0] * u, up.a[1] + up.u[1] * u])[0], inward = F.ac([w.a[0] + w.v[0], w.a[1] + w.v[1]])[1] > A[1] ? 1 : -1, c0 = A[1] + inward * 45, c1 = c0 + inward * d, lo = Math.min(c0, c1), hi = Math.max(c0, c1);
    let worst = null;
    for (const g of studGroups(hU, up)) {
      const p = Math.min(at(g.u0), at(g.u1)), q = Math.max(at(g.u0), at(g.u1)), rim = 45 * (q - p + 2 * e);
      if ((up.posts ?? []).some((x) => !x.header && !x.jack && x.u > g.u0 - 1 && x.u < g.u1 + 1)) continue;      // has blocks of its own
      let area = rim, blocks = [];
      if ((g.N * 1000) / (rim * fc) > 1) for (const more of [0, 45]) {
        // what lies there already bears too; the blocks stand side by side in what is left
        const x0 = Math.max(Math.min(A[0], B[0]) + 45, p - more), x1 = Math.min(Math.max(A[0], B[0]) - 45, q + more), on = lying.filter((x) => x.a1 > x0 + 1 && x.a0 < x1 - 1 && x.c1 > lo + 1 && x.c0 < hi - 1).sort((x, y) => x.a0 - y.a0);
        blocks = []; let from = x0; for (const [s, t] of [...on.map((x) => [x.a0, x.a1]), [x1, x1]]) { for (let a = from; a + 45 <= s + 1; a += 45) blocks.push(a); from = Math.max(from, t); }
        area = rim + d * (45 * blocks.length + on.reduce((s, x) => s + Math.max(0, Math.min(x1, x.a1) - Math.max(x0, x.a0)), 0));
        if ((g.N * 1000) / (area * fc) <= 1) break;
      }
      const u = (g.N * 1000) / area / fc; if (!worst || u > worst.u) worst = { u, g, n: blocks.length, v: (g.N * 1000) / area };
      blocks.forEach((a, i) => {
        const lo3 = F.xy(a, lo, fl.z0), hi3 = F.xy(a + 45, hi, fl.z0 + hj);
        b.box({ name: 'Squash block', role: ROLE.squashBlock, section: sec, min: lo3.map((x, j) => Math.min(x, hi3[j])), max: lo3.map((x, j) => Math.max(x, hi3[j])), groups: ['structural'], origin: 'rule:storey.squashBlock', element: `storey/rimsquash/${up.id}/${Math.round(p)}/${i}`, note: `grain vertical, behind the rim joist under ${g.what} in wall ${up.id}` });
        b.screw({ pos: F.xy(a + 22.5, A[1], fl.z0 + hj / 2), dir: F.xy(0, inward, 0), through: 45, receive: d, penetration: 35, type: 'structural_screw_6', label: 'rim joist – squash block' });
      });
    }
    if (!worst || worst.g.N < 1) continue;
    const r = { ok: worst.u <= 1, result: { utilisation: worst.u, governs: 'compression across the grain of the rim joist and the top plate', checks: [{ check: 'compression across the grain of the rim joist and the top plate', ref: 'EN 1995-1-1 6.1.5', value: worst.v, limit: fc, u: worst.u, unit: 'N/mm²' }] } };
    b.strengthResult('beam', `Floor of the upper storey under wall ${up.id}`, r, `rim joist 45 × ${hj}${worst.n ? `, 45 × ${d} on end behind it (${worst.n})` : ''} under ${worst.g.what}, ${worst.g.N.toFixed(1)} kN (design)`, { code: 'strength.floor', ok: (_t, x) => x.ok, error: (top) => `Strength: the floor of the upper storey under wall ${up.id} – the rim joist under ${worst.g.what} (${worst.g.N.toFixed(1)} kN design) reaches ${percentOf(top.u)} %; ask the engineer, or make the opening narrower.` });
  }
}
