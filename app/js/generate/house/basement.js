// Unheated basement (*källare*, on a slope a *suterräng*) under a rectangular house (docs/foundation.md, Basement): walls of
// reinforced concrete that hold the earth by themselves – a cantilever from their strip footing, kept level at its foot by
// the slab –, the timber floor of the crawl space on top of them, its beams on cast columns. The bars, the width of the
// footing, the columns, the lintels and on a slope the sliding of the whole come from the calculation (structure/groundwall.js):
// a proposal for the structural engineer. On a slope a door and windows come where the ground lies low enough. What cannot
// be backed by a calculation is refused with an error that says why; then the crawl space is drawn instead.
import { basementWall, bendingRd, compaction, earthAtRest, floats, footingCases, shearRd } from '../../structure/groundwall.js';
import { alongOutline, groundBy } from '../../core/ground.js';
import { ROLE } from '../../core/roles.js';
import { design as designOf, heaviestStretch, studGroups } from './crawlload.js';
import { joistWeight } from './loadpath.js';
import { wallFoot } from './slabbeams.js';
import { overSupports } from '../../structure/elastic.js';
import { band, crawlSpace, edgeStrips, floorInfo, layers, sillAndRim, timberFloor } from './crawl.js';
import { basementGround, cornersOf, frostInsulation, groundOf, onGround } from './groundwork.js';
import { GROUND } from './piers.js';
import { allSteps } from './slope.js';
import { municipalityOf } from '../common.js';
import { percentOf } from '../../core/rounding.js';

const m2 = (x) => (x / 1000).toFixed(2);

/** Why no basement can be made here: the error is on the list, the caller falls back on the crawl space. @param {any} h */
function refused(h) {
  const { b } = h, F = h.project.building.foundation, n = b.messages.length;
  if (cornersOf(h.outline).length !== 4 || h.outline.length !== 4) b.message('error', 'Basement: it is generated under a rectangular house only; at an inward corner the walls, their footings and the earth between them ask a calculation of their own. A crawl space is drawn instead – choose a rectangle, a crawl space or a slab, or let the engineer design the basement.', 'basement.refused');
  if (h.existing.length) b.message('error', 'Basement: not beside an existing building – the excavation goes deeper than its foundation, which would have to be underpinned by a geotechnical engineer. A crawl space is drawn instead.', 'basement.refused');
  if (groundOf(h.rules.structure, F).soft) b.message('error', 'Basement: not on soft clay, mud, peat or fill – earth pressure, settlement and the sides of the excavation have to be designed by a geotechnical engineer. A crawl space is drawn instead.', 'basement.refused');
  if (F.groundwater) b.message('error', 'Basement: not with groundwater that comes above the foundation or close under it – the water would press on the walls and lift the slab, which asks a watertight concrete tank designed by an engineer. A crawl space is drawn instead; choose a slab or a crawl space.', 'basement.refused');
  return b.messages.length > n;
}

/** What the user asked for and is not made: said, not left out in silence. @param {any} h */
function notMade(h) {
  const { b } = h, F = h.project.building.foundation;
  if (F.wall && F.wall !== 'concrete') b.message('error', 'Basement: a wall of lightweight aggregate blocks (lättklinker) against the earth is not calculated – no source for its capacity in bending could be read (SS-EN 1996-3 4.5 gives conditions, the block maker its diagrams). Here the walls are of reinforced concrete; let the engineer or the block maker design a block wall.', 'basement.wall');
  if (F.heated) b.message('error', 'Basement: a heated basement with rooms is not generated – its rooms, heating, ventilation and way out are not designed here. It is counted as unheated.', 'basement.heated');
  if (F.groundwater == null) b.message('warning', 'Basement: whether groundwater reaches the foundation is not known. This basement counts on ground that the drain keeps dry; water that stands higher presses on the walls and lifts the floor. Have the highest level of the year measured (a standpipe, the geotechnical survey) and answer the question under Foundation.', 'basement.groundwater');
  if (F.support === 'wall') b.message('warning', 'Basement: a block wall under the middle of the floor is made in a crawl space only; here the floor beams stand on cast columns.', 'basement.support');
}

/** The earth beside the wall at a place `s` (0–1) of an edge, or its level on a level plot. */
const earthAt = (h, e, s) => (h.terrain ? groundBy(h.terrain, [0, 1].map((k) => e.a[k] + (e.b[k] - e.a[k]) * s)) : h.cellar.zG);

/** Every height of the wall with the most earth against it: a tall wall on the low side weighs more and holds less than one on the high side. */
function heights(h, steps, { zF, zS }) {
  const out = new Map();
  for (const e of steps) {
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    for (const p of e.pieces) { const n = Math.max(1, Math.ceil((p.u1 - p.u0) / 250)), hr = Math.max(...Array.from({ length: n + 1 }, (_, i) => earthAt(h, e, (p.u0 + ((p.u1 - p.u0) * i) / n) / len))) - p.zF, x = out.get(p.zF); if (!x || hr > x.hr) out.set(p.zF, { H: zS - p.zF, hr, low: p.zF < zF - 1 }); }
  }
  return [...out.values()];
}

/** The checks of several results as one list: for each check the one that comes closest to its limit. */
const worstOf = (lists) => lists[0].map((_, i) => lists.map((l) => l[i]).reduce((x, y) => (y.u > x.u ? y : x)));

