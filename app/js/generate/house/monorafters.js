// The mono-pitch roof (*pulpettak*) on rafters (roof.structure 'ridge_beam' with roof.shape 'mono', docs/variants.md):
// one slope of rafters from the low eaves wall to the high one, a sloping ceiling insulated between them. There is no
// ridge: the rafter is a continuous beam over its supports [low wall, purlins (*åsar*) on posts in the gables, high wall]
// (ridgebeam.js sizes it the same way), in pieces with butt joints over the purlins where it is longer than the stock.
// The eaves walls are as high as each other, so on the high wall a load-bearing knee wall (*knävägg*), a stud wall on
// its top plate, carries the rafters: studs under the rafters, a double top plate
// whose inner top edge meets the underside of the rafters, a bevelled seat block (or the notch) on it. Its outside is
// clad like the walls (eavescladding.js), its inside insulated: it is part of the heated envelope.
import { spacedPositions, struct } from '../common.js';
import { sizeMember } from '../../structure/members.js';
import { peakPressure, withWind } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { beamContext, beamTop, lineBeam, linePosts, purlinPlaces, rafterSpans, roofSay } from './ridgebeam.js';
import { notchChecks, rafterBoard, screwAt, seatOf } from './rafternotch.js';
import { beamsAndPosts, gableStuds, seat, seatPlates } from './rafterparts.js';
import { gableWindows } from './roofgable.js';
import { refOf } from './plan.js';
import { highEdge } from './monoroof.js';
import { carryUp } from './eavescladding.js';
import { result } from './bracing.js';
import { HOLD, placePlate } from './nailplates.js';
import { ROLE } from '../../core/roles.js';

/**
 * The rafters and purlins of a mono-pitch roof by calculation. roof.purlins (0–2) as the user set it; unset, the
 * fewest purlins with which the rafter passes and comes within the stock lengths. Sets R.strip (as ridgebeam.js, with
 * `mono` and no ridge beam), R.purlins and s.eavesShare (the reactions of the rafter at the low and the high wall).
 * @param {any} h @param {any} R
 */
export function monoSupports(h, R) {
  const { b, rules } = h, { roof, purlinChoice, glulam, common } = beamContext(h, R), s = h.strips[0], k = s.mono, sd = -k;
  R.strip = new Map();
  const asked = roof.purlins == null || roof.purlins === '' ? null : Math.max(0, Math.min(MAX_PURLINS, Math.round(Number(roof.purlins)) || 0));
  // unset: the fewest purlins with which the rafters pass within the stock and every purlin finds a section (tried
  // without a word); else the fewest with which the rafters pass; else the most
  const tried = asked != null ? [trial(h, R, s, asked)] : [...Array(MAX_PURLINS + 1).keys()].map((n) => trial(h, R, s, n));
  const quiet = { ...h, b: { cat: b.cat, message() {}, strengthResult() {} } };
  const fits = (x) => x.ok && purlinLines(R, s, x, roof, purlinChoice).every((l) => lineBeam(quiet, R, s, l, common)?.beam?.ok);
  const t = asked != null ? tried[0] : tried.find(fits) ?? tried.find((x) => x.ok) ?? tried.at(-1);
  const n = R.purlins = t.n, rafter = t.r, D = s.c1 - s.c0, rafterL = t.len(-R.ov, D + R.ov);
  if (asked == null) b.message('info', `Mono-pitch roof on rafters: ${n ? `${['', 'one purlin', 'two purlins', 'three purlins'][n]} (åsar)` : 'no purlins'} – ${t.ok ? 'the fewest with which the rafters pass and come within the stock lengths' : `none of 0–${MAX_PURLINS} purlins lets the rafters pass (see the strength result)`}; Roof → Purlins sets another number.`, 'roof.purlins');
  const spans = t.sup.slice(1).map((d, i) => Math.round(d - t.sup[i])).join(' + ');
  b.strengthResult('beam', `Rafters, roof strip ${s.id + 1}`, rafter, `45 × ${rafter.depth} C24 c/c ${rules.framing.roof.rafter_spacing_mm}, from the low wall to the knee wall on the high wall${n ? `, continuous over ${n === 1 ? 'a purlin' : `${n} purlins`}` : ''} (spans ${spans} mm in plan)`, roofSay(roof.rafter));
  if (t.longest > t.rMax) { b.message('error', `Rafters, roof strip ${s.id + 1}: ${Math.round(t.longest)} mm in one piece${n ? ' between butt joints over the purlins' : ''} – longer than the longest stock length (${t.rMax} mm); choose ${n < MAX_PURLINS ? 'more purlins, ' : ''}trusses, a smaller overhang or a narrower house.`, 'roof.rafterLength'); R.strip.set(s.id, { rafter, beam: null, mono: true }); return; }
  if (R.notch && t.joints.length) b.message('error', `Rafters, roof strip ${s.id + 1}: notched (hak) and with butt joints over the purlins (${Math.round(rafterL)} mm, stock ${t.rMax} mm) – the upper piece has no bearing on the purlin; choose the bevelled seat block.`, 'roof.notch');
  if (t.joints.length) b.message('info', `Rafters, roof strip ${s.id + 1}: ${Math.round(rafterL)} mm from the low eaves to the high edge – longer than the stock (${t.rMax} mm): in pieces with a butt joint over the purlin${t.joints.length > 1 ? 's' : ''} and a nailing plate each side.`, 'roof.rafterJoint');
  // the reactions (mm of plan per mm along the wall): [c0 side, c1 side]
  const lo = t.x.R[0], hi = t.x.R.at(-1);
  s.eavesShare = k > 0 ? [lo, hi] : [hi, lo];
  const planned = purlinLines(R, s, t, roof, purlinChoice).map((l) => lineBeam(h, R, s, l, common));
  if (planned.some((x) => !x)) { R.strip.set(s.id, { rafter, beam: null, mono: true }); return; }
  for (const l of planned) l.posts = linePosts(h, R, s, l, glulam);
  R.strip.set(s.id, { rafter, beam: null, mono: true, ok: true, lines: planned, joints: { [sd]: t.joints }, high: hi });
}

