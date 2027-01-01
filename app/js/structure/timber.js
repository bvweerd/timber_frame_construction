// Member checks per SS-EN 1995-1-1 for a simply supported beam under a uniform line load: bending, shear, bearing at
// the supports and the final deflection with creep. Units: N, mm (line loads in kN/m = N/mm).

import { lateral } from './notch.js';

/**
 * @param {any} S rules.structure
 * @param {{ cls: string, b: number, h: number, L: number, uls: number, ulsPermanent: number, G: number, Q: number,
 *   psi2: number, serviceClass: number, duration: string, limit: number, bearing: number, glulam?: boolean,
 *   below?: { b: number, cls: string }, onto?: { cls: string } | null, points?: { a: number, uls: number, ulsPermanent: number, G: number, Q: number }[],
 *   support?: string, moment?: number, shear?: number, reaction?: number, held?: number, ply?: number, bb?: number }} o
 *   held: what lands on the beam holds its top edge sideways every held mm (lateral buckling, 6.3.3); ply: the width of
 *   one plank of a beam of planks, which buckles on its own (on the safe side)
 *   moment, shear, reaction: governing effects (kNm, kN) of a continuous beam, in place of the simple span
 *   L: span (mm, between the centres of the supports) · uls/G/Q: line loads (kN/m) · limit: L/limit
 *   bearing: contact length at each support (mm); the beam ends flush outside and runs on inside (+30 mm one side)
 *   below: the member under the supports (a bottom plate on the floor, continuous support), checked for bearing too
 *   onto: the top plate of a wall the ends lie on, checked for bearing across its grain in its own strength class
 *   bb: the width in contact at a support when it is less than b (a beam wider than the studs under it)
 *   support: what the beam bears on, for the name of the check (default: the jack studs)
 *   points: point loads (kN) at a (mm from the left support), e.g. a post standing on a header
 * @returns {{ ok: boolean, utilisation: number, governs: string, checks: any[], [k: string]: any }}
 */
