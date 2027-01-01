// A wood stove (*braskamin*) with a steel module chimney (*modulskorsten av stål*, rules house_roof.stove). The pipe
// goes straight up from the stove, between the joists and the rafters; only a floor joist between the storeys may be cut
// for it (a trimmed bay, chimneybay.js): its place is tested
// against everything the other generators made. Without a chosen place the app looks along the walls of the living
// room for one near the ridge (a short pipe outside). A chosen place is never moved: what does not fit is reported.
// Noggins beside the pipe carry the ends of the ceiling battens and the roof boarding that are cut for it.
import { ROLE, LAYER, layerOf } from '../../core/roles.js';
import { add, mul, dot, cross } from '../../core/geometry.js';
import { zones, wallsOf, insidePoly } from '../../core/furnishplan.js';
import { floorJoists, planBay, trimBay } from './chimneybay.js';
import { sizeMember } from '../../structure/members.js';
import { struct } from '../common.js';
import { percentOf } from '../../core/rounding.js';

const SKIP = new Set([ROLE.roofBoarding, ROLE.floorBoard, ROLE.floorSheet, ROLE.stove, ROLE.chimney]);
/** Timber: the parts, and the shapes of the framing (a factory truss is bought, not cut). */
const timber = (b) => [...b.parts, ...b.shapes.filter((x) => !x.hardware && layerOf(x) === LAYER.framing)];
/** Shapes (not timber) that the pipe cannot go through. */
const SOLID = new Set([ROLE.ridgeBatten, ROLE.hipCap, ROLE.loftHatch, ROLE.loftLadder, ROLE.railing, ROLE.gutter]);
const CARRY = new Set([ROLE.joist, ROLE.ceilingJoist, ROLE.edgeJoist, ROLE.trussBottomChord]), SLOPE = new Set([ROLE.rafter, ROLE.shortRafter, ROLE.dormerRafter, ROLE.trussTopChord]);
/** The name of a room that says it is a workshop: there is no room type for it. */
const WORKSHOP = /workshop|verkstad|snickeri|werkplaats/i;
/** The way the front looks: a unit vector in the plan. */
export const FRONT = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] };

const corners = (d) => [...d.bottom, ...d.bottom.map((p) => add(p, mul(d.n, d.t)))];
export const boxOf = (q) => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
export const meets = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;

/** The convex outline of points in the plan. */
export function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const o = []; for (const q of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(q); } return o.slice(0, -1); };
  return [...half(p), ...half([...p].reverse())];
}
/** Distance from a point to an outline, 0 inside it. */
export function away(p, poly) {
  if (poly.length > 2 && insidePoly(p, poly)) return 0;
  return Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], d = [b[0] - a[0], b[1] - a[1]], l = d[0] ** 2 + d[1] ** 2 || 1, s = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)); return Math.hypot(p[0] - a[0] - s * d[0], p[1] - a[1] - s * d[1]); }));
}

/** The stove, its hearth plate and the room it needs, for a pipe at p and a front that looks to `dir`. */
export function stoveBoxes(V, p, dir) {
  const f = FRONT[dir] ?? FRONT.s, s = [-f[1], f[0]], { body: B, clear: C, plate: P } = V, back = -B.outlet_from_back_mm, front = back + B.depth_mm, w = B.width_mm / 2;
  const quad = (a0, a1, half) => [[a0, -half], [a1, -half], [a1, half], [a0, half]].map(([a, c]) => [p[0] + f[0] * a + s[0] * c, p[1] + f[1] * a + s[1] * c]);
  return { body: quad(back, front, w), plate: quad(back, front + P.front_mm, w + P.side_mm), beside: quad(back - C.back_mm, front, w + C.side_mm), before: quad(back, front + C.front_mm, w) };
}

/** The top of the roof covering over a point: { z, tan } or null. */
export function coveringAt(b, p) {
  let best = null;
  for (const d of b.shapes) {
    if (d.role !== ROLE.roofCovering && d.role !== ROLE.dormerCovering) continue;
    const n = d.n[2] < 0 ? mul(d.n, -1) : d.n, base = d.n[2] < 0 ? add(d.bottom[0], [0, 0, 0]) : add(d.bottom[0], mul(d.n, d.t));
    if (n[2] < 0.1 || !insidePoly(p, d.bottom)) continue;
    const z = base[2] - (n[0] * (p[0] - base[0]) + n[1] * (p[1] - base[1])) / n[2];
    if (!best || z > best.z) best = { z, tan: Math.hypot(n[0], n[1]) / n[2], n };
  }
  return best;
}

