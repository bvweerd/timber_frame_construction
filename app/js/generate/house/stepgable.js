// The gable at the step between two roof strips: the higher roof shows a part of its gable above the lower one. The
// studs (c/c 600) stand between the two end rafters and are screwed to both, so each end holds sideways in a
// roof plane and the two rafters, each with about half a bay of roof, sag together; nothing stands on the ceiling joists
// (practice). On a tie roof (ceilingtie.js) the end rafters stand 120 apart for them and the studs, 45 × 120, fill that gap; on a
// ridge beam the rafters stand against each other: the stud under the upper one, lapped on the face of the lower one.
// Beside the lower roof the studs stand on the wall there, as in any gable.
import { stud } from '../../structure/timber.js';
import { peakPressure } from '../../structure/loads.js';
import { result } from './bracing.js';
import { CLEAR, endClear, underside } from './roofplan.js';
import { chordDepth } from './rooflayers.js';
import { exposure } from './roofgable.js';
import { stepLining, stepWall } from './stepwall.js';
import { ROLE } from '../../core/roles.js';
import { clsOf } from '../common.js';

/**
 * The gables of strip g.s above the lower strips next to it: framed (g.stepFramed[e], g.stepOut[e] how far the studs
 * stand out past the step) or, where the studs find no place, reported.
 * @param {any} R the roof of this strip @param {any} [out] roof output (stepwall.js) @param {{ zU: Function, zT: Function, s: any, cm: number, stepFramed?: boolean[], stepOut?: number[] }} g
 */
export function stepGable(h, R, g, out = {}) {
  const { b } = h, { s } = g;
  g.stepFramed = [false, false]; g.stepOut = [0, 0];
  for (const e of [0, 1]) {
    if (s.ends[e]?.strip == null || !exposure(h, R, g, e).length) continue;
    const nb = h.strips[s.ends[e].strip], tie = !!R.tie, pair = tie && [s, nb].some((x) => (R.tieStrips?.get(x.id) ?? R).collar?.pair);
    if (tie && (pair || endClear(s, e) + endClear(nb, 1 - e) !== CLEAR.wall + CLEAR.open)) {
      b.message('warning', `Roof strip ${s.id + 1}: the part of its gable above the lower roof next to it is drawn and counted, not framed: ${pair ? 'the pairs of collar ties fill the place between the end rafters' : 'both strips have a wall of their own at the step, their end rafters stand too far apart for studs'}; it needs a beam or a gable truss – ask the structural engineer.`, 'roof.step');
      if (tie && !R.coldTie && h.project.heated) stepLining(h, R, g, e, nb, out);
      continue;
    }
    g.stepFramed[e] = true; if (tie) g.stepOut[e] = CLEAR.open;
    const studs = frame(h, R, g, e, nb, tie);
    if (tie && !R.coldTie && h.project.heated && studs.length) stepWall(h, R, g, e, nb, kneesAt(h, R, e ? s.a1 : s.a0), studs, out);
  }
}