/** The loads on 1 m of the footing in the cases that decide, and their checks for one width. */
function checkFooting(h, D, B) {
  const { rules } = h, S = rules.structure, K = rules.framing.house.basement, E = S.foundation.earth, k = S.foundation.concrete_kn_m3 / 1e6, t = K.wall_mm, F = S.foundation.reinforced;
  const at = K.heel_mm + t / 2, wall = [k * t * D.H, at], foot = [k * B * K.footing_mm, B / 2], soil = [(E.gamma_kn_m3 * K.heel_mm * Math.max(0, D.hr)) / 1e6, K.heel_mm / 2], house = [D.uls, at], up = (/** @type {number[]} */ [n, x]) => [n * D.g, x], M0 = D.W.M + (D.low ? (D.W.V * K.footing_mm) / 1000 : 0);   // under a step the slab does not hold its foot
  const cases = footingCases([
    { name: 'filled before the house is on it', M: M0, loads: [wall, foot, soil] },
    { name: 'filled, with the house', M: M0, loads: [up(wall), up(foot), up(soil), house] },
    { name: 'without the earth', M: 0, loads: [up(wall), up(foot), house] },
  ], B);
  const g = groundOf(S, h.project.building.foundation), kpa = cases.map((c) => (!(c.eff > 0) ? 1e6 : g.kind ? onGround(rules, c.su, c.eff) : c.su)), worst = kpa.indexOf(Math.max(...kpa)), e = Math.max(...cases.map((c) => Math.abs(c.e))) / B;
  // the part inside the wall bends up under the pressure at its edge; the bars lie across the footing, at the bottom
  const toe = B - K.heel_mm - t, d = K.footing_mm - K.bars.cover_mm - K.bars.d / 2, M = Math.max(...cases.map((c) => (c.e > 0 ? ((c.su * Math.min(toe, c.eff)) / 1000) * ((toe - Math.min(toe, c.eff) / 2) / 1000) : ((c.su * Math.max(0, c.eff - K.heel_mm - t)) / 1000) * (Math.max(0, c.eff - K.heel_mm - t) / 2000)))), cc = D.cc;
  const MR = bendingRd({ d, dia: K.bars.d, cc, f_yd: F.f_yd }), V = (Math.max(...cases.map((c) => c.su)) * Math.max(0, toe - d)) / 1000, VR = shearRd({ b: 1000, d, As: ((Math.PI * K.bars.d ** 2) / 4) * (1000 / cc), f_ck: F.f_ck });
  const checks = [
    { check: 'pressure on the ground', ref: 'SS-EN 1997-1 annex D (B′ = B − 2e), table value of the ground (rules foundation.ground)', value: kpa[worst], limit: g.kpa, u: kpa[worst] / g.kpa, unit: 'kPa' },
    { check: 'tipping: the load within a third of the width from the middle', ref: 'SS-EN 1997-1 6.5.4', value: e, limit: E.e_max, u: e / E.e_max, unit: '' },
    { check: 'footing: bending of the part inside the wall, bars across it at the bottom', ref: 'SS-EN 1992-1-1 6.1', value: M, limit: MR, u: M / MR, unit: 'kNm/m' },
    { check: 'footing: shear, without links', ref: 'SS-EN 1992-1-1 6.2.2', value: V, limit: VR, u: V / VR, unit: 'kN/m' },
  ];
  return { B, checks, cases, ok: checks.every((x) => x.u <= 1) };
}

/** What rests on the walls besides the walls of the house: half the span of the floor over the basement, kN/m. @param {any} h @param {any} T timberFloor() */
const floorOn = (h, T) => { const S = h.rules.structure, I = S.imposed.floor, half = Math.max(0, ...T.groups.map((g) => g.L ?? 0)) / 2000; return { G: (S.dead_loads.floor + joistWeight(h.b.cat, T.hj, h.rules.framing.house.crawl.joist_spacing_mm)) * half, Q: (I.q + I.partitions) * half }; };

/** The heaviest metre of the walls: every load where it comes down (loadpath.js footOf), spread over `m` mm at its foot. */
const heaviest = (h, T, m) => { const f = floorOn(h, T); return h.walls.filter((w) => w.exterior).flatMap((w) => heaviestStretch(h, w, Math.min(w.len, m)).map((x) => ({ w, G: x.G + f.G, Q: x.Q + f.Q }))); };