export function beam(S, o) {
  const T = S.timber, m = T[o.cls];
  if (!m) throw new Error(`Timber class ${o.cls} is not in rules/structure.yaml`);
  const kmod = T.kmod[o.serviceClass][o.duration], kmodP = T.kmod[o.serviceClass].permanent, kdef = T.kdef[o.serviceClass];
  const kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / o.h) ** m.kh_exp));
  const W = (o.b * o.h ** 2) / 6, I = (o.b * o.h ** 3) / 12, A = o.b * o.h;
  const checks = [], reactions = [];
  // ULS: both the combination with snow (kmod of its duration) and the permanent one (kmod permanent)
  for (const [q, k, name] of [[o.uls, kmod, o.duration], [o.ulsPermanent, kmodP, 'permanent']]) {
    // a continuous member (a rafter over purlins, structure/continuous.js): L its longest span, the largest moment
    // o.moment · q L² (never taken below q L² / 8), shear o.shear · q L and support reaction o.reaction · q L
    // point loads (a post on a header): o.points [{ a (mm from the left support), uls, ulsPermanent (kN), G, Q }]
    // superposed exactly: the moment along the span with the uniform load, the larger of the two reactions
    const pts = (o.points ?? []).map((x) => ({ P: 1000 * (name === 'permanent' ? x.ulsPermanent : x.uls), a: Math.max(0, Math.min(o.L, x.a)) }));   // kN → N
    // for the shear at a support a point load within h of its edge is disregarded, at that support only (EN 1995-1-1
    // 6.1.7(3), fig. 6.6): at the other one its share counts
    const ends = (off) => Math.max(...[(x) => x.a, (x) => o.L - x.a].map((d) => pts.reduce((t, x) => t + (d(x) - o.bearing / 2 >= off ? (x.P * (o.L - d(x))) / o.L : 0), 0)));
    const Rp = ends(-Infinity), Vp = ends(o.h);
    const cm = Math.max(0.125, o.moment ?? 0.125), at = (z) => 4 * cm * q * z * (o.L - z) + pts.reduce((t, x) => t + (x.P * (z < x.a ? z * (o.L - x.a) : x.a * (o.L - z))) / o.L, 0);
    const M = pts.length ? Math.max(...Array.from({ length: 41 }, (_, i) => at((o.L * i) / 40)), ...pts.map((x) => at(x.a))) : cm * q * o.L ** 2, V = (o.shear ?? 0.5) * q * o.L + Vp, Rb = (o.reaction ?? 0.5) * q * o.L + Rp;
    reactions.push(Rb / 1000);
    const fmd = (k * kh * m.f_m_k) / m.gamma_M, fvd = (k * m.f_v_k) / m.gamma_M, fc90d = (k * m.f_c_90_k) / m.gamma_M;
    const sm = M / W, tau = (1.5 * V) / (T.k_cr * A);
    const kc = T.k_c_90.discrete[o.glulam ? 'glulam' : 'solid'], sc90 = Rb / ((o.bb ?? o.b) * (o.bearing + T.bearing_extra_mm));
    checks.push(
      { check: `bending (${name})`, ref: 'EN 1995-1-1 6.1.6', value: sm, limit: fmd, u: sm / fmd },
      { check: `shear (${name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fvd, u: tau / fvd },
      { check: `bearing on ${o.support ?? 'the jack studs'} (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sc90, limit: kc * fc90d, u: sc90 / (kc * fc90d) },
    );
    if (o.held) {
      const k = lateral(m, { b: o.ply ?? o.b, h: o.h, held: Math.min(o.held, o.L) });
      if (k < 1) checks.push({ check: `bending with lateral buckling, held every ${Math.round(Math.min(o.held, o.L))} mm (${name})`, ref: 'EN 1995-1-1 6.3.3', value: sm, limit: k * fmd, u: sm / (k * fmd) });
    }
    if (o.onto) {
      // the plate under the end of a joist, across its grain in its own class: the pressure spreads 30 mm along the
      // plate to both sides of the joist (the plate lies on studs: k_c,90 as for a continuous support, on the safe side)
      const mp = T[o.onto.cls], fp = (k * mp.f_c_90_k) / mp.gamma_M, kp = T.k_c_90.continuous.solid, sp = Rb / ((o.b + 2 * T.bearing_extra_mm) * o.bearing);
      checks.push({ check: `bearing across the grain of the top plate, ${o.onto.cls} (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sp, limit: kp * fp, u: sp / (kp * fp) });
    }
    if (o.below) {
      const mb = T[o.below.cls], fb = (k * mb.f_c_90_k) / mb.gamma_M, kb = T.k_c_90.continuous.solid;
      const sb = Rb / (o.below.b * (o.bearing + 2 * T.bearing_extra_mm));
      checks.push({ check: `bearing on the bottom plate (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sb, limit: kb * fb, u: sb / (kb * fb) });
    }
  }
  // SLS: final deflection (EN 1995-1-1 2.2.3): w_G (1 + kdef) + w_Q (1 + psi2 · kdef)
  // at midspan: a point load P at a (a ≤ L / 2) gives P a (3 L² − 4 a²) / (48 E I)
  const wp = (P, a) => { const x = Math.min(a, o.L - a); return (P * 1000 * x * (3 * o.L ** 2 - 4 * x * x)) / (48 * m.E_0_mean * I); };
  const w = (q, key) => (5 * q * o.L ** 4) / (384 * m.E_0_mean * I) + (o.points ?? []).reduce((t, x) => t + wp(x[key] ?? 0, Math.max(0, Math.min(o.L, x.a))), 0);
  const wFin = w(o.G, 'G') * (1 + kdef) + w(o.Q, 'Q') * (1 + o.psi2 * kdef), wMax = o.L / o.limit;
  checks.push({ check: 'final deflection', ref: 'EN 1995-1-1 7.2', value: wFin, limit: wMax, u: wFin / wMax, unit: 'mm' });
  const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
  return { ok: top.u <= 1, utilisation: top.u, governs: top.check, checks, kmod, kh, kdef, reaction: Math.max(...reactions) };   // the largest support reaction (kN, design)
}

/**
 * A stud: compression with buckling about the strong axis (out of the wall plane; the sheathing holds the weak axis)
 * and bending from wind on the wall (SS-EN 1995-1-1 6.3.2, eq. 6.23), and bearing on the bottom plate (6.1.5).
 * Each combination: { name, N (kN), q (kN/m wind across the stud), duration }.
 * @param {any} S rules.structure @param {{ cls: string, b: number, h: number, L: number, serviceClass: number,
 *   combos: { name: string, N: number, q: number, duration: string }[], plate?: { cls: string } }} o
 *   b: width in the wall plane, h: depth across the wall (mm), L: buckling length (mm)
 */
export function stud(S, o) {
  const T = S.timber, m = T[o.cls];
  const A = o.b * o.h, W = (o.b * o.h ** 2) / 6, i = o.h / Math.sqrt(12);
  const lam = o.L / i, lamRel = (lam / Math.PI) * Math.sqrt(m.f_c_0_k / m.E_0_05);
  const k = 0.5 * (1 + m.beta_c * (lamRel - 0.3) + lamRel ** 2), kc = Math.min(1, 1 / (k + Math.sqrt(k * k - lamRel * lamRel)));
  const kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / o.h) ** m.kh_exp));
  const checks = [];
  for (const c of o.combos) {
    const kmod = T.kmod[o.serviceClass][c.duration];
    const fc = (kmod * m.f_c_0_k) / m.gamma_M, fm = (kmod * kh * m.f_m_k) / m.gamma_M;
    const sc = (c.N * 1000) / A, sm = ((c.q * o.L ** 2) / 8) / W;
    const u = sc / (kc * fc) + sm / fm;
    checks.push({ check: `stud: compression with buckling + wind bending (${c.name})`, ref: 'EN 1995-1-1 6.3.2 (6.23)', value: u, limit: 1, u, unit: '', input: { N: c.N, q: c.q, kc, lamRel, kmod } });
    const pc = o.plate ? T[o.plate.cls] : m, fp = (kmod * pc.f_c_90_k) / pc.gamma_M, sb = (c.N * 1000) / (o.h * (o.b + 2 * T.bearing_extra_mm));
    checks.push({ check: `stud: bearing on the bottom plate (${c.name})`, ref: 'EN 1995-1-1 6.1.5', value: sb, limit: T.k_c_90.continuous.solid * fp, u: sb / (T.k_c_90.continuous.solid * fp) });
  }
  const worst = checks.reduce((a, c) => (c.u > a.u ? c : a), checks[0]);
  return { ok: worst.u <= 1, utilisation: worst.u, governs: worst.check, checks, kc, lamRel };
}