/** The studs of one end. x counts from the step into the strip, whichever end it is. */
function frame(h, R, g, e, nb, tie) {
  const { H } = h, { s, zU, zT, cm } = g, A = R.A, sg = e ? -1 : 1, E = e ? s.a1 : s.a0, S = s.ends[e], hr = chordDepth(R, s) / R.ca, hN = chordDepth(R, nb) / R.ca;
  const zN = (c) => underside(nb, H, R.tan)(c) + R.lift, cN = (nb.c0 + nb.c1) / 2, at = (x) => E + sg * x, low = (x0, x1) => Math.min(at(x0), at(x1));
  const top = tie ? zT : zU, made = [];
  // a line of the roof from c0 to c1, with the ridge where the stud is under it
  const line = (f, c0, c1, r) => [[c0, f(c0)], ...(r > c0 + 0.5 && r < c1 - 0.5 ? [[r, f(r)]] : []), [c1, f(c1)]];
  for (const c of places(R, g, e, tie, tie && !R.coldTie ? kneesAt(h, R, E) : [], tie && !R.coldTie ? lowest(h, zN, nb, R.tan) : null)) {
    const c0 = c - 22.5, c1 = c + 22.5, over = c0 >= S.c0 && c1 <= S.c1;
    if (!over && ((c1 > S.c0 && c0 < S.c1) || (tie && !R.coldTie))) continue;          // half over the edge of the lower roof
    if (Math.min(top(c0) - (over ? zN(c0) + hN : H), top(c1) - (over ? zN(c1) + hN : H)) < 150) continue;
    const flat = tie ? !over : over, w = flat ? 47.5 : 22.5, u0 = c - w, u1 = c + w, bot = over ? line(zN, u0, u1, cN) : [[u0, H], [u1, H]], up = line(top, u0, u1, cm);
    const [x0, x1] = tie ? (over ? [-CLEAR.open, CLEAR.wall] : [CLEAR.wall - 45, CLEAR.wall]) : over ? [0, 45] : [0, 95], a = low(x0, x1), deep = tie && over ? 120 : 95;
    const L = Math.max(...up.map((p) => p[1])) - Math.min(...bot.map((p) => p[1]));
    A.part('Gable stud', `45x${deep}`, [...bot, ...up.reverse()].map(([y, z]) => [a, y, z]), [1, 0, 0], [0, 0, 1], { groups: ['structural'], across: !flat, role: ROLE.gableStud, origin: 'rule:roof.stepGable', element: `roof/${s.id}/step/${e}/${Math.round(c)}`, length: L,
      note: over ? `at the step to roof strip ${nb.id + 1}: ${tie ? 'between the end rafters of the two strips, screwed to both' : 'under the end rafter, its foot lapped on the face of the end rafter of the lower strip'}; ends cut along the roof` : `on the ${tie ? 'edge joist' : 'top plate'} of the wall beside roof strip ${nb.id + 1}, top cut along the rafter` });
    made.push({ c, L, h: flat ? 45 : deep });
    fix(A, { c, at, sg, over, tie, H, zN, zU, hr, hN });
  }
  if (made.length) check(h, R, s, nb, e, made, tie);
  return made.map((m) => m.c);
}

/** The walls of the upper storey along the ridge that end at the step (knee walls, and those up to the ceiling), as bands [c0, c1, top]: no stud or batten through them. */
export function kneesAt(h, R, E) {
  const top = h.levels?.at(-1), z = (w) => (top?.z ?? 0) + (w.top ? Math.max(...w.top.map((p) => p[1])) : top?.H ?? 0);
  return h.walls.filter((w) => !w.exterior && Math.abs(R.F.ac(w.a)[1] - R.F.ac(w.b)[1]) < 1 && [w.a, w.b].some((P) => Math.abs(R.F.ac(P)[0] - E) < 150)).map((w) => {
    const c = R.F.ac(w.a)[1], t = Math.max(...w.layers.flatMap((l) => [Math.abs(l.p), Math.abs(l.q)]));
    return [c - t, c + t, z(w)];
  });
}

/**
 * How far out a stud on the lower roof can stand: its foot over a wall of the upper storey at the step, whose top is never
 * lower than 150 mm above the floor (ceilingline.js tieLine). [from, to] in c.
 */
function lowest(h, zN, nb, tan) {
  const d = (h.levels.at(-1).z + 155 - zN(nb.c0)) / tan + 47.5;
  return [nb.c0 + d, nb.c1 - d];
}

/** Where the studs go: c/c 600 from the eaves; on a ridge beam one on each side of a beam or post in the way; beside a knee wall that ends there. */
function places(R, g, e, tie, knees, room = null) {
  const { s } = g, out = [], lines = tie ? [] : R.strip.get(s.id).lines.map((l) => ({ c: l.c, w: Math.max(l.beam.width, ...l.posts.map((p) => p.pd ?? 0)) / 2 + 55 }));
  const S = s.ends[e], over = (c) => c - 22.5 >= S.c0 && c + 22.5 <= S.c1;
  for (let x = s.c0 + 300; x < s.c1 - 200; x += 600) {
    const c = room && over(x) ? Math.max(room[0], Math.min(room[1], x)) : x;
    const l = lines.find((x) => Math.abs(x.c - c) < x.w);
    const k = knees.find((x) => c + 23 > x[0] && c - 23 < x[1]);
    out.push(...(l ? [l.c - l.w, l.c + l.w] : k ? [c < g.cm ? k[1] + 25 : k[0] - 25] : [c]));
  }
  // clear of the knee wall of a mono-pitch roof
  return out.filter((c) => !(g.keep ?? []).some(([p, q]) => c + 23 > p && c - 23 < q)).filter((c, i, list) => i === 0 || c - list[i - 1] > 100);
}

