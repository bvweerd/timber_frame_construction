// The house on a sloping plot (docs/foundation.md, Sloping plot): the finished ground from core/ground.js, what it asks of
// the foundation – a levelled pad with cut and fill under a slab, a footing in steps and a taller wall on the low side
// under a crawl space –, the earth to move, water from the high side and the steps at the doors. Nothing here runs on a
// plot that is level under the house or whose levels are not known. Rules: framing.yaml house.slope.
import { alongOutline, existingAt, finishedAt, groundBy, levelOf, levelsOf, meanBy, onTimberFloor, slopeOf } from '../../core/ground.js';
import { plotCorners, plotOf } from '../../core/plot.js';
import { blockWall, plainPier } from '../../structure/groundwall.js';
import { percentOf } from '../../core/rounding.js';

const m1 = (x) => (x / 1000).toFixed(1), m2 = (x) => (x / 1000).toFixed(2);
/** The lowest finished ground against the house, for heights above it; on a level plot the ground of the foundation. */
const nominal = (h) => h.foundation?.zGround ?? -h.rules.framing.house.floor_above_ground_mm;

/** Finds the slope before the foundation is made: h.terrain, or null. @param {any} h */
export function prepareSlope(h) {
  const F = h.rules.framing.house, S = F.slope, G = F.groundwork, follow = onTimberFloor(h.project);
  const D = h.outline.length >= 3 && S ? readLevels(h, S) : null, zG = -(follow ? F.crawl.floor_above_ground_mm : F.floor_above_ground_mm);
  h.terrain = D ? slopeOf(h.outline, h.project, { zG, follow, level_mm: S.level_mm, fall: G.fall_ground, bank: S.bank }) : null;
  if (!D || h.terrain) return;
  // a level plot: the floor has to lie where the foundation puts it over the ground
  const z = alongOutline(h.outline).map((p) => existingAt(D, p)), mean = z.reduce((a, x) => a + x, 0) / z.length, off = mean - zG, floor = Number(h.project.site.floorLevel), fits = (floor + off / 1000).toFixed(2);
  if (off < -S.floor_off_mm) h.b.message('warning', `Level of the floor: with ${floor.toFixed(2)} m it lies ${m2(-mean)} m above the ground of this level plot, but this foundation is made for ${m2(-zG)} m. The model, the list and the calculation count with ${m2(-zG)} m: nothing is filled or built up under it. Choose ${fits} m, or another foundation.`, 'slope.floor');
  if (off > S.floor_off_mm) h.b.message('warning', `Level of the floor: with ${floor.toFixed(2)} m it lies ${m2(Math.abs(mean))} m ${mean > 0 ? 'under' : 'above'} the ground of this level plot, but this foundation is made for ${m2(-zG)} m above it. The model, the list and the calculation count with ${m2(-zG)} m: nothing is dug away round it. Choose ${fits} m.`, 'slope.floor');
}

/** The levels of the plot, or null with one plain error when they are no numbers or a slip of the keyboard. @param {any} h @param {any} S house.slope */
function readLevels(h, S) {
  const site = h.project.site ?? {}, given = [site.floorLevel, ...['sw', 'se', 'ne', 'nw'].map((k) => site.plot?.levels?.[k])].filter((v) => v != null && v !== '');
  if (given.some((v) => levelOf(v) == null)) { h.b.message('error', 'Levels of the plot: one of them, or the level of the floor, is not a number. None of them is used: the house stands on level ground here. Type them again in metres above the sea.', 'slope.levels'); return null; }
  const D = levelsOf(h.outline, h.project), far = D ? Math.max(...alongOutline(h.outline).map((p) => Math.abs(existingAt(D, p)))) : 0;
  if (far > S.floor_far_mm) { h.b.message('error', `Levels of the plot: the floor would lie ${Math.round(far / 1000)} m from the ground under the house. That is taken as a slip of the keyboard and the levels are not used: the house stands on level ground here. Check the level of the floor and those of the corners.`, 'slope.levels'); return null; }
  return D;
}