/** The wall and its footing by calculation. @param {any} h @param {any} T timberFloor() @param {{ H: number, hr: number, low: boolean }[]} P heights() */
function design(h, T, P) {
  const { b, rules, loads } = h, S = rules.structure, K = rules.framing.house.basement, gd = S.safety.gamma_d[loads.safetyClass], g = gd * S.combination.g_610a, q = gd * S.combination.q;
  const uls = (G, Q) => gd * Math.max(S.combination.g_610a * G, S.combination.g_610b * G + S.combination.q * Q), spread = 2 * Math.min(...P.map((p) => p.H)), lines = heaviest(h, T, spread), all = [...lines];   // posts, jack studs and trusses at 45° down the wall
  // the end of a pack of joists or a beam: its reaction spreads at 45° down the wall
  for (const r of T.reactions) { const w = lines.reduce((x, y) => (uls(y.G, y.Q) > uls(x.G, x.Q) ? y : x)), m = (spread + r.width) / 1000; all.push({ w: w.w, G: w.G + r.G / m, Q: w.Q + r.Q / m }); }
  const top = all.reduce((x, y) => (uls(y.G, y.Q) > uls(x.G, x.Q) ? y : x)), N = uls(top.G, top.Q), own = (H) => g * ((S.foundation.concrete_kn_m3 * K.wall_mm * H) / 1e6);
  const wall = (cc) => P.map(({ H, hr }) => basementWall({ h: hr, H, t: K.wall_mm, cover: K.bars.cover_mm, dia: K.bars.d, cc, across: K.bars.across_mm, N: N + own(H), F: S.foundation.reinforced, E: S.foundation.earth, g, q }));
  let cc = K.bars.spacings_mm.at(-1), Ws = wall(cc);
  for (const x of K.bars.spacings_mm) { const r = wall(x); if (r.every((w) => w.checks.every((c) => c.u <= 1))) { cc = x; Ws = r; break; } }
  const k = Ws.reduce((x, w, i) => (w.M > Ws[x].M ? i : x), 0), W = Ws[k], hr = P[k].hr, checks = worstOf(Ws.map((w) => w.checks)), pass = checks.every((c) => c.u <= 1);
  b.strengthResult('foundation', 'Basement: the walls against the earth', { checks, ok: pass }, `${K.wall_mm} mm C25/30, ø${K.bars.d} c/c ${cc} on the ground side and c/c ${K.bars.across_mm} inside, ${m2(Math.max(0, hr))} m of earth over the foot`, { code: 'strength.basement', info: (t) => `Basement: walls ${K.wall_mm} mm of reinforced concrete, ø${K.bars.d} c/c ${cc} upright on the ground side, hold ${m2(Math.max(0, hr))} m of earth at rest and the push of the plate that compacts it by themselves (${W.M.toFixed(1)} kNm/m at the foot), utilisation ${percentOf(t.u)} % – a proposal, the structural engineer decides.`, error: (t) => `Strength: the walls of the basement reach ${percentOf(t.u)} % in ${t.check} with ø${K.bars.d} c/c ${cc}; let the engineer design a thicker wall, or choose a lower basement.` });
  // the concrete right under the studs beside an opening or under a post
  const sill = T.sill, C = S.foundation.concrete, fcd = (C.alpha_cc_pl * S.foundation.reinforced.f_ck) / C.gamma_c, studs = h.walls.filter((w) => w.exterior).flatMap((w) => studGroups(h, w).map((x) => ({ w, x, s: (x.N * 1000) / ((x.u1 - x.u0 + 90) * sill) }))).reduce((/** @type {any} */ x, y) => (!x || y.s > x.s ? y : x), null);
  if (studs) b.strengthResult('foundation', 'Basement: the walls right under the studs of the house', { ok: studs.s <= fcd, checks: [{ check: 'concrete under the sill, counted as unreinforced', ref: 'SS-EN 1992-1-1 12.3.1, 6.7', value: studs.s, limit: fcd, u: studs.s / fcd, unit: 'N/mm²' }] }, `wall ${studs.w.id}, ${studs.x.N.toFixed(1)} kN (design) of ${studs.x.what}`, { code: 'strength.basement', error: (t) => `Strength: the concrete of the basement wall under the studs of the house reaches ${percentOf(t.u)} %; let the engineer add a steel plate.` });
  const D = { H: Math.max(...P.map((p) => p.H)), hr, W, uls: N, g, cc }; let ft = null;
  // every height with its own weight and its own earth: the narrowest footing that passes under all of them, its bars as the wall's or closer
  for (const [B, c] of K.footing_widths_mm.flatMap((B) => K.bars.spacings_mm.filter((x) => x <= cc).map((x) => [B, x]))) { const all = P.map((p, i) => checkFooting(h, { ...D, ...p, cc: c, W: Ws[i] }, B)); ft = { B, cc: c, checks: worstOf(all.map((x) => x.checks)), cases: all.flatMap((x) => x.cases), ok: all.every((x) => x.ok) }; if (ft.ok) break; }
  const f = /** @type {any} */ (ft), tight = f.cases.reduce((x, y) => (y.su > x.su ? y : x));
  b.strengthResult('foundation', 'Basement: strip footing under the walls', f, `${f.B} × ${K.footing_mm} mm, wall ${top.w.id} ${top.G.toFixed(1)} + ${top.Q.toFixed(1)} kN/m (G + Q)${P.length > 1 ? `, the worst of ${P.length} heights along the slope` : ''}`, { ...GROUND, code: 'strength.foundation', error: (t) => `Strength: the footing under the walls of the basement reaches ${percentOf(t.u)} % in ${t.check} at ${f.B} mm; let the engineer design it (wider, or on better ground).` });
  return { ...D, B: f.B, ccFoot: f.cc, G: h.walls.filter((w) => w.exterior).reduce((s, w) => { const a = wallFoot(h, w); return s + a.points.reduce((x, y) => x + y.G, 0) + a.segs.reduce((x, y) => x + (y.G * (y.u1 - y.u0)) / 1000, 0) + (floorOn(h, T).G * w.len) / 1000; }, 0), line: { G: top.G, Q: top.Q }, su: tight.su, ok: f.ok && pass };
}

/** On a slope: a door and windows along one side where the ground stays low enough, clear of beam ends. */
function openingsOn(h, E, { zB, zS, len, clear, door }) {
  const K = h.rules.framing.house.basement, T = h.terrain, out = [];
  if (!T || h.project.building.foundation.openings === false) return out;
  const high = (u, w) => Math.max(...Array.from({ length: 9 }, (_, i) => { const s = Math.max(0, Math.min(1, (u - w / 2 - 200 + ((w + 400) * i) / 8) / len)); return groundBy(T, [E.a[0] + (E.b[0] - E.a[0]) * s, E.a[1] + (E.b[1] - E.a[1]) * s]); }));
  const free = (u, w) => u - w / 2 > 900 && u + w / 2 < len - 900 && clear.every((c) => Math.abs(c - u) > w / 2 + 250) && out.every((o) => Math.abs(o.u - u) > (o.w + w) / 2 + 900);
  const z1 = zS - K.lintel_mm, put = (kind, u, D, z0) => out.push({ kind, u: Math.round(u), w: D.width, u0: u - D.width / 2, u1: u + D.width / 2, z0, z1: z0 + D.height });
  if (door && zB + K.door.height <= z1 + 1) for (let k = 0; k * 200 < len / 2 && !out.length; k++) for (const u of [len / 2 + k * 200, len / 2 - k * 200]) if (!out.length && free(u, K.door.width) && high(u, K.door.width) <= zB - K.door_above_ground_mm) put('door', u, K.door, zB);
  const W = K.window, n = Math.floor(len / W.spacing);
  for (let i = 0; i < n; i++) for (const s of [0, 300, -300, 600, -600]) { const u = ((i + 0.5) * len) / n + s; if (free(u, W.width) && high(u, W.width) <= z1 - W.height - K.open_above_ground_mm) { put('window', u, W, z1 - W.height); break; } }
  return out;
}

