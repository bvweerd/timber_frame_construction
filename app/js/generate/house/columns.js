// A column (*pelare*) in the ground storey under a post of the ridge beam or a purlin on an upper storey that has no
// wall under it (roof.postColumns, docs/variants.md#purlins-åsar): a glulam column from a pad in the slab up to the
// floor, squash blocks in the floor zone over it beside the joists, the post studs of the upper wall on top. Sized by
// calculation (EN 1995-1-1 6.3.2); the pad as under any post (slab.js).
import { stud } from '../../structure/timber.js';
import { result } from './bracing.js';
import { positions } from './floorgeom.js';
import { ROLE } from '../../core/roles.js';

/**
 * The column under post p of wall w of the upper storey at plan point P: sized, kept in h.columns for the floor, the
 * pad and the parts. N, G, Q: the post with the upper wall over its studs (kN, design and characteristic).
 * @returns {boolean} false where no glulam column of the catalogue passes (reported)
 */
export function addColumn(h, w, p, P, { N, G, Q }) {
  const S = h.rules.structure, cat = h.b.cat, cls = cat.group('glulam')?.strength_class ?? 'GL30c', L = h.H;
  const cands = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([b, d]) => b >= 90 && d >= b && d <= 225).sort((x, y) => x[0] * x[1] - y[0] * y[1]);
  // a floor joist that runs over the column takes its share of the post (45 of d) across its grain: on the column top,
  // 30 mm each side counted (EN 1995-1-1 6.1.5, k_c,90 of a discrete support) – assumed for every column
  const T = S.timber, m = T.C24, fc90 = (T.kmod[h.loads.serviceClass][S.snow.duration] * m.f_c_90_k) / m.gamma_M;
  const joist = (b, d) => { const s = ((N * 1000 * 45) / d) / (45 * (b + 2 * T.bearing_extra_mm)), lim = T.k_c_90.discrete.solid * fc90; return { check: 'bearing of a floor joist across the column top', ref: 'EN 1995-1-1 6.1.5', value: Math.round(s * 100) / 100, limit: Math.round(lim * 100) / 100, u: s / lim, unit: 'N/mm²' }; };
  let pick = null;
  for (const [b, d] of cands) {
    const r = stud(S, { cls, b: d, h: b, L, serviceClass: h.loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }] });
    const c = { ...r.checks[0], check: 'column: buckling about its weak axis', value: Math.round(r.checks[0].u * 100) / 100 };
    pick = { b, d, r, checks: [c, joist(b, d)] };
    if (pick.checks.every((x) => x.u <= 1)) break;
  }
  if (!pick) return false;
  const name = `column under ${p.wall}`;
  result(h.b, 'stud', `Column (pelare) under ${p.wall}`, `limträ ${pick.b} × ${pick.d} ${cls}, ${Math.round(L)} mm from the slab to the floor, N = ${N.toFixed(1)} kN, kc ${pick.r.kc.toFixed(2)}`, pick.checks, 'a larger column, or a wall under the post – ask the engineer.', 'strength.stud');
  h.columns = [...(h.columns ?? []), { P, b: pick.b, d: pick.d, section: `${pick.b}x${pick.d}`, N, G, Q, name, u: w.u, upper: w.id, half: p.half }];
  h.b.message('info', `Roof: ${p.wall.replace(/ on wall \S+$/, '')} of the upper storey has no wall under it – a column limträ ${pick.b} × ${pick.d} in the ground storey at (${P.map(Math.round).join(', ')}) carries it, on a pad in the slab, with squash blocks in the floor over it.`, 'storey.column');
  return true;
}

/** The corners of a column in plan: d along the upper wall, b across it. */
const corners = (k) => { const v = [-k.u[1], k.u[0]], G = (s, t) => [k.P[0] + k.u[0] * s + v[0] * t, k.P[1] + k.u[1] * s + v[1] * t]; return [G(-k.d / 2, -k.b / 2), G(k.d / 2, k.b / 2)]; };

/**
 * The squash blocks over each column in the floor zone (grain vertical, as deep as the joists), beside the joists that
 * run over it – those stay whole and bear on the column too. Returns the cut-outs the joists keep clear of.
 */
