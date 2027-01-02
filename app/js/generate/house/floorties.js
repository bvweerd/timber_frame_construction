// The pull at the end of a sheathed panel of an upper storey where no stud stands under it: into the joists of the floor.
// The blocks hang between the joists on angle brackets, as many as the pull asks for, in the corners that are free.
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

/** The width of an angle bracket 70. */
export const WIDE = 55;
const T = 45, ROD = 42, CLEAR = 30, LEAN = 46, OUT = 15, STEP = 20, TOP = 30, UNDER = 20, LEG = 70, APART = 58, r2 = (x) => Math.round(x * 100) / 100;
/** What a bracket at the foot of a block takes of the pull there: it stands nearer to it than the joist and its bracket give way together. */
const FOOT = 2 / 3;
/** The one bracket of these joints, here and on the plates under the joists: its screws hold where it is pulled off. */
export const BRACKET = { id: 'angle_bracket_70_screwed', width: WIDE, label: 'angle bracket 70, connector screws' };
/** @param {any[]} near @param {number[]} box u0, u1, v0, v1, z0, z1 @param {any[]} [not] @param {boolean} [fittings] hardware counts too */
const hits = (near, [u0, u1, v0, v1, z0, z1], not = [], fittings = false) => near.some((x) => !not.includes(x) && (fittings || x.kind !== 'hardware') && x.u1 > u0 + 1 && x.u0 < u1 - 1 && x.v1 > v0 + 1 && x.v0 < v1 - 1 && x.z1 > z0 + 1 && x.z0 < z1 - 1);

/** The members of the floor under the wall round c: upright planks with one top, along the wall and across it. */
function joists(near, depth) {
  const all = near.filter((x) => x.kind === 'timber' && x.z1 < -1 && x.z1 > -80 && x.z1 - x.z0 > Math.min(140, depth - 5)), thin = (x, a) => x[`${a}1`] - x[`${a}0`];
  return { along: all.filter((x) => thin(x, 'v') < 100 && thin(x, 'u') > 600), across: all.filter((x) => thin(x, 'u') < 100 && thin(x, 'v') > 600) };
}

/** What a block between two members l and r gives each of them of a pull at s. */
const shares = (l, r, a, s) => { const g = r[`${a}0`] - l[`${a}1`], f = (s - l[`${a}1`]) / g; return [{ j: l, f: 1 - f }, { j: r, f }]; };

/** What a screw ø6 through a piece of joist on the face of a joist carries. */
const packer = (h) => screw(h.rules.structure, 'structural_screw_6', h.b.cat.calcClass('45x145'), T, T, h, h.rules.structure.wind.duration);

/**
 * The angle brackets at both ends of a block, or null: in the upright corners with both legs free of timber and of other
 * fittings, above each other, the middle of the block first; not under the strap. At least two at an end where two fit.
 * @param {any[]} near @param {number[]} box of the block @param {{ j: any, f: number }[]} on the joists at its ends and their shares
 * @param {{ cross: boolean, T: number, R: number, to?: number, d?: number }} o cross: the joists cross the wall; T the pull, R what a bracket holds; to, d: the strap and its face
 */
function corners(near, box, on, { cross, T: F, R, to, d }) {
  const [a, c] = cross ? [0, 2] : [2, 0], rows = Math.floor((box[5] - box[4] + APART - WIDE) / APART), mid = (box[4] + box[5]) / 2, v = cross ? 'v' : 'u';
  const zs = Array.from({ length: rows }, (_, i) => mid + APART * (i - (rows - 1) / 2)).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid));
  const at = on.map(({ j, f }, e) => {
    const end = box[a + e], back = e ? -1 : 1, free = [];
    for (const z of zs) for (const s of [0, 1]) {
      const face = box[c + s], out = s ? 1 : -1, leg = (/** @type {number} */ x, /** @type {number} */ y) => { const q = [0, 0, 0, 0, z - WIDE / 2, z + WIDE / 2]; q[a] = Math.min(end, end + back * x); q[a + 1] = Math.max(end, end + back * x); q[c] = Math.min(face, face + out * y); q[c + 1] = Math.max(face, face + out * y); return q; };
      if (to !== undefined && (s ? 1 : -1) === d && Math.abs(to - end) < LEG + 22) continue;
      const tip = face + out * LEG;
      if (tip > j[`${v}0`] && tip < j[`${v}1`] && ![leg(4, LEG), leg(LEG, 4)].some((q) => hits(near, q, [], true))) free.push({ e, s, z });
    }
    const need = Math.max(1, Math.ceil((f * F) / R - 1e-9));
    return free.length < need ? null : free.slice(0, Math.max(2, need));
  });
  return at.every(Boolean) ? at : null;
}