/** The walls and footings of one edge, piece by piece round its openings; returns the concrete in m³ and the face in m². */
function drawEdge(h, F, E, e, open, { zS, B }) {
  const { b, rules } = h, K = rules.framing.house.basement, t = K.wall_mm, axis = F.xy(E.d[0], E.d[1], 0), T = h.terrain;
  let wall = 0, foot = 0, face = 0;
  const box = (name, role, s, v0, v1, colour) => { const L = s.L - s.s0 - s.s1; if (L < 1 || s.z1 - s.z0 < 1) return 0; b.shape({ name, role, ...(role === ROLE.foundationWall ? { cast: true } : {}), poly: s.quad(v0, v1), n: [0, 0, 1], axis, t: s.z1 - s.z0, colour, layer: 'floor' }); return (L * (s.z1 - s.z0)) / 1e6; };
  for (const [k, { u0, u1, zF }] of e.pieces.entries()) {
    const cuts = [...new Set([u0, u1, ...open.flatMap((o) => [o.u0, o.u1]).filter((u) => u > u0 && u < u1)])].sort((x, y) => x - y);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const o = open.find((x) => x.u0 < cuts[i] + 1 && x.u1 > cuts[i + 1] - 1);
      for (const [z0, z1] of o ? [[zF, o.z0], [o.z1, zS]] : [[zF, zS]]) { const m = box('Basement wall (concrete 200)', ROLE.foundationWall, E.strip(t, z0, z1, '', '', '', cuts[i], cuts[i + 1]), 0, t, '#b3b1ac'); face += m; wall += (m * t) / 1000; }
    }
    foot += (box('Strip footing', ROLE.footing, E.strip(0, zF - K.footing_mm, zF, '', '', '', u0, u1), -K.heel_mm, B - K.heel_mm, '#bdbdbd') * B) / 1000;
    for (const [i, o] of [e.pieces[k - 1], e.pieces[k + 1]].entries()) if (o && o.zF > zF) foot += (box('Step of the strip footing', ROLE.footing, E.strip(0, zF, o.zF - K.footing_mm, '', '', '', i ? u1 : u0 - K.footing_mm, i ? u1 + K.footing_mm : u0), -K.heel_mm, B - K.heel_mm, '#bdbdbd') * B) / 1000;
  }
  // the boards outside, up to the ground
  const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), n = T ? Math.max(1, Math.round(len / 1000)) : 1; let boards = 0;
  for (let i = 0; i < n; i++) {
    const u0 = (i * len) / n, u1 = ((i + 1) * len) / n, at = (u) => [0, 1].map((k) => e.a[k] + ((e.b[k] - e.a[k]) * u) / len), top = Math.min(zS - 60, T ? Math.min(groundBy(T, at(u0)), groundBy(T, at(u1))) : -rules.framing.house.crawl.floor_above_ground_mm), from = Math.max(...e.pieces.filter((p) => p.u0 < u1 - 1 && p.u1 > u0 + 1).map((p) => p.zF));
    boards += box('Drained insulation boards against the basement wall', ROLE.groundInsulation, E.strip(0, from, top, '', '', '', u0, u1), -K.wall_insulation_mm, 0, '#dfe6d4');
  }
  return { wall, foot, face, boards, len };
}

/** What the house brings down on the wall with opening `o`, along that wall from its corner o.a: design values, kN and kN/m. */
function above(h, o) {
  const len = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), d = [(o.b[0] - o.a[0]) / len, (o.b[1] - o.a[1]) / len], at = (/** @type {number[]} */ p) => (p[0] - o.a[0]) * d[0] + (p[1] - o.a[1]) * d[1], off = (/** @type {number[]} */ p) => Math.abs((p[0] - o.a[0]) * d[1] - (p[1] - o.a[1]) * d[0]);
  const out = { points: /** @type {{ u: number, q: number }[]} */ ([]), segs: /** @type {{ u0: number, u1: number, q: number }[]} */ ([]) };
  for (const w of h.walls.filter((x) => x.exterior && off(x.a) < 60 && off(x.b) < 60)) {
    const f = wallFoot(h, w), a = at(w.a), k = at(w.b) > a ? 1 : -1;
    out.points.push(...f.points.map((x) => ({ u: a + k * x.u, q: designOf(h, x) }))); out.segs.push(...f.segs.map((x) => ({ u0: Math.min(a + k * x.u0, a + k * x.u1), u1: Math.max(a + k * x.u0, a + k * x.u1), q: designOf(h, x) })));
  }
  return out;
}

