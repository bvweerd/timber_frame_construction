// A trimmed bay for the chimney of the wood stove (stove.js) in the floor between the storeys: where the pipe and its
// clearance to timber do not fit between two floor joists, the joists in its way are cut and end in joist hangers on
// two headers across the bay; the joists either side become trimmers, doubled by a second joist over their whole
// length (Svenskt Trä, Träguiden: växlingar i bjälklag, practice). The pipe keeps its clearance to the headers too.
// The headers (tail joists as point loads) and the trimmers (the header reactions as point loads, their own half bay)
// are sized like those of the stairs opening (storey.js): a header gets a second ply, a trimmer a third, where needed.
import { ROLE } from '../../core/roles.js';
import { add, mul } from '../../core/geometry.js';
import { hanger } from './connections.js';
import { sizeMember } from '../../structure/members.js';
import { struct, plateOn } from '../common.js';
import { FLOOR } from './floorgeom.js';

const corners = (d) => [...d.bottom, ...d.bottom.map((p) => add(p, mul(d.n, d.t)))];

/** The joists of the intermediate floor (the parts a bay may cut). @param {any} h */
export function floorJoists(h) {
  const fl = h.floor;
  if (!fl || fl.attic) return [];
  return h.b.parts.filter((d) => d.role === ROLE.joist && Math.abs(Math.min(...corners(d).map((c) => c[2])) - fl.z0) < 2);
}

/**
 * The bay for a pipe at p: { cut: [] } when no joist is in the way, { error } when the joists there cannot be trimmed,
 * else the plan of the cut. Draws nothing. @param {any} h @param {number} r pipe radius plus clearance @param {number[]} p
 */
export function planBay(h, r, p, list = floorJoists(h)) {
  const near = list.filter((d) => { const c = corners(d), x = c.map((q) => q[0]), y = c.map((q) => q[1]); return Math.max(Math.min(...x) - p[0], p[0] - Math.max(...x), 0) ** 2 + Math.max(Math.min(...y) - p[1], p[1] - Math.max(...y), 0) ** 2 < r * r; });
  if (!near.length) return { cut: [] };
  const ax = near[0].U, k = Math.abs(ax[0]) > 0.999 ? 0 : Math.abs(ax[1]) > 0.999 ? 1 : -1;
  if (k < 0) return { error: 'the joists do not run square to the plan' };
  const o = 1 - k, span = (d) => { const c = corners(d); return { d, c0: Math.min(...c.map((q) => q[k])), c1: Math.max(...c.map((q) => q[k])), a0: Math.min(...c.map((q) => q[o])), a1: Math.max(...c.map((q) => q[o])), z0: Math.min(...c.map((q) => q[2])), z1: Math.max(...c.map((q) => q[2])) }; };
  const pc = p[k], pa = p[o], h0 = pc - r - 45, h1 = pc + r, all = list.filter((d) => Math.abs(d.U[k]) > 0.999).map(span);
  const through = (s) => s.c0 < h0 - 100 && s.c1 > h1 + 45 + 100;
  const cut = near.map(span);
  if (!cut.every(through)) return { error: 'a joist in the way ends or is joined near the chimney' };
  const left = all.filter((s) => s.a1 <= pa - r && through(s)).sort((x, y) => y.a1 - x.a1)[0], right = all.filter((s) => s.a0 >= pa + r && through(s)).sort((x, y) => x.a0 - y.a0)[0];
  if (!left || !right || right.a0 - left.a1 > 1300) return { error: 'there is no whole joist on each side of it to trim to' };
  if (all.some((s) => s !== left && s !== right && !cut.some((x) => x.d === s.d) && s.a0 < right.a0 - 1 && s.a1 > left.a1 + 1 && s.c0 < h1 + 45 && s.c1 > h0)) return { error: 'another member lies in the bay' };
  return { cut, left, right, k, o, h0, h1 };
}

