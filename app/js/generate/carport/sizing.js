// The members of a carport by calculation: the rafters, then posts, beams and knee braces together with the number of posts, the
// cheapest set that passes every check – snow, wind down and up on an open canopy (structure/canopy.js), the horizontal
// force through the knee braces to the feet, the joints, the post bases and the piers. docs/carport.md.
import { struct } from '../common.js';
import { peakPressure, withWind } from '../../structure/loads.js';
import { sizeMember } from '../../structure/members.js';
import { beamColumn } from '../../structure/timber.js';
import { lateral } from '../../structure/notch.js';
import { canopyCoefficients, canopyDrag, kneeModel, rafterCoefficient, rowShare } from '../../structure/canopy.js';
import { row, geometry, crossBrace, longBrace, bracesFit, longPosts } from './geometry.js';
import { boltsOf, braceCls, braceChecks, jointChecks, pierChecks } from './joints.js';

const parse = (s) => s.split('x').map(Number);
const glued = (cat, w, h) => ({ kind: 'glulam', width: w, depth: h, section: `${w}x${h}`, groups: ['glulam'], cls: cat.glulamClass() });

/** The design situations: factors on the permanent load, the snow, the wind (down +, up −) and the horizontal wind. */
export function situations(c) {
  const { S, loads } = c, C = S.combination, gd = S.safety.gamma_d[loads.safetyClass], q = gd * C.q, W = S.wind.psi0, s0 = loads.snow.psi0, d = S.wind.duration;
  return [   // the ones that decide most often first
    { name: 'wind leading, snow', G: gd * C.g_610b, s: q * s0, down: q, up: 0, H: q, duration: d },
    { name: 'wind uplift', G: 0.9, s: 0, down: 0, up: q, H: q, duration: d },
    { name: 'snow leading, wind', G: gd * C.g_610b, s: q, down: q * W, up: 0, H: q * W, duration: d },
    { name: 'snow', G: gd * C.g_610b, s: q, down: 0, up: 0, H: 0, duration: S.snow.duration },
    { name: 'permanent', G: gd * C.g_610a, s: 0, down: 0, up: 0, H: 0, duration: 'permanent' },
  ];
}

/** One rafter between the rows by structure/members.js, with the wind pressing on it and lifting it. */
function rafterCheck(c, r, g) {
  const { S, cat, loads } = c, { ca } = g, c2 = ca * ca, L = (g.rows[1].xc - g.rows[0].xc) / ca, sp = c.spacingOf(g), k = S.timber.kmod[2], C = S.combination, gd = S.safety.gamma_d[loads.safetyClass];
  const G = loads.g, s = loads.snow.s, W = S.wind, down = loads.qp * worst(c, g, 'down', sp), up = loads.qp * worst(c, g, 'up', sp);
  const base = Math.max(C.g_610a * G, C.g_610b * G + C.q * s) * c2, both = Math.max((C.g_610b * G + C.q * loads.snow.psi0 * s) * c2 + C.q * down, (C.g_610b * G + C.q * s) * c2 + C.q * W.psi0 * down);
  return sizeMember({ S, cat, candidates: [r], L, load: { g: G * c2, q: s * c2, width: sp }, snow: loads.snow, serviceClass: 2, safetyClass: loads.safetyClass, limit: S.deflection.rafter, bearing: (g.w * 45) / r.width, support: 'the seat block on the beam',
    extra: (m, load, res) => {
      const m0 = S.timber[m.cls], net = Math.max(0, (gd * C.q * up - 0.9 * G * c2) * sp) / 1000, Z = (m.width * m.depth ** 2) / 6, kh = Math.min(m0.kh_max, Math.max(1, (m0.kh_ref / m.depth) ** m0.kh_exp));
      const f = (lateral(m0, { b: m.width, h: m.depth, held: L }) * kh * k[W.duration] * m0.f_m_k) / m0.gamma_M, over = (g.roof.length - L) / 2;
      return [...withWind(res.checks, ((both / base) * k[W.duration]) / k[S.snow.duration]).map((x) => ({ ...x, ref: 'EN 1990 6.10b, EN 1991-1-4 7.3' })),
        row('wind uplift: bending with the underside not held sideways', 'EN 1991-1-4 7.3, EN 1995-1-1 6.3.3', (net * L * L) / 8 / Z, f),
        row('wind uplift at the beam against the rafter anchors', 'EN 1991-1-4 7.3 (rules anchors.truss_anchor_uplift)', (net * (L + 2 * over)) / 2000, 2 * S.anchors.truss_anchor_uplift, 'kN')];
    } });
}

