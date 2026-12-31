// The raised foot of a one-storey tie roof on stub posts (*kortlingar*, `roof.footKind: 'post'`) instead of heel blocks
// (ceilingtie.js): a plumb post 45 × b on each ceiling joist over the wall plate, its outer face in the outside of the
// framing, its top bevelled along the rafter; the rafter foot bears on it. The rafter tail runs on to the eaves on its
// own, so the joist ends at the wall line and the eaves overhang does not limit the rise, as it does a heel block (whose
// bevel runs out f / tan past the wall). The price: the thrust H of the rafter pair now acts f above the tie, so the post
// is a cantilever, M = H · (f + b tan / 2) at its foot, and the joint post – joist is a moment joint. It is made with
// plywood gussets on both faces, nailed (kamspik, the glue not counted) – nailing plates (100 × 300) are too small for
// that moment; the gussets run on up over the rafter foot, whose nails take the thrust from it.
// Checks (EN 1995-1-1): the post in compression and bending (6.2.4) and shear (6.1.7); the nail groups of the gusset in
// the post and in the joist, elastic, the force and its moment about each group (8.3, the nail capacity of the site
// trusses, rules/structure.yaml site_truss); the gussets across the joint in tension (the post only bears by contact
// there: the gussets take the tension of the moment, lever arm 0.75 b; plywood strength indicative); the joist as tie
// with the couple H · (f + b tan / 2 + d / 2) along its whole length (tieroof.js). Practice: Svenskt Trä Träguiden
// (sparrtak, förhöjd sparrfot), 2026-12-25; the structural engineer checks the foot.
import { ROLE } from '../../core/roles.js';
import { clsOf } from '../common.js';
import { sheetNail } from '../../structure/screws.js';

/** Points of a grid: x from x0 to x1 step sx, z from z0 to top(x) step sz. */
function grid(x0, x1, sx, z0, top, sz) {
  const out = [];
  for (let x = x0; x <= x1 + 1e-6; x += sx) for (let z = z0; z <= top(x) + 1e-6; z += sz) out.push([x, z]);
  return out;
}

/**
 * The most loaded nail (N) of a group pts under a horizontal force F (N) acting at height zF: the force shared
 * equally plus its moment about the centroid of the group, elastic (both senses of the moment).
 */
export function nailGroupMax(pts, F, zF) {
  const n = pts.length;
  if (!n) return Infinity;
  const cx = pts.reduce((t, p) => t + p[0], 0) / n, cz = pts.reduce((t, p) => t + p[1], 0) / n;
  const Ip = pts.reduce((t, p) => t + (p[0] - cx) ** 2 + (p[1] - cz) ** 2, 0) || 1, M = F * (zF - cz);
  return Math.max(...pts.map(([x, z]) => Math.max(Math.hypot(F / n - (M * (z - cz)) / Ip, (M * (x - cx)) / Ip), Math.hypot(F / n + (M * (z - cz)) / Ip, (M * (x - cx)) / Ip))));
}

/**
 * The stub posts by calculation. Local coordinates: x in from the wall line (the outer face of the post), z up from the
 * top of the joist. @param {any} h @param {{ f: number, d: number, H: number, V: number, tan: number, ca: number, hr: number }} o
 *   f the rise at the wall line, d the joist, H the thrust and V the load at the foot (kN, design), hr the rafter
 * @returns {{ b: number, section: string, fe: number, gw: number, nP: number, nJ: number, nR: number, post: number[][], joist: number[][],
 *   rafter: number[][], gusset: number[][], Rd: number, nails: number, drawing: any, ok: boolean, checks: any[] }} nP, nJ, nR:
 *   nails of one gusset in the post, the joist and the rafter
 */