/** What the nails of a strap may pull at a block of hb without splitting it. @param {any} h @param {number} hb @param {number} n nails */
const blockSplit = (h, hb, n) => splitting(h.rules.structure, { b: T, h: hb, he: Math.min(TOP + (n - 1) * STEP, hb - 20), serviceClass: h.loads.serviceClass, duration: h.rules.structure.wind.duration });

/** The place for the tie of a pull at the end stud at c (the rod at p), or null. */
function place(near, { c, p, m, half, sides, depth, nails, screws, T: F, R, split }) {
  const { along, across } = joists(near, depth), hb = [220, 195, 170, 145].find((d) => d <= depth && nails <= 1 + (d - TOP - UNDER) / STEP);
  // across the wall: a block between the two joists beside the strap, its face in line with the stud
  const over = across.filter((x) => x.v0 < m + 20 && x.v1 > m - 20).sort((a, b) => a.u0 - b.u0);
  if (over.length > 1 && hb && split(hb) >= F) for (let e = 0; e <= LEAN; e++) for (const s of e ? [1, -1] : [1]) {
    const to = c + s * e, l = over.filter((x) => x.u1 <= to - 22).sort((a, b) => b.u1 - a.u1)[0], r = over.filter((x) => x.u0 >= to + 22).sort((a, b) => a.u0 - b.u0)[0];
    if (!l || !r || r.u0 - l.u1 > 1300 || over.some((x) => x.u1 > to - 22 && x.u0 < to + 22)) continue;
    const z = Math.min(l.z1, r.z1);
    for (const [v, d] of sides) for (let out = 0; out <= OUT; out += 2.5) {
      const f = v + d * out, box = [l.u1, r.u0, Math.min(f, f - d * T), Math.max(f, f - d * T), z - hb, z];
      const on = shares(l, r, 'u', to), at = hits(near, box, [], true) ? null : corners(near, box, on, { cross: true, T: F, R, to, d });
      if (at) return { kind: 'strap', box, hb, v, d, out, to, z, on, brackets: at };
    }
  }
  // along the wall: the rod in the middle of the stud, or as far aside as the fitting (60 wide) goes on a deep one
  const run = along.filter((x) => x.u0 < p - 30 && x.u1 > p + 30), hr = depth >= 190 ? 145 : 95;
  for (let e = 0; e <= Math.max(0, half - 32); e += 5) for (const at of e ? [m + e, m - e] : [m]) {
    const l = run.filter((x) => x.v1 <= at - CLEAR).sort((a, b) => b.v1 - a.v1)[0], r = run.filter((x) => x.v0 >= at + CLEAR).sort((a, b) => a.v0 - b.v0)[0];
    if (!l || !r || r.v0 - l.v1 > 1300 || run.some((x) => x.v1 > at - CLEAR && x.v0 < at + CLEAR)) continue;
    // the rod through the middle of the block, or up to 5 mm beside it where a blocking stands against it
    const z = Math.min(l.z1, r.z1), on = shares(l, r, 'v', at);
    for (const q of [0, 2.5, -2.5, 5, -5]) {
      const box = [p + q - 22.5, p + q + 22.5, l.v1, r.v0, z - hr, z], set = hits(near, box, [], true) ? null : corners(near, box, on, { cross: false, T: F, R });
      if (set) return { kind: 'rod', box, hb: hr, z, rodV: at, on, brackets: set };
    }
  }
  // a joist in the way of the rod: pieces of joist on its face, out to the face of the stud
  if (hb) for (const x of along.filter((y) => y.v0 < m + 110 && y.v1 > m - 110)) for (const [v, d] of sides) for (const n of [1, 2]) {
    const face = d > 0 ? x.v1 : x.v0, f = face + d * n * T, out = d * (f - v);
    if (out < -2 || out > OUT) continue;
    // long enough for its screws beside the strap, in the room there is (an eaves blocking beside it)
    for (const len of [260, 220, 500, 400]) for (let k = 0; k <= LEAN; k += 2) for (const t of k ? [1, -1] : [1]) for (let u0 = c + t * k - len / 2, q = 0; q < len / 2 - 24; q += 5) for (const g of q ? [1, -1] : [1]) {
      const to = c + t * k, box = [u0 + g * q, u0 + g * q + len, Math.min(face, f), Math.max(face, f), x.z1 - hb, x.z1];
      const at = []; for (let u = box[0] + 45; u <= box[1] - 44; u += 50) if (Math.abs(u - to) >= 35) at.push(u);
      if (2 * at.length >= screws && box[0] > x.u0 - 1 && box[1] < x.u1 + 1 && !hits(near, box, [x], true)) return { kind: 'packer', box, hb, v, d, out, to, z: x.z1, n, face, screws, screwsAt: at, on: [{ j: x, f: 1 }] };
    }
  }
  return null;
}

