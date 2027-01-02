// A gable dormer (*sadelkupa*, dormer.js with dormer.roof 'gable'): the cheeks level at the top of the front wall,
// a gable roof on them in the covering of the main roof, its ridge running back from the front gable until it meets
// the roof. The framing (Svenskt Trä Träguiden, takkupa; practice): a ridge beam (*kupnock*) from a post in the front
// gable to the upper header, the dormer rafters in hangers on it (no thrust on the cheeks), their feet on the top
// plates of the cheeks; behind the cheeks two valley rafters (*ränndalssparrar*) from the end of each cheek on the
// trimmer to the ridge end on the upper header; jack rafters of the dormer from the valley rafter to the ridge beam,
// jack rafters of the roof from the valley rafter up to the upper header. Valley flashing (*ränndalsplåt*) on a valley
// board in the boarding. Snow drifted into the valleys (EN 1991-1-3 5.3.4) counts on the whole dormer roof and on the
// jack rafters of the roof beside it: on the safe side, as it falls towards the ridges.
import { rafterScrew } from './toescrews.js';
import { underlay } from '../common.js';
import { cladShape, windBarrier } from './facade.js';
import { hanger } from './connections.js';
import { lineLoad } from '../../structure/loads.js';
import { norm } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { positions } from './floorgeom.js';
import { turnR } from './hiproof.js';
import { ridgeCaps } from './ridgecaps.js';
import { clsOf } from '../common.js';

/**
 * A gable dormer: its ridge beam (*kupnock*, plies of 45 × rafter depth, from the front gable to the upper header; the
 * dormer rafters hang on it, so they push nothing out onto the cheeks) and its valley rafters (*ränndalssparrar*, from
 * the end of each cheek on the trimmer to the ridge end on the upper header; the jack rafters of both roofs land on
 * them – half of a triangle of roof on each side, a triangular load, its peak at the cheek). Bending (6.1.6), shear
 * (6.1.7), final deflection (7.2). Returns { ridge, valley, Pmid, low, cheek, jacks } – Pmid the point load at the
 * middle of the upper header (N, per load key), low the lower end of a valley rafter on the trimmer (N), cheek the
 * line load of a cheek on its trimmer (N/mm), jacks the line load of the jack rafters of the roof on the header.
 */
