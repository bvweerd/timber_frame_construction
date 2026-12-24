// An upper storey that overhangs the ground storey (*utkragning*, docs/variants.md; 2026-12-24): on a rectangular plan
// the exterior wall of the upper storey stands up to rules framing.house.storey.overhang.max_mm outside a long wall of
// the ground storey. The floor joists, which cross that wall, run on past it as cantilevers; a rim joist on their ends
// carries the upper wall (and the roof on it); blocking between the joists over the wall below closes the floor zone. The
// underside is insulated and boarded (soffit). A smaller upper storey (set back) and an overhang over a wall the joists
// run along are refused with the way out.
import { crawlFrame } from './crawl.js';
import { cantilever } from '../../structure/timber.js';
import { tributary } from './roofplan.js';
import { refOf } from './plan.js';
import { ROLE } from '../../core/roles.js';
import { ends, positions } from './floorgeom.js';

/**
 * The overhang of the upper storey's outline over the ground storey's: { over: [d0, d1] } (mm past the walls of the
 * ground storey at c0 and c1 of the floor frame, crawl.js crawlFrame), null when there is none, false after an error.
 * @param {any} h ground storey @param {number[][]} outline of the upper storey (a tie roof: tieOutline)
 */
export function overhangOf(h, outline) {
  const { b, rules } = h, C = rules.framing.house.storey.overhang;
  if (h.outline.length !== 4 || outline.length !== 4) { b.message('error', 'The exterior walls of the upper storey do not follow the outline of the ground storey: an overhang is generated on a rectangular plan only – draw the upper exterior walls on those of the ground storey.', 'storey.outline'); return false; }
  const F = crawlFrame(h.outline), box = (P) => [0, 1].map((k) => { const v = P.map((p) => F.ac(p)[k]); return [Math.min(...v), Math.max(...v)]; });
  const [[ga0, ga1], [gc0, gc1]] = box(h.outline), [[ua0, ua1], [uc0, uc1]] = box(outline);
  const wallAt = (k, v) => h.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[k] - v) < 1))?.id ?? '?';
  const sides = [[ga0 - ua0, 0, ga0], [ua1 - ga1, 0, ga1], [gc0 - uc0, 1, gc0], [uc1 - gc1, 1, gc1]].map(([d, k, v]) => ({ d: Math.round(d), k, wall: wallAt(k, v) }));
  const inside = sides.filter((s) => s.d < 0);
  if (inside.length) { b.message('error', `Upper storey set back ${inside.map((s) => `${-s.d} mm from wall ${s.wall}`).join(' and ')}: a smaller upper storey is not generated yet – the ground storey outside it would need a roof of its own and the upper wall a beam or a wall under it. Draw the upper exterior walls on those of the ground storey, or let the upper storey overhang a long side.`, 'storey.setback'); return false; }
  const along = sides.find((s) => s.k === 0 && s.d > 0);
  if (along) { b.message('error', `Overhang: the upper storey stands ${along.d} mm outside wall ${along.wall}, but the floor joists run along that wall (they span the short side of the plan) and cannot cantilever over it; an overhang is generated only over a long wall, which the joists cross – move the upper wall back onto wall ${along.wall}.`, 'storey.overhang'); return false; }
  const out = sides.filter((s) => s.k === 1 && s.d > 0);
  if (!out.length) return null;
  const far = out.find((s) => s.d > C.max_mm);
  if (far) { b.message('error', `Overhang of ${far.d} mm over wall ${far.wall}: at most ${C.max_mm} mm with joists of 45 × ${C.deep_from_mm} or deeper, ${C.max_shallow_mm} mm with shallower ones (practice: NBC 9.23.9.9); a deeper overhang needs a beam designed by the structural engineer – move the upper wall in.`, 'storey.overhang'); return false; }
  const over = [sides[2].d, sides[3].d].map((d) => Math.max(0, d));
  b.message('info', `Overhang (utkragning): the upper storey stands ${out.map((s) => `${s.d} mm outside wall ${s.wall}`).join(' and ')}; the floor joists cantilever over it with a rim joist on their ends under the upper wall, blocking between them over the wall below and an insulated, boarded underside.`, 'storey.overhang');
  return { over, walls: [sides[2].wall, sides[3].wall] };
}

