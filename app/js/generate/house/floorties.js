// The pull at the end of a sheathed panel of an upper storey where no stud stands under it: into the joists of the floor.
//   rod:    the hold-down (holddowns.js) on a rod M12 through the floor and a block upright between the joists on either side
//   strap:  where the joists cross the wall, a strap 40 × 2 from the end stud onto the face of such a block
//   packer: where a joist stands in the way of the rod, a strap onto a piece of joist screwed to its face
// The joists take it in bending to their supports; what their own weight does not hold there gets angle brackets on the plate.
import { ROLE } from '../../core/roles.js';
import { norm } from '../../core/geometry.js';
import { splitting, lateral } from '../../structure/notch.js';
import { screw } from './planks.js';
import { refOf } from './plan.js';
import { inWall, nogginRule } from './wallfix.js';

const T = 45, ROD = 42, CLEAR = 30, LEAN = 46, OUT = 15, STEP = 20, TOP = 30, UNDER = 20, r2 = (x) => Math.round(x * 100) / 100;
/** @param {any[]} near @param {number[]} box u0, u1, v0, v1, z0, z1 @param {any[]} [not] */
const hits = (near, [u0, u1, v0, v1, z0, z1], not = []) => near.some((x) => !not.includes(x) && x.kind !== 'hardware' && x.u1 > u0 + 1 && x.u0 < u1 - 1 && x.v1 > v0 + 1 && x.v0 < v1 - 1 && x.z1 > z0 + 1 && x.z0 < z1 - 1);

/** The members of the floor under the wall round c: upright planks with one top, along the wall and across it. */
function joists(near, depth) {
  const all = near.filter((x) => x.kind === 'timber' && x.z1 < -1 && x.z1 > -80 && x.z1 - x.z0 > Math.min(140, depth - 5)), thin = (x, a) => x[`${a}1`] - x[`${a}0`];
  return { along: all.filter((x) => thin(x, 'v') < 100 && thin(x, 'u') > 600), across: all.filter((x) => thin(x, 'u') < 100 && thin(x, 'v') > 600) };
}

/** What a block between two members l and r gives each of them of a pull at s. */
const shares = (l, r, a, s) => { const g = r[`${a}0`] - l[`${a}1`], f = (s - l[`${a}1`]) / g; return [{ j: l, f: 1 - f }, { j: r, f }]; };

/** The place for the tie of a pull at the end stud at c (the rod at p), or null. */
function place(near, { c, p, m, half, sides, depth, nails, long }) {
  const { along, across } = joists(near, depth), hb = [220, 195, 170, 145].find((d) => d <= depth && nails <= 1 + (d - TOP - UNDER) / STEP);
  // across the wall: a block between the two joists beside the strap, its face in line with the stud
  const over = across.filter((x) => x.v0 < m + 20 && x.v1 > m - 20).sort((a, b) => a.u0 - b.u0);
  if (over.length > 1 && hb) for (let e = 0; e <= LEAN; e++) for (const s of e ? [1, -1] : [1]) {
    const to = c + s * e, l = over.filter((x) => x.u1 <= to - 22).sort((a, b) => b.u1 - a.u1)[0], r = over.filter((x) => x.u0 >= to + 22).sort((a, b) => a.u0 - b.u0)[0];
    if (!l || !r || r.u0 - l.u1 > 1300 || over.some((x) => x.u1 > to - 22 && x.u0 < to + 22)) continue;
    const z = Math.min(l.z1, r.z1);
    for (const [v, d] of sides) for (let out = 0; out <= OUT; out += 2.5) {
      const f = v + d * out, box = [l.u1, r.u0, Math.min(f, f - d * T), Math.max(f, f - d * T), z - hb, z];
      if (!hits(near, box)) return { kind: 'strap', box, hb, v, d, out, to, z, on: shares(l, r, 'u', to) };
    }
  }
  // along the wall: the rod in the middle of the stud, or as far aside as the fitting (60 wide) goes on a deep one
  const run = along.filter((x) => x.u0 < p - 30 && x.u1 > p + 30), hr = depth >= 190 ? 145 : 95;
  for (let e = 0; e <= Math.max(0, half - 32); e += 5) for (const at of e ? [m + e, m - e] : [m]) {
    const l = run.filter((x) => x.v1 <= at - CLEAR).sort((a, b) => b.v1 - a.v1)[0], r = run.filter((x) => x.v0 >= at + CLEAR).sort((a, b) => a.v0 - b.v0)[0];
    if (!l || !r || r.v0 - l.v1 > 1300 || run.some((x) => x.v1 > at - CLEAR && x.v0 < at + CLEAR)) continue;
    const z = Math.min(l.z1, r.z1), box = [p - 22.5, p + 22.5, l.v1, r.v0, z - hr, z];
    if (!hits(near, box)) return { kind: 'rod', box, hb: hr, z, rodV: at, on: shares(l, r, 'v', at) };
  }
  // a joist in the way of the rod: pieces of joist on its face, out to the face of the stud
  if (hb) for (const x of along.filter((y) => y.v0 < m + 110 && y.v1 > m - 110)) for (const [v, d] of sides) for (const n of [1, 2]) {
    const face = d > 0 ? x.v1 : x.v0, f = face + d * n * T, out = d * (f - v);
    if (out < -2 || out > OUT) continue;
    for (let k = 0; k <= (long ? 100 : 40); k += 20) for (const s of k ? [1, -1] : [1]) {
      const len = long ? 500 : 260, u0 = c - len / 2 + s * k, box = [u0, u0 + len, Math.min(face, f), Math.max(face, f), x.z1 - hb, x.z1];
      if (box[0] > x.u0 - 1 && box[1] < x.u1 + 1 && !hits(near, box, [x])) return { kind: 'packer', box, hb, v, d, out, to: c, z: x.z1, n, face, on: [{ j: x, f: 1 }] };
    }
  }
  return null;
}

