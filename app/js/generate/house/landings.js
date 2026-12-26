// Where the roof and the floors land on the top plate of a wall: every truss, rafter or joist is a point load, not a
// line load. A truss c/c 1200 brings its whole reaction to one spot, so the studs, the top plate between them and the
// headers are checked with the reaction where it lands (docs/structural-review.md). Known before the walls are framed.
import { spacedPositions } from '../common.js';
import { frameOf, tributary } from './roofplan.js';
import { hipLandings } from './hiproof.js';
import { trussPositions } from './loft.js';
import { eavesMembers, positions, floorWidth } from './floorgeom.js';
import { lineLoad } from '../../structure/loads.js';
import { sizeMember } from '../../structure/members.js';
import { refOf } from './plan.js';

/** The width along the wall that each member of xs (left edges, sorted) carries: half the gap to each neighbour. */
const widths = (xs) => xs.map((a, i) => ((xs[i + 1] ?? a) - (xs[i - 1] ?? a)) / 2);

/**
 * The landings on the walls of a storey. Sets on every wall that carries trusses, rafters or joists across it:
 *   w.landings [{ u, G, Q, what, floor }]  u the middle of the member along the wall (mm), G and Q characteristic (kN)
 *   w.rest { G, Q }                        what is left as a line load (kN/m): the walls of the storey above and what they carry
 * @param {any} h storey context @param {any} hRoof the storey under the roof, its H the bearing of the roof
 * @param {any} R prepared roof @param {boolean} top does the roof stand on this storey (or on its joists)?
 */
export function setLandings(h, hRoof, R, top) {
  const { rules, project, loads } = h, roof = project.building.roof, F = frameOf(roof.ridge ?? 'x');
  const fl = h.floor && h.lineLoads ? h.floor : null, ct = h.ceilingTie ?? null;
  for (const w of h.walls) {
    if (w.top || !(w.exterior || w.loadBearing)) continue;
    const line = h.lineLoads?.(w) ?? { G: 0, Q: 0 }, out = [];
    const along = (P) => (P[0] - w.a[0]) * w.u[0] + (P[1] - w.a[1]) * w.u[1];
    const add = (frame, c, xs, g, q, what, floor) => {
      const ws = widths(xs);
      xs.forEach((a, i) => { const u = along(frame.xy(a + 22.5, c, 0)); if (u > -50 && u < w.len + 50) out.push({ u, G: (g * ws[i]) / 1000, Q: (q * ws[i]) / 1000, what, floor }); });
    };
    let used = { G: 0, Q: 0 };
    if (fl) {
      // the joists of the floor above; under a tie roof the rafters stand on their ends
      const c = fl.F.ac(w.a)[1], across = Math.abs(fl.F.ac(w.b)[1] - c) < 1, wf = floorWidth(fl, w) / 1000, S = rules.structure, I = S.imposed.floor;
      const roofW = fl.tie && w.exterior ? line.roof ?? 0 : 0;
      if (across && wf > 0) {
        used = { G: S.dead_loads.floor_intermediate * wf + loads.gRoof * roofW, Q: (I.q + I.partitions) * wf + loads.snow.s * roofW };
        for (const g of fl.groups) {
          const i = g.sup.findIndex((x) => Math.abs(x - c) < 1);
          if (i < 0) continue;
          const side = i === 0 ? 0 : i === g.sup.length - 1 ? 1 : null;
          add(fl.F, c, side == null ? positions(fl, g) : eavesMembers(fl, g, side), used.G, used.Q, 'floor joist', true);
        }
      }
    } else if (ct && R.ok) {
      const c = ct.F.ac(w.a)[1];
      if (Math.abs(ct.F.ac(w.b)[1] - c) < 1) { used = { G: line.G, Q: line.Q }; for (const p of ct.parts ?? [ct]) add(ct.F, c, p.xs, line.G, line.Q, 'ceiling joist', !!line.floor); }
    } else if (top && R.ok && (R.hip || hRoof.strips[0]?.hipL)) {
      out.push(...hipLandings(hRoof, R, w).filter((x) => x.what !== 'girder truss'));   // those stand on posts (hipPosts)
    } else if (top && R.ok && !R.tie) {
      const c = F.ac(w.a)[1], across = Math.abs(F.ac(w.b)[1] - c) < 1, t = w.dormer ? 0 : tributary(w, h.strips, roof, rules.framing.roof) / 1000;
      if (across && t > 0) for (const s of hRoof.strips) {
        if (![s.c0, s.c1, s.mid ?? NaN].some((x) => Math.abs(x - c) < 1)) continue;
        const xs = R.ridgeBeam ? spacedPositions(s.a0, s.a1, 45, rules.framing.roof.rafter_spacing_mm) : trussPositions(hRoof, R, s).xs;
        add(F, c, xs, loads.gRoof * t, loads.snow.s * t, R.ridgeBeam ? 'rafter' : 'truss', false);
      }
    }
    if (!out.length) continue;
    w.landings = out.sort((p, q) => p.u - q.u);
    w.rest = { G: Math.max(0, line.G - used.G), Q: Math.max(0, line.Q - used.Q) };
  }
}

/** The design value of a landing (kN) with snow or floor load. */
export const landingUls = (h, x) => lineLoad(h.rules.structure, { g: 0, q: 0, width: 0, gLine: x.G, qLine: x.Q, safetyClass: h.loads.safetyClass }).uls;

/**
 * The top plate (45 on the flat) between two studs under the members that land between them: bending, shear and
 * deflection as a simply supported beam (EN 1995-1-1 6.1.6, 6.1.7; the continuity over the studs is not counted).
 * @param {any} h @param {any} w wall @param {number} a centre of the stud before @param {number} c centre of the one after
 * @param {{ u: number, G: number, Q: number, floor?: boolean }[]} pts landings between them
 */
export function plateCheck(h, w, a, c, pts) {
  const S = h.rules.structure, [ts, depth] = refOf(w).stud.split('x').map(Number), rest = w.rest ?? { G: 0, Q: 0 };
  const floor = pts.some((x) => x.floor), I = S.imposed.floor;
  return sizeMember({
    S, cat: h.b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, ...(floor ? { duration: I.duration, psi2: Math.max(I.psi2, h.loads.snow.psi2) } : {}),
    candidates: [{ kind: 'solid', width: depth, depth: ts, section: `${ts}x${depth}`, groups: ['structural'], cls: 'C24' }], L: c - a,
    load: { g: 0, q: 0, width: 0, gLine: rest.G, qLine: rest.Q }, limit: S.deflection.plate, bearing: ts, support: 'the studs',
    points: pts.map((x) => ({ u: x.u - a, G: x.G, Q: x.Q })),
  });
}
