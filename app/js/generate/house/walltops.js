// The top of every wall to what lies on it, sized for the wind the wall takes (EN 1995-1-1 8.7.1): the trusses, joists
// and rim joists are screwed to the top plate, on top of the screws they have already; between trusses or joists that run
// along a wall come noggins (kortlingar) on the flat over its top plate. After the racking calculation (stability.js).
import { ROLE } from '../../core/roles.js';
import { inside } from '../../core/geometry.js';
import { plateAnchors } from './connections.js';
import { result } from './bracing.js';
import { blocking } from './wallblocks.js';
import { screw, worst } from './planks.js';
import { rakedTop } from './raketops.js';
import { EDGE, farthest, nogginRule, plateClass, present, solids, surroundings, plateForce } from './wallfix.js';

const r2 = (x) => Math.round(x * 100) / 100, HALF = 47.5, T = 45, TOL = 3;
/** Their box says nothing about where they are: tested by their shape. */
const SLOPING = new Set([ROLE.rafter, ROLE.trussTopChord]);
const SHORT = 180;                                  // a noggin shorter than this has no room for its two brackets
const SLOPE = [0.25, 0.97];                          // a toe screw: sideways and down, from 40 mm above the plate

/** A noggin at u between the members beside the wall: its ends and where its screws come in the plate, or null. */
function bay(s, u, level, on) {
  const beside = on.filter((x) => x.u0 < u - 60 && x.u1 > u + 60 && x.u1 - x.u0 > 400);
  const left = beside.filter((x) => x.v1 <= s.q - 2 * EDGE + 0.1).sort((a, c) => c.v1 - a.v1)[0], right = beside.filter((x) => x.v0 >= s.p + 2 * EDGE - 0.1 && x !== left).sort((a, c) => a.v0 - c.v0)[0];
  if (!left || !right || right.v0 - left.v1 > 1400 || right.v0 - left.v1 < 60) return null;
  const v0 = left.v1, v1 = right.v0, a = Math.max(s.p, v0), c = Math.min(s.q, v1), [z0, z1] = level;
  if (c - a < 2 * EDGE - 0.1) return null;
  if (s.near.some((x) => x.kind !== 'hardware' && x.u1 > u - HALF + 1 && x.u0 < u + HALF - 1 && x.v1 > v0 + 1 && x.v0 < v1 - 1 && x.z1 > z0 + 1 && x.z0 < z1 - 1)) return null;
  // its own brackets, 40 wide, go 70 up or down the joists: clear of the block under the end of a panel (floorties.js) and its
  // brackets, of the brackets of the noggin over or under it in the same bay, and of a nailing plate on the joist
  const clear = (/** @type {any} */ x) => (x.d.element?.startsWith('pull/') ? 120 : /^(top|foot)noggin\//.test(x.d.element ?? '') ? 41 - HALF : x.d.hardware?.id === 'nail_plate_300' ? 22 : null);
  if (s.near.some((x) => { const k = clear(x), leg = (k ?? 0) < 0 ? 144 : 72; return k !== null && x.u1 > u - k && x.u0 < u + k && x.v1 > v0 - 3 && x.v0 < v1 + 3 && x.z1 > z0 - leg && x.z0 < z1 + leg; })) return null;
  const m = (a + c) / 2;
  return { u, v0, v1, m, at: c - a >= 70 ? [m - 17, m + 17] : [m] };
}

/**
 * Noggins between the members along a wall, for the top (up) or under the floor for the bottom plate: on the flat, with
 * an angle bracket at each end, spread over the wall. Returns those placed. need: kN still to carry; count: at least.
 */
export function noggins(h, w, A, s, { up, z, on, need, count, R, plates }) {
  const { b, rules } = h, An = rules.structure.anchors, level = up ? [z, z + T] : [z - T, z], lo = plates[0].u0, hi = plates.at(-1).u1, free = [], out = [];
  for (let u = lo + 120; u <= hi - 120; u += 20) { if (plates.some((x) => x.u0 < u - 60 && x.u1 > u + 60)) { const g = bay(s, u, level, on); if (g) free.push(g); } }
  // what one carries: its screws, and its bracket nearest to the wall
  // no room for brackets between two joists close together: two screws through each joist into its end grain
  const ends = 2 * screw(rules.structure, 'structural_screw_6', b.cat.calcClass('45x95'), T, 60, h, rules.structure.wind.duration, true), short = (g) => g.v1 - g.v0 < SHORT, hold = (g) => (short(g) ? ends : An.angle_bracket_shear);
  const each = (g) => { const L = g.v1 - g.v0, near = Math.max(g.m - g.v0, g.v1 - g.m) / L; return Math.min(g.at.length * R, hold(g) / near); };
  let left = need;
  while (free.length && (out.length < count || left > 1e-6)) {
    const f = farthest(free.filter((g) => out.every((x) => Math.abs(x.u - g.u) >= 2 * HALF + 55)), out, [lo, hi]);
    if (!f || (out.length >= count && f.g < 150)) break;
    out.push(f.x); left -= each(f.x);
  }
  out.sort((a, c) => a.u - c.u);
  for (const [i, g] of out.entries()) {
    A.box(up && w.exterior ? 'Noggin over a gable wall' : up ? 'Noggin over an interior wall' : 'Noggin under an interior wall', '45x95', [g.u - HALF, g.v0, level[0]], [g.u + HALF, g.v1, level[1]], { role: ROLE.plateNoggin, groups: ['structural'], origin: nogginRule(h, up), element: `${up ? 'top' : 'foot'}noggin/${w.id}/${i}`, note: `on the flat between the ${on[0]?.d.role === ROLE.trussBottomChord ? 'trusses' : 'joists'} ${up ? 'over the top plate' : 'under the floor and the bottom plate'} of wall ${w.id}, ${short(g) ? 'two screws through the joist into each end' : 'an angle bracket at each end'}` });
    if (short(g)) for (const [v, d] of [[g.v0 - T, 1], [g.v1 + T, -1]]) for (const du of [-25, 25]) A.screw([g.u + du, v, (level[0] + level[1]) / 2], [0, d, 0], { through: T, receive: g.v1 - g.v0, penetration: 50, type: 'structural_screw_6', label: 'joist – noggin (into its end)' });
    else for (const [v, d] of [[g.v0, 1], [g.v1, -1]]) b.angleBracket({ c: A.p(g.u, v, up ? level[1] : level[0]), nA: A.d(0, d, 0), nB: A.d(0, 0, up ? 1 : -1), note: 'both ends of the noggins over and under interior walls' });
  }
  return out.map((g) => ({ ...g, R: each(g), hold: hold(g), short: short(g), L: g.v1 - g.v0, a: g.m - g.v0 }));
}

/** The checks of the noggins of a wall that carry F together. @returns {any[]} */
export function nogginRows(h, w, list, F, where) {
  const S = h.rules.structure, C = S.timber[h.b.cat.calcClass('45x95')], kmod = S.timber.kmod[h.loads.serviceClass][S.wind.duration], all = list.reduce((a, x) => a + x.R, 0);
  if (!list.length || !F) return [];
  const rows = list.map((x) => { const P = (F * x.R) / all, M = (P * x.a * (x.L - x.a)) / x.L / 1000, sig = (M * 1e6) / ((T * (2 * HALF) ** 2) / 6), fd = (kmod * C.f_m_k) / C.gamma_M; return { u: sig / fd, sig, fd, P, near: (P * Math.max(x.a, x.L - x.a)) / x.L, hold: x.hold, short: x.short }; }), m = worst(rows), e = rows.reduce((a, x) => (x.near / x.hold > a.near / a.hold ? x : a));
  return [{ check: where === 'over' ? `noggin over wall ${w.id} across its flat side, ${m.P.toFixed(1)} kN in it` : `noggin under wall ${w.id} across its flat side, ${m.P.toFixed(1)} kN in it`, ref: 'EN 1995-1-1 6.1.6', value: r2(m.sig), limit: r2(m.fd), u: m.u, unit: 'N/mm²' },
    { check: e.short ? `two screws in the end of a noggin at wall ${w.id}` : where === 'over' ? `angle bracket at the end of a noggin over wall ${w.id}` : `angle bracket at the end of a noggin under wall ${w.id}`, ref: 'EN 1995-1-1 8.3.1, product data', value: r2(e.near), limit: r2(e.hold), u: e.near / e.hold, unit: 'kN' }];
}

/** Where a member on the plate can be toe-screwed: from the face that stands on the plate, clear of anchors and of timber against it. */
function toes(s, x, z, plates, rim) {
  const out = [], [sl, dn] = SLOPE, tip = 78 * sl, blocked = (u, v) => s.near.some((y) => y !== x && y.u0 < u + 4 && y.u1 > u - 4 && y.v0 < v + 22 && y.v1 > v - 22 && y.z0 < z + 120 && y.z1 > z + 5 && (y.kind === 'hardware' || (y.kind === 'timber' && (!SLOPING.has(y.d.role) || [5, 40, 80, 118].some((e) => [-20, 0, 20].some((o) => inside(y.d, s.world(u, v + o, z + e), 2)))))));
  const onPlate = (u) => plates.some((p) => u > p.u0 + 40 && u < p.u1 - 40);
  if (x.u1 - x.u0 <= 200) {
    // it crosses the wall: from both its sides, first in the middle of the plate, then beside it
    const m = (s.p + s.q) / 2, w = s.q - s.p, rows = w >= 110 ? [m + 15, m + 45, m - 25, m - 55].filter((v) => v > s.p + 18 && v < s.q - 18) : [m - 14, m + 14];
    // beside the anchors of the truss, where it has one on each side (uplift)
    rows.push(s.p + 18, s.q - 18);
    for (const [i, dv] of rows.entries()) for (const d of [1, -1]) {
      const u = d > 0 ? x.u0 : x.u1;
      if (dv > x.v0 + 15 && dv < x.v1 - 15 && onPlate(u) && !blocked(u - d * 5, dv) && s.near.some((y) => y.kind === 'timber' && inside(y.d, s.world(u + d * 2, dv, z + 40), 0.5))) out.push({ u, v: dv, dir: [d * sl, 0, -dn], x, row: i, d, five: false });
    }
    // both its faces covered (a nailing plate on a splice of the truss): straight up through the plate into its middle
    const u = (x.u0 + x.u1) / 2;
    if (!out.length && onPlate(u) && s.studs.every((y) => y.u1 < u - 15 || y.u0 > u + 15 || y.z1 < z - 250)) for (const [i, v] of [m - 14, m + 14].entries()) if (v > x.v0 + 42 && v < x.v1 - 42 && [4, 50].every((e) => s.near.some((y) => y.kind === 'timber' && inside(y.d, s.world(u, v, z + e), 0.5)))) out.push({ u, v, dir: [0, 0, 1], x, row: i, d: 1, five: false, up: true });
    return out;
  }
  // it runs along the wall: the face with timber and plate behind it for the slope of the screw and its edge distance
  for (const [v, d] of [[x.v1, -1], [x.v0, 1]]) {
    if (v < s.p - 1 || v > s.q + 1) continue;
    const under = d < 0 ? v - Math.max(x.v0, s.p) : Math.min(x.v1, s.q) - v;
    // the tip 3 d from the edge of the plate: ø6, else ø5 under a member that stands on half of the plate
    if (under < tip + 15) continue;
    const five = rim || under < tip + 18;
    for (let u = x.u0 + 60; u <= x.u1 - 60; u += 5) if (onPlate(u) && (rim || !blocked(u, v - d * 25))) out.push({ u, v, dir: [0, d * sl, -dn], x, row: 0, d: 0, five });
    break;
  }
  if (out.length) return out;
  // both its faces are beside the plate (two chords over a partition): straight up through the plate, between the studs
  const a = Math.max(x.v0, s.p) + EDGE, c = Math.min(x.v1, s.q) - EDGE;
  if (c > a - 0.1) for (let u = x.u0 + 60; u <= x.u1 - 60; u += 10) if (onPlate(u) && s.studs.every((y) => y.u1 < u - 15 || y.u0 > u + 15 || y.z1 < z - 250)) out.push({ u, v: (a + c) / 2, dir: [0, 0, 1], x, row: 0, d: 0, five: false, up: true });
  return out;
}

/**
 * Interior walls with nothing over them: under a sloping ceiling without joists (a ridge beam or purlins over one storey) a wall
 * ends free, or touches a rafter at one end only. No wind comes into it, so it does not brace (w.freeTop, read by stability.js). @param {any} h ground storey
 */
export function freeTops(h) {
  const all = solids(h.b);
  for (const lv of h.levels ?? [h]) for (const w of lv.walls.filter((x) => !x.top && !x.cheek)) {
    const s = surroundings(lv, w, all), z = lv.H; if (!s?.top.length) continue;
    const lo = s.top[0].u0, hi = s.top.at(-1).u1, on = s.near.filter((x) => x.kind === 'timber' && x.z1 - x.z0 > 60 && x.z0 > z - TOL && x.z0 < z + 140 && x.d.role !== ROLE.squashBlock);
    // held at least half its length: by what crosses it (c/c 1200 or closer) or by noggins between what runs along it
    const over = on.filter((x) => Math.min(x.v1, s.q) - Math.max(x.v0, s.p) > 15 && Math.min(x.u1, hi) - Math.max(x.u0, lo) > 15), at = [];
    for (let u = lo + 60; u < hi - 60; u += 50) at.push(over.some((x) => u > x.u0 - 350 && u < x.u1 + 350) || (u >= lo + 120 && u <= hi - 120 && !!bay(s, u, [z, z + T], on)));
    // an outer wall: where no screw holds its plate to the roof or floor over it (a short wall under the jack trusses of a hip)
    w.freeTop = w.exterior ? !at.some(Boolean) && !present(lv, w, all, ROLE.topPlate).some((x) => x.z > z - 60) : at.filter(Boolean).length < at.length / 2;
  }
}

/**
 * How far the uplift of the roof uses the toe screws of the rim joist on a wall of the eaves (connections.js), 0 to 0.99; 0 where
 * the uplift alone is too much (an error there). The wind into the
 * wall goes through the same screws: (F / F_R)² + (pull)² <= 1 (EN 1995-1-1 8.3.3 (2), 8.28), so they are designed for F / √(1 − pull²).
 */
const rimPull = (h, w, over) => (h.rimUplift && w.exterior && (Math.abs(w.u[0]) >= 0.5) === (h.rimUplift.ridge === 'x') && over.some((x) => x.d.role === ROLE.rimJoist) && h.rimUplift.u < 1 ? Math.max(0, Math.min(0.99, h.rimUplift.u)) : 0);

/** The top of one wall. Returns what is on it and what it carries. */
function wallTop(h, w, A, all) {
  const { rules } = h, S = rules.structure, I = rules.framing.fixings.interior_top, dur = S.wind.duration, s = surroundings(h, w, all), F = w.freeTop ? 0 : plateForce(h, w, 'top');
  if (!s?.top.length) return null;
  const under = !w.exterior && (w.top || !s.near.some((x) => x.kind === 'timber' && Math.abs(x.z0 - h.H) < TOL && x.z1 - x.z0 > 60));
  if (under) { const x = rakedTop(h, w, A, all, s); return { w, ...x, braces: x.F > 0, over: [], floor: false, rows: nogginRows(h, w, x.nogg, Math.max(0, x.F - (x.cap - x.nogg.reduce((a, y) => a + y.R, 0))), 'over') }; }
  if (w.top) return null;                          // a gable up to the rafters: their screws (tieroof.js, attictruss.js)
  const z = h.H, plates = s.top, len = plates.at(-1).u1 - plates[0].u0, there = present(h, w, all, ROLE.topPlate).filter((x) => x.z > z - 60);
  const on = s.near.filter((x) => x.kind === 'timber' && Math.abs(x.z0 - z) < TOL && x.z1 - x.z0 > 60 && x.d.role !== ROLE.squashBlock), over = on.filter((x) => Math.min(x.v1, s.q) - Math.max(x.v0, s.p) > 15 && Math.min(x.u1, plates.at(-1).u1) - Math.max(x.u0, plates[0].u0) > 15);
  const braces = w.exterior || (plateAnchors(h, w).each > 0 && F > 0), pull = rimPull(h, w, over), load = braces ? F / Math.sqrt(1 - pull * pull) : 0;
  const n0 = Math.ceil(len / (braces || w.loadBearing ? I.bracing_mm : I.spacing_mm)) + 1, floor = over.some((x) => x.d.role === ROLE.rimJoist), TYPE = (c) => (c.five ? 'structural_screw_5' : 'structural_screw_6'), Rof = (c) => (c.up ? screw(S, TYPE(c), plateClass(h, w), T, 55, h, dur) : screw(S, TYPE(c), plateClass(h, w), 41, c.five ? 38 : 38.7, h, dur));
  let cap = there.reduce((a, x) => a + x.R, 0), n = there.length;
  const placed = there.map((x) => ({ u: x.u })), mine = [], free = over.flatMap((x) => toes(s, x, z, plates, x.d.role === ROLE.rimJoist));
  // along: closer together as far as 12 d (table 8.2, along the grain); across: one from each side, then two, at most four in a member
  const near = (c) => (c.five ? 60 : 72), fits = (c) => mine.every((x) => (c.d ? x.x !== c.x || x.v !== c.v || x.d !== c.d : Math.abs(x.u - c.u) >= near(c))) && (c.d || there.every((x) => Math.abs(x.u - c.u) >= near(c))) && (!c.d || mine.filter((x) => x.x === c.x).length < 4);
  while (cap < load - 1e-6 || n < n0) {
    const forLoad = cap < load - 1e-6, open = free.filter((c) => fits(c) && (forLoad || !c.d || mine.filter((x) => x.x === c.x).length < 2)), row = Math.min(...open.map((c) => c.row)), f = farthest(open.filter((c) => c.row === row), placed, [plates[0].u0, plates.at(-1).u1]);
    if (!f) break;
    const c = f.x; mine.push(c); placed.push({ u: c.u }); cap += Rof(c); n++;
  }
  for (const c of mine) if (c.up) A.screw([c.u, c.v, z - T], c.dir, { through: T, receive: 90, penetration: 55, type: TYPE(c), label: 'top plate – joist or truss over it (from below)' });
  else A.screw([c.u, c.v, z + 40], c.dir, { through: 41, receive: 45.5, penetration: c.five ? 35 : 38, type: TYPE(c), label: c.x.d.role === ROLE.rimJoist ? 'rim joist – top plate (toe screws)' : `${c.x.d.kind === 'shape' ? 'truss' : 'joist'} – top plate (toe screws)` });
  // between members along it: noggins, on the flat over the plate
  let nogg = []; const blocks = [];
  // (an outer wall only where nothing stands on its load-bearing frame: a gable truss on the outer frame of a double wall)
  if (w.exterior ? !n && load > 0 : cap < load - 1e-6 || !n) {
    const Rn = screw(S, 'structural_screw_6', plateClass(h, w), T, 35, h, dur);
    nogg = noggins(h, w, A, s, { up: true, z, on, need: Math.max(0, load - cap), count: Math.max(2, Math.ceil((len - 600) / (braces || w.loadBearing ? I.bracing_mm : I.spacing_mm)) + 1), R: Rn, plates });
    for (const g of nogg) { for (const v of g.at) A.screw([g.u, v, z + T], [0, 0, -1], { through: T, receive: T, penetration: 35, type: 'structural_screw_6', label: 'noggin – top plate of the wall' }); cap += g.R; n += g.at.length; }
  }
  // the members that cross it leave no place for a screw (a stud under them, a nailing plate on each side): blocks between them
  if (!w.exterior && (cap < load - 1e-6 || !n)) {
    const clear = (u) => plates.some((p) => u > p.u0 + 40 && u < p.u1 - 40), Rn = screw(S, 'structural_screw_6', plateClass(h, w), T, 35, h, dur);
    for (const g of blocking(h, w, A, s, { z, on, clear, need: Math.max(0, load - cap), count: n0 - n, R: Rn, up: true, plates })) { for (const [i, u] of g.at.entries()) { A.screw([u, g.m + (i % 2 ? 17 : -17), z + T], [0, 0, -1], { through: T, receive: T, penetration: 35, type: 'structural_screw_6', label: 'block – top plate of the wall' }); mine.push({ u }); } cap += g.R; n += g.at.length; blocks.push(g); }
  }
  return { w, blocks, F: load, pull, cap, n, there: there.length, added: mine, nogg, floor, over, braces, u: [...there, ...mine].map((x) => x.u), rows: nogginRows(h, w, nogg, Math.max(0, load - (cap - nogg.reduce((a, x) => a + x.R, 0))), 'over') };
}

const at = (h) => ((h.levels?.length ?? 1) > 1 ? (h.onFloor ? ', upper storey' : ', ground storey') : '');

/** The tops of all walls of the house. @param {any} h ground storey @param {Record<string, any>} axesOf per wall */
export function wallTops(h, axesOf) {
  const { b } = h; const all = solids(b);
  for (const lv of h.levels ?? [h]) {
    const list = lv.walls.filter((w) => !w.cheek && axesOf[w.id]).map((w) => { const r = wallTop(lv, w, axesOf[w.id], all); if (r?.nogg.length || r?.blocks?.length) solids(b, all); return r; }).filter(Boolean);
    lv.tops = list;
    for (const x of list) if (x.w.freeTop || (!x.n && !x.F)) b.message('info', x.w.exterior ? `Exterior wall ${x.w.id}: no truss, rafter or joist lies on its top plate where screws can take the wind into it; it does not brace the house against the wind.` : `Interior wall ${x.w.id}: no joists, trusses or rafters, and no room for noggins, over most of its top plate; its top is held by the walls it joins, and it does not brace the house against the wind.`, 'wall.top');
    const row = (x, what) => ({ check: `wind into the top of wall ${x.w.id}: ${what}`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: r2(x.F), limit: r2(x.cap), u: x.cap > 0 ? x.F / x.cap : 9, unit: 'kN' });
    const loaded = list.filter((x) => x.F > 0), outer = loaded.filter((x) => x.w.exterior), inner = loaded.filter((x) => !x.w.exterior);
    const rim = (pulled) => worst(outer.filter((x) => x.floor && (x.pull > 0.005) === pulled).map((x) => row(x, `${x.n} toe screws ø5 of the rim joist and the floor joists${x.pull > 0.005 ? ', with the uplift of the roof in them' : ''}`))), rims = rim(false), pulled = rim(true), chords = worst(outer.filter((x) => !x.floor).map((x) => row(x, `${x.n} screws of the trusses, rafters or joists on it`)));
    if (rims || pulled || chords) result(b, 'joint', `Tops of the exterior walls${at(lv)}`, 'screws of what lies on the top plate', [rims, pulled, chords].filter(Boolean), 'more closed wall along that direction, so each wall takes less – ask the engineer.', 'strength.racking');
    if (inner.length) result(b, 'joint', `Tops of the bracing interior walls${at(lv)}`, 'screws from the trusses, joists or noggins above', [worst(inner.map((x) => row(x, x.nogg.length ? `${x.nogg.length} noggins over it, ${x.n} screws` : `${x.n} screws`))), ...inner.flatMap((x) => x.rows).reduce((a, r) => { const k = r.unit, o = a.find((y) => y.unit === k); if (!o) a.push(r); else if (r.u > o.u) a[a.indexOf(o)] = r; return a; }, [])], 'more screws, or noggins closer together.', 'strength.racking');
  }
}