/** The door and windows as shapes and on the list, and their lintels by calculation. */
function drawOpenings(h, F, T, list, D) {
  if (!list.length) return;
  const { b, rules } = h, S = rules.structure, K = rules.framing.house.basement, R = S.foundation.reinforced, no = { door: 0, window: 0 };
  for (const o of list) {
    o.id = o.kind === 'door' ? 'BD1' : `BW${++no.window}`;
    const { E } = o, s = E.strip(K.wall_mm, o.z0, o.z1, '', '', '', o.u0 + 10, o.u1 - 10), q = s.quad(60, 120), P = [q[0], q[1], [q[1][0], q[1][1], o.z1 - 10], [q[0][0], q[0][1], o.z1 - 10]], out = F.xy(-E.inw[0], -E.inw[1], 0);
    b.shape({ name: o.kind === 'door' ? 'Basement door' : 'Basement window', role: o.kind === 'door' ? ROLE.door : ROLE.window, poly: P, n: out, axis: F.xy(E.d[0], E.d[1], 0), t: 60, colour: o.kind === 'door' ? '#5b4a3a' : '#9fc4dd', layer: 'floor' });
    b.unit(o.kind === 'door' ? 'door_unheated' : 'window_unheated', o.w - 20, o.z1 - o.z0 - 20, `${o.id} in the basement wall`);
  }
  // every load of the house where it comes down on the lintel, the floor all along it; beside the opening what comes down on
  // the wall there spreads to one side only, with the end of the lintel (without earth against the wall)
  const d = K.lintel_mm - K.bars.cover_mm - K.bars.d / 2, side = Math.min(D.H, 2000), base = designOf(h, floorOn(h, T)), lintel = (/** @type {any} */ o) => {
    const L = o.w + 200, z = o.u0 - 100, f = above(h, o), points = f.points.map((x) => ({ u: x.u - z, P: x.q })), segs = [{ u0: 0, u1: L, q: base + (D.g * S.foundation.concrete_kn_m3 * K.wall_mm * K.lintel_mm) / 1e6 }, ...f.segs.map((x) => ({ u0: Math.max(0, x.u0 - z), u1: Math.min(L, x.u1 - z), q: x.q })).filter((x) => x.u1 - x.u0 > 1)], on = points.filter((x) => x.u > 0 && x.u < L);
    const r = overSupports({ L, at: [0, L], points: on, segs });
    // close to the end a load goes straight into the wall: β = a / 2d (at least a quarter)
    const V = [0, 1].map((e) => { const a = (/** @type {number} */ u) => (e ? L - u : u) - 100; return overSupports({ L, at: [0, L], points: on.map((x) => ({ ...x, P: x.P * Math.max(0.25, Math.min(1, a(x.u) / (2 * d))) })), segs: segs.map((x) => (e ? { ...x, u1: Math.min(x.u1, L - 100 - d) } : { ...x, u0: Math.max(x.u0, 100 + d) })).filter((x) => x.u1 > x.u0) }).R[e]; });
    const beside = [0, 1].map((e) => { const [p, q] = e ? [L - 100, L - 100 + side] : [100 - side, 100]; return (r.R[e] * 1000 + points.filter((x) => (e ? x.u >= L : x.u <= 0) && x.u > p && x.u < q).reduce((t, x) => t + x.P * 1000, 0) + f.segs.reduce((t, x) => t + x.q * Math.max(0, Math.min(q, x.u1 - z) - Math.max(p, x.u0 - z)), 0)) / side + base; });
    return { o, M: Math.abs(r.M), V: Math.max(...V), beside: Math.max(...beside), P: on.reduce((x, y) => x + y.P, 0) };
  };
  const all = list.map(lintel), worst = all.reduce((x, y) => (y.M > x.M ? y : x)), M = worst.M, V = Math.max(...all.map((x) => x.V));
  const As = (2 * Math.PI * K.bars.d ** 2) / 4, MR = (As * R.f_yd * 0.9 * d) / 1e6, VR = shearRd({ b: K.wall_mm, d, As, f_ck: R.f_ck });
  const checks = [
    { check: 'lintel: bending, two bars at its underside', ref: 'SS-EN 1992-1-1 6.1', value: M, limit: MR, u: M / MR, unit: 'kNm' },
    { check: 'lintel: shear at its end, without links', ref: 'SS-EN 1992-1-1 6.2.2 (6)', value: V, limit: VR, u: V / VR, unit: 'kN' },
  ];
  b.strengthResult('foundation', 'Basement: lintels over the openings in the walls', { checks, ok: checks.every((x) => x.u <= 1) }, `${K.wall_mm} × ${K.lintel_mm} mm with 2 ø${K.bars.d}, opening ${worst.o.w} mm (${worst.o.id}), ${worst.P.toFixed(1)} kN (design) of studs and trusses on it`, { code: 'strength.basement', error: (t) => `Strength: a lintel in the basement wall reaches ${percentOf(t.u)} % in ${t.check}; leave the openings out or let the engineer add links and bars.` });
  const N = Math.max(...all.map((x) => x.beside)), jamb = checkFooting(h, { ...D, hr: 0, W: { M: 0, V: 0 }, low: false, uls: N, cc: D.ccFoot }, D.B);
  b.strengthResult('foundation', 'Basement: strip footing beside the openings', jamb, `${D.B} × ${K.footing_mm} mm, ${N.toFixed(1)} kN/m (design) with the end of a lintel`, { ...GROUND, code: 'strength.foundation', error: (t) => `Strength: the footing beside an opening in the basement wall reaches ${percentOf(t.u)} % in ${t.check}; leave the openings out or let the engineer widen it.` });
  b.quantity('rebar_12', list.reduce((s, o) => s + (4 * (o.w + 1200) + 4 * (o.z1 - o.z0 + 1200)) / 1000, 0), 'two bars above, under and on both sides of every opening in the basement walls, 600 past it');
}

/** The slope: does the earth push the whole house down it? And how far the ground falls under the floor. */
function onSlope(h, steps, D, { zB }) {
  const { b, rules } = h, T = h.terrain, S = rules.structure, K = rules.framing.house.basement, E = S.foundation.earth;
  if (!T) return null;
  const low = Math.min(...alongOutline(T.outline).map((p) => groundBy(T, p))), under = zB - low;
  if (under > K.low_max_mm) b.message('error', `Basement: on the low side the ground lies ${m2(under)} m under the floor of the basement, more than ${m2(K.low_max_mm)} m: the slab would lie on deep fill between the walls and the door high above the ground – a lower floor level, a crawl space there, or a place on the plot that is flatter.`, 'basement.low');
  // per side of the rectangle the push of its earth down to the underside of the footing; the difference in both directions at once
  // has to be held by friction
  const push = steps.map((e) => { const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), n = 20; let G = 0, Q = 0; for (let i = 0; i < n; i++) { const s = (i + 0.5) / n, r = earthAtRest(E, earthAt(h, e, s) - (e.pieces.find((p) => s * len <= p.u1 + 1) ?? e.pieces.at(-1)).zF + K.footing_mm); G += (r.G * len) / 1000 / n; Q += (r.Q * len) / 1000 / n; } return { G, Q }; });
  const pairs = [[0, 2], [1, 3]].map(([i, j]) => { const [x, y] = push[i].G > push[j].G ? [push[i], push[j]] : [push[j], push[i]]; return D.g * x.G + D.gq * x.Q - y.G; }), Fd = Math.hypot(...pairs.map((x) => Math.max(0, x))), Rd = E.friction * D.slides;
  const checks = [{ check: 'sliding of the whole house on its footings, the difference in earth pressure in both directions together', ref: 'SS-EN 1997-1 6.5.3', value: Fd, limit: Rd, u: Fd / Rd, unit: 'kN' }];
  b.strengthResult('foundation', 'Basement: sliding down the slope', { checks, ok: Fd <= Rd }, `${Math.round(Fd)} kN of earth pressure more on the high side, ${Math.round(D.slides)} kN of dead load on the footings`, { code: 'strength.basement', error: (t) => `Strength: the earth on the high side pushes the basement down the slope, ${percentOf(t.u)} % of what friction holds; a geotechnical engineer has to design it.` });
  const n = steps.reduce((s, e) => s + e.pieces.length - 1, 0);
  b.message('info', `Sloping plot: under the house the existing ground lies between ${m2(T.min)} and ${m2(T.max)} m from the finished floor (0). The basement stands in the slope: its walls hold the earth on the high side, on the low side the ground lies ${m2(-under)} m over the floor of the basement (with a minus: under it).${n ? ` The footing goes down in ${n} step(s) of ${K.step_mm} mm to stay clear of the frost.` : ''} On the low side frost can reach in under the floor of the basement: stone that does not heave under it, or more insulation, by the engineer. The stability of the slope itself is not calculated: the geotechnical engineer looks at it.`, 'slope');
  return low;
}

