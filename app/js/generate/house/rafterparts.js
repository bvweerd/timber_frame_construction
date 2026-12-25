// The parts a rafter roof shares between its forms (roof.js on a ridge beam, monorafters.js under a mono-pitch roof):
// the seat of a rafter on the top plate, the ridge beam and the purlins on their posts, the studs of the gables.
import { stud } from '../../structure/timber.js';
import { result } from './bracing.js';
import { refOf } from './plan.js';
import { beamTop } from './ridgebeam.js';
import { gableWindow } from './roofgable.js';
import { inWindow, studFrom } from './gableframe.js';
import { ROLE } from '../../core/roles.js';

/** The post of a ridge beam or purlin that uses most of its capacity: buckling about its weak axis (EN 1995-1-1 6.3.2). */
function postCheck(h, s, tall) {
  const S = h.rules.structure, all = tall.filter((x) => x.p.N > 0 && x.L > 0).map(({ p, L }) => {
    const r = stud(S, { cls: 'GL30c', b: p.pd, h: p.pw, L, serviceClass: h.loads.serviceClass, combos: [{ name: 'snow', N: p.N, q: 0, duration: S.snow.duration }] });
    return { p, L, c: r.checks[0], r };
  });
  if (!all.length) return;
  const { p, L, c, r } = all.reduce((x, y) => (y.c.u > x.c.u ? y : x));
  result(h.b, 'stud', s.mono ? `Posts under the purlins, roof strip ${s.id + 1}` : `Posts under the ridge beam and purlins, roof strip ${s.id + 1}`, `worst ${p.name}: limträ ${p.section.replace('x', ' × ')} GL30c, ${Math.round(L)} mm, N = ${p.N.toFixed(1)} kN, kc ${r.kc.toFixed(2)}`,
    [{ ...c, check: 'post: buckling about its weak axis', value: Math.round(c.u * 100) / 100 }], 'a wider post or one more support of the beam is needed – ask the engineer.', 'strength.stud');
}

/**
 * The seat of a rafter on the top plate: a bevelled block in its plane on the whole depth of the plate (the rafter runs
 * above the plate, clear of the cladding, and rises over it: without the block it would touch nothing; practice).
 */
export function seat(h, R, { s, zU }, a, sd) {
  const A = R.A;
  const { H } = h, w = h.walls.filter((x) => x.exterior).find((x) => Math.abs(R.F.ac(x.a)[1] - (sd < 0 ? s.c0 : s.c1)) < 2 && Math.abs(R.F.ac(x.b)[1] - (sd < 0 ? s.c0 : s.c1)) < 2);
  const t = Number(refOf(w ?? h.walls.find((x) => x.exterior))?.stud?.split('x')[1] ?? 95), c0 = sd < 0 ? s.c0 : s.c1, c1 = c0 - sd * t, hi = Math.round(zU(c1) - H);
  if (zU(c0) - H < 1 && hi < 1) return;
  A.part('Rafter seat (bevelled block)', `45x${t}`, [[a, c0, H], [a, c1, H], [a, c1, zU(c1)], [a, c0, zU(c0)]], [1, 0, 0], [0, 1, 0], { groups: ['structural'], role: ROLE.heelBlock, origin: 'rule:roof.seat', element: `roof/${s.id}/seat/${Math.round(a)}/${sd}`, length: t, angleA: R.pitch, note: `under the rafter on the top plate, ${Math.round(zU(c0) - H)} to ${hi} mm high, cut to the pitch; it brings the load of the rafter into the plate` });
  // a block too thin for toe screws (a low mono-pitch roof, the head would be above it): two screws from its top straight
  // down into the plate, before the rafter goes on
  const thin = zU(c0 - sd * t * 0.35) - H, cm = c0 - sd * t * 0.5, zm = zU(cm) - H;
  if (thin < 34 && zm >= 10) for (const x of [12, 33]) A.screw([a + x, cm, H + zm], [0, 0, -1], { through: zm, receive: 45, penetration: 30, type: 'structural_screw_5', label: 'rafter seat – top plate (from above)' });
  else for (const side of [0, 1]) A.screw([a + side * 45, c0 - sd * t * (side ? 0.35 : 0.7), H + 30], [side ? -0.5 : 0.5, 0, -Math.sqrt(0.75)], { through: 34.6, receive: 52, penetration: 35, type: 'structural_screw_6', label: 'rafter seat – top plate (toe screws)' });
}