/** Everything over the stove that the pipe must stay clear of, as outlines in the plan. */
export function blockers(b, z0) {
  const out = [];
  for (const d of [...timber(b).filter((x) => !SKIP.has(x.role)), ...b.shapes.filter((x) => SOLID.has(x.role))]) {
    const c = corners(d);
    if (Math.max(...c.map((q) => q[2])) > z0) out.push({ d, poly: hull(c) });
  }
  return out;
}

/** What is wrong with a place: near, the distance to the nearest member (what); texts, codes of what does not fit in the room. */
function judge(ctx, p, dir, quick = false) {
  const { L, V, block, keep, low, walls, upper } = ctx, r = V.pipe.outer_mm / 2 + V.pipe.to_timber_mm, q = stoveBoxes(V, p, dir), box = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, boxOf(v)]));
  const texts = [], disc = [p[0] - r, p[1] - r, p[0] + r, p[1] + r];
  const wall = walls.find((w) => [box.body, box.beside, box.before].some((x) => meets(x, w.box)));
  if (wall) texts.push('wall');
  if (keep.some((x) => meets(x, box.plate))) texts.push('way');
  if (upper && (upper.walls.some((w) => meets(disc, w.box)) || upper.keep.some((x) => meets(disc, x)))) texts.push('upper');
  const room = (L.rooms ?? []).find((x) => x.poly?.length > 2 && insidePoly(p, x.poly));
  if (!room || !q.body.every((c) => insidePoly(c, room.poly))) texts.push('room');
  // the timber last: it is the slow part, and a place that is wrong already needs no answer in a search
  let near = Infinity, what = null;
  if (!quick || !texts.length) for (const x of block) { const a = away(p, x.poly); if (a < near) { near = a; what = x.d; } }
  const bay = planBay(ctx.h, r, p, ctx.fj);
  if (bay.error) texts.push('bay');
  return { r, near, what, wall, room, texts, bay, window: low.some((x) => meets(x, box.body)) };
}

/** The best place along the walls of the living room (else the kitchen or the hall): close to the ridge, in the middle of a bay. */
function findPlace(ctx) {
  const { L, V, walls, ridge } = ctx, off = V.clear.back_mm + V.body.outlet_from_back_mm;
  let best = null;
  for (const w of walls) for (const [face, sg] of w.exterior ? [[w.hi, 1]] : [[w.hi, 1], [w.lo, -1]]) {
    const v = [w.v[0] * sg, w.v[1] * sg], dir = Object.keys(FRONT).find((k) => FRONT[k][0] * v[0] + FRONT[k][1] * v[1] > 0.99);
    if (!dir) continue;
    for (let u = 0; u <= w.len; u += 25) {
      const p = [0, 1].map((k) => w.o[k] + w.u[k] * u + w.v[k] * face + v[k] * (off + 2)), room = (L.rooms ?? []).find((x) => x.poly?.length > 2 && insidePoly(p, x.poly)), rank = V.rooms.indexOf(room?.type);
      if (rank < 0) continue;
      if (ridge(p) < V.from_ridge_mm) continue;
      const score = rank * 20000 + (w.exterior ? 1500 : 0) + ridge(p);
      if (best && score >= best.score + 300) continue;
      const j = judge(ctx, p, dir, true), total = score + 3 * Math.max(0, 90 - (j.near - j.r)) + (j.window ? 2500 : 0) + 1500 * (j.bay.cut?.length ?? 0);
      if (j.near < j.r || j.texts.length || !coveringAt(ctx.b, p) || (best && total >= best.score)) continue;
      best = { score: total, at: p.map(Math.round), dir };
    }
  }
  return best;
}

/**
 * Place the stove and build it with its chimney. Sets h.stove, what the plans, the roof ladder and the floor heating
 * need; nothing without `building.stove` or without a roof.
 * @param {any} h ground storey @param {any} R the roof @param {any} L the layout so far
 */