/** The screws of one stud: into both end rafters, or into the wall and the rafter. */
function fix(A, { c, at, sg, over, tie, H, zN, zU, hr, hN }) {
  const scr = (x, z, dir, o) => A.screw([at(x), c, z], dir, { type: 'structural_screw_6', ...o });
  if (tie) for (const k of [0.3, 0.7]) scr(CLEAR.wall + 45, zU(c) + k * hr, [-sg, 0, 0], { through: 45, receive: over ? 120 : 45, penetration: over ? 60 : 35, label: 'end rafter – gable stud at the step' });
  else scr(22.5, zU(c) + hr, [0, 0, -1], { type: 'structural_screw_8', through: hr, receive: 200, penetration: 60, label: 'rafter – gable stud (from above)' });
  if (!over) scr(tie ? 32 : 22.5, H + 40, [0, 0, -1], { through: 40, receive: 45, penetration: 35, label: tie ? 'gable stud – edge joist (toe screws)' : 'gable stud – top plate (toe screws)' });
  else if (tie) for (const k of [0.3, 0.7]) scr(-CLEAR.open - 45, zN(c) + k * hN, [sg, 0, 0], { through: 45, receive: 120, penetration: 60, label: 'end rafter of the lower strip – gable stud at the step' });
  else for (const k of [0.3, 0.7]) scr(45, zN(c) + k * hN, [-sg, 0, 0], { through: 45, receive: 45, penetration: 35, label: 'gable stud at the step – end rafter of the lower strip' });
}

/**
 * By calculation: the tallest stud of each kind under the wind on the gable (zone A) with the end rafter on it, and the
 * two end rafters, tied together by the studs: half of the two half bays of roof and of the gable, against a whole bay.
 */
function check(h, R, s, nb, e, made, tie) {
  const { rules, loads, project, H } = h, S = rules.structure, W = S.wind, C = S.combination, site = project.site ?? {}, gd = S.safety.gamma_d[loads.safetyClass], sp = 600, checks = [];
  for (const deep of [120, 95, 45]) {
    const of = made.filter((m) => m.h === deep); if (!of.length) continue;
    const L = Math.max(...of.map((m) => m.L));
    const qw = (peakPressure(S, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, (H + L) / 1000).qp * (Math.abs(W.cpe.A) + W.cpi.pressure) * sp) / 1000;
    const G = (loads.gRoof * 0.6 * sp) / 1000 / R.ca, Q = (loads.snow.s * 0.6 * sp) / 1000;
    const r = stud(S, { cls: clsOf(h, Math.max(95, deep)), b: deep === 45 ? 95 : 45, h: deep, L, serviceClass: loads.serviceClass, combos: [
      { name: 'wind leading, snow', N: gd * (C.g_610b * G + C.q * loads.snow.psi0 * Q), q: gd * C.q * qw, duration: W.duration },
      { name: 'snow leading, wind', N: gd * (C.g_610b * G + C.q * Q), q: gd * C.q * W.psi0 * qw, duration: W.duration }] });
    checks.push(...r.checks.map((c) => ({ ...c, check: `${deep === 45 ? 'flat' : 'on edge'}, ${Math.round(L)} mm – ${c.check}` })));
  }
  const bay = tie ? rules.framing.house_roof.ceiling_tie.joist_spacing_mm : rules.framing.roof.rafter_spacing_mm, roof = loads.gRoof + loads.snow.s, reach = tie ? CLEAR.wall + CLEAR.open : 0;
  const wall = 0.5 * Math.max(...made.map((m) => m.L)) / 1000;          // kN/m: studs, battens, cladding, wind barrier 0.5 kN/m²
  const u = ((roof * (bay + reach)) / 1000 + wall) / 2 / ((roof * bay) / 1000);
  checks.push({ check: 'load on each of the two end rafters against that on a rafter in the roof', ref: 'EN 1995-1-1 6.1.6', value: u, limit: 1, u, unit: '' });
  result(h.b, 'stud', `Gable at the step, roof strip ${s.id + 1} above strip ${nb.id + 1}`, `${made.length} studs 45 × ${Math.max(95, ...made.map((m) => m.h))} ${clsOf(h, Math.max(95, ...made.map((m) => m.h)))} c/c ${sp}, the tallest ${Math.round(Math.max(...made.map((m) => m.L)))} mm, ${tie ? 'between the end rafters of the two strips' : 'under the end rafter, lapped on the end rafter of the lower strip'}; the end rafter and the wind on the gable`,
    checks.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })), 'a gable truss or deeper studs – ask the engineer.', 'strength.stud');
}
