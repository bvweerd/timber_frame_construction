// The pull at the ends of the sheathed panels of an upper storey goes past the floor into the wall below: a perforated
// steel strap (hålband 40 × 2) from the end stud over the edge of the floor onto the stud under it, nailed to both (EN
// 1995-1-1 8.3.1, 8.7). Where no stud stands there one is added when its place is free; where the wall has no wall under
// it the joists of the floor take it (floorties.js). Called by holddowns.js.
import { ROLE } from '../../core/roles.js';
import { norm } from '../../core/geometry.js';
import { result } from './bracing.js';
import { refOf } from './plan.js';
import { inWall, plateClass, solids } from './wallfix.js';
import { weakest } from '../common.js';
import { floorTies } from './floorties.js';
import { nailRk } from '../../structure/nailplate.js';

const r2 = (x) => Math.round(x * 100) / 100, LEAN = 46;

/** What n nails at one end of the strap carry, and its net section (kN design). @param {any} h @param {number} n @param {string} cls of the lighter of the two studs */
export function strapCapacity(h, n, cls) {
  const S = h.rules.structure, X = S.anchors.floor_strap, k = S.timber.kmod[h.loads.serviceClass][S.wind.duration] / X.gamma_M;
  return { nails: n ** X.k_ef * k * (nailRk(S, cls) / 1000), steel: (0.9 * (X.width - X.holes * X.hole_d) * X.thickness * X.f_u) / X.gamma_M2 / 1000 };
}

/** The place for a stud under c in the wall below, at most LEAN aside: between the studs, on both plates. */
function room(own, c, H) {
  const plate = (role) => own.filter((x) => x.d.role === role), on = (list, a) => list.some((p) => p.u0 < a + 1 && p.u1 > a + 44);
  const top = plate(ROLE.topPlate), bottom = plate(ROLE.bottomPlate), rest = own.filter((x) => !top.includes(x) && !bottom.includes(x));
  void H;
  for (let e = 0; e <= LEAN; e += 1) for (const s of e ? [1, -1] : [1]) { const a = c + s * e - 22.5; if (on(top, a) && on(bottom, a) && rest.every((x) => x.u1 <= a + 0.5 || x.u0 >= a + 44.5)) return a; }
  return null;
}

/** The strap at one end of a panel: the face it lies on and the stud below, or null. */
function path(h, lower, w, A, all, c, members) {
  const l = refOf(w), near = all.filter((x) => x.kind === 'timber').map((x) => inWall(w, h.z, x)).filter((x) => x.u0 < c + 700 && x.u1 > c - 700 && x.v0 < l.q + 60 && x.v1 > l.p - 60);
  for (const [v, d] of w.exterior ? [[l.p, -1]] : [[l.p, -1], [l.q, 1]]) {
    const flush = (x) => Math.abs((d < 0 ? x.v0 : x.v1) - v) < 3;
    for (const u of lower.walls) {
      const lr = refOf(u), own = near.filter((x) => x.d.element?.startsWith(`wall/${u.id}/${lr.role}/`) && flush(x) && x.v1 - x.v0 > 60), top = own.find((x) => x.d.role === ROLE.topPlate && x.u0 < c && x.u1 > c);
      if (!top || Math.abs(u.u[0]) >= 0.5 !== Math.abs(w.u[0]) >= 0.5) continue;
      // nothing of the floor in the way of the strap on that face
      if (near.some((x) => x.u0 < c + 40 && x.u1 > c - 40 && x.z1 < -1 && x.z0 > top.z1 - 1 && (d < 0 ? x.v0 < v - 1 && x.v1 > v - 4 : x.v1 > v + 1 && x.v0 < v + 4))) continue;
      const at = own.filter((x) => x.z1 > top.z0 - 2 && x.z1 < top.z0 + 2 && x.z1 - x.z0 > 900 && x.u1 - x.u0 < 50).map((x) => ({ x, e: Math.abs((x.u0 + x.u1) / 2 - c) })).sort((a, b) => a.e - b.e)[0];
      if (at && at.e <= LEAN) return { v, d, c: (at.x.u0 + at.x.u1) / 2, zt: top.z0, wall: u.id };
      const a = room(own, c, lower.H);
      if (a == null) continue;
      const foot = own.find((x) => x.d.role === ROLE.bottomPlate && x.u0 < c && x.u1 > c), role = lr.role, no = Math.round(a);
      A.box('Stud under a strap', lr.stud, [a, top.v0, foot.z1], [a + 45, top.v1, top.z0], { role: ROLE.stud, groups: ['structural'], origin: 'rule:wall.stud', element: `wall/${u.id}/${role}/stud/strap${no}`, note: `takes the pull of the panel of wall ${w.id} above over a steel strap` });
      for (const f of [0.3, 0.7]) for (const [z, dz] of [[top.z1, -1], [foot.z0, 1]]) A.screw([a + 22.5, top.v0 + f * (top.v1 - top.v0), z], [0, 0, dz], { through: 45, receive: 400, penetration: 55, type: 'structural_screw_5', label: 'plate – stud under a strap (into end grain)' });
      const p = A.p(a, 0, 0), q = A.p(a + 45, 0, 0), k = (y) => (y[0] - u.a[0]) * u.u[0] + (y[1] - u.a[1]) * u.u[1], m = members.get(u.id)?.ref;
      m?.push({ role: 'stud', name: 'Stud under a strap', u0: Math.min(k(p), k(q)), u1: Math.max(k(p), k(q)), z0: foot.z1 + h.z, z1: top.z0 + h.z, v0: lr.p, v1: lr.q });
      return { v, d, c: a + 22.5, zt: top.z0, wall: u.id, added: true };
    }
  }
  return null;
}