/**
 * The studs under a post (EN 1995-1-1 6.3.2, 6.1.5 by stud()): the smallest pack of nMin…nMax studs side by side that
 * carries the post load N (design, kN) over L, with the bearing on the bottom plate. Returns { n, r } – r the check of
 * that pack; with nMax studs still failing, n = nMax and r.ok false (the caller reports it).
 * @param {any} S rules.structure @param {{ cls: string, ts: number, depth: number, L: number, N: number, serviceClass: number, duration: string, nMin: number, nMax?: number }} o
 */
export function studPack(S, o) {
  let r = null, n = o.nMin;
  for (; n <= (o.nMax ?? 8); n++) {
    r = stud(S, { cls: o.cls, b: n * o.ts, h: o.depth, L: o.L, serviceClass: o.serviceClass, combos: [{ name: 'snow', N: o.N, q: 0, duration: o.duration }], plate: { cls: o.cls } });
    if (r.ok) return { n, r };
  }
  return { n: o.nMax ?? 8, r };
}

/**
 * A row of n bolts in single shear between two timber members (EN 1995-1-1 8.5.1, 8.6 (8.6) without the rope effect),
 * or in double shear with o.planes 2 (8.6 (8.7), the capacity of both planes):
 * t1, t2 the thicknesses (mm), a1, a2 the angles of the force to the grain of each member (degrees), d the bolt (mm),
 * spacing along the grain 7 d for n_ef (8.34). Returns the design capacity of the row (kN) and its parts.
 * @param {any} S rules.structure @param {{ cls1: string, cls2: string, t1: number, t2: number, a1: number, a2: number,
 *   d: number, n: number, serviceClass: number, duration: string, planes?: number }} o
 */
