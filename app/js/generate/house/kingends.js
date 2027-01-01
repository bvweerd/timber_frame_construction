// The ends of the king studs of the outer walls under the wind: beside an opening they take half of it and half a bay
// (stability.js sideStuds), so their joints are chosen by their own calculation: the two screws of every stud,
// two ø6, four or five screws, or one or two angle brackets. Beside a door the king stud stands beside the end of
// the bottom plate, not on it: screws through it into that end, or brackets on the plate.
import { topAt } from './plan.js';

/** What a bracket 70 needs beside a stud, its width, and how far from the middle of the wall it stands (beside a hold-down where the wall is deep enough). */
export const ROOM = 72;
/** Most screws ø6 in a row across the plate, pre-drilled: 4 d apart and 7 d from the edges (EN 1995-1-1 table 8.2): three in 145, five in 190; where they stand from the middle. */
export const ROW = (/** @type {number} */ depth) => (depth >= 190 ? 5 : depth >= 132 ? 3 : 2);
export const inRow = (/** @type {number} */ n, /** @type {number} */ depth) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * Math.min(30, (depth - 84) / (n - 1)));
const WIDTH = 55, offset = (/** @type {number} */ depth) => Math.max(0, Math.min(60, depth / 2 - 32));

/** The king studs of an opening: u0 … u1, the side away from the opening (dir) and that face. @param {any} o @param {number} ts */
const kings = (o, ts) => [{ u0: o.u0 - o.k, u1: o.u0 - o.k + ts, dir: -1, face: o.u0 - o.k }, { u0: o.u1 + o.k - ts, u1: o.u1 + o.k, dir: 1, face: o.u1 + o.k }];

/** Is there room for a bracket on this side of a stud: the plate runs on and no other stud stands close? @param {any[]} ref members of the layer @param {number} face @param {number} dir @param {number} z height of the bracket */
export function room(ref, face, dir, z) {
  const a = Math.min(face, face + dir * ROOM) + 1, c = Math.max(face, face + dir * ROOM) - 1;
  const plates = ref.filter((m) => /Plate$/.test(m.role) && Math.abs((m.z0 + m.z1) / 2 - z) < 700);
  return plates.some((m) => m.u0 <= a && m.u1 >= c) && !ref.some((m) => !/Plate$/.test(m.role) && m.u0 < c && m.u1 > a && m.z0 < z + 60 && m.z1 > z - 60);
}

/** A bracket 70 in the corner of a stud and a plate; under a sloping top plate its leg is bent to the slope. @param {any} b @param {any} A @param {{ w: any, u: number, v: number, z: number, dir: number, d: number, note: string }} x d: 1 on the bottom plate, -1 under the top plate */
export function bracket(b, A, { w, u, v, z, dir, d, note }) {
  const rise = d < 0 && w?.top ? topAt(w, u + dir * 60) - topAt(w, u + dir) : 0, l = Math.hypot(59, rise), c = 59 / l, s = rise / l;
  if (Math.abs(rise) < 1) { b.angleBracket({ c: A.p(u, v, z), nA: A.d(dir, 0, 0), nB: A.d(0, 0, d), width: WIDTH, note }); return; }
  const x = { id: 'angle_bracket_70', size: [70, WIDTH, 3], label: 'angle bracket 70', note: `${note}, bent to the slope` };
  b.hardware({ ...x, pos: A.p(u, v, z - 35), n: A.d(dir, 0, 0), axis: A.d(0, 0, -1) });
  b.hardware({ ...x, count: 0, pos: A.p(u + dir * 35 * c, v, z + 35 * s), n: A.d(dir * s, 0, -c), axis: A.d(dir * c, 0, s) });
}

/**
 * The king studs of an opening with what stands beside them: pack, a full stud tight against one (at a joint of the sheets), which
 * is screwed to it and works with it, the brackets on its free face; strip, the width of wall (mm) whose wind they take: half the
 * opening, the king and jack studs, that stud, and half the gap to the next full one.
 */