/** The purlins of a trial as lines along the strip for lineBeam (ridgebeam.js): A from the low wall up. */
const purlinLines = (R, s, t, roof, choice) => t.ds.map((d, j) => ({ kind: 'purlin', c: s.mono > 0 ? s.c0 + d : s.c1 - d, letter: 'ABC'[j], width: t.x.R[j + 1], choice, pinned: roof.purlinSection, title: `Purlin ${'ABC'[j]}` }));

/**
 * Purlins under a mono-pitch roof: up to three – the rafter runs the whole span, as long as two halves of a gable roof
 * with one purlin each side and the ridge beam (practice; the user may set 0–3).
 */
export const MAX_PURLINS = 3;

/**
 * The rafter over n purlins: their places, the sizing (continuous beam, as ridgebeam.js) and the butt joints over the
 * purlins that keep each piece within the stock. ok: it passes and every piece fits.
 */
function trial(h, R, s, n) {
  const { rules, loads } = h, { S, cat, rafterChoice, purlinChoice, common } = beamContext(h, R), sd = -s.mono, D = s.c1 - s.c0, c2 = R.ca * R.ca, top = D + R.ov;
  const ds = n ? purlinPlaces(h, R, s, n, D, [sd], true)[sd] : [], sup = [0, ...ds, D], purlin = n ? Math.min(...purlinChoice.map((g) => g.width)) : 0;
  const size = (joints) => {
    const x = rafterSpans(sup, joints), over = n ? { moment: x.Mmax / x.Lmax ** 2, shear: x.Vmax / x.Lmax, reaction: Math.max(...x.R.slice(1, -1)) / x.Lmax, bearing: purlin, support: 'the purlin' } : { bearing: 45, support: 'the top plate' };
    const r = sizeMember({ ...common, candidates: rafterChoice.map((d) => struct(d)), L: x.Lmax / R.ca, load: { g: loads.gRoof * c2, q: loads.snow.s * c2, width: rules.framing.roof.rafter_spacing_mm }, limit: S.deflection.rafter, ...over, extra: (c, load, res) => [...withWind(res.checks, R.windK), ...notchChecks(h, R, { d: c.depth, load, sides: [x], purlin })] });
    return { r, x };
  };
  const rMaxOf = (r) => cat.maxLengthOf('structural', `45x${r.depth}`) - 2 * cat.endTrim - cat.kerf, lenOf = (r) => (d0, d1) => (d1 - d0) / R.ca + r.depth * R.tan;
  // from the low eaves up: a butt joint over the highest purlin each piece reaches within the stock
  const cut = (r) => {
    const len = lenOf(r), rMax = rMaxOf(r), out = [];
    for (let d0 = -R.ov; len(d0, top) > rMax;) { const next = [...ds].reverse().find((d) => d > d0 + 1 && len(d0, d) <= rMax); if (next == null) break; out.push(next); d0 = next; }
    return out;
  };
  let sized = size([]), joints = cut(sized.r);
  if (joints.length) { sized = size(joints); joints = cut(sized.r); sized = size(joints); }
  const len = lenOf(sized.r), longest = Math.max(...[-R.ov, ...joints].map((d0, i, arr) => len(d0, arr[i + 1] ?? top))), rMax = rMaxOf(sized.r);
  return { n, ds, sup, joints, ...sized, len, longest, rMax, ok: !!sized.r?.ok && longest <= rMax };
}

