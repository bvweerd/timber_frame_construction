// The ends of the studs of the outer walls under the wind: the screws through the plates into the end of a stud, chosen by the
// calculation: two as in practice, two ø6, four, or an angle bracket at each end.
import { refOf, topAt } from './plan.js';
import { result } from './bracing.js';
import { screw, worst } from './planks.js';
import { bracket, thicker, kingEnds, kingEndSteps, placeKingEnds, room, ROOM } from './kingends.js';

const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;
const at = (/** @type {any} */ h) => ((h.levels?.length ?? 1) > 1 ? (h.onFloor ? ', upper storey' : ', ground storey') : '');
/** Four screws in a row in the depth of a stud: 25 (5d) between them and 50 (10d) to the edges of the plate (EN 1995-1-1 table 8.2). */
const DEPTH_FOR_FOUR = 190, OFF = 45;

/** The suction on the studs of an outer wall near a corner (kN/m², design). @param {any} h */
const suctionOf = (h) => { const S = h.rules.structure, W = S.wind; return S.safety.gamma_d[h.loads.safetyClass] * S.combination.q * h.loads.wind.qp * (Math.abs(W.cpe.A) + W.cpi.pressure); };

/**
 * Before the walls are framed (openings.js): does a stud of the grid stand so close beside a king stud of this opening that no
 * bracket fits between them, where the screws alone do not hold the wind on half the opening?
 * @param {any} h @param {any} w wall @param {any} o opening as in the project @param {number} jacks @param {number} H height of the wall (mm)
 */
export function kingsCramped(h, w, o, jacks, H) {
  if (!h.loads?.wind) return false;
  const S = h.rules.structure, l = refOf(w), [ts, depth] = l.stud.split('x').map(Number), cls = h.b.cat.calcClass(l.stud), k = (1 + jacks) * ts, s = l.spacing, off = l.stagger ?? 0;
  const R = (depth >= DEPTH_FOR_FOUR ? 5 : 2) * screw(S, 'structural_screw_6', cls, ts, 55, h, S.wind.duration, true);
  const mid = w.len / 2 + o.centre, left = mid - o.width / 2 - k - off - ts / 2, right = mid + o.width / 2 + k - off + ts / 2;
  const top = w.top ? Math.max(topAt(w, left), topAt(w, right + off)) : H;
  // the gap to the last stud of the grid before it (one nearer than 5 mm is left out, frame.js)
  return [left - Math.floor((left - 5) / s) * s, Math.ceil((right + 5) / s) * s - right].some((gap) => gap < ROOM && (suctionOf(h) * ((o.width / 2 + k + gap / 2) / 1000) * (top / 1000)) / 2 > R);
}

/** Choose the joint of the studs of every outer wall of a storey and check it; what is more than two screws goes in h.studEnds, the king studs (kingends.js) in h.kingEnds. @param {any} h @param {Map<string, any>} members per wall */
export function studEnds(h, members) {
  const { b, rules } = h, S = rules.structure, W = S.wind, dur = W.duration, rows = [], kings = [];
  const suction = suctionOf(h);
  h.studEnds = []; h.kingEnds = [];
  for (const w of h.walls.filter((/** @type {any} */ x) => x.exterior)) {
    const l = refOf(w), [ts, depth] = l.stud.split('x').map(Number), cls = b.cat.calcClass(l.stud), L = w.top ? Math.max(...w.top.map((/** @type {number[]} */ [, z]) => z)) : h.H;
    const F = (suction * (l.spacing / 1000) * (L / 1000)) / 2, one = screw(S, 'structural_screw_5', cls, ts, 55, h, dur, true), into = screw(S, 'structural_screw_6', cls, ts, 55, h, dur, true);
    // the edge fasteners of the sheets do not count: this force pulls them out instead of shearing them, and they hold the racking and the uplift already
    kings.push(...kingEnds(h, w, members.get(w.id).ref, { one, into, tie: screw(S, 'structural_screw_5', cls, ts, 35, h, dur), line: suction, four: depth >= DEPTH_FOR_FOUR, ts, depth, spacing: l.spacing, H: L }));
    const tries = [...(depth >= DEPTH_FOR_FOUR ? [2, 4] : [2]).flatMap((n) => [{ n, six: false, R: n * one }, { n, six: true, R: n * into }]), { n: 0, six: false, R: S.anchors.angle_bracket_shear }];
    const t = tries.find((x) => F <= x.R) ?? tries.reduce((p, q) => (q.R > p.R ? q : p));
    if (t.n !== 2 || t.six) h.studEnds.push({ wall: w.id, n: t.n, six: t.six });
    rows.push({ check: t.n ? `end of a stud under the wind on ${t.n === 4 ? 'four' : 'two'} screws ø${t.six ? 6 : 5} (wall ${w.id})` : `end of a stud under the wind on an angle bracket 70 (wall ${w.id})`,
      ref: t.n ? 'EN 1995-1-1 8.3.1.2 (4), 8.7.1' : 'EN 1995-1-1 8.2.3, product data', value: r2(F), limit: r2(t.R), u: F / t.R, unit: 'kN' });
  }
  if (rows.length) result(b, 'joint', `Stud ends${at(h)}`, 'the joints of the studs with the top and bottom plates', [worst(rows)], 'studs closer together or a lower wall – ask the engineer.', 'strength.stud');
  if (kings.length) result(b, 'joint', `King stud ends${at(h)}`, 'the joints of the king studs with the top and bottom plates', [worst(kings)], 'a narrower opening, or move it so that no other stud stands close beside its king stud – ask the engineer.', 'strength.stud');
}