/** The ends of a joist: what it stands on there, and the sides where an angle bracket has room. */
function ends(all, j) {
  const b = j.b, k = b.max[0] - b.min[0] > b.max[1] - b.min[1] ? 0 : 1, o = 1 - k, inside = (x, lo, hi) => x.kind !== 'hardware' && x.d !== j.d && [0, 1, 2].every((i) => x.b.max[i] > lo[i] + 1 && x.b.min[i] < hi[i] - 1);
  // the first and the last support: an overhang goes past it
  const at = [0, 1].map((i) => {
    const e = i ? b.max[k] : b.min[k], under = all.filter((x) => x.kind === 'timber' && Math.abs(x.b.max[2] - b.min[2]) < 3 && x.b.max[o] > b.min[o] + 5 && x.b.min[o] < b.max[o] - 5 && x.b.max[k] > b.min[k] && x.b.min[k] < b.max[k]).map((x) => [Math.max(x.b.min[k], b.min[k]), Math.min(x.b.max[k], b.max[k])]).filter(([p, q]) => q - p > 30).sort((p, q) => (i ? q[1] - p[1] : p[0] - q[0]))[0];
    if (!under) return { free: [], s: e };
    const mid = (under[0] + under[1]) / 2, sides = (s) => [-1, 1].filter((d) => {
      const lo = [0, 0, b.min[2]], hi = [0, 0, b.min[2] + 72], f = d < 0 ? b.min[o] : b.max[o];
      lo[k] = s - 20; hi[k] = s + 20; lo[o] = Math.min(f, f + d * 72); hi[o] = Math.max(f, f + d * 72);
      // the plate goes on beside the joist for the other leg
      const pl = [[0, 0, b.min[2] - 5], [0, 0, b.min[2] - 1]]; for (const p of pl) { p[k] = s; p[o] = f + d * 50; }
      return !all.some((x) => inside(x, lo, hi)) && all.some((x) => x.kind === 'timber' && [0, 1].every((i) => x.b.min[i] < pl[0][i] && x.b.max[i] > pl[0][i]) && Math.abs(x.b.max[2] - b.min[2]) < 3);
    });
    // in the middle of the support, or where more of the sides are free
    let best = { s: mid, free: sides(mid) };
    for (let s = under[0] + 20; s <= under[1] - 20 && best.free.length < 2; s += 10) { const free = sides(s); if (free.length > best.free.length) best = { s, free }; }
    return best;
  });
  return { k, o, at, L: Math.abs(at[1].s - at[0].s) };
}