/**
 * The knee wall: its line (outside of the framing), the wall under it, its stud (as deep as the wall's, deeper where that
 * does not pass: checked as a column under the reaction of the rafters with the wind across, EN 1995-1-1 6.3.2), the
 * top of its plates (the inner top edge under the rafters) and the free length of the studs.
 */
export function kneeOf(h, R, g, info) {
  const { H, rules, loads, project } = h, { s, zU } = g, k = s.mono, cw = k > 0 ? s.c1 : s.c0, S = rules.structure, W = S.wind, site = project.site ?? {};
  const w = h.walls.find((x) => x.exterior && Math.abs(R.F.ac(x.a)[1] - cw) < 2 && Math.abs(R.F.ac(x.b)[1] - cw) < 2) ?? h.walls.find((x) => x.exterior);
  const tw = Number(refOf(w).stud.split('x')[1]), sp = rules.framing.roof.rafter_spacing_mm, share = (info.high + R.ov) / 1000;
  const gd = S.safety.gamma_d[loads.safetyClass], C = S.combination, G = loads.gRoof * share * sp / 1000, Q = loads.snow.s * share * sp / 1000;
  const at = (t) => { const cIn = cw - k * t, zK = zU(cIn) + (R.notch ? seatOf(R, t).dv : 0); return { t, cIn, zK, L: zK - 2 * 45 - (H + 45) }; };
  let K = at(tw), r = null;
  for (const t of [tw, ...[145, 170, 195, 220].filter((d) => d > tw)]) {
    K = at(t);
    const qw = peakPressure(S, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, K.zK / 1000).qp * (Math.abs(W.cpe.A) + W.cpi.pressure) * sp / 1000;
    const combos = [
      { name: 'snow leading, wind', N: gd * (C.g_610b * G + C.q * Q), q: gd * C.q * W.psi0 * qw, duration: W.duration },
      { name: 'wind leading, snow', N: gd * (C.g_610b * G + C.q * loads.snow.psi0 * Q), q: gd * C.q * qw, duration: W.duration },
      { name: 'snow', N: gd * Math.max(C.g_610a * G, C.g_610b * G + C.q * Q), q: 0, duration: S.snow.duration },
    ];
    r = stud(S, { cls: 'C24', b: 45, h: t, L: K.L, serviceClass: loads.serviceClass, combos, plate: { cls: 'C24' } });
    if (r.ok) break;
  }
  return { ...K, w, cw, k, tw, r, sp, hr: info.rafter.depth };
}