export function stove(h, R, L) {
  const cfg = h.project.building.stove, V = h.rules.framing.house_roof.stove, { b } = h;
  if (!cfg || !V) return;
  const rect = (w) => { const q = [[0, w.lo], [w.len, w.lo], [w.len, w.hi], [0, w.hi]].map(([u, v]) => [0, 1].map((k) => w.o[k] + w.u[k] * u + w.v[k] * v)); return { ...w, box: boxOf(q) }; };
  const cs = h.strips.map((s) => (s.c0 + s.c1) / 2), ridge = (p) => Math.min(...cs.map((c) => Math.abs(R.F.ac(p)[1] - c)));
  const fj = floorJoists(h), ctx = { h, b, L, V, ridge, fj, block: blockers(b, V.body.height_mm + 20).filter((x) => !fj.includes(x.d)), walls: wallsOf(L, 0).map(rect), ...zones(L, 0), upper: L.storeys?.[1] ? { walls: wallsOf(L, 1).map(rect), keep: zones(L, 1).keep } : null };
  const chosen = Array.isArray(cfg.at), at = chosen ? { at: cfg.at.map(Number), dir: FRONT[cfg.dir] ? cfg.dir : 's' } : findPlace(ctx);
  if (!at) { b.message('error', `Wood stove: no place found along the walls of the living room, the kitchen or the hall where the chimney (Ø${V.pipe.outer_mm} and ${V.pipe.to_timber_mm} mm on every side) goes up between the rafters and the ceiling joists, or through a trimmed bay in the floor between the storeys. Put it where you want it.`, 'stove.place'); return; }
  const p = at.at, j = judge(ctx, p, at.dir), cover = coveringAt(b, p);
  if (j.near < j.r) {
    const to = shift(ctx, p, at.dir), close = Math.round(Math.max(0, j.near - V.pipe.outer_mm / 2)), need = V.pipe.to_timber_mm;
    if (to) b.message('error', `Wood stove: the chimney comes within ${close} mm of a member above it (${j.what.name}); ${need} mm is needed. It fits ${to.d} mm ${to.k === 'n' ? 'to the back of the plan' : to.k === 'e' ? 'to the right' : to.k === 's' ? 'to the front of the plan' : 'to the left'}.`, 'stove.timber');
    else b.message('error', `Wood stove: the chimney comes within ${close} mm of a member above it (${j.what.name}); ${need} mm is needed. No place nearby fits: choose another wall.`, 'stove.timber');
  }
  if (j.texts.includes('wall')) b.message('warning', `Wood stove: wall ${j.wall.id} is nearer than an ordinary stove allows (${V.clear.back_mm} mm behind, ${V.clear.side_mm} mm beside, ${V.clear.front_mm} mm in front); the sheet of the stove you buy decides.`, 'stove.room');
  if (j.texts.includes('way')) b.message('error', 'Wood stove: it stands in the way of a door, the stairs or the loft ladder.', 'stove.room');
  if (j.texts.includes('upper')) b.message('error', 'Wood stove: on the upper floor the chimney comes up in a wall, before a door or in the stairs opening.', 'stove.room');
  if (j.texts.includes('room')) b.message('warning', 'Wood stove: it does not stand in one room.', 'stove.room');
  const at0 = j.room?.name ?? j.room?.id;
  if (j.room?.type === 'garage' || WORKSHOP.test(j.room?.name ?? '')) b.message('error', `Wood stove: ${at0} is a garage or a workshop, where no stove may stand (BFS 2024:7 4 kap. 15 §: gas and dust there catch fire) unless a fire consultant designs special measures. Choose another room.`, 'stove.room');
  else if (j.room?.type === 'storage') b.message('warning', `Wood stove: it stands in the storage room ${at0} – not allowed where fumes or fine dust that catch fire can gather, such as petrol, paint or sawdust (BFS 2024:7 4 kap. 15 §). Choose another room, or keep nothing like that there.`, 'stove.room');
  if (j.bay.error) b.message('error', `Wood stove: the floor between the storeys cannot be trimmed for the chimney here: ${j.bay.error}. Move the stove along the wall.`, 'stove.timber');
  if (!cover) { b.message('error', 'Wood stove: there is no roof above it to take the chimney through.', 'stove.place'); return; }
  build(h, R, V, { p, dir: at.dir, chosen, cover, cfg, ctx, hits: j.near < j.r, bay: j.bay });
}