/** The ends of a joist: what it stands on there, and the sides where an angle bracket has room. */
function ends(all, j) {
  const b = j.b, k = b.max[0] - b.min[0] > b.max[1] - b.min[1] ? 0 : 1, o = 1 - k, inside = (x, lo, hi) => x.d !== j.d && [0, 1, 2].every((i) => x.b.max[i] > lo[i] + 1 && x.b.min[i] < hi[i] - 1);
  // the first and the last support: an overhang goes past it; a tail joist ends in a hanger on the header
  const at = [0, 1].map((i) => {
    const e = i ? b.max[k] : b.min[k], under = all.filter((x) => x.kind === 'timber' && Math.abs(x.b.max[2] - b.min[2]) < 3 && x.b.max[o] > b.min[o] + 5 && x.b.min[o] < b.max[o] - 5 && x.b.max[k] > b.min[k] && x.b.min[k] < b.max[k] && /[pP]late|[sS]ill|[bB]eam/.test(`${x.d.role} ${x.d.name}`)).map((x) => [Math.max(x.b.min[k], b.min[k]), Math.min(x.b.max[k], b.max[k]), x]).filter(([p, q]) => q - p > 30).sort((p, q) => (i ? q[1] - p[1] : p[0] - q[0]))[0];
    const hung = all.some((x) => x.kind === 'timber' && /[hH]eader/.test(x.d.name) && Math.abs((i ? x.b.min[k] : x.b.max[k]) - e) < 3 && x.b.max[o] - x.b.min[o] > 200 && x.b.min[o] < b.min[o] + 5 && x.b.max[o] > b.max[o] - 5 && x.b.min[2] < b.min[2] + 60 && x.b.max[2] > b.max[2] - 60);
    if (!under || (hung && Math.abs((i ? under[1] : under[0]) - e) > 30)) return { slots: [], s: e, hung };
    // on half a plate (a butt joint of two joists) the bracket stays on its own joist
    const half = under[1] - under[0] < WIDE, mid = half ? (Math.abs(under[0] - b.min[k]) < 1 ? under[0] + 28 : Math.abs(under[1] - b.max[k]) < 1 ? under[1] - 28 : (under[0] + under[1]) / 2) : (under[0] + under[1]) / 2, sides = (s) => [-1, 1].filter((d) => {
      const lo = [0, 0, b.min[2]], hi = [0, 0, b.min[2] + 72], f = d < 0 ? b.min[o] : b.max[o];
      lo[k] = s - WIDE / 2; hi[k] = s + WIDE / 2; lo[o] = Math.min(f, f + d * 72); hi[o] = Math.max(f, f + d * 72);
      // the plate goes on beside the joist for the other leg
      const pl = [[0, 0, b.min[2] - 5], [0, 0, b.min[2] - 1]]; for (const p of pl) { p[k] = s; p[o] = f + d * 50; }
      return !all.some((x) => inside(x, lo, hi)) && all.some((x) => x.kind === 'timber' && [0, 1].every((i) => x.b.min[i] < pl[0][i] && x.b.max[i] > pl[0][i]) && Math.abs(x.b.max[2] - b.min[2]) < 3);
    });
    // one or more places along the support, on either side: the middle first
    const n = Math.max(1, Math.floor((under[1] - under[0] - WIDE) / APART) + 1), slots = [];
    for (let q = 0; q < n; q++) { const s = mid + APART * (q % 2 ? 1 : -1) * Math.ceil(q / 2) + (n % 2 ? 0 : APART / 2); for (const d of sides(s)) slots.push({ s, d }); }
    if (!slots.length) for (let s = under[0] + 20; s <= under[1] - 20 && !slots.length; s += 10) for (const d of sides(s)) slots.push({ s, d });
    // and what else has room beside the squash blocks and the brackets already chosen
    if (!half) for (let s = under[0] + WIDE / 2; s <= under[1] - WIDE / 2 + 0.1; s += 2.5) for (const d of sides(s)) if (!slots.some((y) => y.d === d && Math.abs(y.s - s) < APART)) slots.push({ s, d });
    return { s: mid, slots, plate: under[2] };
  });
  return { k, o, at, L: Math.abs(at[1].s - at[0].s) };
}