/** Rafters of a mono-pitch roof from the low eaves to the high edge; purlins on posts; the knee wall; the gable studs. */
export function monoRafters(h, R, g, info, out) {
  const { b, H, rules } = h, { s, zU } = g, A = R.A, hr = info.rafter.depth, k = s.mono, sd = -k, STRUCT = { groups: ['structural'] };
  const cl = k > 0 ? s.c0 : s.c1, ce = cl + sd * R.ov, ch = highEdge(s, R), pos = (d) => cl + k * d, K = kneeOf(h, R, g, info);
  const winsAt = [0, 1].map((e) => (s.ends[e] ? [] : gableWindows(h, R, g, e)));
  const purlins = info.lines;
  s.beamLines = purlins.map(({ kind, width, sup }) => ({ kind, width, sup }));   // for the wind uplift (connections.js)
  beamsAndPosts(h, R, g, info, 0);
  const xs = spacedPositions(s.a0, s.a1, 45, rules.framing.roof.rafter_spacing_mm), lo = (c) => zU(c), up = (c) => zU(c) + hr / R.ca;
  const N = seatOf(R, R.notch?.t ?? 0), NK = seatOf(R, K.t), joints = info.joints[sd] ?? [];
  const hak = R.notch ? `; notched (hak) ${Math.round(N.deep)} mm deep square to the rafter on the top plate, over each purlin and on the knee wall: a level and a plumb cut` : purlins.length ? '; over each purlin a bevelled wedge for a full bearing, no notch (hak)' : '';
  const seats = R.notch ? [{ c: cl, len: N.len, z: H }, ...purlins.map((l) => ({ c: l.c + (sd * l.beam.width) / 2, len: seatOf(R, l.beam.width).len, z: beamTop(s, h, R, l.c, l.beam.width) })), { c: K.cIn, len: NK.len, z: K.zK }] : [];
  for (const a of xs) {
    const cuts = [ce, ...joints.map(pos), ch];
    cuts.slice(1).forEach((c1, j) => {
      const c0 = cuts[j], first = j === 0, last = j === cuts.length - 2;
      rafterBoard(A, { a, c0, c1, sd, lo, up, seats, section: `45x${hr}`, opt: { axis: [0, -sd * R.ca, R.tan * R.ca], part: { ...STRUCT, origin: 'rule:roof.rafter', element: `roof/${s.id}/rafter/${Math.round(a)}/${sd}${cuts.length > 2 ? `/${j}` : ''}`, length: Math.abs(c1 - c0) / R.ca + hr * R.tan, angleA: R.pitch, angleB: 90 - R.pitch, note: `plumb cuts; ${first ? 'seat on the top plate of the low wall' : 'butt joint over the purlin'}, ${last ? 'on the knee wall of the high wall, out to the high edge' : 'butt joint over the purlin'}${hak}` } } });
    });
    for (const c of cuts.slice(1, -1)) for (const side of [0, 1]) placePlate(b, { pos: A.p(a + side * 45, c, zU(c) + hr / R.ca / 2), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, -sd * R.ca, R.tan * R.ca), nails: HOLD, note: 'butt joint of the rafter over the purlin' });
    // the low wall: as on a ridge-beam roof (the seat block or the notch, a screw from above, the rafter anchor)
    const on = R.notch ? screwAt(b, N.len, (x) => up(cl + k * x) - H) : 60, cw = cl + k * on, hs = Math.max(0, zU(cw) - H);
    A.screw([a + 22.5, cw, up(cw)], [0, 0, -1], { through: up(cw) - H - hs, receive: hs + 45, penetration: Math.min(120, hs + 40), type: 'structural_screw_8', label: R.notch ? 'rafter – top plate (from above, + rafter anchor)' : 'rafter – seat (from above, + rafter anchor)' });
    for (const l of purlins) {
      const zt = beamTop(s, h, R, l.c, l.beam.width), jointed = cuts.slice(1, -1).some((c) => Math.abs(c - l.c) < 1);
      for (const c of jointed ? [l.c - 22, l.c + 22] : [R.notch ? l.c + sd * (l.beam.width / 2 - seatOf(R, l.beam.width).len / 2) : l.c]) A.screw([a + 22.5, c, up(c)], [0, 0, -1], { through: up(c) - zt, receive: l.beam.depth, penetration: 80, type: 'structural_screw_8', label: 'rafter – purlin' });
    }
    if (!R.notch) { seat(h, R, g, a, sd); seatPlates(h, R, g, a, sd); }
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, cl + k * 60, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each rafter to the top plate of the low wall' });
    kneeSeat(h, R, g, K, a, NK);
  }
  kneeWall(h, R, g, K, xs, out);
  info.knee = { section: `45x${K.t}`, height: Math.round(K.zK - H) };   // for the framing plan (roof.js frameSummary)
  gableStuds(h, R, g, info, hr, xs, winsAt, (c0, c1) => Math.min(c1, Math.max(K.cIn, K.cw)) - Math.max(c0, Math.min(K.cIn, K.cw)) > -10);
}