/** The nearest place in the four directions where the chimney and the stove fit: { d (mm), k }, or null. */
function shift(ctx, p, dir) {
  for (let d = 10; d <= 700; d += 10) for (const k of ['e', 'w', 'n', 's']) { const j = judge(ctx, [p[0] + FRONT[k][0] * d, p[1] + FRONT[k][1] * d], dir, true); if (j.near >= j.r && !j.texts.length) return { d, k }; }
  return null;
}

/** A standing cylinder as a prism of 20 sides. */
function pipe(b, p, z0, z1, d, o) {
  const poly = Array.from({ length: 20 }, (_, i) => [p[0] + (d / 2) * Math.cos((i * Math.PI) / 10), p[1] + (d / 2) * Math.sin((i * Math.PI) / 10), z0]);
  b.shape({ role: ROLE.chimney, poly, n: [0, 0, 1], axis: [1, 0, 0], t: z1 - z0, colour: '#2f3133', ...o });
}

function build(h, R, V, { p, dir, chosen, cover, cfg, ctx, hits, bay }) {
  const { b } = h, D = V.pipe, q = stoveBoxes(V, p, dir), z0 = 0, zS = V.body.height_mm, H = h.H, ca = 1 / Math.hypot(1, cover.tan), slab = h.foundation?.kind !== 'crawl';
  const over = V.over_roof_mm / ca + (D.outer_mm / 2) * cover.tan, mouth = Math.ceil((cover.z + over) / 10) * 10, len = mouth - zS, kg = V.body.kg + (D.kg_m * len) / 1000, up = mouth - cover.z;
  b.begin('Wood stove and chimney', `a free-standing wood stove (braskamin) with a straight steel module chimney, ${(len / 1000).toFixed(1)} m`);
  const flat = (poly, z, t, name, role, colour) => b.shape({ name, role, poly: poly.map(([x, y]) => [x, y, z]), n: [0, 0, 1], axis: [1, 0, 0], t, colour, kg: role === ROLE.stove ? V.body.kg : 0 });
  flat(q.plate, z0, 8, 'Hearth plate (eldstadsplan)', ROLE.hearthPlate, '#6d7478');
  flat(q.body, z0 + 8, zS - 8, 'Wood stove (braskamin)', ROLE.stove, '#26282a');
  const f = FRONT[dir], s = [-f[1], f[0]], a = V.body.depth_mm - V.body.outlet_from_back_mm, w = V.body.width_mm / 2 - 60;
  flat([[a, -w], [a + 4, -w], [a + 4, w], [a, w]].map(([x, y]) => [p[0] + f[0] * x + s[0] * y, p[1] + f[1] * x + s[1] * y]), 380, 420, 'Wood stove: glass door', ROLE.stove, '#c9793a');
  // half insulated in the room of the stove, fully insulated from under the first ceiling
  pipe(b, p, zS, H - 40, D.room_mm, { name: 'Chimney in the room of the stove (half insulated)', kg: (D.kg_m * (H - 40 - zS)) / 1000 });
  pipe(b, p, H - 40, cover.z - (D.outer_mm / 2) * cover.tan, D.outer_mm, { name: 'Steel module chimney (modulskorsten)', kg: (D.kg_m * (cover.z - H)) / 1000 });
  pipe(b, p, cover.z - (D.outer_mm / 2) * cover.tan, mouth, D.outer_mm, { name: 'Steel module chimney over the roof', layer: 'roof', kg: (D.kg_m * up) / 1000 });
  pipe(b, p, cover.z + (D.outer_mm / 2) * cover.tan, cover.z + (D.outer_mm / 2) * cover.tan + 60, D.outer_mm + 70, { name: 'Roof collar of the chimney', layer: 'roof' });
  pipe(b, p, mouth, mouth + 60, D.outer_mm + 60, { name: 'Chimney cap', layer: 'roof' });
  const cut = hits || bay.error ? 0 : trimBay(h, bay), nog = hits ? 0 : noggins(h, V, p);
  // bought: the shortest package that reaches, else the longest with metres added
  const sizes = Object.keys(V.packages).map(Number).sort((x, y) => x - y), size = sizes.find((x) => x >= len) ?? sizes.at(-1), more = Math.max(0, Math.ceil((len - size) / 1000));
  b.item('wood_stove', 1, 'chosen by you: the size follows the heat need, the distances its CE sheet');
  b.item('hearth_plate', 1, `at least ${V.body.width_mm + 2 * V.plate.side_mm} × ${V.body.depth_mm + V.plate.front_mm} mm`);
  b.item(V.packages[size], 1, `${(len / 1000).toFixed(2)} m from the stove to the mouth`);
  if (more) b.item('chimney_extra_m', more, 'the chimney is longer than the longest package');
  if (h.floor) b.item('chimney_plate', 1, 'through the upper floor');
  const air = cfg.air !== false;
  if (air) b.item('stove_air_duct', 1, slab ? 'in the ground under the slab, laid before the pour' : h.cellar ? 'through the basement, insulated' : 'through the crawl space');
  if (up > V.platform_from_mm) b.item('chimney_platform', 1, `the mouth is ${(up / 1000).toFixed(1)} m above the roof beside it`);
  report(h, V, { cut, p, ridge: ctx.ridge(p), len, up, mouth, kg, air, slab, chosen, zr: Math.max(...ctx.block.filter((x) => SLOPE.has(x.d.role)).flatMap((x) => corners(x.d).map((c) => c[2])), 0) });
  if (air && slab) b.step('stove_air', `Air duct of the wood stove, Ø${V.air_duct_mm}: under the slab from the outer wall to the stove, its end closed against mud until the stove stands on it.`);
  b.step('chimney', `Way of the chimney, before the roof is closed: plumb up from the stove through the ceiling and the roof${cut ? ', the bay in the floor trimmed first: the second plies of the trimmers, the headers and the tail joists in their hangers' : ''}; the roof collar worked into the roofing and closed with a cover until the chimney is in${nog ? '; noggins beside the chimney' : ''}.`);
  b.step('stove', 'Wood stove: the hearth plate on the finished floor, the stove on it, the chimney from the stove up through the ceiling and the roof, the vapour barrier taped to its collar; inspected by the chimney sweep before the first fire.');
  b.end();
  h.stove = { storey: 0, at: p, dir, chosen, body: q.body, plate: q.plate, box: boxOf([...q.beside, ...q.before]), r: D.outer_mm / 2, need: D.outer_mm / 2 + D.to_timber_mm, zStove: zS, zRoof: cover.z, mouth, length: len, kg, air, duct: V.air_duct_mm, tan: cover.tan };
}