export function columnBlocks(h, fl) {
  const { b } = h, { F } = fl, cuts = [];
  for (const [i, k] of (h.columns ?? []).entries()) {
    const [p, q] = corners(k).map(F.ac), A0 = Math.min(p[0], q[0]), A1 = Math.max(p[0], q[0]);
    // the blocks across the joists as wide as a stock section that covers the column
    const w = Number(h.b.cat.sections(['structural']).map((x) => Number(x.split('x')[1])).filter((x) => x >= Math.abs(p[1] - q[1]) - 0.5).sort((x, y) => x - y)[0] ?? Math.abs(p[1] - q[1]));
    const cm = (p[1] + q[1]) / 2, C0 = cm - w / 2, C1 = cm + w / 2;
    const g = fl.groups.find((x) => C0 >= x.c0 - 1 && C1 <= x.c1 + 1 && A0 >= x.a0 - 1 && A1 <= x.a1 + 1) ?? fl.groups[0];
    const over = positions(fl, g).filter((a) => a < A1 && a + 45 > A0).sort((x, y) => x - y);
    let from = A0;
    const pieces = [];
    // blocks of 45 (stock), as many as fit in each gap beside the joists
    const fill = (x, y) => { for (let n = Math.floor((y - x + 1) / 45), j = 0; j < n; j++) pieces.push([x + j * 45, x + (j + 1) * 45]); };
    for (const a of over) { fill(from, a); from = Math.max(from, a + 45); }
    fill(from, A1);
    pieces.forEach(([a0, a1], j) => {
      cuts.push({ a0, a1, c0: C0, c1: C1, inner: true });
      const lo = F.xy(a0, C0, 0), hi = F.xy(a1, C1, 0);
      b.box({ name: 'Squash block', role: ROLE.squashBlock, section: `45x${Math.round(C1 - C0)}`, min: [Math.min(lo[0], hi[0]), Math.min(lo[1], hi[1]), fl.z0], max: [Math.max(lo[0], hi[0]), Math.max(lo[1], hi[1]), fl.z0 + fl.depth], groups: ['structural'], origin: 'rule:storey.columnBlock', element: `storey/column/${i}/block/${j}`, note: `over the ${k.name}: grain vertical, carries the post through the floor onto the column${over.length ? ' beside the joist that runs over it' : ''}` });
      const m = F.xy((a0 + a1) / 2, (C0 + C1) / 2, 0);
      b.screw({ pos: [m[0], m[1], fl.z0 + 40], dir: [0, 0, -1], through: 40, receive: 225, penetration: 60, type: 'structural_screw_8', label: 'squash block – column (screwed down into its top)' });
    });
    k.joists = over.length;
  }
  return cuts;
}

/** The columns as parts: glulam from the slab to the floor, a post base on the pad and angle brackets under the floor. */
export function buildColumns(h) {
  const { b } = h;
  for (const [i, k] of (h.columns ?? []).entries()) {
    const [p, q] = corners(k), lo = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), 0], hi = [Math.max(p[0], q[0]), Math.max(p[1], q[1]), h.H];
    b.box({ name: 'Column (pelare)', role: ROLE.purlinPost, section: k.section, min: lo, max: hi, groups: ['glulam'], origin: 'rule:storey.column', element: `storey/column/${i}`, note: `under ${k.name.replace(/^column under /, '')} of the upper storey: on a post base on the pad in the slab, angle brackets to the floor over it` });
    b.hardware({ id: 'pier_bracket', pos: [k.P[0], k.P[1], 0], n: [0, 0, 1], axis: [k.u[0], k.u[1], 0], size: [k.d + 40, k.b + 40, 4], label: 'post base (stolpsko)', note: `under the ${k.name}, anchored in the pad` });
    for (const sd of [-1, 1]) b.angleBracket({ c: [k.P[0] + (sd * k.u[0] * k.d) / 2, k.P[1] + (sd * k.u[1] * k.d) / 2, h.H], nA: [sd * k.u[0], sd * k.u[1], 0], nB: [0, 0, -1], note: `${k.name} – floor over it` });
  }
}
