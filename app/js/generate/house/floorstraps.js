// The pull at the ends of the sheathed panels of an upper storey goes past the floor into the wall below: a perforated
// steel strap (hålband 40 × 2) from the end stud over the edge of the floor onto the stud under it, nailed to both (EN
// 1995-1-1 8.3.1, 8.7). Where no stud stands there one is added when its place is free; where the wall has no wall under
// it the joists of the floor take it (floorties.js). Called by holddowns.js.
import { ROLE } from '../../core/roles.js';
import { bounds, norm } from '../../core/geometry.js';
import { result } from './bracing.js';
import { refOf } from './plan.js';
import { inWall, plateClass, solids } from './wallfix.js';
import { weakest } from '../common.js';
import { plateAnchors } from './connections.js';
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

/**
 * Where the joists of such a pull lift the top plate of the wall below: steel straps over the studs beside them to the bottom plate
 * (placed by tensionStraps). The weight of the closed wall round them, 1200 to each side, holds them down, and the anchor bolts of the bottom plate the rest.
 * @param {any} h lower storey @param {{ p: number[], need: number, d: any }[]} lifts @param {Record<string, any>} axesOf @param {Map<string, any>} members
 */
function plateStraps(h, lifts, axesOf, members) {
  const { b, rules } = h, S = rules.structure, X = S.anchors, q = (0.9 * S.dead_loads.wall * h.H) / 1e6, rows = [], lost = [], REACH = 1200, kmod = S.timber.kmod[h.loads.serviceClass][S.wind.duration];
  for (const w of h.walls) {
    const mine = lifts.filter((x) => x.d.element?.startsWith(`wall/${w.id}/`)).map((x) => ({ ...x, u: (x.p[0] - w.a[0]) * w.u[0] + (x.p[1] - w.a[1]) * w.u[1] })), m = members.get(w.id), l = m?.refLayer;
    if (!mine.length || !axesOf[w.id]) continue;
    const studs = m.ref.filter((x) => x.u1 - x.u0 < 100 && x.z1 - x.z0 > h.H - 200).map((x) => (x.u0 + x.u1) / 2).sort((a, c) => a - c), opens = h.openings.get(w.id) ?? [], load = new Map(), bolts = [];
    const bolt = plateAnchors(h, w).item === 'expansion_bolt_120' ? X.expansion_bolt_tension : 0, W = ((l.q - l.p) * 45 ** 2) / 6, t = S.timber[plateClass(h, w)], fd = (kmod * t.f_m_k) / t.gamma_M;
    // the two studs with a strap beside a joist, the bending of the top plate between them and the header under it where that is too much
    const spans = mine.map((x) => {
      const near = studs.find((u) => Math.abs(u - x.u) < 50), a = studs.filter((u) => u <= x.u).at(-1), c = studs.find((u) => u > x.u), on = near !== undefined ? [[near, 1]] : a === undefined || c === undefined ? [[a ?? c, 1]] : [[a, (c - x.u) / (c - a)], [c, (x.u - a) / (c - a)]];
      const M = near !== undefined ? 0 : on.length > 1 ? (x.need * (x.u - a) * (c - x.u)) / (c - a) : x.need * Math.abs(x.u - on[0][0]);
      const under = M * 1000 > W * fd ? m.ref.filter((y) => y.role === 'header' && y.u0 < x.u - 200 && y.u1 > x.u + 200 && Math.abs(y.z1 - (h.H - 45)) < 3) : [];
      return { x, on, M, hd: under[Math.floor(under.length / 2)] };
    }), heads = new Map();
    // the plate screwed down to a header, clear of the screws that are there: the middle of the screws placed
    const down = (hd, list) => {
      const v = (hd.v0 + hd.v1) / 2, at = list.map(([u, d]) => {
        const ok = (q) => { const p = axesOf[w.id].p(q, v, h.H); return q > hd.u0 + 40 && q < hd.u1 - 40 && !b.fixings.some((y) => Math.abs(y.pos[2] - p[2]) < 60 && Math.hypot(y.pos[0] - p[0], y.pos[1] - p[1]) < 42); };                      // 7 d
        let q = u; for (let k = 0; k < 300 && !ok(q); k += 5) q += 5 * d;
        axesOf[w.id].screw([q, v, h.H], [0, 0, -1], { through: 45, receive: 150, penetration: 60, type: 'structural_screw_6', label: 'top plate – header (the joists on it lift)' });
        return q;
      });
      return at.reduce((t, q) => t + q, 0) / at.length;
    };
    for (const { x, on, M: M0, hd } of spans) {
      const where = `wall ${w.id} at ${Math.round(x.u)} mm`;
      let M = M0;
      // over a wide opening: the plate screwed down to the header beside the joist, and once at both ends of the header for all joists on it, so the header takes the bending
      if (hd) {
        const same = spans.filter((y) => y.hd === hd), half = (F) => Math.ceil(Math.max(2, Math.ceil(F / X.floor_screw_withdrawal - 1e-9)) / 2), n = half(x.need), ks = (k) => Array.from({ length: k }, (_, q) => q);
        if (!heads.has(hd)) { const k = 2 * half(same.reduce((t, y) => t + y.x.need, 0)); heads.set(hd, [down(hd, ks(k).map((q) => [hd.u0 + 50 + 45 * q, 1])), down(hd, ks(k).map((q) => [hd.u1 - 50 - 45 * q, -1]))]); }
        down(hd, ks(n).flatMap((q) => [[x.u - 60 - 50 * q, -1], [x.u + 60 + 50 * q, 1]]));
        rows.push({ kind: 'header', check: `${2 * n} screws from the top plate down into the header beside the joist, ${where}`, ref: 'EN 1995-1-1 8.7.2', value: r2(x.need), limit: r2(2 * n * X.floor_screw_withdrawal), u: x.need / (2 * n * X.floor_screw_withdrawal), unit: 'kN' });
        M = Math.max(...on.map(([u]) => same.reduce((t, y) => t + y.x.need * (y.on.find(([q]) => q === u)?.[1] ?? 0), 0) * Math.min(...heads.get(hd).map((/** @type {number} */ q) => Math.abs(q - u)))));
      }
      if (M) rows.push({ kind: 'plate', check: `top plate pulled up between the straps, ${where}`, ref: 'EN 1995-1-1 6.1.6', value: r2((1000 * M) / W), limit: r2(fd), u: (1000 * M) / W / fd, unit: 'N/mm²' });
      for (const [u, f] of on) load.set(u, (load.get(u) ?? 0) + f * x.need);
      // the closed wall on either side, and what else lifts in it
      const over = opens.find((o) => o.u0 < x.u && o.u1 > x.u), from = [over ? over.u0 : x.u, over ? over.u1 : x.u];
      const lo = Math.max(from[0] - REACH, 0, ...opens.filter((o) => o.u1 <= from[0]).map((o) => o.u1)), hi = Math.min(from[1] + REACH, w.len, ...opens.filter((o) => o.u0 >= from[1]).map((o) => o.u0));
      const F = mine.filter((y) => y.u >= lo && y.u <= hi).reduce((s, y) => s + y.need, 0), G = q * (from[0] - lo + hi - from[1]), n = F > G ? (bolt ? Math.ceil((F - G) / bolt - 1e-9) : 0) : 0, hold = G + n * bolt;
      rows.push({ kind: 'weight', check: n ? `${where}: the weight of 1200 mm of wall on either side and ${n} anchor bolts more` : `${where}: the weight of 1200 mm of wall on either side`, ref: 'EN 1990 6.4.3.1 (EQU), product data', value: r2(F), limit: r2(hold), u: hold > 0 ? F / hold : 9, unit: 'kN' });
      for (let i = bolts.filter((u) => u >= lo && u <= hi).length; i < n; i++) bolts.push(on[i % on.length][0]);
      if (F > hold + 1e-9 || M * 1000 > W * fd) lost.push(`${where} (${F.toFixed(1)} kN)`);
    }
    for (const [u, F] of load) { rows.push({ kind: 'strap', check: `steel strap from the top plate over the stud, wall ${w.id} at ${Math.round(u)} mm`, ref: 'EN 1995-1-1 8.2.3', value: r2(F), limit: X.tension_strap, u: F / X.tension_strap, unit: 'kN' }); if (F > X.tension_strap) lost.push(`wall ${w.id} at ${Math.round(u)} mm (${F.toFixed(1)} kN)`); }
    (h.straps ??= []).push({ wall: w.id, at: [...load.keys()], why: 'the joists lift under the end of a sheathed panel above' });
    (h.liftLoads ??= []).push(...[...load].map(([u, F]) => ({ wall: w.id, u, F })));      // the bottom plate under the straps: wallfeet.js
    (h.liftBolts ??= []).push(...bolts.map((u) => ({ wall: w.id, u })));       // placed by wallfeet.js
  }
  const top = (kind) => rows.filter((r) => r.kind === kind && !(r.u > 1)).reduce((a, r) => (!a || r.u > a.u ? r : a), null), shown = [top('strap'), top('plate'), top('header'), top('weight')].filter(Boolean).map(({ kind: _, ...r }) => r);
  if (shown.length) result(b, 'anchor', 'Pull of the joists of the floor at the walls under them', `${lifts.length} supports of joists that lift under the ends of sheathed panels, with steel straps over the studs`, shown, 'more closed wall above, so each panel pulls less – ask the engineer.', 'strength.holdDown');
  if (lost.length) b.message('warning', `The joists under the ends of sheathed panels of the upper storey lift the top plate below more than the steel straps, the weight of the wall and its anchor bolts hold: ${[...new Set(lost)].join('; ')}. Make more closed wall above, so each panel pulls less, or a closed wall without an opening there; otherwise the structural engineer designs what holds it.`, 'strength.holdDown');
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
  if (tied?.lifts.length) plateStraps(lower, tied.lifts, axesOf, members);
  if (tied?.n) result(b, 'anchor', 'Pull of the sheathed panels of the upper storey into the floor', `${tied.n} ends of panels with no stud under them, on blocks between the joists`, [/brackets at/, /at the foot/, /screws/, /washer/, /nails in/, /splitting/, /bending/, /shear in/, /support/].map((re) => tied.rows.filter((r) => re.test(r.check)).reduce((a, r) => (!a || r.u > a.u ? r : a), null)).filter(Boolean), 'longer closed walls along the wind, or a wall under it – ask the engineer.', 'strength.holdDown');
  if (lost.length) b.message('warning', `Hold-downs of the upper storey with no stud of a wall under them and no joist that holds them: ${lost.map(({ x, i }) => `wall ${x.wall} at ${Math.round(x.at[i])} mm (${x.T.toFixed(1)} kN)`).join('; ')}. Put a wall under them, move the wall over a joist or make more closed wall elsewhere; otherwise the structural engineer designs what holds them.`, 'strength.holdDown');
}