/** The extra screws and the brackets of studEnds, at both ends of every full stud. @param {any} h ground storey @param {Record<string, any>} axesOf @param {Map<string, any>} members */
export function placeStudEnds(h, axesOf, members) {
  placeKingEnds(h, axesOf, members);
  const four = [], six = [], brackets = [];
  for (const lv of h.levels ?? [h]) for (const x of lv.studEnds ?? []) {
    const A = axesOf[x.wall], m = members.get(x.wall), l = m.refLayer, ts = Number(l.stud.split('x')[0]), vm = (l.p + l.q) / 2;
    const plates = m.ref.filter((/** @type {any} */ q) => /Plate$/.test(q.role)), top = Math.max(...m.ref.map((/** @type {any} */ q) => q.z1));
    // over a joint in the plate one screw in each piece
    const spread = (/** @type {string} */ role, /** @type {number} */ u) => (plates.some((/** @type {any} */ p) => p.role === role && [p.u0, p.u1].some((e) => Math.abs(e - u) < 1)) ? ts / 4 : 0);
    (!x.n ? brackets : x.six ? six : four).push(x.wall);
    for (const s of m.ref.filter((/** @type {any} */ q) => /[sS]tud$/.test(q.role) && !/^(king|jack)Stud$/.test(q.role) && q.u1 - q.u0 < 100 && q.z1 - q.z0 > 1000)) {
      const u = (s.u0 + s.u1) / 2, w = lv.walls.find((/** @type {any} */ y) => y.id === x.wall), raked = w?.top;
      const ends = [...(Math.abs(s.z0 - ts) < 2 ? [['bottomPlate', s.z0, 1]] : []), ...(raked || Math.abs(s.z1 + ts - top) < 2) ? [['topPlate', s.z1, -1]] : []];
      for (const [role, z, d] of /** @type {[string, number, number][]} */ (ends)) {
        if (!x.n) { const dir = room(m.ref, s.u1, 1, z + d * ts / 2) || !room(m.ref, s.u0, -1, z + d * ts / 2) ? 1 : -1; bracket(h.b, A, { w, u: dir > 0 ? s.u1 : s.u0, v: vm, z: s.poly && d < 0 ? s.poly[dir > 0 ? 2 : 3][1] : z, dir, d, note: `at both ends of the studs of the outer walls, for the wind: wall ${x.wall}` }); continue; }
        const o = spread(role, u), face = (/** @type {number} */ y) => (raked && d < 0 ? topAt(w, y) : z - d * ts);
        if (x.six) thicker(h.b, A, [u, vm, face(u)], d);
        if (x.n < 4) continue;
        for (const k of [-1, 1]) h.b.screw({ pos: A.p(u + k * o, vm + k * OFF, face(u + k * o)), dir: A.d(0, 0, d), through: ts, receive: s.z1 - s.z0, penetration: 60, type: x.six ? 'structural_screw_6' : 'structural_screw_5', label: 'stud end: third and fourth screw, for the wind' });
      }
    }
  }
  const list = (/** @type {string[]} */ v) => [...new Set(v)].join(', ');
  if (four.length) h.b.message('info', `Stud ends: the wind asks for four screws ø5 instead of two through the top and the bottom plate into every stud of the walls ${list(four)}, in one row across the plate, 50 mm from its edges and about 30 apart; they are on the shopping list.`, 'strength.joint');
  if (six.length) h.b.message('info', `Stud ends: the wind asks for screws ø6 instead of ø5 through the top and the bottom plate into every stud of the walls ${list(six)}; they are on the shopping list.`, 'strength.joint');
  if (brackets.length) h.b.message('info', `Stud ends: the wind asks for an angle bracket 70 with 4 + 4 anchor nails at the top and the bottom of every stud of the walls ${list(brackets)}, beside the two screws; they are on the shopping list.`, 'strength.joint');
}

/** The step for them, after the walls. @param {any} h */
export function studEndStep(h) {
  kingEndSteps(h);
  const all = (h.levels ?? [h]).flatMap((/** @type {any} */ lv) => lv.studEnds ?? []), of = (/** @type {boolean} */ screws, six = false) => all.filter((/** @type {any} */ x) => !!x.n === screws && !!x.six === six).map((/** @type {any} */ x) => x.wall).join(', ');
  if (of(true)) h.b.step('stud_ends', `Stud ends against the wind, while the walls lie flat: four screws ø5 instead of two through each plate into every stud of the walls ${of(true)}.`);
  for (const n of [2, 4]) { const at = all.filter((/** @type {any} */ x) => x.six && x.n === n).map((/** @type {any} */ x) => x.wall).join(', '); if (at) h.b.step('stud_ends', `Stud ends against the wind, while the walls lie flat: ${n} screws ø6 instead of two ø5 through each plate into every stud of the walls ${at}, pre-drilled.`); }
  if (of(false)) h.b.step('stud_ends', `Stud ends against the wind, while the walls lie flat: an angle bracket 70 at the top and the bottom of every stud of the walls ${of(false)}, 4 + 4 anchor nails each.`);
}