/** The largest mean coefficient on a rafter, on the full spacing (the rafters along the edges carry less roof). */
const worst = (c, g, way, sp) => Math.max(...g.rafters.map((r) => (Math.abs(rafterCoefficient(c.S, c.coef[way], { y0: r.from, y1: r.to, depth: g.roof.depth })) * (r.to - r.from)) / sp));

/** Loads of a trial, characteristic: the horizontal wind both ways and the share of a row in the vertical wind. */
export function loadsOf(c, g) {
  const { S, loads, coef } = c, h = (g.rows[0].zPost + g.rows[1].zPost) / 2 - g.foot, m2 = 2 * g.n * h * 1e-6;
  const build = c.cov.build, drag = canopyDrag(S, { qp: loads.qp, pitch: g.pitch, c: coef, ...g.roof, edge: g.hr + build, beam: g.hb, members: { across: m2 * g.d, along: m2 * g.w } });
  const from = g.ov / g.ca, share = rowShare(S, { s1: from + g.w / 2 / g.ca, s2: g.roof.length - from - g.w / 2 / g.ca, d: g.roof.length });
  const self = ((g.w * g.hb * 1e-6 * c.cat.density('glulam') * 9.81) / 1000) * (g.yE[1] - g.yE[0]) * 1e-3;
  const rafters = (g.rafters.length * g.roof.length * g.tr * g.hr * 1e-9 * c.cat.density(c.rafter.groups[0]) * 9.81) / 1000 / ((g.roof.length * g.ca * g.roof.depth) / 1e6);   // kN/m² of plan
  return { drag, share, self, rafters, area: (g.roof.length * g.roof.depth) / 1e6 };
}

/** The frames of a trial in one situation: along both rows and across at every post, with the lateral load in one direction. */
function solveAll(c, g, F, x, dir, sign) {
  const { S, loads } = c, K = S.canopy, plan = (g.roof.length * g.ca * g.roof.depth) / 1e6, wind = (x.down * c.coef.down.cf + x.up * c.coef.up.cf) * loads.qp * F.area;
  // the weight of the rafters counts where it presses, not where it would hold the roof down (0.9 G: the covering alone)
  const gRoof = loads.g + (x.up ? 0 : F.rafters);
  const vertical = x.G * (gRoof * plan + 2 * F.self) + x.s * loads.snow.s * plan, lean = K.min_horizontal * Math.abs(vertical + wind);
  const H = (/** @type {string} */ d) => (d === dir ? sign : 1) * ((d === dir ? x.H * F.drag[d] : 0) + lean);
  const glE = S.timber[c.gl].E_0_mean, slip = c.slip(g.brace), brace = { E: S.timber[braceCls(c, g.brace)].E_0_mean, A: parse(g.brace.section).reduce((p, q) => p * q), slip };
  const section = (b, h, E = glE) => ({ E, A: b * h, I: (b * h ** 3) / 12 }), qRow = (vertical / 2 + wind * F.share) / (g.roof.depth / 1000);
  // a frame is solved once; other rafters, or another number of them, leave it as it is
  const model = (/** @type {string} */ key, /** @type {() => any} */ make) => { c.models ??= new Map(); let m = c.models.get(key); if (!m) c.models.set(key, m = kneeModel(make())); return m; }, size = `${g.w}/${g.d}/${g.hb}/${g.brace.d}`;
  const along = g.rows.map((r, k) => {
    const b = longPosts(g).map((i) => ({ ...longBrace(g, r, i), post: i }));
    return { b, r: model(`along ${k}/${size}/${g.n}/${b[0].a}`, () => ({ posts: g.ys.map((y) => ({ x: y, foot: g.foot, joint: r.zTop - g.hb / 2, top: r.zTop - g.hb / 2 })), ends: g.yE, braces: b.map(({ dir: e, post }) => ({ post, dir: /** @type {1 | -1} */ (e) })), a: b[0].a, beam: section(g.w, g.hb), post: section(g.w, g.d), brace }))({ q: qRow, H: H('along') / 2 }) };
  });
  const rE = c.S.timber[c.rafter.cls].E_0_mean, span = g.rows[1].xc - g.rows[0].xc, across = g.frames.map((f) => {
    const mineR = g.rafters.filter((r) => r.frame === f.i), own = { from: mineR[0].from, to: mineR.at(-1).to }, b = own.to - own.from, two = mineR.length, cp = (way) => rafterCoefficient(S, c.coef[way], { y0: own.from, y1: own.to, depth: g.roof.depth });
    const q = ((x.G * gRoof + x.s * loads.snow.s) + (x.down * cp('down') + x.up * cp('up')) * loads.qp) * b * 1e-3, mine = (q * span) / 2000;
    const P = along.map(({ r }) => r.posts[f.i].hold - mine), share = Math.max(1 / g.n, (g.ys[1] - g.ys[0]) * (f.i && f.i < g.n - 1 ? 1 : 0.5) / (g.ys.at(-1) - g.ys[0]));
    return { P, r: model(`across ${size}/${g.a}/${two}/${c.rafter.section}`, () => ({ posts: g.rows.map((r) => ({ x: r.xc, foot: g.foot, joint: r.zPost, top: g.axis(r.xc) })), ends: [-g.X - g.ov, g.X + g.ov], slope: g.tan, braces: [{ post: 0, dir: 1 }, { post: 1, dir: -1 }], a: g.a, beam: section(g.tr * two, g.hr, rE), post: section(g.d, g.w), brace: { ...brace, A: brace.A * two, slip: brace.slip * two } }))({ q, H: H('across') * share, P }) };
  });
  return { along, across, H: H(dir) };
}