/**
 * The brackets at the foot of a block that stands on a top plate itself, one near each end beside the corner brackets: for a
 * joist with no room for enough brackets of its own. They take two thirds of what the block gives that joist.
 * @param {any[]} all @param {any} p the plan @param {number} R what a bracket holds @returns {any[]} per end { c, nA, d: the plate, at, b }, or undefined
 */
function feet(all, { kind, box, A, to, d, on: ends, T: F }, R) {
  if (kind !== 'strap') return [];
  const [u0, u1, v0, v1, z0] = box;
  return [0, 1].map((e) => {
    if (ends[e].f * F * FOOT > R) return undefined;
    for (const s of [0, 1]) for (let x = LEG + 4 + WIDE / 2; x <= (u1 - u0) / 2; x += 5) {
      const u = e ? u1 - x : u0 + x, v = s ? v1 : v0, out = s ? 1 : -1;
      if (out === d && Math.abs(u - to) < 20 + WIDE / 2 + 2) continue;
      const P = A.p(u - WIDE / 2, v, z0), Q = A.p(u + WIDE / 2, v + out * LEG, z0 + LEG), b = { min: P.map((/** @type {number} */ q, /** @type {number} */ i) => Math.min(q, Q[i])), max: P.map((/** @type {number} */ q, /** @type {number} */ i) => Math.max(q, Q[i])) };
      if (all.some((y) => [0, 1, 2].every((i) => y.b.max[i] > b.min[i] + 1 && y.b.min[i] < b.max[i] - 1))) continue;
      const on = all.find((y) => /[pP]late/.test(y.d.name) && Math.abs(y.b.max[2] - b.min[2]) < 3 && [0, 1].every((i) => y.b.min[i] < b.min[i] + 1 && y.b.max[i] > b.max[i] - 1));
      if (on) return { c: A.p(u, v, z0), nA: A.d(0, out, 0), d: on.d, b };
    }
  });
}