/** The straps of an upper storey. Fills x.strap (u per end, or null: the engineer). @param {any} h upper storey @param {any} lower the storey below */
export function floorStraps(h, lower, axesOf, members) {
  const { b, rules } = h, X = rules.structure.anchors.floor_strap, all = solids(b), rows = [], open = [];
  let count = 0, most = 0;
  for (const x of h.holdDowns ?? []) {
    const w = h.walls.find((y) => y.id === x.wall), A = axesOf[x.wall];
    const cls = weakest(rules.structure, [w, ...lower.walls.filter((y) => !w.exterior && !y.exterior)].map((y) => plateClass(h, y)));
    let n = X.min_nails; while (n < X.max_nails && strapCapacity(h, n, cls).nails < x.T) n++;
    x.straps = (x.at ?? []).map((f, i) => {
      const c = f + (i ? 22.5 : -22.5), p = path(h, lower, w, A, all, c, members);
      if (!p) { open.push({ x, i, w, A, c, n, R: strapCapacity(h, n, cls).nails }); return null; }
      if (p.added) solids(b, all);
      // from the upper nails, 15 d over the end of the stud, to the lower ones
      const z1 = 45 + X.end_mm + (n - 1) * X.step_mm + 20, z0 = p.zt - X.end_mm - (n - 1) * X.step_mm - 20, m = (c + p.c) / 2, L = Math.hypot(z1 - z0, c - p.c);
      b.hardware({ id: 'floor_strap', pos: A.p(m, p.v + p.d, (z0 + z1) / 2), n: A.d(0, p.d, 0), axis: norm(A.d(c - p.c, 0, z1 - z0)), size: [L, X.width, X.thickness], label: 'steel strap past the floor', note: `from the end studs of the sheathed panels of the upper storey past the floor onto the studs below, ${X.min_nails} or more anchor nails in each end` });
      b.item('anchor_nail_40', 2 * n);
      count++; most = Math.max(most, n);
      return { u: c, to: p.c, n, wall: p.wall, z0: h.z + z0, z1: h.z + z1, face: p.d < 0 ? 'out' : 'in', L };
    });
    const R = strapCapacity(h, n, cls);
    if (x.straps.some(Boolean)) rows.push({ check: `pull of a panel of wall ${x.wall} on ${n} anchor nails at each end of the strap`, ref: 'EN 1995-1-1 8.2.3, 8.3.1.1 (8)', value: r2(x.T), limit: r2(R.nails), u: x.T / R.nails, unit: 'kN' }, { check: 'net section of the strap', ref: 'EN 1993-1-1 6.2.3 (2)', value: r2(x.T), limit: r2(R.steel), u: x.T / R.steel, unit: 'kN' });
  }
  const top = (re) => rows.filter((r) => re.test(r.check)).reduce((a, r) => (!a || r.u > a.u ? r : a), null);
  if (count) result(b, 'anchor', 'Hold-downs of the sheathed panels, upper storey', `${count} steel straps 40 × 2 past the floor, up to ${most} anchor nails 4.0 × 40 in each end`, [top(/nails/), top(/net section/)], 'longer closed walls along the wind or two straps on doubled studs – ask the engineer.', 'strength.holdDown');
  const tied = open.length ? floorTies(h, solids(b, all), open) : null, lost = tied?.open ?? [];
  if (tied?.n) result(b, 'anchor', 'Pull of the sheathed panels of the upper storey into the floor', `${tied.n} ends of panels with no stud under them, on blocks between the joists`, [/brackets at/, /screws/, /washer/, /nails in/, /splitting/, /bending/, /shear in/, /support/].map((re) => tied.rows.filter((r) => re.test(r.check)).reduce((a, r) => (!a || r.u > a.u ? r : a), null)).filter(Boolean), 'longer closed walls along the wind, or a wall under it – ask the engineer.', 'strength.holdDown');
  if (lost.length) b.message('warning', `Hold-downs of the upper storey with no stud of a wall under them and no joist that holds them: ${lost.map(({ x, i }) => `wall ${x.wall} at ${Math.round(x.at[i])} mm (${x.T.toFixed(1)} kN)`).join(', ')}. Put a wall under them, move the wall over a joist or make more closed wall elsewhere; otherwise the structural engineer designs what holds them.`, 'strength.holdDown');
}