/**
 * The rafter anchor (170 high) holds the seat to the plate; where it reaches less than 60 mm up the rafter (too few nails),
 * a nailing plate on the side ties the rafter to the seat, on both sides when the anchor leaves room for it (wind uplift).
 */
export function seatPlates(h, R, { s, zU }, a, sd) {
  const { b, H } = h, c0 = sd < 0 ? s.c0 : s.c1, up = (d) => zU(c0 - sd * d) - H, t = b.parts.at(-1)?.role === ROLE.heelBlock ? b.parts.at(-1).length : 0;
  if (!t || 125 - up(60) >= 60) return;
  const at = Math.min(135, t - 50);
  for (const side of at >= 130 ? [0, 1] : [0]) b.hardware({ id: 'nail_plate', pos: R.A.p(a + side * 45, c0 - sd * at, H + up(at)), n: R.F.along.map((x) => (side ? x : -x)), axis: [0, 0, 1], size: [160, 100, 1.5], label: 'nailing plate', note: 'rafter to its seat at the eaves (wind uplift)' });
}

/**
 * One span of a purlin of solid timber (ridgebeam.js beamContext): its planks of 45 on edge side by side, each in one
 * piece from post to post (the long lengths where the usual stock is too short), screwed together in two rows; with
 * three planks the outer two are screwed into the middle one from both faces.
 */
function solidPurlin(h, R, s, l, a0, a1, zt, i) {
  const { b } = h, A = R.A, cat = b.cat, { c } = l, { plies, section, depth: ld, width: lw } = l.beam, P = h.rules.structure.purlin.solid;
  const long = a1 - a0 > cat.maxLengthOf('structural', section) - 2 * cat.endTrim - cat.kerf;
  for (let k = 0; k < plies; k++) A.box('Purlin', section, [a0, c - lw / 2 + 45 * k, zt - ld], [a1, c - lw / 2 + 45 * (k + 1), zt], { groups: [long ? 'structural_long' : 'structural'], role: ROLE.purlin, origin: 'rule:roof.purlin', element: `roof/${s.id}/purlin/${l.letter}/${i}/${k}`, note: `plank ${k + 1} of ${plies}, screwed together; joints over the posts` });
  const faces = plies > 2 ? [-1, 1] : [-1];
  for (const sd of faces) for (let a = a0 + P.screw_step_mm / 2, r = 0; a < a1 - 100; a += P.screw_step_mm, r++) for (let j = 0; j < P.screw_rows; j++) {
    A.screw([a + (r % 2 ? 50 : 0), c + (sd * lw) / 2, zt - ld * (j + 1) / (P.screw_rows + 1)], [0, -sd, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: `purlin ${l.letter}: planks together (${plies} × 45), c/c ${P.screw_step_mm}` });
  }
}

/**
 * The ridge beam and the purlins (*åsar*) of a strip on their posts: each beam under the lower edge of the rafters over
 * it, the posts on the top plates (or a gable window header), screwed and with angle brackets; the worst post checked.
 * zb: the top of the ridge beam (unused without one).
 */