/** Bending, shear and the pull at the supports of the joists; the plans on a joist that does not hold it are given up. */
function joistForces(h, all, plans) {
  all = [...all];                                                            // and the brackets placed here, in the way of the next joist's
  const S = h.rules.structure, A = S.anchors, k = S.timber.kmod[h.loads.serviceClass][S.wind.duration], by = new Map(), rows = [], ties = [];
  for (const p of plans) for (const [e, { j, f }] of p.on.entries()) { const d = j.d; by.set(d, [...(by.get(d) ?? []), { p, F: f * p.T * (p.feet?.[e] ? 1 - FOOT : 1), axis: Math.abs(p.w.u[0]) > 0.5 ? 0 : 1 }]); }
  for (const [d, loads] of by) {
    if (/Rim/.test(d.name)) continue;                                        // it lies on the wall below all along
    const solid = all.find((x) => x.d === d), E = ends(all, solid), [s0] = [E.at[0].s], b = Math.min(solid.b.max[E.o] - solid.b.min[E.o], 200), H = solid.b.max[2] - solid.b.min[2], m = S.timber[h.b.cat.calcClass(`45x${Math.round(H)}`)];
    const dead = (0.9 * S.dead_loads.floor_intermediate * ((h.joistSpacing ?? 300) / 1000) * (E.L / 1000)) / 2, W = (b * H * H) / 6, need = [0, 0];
    if (E.L < 300) { for (const x of loads) x.p.lost = true; continue; }
    let M = 0, V = 0;                                                        // a < 0 or > L: on an overhang
    // one wind at a time: the pull at one end of the panels along one axis; the other end of a panel presses on the joist under it
    for (const axis of [0, 1]) for (const end of [0, 1]) {
      const act = loads.filter((x) => x.axis === axis).map((x) => ({ P: x.p.i === end ? x.F : -x.F, a: x.p.at[E.k] - s0 })), up = act.filter((x) => x.P > 0);
      if (!up.length) continue;
      const R = [act.reduce((t, x) => t + (x.P * (E.L - x.a)) / E.L, 0), act.reduce((t, x) => t + (x.P * x.a) / E.L, 0)];
      for (const i of [0, 1]) need[i] = Math.max(need[i], R[i] - dead);
      V = Math.max(V, up.reduce((t, x) => t + (x.P * (E.L - x.a)) / E.L, 0), up.reduce((t, x) => t + (x.P * x.a) / E.L, 0));
      for (const q of up) M = Math.max(M, up.reduce((t, x) => t + (x.P * (x.a < 0 || x.a > E.L ? E.L * Math.max(-x.a, x.a - E.L) : q.a < 0 || q.a > E.L ? 0 : q.a < x.a ? q.a * (E.L - x.a) : x.a * (E.L - q.a))) / E.L, 0));
    }
    const fm = ((k * m.f_m_k) / m.gamma_M) * lateral(m, { b, h: H, held: E.L }), fv = (k * m.f_v_k) / m.gamma_M, sm = (1000 * M) / W, tv = (1500 * V) / (S.timber.k_cr * b * H);
    const R = A.angle_bracket_uplift_screwed.R, there = E.at.map((y) => (h.backBrackets ?? []).filter(({ c }) => Math.abs(c[E.k] - y.s) < 100 && Math.min(Math.abs(c[E.o] - solid.b.min[E.o]), Math.abs(c[E.o] - solid.b.max[E.o])) < 3));
    // the brackets that hold the back end of a cantilever down already stand there: they take its lift and the pull together
    for (const i of [0, 1]) if (need[i] > 0) need[i] += there[i].reduce((t, x) => t + x.lift, 0);
    const n = need.map((x, i) => Math.max(0, Math.ceil(x / R - 1e-9) - there[i].length)), all2 = n.map((x, i) => x + there[i].length);
    const short = n.some((x, i) => x > E.at[i].slots.length), again = short && loads.filter((x) => !x.p.feet);
    if (again && again.length) { for (const { p } of again) { p.feet = feet(all, p, R); for (const y of p.feet) if (y) all.push({ kind: 'fitting', d: {}, b: y.b }); } return { rows, ties, again: true }; }
    if (sm > fm || tv > fv || short) { for (const x of loads) x.p.lost = true; continue; }
    rows.push({ check: `bending of a joist upwards, ${r2(M / 1000)} kNm`, ref: 'EN 1995-1-1 6.1.6, 6.3.3', value: r2(sm), limit: r2(fm), u: sm / fm, unit: 'N/mm²' }, { check: 'shear in a joist', ref: 'EN 1995-1-1 6.1.7', value: r2(tv), limit: r2(fv), u: tv / fv, unit: 'N/mm²' });
    for (const i of [0, 1]) for (const { s, d } of E.at[i].slots.slice(0, n[i])) {
      const lo = [0, 0, solid.b.min[2]], hi = [0, 0, lo[2] + LEG], f = d < 0 ? solid.b.min[E.o] : solid.b.max[E.o];
      lo[E.k] = s - WIDE / 2; hi[E.k] = s + WIDE / 2; lo[E.o] = Math.min(f, f + d * LEG); hi[E.o] = Math.max(f, f + d * LEG);
      all.push({ kind: 'fitting', d: {}, b: { min: lo, max: hi } });
    }
    for (const i of [0, 1]) if (need[i] > 0) { rows.push({ check: `pull at the support of a joist on ${all2[i]} angle brackets, less 0.9 times the weight of the floor`, ref: 'EN 1995-1-1 8.7.2, calculation', value: r2(need[i]), limit: r2(all2[i] * R), u: need[i] / (all2[i] * R), unit: 'kN' }); ties.push({ solid, E, i, n: n[i], need: need[i] }); }
  }
  return { rows, ties };
}