/** The checks of the posts, the beams and the rafters of the frames in one solved situation. */
function memberChecks(c, g, x, A, out) {
  const { S } = c, T = S.timber, gl = T[c.gl], say = x.name, kb = S.canopy.buckling, km = (sc) => T.kmod[sc][x.duration];
  const put = (k, r) => { const o = out[k]?.get(r.check.replace(/ \([^)]*\)$/, '')); if (!o || r.u > o.u) (out[k] ??= new Map()).set(r.check.replace(/ \([^)]*\)$/, ''), r); };
  A.across.forEach((f, i) => f.r.posts.forEach((p, k) => {
    const a = A.along[k].r.posts[i], N = Math.max(p.N, a.N), top = g.rows[k].zPost - g.foot, s1 = crossBrace(g, g.rows[k]).low[1] - g.foot, L = kb[0] * s1 + kb[1] * (top - s1);
    const My = beamColumn(S, { cls: c.gl, b: g.d, h: g.w, L, N: N >= 0 ? N : 0, M: p.M, serviceClass: 3, duration: x.duration }), Mz = (a.M * 1e6) / ((g.w * g.d ** 2) / 6) / ((km(3) * gl.f_m_k) / gl.gamma_M);
    const pull = N < 0 ? (-N * 1000) / (g.w * g.d) / ((km(3) * gl.f_t_0_k) / gl.gamma_M) : 0;
    put('post', row(`compression with buckling and bending both ways (${say})`, 'EN 1995-1-1 6.3.2 (6.23), buckling length 2·s1 + 0.7·s2', My.u + Mz + pull, 1));
    jointChecks(c, g, x, { p, a, P: f.P[k] }, put);
  }));
  for (const { r } of A.across) {
    const m = T[c.rafter.cls], b = r.beam, u = beamColumn(S, { cls: c.rafter.cls, b: g.tr * (g.double ? 2 : 1), h: g.hr, L: g.rows[1].xc - g.rows[0].xc, N: -b.N, M: b.M, serviceClass: 2, duration: x.duration });
    const kc = x.up ? lateral(m, { b: g.tr, h: g.hr, held: g.rows[1].xc - g.rows[0].xc - 2 * g.a }) : 1;    // lifted: held by the braces only
    put('frameRafter', row(`rafter in the frame: bending and axial force (${say})`, u.ref, u.u / kc, 1));
  }
  for (const { r } of A.along) {
    const b = r.beam, kc = x.up ? lateral(gl, { b: g.w, h: g.hb, held: g.ys[1] - g.ys[0] }) : 1, u = beamColumn(S, { cls: c.gl, b: g.w, h: g.hb, L: g.ys[1] - g.ys[0], N: -b.N, M: b.M, serviceClass: 2, duration: x.duration });
    put('beam', row(`bending and axial force (${say})`, u.ref, u.u / kc, 1));
    put('beam', row(`shear (${say})`, 'EN 1995-1-1 6.1.7', (1500 * b.V) / (T.k_cr * g.w * g.hb), (km(2) * gl.f_v_k) / gl.gamma_M, 'N/mm²'));
    put('beam', row(`bearing on the posts (${say})`, 'EN 1995-1-1 6.1.5', (1000 * b.R) / (g.w * (g.d + 2 * T.bearing_extra_mm)), (T.k_c_90.discrete.glulam * km(2) * gl.f_c_90_k) / gl.gamma_M, 'N/mm²'));
  }
  braceChecks(c, g, x, A, put);
  out.sway = Math.max(out.sway ?? 0, ...A.across.map((f) => f.r.sway), ...A.along.map((f) => f.r.sway));
}

