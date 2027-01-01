// The top plate of the high wall under the knee wall of a mono-pitch roof on rafters (monorafters.js): no ceiling holds
// it at that height, so the wind on the upper half of the wall and the lower half of the knee wall goes sideways along
// it to the walls across it (the gables and the interior walls that meet it). Checked as a beam laid flat between them;
// where the plates do not pass, a wind beam (*vindbalk*): glulam laid flat on the room side of the wall at the top plate (in sight, or boxed in), in pieces
// between the walls across, screwed into the plates.
import { peakPressure } from '../../structure/loads.js';
import { refOf } from './plan.js';
import { result } from './bracing.js';
import { ROLE } from '../../core/roles.js';
import { clsOf } from '../common.js';

/** Bending and deflection of a member laid flat (b vertical, d horizontal) under the wind q over L (EN 1995-1-1 6.1.6, 7.2). */
function flat(S, { cls, b, d, n = 1, L, qk, qd, duration, serviceClass, what }) {
  const T = S.timber[cls], Wm = (n * b * d * d) / 6, I = (n * b * d ** 3) / 12, lim = S.deflection.header;
  const fm = (S.timber.kmod[serviceClass][duration] * Math.min(T.kh_max, Math.max(1, (T.kh_ref / d) ** T.kh_exp)) * T.f_m_k) / T.gamma_M;
  const sm = (qd * L * L) / 8 / Wm, u = (5 * qk * L ** 4) / (384 * T.E_0_mean * I);
  return [
    { check: `${what}: bending under the wind`, ref: 'EN 1995-1-1 6.1.6', value: sm, limit: fm, u: sm / fm, unit: 'N/mm²' },
    { check: `${what}: deflection under the wind (L/${lim})`, ref: 'EN 1995-1-1 7.2 (practice)', value: u, limit: L / lim, u: (u * lim) / L, unit: 'mm' },
  ];
}

/**
 * The supports of the top plate of the high wall along its length (a from aLo to aHi): the gable walls at its ends and the walls across
 * that meet it, each with the extent (lo, hi) of its framing at the top of the wall within 500 of the high wall's room
 * side (where the wind beam would run).
 */
function supports(h, R, [aLo, aHi], cw, k, inner) {
  const { b, H } = h, out = [], ac = (q) => R.F.ac([q[0], q[1]]);
  for (const x of h.walls) {
    const P = R.F.ac(x.a), Q = R.F.ac(x.b);
    if (Math.abs(P[0] - Q[0]) > 1 || Math.min(Math.abs(P[1] - cw), Math.abs(Q[1] - cw)) > 400 || P[0] < aLo - 1 || P[0] > aHi + 1) continue;
    const near = b.parts.filter((d) => d.element?.startsWith(`wall/${x.id}/`)).flatMap((d) => [...d.bottom, ...d.top]).filter((q) => q[2] > H - 300 && k * (cw - ac(q)[1]) > inner - 1 && k * (cw - ac(q)[1]) < inner + 500).map((q) => ac(q)[0]);
    const t = refOf(x).t;
    out.push(near.length ? { a: P[0], lo: Math.min(...near), hi: Math.max(...near) } : { a: P[0], lo: P[0] - t / 2, hi: P[0] + t / 2 });
  }
  for (const a of [aLo, aHi]) if (!out.some((x) => Math.abs(x.a - a) < 2)) out.push({ a, lo: a, hi: a });
  return out.sort((p, q) => p.a - q.a).filter((x, i, arr) => !i || x.a - arr[i - 1].a > 50);
}

/**
 * The check of the top plate of the high wall under the wind sideways: the top plate and the bottom plate of the knee
 * wall on it laid flat (two plies, joints staggered); else a wind beam of glulam laid flat (the smallest
 * that passes alone, as deep as a screw 8 × 400 through it and the service battens allows), drawn and screwed to the plates.
 */