export function footPostDesign(h, { f, d, H, V, tan, ca, hr }) {
  const S = h.rules.structure, ST = S.site_truss, FP = h.rules.framing.house_roof.ceiling_tie, sc = h.loads.serviceClass;
  const kmod = S.timber.kmod[sc][S.snow.duration], fdOf = (/** @type {number[]} */ ...x) => (sheetNail(S, clsOf(h, ...x), ST.nail_in) * kmod * ST.nail_F_v_Rk * 1000) / ST.nail_gamma_M, fGT = (kmod * ST.gusset_f_t_k) / ST.gusset_gamma_M;
  const fvG = (kmod * ST.gusset_f_v_k) / ST.gusset_gamma_M;
  let best = null;
  for (const b of FP.post_depths) {
    const m = S.timber[clsOf(h, b)], kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / b) ** m.kh_exp)), fc = (kmod * m.f_c_0_k) / m.gamma_M, fv = (kmod * m.f_v_k) / m.gamma_M;
    const fe = f + (b * tan) / 2, M = H * 1000 * fe;
    const uPost = ((V * 1000) / (45 * b) / fc) ** 2 + M / ((45 * b * b) / 6) / ((kmod * kh * m.f_m_k) / m.gamma_M);
    const uShear = (1.5 * H * 1000) / (0.67 * 45 * b * fv + 2 * ST.gusset_t * b * fvG);   // the post and the two gussets beside it
    // the nails of one gusset: in the post up to 20 mm under its bevelled top, in the joist from its end
    const post = grid(ST.edge, b - ST.edge, ST.a2, ST.end, (x) => f - 10 + x * tan - ST.edge, ST.a1);
    let g = null;
    for (let gw = b + 100; gw <= ST.max_gusset_mm; gw += 50) {
      const joist = grid(ST.end, gw - ST.edge, ST.a1, -d + ST.edge, () => -ST.edge, ST.a2);
      const uP = nailGroupMax(post, (H * 1000) / 2, fe) / fdOf(b), uJ = nailGroupMax(joist, (H * 1000) / 2, fe) / fdOf(d);
      g = { gw, joist, uP, uJ };
      if (uP <= 1 && uJ <= 1) break;
    }
    const uGus = M / (0.75 * b) / (2 * ST.gusset_t * (b / 2)) / fGT;
    const r = { b, fe, M, uPost, uShear, uGus, post, ...g };
    const u = Math.max(uPost, uShear, uGus, g.uP, g.uJ);
    if (!best || u < best.u || (best.u > 1 && u <= 1)) best = { ...r, u };
    if (u <= 1) break;
  }
  const { b, fe, gw } = best;
  // the gusset runs on up over the rafter foot: the nails in the rafter take the thrust from it (their own group)
  const hv = hr / ca, up = 0.7 * hv, xo = 150, rafter = grid(ST.edge - xo, b - ST.edge, ST.a1, 0, () => 0, 1).flatMap(([x]) => {
    const out = [];
    for (let z = f + x * tan + ST.edge / ca; z <= f + x * tan + up - ST.edge / ca + 1e-6; z += ST.a2 / ca) out.push([x, z]);
    return out;
  });
  const uR = nailGroupMax(rafter, (H * 1000) / 2, f + (b * tan) / 2) / fdOf(hr);
  const gusset = [[0, -d], [gw, -d], [gw, 0], [b, 0], [b, f + b * tan + up], [-xo, f - xo * tan + up], [-xo, f - xo * tan], [0, f]];
  const c = (check, ref, u) => ({ check, ref, value: u, limit: 1, u, unit: '' });
  const checks = [
    c(`stub post 45 × ${b}: compression + bending, M = H · ${Math.round(fe)} mm at its foot`, 'EN 1995-1-1 6.2.4 (6.19)', best.uPost),
    c(`stub post 45 × ${b} with the gussets beside it: shear from the thrust`, 'EN 1995-1-1 6.1.7; plywood panel shear (indicative)', best.uShear),
    c(`plywood gussets on both faces (${gw} mm long): nails in the post (${best.post.length} each face), force and moment about the group`, 'EN 1995-1-1 8.3, elastic nail group', best.uP),
    c(`plywood gussets: nails in the joist (${best.joist.length} each face), force and moment about the group`, 'EN 1995-1-1 8.3, elastic nail group', best.uJ),
    c(`plywood gussets across the joint post – joist: tension of the moment (lever arm 0.75 × ${b})`, 'EN 1995-1-1 6.1.2, plywood (indicative)', best.uGus),
    c(`plywood gussets: nails in the rafter foot (${rafter.length} each face), the thrust`, 'EN 1995-1-1 8.3, elastic nail group', uR),
  ];
  const Rd = H / Math.max(best.uP, best.uJ, uR, 1e-6);
  // for the drawing with the nail patterns (output/nailing.js): the members, the gusset, the nails of one face
  const drawing = { members: [[[-600, f - 600 * tan], [b + 400, f + (b + 400) * tan], [b + 400, f + (b + 400) * tan + hv], [-600, f - 600 * tan + hv]], [[0, 0], [b, 0], [b, f + b * tan], [0, f]], [[0, -d], [gw + 300, -d], [gw + 300, 0], [0, 0]]], plates: [gusset], nails: [...best.post, ...best.joist, ...rafter].map((p) => [...p, 0]) };
  return { b, section: `45x${b}`, fe, gw, nP: best.post.length, nJ: best.joist.length, nR: rafter.length, post: best.post, joist: best.joist, rafter, gusset, Rd, nails: 2 * (best.post.length + best.joist.length + rafter.length), drawing, ok: checks.every((x) => x.u <= 1), checks };
}