export function boltRow(S, o) {
  const T = S.timber, C = S.connections, d = o.d;
  const fh = (cls, a) => { const f0 = 0.082 * (1 - 0.01 * d) * T[cls].rho_k, k90 = 1.35 + 0.015 * d, r = (a * Math.PI) / 180; return f0 / (k90 * Math.sin(r) ** 2 + Math.cos(r) ** 2); };
  const f1 = fh(o.cls1, o.a1), f2 = fh(o.cls2, o.a2), b = f2 / f1, t1 = o.t1, t2 = o.t2, My = 0.3 * C.bolt_f_u_k * d ** 2.6;
  // double shear (o.planes 2: two side members t1, the middle member t2), EN 1995-1-1 (8.7) g–k, per shear plane
  const modes = o.planes === 2 ? [
    f1 * t1 * d, 0.5 * f2 * t2 * d,
    ((1.05 * f1 * t1 * d) / (2 + b)) * (Math.sqrt(2 * b * (1 + b) + (4 * b * (2 + b) * My) / (f1 * d * t1 * t1)) - b),
    1.15 * Math.sqrt((2 * b) / (1 + b)) * Math.sqrt(2 * My * f1 * d),
  ] : [
    f1 * t1 * d, f2 * t2 * d,
    ((f1 * t1 * d) / (1 + b)) * (Math.sqrt(b + 2 * b * b * (1 + t2 / t1 + (t2 / t1) ** 2) + b ** 3 * (t2 / t1) ** 2) - b * (1 + t2 / t1)),
    ((1.05 * f1 * t1 * d) / (2 + b)) * (Math.sqrt(2 * b * (1 + b) + (4 * b * (2 + b) * My) / (f1 * d * t1 * t1)) - b),
    ((1.05 * f1 * t2 * d) / (1 + 2 * b)) * (Math.sqrt(2 * b * b * (1 + b) + (4 * b * (1 + 2 * b) * My) / (f1 * d * t2 * t2)) - b),
    1.15 * Math.sqrt((2 * b) / (1 + b)) * Math.sqrt(2 * My * f1 * d),
  ];
  const Fk = Math.min(...modes), nef = Math.min(o.n, o.n ** 0.9 * (7 / 13) ** 0.25), kmod = T.kmod[o.serviceClass][o.duration];
  return { Rd: ((o.planes === 2 ? 2 : 1) * kmod * Fk * nef) / C.bolt_gamma_M / 1000, Fk: Fk / 1000, nef, mode: modes.indexOf(Fk) };
}

/**
 * A member in compression (or tension) and bending about its depth (EN 1995-1-1 6.3.2 (6.23) with kc over L, or
 * 6.2.3 (6.17) in tension), held sideways (a rafter under the boarding, a collar under the ceiling battens).
 * N kN, compression positive · M kNm.
 */
export function beamColumn(S, { cls, b, h, L, N, M, serviceClass, duration }) {
  const T = S.timber, m = T[cls], kmod = T.kmod[serviceClass][duration];
  const A = b * h, W = (b * h * h) / 6, kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / h) ** m.kh_exp));
  const lamRel = ((L / (h / Math.sqrt(12))) / Math.PI) * Math.sqrt(m.f_c_0_k / m.E_0_05);
  const k = 0.5 * (1 + m.beta_c * (lamRel - 0.3) + lamRel ** 2), kc = Math.min(1, 1 / (k + Math.sqrt(k * k - lamRel * lamRel)));
  const fm = (kmod * kh * m.f_m_k) / m.gamma_M, sm = (Math.abs(M) * 1e6) / W;
  if (N >= 0) return { u: (N * 1000) / A / (kc * (kmod * m.f_c_0_k) / m.gamma_M) + sm / fm, kc, lamRel, ref: 'EN 1995-1-1 6.3.2 (6.23)' };
  return { u: (-N * 1000) / A / ((kmod * kh * m.f_t_0_k) / m.gamma_M) + sm / fm, kc: 1, lamRel, ref: 'EN 1995-1-1 6.2.3 (6.17)' };
}