/** A rafter on the knee wall: the bevelled seat block (or the notch), a screw from above into the plates, the rafter anchor. */
function kneeSeat(h, R, { s, zU }, K, a, NK) {
  const { b } = h, A = R.A, { cw, cIn, zK, k, hr } = K, up = (c) => zU(c) + hr / R.ca;
  if (!R.notch) {
    A.part('Rafter seat on the knee wall (bevelled block)', `45x${K.t}`, [[a, cIn, zK], [a, cw, zK], [a, cw, zU(cw)]], [1, 0, 0], [0, 1, 0], { groups: ['structural'], role: ROLE.heelBlock, origin: 'rule:roof.seat', element: `roof/${s.id}/kneeSeat/${Math.round(a)}`, length: K.t, angleA: R.pitch, note: `under the rafter on the top plate of the knee wall, 0 to ${Math.round(zU(cw) - zK)} mm high, cut to the pitch` });
    for (const side of [0, 1]) A.screw([a + side * 45, cw - k * K.t * 0.25, zK + 15], [side ? -0.5 : 0.5, 0, -Math.sqrt(0.75)], { through: 17.3, receive: 90, penetration: 35, type: 'structural_screw_6', label: 'rafter seat – knee wall plate (toe screws)' });
  }
  const c = R.notch ? cIn + k * Math.min(NK.len / 2, 30) : cw - k * K.t * 0.6, hs = Math.max(0, zU(c) - zK);
  A.screw([a + 22.5, c, up(c)], [0, 0, -1], { through: up(c) - zK, receive: 90, penetration: Math.min(120, hs + 60), type: 'structural_screw_8', label: R.notch ? 'rafter – knee wall plate (from above, + rafter anchor)' : 'rafter – seat on the knee wall (from above, + rafter anchor)' });
  b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, cw - k * 60, zK + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each rafter to the top plate of the knee wall' });
}

/** Pieces of a plate from a0 to a1 within the stock length, joined over the centre of a stud; `first` shortens the first piece (staggered joints). */
function platePieces(a0, a1, max, studs, first = max) {
  const out = []; let from = a0, lim = first;
  while (a1 - from > lim) {
    const at = [...studs].reverse().map((x) => x + 22.5).find((x) => x > from + 300 && x - from <= lim);
    if (at == null) break;
    out.push([from, at]); from = at; lim = max;
  }
  out.push([from, a1]);
  return out;
}

/**
 * The knee wall on the top plate of the high wall: a bottom plate, studs under the rafters, a double top plate with
 * staggered joints over the studs; screwed together and to the wall under it. The studs are checked as columns under
 * the reaction of the rafters with the wind across (EN 1995-1-1 6.3.2); a deeper stud than the wall's where needed.
 * Its outside clad, its inside insulated, its area in the heated envelope (out.gable, physics.js).
 */