/** The finished ground at a point of the plan (z). @param {any} h @param {number[]} p */
export const groundNear = (h, p) => (h.terrain ? finishedAt(h.terrain, p) : nominal(h));
/** The mean finished ground against the house (z), for heights reckoned from it. @param {any} h */
export const groundMean = (h) => (h.terrain ? meanBy(h.terrain) : nominal(h));
/** The lowest finished ground against the house (z). @param {any} h */
export const groundLow = (h) => (h.terrain ? Math.min(...alongOutline(h.terrain.outline).map((p) => groundBy(h.terrain, p))) : nominal(h));

/**
 * The underside of the foundation wall along an edge a → b of the outline: pieces { u0, u1, zF } in whole courses, so that
 * the top of the footing lies `below` under the ground everywhere; a piece is at least step_min_mm long (the deeper one grows).
 * @param {any} h @param {number[]} a @param {number[]} b @param {{ zF: number, course: number, below: number }} o zF: the level on a flat plot
 */
export function wallSteps(h, a, b, { zF, course, below }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!h.terrain) return [{ u0: 0, u1: L, zF }];
  const least = h.rules.framing.house.slope.step_min_mm, n = Math.max(1, Math.round(L / 100)), at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
  const need = Array.from({ length: n + 1 }, (_, k) => Math.max(0, Math.ceil((zF - (groundBy(h.terrain, at(k)) - below)) / course - 1e-6)));
  let out = /** @type {{ u0: number, u1: number, k: number }[]} */ ([]);
  for (let i = 0; i < n; i++) { const k = Math.max(need[i], need[i + 1]), last = out.at(-1); if (last && last.k === k) last.u1 = ((i + 1) * L) / n; else out.push({ u0: (i * L) / n, u1: ((i + 1) * L) / n, k }); }
  // a short piece joins the deeper of its neighbours: never shallower than the ground asks
  for (let i; out.length > 1 && (i = out.findIndex((x) => x.u1 - x.u0 < least)) >= 0;) {
    const p = out[i - 1], q = out[i + 1], w = !p ? q : !q ? p : p.k <= q.k ? p : q, k = Math.max(out[i].k, w.k), x = { u0: Math.min(out[i].u0, w.u0), u1: Math.max(out[i].u1, w.u1), k };
    out = out.filter((y) => y !== out[i] && y !== w).concat(x).sort((s, t) => s.u0 - t.u0);
  }
  const merged = []; for (const x of out) { const l = merged.at(-1); if (l && l.k === x.k) l.u1 = x.u1; else merged.push(x); }
  return merged.map((x) => ({ u0: x.u0, u1: x.u1, zF: zF - x.k * course }));
}

/** The steps along every edge of the outline: [{ i, a, b, pieces }]. */
export const allSteps = (h, o) => h.outline.map((a, i) => { const b = h.outline[(i + 1) % h.outline.length]; return { i, a, b, pieces: wallSteps(h, a, b, o) }; });

