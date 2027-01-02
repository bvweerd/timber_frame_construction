// Where the roof and the floors land on the top plate of a wall: every truss, rafter or joist is a point load, not a
// line load. A truss c/c 1200 brings its whole reaction to one spot, so the studs, the top plate between them and the
// headers are checked with the reaction where it lands (docs/structural-review.md). Known before the walls are framed. The
// storey above comes down the same way, stud by stud, and the members of a floor with what each of them carries (floorload.js).
import { spacedPositions } from '../common.js';
import { frameOf, loftStrip, ofStrip, stripRoof, tributary } from './roofplan.js';
import { hipLandings } from './hiproof.js';
import { loftBays, loftConfig, loftSection, trussPositions } from './loft.js';
import { chordOf, hasRoom, roomSection } from './roomtruss.js';
import { eavesMembers, positions, floorWidth } from './floorgeom.js';
import { floorReactions } from './floorload.js';
import { floorDead, footOf, gather, restOver, widths } from './loadpath.js';
import { lineLoad } from '../../structure/loads.js';
import { sizeMember } from '../../structure/members.js';
import { refOf } from './plan.js';
import { plateStrength } from './seatplate.js';

/**
 * The floor of a storage loft (loft.js) over the trusses: how far it runs along the ridge and how wide it is, or null. The
 * trusses carry it to the walls: it stands between their webs, in the middle, so each end takes half – with an interior
 * support under the trusses that one counts with all of it and the eaves still with a quarter (the bottom chord runs over it).
 * @param {any} hRoof @param {any} R @returns {{ s: any, a0: number, a1: number, width: number } | null}
 */
function loftOver(hRoof, R) {
  const cfg0 = R.roof?.loft; if (!cfg0 || R.ridgeBeam || R.tie || !hRoof.project.heated || !R.HR?.loft) return null;
  const s = loftStrip(hRoof), h = hRoof.strips.length > 1 ? ofStrip(hRoof, s) : hRoof, Rs = hRoof.strips.length > 1 ? stripRoof(R, s) : R, site = Rs.siteBuilt && Rs.site?.get(s.id), T = R.HR.truss;
  const X = hasRoom(h, Rs, s) ? roomSection(h, Rs, s) : loftSection(h, Rs, s, site ? site.hb : Number(chordOf(h, Rs, s).split('x')[1]), site ? site.hw : Number(T.web.split('x')[1]));
  if (!X.riser || !(X.hi > X.lo)) return null;
  const xs = trussPositions(h, Rs, s).xs, { k0, k1 } = loftBays(Rs, s, xs, loftConfig(h, Rs.F, s, cfg0), h.rules, !!site);
  return k0 < 0 || k1 > xs.length - 1 ? null : { s, a0: xs[k0], a1: xs[k1] + 45, width: X.hi - X.lo };
}

/** The loft of loftOver on the trusses that land on wall w: each with the floor halfway to its neighbours. */
function addLoft(h, L, F, w, out) {
  const I = h.rules.structure.imposed.loft, c = F.ac(w.a)[1], end = [L.s.c0, L.s.c1].some((x) => Math.abs(x - c) < 1), mid = L.s.mid != null && Math.abs(L.s.mid - c) < 1;
  if (!end && !mid) return;
  const f = mid ? 1 : L.s.mid != null ? 0.25 : 0.5, at = (u) => F.ac([w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u])[0], on = out.filter((x) => x.what === 'truss').map((x) => ({ x, a: at(x.u) })).sort((p, q) => p.a - q.a);
  on.forEach(({ x, a }, i) => {
    const p = i ? (a + on[i - 1].a) / 2 : a, q = i + 1 < on.length ? (a + on[i + 1].a) / 2 : a, m2 = (Math.max(0, Math.min(q, L.a1) - Math.max(p, L.a0)) * L.width * f) / 1e6;
    x.G += I.g * m2; x.Q += I.q * m2;
  });
}

/** The members of the floor over wall w and the feet of a tie roof on their ends, as landings. */
function floorLandings(h, fl, w, line, along) {
  const { loads } = h, P = line.parts ?? {}, c = fl.F.ac(w.a)[1], out = [];
  const put = (a, x) => { const u = along(fl.F.xy(a, c, 0)); if (u > -50 && u < w.len + 50) out.push({ ...x, u }); };
  const more = Math.max(0, (P.wf ?? 0) * 1000 - floorWidth(fl, w));
  for (const { a, ...x } of floorReactions(h, fl, c, more)) put(a, { ...x, floor: true });
  // the roof on the ends of the joists (a tie roof), and what attic trusses bring to a wall under their middle
  const roofW = (fl.tie && w.exterior ? line.roof ?? 0 : 0) + (P.mid ?? 0);
  if (roofW > 0) for (const g of fl.groups) {
    const i = g.sup.findIndex((x) => Math.abs(x - c) < 1); if (i < 0) continue;
    const xs = i && i < g.sup.length - 1 ? positions(fl, g) : eavesMembers(fl, g, i ? 1 : 0);
    widths(xs).forEach((m, k) => put(xs[k] + 22.5, { G: (loads.gRoof * roofW * m) / 1000, Q: (loads.snow.s * roofW * m) / 1000, what: 'floor joist', floor: true }));
  }
  return { out, roofW };
}