function packs(o, ref, ts, spacing) {
  const full = ref.filter((m) => /[sS]tud$|trimmer/.test(m.role) && m.u1 - m.u0 < 100 && m.z1 - m.z0 > 1800);
  // short ones too, above and under a noggin the user placed: no room for a stud more there
  const short = ref.filter((m) => /[cC]ripple/.test(m.role));
  return kings(o, ts).map((k) => {
    const gaps = (/** @type {number} */ face) => full.map((m) => ({ m, x: k.dir > 0 ? m.u0 - face : face - m.u1 })).filter((y) => y.x > -1).sort((a, c) => a.x - c.x);
    const beside = gaps(k.face)[0], pack = !!beside && beside.x < 5, face = pack ? k.face + k.dir * (ts + beside.x) : k.face, next = gaps(face)[0]?.x ?? spacing - ts;
    return { ...k, face, pack, gap: next, own: (o.u1 - o.u0) / 2 + o.k, strip: (o.u1 - o.u0) / 2 + o.k + (pack ? ts : 0) + Math.min(spacing - ts, next) / 2 , short: Math.min(...short.map((m) => (k.dir > 0 ? m.u0 - face : face - m.u1)).filter((x) => x > -1)) };
  });
}

/** The hold-downs on the floor at the end of the panel beside a king stud (stability.js, holdDowns), 0 without. @param {any} h @param {any} w @param {any} k */
function holdDownsAt(h, w, k) {
  const A = h.rules.structure.anchors, x = h.onFloor ? null : (h.pulls ?? []).find((/** @type {any} */ y) => y.wall === w.id && y.T > A.hold_down_from_kn && Math.abs((k.dir > 0 ? y.a : y.a + y.p) - k.face) < 60);
  return x ? Math.max(1, Math.ceil(x.T / A.hold_down)) : 0;
}

/**
 * The joints of the king studs of an outer wall, in h.kingEnds: { wall, opening, door, side, pack, top, foot }, top and foot
 * { n screws } or { brackets }. Returns the rows of the calculation.
 * @param {any} h @param {any} w wall @param {any[]} ref members of its carrying layer
 * @param {{ one: number, into: number, tie: number, line: number, four: boolean, ts: number, depth: number, spacing: number, H: number }} c
 *   one: a screw ø5 through a plate, into: a screw ø6 through the king stud into the end of a plate,
 *   tie: a screw ø5 from one stud into the next (kN); line: the wind (kN/m² design); four screws fit; H the height of the wall (mm)
 */