/** A quick look before the frames are solved: the wind alone, by the lever arms of the frame, far too much for the bolts of its braces. */
function hopeless(c, g, F) {
  const x = c.situations[0], h = g.rows.map((r) => g.axis(r.xc) - g.foot), share = g.n > 2 ? 1 / (g.n - 1) : 0.5, H = x.H * F.drag.across * share;
  return (0.85 * Math.SQRT2 * H * (h[0] + h[1])) / 4 / g.a / (g.double ? 2 : 1) > boltsOf(c, g.brace, c.rafter.cls, g.tr, 45 + g.pitch, x.duration);
}

/** The foot of one post in a situation: the force along the post and the one sideways act on the post base together. */
function baseChecks(base, x, p, a, feet, out) {
  const m = (out.base ??= new Map()), put = (r) => { const key = r.check.replace(/ \([^)]*\)$/, ''), o = m.get(key); if (!o || r.u > o.u) m.set(key, r); };
  const down = Math.max(0, p.N, a.N), up = Math.max(0, -p.N, -a.N), H = Math.hypot(p.H, a.H), ref = 'rules canopy.post_base';
  feet.down = Math.max(feet.down, down); feet.up = Math.max(feet.up, up); feet.H = Math.max(feet.H, H);
  put(row(`compression (${x.name})`, ref, down, base.down_kN, 'kN')); put(row(`uplift (${x.name})`, ref, up, base.uplift_kN, 'kN')); put(row(`sideways (${x.name})`, ref, H, base.lateral_kN, 'kN'));
  const u = Math.max(up / base.uplift_kN, down / base.down_kN) + H / base.lateral_kN;
  if (!feet.side || H > feet.side.H) feet.side = { H, up, down };
  if (up > 0) feet.both = !feet.both || u > feet.both.u ? { u, up, H } : feet.both;
  put(row(`along the post and sideways at the same time: the shares added (${x.name})`, ref, u, 1));
}

/**
 * Every check of one trial. quick: stop at the first situation in which something goes over this share of its capacity (0: work out everything);
 * then `over` says how far each kind of check went. @returns {any} { ok, g, checks: { post, beam, … }, pad, sway }
 */
export function assess(c, t, quick = 0) {
  c.rafter = t.rafter;
  const g = geometry(c, t);
  if (!bracesFit(g, c.S.canopy.post_bracket[g.w])) return { ok: false, g, clash: true };
  const F = loadsOf(c, g), out = {}, feet = { down: 0, up: 0, H: 0 }, base = c.S.canopy.post_base[g.w], goal = c.S.canopy.target, safe = c.S.canopy.target_base;
  if (quick && hopeless(c, g, F)) return { ok: false, u: 9, g, t };
  for (const x of c.situations) for (const dir of x.H ? ['across', 'along'] : ['across']) for (const sign of [1, -1]) {
    const A = solveAll(c, g, F, x, dir, sign);
    memberChecks(c, g, x, A, out);
    A.across.forEach((f, i) => f.r.posts.forEach((p, k) => baseChecks(base, x, p, A.along[k].r.posts[i], feet, out)));
    if (!quick) continue;
    const over = Object.fromEntries(Object.entries(out).filter(([, m]) => m instanceof Map).map(([k, m]) => [k, Math.max(...[...m.values()].map((r) => r.u))])), u = Math.max(...Object.values(over));
    if (u > quick || (quick < 1 && over.base > safe)) return { ok: false, u, g, t, over };
  }
  // deflection of the beam: the frame along the row under the lasting and the full snow load, with creep
  const kdef = c.S.timber.kdef[2], sn = c.loads.snow, A = solveAll(c, g, F, { G: 1 + kdef, s: 1 + sn.psi2 * kdef, down: 0, up: 0, H: 0 }, '', 1), span = g.ys[1] - g.ys[0];
  out.beam.set('d', row('final deflection', 'EN 1995-1-1 7.2', Math.max(...A.along.map((f) => f.r.beam.w)), span / c.S.deflection.rafter, 'mm'));
  const pier = pierChecks(c, g, feet), checks = /** @type {Record<string, any[]>} */ ({ ...Object.fromEntries(Object.entries(out).filter(([k]) => k !== 'sway').map(([k, m]) => [k, [...m.values()]])), pier: pier.checks });
  const all = Object.values(checks).flat(), top = all.reduce((p, q) => (q.u > p.u ? q : p));
  return { ok: top.u <= goal && checks.base.every((q) => q.u <= safe), u: top.u, top, g, t, checks, feet, pier, drag: F.drag, share: F.share, sway: out.sway };
}