/** Sum of f over the plan in cells of `step` mm where `on` holds: volumes in m³ (f in mm of depth). */
function integrate(box, on, f, step = 250) {
  const [x0, y0, x1, y1] = box, nx = Math.max(1, Math.ceil((x1 - x0) / step)), ny = Math.max(1, Math.ceil((y1 - y0) / step)), dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, out = [0, 0];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const p = [x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy]; if (on(p)) { const v = f(p); out[v > 0 ? 0 : 1] += (Math.abs(v) * dx * dy) / 1e9; } }
  return out;
}
const inside = (P, p) => P.reduce((on, a, i) => { const b = P[(i + 1) % P.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !on : on; }, false);
const boxOf = (P, d = 0) => [Math.min(...P.map((p) => p[0])) - d, Math.min(...P.map((p) => p[1])) - d, Math.max(...P.map((p) => p[0])) + d, Math.max(...P.map((p) => p[1])) + d];

/**
 * The earth of the excavation and of the ground round the house on a slope. `zDigAt(p)`: the bottom of the excavation.
 * @param {any} h @param {{ edge: number[][], trench: number[][] | null, more: number[][][], zDigAt: (p: number[]) => number }} o
 * @returns {{ dig: number, fill: number, cut: number, bank: number, deepest: number }} m³: dug, load-bearing fill under the
 *   foundation, cut and filled outside it to the finished ground; deepest (mm): the thickest fill under the foundation
 */
export function earthworks(h, { edge, trench, more, zDigAt }) {
  const T = h.terrain, S = h.rules.framing.house.slope, on = (p) => (inside(edge, p) && !(trench && inside(trench, p))) || more.some((q) => inside(q, p));
  let deepest = 0;
  const [dig, fill] = integrate(boxOf(edge), on, (p) => { const e = existingAt(T, p), z = zDigAt(p), v = e - S.topsoil_mm < z ? z - (e - S.topsoil_mm) : 0; deepest = Math.max(deepest, v); return v ? -v : e - z; });
  // where the pad is filled its topsoil goes first
  const strip = integrate(boxOf(edge), on, (p) => (existingAt(T, p) - S.topsoil_mm < zDigAt(p) ? S.topsoil_mm : 0))[0];
  const reach = T.fall[1] + S.bank * Math.max(0, ...alongOutline(T.outline).map((p) => Math.abs(existingAt(T, p) - groundBy(T, p)))) + 1500;
  const [cut, bank] = integrate(boxOf(T.outline, Math.min(reach, 15000)), (p) => !inside(edge, p), (p) => existingAt(T, p) - finishedAt(T, p), 500);
  return { dig: dig + strip, fill, cut, bank, deepest };
}

/** The slab on its pad: how much is cut and filled, and what an engineer has to look at. @param {any} h @param {any} W earthworks */
function slabOnPad(h, W) {
  const { b, rules } = h, T = h.terrain, S = rules.framing.house.slope, cut = Math.max(0, T.max - T.zG), fill = W.deepest;
  if (fill > S.slab_fill_max_mm) b.message('error', `Sloping plot: the slab needs up to ${m2(fill)} m of fill under it on the low side, more than ${m2(S.slab_fill_max_mm)} m (practice): it would settle unevenly beside the ground that is cut – choose a crawl space, whose foundation wall steps down with the ground, a basement, or a place on the plot that is flatter.`, 'slope.fill');
  else if (fill > S.slab_fill_warn_mm) b.message('warning', `Sloping plot: up to ${m1(fill)} m of compacted fill (crushed rock in layers of at most 200 mm, the topsoil stripped first) lies under the slab on the low side and none on the high side: let the geotechnical engineer design and check it, it settles more than the ground that is cut.`, 'slope.fill');
  const level = h.project.site.floorLevel + (T.mean - T.zG) / 1000;
  b.message('info', `Sloping plot: under the house the existing ground lies between ${m2(T.min)} and ${m2(T.max)} m from the finished floor (0); the slab stands on a pad levelled to it, ${m1(cut)} m cut at most, ${m1(fill)} m filled at most.${Math.abs(level - h.project.site.floorLevel) > 0.15 ? ` With the floor at +${level.toFixed(2)} instead of +${Number(h.project.site.floorLevel).toFixed(2)} cut and fill would be about equal.` : ''}`, 'slope');
}

/** The crawl space on a slope: its wall in steps, checked at its tallest, and the piers. @param {any} h @param {{ zS: number, steps: any[], load: number }} C load: kN/m on the wall */
export function crawlOnSlope(h, { zS, steps, load }) {
  const { b, rules } = h, T = h.terrain, S = rules.framing.house.slope, C = rules.framing.house.crawl, D = rules.structure.foundation, M = D.block_masonry;
  if (!T) return;
  const all = steps.flatMap((e) => e.pieces), tall = Math.max(...all.map((p) => zS - p.zF)), least = Math.min(...all.map((p) => zS - p.zF)), course = C.block.height + 10, high = -groundLow(h);
  if (tall > S.crawl_wall_max_mm) b.message('error', `Sloping plot: the foundation wall of the crawl space would be ${m1(tall)} m high on the low side, more than ${m1(S.crawl_wall_max_mm)} m (practice for an unreinforced block wall): choose a basement there, a lower floor level, or let the engineer design the wall.`, 'slope.wall');
  const checks = blockWall({ N: load, t: C.block.width, h: tall, fd: M.f_k / M.gamma_M });
  b.strengthResult('foundation', 'Crawl space: the foundation wall where it is tallest', { checks, ok: checks.every((x) => x.u <= 1) }, `block ${C.block.width}, ${Math.round(tall)} mm high, ${load.toFixed(1)} kN/m (design)`, { code: 'strength.foundation', error: (top) => `Strength: the foundation wall of the crawl space reaches ${percentOf(top.u)} % in ${top.check} where it is tallest; let the engineer design it.` });
  const steep = Math.max(0, ...steps.map((e) => { const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); return Math.abs(groundBy(T, e.a) - groundBy(T, e.b)) / L; }));
  if (steep > 1 / S.step_steep) b.message('warning', `Sloping plot: the ground falls 1:${(1 / steep).toFixed(1)} along a wall, steeper than 1:${S.step_steep}: a footing in steps can slide there – let the geotechnical engineer decide (rock, bars into it, or piers).`, 'slope.steep');
  const n = steps.reduce((s, e) => s + e.pieces.length - 1, 0), raise = (T.zG - T.max) / 1000;
  b.message('info', `Sloping plot: under the house the existing ground lies between ${m2(T.min)} and ${m2(T.max)} m from the finished floor (0). ${n ? `The footing goes down with it in ${n} step(s) of whole courses of ${course} mm` : 'The footing stays on one level along each wall'}, its top at least ${C.footing_below_ground_mm} mm under the ground everywhere; the foundation wall is ${m1(least)} to ${m1(tall)} m high and the floor lies up to ${m1(high)} m above the ground outside. Fill on both sides of the wall at the same time: it is not made to hold earth back.${raise > 0.15 ? ` The floor could lie ${raise.toFixed(1)} m lower: on the high side it is further from the ground than a crawl space needs.` : ''}`, 'slope');
}