/**
 * The wall of the upper storey over w, one load at a time (loadpath.js footOf): the studs under its trusses, the jack studs
 * beside its openings and the line load between them, moved to the measure of w. On an overhang it stands on the ends of the
 * joists: every load on the two joists beside it, levered up by k over the wall below.
 */
function fromAbove(hU, up, P, along, joists) {
  const f = footOf(hU, up), k = P.k ?? 1, U = (u) => along([up.a[0] + up.u[0] * u, up.a[1] + up.u[1] * u]), what = (x) => (x.what === 'jack stud' ? 'jack stud of the upper storey' : 'stud of the upper storey');
  const points = f.points.flatMap((x) => {
    const p = { ...x, stair: undefined, u: U(x.u), G: x.G * k, Q: x.Q * k, what: what(x) }; if (!P.cant) return [p];
    const us = [...new Set(joists)].sort((a, b) => a - b), r = us.findIndex((u) => u >= p.u); if (r < 1) return [p];
    const t = (p.u - us[r - 1]) / (us[r] - us[r - 1]); return [{ ...p, u: us[r - 1], G: p.G * (1 - t), Q: p.Q * (1 - t) }, { ...p, u: us[r], G: p.G * t, Q: p.Q * t }];
  });
  return { points, segs: f.segs.map((s) => ({ u0: Math.min(U(s.u0), U(s.u1)), u1: Math.max(U(s.u0), U(s.u1)), G: s.G * k, Q: s.Q * k })) };
}

/** Line loads that lie over each other as stretches side by side. */
function stretches(len, base, segs) {
  const at = [...new Set([0, len, ...segs.flatMap((s) => [s.u0, s.u1]).filter((u) => u > 1 && u < len - 1)])].sort((p, q) => p - q);
  return at.slice(1).map((u1, i) => { const m = (at[i] + u1) / 2, on = segs.filter((s) => s.u0 < m && s.u1 > m), sum = (key) => base[key] + on.reduce((t, s) => t + s[key], 0); return { u0: at[i], u1, G: sum('G'), Q: sum('Q') }; });
}

/**
 * The landings on the walls of a storey; the storey above first, with its openings resolved. Sets on every wall that carries
 * trusses, rafters, joists or the studs of the storey above:
 *   w.landings [{ u, G, Q, what, floor }]  u the middle of the member along the wall (mm), G and Q characteristic (kN)
 *   w.restSegs [{ u0, u1, G, Q }]          what is left as a line load (kN/m): the walls of the storey above and what they carry
 *   w.rest { G, Q }                        the largest of it along the wall
 * @param {any} h storey context @param {any} hRoof the storey under the roof, its H the bearing of the roof
 * @param {any} R prepared roof @param {boolean} top does the roof stand on this storey (or on its joists)?
 * @param {any} [hU] the storey above
 */