/**
 * A joist with an overhang (*utkragning*): a back span L on two supports and a cantilever a past one of them, with a
 * uniform line load q over the cantilever and a point load P at its tip (an exterior wall and the roof it carries).
 * Checks at the support of the cantilever (EN 1995-1-1 6.1.6 bending, 6.1.7 shear, 6.1.5 bearing), the uplift of the
 * back end (EN 1990 EQU: the permanent load of the back span alone, 0.9 · G, holds it down) and the final deflection of
 * the tip (7.2) against 2 a / limit (a cantilever counted as twice its length, practice). The load on the back span is
 * not counted as relieving the tip (on the safe side). Units: N, mm; q in kN/m (N/mm), P in kN.
 * @param {any} S rules.structure
 * @param {{ cls: string, b: number, h: number, a: number, L: number, bearing: number, serviceClass: number, duration: string,
 *   psi2: number, limit: number, q: { uls: number, ulsPermanent: number, G: number, Q: number },
 *   P: { uls: number, ulsPermanent: number, G: number, Q: number }, gBack: number, anchor?: number }} o gBack: kN/m permanent
 *   on the back span · anchor: design capacity (kN) of what holds the back end down
 * @returns {{ ok: boolean, utilisation: number, governs: string, checks: any[], lift: number }} lift: the net uplift of the back
 *   end without its anchor (kN, design)
 */
export function cantilever(S, o) {
  const T = S.timber, m = T[o.cls], kdef = T.kdef[o.serviceClass];
  const kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / o.h) ** m.kh_exp));
  const W = (o.b * o.h ** 2) / 6, I = (o.b * o.h ** 3) / 12, A = o.b * o.h, kc = T.k_c_90.discrete.solid, checks = [];
  let lift = 0;
  for (const [key, name, dur] of [['uls', o.duration, o.duration], ['ulsPermanent', 'permanent', 'permanent']]) {
    const k = T.kmod[o.serviceClass][dur], q = o.q[key], P = 1000 * o.P[key];
    const M = (q * o.a ** 2) / 2 + P * o.a, V = q * o.a + P, R = q * (o.a + o.L / 2) + P + M / o.L;
    const fmd = (k * kh * m.f_m_k) / m.gamma_M, fvd = (k * m.f_v_k) / m.gamma_M, fc90d = (k * m.f_c_90_k) / m.gamma_M;
    const sm = M / W, tau = (1.5 * V) / (T.k_cr * A), sc = R / (o.b * (o.bearing + 2 * T.bearing_extra_mm));
    checks.push(
      { check: `bending over the wall below (${name})`, ref: 'EN 1995-1-1 6.1.6', value: sm, limit: fmd, u: sm / fmd },
      { check: `shear at the wall below (${name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fvd, u: tau / fvd },
      { check: `bearing on the top plate of the wall below (${name})`, ref: 'EN 1995-1-1 6.1.5', value: sc, limit: kc * fc90d, u: sc / (kc * fc90d) },
    );
    if (key === 'uls') {
      const up = M / o.L, hold = (0.9 * o.gBack * o.L) / 2 + 1000 * (o.anchor ?? 0);
      lift = Math.max(0, up - (0.9 * o.gBack * o.L) / 2) / 1000;
      checks.push({ check: `uplift of the back end (EQU, 0.9 · G of the back span${o.anchor ? ' and its anchor' : ''})`, ref: 'EN 1990 6.4.3.1, tabell A1.2(A)', value: up / 1000, limit: hold / 1000, u: hold > 0 ? up / hold : Infinity, unit: 'kN' });
    }
  }
  const E = m.E_0_mean, w = (q, P) => (P * 1000 * o.a ** 2 * (o.L + o.a)) / (3 * E * I) + (q * o.a ** 3 * (4 * o.L + 3 * o.a)) / (24 * E * I);
  const wFin = w(o.q.G, o.P.G) * (1 + kdef) + w(o.q.Q, o.P.Q) * (1 + o.psi2 * kdef), wMax = (2 * o.a) / o.limit;
  checks.push({ check: 'final deflection of the tip', ref: 'EN 1995-1-1 7.2', value: wFin, limit: wMax, u: wFin / wMax, unit: 'mm' });
  const top = checks.reduce((x, c) => (c.u > x.u ? c : x));
  return { ok: top.u <= 1, utilisation: top.u, governs: top.check, checks, lift };
}