/** The block or the packer of a plan with its fasteners, and the checks of them. */
function build(h, p, nailed) {
  const { b, rules } = h, S = rules.structure, X = S.anchors, { A, box: [u0, u1, v0, v1, z0, z1], hb, T: F } = p, sec = `45x${hb}`, cls = b.cat.calcClass(sec), k = S.timber.kmod[h.loads.serviceClass][S.wind.duration], rows = [];
  const o = { role: ROLE.plateNoggin, groups: ['structural'], origin: nogginRule(h, false) }, key = `pull/${p.w.id}/${Math.round(p.c)}`;
  if (p.kind === 'packer') {
    const R = packer(h), n = p.screws;
    for (let i = 0; i < p.n; i++) {
      const f = p.face + p.d * i * T;
      A.box('Piece of joist under a strap', sec, [u0, Math.min(f, f + p.d * T), z0], [u1, Math.max(f, f + p.d * T), z1], { ...o, element: `${key}/${i}`, note: `on the face of the joist, under the strap of wall ${p.w.id}` });
      for (let q = 0; q < n; q++) A.screw([p.screwsAt[Math.floor(q / 2)] + 12 * i, f + p.d * T, q % 2 ? z0 + 45 + 10 * i : z1 - 45 - 10 * i], [0, -p.d, 0], { through: T, receive: T, penetration: 35, type: 'structural_screw_6', label: 'piece of joist under a strap – joist' });
    }
    rows.push({ check: `${n} screws ø6 of the piece of joist under the strap`, ref: 'EN 1995-1-1 8.2.2, 8.7', value: r2(F), limit: r2(n * R), u: F / (n * R), unit: 'kN' });
  } else {
    A.box('Block between joists under the end of a panel', sec, [u0, v0, z0], [u1, v1, z1], { ...o, element: key, note: `upright between the joists, flush with their top: takes the pull at the end of a sheathed panel of wall ${p.w.id}` });
    const cross = p.kind === 'strap', worst = p.on.map((x, e) => ({ F: x.f * F, n: p.brackets[e].length })).reduce((x, y) => (y.F / y.n > x.F / x.n ? y : x)), cap = worst.n * X.angle_bracket_shear;
    for (const { e, s, z } of p.brackets.flat()) {
      const at = cross ? [e ? u1 : u0, s ? v1 : v0] : [s ? u1 : u0, e ? v1 : v0], out = s ? 1 : -1, back = e ? -1 : 1;
      b.angleBracket({ ...BRACKET, c: A.p(at[0], at[1], z), nA: cross ? A.d(0, out, 0) : A.d(out, 0, 0), nB: cross ? A.d(back, 0, 0) : A.d(0, back, 0), note: 'both ends of the blocks between joists under the ends of sheathed panels, in the corners and above each other' });
    }
    // a screw through each joist into its end grain holds it while the brackets go on
    for (const [i, { j }] of p.on.entries()) { const a = cross ? 'u' : 'v', t = j[`${a}1`] - j[`${a}0`], from = i ? j[`${a}1`] : j[`${a}0`], s = i ? -1 : 1, c = cross ? (v0 + v1) / 2 : (u0 + u1) / 2; if (t < 50) A.screw(cross ? [from, c, z0 + 30] : [c, from, z0 + 30], cross ? [s, 0, 0] : [0, s, 0], { through: t, receive: 100, penetration: 50, type: 'structural_screw_6', label: 'joist – block between joists (into its end)' }); }
    rows.push({ check: `${worst.n} angle brackets at the end of the block between joists, wall ${p.w.id} at ${Math.round(p.c)} mm`, ref: 'EN 1995-1-1 8.3.1, product data', value: r2(worst.F), limit: r2(cap), u: worst.F / cap, unit: 'kN' });
  }
  for (const [e, y] of (p.feet ?? []).entries()) if (y) {
    b.angleBracket({ ...BRACKET, c: y.c, nA: y.nA, nB: [0, 0, 1], note: 'at the foot of the block, on the top plate under it' });
    rows.push({ check: `angle bracket at the foot of the block on the top plate, two thirds of the pull, wall ${p.w.id} at ${Math.round(p.c)} mm`, ref: 'product data, calculation', value: r2(p.on[e].f * F * FOOT), limit: r2(X.angle_bracket_uplift_screwed.R), u: (p.on[e].f * F * FOOT) / X.angle_bracket_uplift_screwed.R, unit: 'kN' });
  }
  if (p.kind === 'rod') {
    const len = 45 + 60 - z0 + 30, m = S.timber[cls], area = 45 * (50 + 2 * S.timber.bearing_extra_mm) - (Math.PI * 13 ** 2) / 4, fc = (S.timber.k_c_90.discrete.solid * k * m.f_c_90_k) / m.gamma_M;
    b.hardware({ id: 'hold_down', pos: A.p(p.at0 + (p.i ? 1 : -1) * (ROD - 1), p.rodV, 50 + 170), n: A.d(p.i ? -1 : 1, 0, 0), axis: [0, 0, 1], size: [340, 60, 3], label: 'hold-down', note: 'on a rod through the floor' });
    p.strap = { rod: true, v: p.rodV };
    b.hardware({ id: 'floor_rod', pos: A.p(p.at0, p.rodV, 105 - len / 2), n: A.d(1, 0, 0), axis: [0, 0, 1], size: [len, 12, 12], label: 'rod through the floor', note: 'from the hold-down on the end stud through the floor and the block between the joists, a hole of 13 mm' });
    rows.push({ check: 'the washer 50 × 50 under the block', ref: 'EN 1995-1-1 6.1.5', value: r2((1000 * F) / area), limit: r2(fc), u: (1000 * F) / area / fc, unit: 'N/mm²' });
    return rows;
  }
  const n = p.nails, low = p.z - TOP - (n - 1) * STEP - UNDER + 5, high = 45 + X.floor_strap.end_mm + (n - 1) * X.floor_strap.step_mm + 20, top = [p.c, p.v + p.d, high], foot = [p.to, p.v + p.d * (p.out + 1), low];
  const du = top[0] - foot[0], dv = top[1] - foot[1], dz = high - low, L = Math.hypot(du, dv, dz), axis = norm(A.d(du, dv, dz)), q = A.d(0, p.d, 0), dot = q.reduce((t, x, i) => t + x * axis[i], 0);
  b.hardware({ id: 'floor_strap', pos: A.p((top[0] + foot[0]) / 2, (top[1] + foot[1]) / 2, (high + low) / 2), n: norm(q.map((x, i) => x - dot * axis[i])), axis, size: [L, X.floor_strap.width, 2], label: 'steel strap into the floor', note: 'from the end studs of the sheathed panels through a slot in the floor boards onto the block between the joists, anchor nails in each end' });
  b.item('anchor_nail_40', 2 * n);
  p.strap = { u: p.c, to: p.to, n, wall: null, z0: h.z + low, z1: h.z + high, face: p.d < 0 ? 'out' : 'in', L };
  const split = blockSplit(h, hb, n);
  rows.push({ check: `${n} anchor nails in each end of the strap into the floor`, ref: 'EN 1995-1-1 8.2.3, 8.3.1.1 (8)', value: r2(F), limit: r2(nailed), u: F / nailed, unit: 'kN' }, { check: 'splitting of the block by the nails of the strap', ref: 'EN 1995-1-1 8.1.4', value: r2(F), limit: r2(split), u: F / split, unit: 'kN' });
  return rows;
}