/** The tallest pier of a slope under its load, unreinforced. @param {any} h @param {number} N kN @param {number} L mm @param {string} what */
export function pierOnSlope(h, N, L, what) {
  if (!h.terrain) return;
  const D = h.rules.structure.foundation, C = D.concrete, checks = plainPier({ N, b: 200, h: 200, L, f_ck: D.reinforced.f_ck, alpha_cc_pl: C.alpha_cc_pl, gamma_c: C.gamma_c });
  h.b.strengthResult('foundation', `Tallest pier ${what}`, { checks, ok: checks.every((x) => x.u <= 1) }, `200 × 200, ${Math.round(L)} mm high, ${N.toFixed(1)} kN (design)`, { code: 'strength.foundation', error: (top) => `Strength: the tallest pier ${what} reaches ${percentOf(top.u)} % in ${top.check}; a thicker or reinforced pier, by the engineer.` });
}

/** After the foundation: the earth, the water from the high side, the boundary. @param {any} h @param {any} g the groundwork (groundwork.js) */
export function slopeGround(h, g) {
  const { b, rules } = h, T = h.terrain, S = rules.framing.house.slope, W = g.earth;
  if (!T.follow) slabOnPad(h, W);
  const deep = T.max - T.zG;
  if (deep > S.cut_max_mm) b.message('error', `Sloping plot: the ground is cut ${m2(deep)} m deep beside the house on the high side, more than ${m2(S.cut_max_mm)} m (practice): it needs a retaining wall, which is not generated – raise the floor level, choose a basement whose wall holds the earth, or a place on the plot that is flatter.`, 'slope.cut');
  if (W.fill > 0.05) b.quantity('crushed_stone', W.fill, 'load-bearing fill under the foundation on the low side, compacted in layers of at most 200');
  b.infoLine('Sloping plot', `existing ground under the house ${m2(T.min)} to ${m2(T.max)} m from the floor; ${W.fill.toFixed(0)} m³ of load-bearing fill under the foundation; round the house ${W.cut.toFixed(0)} m³ cut and ${W.bank.toFixed(0)} m³ filled to the finished ground`);
  // water from the high side: where the existing ground 3 m out lies higher than the finished ground there
  const [n, run] = T.fall, wet = alongOutline(T.outline).filter((p) => existingAt(T, p) > groundBy(T, p) - run / n).length * 0.25;
  if (wet > 1) b.message('info', `Sloping plot: above the house water runs towards it. The ground is cut to fall 1:${n} over ${run / 1000} m away from the wall; at the foot of the bank behind it a cut-off ditch (avskärande dike), or a drain in crushed stone, leads the water round the house to the low side – where 1:${n} cannot be reached the ditch is what keeps the water away (general advice of the former BBR 6:5321).`, 'slope.water');
  const Q = plotOf(h.outline, h.project), off = Math.max(0, ...alongOutline(plotCorners(Q), Math.max(500, (Q.x1 - Q.x0 + Q.y1 - Q.y0) / 200)).map((p) => Math.abs(finishedAt(T, p) - existingAt(T, p))));
  if (off > S.boundary_mm) b.message('warning', `Sloping plot: with banks of 1:${S.bank} the finished ground still differs ${m1(off)} m from the existing ground at the boundary: move the house, change the floor level, or plan a retaining wall (not generated) – and agree on it with the neighbour.`, 'slope.boundary');
  b.step('slope', `Sloping plot: strip the topsoil, dig the high side first and lay the cut-off ditch above the house before the excavation stands open; ${T.follow ? 'the bottom of the trench goes down in level steps, never on a slope, each step where the drawing shows it' : `fill the low side with crushed rock in layers of at most 200 mm, each compacted, until the pad is level`}. Banks at most 1:${S.bank}; no fill on topsoil.`);
}