/**
 * The straps over a stud from the top plate to the bottom plate where the wind (connections.js) or the back ends of an
 * overhang (overhang.js) lift a wall: on the first and the last stud, beside the openings and at most cc apart.
 * @param {any} h ground storey @param {Record<string, any>} axesOf per wall @param {Map<string, any>} members per wall
 */
export function tensionStraps(h, axesOf, members) {
  for (const lv of h.levels ?? [h]) {
    const by = new Map(), join = (id, cc, why, sides = [], at = []) => { const y = by.get(id) ?? { cc: Infinity, why: [], sides: [], at: [] }; by.set(id, { cc: Math.min(cc, y.cc), why: y.why.includes(why) ? y.why : [...y.why, why], sides: [...y.sides, ...sides], at: [...y.at, ...at] }); };
    for (const x of lv.straps ?? []) join(x.wall, x.cc ?? Infinity, x.why, [], x.at);
    for (const x of lv.upliftStraps ?? []) join(x.wall, x.spacing, 'wind uplift', x.sides);
    lv.strapped = [...by].filter(([id]) => axesOf[id]).map(([id, { cc, why, sides, at }]) => {
      const m = members.get(id), l = m.refLayer, A = axesOf[id], w = lv.walls.find((x) => x.id === id), H = w.top ? Math.min(...w.top.map(([, z]) => z)) : lv.H, opens = lv.openings.get(id) ?? [];
      const studs = m.ref.filter((x) => x.u1 - x.u0 < 100 && x.z1 - x.z0 > H - 200).map((x) => (x.u0 + x.u1) / 2).sort((a, c) => a - c), us = new Set([...at, ...(studs.length && cc < Infinity ? [studs[0], studs.at(-1)] : [])]);
      // beside the openings on the studs next to them, two where one does not carry the half of the roof over it
      if (cc < Infinity) for (const o of opens) for (const [e, d] of [[o.u0, -1], [o.u1, 1]]) for (const u of studs.filter((x) => d * (x - e) > 0 && d * (x - e) < 700).sort((a, c) => d * (a - c)).slice(0, sides.find((x) => x.opening === o.id)?.straps ?? 1)) us.add(u);
      if (cc < Infinity) for (const [i, u] of studs.entries()) { const last = Math.max(...[...us].filter((x) => x <= u)), next = Math.min(...[...us].filter((x) => x > u)); if (i + 1 < studs.length && next - last > cc && studs[i + 1] - last > cc) us.add(u); }
      // where a strap past the floor comes down on that face of the stud: on the other face
      const past = h.b.shapes.filter((d) => d.hardware?.id === 'floor_strap').map((d) => bounds([d])), taken = (u) => { const P = A.p(u - 20, l.p - 3, 0), Q = A.p(u + 20, l.p + 1, H), lo = P.map((v, i) => Math.min(v, Q[i])), hi = P.map((v, i) => Math.max(v, Q[i])); return past.some((y) => [0, 1, 2].every((i) => y.max[i] > lo[i] - 1 && y.min[i] < hi[i] + 1)); };
      for (const u of us) { const other = taken(u); h.b.hardware({ id: 'tension_strap', pos: A.p(u, other ? l.q + 1 : l.p - 1, H / 2), n: A.d(0, other ? 1 : -1, 0), axis: [0, 0, 1], size: [H - 10, 40, 2], label: 'steel strap', note: cc < Infinity ? `from the top plate over a stud to the bottom plate, at most ${cc} c/c and beside the openings (${why.join('; ')})` : `from the top plate over a stud to the bottom plate (${why.join('; ')})` }); }
      return { wall: id, u: [...us].sort((a, c) => a - c) };
    });
  }
}