/** The stone that fills the whole pit outside the boards, `w` mm wide at the bottom, m³: along the walls and in the four corners. */
function behindWall(h, steps, w) {
  const K = h.rules.framing.house.basement, W = w / 1000, s = K.side_slope, deep = (e, u) => Math.max(0, earthAt(h, e, u) - K.fill_top_mm - (e.pieces.find((p) => u * Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) <= p.u1 + 1) ?? e.pieces.at(-1)).zF) / 1000;
  return steps.reduce((t, e) => { const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 1000, n = 24, c = deep(e, 0); let m = 0; for (let i = 0; i < n; i++) { const d = deep(e, (i + 0.5) / n); m += ((W * d + (s * d * d) / 2) * len) / n; } return t + m + W * W * c + W * s * c * c + (s * s * c ** 3) / 3; }, 0);
}

/** Quantities and steps of the concrete work. */
function quantities(h, T, { sum, D, inner, corners, eps }) {
  const { b, rules } = h, K = rules.framing.house.basement, R = K.bars, lap = rules.framing.house.groundwork.bars.bond * R.d, Pm = T.Pm, H = D.H, at = (cc) => Math.ceil((Pm * 1000) / cc);
  b.quantity('concrete_c25', sum.wall, `basement walls ${K.wall_mm} mm`);
  b.quantity('concrete_c25', sum.foot, `strip footing ${D.B} × ${K.footing_mm} under the basement walls`);
  b.quantity('concrete_c25', (inner * K.slab_mm) / 1000, `floor of the basement ${K.slab_mm} mm`);
  b.quantity('eps_s100_100', (eps * K.eps_mm) / 100, 'under the floor of the basement, between the footings');
  b.quantity('radon_membrane', inner + Pm * 0.5, 'on the EPS and the top of the footings under the floor of the basement, up against the walls and taped there');
  b.quantity('reinforcement_mesh', inner, `floor of the basement, in the middle of the ${K.slab_mm} mm`);
  b.quantity('drain_board_100', sum.boards, 'against the outside of the basement walls, from the footing to the ground');
  const n = Math.ceil(H / R.across_mm) + 1, rows = [
    { mark: 'A', kind: 'wall_out', cc: D.cc, n: at(D.cc), length: Math.round(H + lap - R.cover_mm) }, { mark: 'B', kind: 'wall_in', cc: R.across_mm, n: at(R.across_mm), length: Math.round(H + lap - R.cover_mm) },
    { mark: 'C', kind: 'wall_level', cc: R.across_mm, n: 2 * n, length: null, total: 2 * n * (Pm * 1.12) }, { mark: 'D', kind: 'starter', cc: D.cc, n: at(D.cc) + at(R.across_mm), length: Math.round(lap + K.footing_mm + 500) },
    { mark: 'E', kind: 'foot_across', cc: D.ccFoot, n: at(D.ccFoot), length: D.B - 2 * R.cover_mm }, { mark: 'F', kind: 'foot_along', cc: R.across_mm, n: Math.ceil(D.B / R.across_mm) + 1, length: null, total: (Math.ceil(D.B / R.across_mm) + 1) * Pm * 1.12 },
    { mark: 'G', kind: 'corner', n: 2 * n * corners, length: 1500, item: 'starter_corner_12' }].map((r) => ({ ...r, ...(r.length && !r.item ? { total: (r.n * r.length) / 1000 } : {}) }));
  b.quantity('rebar_12', rows.reduce((s, r) => s + (r.total ?? 0), 0), `basement walls and their footing, laps ${lap}; the engineer decides the reinforcement`);
  b.item('starter_corner_12', 2 * n * corners, 'corners of the basement walls, one for every level bar');
  b.item('mesh_spacer', Math.ceil(inner * rules.framing.house.groundwork.spacers_per_m2 + sum.face * 4), 'under the mesh of the floor and between the bars of the walls and the form');
  b.quantity('sill_seal', Pm, `under the sill ${rules.framing.house.crawl.sill}`);
  b.item('chemical_anchor', Math.ceil(Pm / (rules.framing.house.anchor_spacing_mm / 1000)) + corners, `sill to the basement wall, at most ${rules.framing.house.anchor_spacing_mm} c/c and 300 from the corners`);
  b.item('foundation_vent', Math.max(4, Math.ceil(Pm / (K.vent_spacing_mm / 1000))), 'through the basement walls above the ground, on all sides');
  return { ...rules.framing.house.groundwork.bars, ...R, lap, rows };
}