function report(h, V, x) {
  const { b } = h, P = V.pipe;
  b.message('info', `Wood stove: ${x.chosen ? 'where you put it' : 'placed by the app near the ridge – drag it in the plan'}, the chimney ${(x.len / 1000).toFixed(1)} m straight up between the joists and rafters (${x.cut ? `${x.cut === 1 ? 'one floor joist' : `${x.cut} floor joists`} cut for it, in a trimmed bay: headers in joist hangers, the joists beside it doubled` : 'none is cut'}), its mouth ${(x.up / 1000).toFixed(2)} m above the roof beside it: at least ${V.over_roof_mm / 1000} m square to the covering (BFS 2024:7 4 kap. 16 §).`, 'stove');
  b.message('info', 'Wood stove: not counted in the energy number or the heat source: how often it burns is up to you, so the house is heated and checked without it.', 'stove.energy');
  b.message('info', 'Wood stove: notify the municipality before the work (anmälan) and let the chimney sweep (skorstensfejare) inspect the stove and the chimney before the first fire.', 'stove.notify');
  if (x.len < P.min_length_mm) b.message('warning', `Wood stove: a chimney of ${(x.len / 1000).toFixed(1)} m is shorter than the ${P.min_length_mm / 1000} m its maker recommends for the draught.`, 'stove.draught');
  if (x.ridge < V.from_ridge_mm) b.message('warning', `Wood stove: the chimney comes through the roof ${Math.round(x.ridge)} mm from the ridge; within ${V.from_ridge_mm} mm the roof collar cannot be tucked under the ridge tiles. Move it down the slope, or ask the maker for a collar over the ridge.`, 'stove.ridge');
  if (x.zr > x.mouth) b.message('warning', `Wood stove: the mouth of the chimney lies ${((x.zr - x.mouth) / 1000).toFixed(1)} m below the ridge; wind over the ridge can push the smoke back. Put the stove nearer to the ridge or ask the chimney sweep for a longer pipe.`, 'stove.draught');
  if (x.up > P.free_over_roof_mm) b.message('warning', `Wood stove: ${(x.up / 1000).toFixed(1)} m of chimney over the roof is more than the ${P.free_over_roof_mm / 1000} m it stands free: stays (stag) and a ladder on the chimney are needed; they are not in the shopping list.`, 'stove.stay');
  if (!x.slab) floorUnder(h, V, x.kg);
  if (!x.air) b.message('warning', 'Wood stove: no outside air of its own. In an airtight house with a ventilation unit it can lack air and smoke into the room (BFS 2024:7 4 kap. 9 §).', 'stove.air');
}