/** So far over a capacity that a small change elsewhere does not help. */
const FAR = 1.25;

/** The price of a trial, to compare them (catalogue prices per metre; a pier with its shoe and digging: rules pier_price). */
function cost(c, t) {
  const p = (s) => c.cat.pricePerM('glulam', s) / 1000, D = c.project.building.depth + 2 * c.project.building.roof.overhang;
  return t.n * 2 * (p(`${t.w}x${t.d}`) * c.project.building.clearHeight + c.rules.framing.carport.pier_price) + 2 * D * p(`${t.w}x${t.hb}`) + t.a / 100 + (t.double ? 2 * t.n * 150 : 0) + t.brace.d;
}

/**
 * The cheapest set that passes. The rafters first (the widest spacing, the smallest section); one that passes between the
 * beams but not in the frames gives way to the next. @param {any} c @returns {any} the result of assess() with the rafter's own check r
 */
export function sizeCarport(c) {
  const { rules, cat, project, S } = c, K = rules.framing.carport, B = project.building, asked = B.posts ? [B.posts] : K.post_counts, tried = { rafter: null, near: null };
  const glulam = new Set(cat.sections(['glulam'])), posts = K.post_sections.map(parse);
  const sets = asked.flatMap((n) => posts.flatMap(([w, d]) => K.beam_depths.filter((hb) => glulam.has(`${w}x${hb}`)).flatMap((hb) => K.brace_reach_mm.flatMap((a) => S.canopy.braces.flatMap((brace) => (w / 2 >= brace.end_mm * Math.SQRT1_2 ? [false, true] : [false]).map((double) => ({ n, w, d, hb, a, brace, double }))))))).map((t) => ({ ...t, cost: cost(c, t) })).sort((p, q) => p.cost - q.cost);
  const need = (B.length + 2 * B.roof.overhang) / Math.cos((B.roof.pitch * Math.PI) / 180), fits = (r, group) => need + r.depth * Math.tan((B.roof.pitch * Math.PI) / 180) <= cat.maxLengthOf(group, r.section) - 2 * cat.endTrim - cat.kerf;
  const rafters = K.rafters.map(([s, group]) => { const [w, h] = parse(s), r = group === 'glulam' ? glued(cat, w, h) : { ...struct(h), groups: [group], cls: cat.calcClass(s, [group]) }; return { r, group }; }).filter((x) => fits(x.r, x.group)).map((x) => x.r);
  if (!rafters.length) return { fail: 'length', need };
  // far too much for one kind of check: left out are the sets that differ only in what hardly changes that check – the post bases feel
  // nothing of the beam and the bolts, the bolts nothing of the beam, the joints get worse under a deeper beam
  // (per rafter and spacing: they set how much roof lifts at a post)
  const skip = new Set(), same = (t) => ({ base: `${t.n}/${t.w}/${t.a}`, brace: `${t.n}/${t.w}/${t.a}/${t.brace.d}/${t.double}`, joint: `${t.n}/${t.w}x${t.d}/${t.a}/${t.double}` });
  let left = 3;                                       // rafters that pass on their own: the first three are tried in the frames
  for (const r of [...rafters.filter((x) => x.kind !== 'glulam'), null, ...rafters.filter((x) => x.kind === 'glulam')].flatMap((x, i, l) => (x ? [{ x, i: l.indexOf(null) > i ? 0 : 1 }] : [])).flatMap(({ x, i }) => K.rafter_spacings_mm.map((spacing, j) => ({ x, spacing, key: i * 10 + j }))).sort((p, q) => p.key - q.key)) {
    if (!left) break;
    const g = geometry(c, { ...sets[0], rafter: r.x, spacing: r.spacing }), own = rafterCheck({ ...c, spacingOf: () => r.spacing }, r.x, g);
    if (!tried.rafter || own.result.utilisation < tried.rafter.result.utilisation) tried.rafter = { ...own, spacing: r.spacing };
    if (!own.ok) continue;
    left--; skip.clear();
    for (const t of sets) {
      const key = same(t);
      if (Object.entries(key).some(([k, s]) => skip.has(`${k} ${s}`))) continue;
      const res = assess(c, { ...t, rafter: r.x, spacing: r.spacing }, tried.near ? S.canopy.target : 1);
      c.trials = (c.trials ?? 0) + 1;
      if (res.clash) continue;
      if (res.ok) return { ...res, rafter: { ...rafterCheck({ ...c, spacingOf: () => r.spacing }, r.x, res.g), spacing: r.spacing } };
      for (const [k, s] of Object.entries(key)) if (res.over?.[k] > FAR) skip.add(`${k} ${s}`);
      if (res.u <= 1) tried.near ??= { ...res, rafter: { ...own, spacing: r.spacing } };
    }
  }
  if (left === 3) return { fail: 'rafter', rafter: tried.rafter };
  return tried.near ? { ...assess(c, tried.near.t), rafter: tried.near.rafter } : largest(c, sets, rafters);
}