export function setLandings(h, hRoof, R, top, hU = null) {
  const { rules, project, loads } = h, roof = project.building.roof, F = frameOf(roof.ridge ?? 'x');
  const fl = h.floor && h.lineLoads ? h.floor : null, ct = h.ceilingTie ?? null, loft = top && R.ok && !fl ? loftOver(hRoof, R) : null;
  for (const w of [...h.walls, ...(h.beams ?? [])]) {
    if (w.top || !(w.exterior || w.loadBearing)) continue;
    const line = h.lineLoads?.(w) ?? { G: 0, Q: 0 }, out = []; let segs = [], rest = { G: 0, Q: 0 };
    const along = (P) => (P[0] - w.a[0]) * w.u[0] + (P[1] - w.a[1]) * w.u[1];
    const add = (frame, c, xs, g, q, what, floor) => {
      const ws = widths(xs);
      xs.forEach((a, i) => { const u = along(frame.xy(a + 22.5, c, 0)); if (u > -50 && u < w.len + 50) out.push({ u, G: (g * ws[i]) / 1000, Q: (q * ws[i]) / 1000, what, floor }); });
    };
    if (fl) {
      // the members of the floor above; under a tie roof the rafters stand on their ends; the wall on them load by load
      const P = line.parts ?? {}, across = Math.abs(fl.F.ac(w.b)[1] - fl.F.ac(w.a)[1]) < 1, S = rules.structure, I = S.imposed.floor;
      rest = { G: line.G, Q: line.Q };
      if (across && P.wf > 0) {
        const x = floorLandings(h, fl, w, line, along); out.push(...x.out);
        rest = { G: rest.G - floorDead(h, fl) * P.wf - loads.gRoof * x.roofW, Q: rest.Q - (I.q + I.partitions) * P.wf - loads.snow.s * x.roofW };
      }
      const up = P.carrier && hU ? hU.walls.find((x) => x.id === P.carrier) : null;
      if (up) {
        const a = fromAbove(hU, up, P, along, out.map((x) => x.u)); out.push(...a.points); segs = a.segs;
        rest = { G: rest.G - loads.gRoof * P.onWall - (P.k ?? 1) * P.ceil.G, Q: rest.Q - loads.snow.s * P.onWall - P.ceil.Q - P.valley };
      }
    } else if (ct && R.ok) {
      const c = ct.F.ac(w.a)[1];
      if (Math.abs(ct.F.ac(w.b)[1] - c) < 1) for (const p of ct.parts ?? [ct]) {
        const n = out.length, I = rules.structure.imposed.loft, ws = widths(p.xs), L = line.loft ?? 0; add(ct.F, c, p.xs, line.G - I.g * L, line.Q - I.q * L, 'ceiling joist', !!line.floor);
        // the storage floor lies on some of the joists: on an eaves wall each of them brings half of its own end span
        if (L) p.joists.forEach((j, i) => { const x = out.slice(n).find((y) => Math.abs(y.u - along(ct.F.xy(j.a + 22.5, c, 0))) < 1); if (!x || !j.loft) return; const m = ((Math.abs(c - j.sup[0]) < Math.abs(c - j.sup.at(-1)) ? j.sup[1] - j.sup[0] : j.sup.at(-1) - j.sup.at(-2)) / 2000) * ws[i] / 1000; x.G += I.g * m; x.Q += I.q * m; });
      }
      else rest = { G: line.G, Q: line.Q };
    } else if (top && R.ok && (R.hip || hRoof.strips[0]?.hipL)) {
      out.push(...hipLandings(hRoof, R, w).filter((x) => x.what !== 'girder truss'));   // those stand on posts (hipPosts)
    } else if (top && R.ok && !R.tie) {
      const c = F.ac(w.a)[1], across = Math.abs(F.ac(w.b)[1] - c) < 1;
      if (across && !w.dormer) for (const s of hRoof.strips) {   // (a wall under two strips: each truss with its own span)
        if (![s.c0, s.c1, s.mid ?? NaN].some((x) => Math.abs(x - c) < 1)) continue;
        const t = tributary(w, [s], roof, rules.framing.roof) / 1000; if (t <= 0) continue;
        const xs = R.ridgeBeam ? spacedPositions(s.a0, s.a1, 45, rules.framing.roof.rafter_spacing_mm) : trussPositions(hRoof, R, s).xs;
        add(F, c, xs, loads.gRoof * t, loads.snow.s * t, R.ridgeBeam ? 'rafter' : 'truss', false);
      }
    }
    if (loft) addLoft(h, loft, F, w, out);
    if (!out.length) continue;
    w.landings = gather(out);
    w.restSegs = stretches(w.len, { G: Math.max(0, rest.G), Q: Math.max(0, rest.Q) }, segs);
    w.rest = { G: Math.max(...w.restSegs.map((s) => s.G)), Q: Math.max(...w.restSegs.map((s) => s.Q)) };
  }
}

/** A landing whose load, with what the wall brings between two studs, crushes the bottom plate under one stud (EN 1995-1-1 6.1.5). */
export function tooMuch(h, w, x) {
  const f = refOf(w), rest = w.rest ?? { G: 0, Q: 0 }, s = f.spacing / 1000, N = landingUls(h, { G: x.G + rest.G * s, Q: x.Q + rest.Q * s });
  return (N * 1000) / (f.t * (Number(f.stud.split('x')[0]) + 2 * h.rules.structure.timber.bearing_extra_mm)) > plateStrength(h, w);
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
  const S = h.rules.structure, sec = refOf(w).stud, [ts, depth] = sec.split('x').map(Number), rest = restOver(w, a, c);
  const floor = pts.some((x) => x.floor), I = S.imposed.floor;
  return sizeMember({
    S, cat: h.b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, ...(floor ? { duration: I.duration, psi2: Math.max(I.psi2, h.loads.snow.psi2) } : {}),
    candidates: [{ kind: 'solid', width: depth, depth: ts, section: `${ts}x${depth}`, groups: ['structural'] }], L: c - a,
    load: { g: 0, q: 0, width: 0, gLine: rest.G, qLine: rest.Q }, limit: S.deflection.plate, bearing: ts, support: 'the studs',
    points: pts.map((x) => ({ u: x.u - a, G: x.G, Q: x.Q })),
  });
}