/**
 * The floor joists of the crawl space under the stove and its chimney: the weight as a point load in the middle of the
 * longest joist span of the floor, shared by the joists under the hearth plate (it is wider than their spacing), on top
 * of the floor load (EN 1995-1-1 by structure/members.js; the stove standing anywhere, so the worst span). Also held
 * against the most the maker of the chimney gives for an ordinary timber floor.
 */
function floorUnder(h, V, kg) {
  const { b, rules, loads } = h, F = h.foundation, S = rules.structure, C = rules.framing.house.crawl, I = S.imposed.floor;
  const g = (F?.groups ?? []).filter((x) => x.n > 0).map((x) => ({ L: (x.c1 - x.c0) / x.n, d: x.depth })).sort((p, q) => q.L - p.L)[0];
  if (!g || !C) return;
  const across = V.body.width_mm + 2 * V.plate.side_mm, n = Math.max(1, Math.floor(across / C.joist_spacing_mm) + 1), P = (kg * 9.81) / 1000 / n;
  const j = sizeMember({ S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [struct(g.d)], L: g.L, load: { g: S.dead_loads.floor, q: I.q + I.partitions, width: C.joist_spacing_mm }, limit: S.deflection.joist, bearing: 45, support: 'the beam', points: [{ u: g.L / 2, G: P, Q: 0 }] });
  const u = j.result.utilisation, over = kg > V.floor_max_kg;
  b.message(!j.ok || over ? 'warning' : 'info', `Wood stove: stove and chimney weigh about ${Math.round(kg)} kg on the timber floor: checked against EN 1995-1-1 as ${P.toFixed(2)} kN on each of ${n} joists 45 × ${g.d} in the middle of the longest span of ${(g.L / 1000).toFixed(2)} m with the floor load – ${percentOf(u)} % (${j.result.governs})${!j.ok ? ': a joist doubled under the hearth plate, or a beam under it' : ''}${over ? `; and over the ${V.floor_max_kg} kg the maker of the chimney gives for an ordinary timber floor: ask the maker` : `; within the ${V.floor_max_kg} kg the maker of the chimney gives`}. The engineer decides.`, 'stove.weight');
  h.stoveFloor = { n, L: Math.round(g.L), depth: g.d, utilisation: u, ok: j.ok };
}