export function kingEnds(h, w, ref, { one, into, tie, line, four, ts, depth, spacing, H }) {
  const B = h.rules.structure.anchors.angle_bracket_shear, rows = [], r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;
  for (const o of h.openings.get(w.id) ?? []) for (const k0 of packs(o, ref, ts, spacing)) {
    const { strip } = k0, L = w.top ? topAt(w, (k0.u0 + k0.u1) / 2) : H, F = (line * (strip / 1000) * (L / 1000)) / 2, door = o.kind === 'door', holds = holdDownsAt(h, w, k0);
    const best = (/** @type {any[]} */ tries) => tries.find((x) => F <= x.R) ?? tries.reduce((p, q) => (q.R > p.R ? q : p));
    // (the edge fasteners of the sheathing do not count: studends.js)
    const choose = (/** @type {boolean} */ up, /** @type {any} */ k, /** @type {number} */ E) => {
      const beside = door && !up, r = beside ? into : one;
      // a stud beside it on its own two screws; what the king stud does not hold itself goes into that stud through four screws; the
      // studs set beside it for this on two screws ø6 each, screwed to it for what they take (endstuds.js)
      const more = (k.pack ? 2 * one : 0) + E * 2 * into, hold = (/** @type {number} */ R, /** @type {number} */ king) => (k.pack ? Math.min(R, ((king + 4 * tie) * strip) / k.own) : R);
      const screws = (four ? [2, 4] : [2]).flatMap((n) => (beside ? [r] : [one, into]).map((y) => ({ n, six: y === into, R: hold(n * y + more, n * y) })));
      // beside a hold-down only where the wall is deep enough for both, the brackets on the outside (holddowns.js)
      const free = room(ref, k.face, k.dir, up ? (w.top ? topAt(w, k.face) : H) - 1.5 * ts : 1.5 * ts) && (up || !holds || depth >= (holds + 1) * 60), list = depth >= 2 * WIDTH + 10 && (up || !holds || depth >= (holds + 2) * 60) ? [1, 2] : [1];
      // (with a stud more the bracket on that and the two screws ø6 of the king stud: nails and screws, both loaded across)
      // no room for brackets: three or five screws ø6
      const tries = [...screws, ...(free ? list.map((x) => (E ? { brackets: x, n: 2, six: !beside, R: x * B + 2 * into } : { brackets: x, R: hold(x * B, 0) })) : []), ...(ROW(depth) > 2 ? [{ n: ROW(depth), six: !beside, R: hold(ROW(depth) * into + more, ROW(depth) * into) }] : [])];
      return /** @type {any} */ (best(tries));
    };
    // where that is not enough: one to three studs more tight beside it, as far as the place to the next stud (and its hold-down) goes
    const most = Math.max(0, Math.min(3, Math.floor((Math.min(k0.gap, k0.short) - (holds ? 70 : 5)) / ts)));
    const all = Array.from({ length: most + 1 }, (_, E) => { const k = { ...k0, face: k0.face + k0.dir * E * ts }; return { E, top: choose(true, k, E), foot: choose(false, k, E) }; }), low = (/** @type {any} */ x) => Math.min(x.top.R, x.foot.R);
    const { E, top, foot } = all.find((x) => low(x) >= F) ?? all.reduce((p, q) => (low(q) > low(p) ? q : p)), k = k0;
    if (E) h.moreStuds.push({ wall: w.id, u0: k.dir < 0 ? k.face : k.u0, u1: k.dir > 0 ? k.face : k.u1, side: k.dir, more: E, N: 2 * F, n: k.pack ? 2 : 1, king: o.id });     // the wind at both ends
    h.kingEnds.push({ wall: w.id, opening: o.id, door, side: k.dir, pack: k.pack, top, foot, extra: E, out: !!holds, face: k.face + k.dir * E * ts });
    for (const [x, at] of /** @type {[any, string][]} */ ([[top, 'top'], [foot, 'foot']])) {
      const on = x.brackets && x.n ? (x.brackets > 1 ? 'two angle brackets 70 and two screws ø6' : 'an angle bracket 70 and two screws ø6') : x.brackets ? (x.brackets > 1 ? 'two angle brackets 70' : 'an angle bracket 70') : x.n === 5 ? 'five screws ø6' : x.n === 3 ? 'three screws ø6' : door && at === 'foot' ? (x.n === 4 ? 'four screws ø6' : 'two screws ø6') : x.n === 4 ? (x.six ? 'four screws ø6' : 'four screws ø5') : x.six ? 'two screws ø6' : 'two screws ø5', mm = Math.round(strip);
      const check = at === 'top' ? (E ? `top of a king stud beside opening ${o.id} with ${E} more beside it, wind on ${mm} mm: ${on}` : `top of a king stud beside opening ${o.id}, wind on ${mm} mm: ${on}`)
        : E ? `foot of a king stud beside opening ${o.id} with ${E} more beside it, wind on ${mm} mm: ${on}` : `foot of a king stud beside opening ${o.id}, wind on ${mm} mm: ${on}`;
      rows.push({ check, ref: x.brackets ? 'EN 1995-1-1 8.2.3, product data' : 'EN 1995-1-1 8.3.1.2 (4), 8.7.1', value: r2(F), limit: r2(x.R), u: F / x.R, unit: 'kN' });
    }
  }
  return rows;
}