/** Bending, shear and the pull at the supports of the joists; the plans on a joist that does not hold it are given up. */
function joistForces(h, all, plans) {
  const S = h.rules.structure, A = S.anchors, k = S.timber.kmod[h.loads.serviceClass][S.wind.duration], by = new Map(), rows = [], ties = [];
  for (const p of plans) for (const { j, f } of p.on) { const d = j.d; by.set(d, [...(by.get(d) ?? []), { p, F: f * p.T, axis: Math.abs(p.w.u[0]) > 0.5 ? 0 : 1 }]); }
  for (const [d, loads] of by) {
    if (/Rim/.test(d.name)) continue;                                        // it lies on the wall below all along
    const solid = all.find((x) => x.d === d), E = ends(all, solid), [s0] = [E.at[0].s], b = Math.min(solid.b.max[E.o] - solid.b.min[E.o], 200), H = solid.b.max[2] - solid.b.min[2], m = S.timber[h.b.cat.calcClass(`45x${Math.round(H)}`)];
    const dead = (0.9 * S.dead_loads.floor_intermediate * ((h.floor?.spacing ?? 300) / 1000) * (E.L / 1000)) / 2, W = (b * H * H) / 6, need = [0, 0];
    let M = 0, V = 0;
    // one wind at a time: the pull at one end of the panels along one axis; the other end of a panel presses on the joist under it
    for (const axis of [0, 1]) for (const end of [0, 1]) {
      const act = loads.filter((x) => x.axis === axis).map((x) => ({ P: x.p.i === end ? x.F : -x.F, a: Math.max(0, Math.min(E.L, x.p.at[E.k] - s0)) })), up = act.filter((x) => x.P > 0);
      if (!up.length) continue;
      const R = [act.reduce((t, x) => t + (x.P * (E.L - x.a)) / E.L, 0), act.reduce((t, x) => t + (x.P * x.a) / E.L, 0)];
      for (const i of [0, 1]) need[i] = Math.max(need[i], R[i] - dead);
      V = Math.max(V, up.reduce((t, x) => t + (x.P * (E.L - x.a)) / E.L, 0), up.reduce((t, x) => t + (x.P * x.a) / E.L, 0));
      for (const q of up) M = Math.max(M, up.reduce((t, x) => t + (x.P * (q.a < x.a ? q.a * (E.L - x.a) : x.a * (E.L - q.a))) / E.L, 0));
    }
    const fm = ((k * m.f_m_k) / m.gamma_M) * lateral(m, { b, h: H, held: E.L }), fv = (k * m.f_v_k) / m.gamma_M, sm = (1000 * M) / W, tv = (1500 * V) / (S.timber.k_cr * b * H);
    const n = need.map((x) => Math.max(0, Math.ceil(x / A.angle_bracket_uplift - 1e-9)));
    if (sm > fm || tv > fv || n.some((x, i) => x > E.at[i].free.length)) { for (const x of loads) x.p.lost = true; continue; }
    rows.push({ check: `bending of a joist upwards, ${r2(M / 1000)} kNm`, ref: 'EN 1995-1-1 6.1.6, 6.3.3', value: r2(sm), limit: r2(fm), u: sm / fm, unit: 'N/mm²' }, { check: 'shear in a joist', ref: 'EN 1995-1-1 6.1.7', value: r2(tv), limit: r2(fv), u: tv / fv, unit: 'N/mm²' });
    for (const i of [0, 1]) if (n[i]) { rows.push({ check: `pull at the support of a joist on ${n[i]} angle brackets, less 0.9 times the weight of the floor`, ref: 'EN 1995-1-1 8, product data', value: r2(need[i]), limit: r2(n[i] * A.angle_bracket_uplift), u: need[i] / (n[i] * A.angle_bracket_uplift), unit: 'kN' }); ties.push({ solid, E, i, n: n[i] }); }
  }
  return { rows, ties };
}