/** Does a terrace reach along its wall (direction u) to a point of it? */
const covers = (P, p, u) => { const s = P.map((q) => q[0] * u[0] + q[1] * u[1]), v = p[0] * u[0] + p[1] * u[1]; return v > Math.min(...s) - 100 && v < Math.max(...s) + 100; };

/** Steps outside the doors: on a slope the ground lies at another level at every door. @param {any} h @param {any} L the layout */
export function doorSteps(h, L) {
  if (!h.terrain) return [];
  const { b } = h, S = h.rules.framing.house.slope, out = [];
  for (const [id, A] of Object.entries(L.wallAxes)) {
    if (!L.exterior[id] || (L.storeyOf[id] ?? 0)) continue;
    for (const o of L.openings[id] ?? []) {
      if (o.kind !== 'door' || (L.terraces ?? []).some((t) => t.wall === id && [o.u0, o.u1].every((u) => covers(t.outline, [A.o[0] + A.u[0] * u, A.o[1] + A.u[1] * u], A.u)))) continue;
      const u = (o.u0 + o.u1) / 2, p = [A.o[0] + A.u[0] * u - A.v[0] * 700, A.o[1] + A.u[1] * u - A.v[1] * 700], rise = Math.round((o.z0 ?? 0) - groundNear(h, p));
      if (o.product === 'garage_door') { if (rise > S.ramp_from_mm) b.message(rise > 500 ? 'warning' : 'info', `Garage door ${o.id}: the ground outside lies ${rise} mm under the floor. A car needs a ramp there, 1:${S.ramp} or flatter (practice): about ${m1(rise * S.ramp)} m long, not generated.`, 'slope.door'); continue; }
      out.push({ id: o.id, wall: id, rise, n: Math.max(0, Math.ceil(rise / S.step_rise_mm) - 1), at: p });
    }
  }
  for (const d of out.filter((x) => x.n > 0)) b.message(d.rise > 500 ? 'warning' : 'info', `Door ${d.id}: the ground outside lies ${d.rise} mm under the floor: ${d.n} step(s) and the threshold, each at most ${S.step_rise_mm} mm${d.rise > 500 ? '; a landing as wide as the door with a railing where it is more than 500 mm above the ground. Stairs outside are not generated: plan them, or a terrace at this wall' : ' (not generated)'}.`, 'slope.door');
  return out;
}