/** Screws ø6 in the place of the two ø5 that frame.js drew through a plate into a stud, near P on the plate. @param {any} b @param {any} A @param {number[]} P u, v, z @param {number} d @param {boolean} [away] take them away */
export function thicker(b, A, P, d, away = false) {
  const at = A.p(P[0], P[1], P[2]), s = b.cat.chooseScrew('structural_screw_6', 105);
  const near = b.fixings.filter((/** @type {any} */ f) => f.type === 'structural_screw_5' && f.dir[2] * d > 0.99 && Math.abs(f.pos[0] - at[0]) < 22 && Math.abs(f.pos[1] - at[1]) < 22 && Math.hypot(f.pos[0] - at[0], f.pos[1] - at[1], f.pos[2] - at[2]) < 22);
  if (away) b.fixings = b.fixings.filter((/** @type {any} */ f) => !near.includes(f));
  else for (const f of near) Object.assign(f, { type: 'structural_screw_6', d: s.d, L: s.L, predrill: b.cat.fasteners.screws.structural_screw_6.predrill_mm });
}

/** Draw what the king studs get beyond the two screws through the plates. @param {any} h ground storey @param {Record<string, any>} axesOf @param {Map<string, any>} members */
export function placeKingEnds(h, axesOf, members) {
  for (const lv of h.levels ?? [h]) for (const x of lv.kingEnds ?? []) {
    const w = lv.walls.find((/** @type {any} */ y) => y.id === x.wall), A = axesOf[x.wall], m = members.get(x.wall), l = m.refLayer, [ts, depth] = l.stud.split('x').map(Number), vm = (l.p + l.q) / 2, off = offset(depth);
    const o = lv.openings.get(w.id).find((/** @type {any} */ y) => y.id === x.opening), joint = (/** @type {number} */ u) => m.ref.some((/** @type {any} */ p) => p.role === 'topPlate' && [p.u0, p.u1].some((e) => Math.abs(e - u) < 1));
    for (const k1 of packs(o, m.ref, ts, l.spacing).filter((y) => y.dir === x.side)) {
      const k = { ...k1, pack: x.pack, face: x.face };
      const mid = (k.u0 + k.u1) / 2, under = (/** @type {number} */ u) => { const s = m.ref.find((/** @type {any} */ q) => q.u1 - q.u0 < 100 && q.z1 - q.z0 > 1800 && Math.min(Math.abs(q.u0 - u), Math.abs(q.u1 - u)) < 1); return s?.poly ? (Math.abs(u - s.u0) < 1 ? s.poly[3][1] : s.poly[2][1]) : lv.H - ts; };
      const brackets = (/** @type {number} */ n, /** @type {number} */ z, /** @type {number} */ d) => { const out = d > 0 && x.out; for (const v of n > 1 ? (out ? [l.p + 30, l.p + 90] : [vm - off, vm + off]) : [out ? vm - off : vm + off]) bracket(h.b, A, { w, u: k.face, v, z, dir: k.dir, d, note: `king studs of the outer walls, for the wind on the openings: wall ${x.wall}` }); };
      const extra = (/** @type {any} */ y, /** @type {number} */ z, /** @type {number} */ d, /** @type {number} */ o5) => { if (y.six) thicker(h.b, A, [mid, vm, z], d, y.n % 2 > 0);
        if (y.n % 2) for (const [i, v] of inRow(y.n, depth).entries()) h.b.screw({ pos: A.p(mid + (i % 2 ? 1 : -1) * o5, vm + v, z), dir: A.d(0, 0, d), through: ts, receive: 400, penetration: 60, type: 'structural_screw_6', label: 'king stud end: screws in a row, for the wind' });
        if (y.n === 4) for (const s of [-1, 1]) h.b.screw({ pos: A.p(mid + s * o5, vm + s * 45, z), dir: A.d(0, 0, d), through: ts, receive: 400, penetration: 60, type: y.six ? 'structural_screw_6' : 'structural_screw_5', label: 'king stud end: third and fourth screw, for the wind' }); };
      // a stud tight beside it is screwed to it near both ends, where the brackets or its own screws take over
      if (k.pack) for (const z of [ts + 80, ts + 200, under(k.face) - 80, under(k.face) - 200]) h.b.screw({ pos: A.p(x.face - k.dir * ts * x.extra, vm, z), dir: A.d(-k.dir, 0, 0), through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: 'stud beside a king stud – king stud', pair: true });
      if (x.top.brackets) brackets(x.top.brackets, under(k.face), -1);
      if (x.top.n) extra(x.top, w.top ? topAt(w, mid) : lv.H, -1, joint(mid) ? ts / 4 : 0);
      if (x.foot.brackets) brackets(x.foot.brackets, ts, 1);
      if (!x.foot.n) continue;
      if (!x.door) extra(x.foot, 0, 1, 0);
      // beside a door: from the side of the opening through the king stud into the end of the bottom plate
      else for (const v of x.foot.n % 2 ? inRow(x.foot.n, depth) : x.foot.n === 4 ? [-45, -15, 15, 45] : [-1, 1].map((s) => s * Math.min(45, depth / 2 - 25))) h.b.screw({ pos: A.p(k.dir < 0 ? k.u1 : k.u0, vm + v, ts / 2), dir: A.d(k.dir, 0, 0), through: ts, receive: 400, penetration: 60, type: 'structural_screw_6', label: 'king stud beside a door – end of the bottom plate' });
    }
  }
}