export function beamsAndPosts(h, R, g, info, zb) {
  const { b, H } = h, { s, cm } = g, A = R.A, bw = info.beam?.width ?? 0, bd = info.beam?.depth ?? 0;
  /** @type {{ p: any, L: number }[]} */ const tall = [];
  for (const l of info.lines) {
    const ridge = l.kind === 'ridge', c = l.c, lw = l.beam.width, ld = l.beam.depth, zt = ridge ? zb : beamTop(s, h, R, c, lw);
    l.sup.slice(1).forEach((a1, i) => {
      const a0 = l.sup[i];
      if (ridge) A.box('Ridge beam', l.beam.section, [a0, cm - bw / 2, zb - bd], [a1, cm + bw / 2, zb], { groups: ['glulam'], role: ROLE.ridgeBeam, origin: 'rule:roof.ridgeBeam', element: `roof/${s.id}/ridgeBeam/${i}` });
      else if (l.beam.kind === 'solid') solidPurlin(h, R, s, l, a0, a1, zt, i);
      else A.box('Purlin', l.beam.section, [a0, c - lw / 2, zt - ld], [a1, c + lw / 2, zt], { groups: ['glulam'], role: ROLE.purlin, origin: 'rule:roof.purlin', element: `roof/${s.id}/purlin/${l.letter}/${i}`, note: 'joints over the posts' });
    });
    const what = ridge ? 'ridge beam' : 'purlin';
    for (const p of l.posts) {
      if (l.beam.plate) b.hardware({ id: 'bearing_plate', pos: A.p(p.a0 + p.pw / 2, c, zt - ld), n: [0, 0, 1], axis: R.F.along, size: [h.rules.structure.bearing_plate.length_mm, lw, h.rules.structure.bearing_plate.thickness_mm], label: 'steel bearing plate', note: `under the ${what}, on its posts` });
      // an interior wall that runs up to the sloping ceiling carries the beam on its post studs and top plate
      if (p.w.top) {
        for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * lw / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `wall ${p.w.id} – ${what}` });
        continue;
      }
      if (!p.section) continue;                     // no post fits: reported by ridgebeam.js
      const zf = p.zFoot ?? H;
      tall.push({ p, L: zt - ld - zf });
      A.box(ridge ? 'Ridge post' : 'Purlin post', p.section, [p.a0, c - p.pd / 2, zf], [p.a0 + p.pw, c + p.pd / 2, zt - ld], { groups: ['glulam'], role: ridge ? ROLE.ridgePost : ROLE.purlinPost, origin: 'rule:roof.post', element: ridge ? `roof/${s.id}/post/${Math.round(p.a0)}` : `roof/${s.id}/purlinPost/${l.letter}/${Math.round(p.a0)}` });
      // two screws each end: beside each other across the beam, or along it on a wall along the beam (a post on its top plate)
      for (const [da, dc] of [-1, 1].map((k) => (p.along ? [(k * p.pw) / 4, 0] : [0, (k * Math.min(p.pd, lw)) / 4]))) {
        A.screw([p.a0 + p.pw / 2 + da, c + dc, zf + 40], [0, 0, -1], { through: 40, receive: p.zFoot ? 90 : 45, penetration: 40, type: 'structural_screw_6', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${p.zFoot ? 'gable window header' : 'top plate'} (toe screws + angle brackets)` });
        A.screw([p.a0 + p.pw / 2 + da, c + dc, zt - ld - 40], [0, 0, 1], { through: 40, receive: ld, penetration: 100, type: 'structural_screw_8', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what} (toe screws + angle brackets)` });
      }
      for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * p.pd / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what}` });
      for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * p.pd / 2, zf), nA: A.d(0, sd, 0), nB: [0, 0, 1], note: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${p.zFoot ? 'gable window header' : 'top plate'}` });
    }
  }
  postCheck(h, s, tall);
}

/**
 * The studs in the exterior gables under the end rafters, clear of the posts and the gable windows; skip(c0, c1): more
 * places to keep clear (the knee wall of a mono-pitch roof).
 */
export function gableStuds(h, R, g, info, hr, xs, winsAt, skip = (c0, c1) => false) {
  const { H } = h, { s, zU } = g, A = R.A, STRUCT = { groups: ['structural'] };
  // studs in the exterior gables under the end rafters, clear of the post
  for (const e of [0, 1]) {
    if (s.ends[e]) continue;
    const a = e === 0 ? xs[0] : xs[xs.length - 1], posts = info.lines.map((l) => ({ c: l.c, p: l.posts[e === 0 ? 0 : l.posts.length - 1] }));
    const wins = winsAt[e], aS = studFrom(a, e);
    for (const o of wins) gableWindow(h, R, g, a, o, hr, e);
    for (let c = s.c0 + 300; c < s.c1 - 200; c += 600) {
      const c0 = c - 22.5, c1 = c + 22.5;
      if (posts.some(({ c: pc, p }) => c1 > pc - p.pd / 2 - 10 && c0 < pc + p.pd / 2 + 10)) continue;
      if (inWindow(wins, c0, c1) || skip(c0, c1)) continue;
      const zt = Math.min(zU(c0), zU(c1));
      if (zt - H < 150) continue;
      A.part('Gable stud', '45x95', [[aS, c0, H], [aS, c1, H], [aS, c1, zU(c1)], [aS, c0, zU(c0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, across: true, role: ROLE.gableStud, origin: 'rule:roof.gableStud', element: `roof/${s.id}/gable/${e}/${Math.round(c)}`, length: Math.max(zU(c0), zU(c1)) - H, note: 'top cut sloping under the rafter' });
      A.screw([a + 22.5, c, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – top plate (toe screws)' });
      A.screw([a + 22.5, c, zU(c) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
    }
  }
}