export function plateWind(h, R, g, K) {
  const { b, H, rules, loads, project } = h, { s } = g, S = rules.structure, W = S.wind, site = project.site ?? {}, w = K.w, t = K.tw, k = K.k, A = R.A;
  // strips with their high side on one wall (an L): one wind beam along it, under the higher knee wall
  const line = (x) => (k > 0 ? x.c1 : x.c0), deep = (x) => x.c1 - x.c0, ends = [w.a, w.b].map((q) => R.F.ac(q)[0]), along = /** @type {[number, number]} */ ([Math.min(...ends), Math.max(...ends)]);
  if (h.strips.some((x) => x !== s && Math.abs(line(x) - line(s)) < 1 && x.a0 < along[1] - 1 && x.a1 > along[0] + 1 && (deep(x) > deep(s) + 1 || (Math.abs(deep(x) - deep(s)) <= 1 && x.id < s.id)))) return;
  // the room side of the wall's framing (its service battens included) at the top: the wind beam goes on it
  const inner = Math.max(t, ...b.parts.filter((d) => d.element?.startsWith(`wall/${w.id}/`)).flatMap((d) => [...d.bottom, ...d.top]).filter((q) => q[2] > H - 200).map((q) => k * (K.cw - R.F.ac([q[0], q[1]])[1]))), lining = inner - t;
  const sup = supports(h, R, along, K.cw, k, inner), L = Math.max(...sup.slice(1).map((x, i) => x.a - sup[i].a));
  const hw = H - (h.z ?? 0), hk = K.zK - H, qk = peakPressure(S, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, K.zK / 1000).qp * (Math.abs(W.cpe.A) + W.cpi.pressure) * (hw + hk) / 2 / 1000;   // kN/m = N/mm
  const qd = S.safety.gamma_d[loads.safetyClass] * S.combination.q * qk, o = { L, qk, qd, duration: W.duration, serviceClass: loads.serviceClass };
  const plies = (n) => flat(S, { ...o, cls: clsOf(h, t), b: 45, d: t, n, what: `top plate laid flat, ${n} plies` }), ok = (cs) => cs.every((c) => c.u <= 1);
  let checks = plies(2), beam = null;
  if (!ok(checks)) {
    const cands = b.cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([bw, d]) => d <= 405 && bw <= 225).sort((p, q) => p[0] * p[1] - q[0] * q[1]);
    const cls = b.cat.glulamClass(), tried = cands.map(([bw, d]) => ({ bw, d, cs: flat(S, { ...o, cls, b: bw, d, what: `wind beam limträ ${bw} × ${d} laid flat` }) }));
    beam = tried.find((x) => ok(x.cs)) ?? tried.at(-1);
    if (beam) checks = beam.cs;
  }
  const spacing = beam ? [600, 300, 200].find((x) => (qd * x) / 1000 <= S.anchors.screw_8_withdrawal) ?? 200 : 0;
  if (beam) checks = [...checks, { check: `wind beam: a screw 8 mm into the top plate pulled out under the wind suction (c/c ${spacing})`, ref: 'EN 1995-1-1 8.7.2', value: (qd * spacing) / 1000, limit: S.anchors.screw_8_withdrawal, u: (qd * spacing) / 1000 / S.anchors.screw_8_withdrawal, unit: 'kN' }];
  const what = beam ? `a wind beam (vindbalk) limträ ${beam.bw} × ${beam.d} laid flat on the room side of the wall at the top plate (in sight, or boxed in), in pieces between the walls across, screws 8 mm c/c ${spacing} into the top plate; at each end ${((qd * L) / 2 / 1000).toFixed(1)} kN into the wall across (two angle brackets; the engineer checks that wall as a bracing wall)` : 'the top plate of the wall and the bottom plate of the knee wall on it (joints staggered)';
  result(b, 'beam', `Top plate of wall ${w.id} under the knee wall (wind sideways)`, `${what}, plates 45 × ${t}, ${Math.round(L)} mm between the walls across it, the wind on ${Math.round(hw / 2 + hk / 2)} mm of wall and knee wall (${qk.toFixed(2)} kN/m)`,
    checks.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })), 'a wall across nearer the middle of that span, or a deeper wind beam (steel) – ask the structural engineer.', 'strength.knee');
  if (!beam) return;
  // the wind beam: glulam laid flat under the top of the wall on its room side, a piece between each two walls across
  const c0 = K.cw - k * inner, c1 = c0 - k * beam.d, sec = `${beam.bw}x${beam.d}`;
  b.begin('Wind beam (mono-pitch roof)', `limträ ${sec} laid flat at the top plate of wall ${w.id}`);
  sup.slice(1).forEach((x, i) => {
    const a0 = sup[i].hi, a1 = x.lo;
    if (a1 - a0 < 300) return;
    A.box('Wind beam (vindbalk)', sec, [a0, Math.min(c0, c1), H - beam.bw], [a1, Math.max(c0, c1), H], { groups: ['glulam'], role: ROLE.beam, origin: 'rule:roof.windBeam', element: `roof/${s.id}/windBeam/${i}`, note: `laid flat on the room side of the wall at its top plates; its ends against the walls across, two angle brackets each` });
    for (let a = a0 + spacing / 2; a < a1 - 50; a += spacing) A.screw([a, c1, H - 22.5], [0, k, 0], { through: beam.d + lining, receive: t, penetration: 80, type: 'structural_screw_8', label: 'wind beam – top plates (through the service battens)' });
    for (const [ae, dir] of [[a0, 1], [a1, -1]]) b.angleBracket({ c: A.p(ae, (c0 + c1) / 2, H - beam.bw), nA: A.d(-dir, 0, 0), nB: [0, 0, -1], note: 'wind beam – wall across' });
  });
  b.end();
}