export function gableMembers(h, R, d, G, { gD, sD, hD, spD }) {
  const { rules, loads } = h, S = rules.structure, T = S.timber, hr = R.tieInfo.rafter.depth, m = T[clsOf(h, hr)], mD = T[clsOf(h, hD)], sc = loads.serviceClass, sf = loads.safetyClass;
  const qa = lineLoad(S, { g: gD, q: sD, width: 1, safetyClass: sf }), keys = ['uls', 'ulsPermanent', 'G', 'Q'], by = (f) => Object.fromEntries(keys.map((k) => [k, f(qa[k])]));
  const kh = (x) => Math.min(m.kh_max, Math.max(1, (m.kh_ref / x) ** m.kh_exp)), w2 = G.w2, Lr = G.xh0 - G.sb, Lp = Math.hypot(G.xh0 - G.xm, w2);
  const W = by((q) => (q * (G.xh0 - G.xm) * w2) / 2);       // all the load on one valley rafter (N)
  // one member of n plies of 45 × hr: line load w (N/mm, per key) or a triangle of total Wt; the fewest plies that pass
  const member = (name, L, load) => {
    let best = null;
    for (const n of [2, 3, 4]) {
      const bw = 45 * n, Wy = (bw * hr * hr) / 6, EI = (m.E_0_mean * bw * hr ** 3) / 12, checks = [];
      for (const [k, dur, cn] of [['uls', S.snow.duration, 'snow'], ['ulsPermanent', 'permanent', 'permanent']]) {
        const fm = (T.kmod[sc][dur] * kh(hr) * m.f_m_k) / m.gamma_M, fv = (T.kmod[sc][dur] * m.f_v_k) / m.gamma_M, [M, V] = load.MV(k, L);
        checks.push({ check: `${name}: bending (${cn})`, ref: 'EN 1995-1-1 6.1.6', value: M / Wy / fm, limit: 1, u: M / Wy / fm, unit: '' });
        const tau = (1.5 * V) / (T.k_cr * bw * hr);
        checks.push({ check: `${name}: shear (${cn})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' });
      }
      const w = (load.d('G', L) * (1 + T.kdef[sc]) + load.d('Q', L) * (1 + loads.snow.psi2 * T.kdef[sc])) / EI, lim = L / S.deflection.rafter;
      checks.push({ check: `${name}: final deflection`, ref: 'EN 1995-1-1 7.2', value: w, limit: lim, u: w / lim, unit: 'mm' });
      best = { n, depth: hr, L, checks };
      if (checks.every((c) => c.u <= 1)) break;
    }
    return best;
  };
  // the ridge beam: both halves of the dormer roof on it, w2 of roof per mm (uniform: the jacks near the valleys shorten)
  const ridge = member('ridge beam of the dormer', Lr, { MV: (k, L) => [(qa[k] * w2 * L * L) / 8, (qa[k] * w2 * L) / 2], d: (k, L) => (5 * qa[k] * w2 * L ** 4) / 384 });
  // a valley rafter, span in plan: a triangular load W with its peak at the lower end (M 0.128 W L, V 2W / 3)
  const valley = member('valley rafter', Lp, { MV: (k, L) => [0.128 * W[k] * L, (2 * W[k]) / 3], d: (k, L) => 0.01304 * W[k] * L ** 3 });
  valley.L = Math.hypot(Lp, G.zTop - G.zf - G.hd);
  // the end of a dormer rafter in its hanger on the beam, notched to the beam's depth where it is deeper (6.5.2: the
  // notch over the support, kv = 1): shear on what is left
  const cG = Math.cos(Math.atan(G.tG)), hef = Math.min(hD, hr * cG);
  for (const [k, dur, cn] of [['uls', S.snow.duration, 'snow'], ['ulsPermanent', 'permanent', 'permanent']]) {
    const fv = (T.kmod[sc][dur] * mD.f_v_k) / mD.gamma_M, tau = (1.5 * ((qa[k] * spD * w2) / 2) * cG) / (T.k_cr * 45 * hef);
    ridge.checks.push({ check: `dormer rafter end in its hanger, notched to ${Math.round(hef)} mm: shear (${cn})`, ref: 'EN 1995-1-1 6.5.2', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' });
  }
  const jacks = lineLoad(S, { g: loads.gRoof, q: Math.max(loads.snow.s, sD), width: (G.xh0 - G.xm) / 2, safetyClass: sf });
  return { ridge, valley, W, Pmid: by((q) => (q * w2 * Lr) / 2 + (2 * (q * (G.xh0 - G.xm) * w2)) / 2 / 3), low: by((q) => (2 * ((q * (G.xh0 - G.xm) * w2) / 2)) / 3), cheek: by((q) => (q * w2) / 2), jacks };
}


/**
 * The lines of a gable dormer, x from the facade inwards and a along the ridge: the underside zu(a) and top tp(a) of
 * its rafters (through the outer top corner of the top plate of the cheek), the top of the roof zM(x), where the two
 * tops meet – the valley, xv(a) and av(x) on the side of a (left of the middle or right) – and the faces of the ridge beam.
 */
export function gableLines(h, R, geo, d) {
  const C = d.calc, G = C.G, tG = G.tG, am = (d.aL + d.aR) / 2, hr = R.tieInfo.rafter.depth, bw = 45 * C.gab.ridge.n;
  const out = (a) => (a <= am ? a - (d.aL - 47.5) : d.aR + 47.5 - a);          // from the outer face of the cheek
  const zu = (a) => G.zf + out(a) * tG, tp = (a) => zu(a) + G.hd, zM = (x) => geo.zU(G.cOf(x)) + hr / R.ca, z0 = zM(0), tan = R.tan;
  const xv = (a) => (tp(a) - z0) / tan;
  const av = (x, left = true) => { const o = (zM(x) - G.zf - G.hd) / tG; return left ? d.aL - 47.5 + o : d.aR + 47.5 - o; };
  return { G, tG, am, hr, bw, zu, tp, zM, xv, av, aB: [am - bw / 2, am + bw / 2] };
}

/**
 * The parts of a gable dormer after its headers (dormer.js): the ridge beam on its post in the front gable and in a
 * hanger on the upper header, the cheek top plates and studs, the rafter pairs, the valley rafters, the jack rafters
 * of the dormer and of the roof. Returns what roof.js needs (gableShapes).
 */
export function buildGable(h, R, geo, d) {
  const { b, rules } = h, A = R.A, C = d.calc, Lg = gableLines(h, R, geo, d), { G, tG, am, hr, aB, zu, tp, av } = Lg, x = G.cOf, sd = d.sd;
  const HD = rules.framing.house_roof.dormer, ov = HD.overhang_mm, sb = G.sb, hD = C.hD, dur = rules.structure.snow.duration, cG = G.cD;
  const STRUCT = { groups: ['structural'], origin: 'rule:roof.dormer' }, rb = C.gab.ridge;
  const ext = h.walls.find((w) => w.id === d.front), lo = ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0, e0 = d.aL - 47.5 - lo - 50;
  // the ridge beam: its plies from the front overhang to the upper header, on two studs in the front gable
  const zb = tp(aB[0]) - hr;
  for (let j = 0; j < rb.n; j++) A.box('Ridge beam (dormer)', `45x${hr}`, [aB[0] + 45 * j, x(sb - ov), zb], [aB[0] + 45 * (j + 1), x(G.xh0), zb + hr], { ...STRUCT, role: ROLE.upperHeader, element: `roof/dormer/${d.id}/ridge/${j}`, note: `${rb.n} × 45 screwed together; on the post in the front gable, in a joist hanger on the upper header; the dormer rafters hang on it` });
  for (let t = sb + 300; t < G.xh0 - 200; t += 600) A.screw([aB[0], x(t), zb + hr / 2], [1, 0, 0], { through: 45, receive: 45 * (rb.n - 1), penetration: 35, type: 'structural_screw_6', label: 'ridge beam – plies together', pair: true });
  hanger(h, { plies: rb.n, depth: hr, F: (C.gab.Pmid.uls - C.gab.low.uls) / 1000, duration: dur, what: 'ridge beam of a gable dormer on the upper header', pos: A.p(am, x(G.xh0), zb + hr / 2), n: A.d(0, sd, 0), axis: A.d(1, 0, 0), size: [rb.n * 45 + 20, hr - 20, 2], note: `ridge beam of dormer ${d.id} on the upper header` });
  for (const a of [am - 45, am]) {
    A.box('Ridge post (dormer)', '45x95', [a, x(sb), G.zf], [a + 45, x(sb + 95), zb], { ...STRUCT, role: ROLE.cheekStud, element: `roof/dormer/${d.id}/post/${Math.round(a)}`, note: 'two studs in the front gable under the ridge beam, on the top plate of the front wall over the window header' });
    A.screw([a + 22.5, x(sb + 47.5), zb - 40], [0, 0, 1], { through: 40, receive: hr, penetration: 60, type: 'structural_screw_8', label: 'ridge post – ridge beam (toe screws)' });
    A.screw([a + 22.5, x(sb + 47.5), G.zf + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 40, type: 'structural_screw_5', label: 'ridge post – top plate of the front wall (toe screws)' });
  }
  // the cheek top plates and studs on the trimmers (the plate cut where it meets the trimmer)
  const xpe = G.xm - 45 / R.tan, zbt = (t) => h.H + t * R.tan + G.hm;
  for (const [k, ac] of [[0, d.aL], [1, d.aR]]) {
    A.box('Cheek top plate (dormer)', '45x95', [ac - 47.5, x(sb - ov), G.zf - 45], [ac + 47.5, x(xpe), G.zf], { ...STRUCT, role: ROLE.topPlate, element: `roof/dormer/${d.id}/plate/${k}`, note: 'on the cheek studs, its end cut to the slope of the trimmer; the dormer rafters notched over it' });
    const studs = [sb, ...Array.from({ length: Math.max(0, Math.floor((G.xm - sb - 200) / 600)) }, (_, i) => sb + 600 * (i + 1) - 22.5)].filter((s0) => G.zf - 45 - zbt(s0 + 45) > 100);
    for (const s0 of studs) {
      A.part('Cheek stud (dormer)', '45x95', [[ac - 47.5, x(s0), zbt(s0)], [ac - 47.5, x(s0 + 45), zbt(s0 + 45)], [ac - 47.5, x(s0 + 45), G.zf - 45], [ac - 47.5, x(s0), G.zf - 45]], [1, 0, 0], [0, 0, 1], { ...STRUCT, role: ROLE.cheekStud, across: true, element: `roof/dormer/${d.id}/cheek/${k}/${Math.round(s0)}`, length: G.zf - 45 - zbt(s0), note: 'on the trimmer pair, under the top plate of the cheek; its foot cut to the slope' });
      A.screw([ac, x(s0 + 22.5), G.zf], [0, 0, -1], { through: 45, receive: 60, penetration: 60, type: 'structural_screw_6', label: 'cheek top plate – cheek stud' });
      A.screw([ac - 20, x(s0 + 22.5), zbt(s0 + 22.5) + 40], [0.35, 0, -0.94], { through: 40, receive: 90, penetration: 40, type: 'structural_screw_5', label: 'cheek stud – trimmer (toe screws)' });
    }
  }
  // the rafter pairs: a barge pair at the front of the overhang, then from the front wall c/c to the end of the plates;
  // behind them jack rafters from the valley rafter to the ridge beam
  const axis = (k) => [k ? -cG : cG, 0, tG * cG], rafter = (t, k, a0, name, note) => {
    const a1 = aB[k], [p, q] = k ? [a1, a0] : [a0, a1], rn = k ? 1 : 0;
    A.part(name, `45x${hD}`, [[p, x(t), zu(p)], [q, x(t), zu(q)], [q, x(t), zu(q) + G.hd], [p, x(t), zu(p) + G.hd]], [0, -sd, 0], axis(k), { ...STRUCT, role: ROLE.dormerRafter, element: `roof/dormer/${d.id}/${name === 'Dormer rafter' ? 'rafter' : 'jack'}/${Math.round(t)}/${rn}`, length: Math.abs(a1 - a0) / cG, angleA: 90 - d.pitch, angleB: 90 - d.pitch, note });
    hanger(h, { plies: 1, depth: hD, F: C.drR, duration: dur, what: 'dormer rafter on the ridge beam of a gable dormer', pos: A.p(a1, x(t + 22.5), zu(a1) + G.hd / 2), n: A.d(k ? 1 : -1, 0, 0), axis: A.d(0, 1, 0), size: [65, Math.min(hD, hr) - 20, 2], note: `dormer rafter on the ridge beam of dormer ${d.id}` });
  };
  const ts = [sb - ov, sb]; for (let t = sb + C.spD; t + 45 <= xpe; t += C.spD) ts.push(t);
  for (const t of ts) for (const k of [0, 1]) {
    rafter(t, k, k ? 2 * am - e0 : e0, 'Dormer rafter', 'notched over the top plate of the cheek, in a joist hanger on the ridge beam (its end notched to the depth of the beam)');
    // on the outer half of the plate (the rafter notched over it there), and an anchor on its side against uplift
    const ac = k ? d.aR + 30 : d.aL - 30;
    rafterScrew(b, { foot: A.p(ac, x(t + 22.5), Math.min(G.zf, zu(ac))), top: A.p(ac, x(t + 22.5), zu(ac) + G.hd), receive: 45, penetration: 25, type: 'structural_screw_8', label: 'dormer rafter – top plate of the cheek' }, { side: A.d(0, 1, 0), along: A.d(1, 0, 0), gap: Math.max(0, zu(ac) - G.zf), offs: [-7, 7] });
    b.hardware({ id: 'truss_anchor', pos: A.p(k ? d.aR : d.aL, x(t + 46), G.zf + 20), n: A.d(0, -sd, 0), axis: A.d(0, 0, 1), size: [170, 40, 2], label: 'rafter anchor', note: `dormer rafter to the top plate of the cheek of dormer ${d.id} (uplift)` });
  }
  // (the first where the valley rafter has started, clear of the trimmer)
  const jacks = [], vs = valleyLine(Lg, d, 0, C.gab.valley.n), wa = (22.5 * C.gab.valley.n) / Math.max(0.2, Math.abs(vs.dc / vs.Lp)) + 5;
  for (let t = Math.max(ts.at(-1) + C.spD, vs.t0 + 60); t + 45 < vs.t1 - 30; t += C.spD) jacks.push(t);
  for (const t of jacks) for (const k of [0, 1]) {
    const a0 = av(t + 45, !k) + (k ? -wa : wa);
    if (k ? a0 - aB[1] < 60 : aB[0] - a0 < 60) continue;
    rafter(t, k, a0, 'Jack rafter (dormer)', 'from the valley rafter to the ridge beam: its foot cut to the valley, screwed through into it; in a joist hanger on the beam');
    A.screw([a0 + (k ? -40 : 40), x(t + 22.5), zu(a0) + G.hd / 2], [k ? 1 : -1, 0, 0], { through: 45 + Math.abs(av(t + 45, !k) - av(t + 22.5, !k)), receive: 80, penetration: 40, type: 'structural_screw_6', label: 'jack rafter – valley rafter' });
  }
  valleys(h, R, geo, d, Lg);
  return gableShapes(h, R, d, Lg, { ext, lo, e0 });
}

/** The plan line of valley rafter k (0 left, 1 right) of n plies: its ends a0 (at the trimmer) and a1 (at the ridge beam), t, top z. */
export function valleyLine(Lg, d, k, n) {
  const { aB, xv, tp } = Lg, sd = d.sd, s1 = k ? -1 : 1;
  let a0 = k ? d.aR - 45 : d.aL + 45, a1 = aB[k];
  for (let i = 0; i < 3; i++) {
    const da = a1 - a0, dt = xv(a1) - xv(a0), Lp = Math.hypot(da, dt), w = 22.5 * n * Math.abs(dt / Lp) + 2;
    a0 = (k ? d.aR - 45 : d.aL + 45) + s1 * w; a1 = aB[k] - s1 * w;
  }
  // (and its upper corners in front of the upper header)
  const sl = (xv(a1) - xv(a0)) / (a1 - a0), u0 = Math.abs(a1 - a0) / Math.hypot(a1 - a0, xv(a1) - xv(a0)), tMax = Lg.G.xh0 - 22.5 * n * u0 - 2;
  if (xv(a1) > tMax) a1 -= (xv(a1) - tMax) / sl;
  const t0 = xv(a0), t1 = xv(a1), da = a1 - a0, Lp = Math.hypot(da, t1 - t0);
  return { a0, a1, t0, t1, z0: tp(a0), z1: tp(a1), da, dc: (t1 - t0) * -sd, Lp };
}

/**
 * The valley rafters (plies of 45 × rafter depth, their top in the line where the two roofs meet; the lower end in a
 * hanger on the inner ply of the trimmer, the upper end in a skewed hanger on the ridge beam) and the jack rafters of the
 * roof beside them, from the valley rafter up to the upper header (in the places of the rafters cut for the dormer).
 */
function valleys(h, R, geo, d, Lg) {
  const A = R.A, C = d.calc, { G, am, hr, xv } = Lg, x = G.cOf, sd = d.sd, vl = C.gab.valley, dur = h.rules.structure.snow.duration;
  const STRUCT = { groups: ['structural'], origin: 'rule:roof.dormer' }, info = R.tieInfo, fl = info.fl;
  for (const k of [0, 1]) {
    // its ends clear of the trimmer and of the ridge beam by half its width, measured along a
    const g = valleyLine(Lg, d, k, vl.n), { a0, a1, t0, t1, z0, z1, dc, da, Lp } = g, L3 = Math.hypot(Lp, z1 - z0), hv = (hr * L3) / Lp;
    const nr = [-dc / Lp, da / Lp, 0], dir = [da, dc, z1 - z0];
    for (let j = 0; j < vl.n; j++) {
      const off = 45 * (j - vl.n / 2), P = (a, t, z) => [a + nr[0] * off, x(t) + nr[1] * off, z];
      A.part('Valley rafter (dormer)', `45x${hr}`, [P(a0, t0, z0 - hv), P(a1, t1, z1 - hv), P(a1, t1, z1), P(a0, t0, z0)], nr, dir, { ...STRUCT, role: ROLE.trimmer, element: `roof/dormer/${d.id}/valley/${k}/${j}`, length: L3, note: `${vl.n} × 45 screwed together, its top in the valley; in a joist hanger on the trimmer and a skewed hanger on the ridge beam` });
    }
    // a screw from the corner of each end that touches the trimmer or the beam (the ends are cut to them)
    const ua = da / Lp, ut = (g.t1 - g.t0) / Lp, na = -ut, nt = ua, end = (a, t, z, mv, dirA, what) => {
      const sg = Math.sign(na * dirA) || 1, ca = a + sg * 22.5 * (vl.n - 0.5) * na, ct = t + sg * 22.5 * (vl.n - 0.5) * nt;
      A.screw([ca + mv * 30 * ua, x(ct + mv * 30 * ut), z - hv / 2], [dirA, 0, 0], { through: 45, receive: 90, penetration: 50, type: 'structural_screw_6', label: `valley rafter – ${what} (with the hanger)` });
    };
    end(a0, t0, z0, 1, k ? 1 : -1, 'trimmer'); end(a1, t1, z1, -1, k ? -1 : 1, 'ridge beam');
    hanger(h, { plies: vl.n, depth: hr, F: C.gab.low.uls / 1000, duration: dur, what: 'valley rafter of a gable dormer on the trimmer', pos: A.p(a0, x(t0), z0 - hv / 2), n: A.d(k ? -1 : 1, 0, 0), axis: A.d(0, 1, 0), size: [45 * vl.n + 20, hr - 20, 2], note: `valley rafter of dormer ${d.id} on the trimmer` });
    hanger(h, { plies: vl.n, depth: hr, F: C.gab.low.uls / 2000, duration: dur, what: 'valley rafter of a gable dormer on the ridge beam (skewed hanger)', pos: A.p(a1, x(t1), z1 - hv / 2), n: A.d(k ? 1 : -1, 0, 0), axis: A.d(0, 1, 0), size: [45 * vl.n + 20, hr - 20, 2], note: `valley rafter of dormer ${d.id} on the ridge beam, a skewed hanger` });
  }
  // the jack rafters of the roof: in the opening between the trimmers, where the roof runs on above the valley
  const xs = (fl.xs ?? positions(fl, info.group)).map((a) => R.F.ac(fl.F.xy(a, 0))[0]).filter((a) => a >= d.aL + 45 - 0.5 && a + 45 <= d.aR - 45 + 0.5);
  const zU = (t) => geo.zU(x(t)), up = (t) => zU(t) + hr / R.ca, th = G.xh0;
  const half = (k) => { const g = valleyLine(Lg, d, k, vl.n); return (22.5 * vl.n) / Math.max(0.2, Math.abs(g.da / g.Lp)) + 5; };
  for (const a of xs) {
    const left = a + 22.5 < am, tf = (left ? xv(a + 45) : xv(a)) + half(left ? 0 : 1);
    if (tf > th - 100) continue;
    A.part('Jack rafter (roof, dormer)', `45x${hr}`, [[a, x(tf), zU(tf)], [a, x(th), zU(th)], [a, x(th), up(th)], [a, x(tf), up(tf)]], [1, 0, 0], [0, -sd * R.ca, R.tan * R.ca], { ...STRUCT, role: ROLE.shortRafter, element: `roof/dormer/${d.id}/roofjack/${Math.round(a)}`, length: (th - tf) / R.ca, note: 'from the valley rafter up to the upper header: its foot cut to the valley and screwed into it, in a joist hanger on the header' });
    hanger(h, { plies: 1, depth: hr, F: C.pair.V, duration: dur, what: 'jack rafter of the roof on the upper header of a gable dormer', pos: A.p(a + 22.5, x(th), zU(th) + hr / R.ca / 2), n: A.d(0, -sd, 0), axis: A.d(1, 0, 0), size: [65, hr - 20, 2], note: `jack rafter beside the valley of dormer ${d.id}` });
    A.screw([a + 22.5, x(tf + 40), zU(tf + 40) + hr / R.ca / 2], [0, sd, 0], { through: 40, receive: 90, penetration: 60, type: 'structural_screw_6', label: 'jack rafter – valley rafter' });
  }
}

/**
 * The shapes and quantities of a gable dormer: its two roof planes (boarding and the covering of the main roof) up to
 * the valleys, the gable and the cheeks clad, the ceiling under its rafters; ridge, valley flashings, barge boards.
 * Returns what roof.js leaves out of the roof (the hole up to the ridge end, the roof beside the valleys put back).
 */
function gableShapes(h, R, d, Lg, { ext, lo, e0 }) {
  const { b, rules, project } = h, A = R.A, C = d.calc, { G, tG, am, zu, tp, xv, zM } = Lg, x = G.cOf, sd = d.sd, ov = rules.framing.house_roof.dormer.overhang_mm, sb = G.sb;
  const kind = project.building.roof.covering, cov = R.HR.coverings[kind], bt = Number(String(cov.boarding).split('x')[0]) || 0, build = bt + cov.counter_batten + cov.batten + cov.tile_mm;
  const e1 = 2 * am - e0, f = sb - ov, cG = G.cD;
  // the two planes, each from its eaves (the rafter tails) to the ridge, from the front of the overhang to the valley
  let m2 = 0;
  for (const k of [0, 1]) {
    const ae = k ? e1 : e0, n = norm(A.d(k ? tG * cG : -tG * cG, 0, cG));
    const plane = (off) => [[ae, f], [am, f], [am, G.xh0], [ae, xv(ae)]].map(([a, t]) => A.p(a, x(t), tp(a) + off / cG));   // both planes up to the ridge line at every layer
    const area = ((Math.abs(am - ae) / cG) * ((G.xh0 - f) + (xv(ae) - f))) / 2 / 1e6;
    b.shape({ name: 'Dormer roof boarding (råspont)', role: ROLE.roofBoarding, poly: plane(0), n, axis: A.d(0, 1, 0), t: bt, colour: '#e3c590', layer: 'roof' });
    b.shape({ name: `Dormer roof: ${kind.replace(/_/g, ' ')}`, role: ROLE.dormerCovering, poly: plane(bt), n, axis: A.d(0, 1, 0), t: build - bt, colour: cov.colour, layer: 'roof', kg: area * rules.structure.dead_loads.roof[kind] * 100 });
    m2 += area;
  }
  // its ridge closed like the main one: the caps of the covering, on the ridge line of the dormer
  const T = turnR(h, R), ends = [x(f), x(G.xh0)].sort((p, q) => p - q);
  ridgeCaps(h, { ...T, cov, build, tan: tG, ca: cG }, { a0: ends[0], a1: ends[1], c: am, z: tp(am) }, bt);
  // the gable over the front wall and the cheeks, clad on the outside of the framing
  const face = A.d(0, sd, 0), out = (a, z) => A.p(a, x(sb - lo), z), ga = [d.aL - 47.5 - lo, d.aR + 47.5 + lo];
  cladShape(b, { name: 'Gable cladding (dormer)', role: ROLE.cladding, poly: [out(ga[0], G.zf), out(ga[1], G.zf), out(am, zu(am))], n: face, axis: R.F.along, t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, face);
  const gable = (((ga[1] - ga[0]) / 2) * (zu(am) - G.zf)) / 1e6;
  let cheek = 0;
  const zbt = (t) => h.H + t * R.tan + G.hm;
  for (const [ac, dir] of [[d.aL, -1], [d.aR, 1]]) {
    const q = [[sb, zbt(sb)], [G.xm, G.zf], [sb, G.zf]];
    cladShape(b, { name: 'Cheek cladding (dormer)', role: ROLE.cladding, poly: q.map(([t, z]) => A.p(ac + dir * 47.5 + (dir < 0 ? -lo : 0), x(t), z)), n: R.F.along, axis: [0, 0, 1], t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, A.d(dir, 0, 0));
    cheek += Math.abs(((G.xm - sb) * (G.zf - zbt(sb))) / 2) / 1e6;
  }
  // a front dormer: the facade under the front wall (the floor zone); the corner boards up to the eaves of the dormer
  const flr = R.tieInfo.fl, zr = h.H + (sb - lo) * R.tan + G.hm + R.build, box = (u, v, z0, z1) => [[u, z0], [v, z0], [v, z1], [u, z1]].map(([a, z]) => out(a, z));
  if (!sb) cladShape(b, { name: 'Cladding over the floor zone (dormer)', role: ROLE.cladding, poly: box(d.aL + 50, d.aR - 50, flr.z0, flr.zTop), n: face, axis: R.F.along, t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, face);
  for (const ac of [d.aL, d.aR]) b.shape({ name: 'Corner board (dormer)', role: ROLE.cornerBoard, poly: box(ac === d.aL ? ac - 47.5 - lo : ac - 50, ac === d.aL ? ac + 50 : ac + 47.5 + lo, sb ? zr + 50 : flr.z0, G.zf), n: face, axis: R.F.along, t: Math.max(1, lo), colour: '#f1ede4', layer: 'cladding' });
  // the ceiling under the dormer rafters (battens 28, plasterboard 13): on both slopes from the front wall to the valley
  const x0 = sb + d.extDepth;
  let ceil = 0;
  for (const k of [0, 1]) {
    const ac = k ? d.aR - 48 : d.aL + 48, n = norm(A.d(k ? tG * cG : -tG * cG, 0, cG));
    b.shape({ name: 'Ceiling under the dormer rafters: plasterboard on battens', role: ROLE.ceiling, poly: [[ac, x0], [am, x0], [am, G.xh0], [ac, Math.max(x0, xv(ac))]].map(([a, t]) => A.p(a, x(t), zu(a) - 41)), n, axis: A.d(0, 1, 0), t: 13, colour: '#f2f2ee', layer: 'sheets' });
    ceil += ((Math.abs(am - ac) / cG) * ((G.xh0 - x0) + Math.max(0, xv(ac) - x0))) / 2 / 1e6;
  }
  // the lengths: ridge (with the overhang), the two valleys (their top line), the eaves of the two slopes
  const ridge = (G.xh0 - f) / 1000, valley = Math.hypot(Math.hypot(am - d.aL, G.xh0 - xv(d.aL)), tp(am) - tp(d.aL)) / 1000, eaves = 2 * (xv(e0) - f) / 1000;
  const t = m2.toFixed(1), cl = (cheek + gable).toFixed(1), id = d.id;
  b.quantity('roof_boarding_23', m2, `dormer ${id} roof ${t} m²`);
  b.item('roof_underlay', underlay(h.rules.framing.underlay, [false, true].map((to) => ({ m2: m2 / 2, up: (am - e0) / cG, to }))).rolls, `dormer ${id}: ${t} m² + overlap`);
  if (cov.counter_batten) b.quantity('counter_batten_25', m2 / 0.6, `dormer ${id}, over each rafter`);
  if (cov.batten) b.quantity('tile_batten_38', m2 / (cov.batten_spacing_mm / 1000), `dormer ${id}, c/c ${cov.batten_spacing_mm}`);
  if (kind === 'concrete_tiles') { b.quantity('concrete_tile', m2, `dormer ${id} roof ${t} m²`); b.quantity('ridge_tile', ridge, `dormer ${id}: its ridge`); }
  if (kind === 'sheet_metal') { b.quantity('roof_sheet', m2, `dormer ${id} roof ${t} m²`); b.quantity('ridge_cap', ridge, `dormer ${id}: its ridge`); }
  b.quantity('valley_flashing', 2 * valley, `dormer ${id}: the two valleys, on a valley board in the boarding (ränndal), laps of 150 mm`);
  b.quantity('fascia_board', (2 * (am - e0) / cG + eaves * 1000) / 1000, `dormer ${id}: barge boards on the gable, fascia along both eaves`);
  b.quantity('abutment_flashing', (2 * (G.xm - sb) / R.ca + (sb ? e1 - e0 : 0)) / 1000, `dormer ${id}: along both cheeks on the roof${sb ? ', the apron (*nockplåt*) under the front wall' : ''}`);
  const clad = ext?.layers.find((l) => l.kind === 'cladding');
  if (clad) b.quantity(`cladding_panel_${clad.board}`, cheek + gable, `dormer ${id}: cheeks and gable ${cl} m²`);
  b.quantity(windBarrier(project).id, cheek + gable, `dormer ${id}: cheeks and gable`);
  b.quantity('batten_28x70', ((cheek + gable) / 0.6) * 1.1, `dormer ${id}: cavity battens on the cheeks and the gable c/c 600`);
  if (b.cat.material('mineral_wool_95')) b.quantity('mineral_wool_95', (cheek + gable) * 0.9, `dormer ${id}: between the cheek and gable studs`);
  b.quantity('gypsum_13', cheek, `dormer ${id}: inside of the cheeks`);
  b.infoLine(`Dormer ${id}`, `gable dormer${sb ? ` set back ${sb} mm from the facade` : ''}, ${kind.replace(/_/g, ' ')} ${d.pitch}°, ${Math.round(d.aR - d.aL)} mm between the cheeks, window ${d.win.width} × ${d.win.height}; dormer rafters 45 × ${C.hD} c/c ${Math.round(C.spD)} on a ridge beam ${C.gab.ridge.n} × 45 × ${C.gab.ridge.depth}, valley rafters ${C.gab.valley.n} × 45 × ${C.gab.valley.depth}, upper header ${C.hdr.pack.text}, trimmers 2 × 45 × ${R.tieInfo.rafter.depth} on doubled joists`);
  // the roof beside the valleys, between the cheek and the ridge end, is put back by roof.js (tri, on the roof plane)
  const zt = (a) => (tp(a) - zM(0)) / R.tan, a0 = d.aL - 47.5, a1 = d.aR + 47.5;
  return { sd, a0, a1, x1: G.xh0, ...(sb ? { x0: sb - lo } : {}), tri: [[[a0, zt(a0)], [a0, G.xh0], [am, G.xh0]], [[a1, zt(a1)], [am, G.xh0], [a1, G.xh0]]], area: m2, ceiling: ceil,
    removed: ((d.aR - d.aL) * ((G.xm + G.xh0) / 2 - x0)) / R.ca / 1e6, cheek: cheek + gable, width: e1 - e0,
    eaves: { sd, u: e0, v: e1, c: x(f), z: G.zf, tan: 0, build, reach: G.xh0 - f, covering: kind, dormer: id, onRoof: true, length: eaves * 1000 } };
}