/** The block or the packer of a plan with its fasteners, and the checks of them. */
function build(h, p, nailed) {
  const { b, rules } = h, S = rules.structure, X = S.anchors, { A, box: [u0, u1, v0, v1, z0, z1], hb, T: F } = p, sec = `45x${hb}`, cls = b.cat.calcClass(sec), k = S.timber.kmod[h.loads.serviceClass][S.wind.duration], rows = [], mid = (z0 + z1) / 2;
  const o = { role: ROLE.plateNoggin, groups: ['structural'], origin: nogginRule(h, false) }, key = `pull/${p.w.id}/${Math.round(p.c)}`;
  if (p.kind === 'packer') {
    const R = screw(S, 'structural_screw_6', cls, T, T, h, S.wind.duration), n = Math.max(4, 2 * Math.ceil(F / R / 2 - 1e-9));
    for (let i = 0; i < p.n; i++) {
      const f = p.face + p.d * i * T;
      A.box('Piece of joist under a strap', sec, [u0, Math.min(f, f + p.d * T), z0], [u1, Math.max(f, f + p.d * T), z1], { ...o, element: `${key}/${i}`, note: `on the face of the joist, under the strap of wall ${p.w.id}` });
      for (let q = 0; q < n; q++) { const s = q % 2 ? 1 : -1, row = Math.floor(q / 2); A.screw([p.to + s * (50 + 25 * i + 50 * Math.floor(row / 2)), f + p.d * T, row % 2 ? z0 + 45 + 10 * i : z1 - 45 - 10 * i], [0, -p.d, 0], { through: T, receive: T, penetration: 35, type: 'structural_screw_6', label: 'piece of joist under a strap – joist' }); }
    }
    rows.push({ check: `${n} screws ø6 of the piece of joist under the strap`, ref: 'EN 1995-1-1 8.2.2, 8.7', value: r2(F), limit: r2(n * R), u: F / (n * R), unit: 'kN' });
  } else {
    A.box('Block between joists under the end of a panel', sec, [u0, v0, z0], [u1, v1, z1], { ...o, element: key, note: `upright between the joists, flush with their top: takes the pull at the end of a sheathed panel of wall ${p.w.id}` });
    const most = Math.max(...p.on.map((x) => x.f)) * F, cap = 2 * X.angle_bracket_shear, cross = p.kind === 'strap';
    // two angle brackets at each end, in the upright corners
    for (const e of [0, 1]) for (const s of [0, 1]) {
      const at = cross ? [e ? u1 : u0, s ? v1 : v0] : [s ? u1 : u0, e ? v1 : v0], out = s ? 1 : -1, back = e ? -1 : 1;
      b.angleBracket({ c: A.p(at[0], at[1], mid), nA: cross ? A.d(0, out, 0) : A.d(out, 0, 0), nB: cross ? A.d(back, 0, 0) : A.d(0, back, 0), note: 'both ends of the blocks between joists under the ends of sheathed panels, on both faces' });
    }
    // a screw through each joist into its end grain holds it while the brackets go on
    for (const [i, { j }] of p.on.entries()) { const a = cross ? 'u' : 'v', t = j[`${a}1`] - j[`${a}0`], from = i ? j[`${a}1`] : j[`${a}0`], s = i ? -1 : 1, c = cross ? (v0 + v1) / 2 : (u0 + u1) / 2; if (t < 50) A.screw(cross ? [from, c, z0 + 30] : [c, from, z0 + 30], cross ? [s, 0, 0] : [0, s, 0], { through: t, receive: 100, penetration: 50, type: 'structural_screw_6', label: 'joist – block between joists (into its end)' }); }
    rows.push({ check: 'two angle brackets at the end of a block between joists', ref: 'EN 1995-1-1 8.3.1, product data', value: r2(most), limit: r2(cap), u: most / cap, unit: 'kN' });
  }
  if (p.kind === 'rod') {
    const len = 45 + 60 - z0 + 30, m = S.timber[cls], area = 45 * (50 + 2 * S.timber.bearing_extra_mm) - (Math.PI * 13 ** 2) / 4, fc = (S.timber.k_c_90.discrete.solid * k * m.f_c_90_k) / m.gamma_M;
    b.hardware({ id: 'hold_down', pos: A.p(p.at0 + (p.i ? 1 : -1) * (ROD - 1), p.rodV, 50 + 170), n: A.d(p.i ? -1 : 1, 0, 0), axis: [0, 0, 1], size: [340, 60, 3], label: 'hold-down', note: 'on a rod through the floor' });
    p.strap = { rod: true, v: p.rodV };
    b.hardware({ id: 'floor_rod', pos: A.p(p.at0, p.rodV, 105 - len / 2), n: A.d(1, 0, 0), axis: [0, 0, 1], size: [len, 12, 12], label: 'rod through the floor', note: 'from the hold-down on the end stud through the floor and the block between the joists, a hole of 13 mm' });
    rows.push({ check: 'the washer 50 × 50 under the block', ref: 'EN 1995-1-1 6.1.5', value: r2((1000 * F) / area), limit: r2(fc), u: (1000 * F) / area / fc, unit: 'N/mm²' });
    return rows;
  }
  const n = p.nails, low = p.z - TOP - (n - 1) * STEP - UNDER + 5, high = 45 + X.floor_strap.end_mm + (n - 1) * X.floor_strap.step_mm + 20, he = TOP + (n - 1) * STEP, top = [p.c, p.v + p.d, high], foot = [p.to, p.v + p.d * (p.out + 1), low];
  const du = top[0] - foot[0], dv = top[1] - foot[1], dz = high - low, L = Math.hypot(du, dv, dz), axis = norm(A.d(du, dv, dz)), q = A.d(0, p.d, 0), dot = q.reduce((t, x, i) => t + x * axis[i], 0);
  b.hardware({ id: 'floor_strap', pos: A.p((top[0] + foot[0]) / 2, (top[1] + foot[1]) / 2, (high + low) / 2), n: norm(q.map((x, i) => x - dot * axis[i])), axis, size: [L, X.floor_strap.width, 2], label: 'steel strap into the floor', note: 'from the end studs of the sheathed panels through a slot in the floor boards onto the block between the joists, anchor nails in each end' });
  b.item('anchor_nail_40', 2 * n);
  p.strap = { u: p.c, to: p.to, n, wall: null, z0: h.z + low, z1: h.z + high, face: p.d < 0 ? 'out' : 'in', L };
  const split = splitting(S, { b: T, h: hb, he: Math.min(he, hb - 20), serviceClass: h.loads.serviceClass, duration: S.wind.duration });
  rows.push({ check: `${n} anchor nails in each end of the strap into the floor`, ref: 'EN 1995-1-1 8.2.3, 8.3.1.1 (8)', value: r2(F), limit: r2(nailed), u: F / nailed, unit: 'kN' }, { check: 'splitting of the block by the nails of the strap', ref: 'EN 1995-1-1 8.1.4', value: r2(F), limit: r2(split), u: F / split, unit: 'kN' });
  return rows;
}

