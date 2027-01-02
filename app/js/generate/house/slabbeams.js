// The thickened edge and the strips of a slab as concrete beams on the EPS (structure/elastic.js): what stands on them
// comes down on spots – posts, jack studs beside the openings, trusses – and the concrete spreads it. The edge is one line
// around the house; a strip ends freely. Used by slab.js for the pressure on the EPS and the bars along.
import { onBed } from '../../structure/elastic.js';
import { footOf } from './loadpath.js';
import { refOf } from './plan.js';

/** G and Q (kN, characteristic) of a post entry; without them its design load as permanent. @param {any} h @param {any} p */
export const postLoad = (h, p) => ({ G: p.G ?? (p.N ?? 0) / (h.rules.structure.safety.gamma_d[h.loads.safetyClass] * 1.35), Q: p.Q ?? 0 });

/** The own weight of a wall, kN/m. @param {any} h */
export const wallWeight = (h) => (h.rules.structure.dead_loads.wall * h.H) / 1000;

/** What wall w brings to the slab: its foot (loadpath.js), its own weight and, asked for, its posts. */
export function wallFoot(h, w, posts = true) {
  const f = footOf(h, w), points = /** @type {any[]} */ ([...f.points]);
  if (posts) for (const p of (w.posts ?? []).filter((x) => !x.header)) points.push({ u: p.u, ...postLoad(h, p), what: p.wall, post: true });
  return { points, segs: [...f.segs, { u0: 0, u1: w.len, G: wallWeight(h), Q: 0 }] };
}

/**
 * The edge of the slab as beams that follow the outline, each with what the exterior walls on it bring. reach (mm): where a
 * post stands beside an inward corner both edges run on into the slab that far, under the line of their wall (run: its line).
 * @param {any} h @param {number} [reach]
 */
export function edgeBeams(h, reach = 0) {
  const P = h.outline, n = P.length, turn = P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const sides = P.map((p, i) => { const q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, L, d: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }; }), posts = h.walls.filter((w) => w.exterior).flatMap((w) => (w.posts ?? []).filter((x) => !x.header).map((x) => [w.a[0] + w.u[0] * x.u, w.a[1] + w.u[1] * x.u]));
  // the inward corner at the start of side i, with a post beside it
  const inward = sides.map((s, i) => { const b = sides[(i + n - 1) % n]; return (b.d[0] * s.d[1] - b.d[1] * s.d[0]) * turn < 0 && posts.some((x) => Math.hypot(x[0] - s.p[0], x[1] - s.p[1]) < 1000); });
  return sides.map(({ p, L, d }, i) => {
    const r0 = inward[i] ? reach : 0, r1 = inward[(i + 1) % n] ? reach : 0, o = { L: L + r0 + r1, j0: r0, j1: r0 + L, points: [], segs: [], walls: [], runs: [], out: [i, (i + 1) % n].map((c) => { const e = sides[(c + n - 1) % n], s = sides[c]; return (e.d[0] * s.d[1] - e.d[1] * s.d[0]) * turn > 0; }) };
    const at = (q) => (q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1], off = (q) => Math.abs((q[0] - p[0]) * d[1] - (q[1] - p[1]) * d[0]);
    for (const w of h.walls.filter((x) => x.exterior && off(x.a) < 5 && off(x.b) < 5 && at(x.a) > -5 && at(x.b) > -5 && at(x.a) < L + 5 && at(x.b) < L + 5)) {
      const f = wallFoot(h, w), a = at(w.a) + r0, k = at(w.b) + r0 > a ? 1 : -1;
      o.walls.push(w);
      for (const x of f.points) o.points.push({ ...x, u: a + k * x.u, wall: w });
      for (const s of f.segs) o.segs.push({ ...s, u0: Math.min(a + k * s.u0, a + k * s.u1), u1: Math.max(a + k * s.u0, a + k * s.u1) });
    }
    const w = o.walls[0], m = w ? { v: w.v, at: middle(w) } : { v: turn > 0 ? [-d[1], d[0]] : [d[1], -d[0]], at: 100 }, line = (u) => [p[0] + d[0] * u + m.v[0] * m.at, p[1] + d[1] * u + m.v[1] * m.at];
    // a place on the outside of the edge at u, and the way into the house
    Object.assign(o, { place: (u) => [p[0] + d[0] * (u - r0), p[1] + d[1] * (u - r0)], v: turn > 0 ? [-d[1], d[0]] : [d[1], -d[0]] });
    if (r0) o.runs.push([line(0), line(-r0)]);
    if (r1) o.runs.push([line(L), line(L + r1)]);
    return o;
  });
}

/** What comes down on the studs beside opening o of wall w, per side (0 its start, 1 its end), with the posts on its header. */
export function besideOpening(h, w, o) {
  const f = footOf(h, w).points.filter((x) => x.opening === o.id), posts = (w.posts ?? []).filter((p) => p.jack === o.id).map((p) => ({ u: p.u, ...postLoad(h, p) })), mid = (o.u0 + o.u1) / 2;
  return [0, 1].map((k) => [...f, ...posts].filter((x) => (x.u > mid) === !!k).reduce((s, x) => ({ G: s.G + x.G, Q: s.Q + x.Q }), { G: 0, Q: 0 }));
}