/** The basement of a house, or the crawl space with an error where it cannot be made. @param {any} h house context */
export function basement(h) {
  if (h.outline.length < 4) return undefined;
  if (refused(h)) return crawlSpace(h);
  const { b, rules, outline } = h, K = rules.framing.house.basement, C = rules.framing.house.crawl, FR = rules.structure.foundation;
  notMade(h);
  const want = Number(h.project.building.foundation.clear), clear = K.clear_heights_mm.includes(want) ? want : K.clear_mm;
  if (h.project.building.foundation.clear != null && clear !== want) b.message('warning', `Basement: a clear height of ${h.project.building.foundation.clear} mm is not one of ${K.clear_heights_mm.join(', ')}; ${clear} mm is used.`, 'basement.clear');
  h.cellar = { zF: 0, columns: [] };
  const T = timberFloor(h), { F, P, groups, zJ, zU, zS, zG, A } = T, zB = zU - C.wind_barrier - clear, zF = zB - K.slab_mm;
  h.cellar.zF = zF;
  b.begin('Basement', 'walls, footing, floor, columns and the timber floor over it');
  const gr = groundOf(rules.structure, h.project.building.foundation), H0 = frostInsulation(FR.frost, municipalityOf(rules, h.project.site)?.fgeo ?? 1).H0 * 1000;
  const below = Math.max(rules.framing.house.groundwork.least_depth_mm, gr.heaves === false ? 0 : H0) - K.footing_mm - rules.framing.house.groundwork.stone_mm;
  h.cellar.zG = zG;
  // on a level plot the strip goes down in a trench where frost reaches under it
  const down = h.terrain ? 0 : K.step_mm * Math.max(0, Math.ceil((zF - zG + Math.max(100, below)) / K.step_mm - 1e-6)), steps = allSteps(h, { zF, course: K.step_mm, below: Math.max(100, below) }).map((e) => (down ? { ...e, pieces: e.pieces.map((p) => ({ ...p, zF: p.zF - down })) } : e));
  if (down) b.message('info', `Basement, frost: the ground freezes to about ${(H0 / 1000).toFixed(1)} m here, deeper than the footing of this basement would lie. The strip footing goes down ${down} mm more in a trench; its wall is calculated with that height. The floor and the pads of the columns stay where they are: a basement that is not heated and is aired can freeze, so let the engineer decide on insulation outside the walls and stone that does not heave under the floor.`, 'basement.frost');
  const D = /** @type {any} */ (design(h, T, heights(h, steps, { zF, zS }))), hr = D.hr;
  // the walls round the house, a door and windows on the free side of a slope, the sill and the rim joists
  const edges = edgeStrips(F, P), ends = groups.flatMap((g) => (g.lines ?? []).flatMap((l) => [[g.a0, l.c], [g.a1, l.c]])), open = [], sum = { wall: 0, foot: 0, face: 0, boards: 0 };
  const order = steps.map((e, i) => ({ i, low: h.terrain ? alongOutline([e.a, e.b, e.a]).reduce((s, p, _, L) => s + groundBy(h.terrain, p) / L.length, 0) : 0 })).sort((x, y) => x.low - y.low);
  const own = new Map();
  for (const { i } of order) { const e = steps[i], len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), pa = F.ac(e.a), pb = F.ac(e.b), clearAt = ends.filter(([a, c]) => Math.abs((a - pa[0]) * (pb[1] - pa[1]) - (c - pa[1]) * (pb[0] - pa[0])) / len < 5).map(([a, c]) => Math.hypot(a - pa[0], c - pa[1])); const list = openingsOn(h, e, { zB, zS, len, clear: clearAt, door: !open.some((o) => o.kind === 'door') }); own.set(i, list); for (const o of list) open.push({ ...o, side: i, E: edges[i], a: e.a, b: e.b }); }
  for (const E of edges) { const r = drawEdge(h, F, E, steps[E.i], own.get(E.i) ?? [], { zS, B: D.B }); for (const k of ['wall', 'foot', 'face', 'boards']) sum[k] += r[k]; sillAndRim(h, F, E, { zS, zU, hj: T.hj }); }
  drawOpenings(h, F, T, open, D);
  // floor, columns under the beams, the timber floor
  const t = K.wall_mm, xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs) + t, Math.max(...xs) - t, Math.min(...ys) + t, Math.max(...ys) - t], R = (z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], inner = ((x1 - x0) * (y1 - y0)) / 1e6, k = down >= K.eps_mm ? 0 : D.B - K.heel_mm - t, eps = Math.max(0, (x1 - x0 - 2 * k) * (y1 - y0 - 2 * k)) / 1e6;
  b.shape({ name: 'Floor of the basement (concrete)', role: ROLE.slab, poly: R(zF), n: [0, 0, 1], axis: [1, 0, 0], t: K.slab_mm, colour: '#b8b8b4', layer: 'floor' });
  if (x1 - x0 > 2 * k + 100 && y1 - y0 > 2 * k + 100) b.shape({ name: 'EPS under the floor of the basement', role: ROLE.groundInsulation, poly: [[x0 + k, y0 + k], [x1 - k, y0 + k], [x1 - k, y1 - k], [x0 + k, y1 - k]].map((p) => [...p, zF - K.eps_mm]), n: [0, 0, 1], axis: [1, 0, 0], t: K.eps_mm, colour: '#ececec', layer: 'floor' });
  for (const g of groups) if (!g.error) band(h, F, P, g, { zJ, zU, zS, zF, zG, inner: [] });
  layers(h, F, { zJ, zU, zG, hj: T.hj, A });
  const kc = FR.concrete_kn_m3, slabG = (kc * K.slab_mm) / 1000, total = D.G + kc * (sum.wall + sum.foot) + slabG * inner;
  Object.assign(D, { slides: total - slabG * inner, gq: rules.structure.safety.gamma_d[h.loads.safetyClass] * rules.structure.combination.q });
  const low = onSlope(h, steps, D, { zB });
  b.end();
  const bars = quantities(h, T, { sum, D, inner, corners: 4, eps });
  const beams = groups.flatMap((g) => (g.lines ?? []).map((l) => l.beam?.depth ?? 0)), under = clear + C.wind_barrier - Math.max(0, ...beams), water = floats(total, A, FR.earth.water_kn_m3), thin = floats(slabG, 1, FR.earth.water_kn_m3);
  if (beams.length && under < K.beam_clear_mm) b.message('warning', `Basement: ${Math.round(under)} mm headroom under the floor beams, less than ${K.beam_clear_mm} mm (practice): choose a higher basement, or a load-bearing wall that divides the span.`, 'basement.height');
  messages(h, { open, water, thin, D });
  b.infoLine('Basement', `${inner.toFixed(1)} m² inside the walls, unheated, ${clear} mm high${beams.length ? ` (${Math.round(under)} mm under the floor beams)` : ''}; walls ${t} mm of concrete on a footing ${D.B} × ${K.footing_mm}, its floor ${m2(-zB)} m under the finished floor; joists 45 × ${T.hj} c/c ${C.joist_spacing_mm}${h.cellar.columns.length ? `, ${h.cellar.columns.length} columns under the beams` : ''}${open.length ? `, ${open.filter((o) => o.kind === 'window').length} window(s) and ${open.filter((o) => o.kind === 'door').length} door(s) on the free side` : ''}`);
  const lower = h.terrain ? (p) => { const e = steps.map((s) => { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), u = Math.max(0, Math.min(L, ((p[0] - s.a[0]) * (s.b[0] - s.a[0]) + (p[1] - s.a[1]) * (s.b[1] - s.a[1])) / L)); return { s, u, d: Math.hypot(p[0] - s.a[0] - ((s.b[0] - s.a[0]) * u) / L, p[1] - s.a[1] - ((s.b[1] - s.a[1]) * u) / L) }; }).reduce((x, y) => (y.d < x.d ? y : x)); return e.d > D.B + 400 ? 0 : zF - (e.s.pieces.find((q) => e.u <= q.u1 + 1) ?? e.s.pieces.at(-1)).zF; } : undefined;
  const ground = basementGround(h, { zF, zG, B: D.B, lower, bars, eps: h.terrain ? inner : eps, boards: sum.boards, face: sum.face, clear, down, trench: (T.Pm * down * (D.B + 2 * K.trench_side_mm)) / 1e6, behind: K.clay.includes(h.project.building.foundation.ground) ? (w) => behindWall(h, steps, w) : null, door: open.some((o) => o.kind === 'door') });
  const openings = open.map((o) => ({ id: o.id, kind: o.kind, side: o.side, a: o.a, b: o.b, u0: o.u0, u1: o.u1, z0: o.z0, z1: o.z1 }));
  return { ...floorInfo(h, T), ground, inner: [], ...(h.terrain ? { steps: steps.map((e) => ({ a: e.a, b: e.b, pieces: e.pieces })) } : {}),
    basement: { zFloor: zB, zF, clear, t, B: D.B, heel: K.heel_mm, footing: K.footing_mm, slab: K.slab_mm, eps: K.eps_mm, boards: K.wall_insulation_mm, cc: D.cc, ccFoot: D.ccFoot, hr, low, area: inner, face: sum.face, openings, columns: h.cellar.columns, column: K.column_mm, epsArea: eps, down, volume: (inner * clear) / 1000, water, moment: D.W.M } };
}