/**
 * Build the stub post on joist a at the eaves of side sd (ceilingtie.js buildCeiling): the post, a gusset on each face
 * with its nails in the post, the joist and the rafter foot. @param {any} h @param {any} fl sizeCeiling @param {any} R the roof
 */
export function buildFootPost(h, fl, R, a, sd) {
  const { b, rules } = h, { F } = fl, s = h.strips[0], zT = h.H + fl.depth, f = fl.foot, P = R.footPost, ST = rules.structure.site_truss, tg = ST.gusset_t;
  const cw = sd < 0 ? s.c0 : s.c1, X = (x) => cw - sd * x;
  const post = [[0, 0], [P.b, 0], [P.b, f + P.b * R.tan], [0, f]];
  b.part({ name: 'Stub post (kortling)', role: ROLE.heelBlock, section: P.section, poly: post.map(([x, z]) => F.xy(a, X(x), zT + z)), n: F.xy(1, 0, 0), axis: [0, 0, 1], length: f + P.b * R.tan, groups: ['structural'], origin: 'rule:roof.footPost', element: `ceiling/footpost/${Math.round(a)}/${sd}`, note: `on the joist over the wall plate, its top bevelled along the rafter: the raised foot; a plywood gusset on each face takes its moment into the joist` });
  for (const side of [0, 1]) {
    b.shape({ name: 'Stub post gusset (plywood)', role: ROLE.gusset, poly: P.gusset.map(([x, z]) => F.xy(side ? a + 45 : a - tg, X(x), zT + z)), n: F.xy(1, 0, 0), axis: F.xy(0, 1, 0), t: tg, colour: '#d9b87a', layer: 'framing', kg: (area(P.gusset) / 1e6) * tg * 0.46 });
    for (const [pts, what] of [[P.post, 'post'], [P.joist, 'joist'], [P.rafter, 'rafter']]) {
      const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length, cz = pts.reduce((t, p) => t + p[1], 0) / pts.length;
      b.nail({ pos: F.xy(side ? a + 45 : a, X(cx), zT + cz), dir: F.xy(side ? -1 : 1, 0, 0), type: ST.nail, count: pts.length, label: `stub post gusset – ${what} (kamspik on the grid of the drawing, staggered from the two faces, + glue)` });
    }
  }
}

/** The plywood of the gussets of n posts (m², both faces). */
export const gussetArea = (P, n) => (2 * n * area(P.gusset)) / 1e6;

function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]; s += x0 * z1 - x1 * z0; }
  return Math.abs(s) / 2;
}