function kneeWall(h, R, g, K, xs, out) {
  const { b, H, project } = h, { s, zU } = g, A = R.A, { cw, k, zK, t, L, r, sp, cIn } = K;
  result(b, 'stud', `Studs of the knee wall, roof strip ${s.id + 1}`, `45 × ${t} C24 c/c ${sp} under the rafters, ${Math.round(L)} mm between the plates, wind across`, r.checks.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })), 'a steeper roof means a taller knee wall: ask the structural engineer for its studs.', 'strength.stud');
  if (t !== K.tw) b.message('info', `Knee wall of the mono-pitch roof: studs 45 × ${t} – the ${K.tw} mm of wall ${K.w.id} do not carry the rafters and the wind over ${Math.round(L)} mm; it stands ${t - K.tw} mm proud of the wall on the inside.`, 'roof.knee');
  const c = [Math.min(cIn, cw), Math.max(cIn, cw)], cm = (cIn + cw) / 2, sec = `45x${t}`, max = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf;
  const box = (name, role, a0, a1, z0, z1, id, note = undefined) => A.box(name, sec, [a0, c[0], z0], [a1, c[1], z1], { groups: ['structural'], origin: 'rule:roof.knee', role, element: `roof/${s.id}/knee/${id}`, note });
  b.begin('Knee wall (mono-pitch roof)', `studs ${sec} c/c ${sp} on the top plate of wall ${K.w.id}`);
  platePieces(s.a0, s.a1, max, xs).forEach(([a0, a1], i) => box('Knee wall: bottom plate', ROLE.bottomPlate, a0, a1, H, H + 45, `bottom/${i}`, 'on the top plate of the high wall, screwed down c/c 600'));
  platePieces(s.a0, s.a1, max, xs).forEach(([a0, a1], i) => box('Knee wall: top plate', ROLE.topPlate, a0, a1, zK - 90, zK - 45, `top/0/${i}`));
  platePieces(s.a0, s.a1, max, xs, max - sp).forEach(([a0, a1], i) => box('Knee wall: top plate', ROLE.topPlate, a0, a1, zK - 45, zK, `top/1/${i}`, 'its inner top edge under the rafters; joints a stud away from those of the plate under it'));
  for (const [i, a] of xs.entries()) {
    box(i === 0 || i === xs.length - 1 ? 'Knee wall: end stud' : 'Knee wall: stud', i === 0 || i === xs.length - 1 ? ROLE.endStud : ROLE.stud, a, a + 45, H + 45, zK - 90, `stud/${i}`, 'under a rafter');
    for (const [z, dz] of [[H + 45 + 40, -1], [zK - 90 - 40, 1]]) A.screw([a + 22.5, cm, z], [0, 0, dz], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'knee wall: stud – plate (toe screws)' });
    A.screw([a + 22.5, cm + k * t / 4, zK - 1], [0, 0, -1], { through: 44, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'knee wall: top plates together' });
  }
  for (let a = s.a0 + 300; a < s.a1 - 100; a += 600) A.screw([a, cm, H + 44], [0, 0, -1], { through: 44, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'knee wall: bottom plate – top plate of the wall' });
  b.end();
  // outside: the wind barrier and the cladding up to the rafters; inside: insulation, vapour barrier, plasterboard
  const z1 = zU(cw), m2 = ((s.a1 - s.a0) * (z1 - H)) / 1e6;
  carryUp(h, R, s, { name: 'Cladding of the knee wall (mono-pitch roof)', z0: H, z1, note: 'the knee wall on the high wall of the mono-pitch roof', sides: [k] });
  if (project.heated) {
    const th = b.cat.batts().find((x) => x <= t) ?? 0;
    b.shape({ name: `Insulation ${th} in the knee wall`, role: ROLE.insulation, poly: [[s.a0, H + 45], [s.a1, H + 45], [s.a1, zK - 90], [s.a0, zK - 90]].map(([a, z]) => A.p(a, cw, z)), n: A.d(0, -k, 0), axis: R.F.along, t: th, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
    if (th) b.quantity(`mineral_wool_${th}`, m2 * 0.9, 'between the studs of the knee wall of the mono-pitch roof');
    b.quantity('gypsum_13', m2, 'the inside of the knee wall of the mono-pitch roof');
    b.quantity('vapour_barrier_pe', m2, 'the inside of the knee wall, lapped onto the wall below and the sloping ceiling');
    out.gable += m2;                     // heated wall above the wall plate (physics.js "Gables above the wall plate")
  }
  b.message('info', `Knee wall of the mono-pitch roof: ${Math.round(zK - H)} mm on the top plate of wall ${K.w.id}; the wind on it and on the wall under it meets at the top plate of the wall, which only the gable and interior walls across it hold sideways under a sloping ceiling – the structural engineer checks that hold (a wind beam at the top plate, or studs spliced through it).`, 'roof.knee');
  b.infoLine('Knee wall, mono-pitch roof', `${xs.length} studs ${sec} c/c ${sp} under the rafters, ${Math.round(zK - H)} mm from the top plate of wall ${K.w.id} to the top of its double plate; ${m2.toFixed(1)} m² clad and insulated, part of the heated envelope.`);
}