/**
 * Under a roof with the floor as tie (tieroof.js) the upper storey takes the outline of the ground storey and moves its
 * eaves walls in as knee walls: exterior walls drawn off that outline are an error, never moved back in silence.
 * @param {any} h ground storey @param {any[]} walls of the upper storey
 */
export function tieOutline(h, walls) {
  const P = h.outline, n = P.length;
  const on = (q) => P.some((p, i) => { const r = P[(i + 1) % n], L = Math.hypot(r[0] - p[0], r[1] - p[1]), t = ((q[0] - p[0]) * (r[0] - p[0]) + (q[1] - p[1]) * (r[1] - p[1])) / (L * L); return L > 0 && t > -1e-6 && t < 1 + 1e-6 && Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / L < 1; });
  if (walls.some((w) => w.exterior && [w.a, w.b].some((q) => !on(q)))) h.b.message('error', 'Overhang: the exterior walls of the upper storey do not follow the outline of the ground storey; under a roof with the floor as tie (rafters or attic trusses stand on the joist ends) the upper storey is generated on that outline only – draw the upper exterior walls on those of the ground storey, or choose rafters on a ridge beam or trusses.', 'storey.overhang');
}

/** The exterior wall of the upper storey on the outer edge of the overhang at side (0: c0, 1: c1) of band g. */
function edgeWall(hU, F, g, over, side) {
  const c = side ? g.c1 + over[1] : g.c0 - over[0];
  return hU.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[1] - c) < 1)) ?? null;
}

/**
 * The joists of band g as cantilevers on each overhanging side, for joists 45 × d at c/c s: the calculation (bending,
 * shear and bearing over the wall below, uplift of the back end, deflection of the tip) with the floor on the cantilever
 * and the upper wall with its share of the roof at the tip, plus the rules of practice (back span, depth). Returns the
 * results per side ({ side, a, L, P, result }) and whether all pass.
 * @param {any} h ground storey @param {any} hU upper storey @param {any} F floor frame @param {any} g band
 * @param {{ s: number, d: number }} o @param {number[]} over
 */
export function cantilevers(h, hU, F, g, { s, d }, over) {
  const { rules, loads, b } = h, S = rules.structure, I = S.imposed.floor, C = rules.framing.house.storey.overhang, roof = h.project.building.roof;
  const gd = S.safety.gamma_d[loads.safetyClass], Cb = S.combination, out = [];
  const ulsOf = (G, Q) => ({ G, Q, uls: Math.max(gd * Cb.g_610a * G, gd * (Cb.g_610b * G + Cb.q * Q)), ulsPermanent: gd * Cb.g_610a * G });
  const self = (45 * d * 1e-6 * b.cat.density('structural') * 9.81) / 1000;
  for (const side of [0, 1].filter((k) => over[k] > 0)) {
    const a = over[side], L = side ? g.sup.at(-1) - g.sup.at(-2) : g.sup[1] - g.sup[0], w = edgeWall(hU, F, g, over, side);
    const below = h.walls.find((x) => x.exterior && [x.a, x.b].every((p) => Math.abs(F.ac(p)[1] - (side ? g.c1 : g.c0)) < 1));
    const trib = w ? tributary(w, h.strips, roof, rules.framing.roof) / 1000 : 0, wall = (S.dead_loads.wall * hU.H) / 1000;
    const q = ulsOf((S.dead_loads.floor_intermediate * s) / 1000 + self, ((I.q + I.partitions) * s) / 1000);
    const P = ulsOf(((wall + loads.gRoof * trib) * s) / 1000, (loads.snow.s * trib * s) / 1000);
    // ψ2 of the variable load at the tip is that of snow, on the cantilever that of the floor: the larger counts for both
    const psi2 = Math.max(I.psi2, trib > 0 ? loads.snow.psi2 ?? 0 : 0);
    const o = { cls: 'C24', b: 45, h: d, a, L, bearing: below ? refOf(below).t : 95, serviceClass: loads.serviceClass, duration: I.duration, psi2, limit: S.deflection.joist, q, P, gBack: (S.dead_loads.floor_intermediate * s) / 1000 + self };
    // the back end lifts when the tip is loaded and the back span is not: angle brackets into the top plate there (as many
    // as it takes, at most two), rules/structure.yaml anchors.angle_bracket_uplift
    const lift = cantilever(S, o).lift, brackets = lift > 0 ? Math.min(2, Math.ceil(lift / S.anchors.angle_bracket_uplift)) : 0;
    const r = cantilever(S, { ...o, anchor: brackets * S.anchors.angle_bracket_uplift });
    const max = d >= C.deep_from_mm ? C.max_mm : C.max_shallow_mm;
    r.checks.push(
      { check: `back span at least ${C.backspan_ratio} × the overhang (practice, IRC R502.3.3)`, ref: 'IRC Table R502.3.3(1) note c', value: L, limit: C.backspan_ratio * a, u: (C.backspan_ratio * a) / L, unit: 'mm' },
      { check: `overhang at most ${max} mm with joists 45 × ${d} (practice, NBC 9.23.9.9)`, ref: 'NBC 9.23.9.9', value: a, limit: max, u: a / max, unit: 'mm' },
    );
    const top = r.checks.reduce((x, c) => (c.u > x.u ? c : x));
    Object.assign(r, { ok: top.u <= 1, utilisation: top.u, governs: top.check });
    out.push({ side, a, L, brackets, lift, trib, wall: w?.id ?? '?', below: below?.id ?? '?', result: r, load: { uls: q.uls, G: q.G, Q: q.Q }, P });
  }
  return { ok: out.every((x) => x.result.ok), res: out };
}