/** Noggins beside the pipe in the bay of the ceiling joists or bottom chords and in the bay of the rafters. Returns how many. */
function noggins(h, V, p) {
  const { b } = h, r = V.pipe.outer_mm / 2 + V.pipe.to_timber_mm + 5, [, wd] = V.noggin.split('x').map(Number), bays = [], wood = timber(b);
  for (const [roles, slope] of /** @type {[Set<string>, boolean][]} */ ([[CARRY, false], [SLOPE, true]])) {
    const list = wood.filter((d) => roles.has(d.role) && Math.max(...corners(d).map((c) => c[2])) > V.body.height_mm).map((d) => {
      const ax = (d.U ?? d.axis), k = Math.hypot(ax[0], ax[1]), e = [ax[0] / k, ax[1] / k], s = [-e[1], e[0]], c = corners(d), at = c.map((x) => (x[0] - p[0]) * e[0] + (x[1] - p[1]) * e[1]), side = c.map((x) => (x[0] - p[0]) * s[0] + (x[1] - p[1]) * s[1]);
      return { d, ax, k, e, s, lo: Math.min(...at), hi: Math.max(...at), a0: Math.min(...side), a1: Math.max(...side), z: Math.min(...c.map((x) => x[2])), c };
    }).filter((x) => k0(x) && x.lo < 0 && x.hi > 0);
    // one bay per height: the floor between the storeys and the ceiling under the roof are two
    for (const z of [...new Set(list.map((x) => (slope ? 0 : Math.round(x.z / 50))))]) {
      const mine = slope ? list : list.filter((x) => Math.round(x.z / 50) === z), left = mine.filter((x) => x.a1 < 0).sort((x, y) => y.a1 - x.a1)[0], right = mine.filter((x) => x.a0 > 0).sort((x, y) => x.a0 - y.a0)[0];
      if (left && right && Math.abs(dot(left.ax, right.ax)) > 0.999 && right.a0 - left.a1 < 1300) bays.push({ left, right, slope });
    }
  }
  let n = 0;
  for (const { left, right, slope } of bays) {
    const { ax, k } = left, s3 = [left.s[0], left.s[1], 0], m = cross(ax, s3)[2] < 0 ? mul(cross(ax, s3), -1) : cross(ax, s3), sa = Math.sqrt(Math.max(0, 1 - k * k)), dot3 = (c) => dot(c, m);
    // flush with the top of the rafters (the boarding lies on it) or with the underside of the joists (the ceiling hangs on it)
    const level = slope ? Math.max(...left.c.map(dot3)) - wd : Math.min(...left.c.map(dot3)), base = [p[0], p[1], (level + (slope ? wd : 0) - p[0] * m[0] - p[1] * m[1]) / m[2]], depth = Math.max(...left.c.map(dot3)) - Math.min(...left.c.map(dot3));
    if (depth < wd - 1) continue;
    for (const g of [1, -1]) {
      const t0 = g > 0 ? r / k : -(r + (slope ? wd * sa : 0)) / k - 45;
      if (left.hi < (t0 + 45) * k || right.hi < (t0 + 45) * k || left.lo > t0 * k || right.lo > t0 * k) continue;
      const at = (a, t, w) => add(add(add(base, mul(s3, a)), mul(ax, t)), mul(m, w)), w0 = slope ? -wd : 0, poly = [at(left.a1, t0, w0), at(right.a0, t0, w0), at(right.a0, t0, w0 + wd), at(left.a1, t0, w0 + wd)];
      const all = [...poly, ...poly.map((x) => add(x, mul(ax, 45)))], bb = [0, 1, 2].map((i) => [Math.min(...all.map((x) => x[i])) + 2, Math.max(...all.map((x) => x[i])) - 2]);
      // something stands there already (a brace, a noggin of the hatch): it holds the ends of the boards
      if (wood.some((d) => d !== left.d && d !== right.d && !SKIP.has(d.role) && corners(d).length && [0, 1, 2].every((i) => { const c = corners(d).map((x) => x[i]); return Math.min(...c) < bb[i][1] && Math.max(...c) > bb[i][0]; }))) continue;
      b.part({ name: 'Noggin beside the chimney', role: ROLE.chimneyNoggin, section: V.noggin, poly, n: ax, axis: s3, length: right.a0 - left.a1, groups: ['structural'], origin: 'rule:house_roof.stove', element: `stove/noggin/${++n}` });
      const face = g > 0 ? t0 + 45 : t0;
      // a screw through each member keeps it in place, the bracket on the side away from the pipe carries it
      for (const [x, a, sd] of [[left, left.a0, 1], [right, right.a1, -1]]) b.screw({ pos: at(a, t0 + 22.5, w0 + wd / 2), dir: mul(s3, sd), through: x.a1 - x.a0, receive: 400, penetration: 60, type: 'structural_screw_6', label: `noggin beside the chimney – ${slope ? 'rafter' : 'joist'}` });
      for (const [a, sd] of [[left.a1, 1], [right.a0, -1]]) b.angleBracket({ c: at(a, face, w0 + wd / 2), nA: mul(s3, sd), nB: mul(ax, g), note: `noggin beside the chimney – ${slope ? 'rafter' : 'joist'}` });
    }
  }
  return n;
}
const k0 = (x) => x.k > 0.3 && x.a1 - x.a0 < 60;