/**
 * The straps over a stud from the top plate to the bottom plate where the wind (connections.js) or the back ends of an
 * overhang (overhang.js) lift a wall: on the first and the last stud, beside the openings and at most cc apart.
 * @param {any} h ground storey @param {Record<string, any>} axesOf per wall @param {Map<string, any>} members per wall
 */
export function tensionStraps(h, axesOf, members) {
  for (const lv of h.levels ?? [h]) {
    const by = new Map(), join = (id, cc, why, sides = []) => { const y = by.get(id) ?? { cc: Infinity, why: [], sides: [] }; by.set(id, { cc: Math.min(cc, y.cc), why: y.why.includes(why) ? y.why : [...y.why, why], sides: [...y.sides, ...sides] }); };
    for (const x of lv.straps ?? []) join(x.wall, x.cc, x.why);
    for (const x of lv.upliftStraps ?? []) join(x.wall, x.spacing, 'wind uplift', x.sides);
    lv.strapped = [...by].filter(([id]) => axesOf[id]).map(([id, { cc, why, sides }]) => {
      const m = members.get(id), l = m.refLayer, A = axesOf[id], w = lv.walls.find((x) => x.id === id), H = w.top ? Math.min(...w.top.map(([, z]) => z)) : lv.H, opens = lv.openings.get(id) ?? [];
      const studs = m.ref.filter((x) => x.u1 - x.u0 < 100 && x.z1 - x.z0 > H - 200).map((x) => (x.u0 + x.u1) / 2).sort((a, c) => a - c), us = new Set(studs.length ? [studs[0], studs.at(-1)] : []);
      // beside the openings on the studs next to them, two where one does not carry the half of the roof over it
      for (const o of opens) for (const [e, d] of [[o.u0, -1], [o.u1, 1]]) for (const u of studs.filter((x) => d * (x - e) > 0 && d * (x - e) < 700).sort((a, c) => d * (a - c)).slice(0, sides.find((x) => x.opening === o.id)?.straps ?? 1)) us.add(u);
      for (const [i, u] of studs.entries()) { const last = Math.max(...[...us].filter((x) => x <= u)), next = Math.min(...[...us].filter((x) => x > u)); if (i + 1 < studs.length && next - last > cc && studs[i + 1] - last > cc) us.add(u); }
      for (const u of us) h.b.hardware({ id: 'tension_strap', pos: A.p(u, l.p - 1, H / 2), n: A.d(0, -1, 0), axis: [0, 0, 1], size: [H - 10, 40, 2], label: 'steel strap', note: `from the top plate over a stud to the bottom plate, at most ${cc} c/c and beside the openings (${why.join('; ')})` });
      return { wall: id, u: [...us].sort((a, c) => a - c) };
    });
  }
}