/**
 * The results of the cantilevers as strength entries (after the floor is chosen), and the angle brackets that hold the
 * back end of each cantilevered joist down on the top plate where it lifts (one leg on the joist, one on the plate).
 */
export function reportCantilevers(h, fl) {
  const { b } = h, F = fl.F;
  for (const g of fl.groups) for (const c of (g.cant ?? []).filter((x) => x.brackets > 0)) {
    const n = g.sup.length - 1, k = c.side ? n - 1 : 0, st = fl.stairs?.g === g && fl.stairs.k === k ? fl.stairs : null;
    // the back end: over the next support (a butt joint) or at the rim on the far wall when the joist spans the house
    const back = c.side ? (n > 1 ? g.sup[n - 1] : ends(fl, g)[0]) : (n > 1 ? g.sup[1] : ends(fl, g)[1]), dir = c.side ? 1 : -1, cc = back + dir * 25;
    // the joists, and the trimmers of a stairs opening in that bay (a pack: a bracket on its outer faces); the tail joists end
    // in the hangers of the header, which hold them down
    const packs = [...positions(fl, g).filter((x) => !st || x + 45 < st.sa0 - st.nt * 45 - 5 || x > st.sa1 + st.nt * 45 + 5).map((a) => [a, 45]), ...(st ? [[st.sa0 - st.nt * 45, st.nt * 45], [st.sa1, st.nt * 45]] : [])];
    for (const [a, w] of packs) for (const [j, face] of [[0, -1], [1, 1]].slice(0, c.brackets)) b.angleBracket({ c: F.xy(a + j * w, cc, fl.z0), nA: F.xy(face, 0, 0), nB: [0, 0, 1], note: `holds the back end of the cantilevered joist down on the top plate (uplift ${c.lift.toFixed(2)} kN, design)` });
  }
  for (const g of fl.groups) for (const c of g.cant ?? []) {
    h.b.strengthResult('beam', `Floor joists of the upper storey: overhang over wall ${c.below}`, { L: c.a, load: c.load, ok: c.result.ok, result: c.result }, `45 × ${fl.depth} C24 c/c ${fl.spacing}, ${c.a} mm past the wall, back span ${Math.round(c.L)} mm; at the tip wall ${c.wall}${c.trib > 0 ? ` with ${Math.round(c.trib * 1000)} mm of roof` : ''} (${c.P.uls.toFixed(1)} kN per joist, design)${c.brackets ? `; the back end lifts ${c.lift.toFixed(2)} kN: angle brackets into the top plate, ${c.brackets} per joist` : ''}`, { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 });
  }
}

/**
 * The overhang in the floor: blocking between the joists over the wall below is drawn by floorparts.js; here the
 * underside – mineral wool between the joists over the full depth, the vapour barrier under the floor board, a wind
 * barrier board, battens and boards (soffit) – and its quantities.
 */