/** The middle of the load-bearing frame of a wall, from its outside (mm). @param {any} w */
export const middle = (w) => { const f = refOf(w); return f ? (f.p + f.q) / 2 : 70; };

/**
 * The beams on the EPS, B wide: the spot with the largest reaction in the ultimate limit state and the one with the largest
 * long-term reaction (stiff bed, cracked concrete), the largest moments and shear (that and a soft bed).
 * The stiffness of the concrete and of the bed under it both go with B; only at an outward corner, where the strips of two
 * edges lie over each other, the bed is shared: half of it for each over a length B.
 * @param {any} h @param {any[]} beams @param {number} B mm @param {{ ring: boolean, psi2: number, uls: (G: number, Q: number) => number }} o
 */
export function onEps(h, beams, B, { ring, psi2, uls }) {
  const Sl = h.rules.framing.house.slab, X = h.rules.structure.foundation.elastic, hF = Sl.concrete_mm + Sl.strip_depth_mm, EI = (X.E_c * B * hF ** 3) / 12;
  if (ring) beams = beams.map((x) => ({ ...x, thin: [...(x.out?.[0] ? [{ u0: 0, u1: B, f: 0.5 }] : []), ...(x.out?.[1] ? [{ u0: x.L - B, u1: x.L, f: 0.5 }] : [])] }));
  const stiff = onBed(beams, { EI: EI * X.cracked, k: X.bed_stiff * B, ring }), soft = onBed(beams, { EI, k: X.bed_soft * B, ring }), spots = [], m = { low: 0, high: 0, V: 0 };
  stiff.forEach((r, i) => r.us.forEach((u, j) => spots.push({ i, u, G: Math.max(0, r.pG[j]), Q: Math.max(0, r.pQ[j]) })));
  for (const r of [...stiff, ...soft]) r.MG.forEach((G, j) => {
    // the variable load helps or not: the moment of G alone counts as well
    for (const x of [uls(1, 0) * G, uls(1, 0) * (1.2 / 1.35) * G + (uls(0, 1) * r.MQ[j])]) { m.low = Math.max(m.low, x); m.high = Math.max(m.high, -x); }
    m.V = Math.max(m.V, Math.abs(uls(1, 0) * r.VG[j]), Math.abs(uls(1, 0) * (1.2 / 1.35) * r.VG[j] + uls(0, 1) * r.VQ[j]));
  });
  const slack = soft.flatMap((r, i) => r.us.map((u, j) => ({ i, u, G: Math.max(0, r.pG[j]), Q: Math.max(0, r.pQ[j]) }))).reduce((a, b) => (clearly(uls(b.G, b.Q), uls(a.G, a.Q)) ? b : a));
  const most = (f) => spots.reduce((a, b) => (clearly(f(b), f(a)) ? b : a));
  return { spots: [most((s) => uls(s.G, s.Q)), most((s) => s.G + psi2 * s.Q)], all: spots, soft: slack, ...m };
}

/** More than another value, and not by the last decimals: two sides of a corner or of a symmetrical house are equal, and then the first counts in every browser. */
export const clearly = (/** @type {number} */ a, /** @type {number} */ b) => a > b + 1e-9 * Math.abs(b);

/** The heaviest load within reach of a spot, for the text of the result. @param {any[]} beams @param {any} s */
export const heaviest = (beams, s, reach = 700) => beams[s.i].points.filter((p) => Math.abs(p.u - s.u) < reach).reduce((a, p) => (!a || clearly(p.G + p.Q, a.G + a.Q) ? p : a), null);

/** The bars along a beam of the slab: bending at the bottom and at the top (kNm) and shear (kN), EN 1992-1-1 6.1, 6.2.2. */
export function alongChecks(h, m, B, { low, high }) {
  const Sl = h.rules.framing.house.slab, R = h.rules.structure.foundation.reinforced, br = h.rules.framing.house.groundwork.bars, hF = Sl.concrete_mm + Sl.strip_depth_mm, d = hF - br.cover_mm - br.d / 2, mr = (n) => (n * (Math.PI * br.d ** 2 / 4) * R.f_yd * 0.9 * d) / 1e6;
  const vR = (0.035 * Math.min(2, 1 + Math.sqrt(200 / d)) ** 1.5 * Math.sqrt(R.f_ck) * B * d) / 1000, bend = (what, v, limit) => ({ check: `concrete along the wall, beam on the EPS: bending, ${what}`, ref: 'SS-EN 1992-1-1 6.1; Hetényi, Beams on Elastic Foundation', value: v, limit, u: v / limit, unit: 'kNm' });
  return [bend(`${low} ø${br.d} at the bottom`, m.low, mr(low)), bend(`${high} ø${br.d} at the top`, m.high, mr(high)), { check: 'concrete along the wall, beam on the EPS: shear without stirrups', ref: 'SS-EN 1992-1-1 6.2.2', value: m.V, limit: vR, u: m.V / vR, unit: 'kN' }];
}