/**
 * Ties for the pulls with no stud under them. @param {any} h upper storey @param {any[]} all solids
 * @param {{ x: any, i: number, w: any, A: any, c: number, n: number, R: number }[]} open x: the hold-down, i its end, c the middle of its end stud, n nails, R what they carry
 * @returns {{ rows: any[], open: any[], n: number }} the checks, and the pulls that found no place or no joist that holds them
 */
export function floorTies(h, all, open) {
  /** @type {any[]} */
  const plans = open.map((o) => {
    const l = refOf(o.w), at0 = o.x.at[o.i] + (o.i ? -ROD : ROD), m = (l.p + l.q) / 2, sides = o.w.exterior ? [[l.q, 1]] : [[l.p, -1], [l.q, 1]];
    const near = all.map((x) => ({ ...inWall(o.w, h.z, x), b: x.b })).filter((x) => x.u0 < o.c + 1400 && x.u1 > o.c - 1400 && x.v0 < m + 1400 && x.v1 > m - 1400 && x.z1 > -500 && x.z0 < 0);
    const g = o.x.n === 1 ? place(near, { c: o.c, p: at0, m, half: (l.q - l.p) / 2, sides, long: o.x.T > 4 * screw(h.rules.structure, 'structural_screw_6', h.b.cat.calcClass('45x145'), T, T, h, h.rules.structure.wind.duration), depth: h.floor?.depth ?? 220, nails: o.n }) : null;
    return { ...o, ...g, none: !g, nails: o.n, T: o.x.T, at0, m, at: o.A.p(g?.kind === 'rod' ? at0 : g?.to ?? o.c, g?.rodV ?? m, 0) };
  });
  let held = plans.filter((p) => !p.none), out = { rows: [], ties: [] };
  // two blocks in one place: the first stays
  held = held.filter((p, i) => !held.slice(0, i).some((q) => q.w === p.w && p.box && q.box && q.box[0] < p.box[1] && q.box[1] > p.box[0]));
  for (let go = true; go;) { out = joistForces(h, all, held); const n = held.length; held = held.filter((p) => !p.lost); go = held.length < n; }
  const rows = [...out.rows, ...held.flatMap((p) => build(h, p, p.R))];
  for (const { solid: { b }, E, i, n } of out.ties) for (const d of E.at[i].free.slice(0, n)) {
    const c = [0, 0, b.min[2]], nA = [0, 0, 0]; c[E.k] = E.at[i].s; c[E.o] = d < 0 ? b.min[E.o] : b.max[E.o]; nA[E.o] = d;
    h.b.angleBracket({ c, nA, nB: [0, 0, 1], note: 'the ends of the joists that take the pull of a sheathed panel, on the plate under them' });
  }
  for (const p of held) if (p.strap) p.x.straps[p.i] = p.strap;
  h.floorTies = held.map((p) => ({ kind: p.kind, wall: p.w.id, u: p.c, T: p.T }));
  return { rows, open: plans.filter((p) => !held.includes(p)), n: held.length };
}