export function soffit(h, fl) {
  const { b, rules } = h, C = rules.framing.house.storey.overhang, K = C.soffit, F = fl.F, hj = fl.depth, z0 = fl.z0;
  const t = soffitDepth(rules);
  const batts = b.cat.batts(), t1 = batts.find((x) => x <= hj), t2 = batts.find((x) => x <= hj - t1);
  let A = 0, edge = 0;
  for (const g of fl.groups) for (const side of [0, 1].filter((k) => fl.over[k] > 0)) {
    const d = fl.over[side], cw = side ? g.c1 : g.c0, s = side ? 1 : -1, ce = cw + s * d;
    const R = (c0, c1, z) => [[g.a0, c0], [g.a1, c0], [g.a1, c1], [g.a0, c1]].map(([a, c]) => F.xy(a, c, z));
    const n = [0, 0, 1], axis = F.xy(1, 0, 0);
    b.shape({ name: `Mineral wool ${t1}${t2 ? ` + ${t2}` : ''} between the joists of the overhang`, role: ROLE.insulation, poly: R(cw, ce - s * 45, z0), n, axis, t: hj, colour: '#f3d36b', layer: 'insulation', opacity: 0.35 });
    b.shape({ name: 'Vapour barrier PE under the floor board of the overhang', role: ROLE.vapourBarrier, poly: R(cw - s * 100, ce - s * 45, z0 + hj - 0.2), n, axis, t: 0.2, colour: '#9fc3d6', layer: 'sheets', opacity: 0.5 });
    b.shape({ name: `Wind barrier board ${K.wind_barrier_t} under the joists of the overhang`, role: ROLE.windBarrierBoard, poly: R(cw, ce, z0 - K.wind_barrier_t), n, axis, t: K.wind_barrier_t, colour: '#5a4630', layer: 'sheets' });
    b.shape({ name: `Soffit boards ${K.board.split('_').at(-1)} under the overhang, on battens ${K.batten}`, role: ROLE.soffit, poly: R(cw, ce, z0 - t), n, axis, t: K.board_t, colour: '#c8b48c', layer: 'cladding' });
    A += ((g.a1 - g.a0) * d) / 1e6; edge += (g.a1 - g.a0) / 1000;
  }
  if (!A) return;
  b.quantity(`mineral_wool_${t1}`, A * 0.93, `between the joists of the overhang (45 × ${hj})`);
  if (t2) b.quantity(`mineral_wool_${t2}`, A * 0.93, `second layer between the joists of the overhang (45 × ${hj})`);
  b.quantity('vapour_barrier_pe', A + edge * 0.3, 'under the floor board over the overhang, lapped 100 mm onto the wall below and taped');
  b.quantity(K.wind_barrier, A, 'under the joists of the overhang, held by the battens');
  b.quantity(`batten_${K.batten}`, (A / (K.batten_spacing_mm / 1000)) * 1.1, `across the joists of the overhang c/c ${K.batten_spacing_mm} (air gap of the soffit)`);
  b.quantity(K.board, A, 'soffit boards under the overhang, along the wall, over the top of the cladding below');
  fl.soffitM2 = A;
  b.quantity('eaves_vent', 2 * edge, 'mesh over the air gap of the soffit at the wall and at the outer edge');
  const perim = h.outline.reduce((x, p, i) => x + Math.hypot(...[0, 1].map((k) => h.outline[(i + 1) % h.outline.length][k] - p[k])), 0) / 1000;
  b.quantity('facade_flashing', Math.max(0, perim - edge), 'drip flashing in the level joint where the cladding of the upper storey hangs over that of the ground storey');
}

/** The depth of the soffit under the joists: wind barrier board, battens and boards. @param {any} rules */
export function soffitDepth(rules) {
  const K = rules.framing.house.storey.overhang.soffit;
  return K.wind_barrier_t + Number(K.batten.split('x')[0]) + K.board_t;
}

/** The floor over the outside air under the overhang (m², inside the wall lines, both sides). */
export function overhangArea(fl) {
  if (!fl?.over) return 0;
  return fl.groups.reduce((s, g) => s + ((g.a1 - g.a0) * (fl.over[0] + fl.over[1])) / 1e6, 0);
}