/** Moisture, water, radon, the way in and what stays with the engineer. */
function messages(h, { open, water, thin, D }) {
  const { b, rules } = h, K = rules.framing.house.basement, E = rules.structure.foundation.earth, C = E.compaction, F = rules.structure.foundation.reinforced;
  b.message('info', `Basement: earth pressure at rest, K0 ${(1 - Math.sin((E.phi_deg * Math.PI) / 180)).toFixed(2)} with ${E.gamma_kn_m3} kN/m³ and ${E.surcharge_kpa} kN/m² on the ground beside the house, ${m2(Math.max(0, D.hr))} m high; the water is kept out by the drain. The fill is compacted with a plate of at most ${C.weight_kg} kg and ${C.force_kn} kN, no nearer than ${C.from_boards_mm} mm to the boards: its push is in the calculation (after Ingold), about ${compaction(E).s.toFixed(1)} kN/m². No lorry, crane or excavator near the walls. The push on the foot of the wall goes into the footing and the floor cast against it: the rough joint and its bars are the engineer's, and where the footing lies deeper than the floor the stone between them has to be compacted hard. The calculation is a proposal: the structural engineer and the geotechnical engineer decide, a basement asks a geotechnical survey.`, 'basement');
  if (K.clay.includes(h.project.building.foundation.ground)) b.message('warning', 'Basement: clay or silt beside the wall presses harder than the friction soil this calculation counts with, most of all when it is wet or freezes. So the whole width of the pit is filled with washed stone here, on the list, in the section and in the steps, and none of the dug-out soil goes back against the wall. Let the geotechnical engineer give the earth pressure.', 'basement.clay');
  b.message('info', `Basement, moisture: concrete is not tight by itself. Drained insulation boards ${K.wall_insulation_mm} mm outside the walls, geotextile and ${K.drain_fill_mm} mm washed stone against them, the drain lower than the floor, a capillary-breaking layer and EPS with a radon membrane on it under the floor. An unheated basement is cold and damp in summer: air it, put nothing organic against the walls (no studs with wool on the inside), and use a dehumidifier.`, 'basement.moisture');
  b.message('info', `Basement, radon: the membrane lies on the EPS, right under the concrete of the floor, runs on over the top of the footings and is taped up against the walls, every pipe through floor or wall gets a collar, and the hatch or door to the house closes tight; lay a radon pipe in the stone under the floor when the survey says high-radon ground.`, 'basement.radon');
  const level = (2 * Math.PI * K.bars.d ** 2 * 1000) / 4 / K.bars.across_mm, need = (F.f_ctm * K.wall_mm * 1000) / F.f_yk, Mcr = (F.f_ctm * K.wall_mm ** 2) / 6000;
  b.message('info', `Basement, cracks: the width of cracks is not calculated. The level bars give ${Math.round(level)} mm² per m of wall; a wall that its footing holds while it dries and shrinks may ask ${Math.round(need)} or more (SS-EN 1992-1-1 7.3.2, from memory). ${D.W.Mk > Mcr ? `On the ground side the earth also bends the wall past the moment at which its concrete cracks (${D.W.Mk.toFixed(1)} against ${Mcr.toFixed(1)} kNm/m). ` : ''}Joints, more level bars and what keeps a crack tight against water are the structural engineer's.`, 'basement.cracks');
  b.message('info', `Basement, water: the house as a whole would float with water ${water.toFixed(1)} m over the underside of the basement floor, the floor alone lifts already at ${thin.toFixed(2)} m. The drain has to work: an outlet that runs by itself or a pump with an alarm, and inspection shafts to flush it. Know the highest groundwater before you choose a basement.`, 'basement.water');
  const mean = h.terrain ? h.terrain.mean : -rules.framing.house.crawl.floor_above_ground_mm;
  if (-mean > K.storey_from_mm) b.message('info', `Basement: the floor over it lies ${m2(-mean)} m above the mean ground beside the house, more than ${m2(K.storey_from_mm)} m: the basement then counts as a storey (PBF 1 kap. 4 §, read in Boverket report 2014:4), which matters for the detailed plan and the building height.`, 'basement.storey');
  if (!open.some((o) => o.kind === 'door')) b.message('warning', h.terrain && h.project.building.foundation.openings === false ? 'Basement: no way in is made because the choice "Door and windows on the free side" is off. Turn it on, or plan a stair from the house (an opening in the timber floor) or an outside stairwell with walls that hold the earth, with the engineer.' : h.terrain ? 'Basement: no way in is generated – nowhere along the walls does the ground lie low enough for a door, or the basement is too low for one of 2.1 m under its lintel (choose 2400 mm). A stair from the house (an opening in the timber floor) or an outside stairwell with walls that hold the earth has to be planned with the engineer.' : 'Basement: no way in is generated on a level plot. A stair from the house (an opening in the timber floor) or an outside stairwell with walls that hold the earth has to be planned with the engineer; on a sloping plot the app puts a door on the free side.', 'basement.access');
}