/** Cut the bay planned by planBay: tail joists, two headers, the trimmers doubled, hangers and screws. Returns the joists cut. */
export function trimBay(h, plan) {
  const { b } = h, { cut, left, right, k, o, h0, h1 } = plan;
  if (!cut?.length) return 0;
  const P = (a, c, z) => { const q = [0, 0, z]; q[k] = c; q[o] = a; return q; }, box = (name, role, s, a0, a1, c0, c1, element, note) => {
    const lo = P(a0, c0, s.z0), hi = P(a1, c1, s.z1);
    b.box({ name, role, section: `45x${Math.round(s.z1 - s.z0)}`, min: lo, max: hi, groups: ['structural'], origin: 'rule:house_roof.stove', element, note });
  };
  const fl = h.floor, hj = cut[0].z1 - cut[0].z0, zM = cut[0].z0 + hj / 2, q = Math.max(0, ...fl.groups.map((g) => g.joist?.load?.uls ?? 0)), dur = h.rules.structure.imposed.floor.duration;
  const { nh, nt } = sizeBay(h, plan, hj), H0 = h0 - 45 * (nh - 1), H1 = h1 + 45 * nh;
  b.parts = b.parts.filter((d) => !cut.some((x) => x.d === d));
  let tails = 0;
  for (const [i, s] of cut.entries()) {
    box('Tail joist (chimney)', ROLE.tailJoist, s, s.a0, s.a1, s.c0, H0, `stove/tail/${i}/0`, 'in a joist hanger on the header');
    box('Tail joist (chimney)', ROLE.tailJoist, s, s.a0, s.a1, H1, s.c1, `stove/tail/${i}/1`, 'in a joist hanger on the header');
    for (const [c, sd, L] of [[H0, -1, H0 - s.c0], [H1, 1, s.c1 - H1]]) {
      hanger(h, { plies: 1, depth: hj, F: (q * L) / 2000, duration: dur, what: 'tail joist on a header of the chimney bay', pos: P((s.a0 + s.a1) / 2, c, zM), n: P(0, sd, 0), axis: P(1, 0, 0), size: [65, hj - 20, 2], note: 'tail joist in the header' });
      tails += (q * L) / 2000;
    }
  }
  for (const [i, c] of [h0, h1].entries()) {
    for (let j = 1; j < nh; j++) box('Header joist (växel, chimney, second ply)', ROLE.headerJoist, cut[0], left.a1, right.a0, i ? c + 45 * j : c - 45 * j, (i ? c + 45 * j : c - 45 * j) + 45, `stove/header/${i}/${j}`, 'screwed to the header beside it every 300');
    box('Header joist (växel, chimney)', ROLE.headerJoist, cut[0], left.a1, right.a0, c, c + 45, `stove/header/${i}`, `in joist hangers on the trimmers, ${Math.round(c < h1 ? h1 - c - 45 : c - h0 - 45)} mm clear of the chimney`);
    // through the trimmer (both plies) into the end of the header, and through the header into each tail joist
    for (const [a, sd] of [[left.a0 - 45 * (nt - 1), 1], [right.a1 + 45 * (nt - 1), -1]]) b.screw({ pos: P(a, c + 22.5, zM), dir: P(sd, 0, 0), through: 45 * nt, receive: 400, penetration: 50, type: 'structural_screw_8', label: 'trimmer – header (through the trimmer)' });
    for (const t of cut) b.screw({ pos: P((t.a0 + t.a1) / 2, i ? c : c + 45, zM), dir: P(0, i ? 1 : -1, 0), through: 45 * nh, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'header – tail joist (through the header)' });
    for (const [a, sd] of [[left.a1, 1], [right.a0, -1]]) hanger(h, { plies: nh, depth: hj, F: tails / 4, duration: dur, what: 'header of the chimney bay on a trimmer', pos: P(a, c + 22.5, zM), n: P(sd, 0, 0), axis: P(0, 1, 0), size: [65, hj - 20, 2], note: 'header in the trimmer' });
  }
  for (let j = 1; j < nh; j++) for (const [i, c] of [h0 - 45 * j, h1 + 45 * j].entries()) for (let a = left.a1 + 100; a < right.a0 - 50; a += 300) b.screw({ pos: P(a, i ? c + 45 : c, zM), dir: P(0, i ? -1 : 1, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'header – second ply' });
  for (const [i, s, a0] of /** @type {[number, any, number][]} */ ([0, 1].flatMap((i) => Array.from({ length: nt - 1 }, (_, j) => [i, i ? plan.right : plan.left, i ? plan.right.a1 + 45 * j : plan.left.a0 - 45 * (j + 1)])))) {
    box('Trimmer joist (chimney, second ply)', ROLE.trimmerJoist, s, a0, a0 + 45, s.c0, s.c1, `stove/trimmer/${i}/${Math.round(a0)}`, `screwed to the joist beside it every 300: the ${nt} carry the headers`);
    for (let c = s.c0 + 150; c < s.c1 - 100; c += 300) b.screw({ pos: P(i ? a0 + 45 : a0, c, zM), dir: P(i ? -1 : 1, 0, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'trimmer – second ply' });
  }
  return cut.length;
}

/** Headers and trimmers of the bay sized (EN 1995-1-1, as the stairs opening): { nh, nt } plies, the results reported. */
function sizeBay(h, plan, depth) {
  const { b, rules } = h, { cut, left, right, h0, h1 } = plan, S = rules.structure, I = S.imposed.floor, fl = h.floor, sp = fl.spacing ?? 600;
  const common = { S, cat: b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const q = { g: S.dead_loads.floor_intermediate, q: I.q + I.partitions }, kN = (v, m2) => (v * m2) / 1e6, span = right.a0 - left.a1;
  // each tail joist brings half its span over its own width (c/c) to the header; the longer side governs
  const Lt = Math.max(...cut.map((s) => Math.max(h0 - s.c0, s.c1 - h1 - 45)));
  const points = cut.map((s) => ({ u: (s.a0 + s.a1) / 2 - left.a1, G: kN(q.g, (sp * Lt) / 2), Q: kN(q.q, (sp * Lt) / 2) }));
  const head = (n) => sizeMember({ ...common, candidates: [struct(depth, n)], L: span + 45, points, load: { ...q, width: 0 }, limit: S.deflection.joist, bearing: 45, support: 'joist hangers on the trimmers' });
  const nh = head(1).ok ? 1 : 2, H = head(nh);
  // a trimmer: half of each header (both headers, at their places) and its own half bay beside the opening
  const R = (sum) => sum / 2, tG = points.reduce((t, x) => t + x.G, 0), tQ = points.reduce((t, x) => t + x.Q, 0);
  const Lr = Math.max(left.c1 - left.c0, right.c1 - right.c0), c0 = Math.min(left.c0, right.c0);
  const tp = [h0 - c0, h1 + 45 - c0].map((u) => ({ u, G: R(tG), Q: R(tQ) }));
  // the lines of the walls the ends of the trimmers lie on
  const onto = fl.F ? plateOn(h, fl.F.ac, fl.groups.flatMap((g) => g.sup ?? []).filter((c) => [c0, c0 + Lr].some((x) => Math.abs(x - c) < 100))) : null;
  const trim = (n) => sizeMember({ ...common, candidates: [struct(depth, n)], L: Lr, points: tp, load: { ...q, width: sp / 2 }, limit: S.deflection.joist, bearing: 45, onto, support: 'the top plate' });
  const nt = [2, 3, 4].find((n) => trim(n).ok) ?? 4, T = trim(nt);
  b.strengthResult('beam', 'Chimney bay: headers (växlar)', H, `${nh} × 45 × ${depth} ${H.cls}, span ${Math.round(span)} mm, in joist hangers`, FLOOR);
  b.strengthResult('beam', 'Chimney bay: trimmers', T, `${nt} × 45 × ${depth} ${T.cls}, span ${Math.round(Lr)} mm`, FLOOR);
  return { nh, nt };
}