/** The steps for them, after the walls. @param {any} h */
export function kingEndSteps(h) {
  const all = (h.levels ?? [h]).flatMap((/** @type {any} */ lv) => lv.kingEnds ?? []), of = (/** @type {(x: any) => boolean} */ f) => [...new Set(all.filter(f).map((/** @type {any} */ x) => x.opening))].join(', '), step = (/** @type {string} */ t) => h.b.step('stud_ends', t);
  for (const n of [2, 3, 4, 5]) { const d = of((x) => x.door && x.foot.n === n); if (d) step(`King studs beside the outer doors ${d}, before the jack studs go on: ${n} screws ø6 through the foot of the king stud into the end of the bottom plate, against the wind on the door.`); }
  const pack = of((x) => x.pack); if (pack) step(`King studs with another full stud tight beside them, at the openings ${pack}: screw the two together with two screws ø5 at 80 and at 200 mm from both ends.`);
  for (const n of [2, 3, 4, 5]) { const six = of((x) => (x.top.six && x.top.n === n) || (!x.door && x.foot.six && x.foot.n === n)); if (six) step(`King stud ends beside the openings ${six}: ${n} screws ø6 instead of two ø5 through the plates into each end, pre-drilled, against the wind on the opening; beside a door through the top plate only.`); }
  const four = of((x) => (x.top.n === 4 && !x.top.six) || (!x.door && x.foot.n === 4 && !x.foot.six)); if (four) step(`King studs beside the openings ${four}: four screws ø5 instead of two through the plates into each end, against the wind on the opening; beside a door through the top plate only.`);
  for (const n of [1, 2]) {
    const t = of((x) => x.top.brackets === n), f = of((x) => x.foot.brackets === n);
    if (t) step(`Top of the king studs beside the openings ${t}: ${n} × an angle bracket 70 under the top plate, on the side of the king stud away from the opening (or of the stud tight beside it), 4 + 4 anchor nails each, against the wind on the opening.`);
    if (f) step(`Foot of the king studs beside the openings ${f}: ${n} × an angle bracket 70 on the bottom plate, on the side of the king stud away from the opening (or of the stud tight beside it), 4 + 4 anchor nails each, against the wind on the opening.`);
  }
  for (const n of [1, 2, 3]) { const e = of((x) => x.extra === n); if (e) step(`More studs beside the king studs of the openings ${e}, on the side away from the opening: ${n} tight beside each, screwed to the noggins first and then to it, with pairs of screws ø5 from plate to plate and with two screws ø6 through each plate.`); }
  const more = of((x) => x.top.brackets || x.foot.brackets);
  if (more) h.b.message('info', `King studs: the wind on half an opening asks for angle brackets 70 at their ends beside the openings ${more}; the steps of the walls say where, they are on the shopping list.`, 'strength.joint');
}