/**
 * Ties for the pulls with no stud under them. @param {any} h upper storey @param {any[]} all solids
 * @param {{ x: any, i: number, w: any, A: any, c: number, n: number, R: number }[]} open x: the hold-down, i its end, c the middle of its end stud, n nails, R what they carry
 * @returns {{ rows: any[], open: any[], n: number, lifts: any[] }} the checks, the pulls that found no place or no joist that holds them, and what pulls at the top plates (p, need in kN, d: the plate)
 */
export function floorTies(h, all, open) {
  // (a block placed for one end is in the way of the next, also round the corner in another wall)
  /** @type {any[]} */
  const taken = [];
  /** @type {any[]} */
  const plans = open.map((o) => {
    const l = refOf(o.w), at0 = o.x.at[o.i] + (o.i ? -ROD : ROD), m = (l.p + l.q) / 2, sides = o.w.exterior ? [[l.q, 1]] : [[l.p, -1], [l.q, 1]];
    const near = [...all, ...taken].map((x) => ({ ...inWall(o.w, h.z, x), b: x.b })).filter((x) => x.u0 < o.c + 1400 && x.u1 > o.c - 1400 && x.v0 < m + 1400 && x.v1 > m - 1400 && x.z1 > -500 && x.z0 < 0);
    const g = o.x.n === 1 ? place(near, { c: o.c, p: at0, m, half: (l.q - l.p) / 2, sides, screws: Math.max(4, 2 * Math.ceil(o.x.T / packer(h) / 2 - 1e-9)), depth: h.onFloor?.rim ?? 220, nails: o.n, T: o.x.T, R: h.rules.structure.anchors.angle_bracket_shear, split: (/** @type {number} */ hb) => blockSplit(h, hb, o.n) }) : null;
    const take = (/** @type {number[]} */ [u0, u1, v0, v1, z0, z1], kind = 'block') => { const P = o.A.p(u0, v0, z0), Q = o.A.p(u1, v1, z1); taken.push({ kind, d: {}, b: { min: P.map((x, i) => Math.min(x, Q[i])), max: P.map((x, i) => Math.max(x, Q[i])) } }); };
    if (g) {
      const [u0, u1, v0, v1] = g.box, X = g.kind === 'strap';
      take(g.box);
      for (const { e, s, z } of (g.brackets ?? []).flat()) for (const [x, y] of [[4, LEG], [LEG, 4]]) {
        const a = (e ? [-x, 0] : [0, x]).map((q) => q + (X ? (e ? u1 : u0) : e ? v1 : v0)), f = (s ? [0, y] : [-y, 0]).map((q) => q + (X ? (s ? v1 : v0) : s ? u1 : u0));
        take([...(X ? a : f), ...(X ? f : a), z - WIDE / 2, z + WIDE / 2], 'fitting');
      }
      if (g.to !== undefined) { const f = g.v + g.d * g.out; take([g.to - 20, g.to + 20, Math.min(f, f + 4 * g.d), Math.max(f, f + 4 * g.d), g.z - g.hb, g.z], 'fitting'); }
    }
    return { ...o, ...g, none: !g, nails: o.n, T: o.x.T, at0, m, at: o.A.p(g?.kind === 'rod' ? at0 : g?.to ?? o.c, g?.rodV ?? m, 0) };
  });
  let held = plans.filter((p) => !p.none), out = /** @type {any} */ ({ rows: [], ties: [] });
  // two blocks in one place: the first stays
  held = held.filter((p, i) => !held.slice(0, i).some((q) => q.w === p.w && p.box && q.box && q.box[0] < p.box[1] && q.box[1] > p.box[0]));
  for (let go = true; go;) { out = joistForces(h, [...all, ...taken], held); const n = held.length; held = held.filter((p) => !p.lost); go = out.again || held.length < n; }
  const rows = [...out.rows, ...held.flatMap((p) => build(h, p, p.R))];
  for (const { solid: { b }, E, i, n } of out.ties) for (const { s, d } of E.at[i].slots.slice(0, n)) {
    const c = [0, 0, b.min[2]], nA = [0, 0, 0]; c[E.k] = s; c[E.o] = d < 0 ? b.min[E.o] : b.max[E.o]; nA[E.o] = d;
    h.b.angleBracket({ ...BRACKET, c, nA, nB: [0, 0, 1], note: 'the ends of the joists that take the pull of a sheathed panel, on the plate under them' });
  }
  for (const p of held) if (p.strap) p.x.straps[p.i] = p.strap;
  h.floorTies = held.map((p) => ({ kind: p.kind, wall: p.w.id, u: p.c, T: p.T }));
  return { rows, open: plans.filter((p) => !held.includes(p)), n: held.length, lifts: out.ties.map(({ solid: { b }, E, i, need }) => { const p = [0, 0]; p[E.k] = E.at[i].s; p[E.o] = (b.min[E.o] + b.max[E.o]) / 2; return { p, need, d: E.at[i].plate.d }; }).concat(held.flatMap((p) => (p.feet ?? []).flatMap((/** @type {any} */ y, /** @type {number} */ e) => (y ? [{ p: y.c, need: p.on[e].f * p.T * FOOT, d: y.d }] : [])))) };
}