/** Nothing passes: the largest posts and rafters; of the number of posts, the bolts and the reach of the braces, and then of the beams, the nearest. */
function largest(c, sets, rafters) {
  const area = (r) => r.width * r.depth ** 2, rafter = rafters.reduce((p, q) => (area(q) > area(p) ? q : p)), spacing = Math.min(...c.rules.framing.carport.rafter_spacings_mm);
  const look = (list) => { for (const t of list) { const res = assess(c, { ...t, rafter, spacing }); if (!res.clash && (!best || res.u < best.u)) best = res; } };
  let best = null;
  // the brackets of a wide post need more room under the beam: where no such set fits, the next section
  for (const sec of [...new Set(sets.map((t) => `${t.w}x${t.d}`))].sort((p, q) => { const [a, b] = [parse(p), parse(q)]; return b[0] * b[1] - a[0] * a[1]; })) {
    const posts = sets.filter((t) => `${t.w}x${t.d}` === sec), hb = Math.max(...posts.map((t) => t.hb));
    look(posts.filter((t) => t.hb === hb));
    if (!best) continue;
    const b = best.t; look(posts.filter((t) => t.hb !== hb && t.n === b.n && t.a === b.a && t.double === b.double && t.brace === b.brace));
    break;
  }
  if (!best) return { fail: 'posts', most: Math.max(0, ...postCounts(c)) };
  return { ...best, rafter: { ...rafterCheck({ ...c, spacingOf: () => spacing }, rafter, best.g), spacing }, fail: best.u > 1 ? 'frame' : undefined };
}

/** The numbers of posts in a row that leave room for the knee braces between them, whatever they carry; none for settings that are no numbers. @param {any} c { project, rules, cat? } */
export function postCounts({ project, cat, rules }) {
  if (![project.building.length, project.building.depth, project.building.clearHeight, project.building.roof.pitch].every(Number.isFinite)) return [];
  const K = rules.framing.carport, glulam = cat && new Set(cat.sections(['glulam'])), P = K.post_sections.map(parse), R = K.rafters.map(([s]) => parse(s)).map(([width, depth]) => ({ width, depth }));
  return K.post_counts.filter((n) => P.some(([w, d]) => K.beam_depths.some((hb) => (!glulam || glulam.has(`${w}x${hb}`)) && K.brace_reach_mm.some((a) => rules.structure.canopy.braces.some((brace) => R.some((rafter) =>
    bracesFit(geometry({ project, rules }, { n, w, d, hb, a, brace, rafter, spacing: 600 }), rules.structure.canopy.post_bracket[w])))))));
}

/** What the sizing needs: the rules, the roof's covering and the loads of the site. @param {any} o { project, cat, rules, snow } */
export function sizingContext({ project, cat, rules, loads, cov, slip }) {
  const S = rules.structure, W = S.wind, B = project.building, site = project.site ?? {}, z = (B.clearHeight + 600 + (B.length + 2 * B.roof.overhang) * Math.tan((B.roof.pitch * Math.PI) / 180)) / 1000;
  const wind = peakPressure(S, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, z);
  const c = { S, project, cat, rules, gl: cat.glulamClass(), cov, slip, coef: canopyCoefficients(S, B.roof.pitch), loads: { ...loads, qp: wind.qp, wind } };
  return Object.assign(c, { situations: situations(c) });
}
