// An upper storey that overhangs the ground storey (*utkragning*, docs/storeys.md; 2026-12-24): on a rectangular plan
// (or an L, T or U: per band of the floor, overhangPlan) the exterior wall of the upper storey stands up to rules framing.house.storey.overhang.max_mm (beam_max_mm with plies) outside a long wall of
// the ground storey. The floor joists, which cross that wall, run on past it as cantilevers; a rim joist on their ends
// carries the upper wall (and the roof on it); blocking between the joists over the wall below closes the floor zone. The
// underside is insulated and boarded (soffit). A smaller upper storey (set back) goes to setback.js; an overhang over a
// wall the joists run along is refused with the way out.
import { bounds } from '../../core/geometry.js';
import { BRACKET, WIDE } from './floorties.js';
import { crawlFrame } from './crawl.js';
import { cantilever, beam } from '../../structure/timber.js';
import { tributary } from './roofplan.js';
import { refOf } from './plan.js';
import { ROLE } from '../../core/roles.js';
import { ends, positions, packsOf } from './floorgeom.js';
import { setbackOf, setbackPlan } from './setback.js';
import { clsOf } from '../common.js';

/**
 * The overhang of the upper storey's outline over the ground storey's: { over: [d0, d1] } (mm past the walls of the
 * ground storey at c0 and c1 of the floor frame, crawl.js crawlFrame), { setback } for a smaller upper storey
 * (setback.js), null when there is none, false after an error.
 * @param {any} h ground storey @param {number[][]} outline of the upper storey (a tie roof: tieOverhang)
 * @returns {any}
 */
export function overhangOf(h, outline) {
  const { b, rules } = h, C = rules.framing.house.storey.overhang;
  if (h.outline.length !== 4 || outline.length !== 4) return overhangPlan(h, outline);
  const F = crawlFrame(h.outline), box = (P) => [0, 1].map((k) => { const v = P.map((p) => F.ac(p)[k]); return [Math.min(...v), Math.max(...v)]; });
  const [[ga0, ga1], [gc0, gc1]] = box(h.outline), [[ua0, ua1], [uc0, uc1]] = box(outline);
  const wallAt = (k, v) => h.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[k] - v) < 1))?.id ?? '?';
  const sides = [[ga0 - ua0, 0, ga0], [ua1 - ga1, 0, ga1], [gc0 - uc0, 1, gc0], [uc1 - gc1, 1, gc1]].map(([d, k, v]) => ({ d: Math.round(d), k, wall: wallAt(k, v) }));
  const inside = sides.filter((s) => s.d < 0);
  if (inside.length) { const S = setbackOf(h, sides, F); return S ? { setback: S } : false; }
  // over a gable wall (the joists run along it): lookout joists at right angles to them (lookout.js)
  const along = sides.filter((s) => s.k === 0 && s.d > 0), out = sides.filter((s) => s.k === 1 && s.d > 0);
  if (along.length) {
    if (out.length) { b.message('error', `Overhang over gable wall ${along[0].wall} and over wall ${out[0].wall}: the lookout joists over the gable and the cantilevered joists over the long wall would meet over the corner – one or the other is generated; move one upper wall back onto the wall below.`, 'storey.overhang'); return false; }
    const far = along.find((s) => s.d > C.max_mm);
    if (far) { b.message('error', `Overhang of ${far.d} mm over gable wall ${far.wall}: lookout joists carry at most ${C.max_mm} mm (45 × ${C.deep_from_mm} or deeper, ${C.max_shallow_mm} mm with shallower joists; NBC 9.23.9.9 (3)) – move the upper wall in.`, 'storey.overhang'); return false; }
    b.message('info', `Overhang over the gable (utkragning): the upper storey stands ${along.map((s) => `${s.d} mm outside wall ${s.wall}`).join(' and ')}; the floor joists run along that wall, so lookout joists (utliggare) at right angles cantilever over it, ${C.lookout_ratio} × the overhang inside it hung in joist hangers on a joist of two or more plies, with a rim joist on their tips under the upper wall and an insulated, boarded underside.`, 'storey.overhang');
    return { over: null, gable: [sides[0].d, sides[1].d].map((d) => Math.max(0, d)), walls: [sides[0].wall, sides[1].wall], bandOver: () => null };
  }
  if (!out.length) return null;
  const far = out.find((s) => s.d > C.beam_max_mm);
  if (far) { b.message('error', `Overhang of ${far.d} mm over wall ${far.wall}: at most ${C.max_mm} mm with joists of 45 × ${C.deep_from_mm} or deeper (practice: NBC 9.23.9.9), up to ${C.beam_max_mm} mm with the joists doubled or tripled as built-up cantilever beams; a deeper overhang needs steel or glulam designed by the structural engineer – move the upper wall in.`, 'storey.overhang'); return false; }
  const over = [sides[2].d, sides[3].d].map((d) => Math.max(0, d)), deep = out.filter((s) => s.d > C.max_mm);
  if (deep.length) b.message('warning', `Overhang of ${deep.map((s) => `${s.d} mm over wall ${s.wall}`).join(' and ')}: deeper than the ${C.max_mm} mm of practice for single joists (NBC 9.23.9.9), so the joists are built up into cantilever beams of two or three plies screwed together, checked by calculation only (EN 1995-1-1 6.1, 7.2; back span at least ${C.backspan_ratio} × the overhang). The structural engineer designs them.`, 'storey.overhang');
  b.message('info', `Overhang (utkragning): the upper storey stands ${out.map((s) => `${s.d} mm outside wall ${s.wall}`).join(' and ')}; the floor joists cantilever over it with a rim joist on their ends under the upper wall, blocking between them over the wall below and an insulated, boarded underside.`, 'storey.overhang');
  return { over, walls: [sides[2].wall, sides[3].wall], bandOver: () => over };
}

/**
 * An overhang on another plan (an L, a T, a U): the upper outline has the corners of the ground outline in the same
 * order, each wall the joists cross (c constant) moved out by its own d, the walls along the joists in place. Per band
 * of the floor (crawl.js bands) the overhang at its ends: the wall at c0 or c1 that covers its whole width.
 * @param {any} h ground storey @param {number[][]} outline of the upper storey
 */
function overhangPlan(h, outline) {
  const { b, rules } = h, C = rules.framing.house.storey.overhang, n = h.outline.length;
  const off = () => { b.message('error', 'The exterior walls of the upper storey do not follow the outline of the ground storey: draw them on those of the ground storey, or move a wall the floor joists cross straight out (an overhang) – each corner of the upper storey over the same corner of the ground storey.', 'storey.outline'); return false; };
  if (outline.length !== n) return off();
  const F = crawlFrame(h.outline), G = h.outline.map(F.ac), U = outline.map(F.ac);
  // the upper corners in the order of the ground corners: the turn with the least movement
  const shift = Array.from({ length: n }, (_, r) => r).map((r) => ({ r, d: G.reduce((t, p, i) => t + Math.hypot(p[0] - U[(i + r) % n][0], p[1] - U[(i + r) % n][1]), 0) })).sort((x, y) => x.d - y.d)[0].r;
  const ccw = G.reduce((t, p, i) => t + p[0] * G[(i + 1) % n][1] - G[(i + 1) % n][0] * p[1], 0) > 0;
  const edges = [];
  for (let i = 0; i < n; i++) {
    const p = G[i], q = G[(i + 1) % n], up = U[(i + shift) % n], uq = U[(i + 1 + shift) % n], across = Math.abs(p[1] - q[1]) < 1;
    if (Math.abs(up[across ? 1 : 0] - uq[across ? 1 : 0]) > 1) return off();
    // outward: to the right of the direction of travel on a counter-clockwise outline
    const dir = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], out = ccw ? [dir[1], -dir[0]] : [-dir[1], dir[0]], k = across ? 1 : 0;
    const d = Math.round((up[k] - p[k]) * out[k]), wall = h.walls.find((w) => w.exterior && [w.a, w.b].every((x) => Math.abs(F.ac(x)[k] - p[k]) < 1) && Math.min(...[w.a, w.b].map((x) => F.ac(x)[1 - k])) < Math.max(p[1 - k], q[1 - k]) - 1 && Math.max(...[w.a, w.b].map((x) => F.ac(x)[1 - k])) > Math.min(p[1 - k], q[1 - k]) + 1)?.id ?? '?';
    // an outer corner at each end (the outline turns inwards there): where a lean-to may end over the walls it turns into
    const turn = (i0) => { const a = G[(i0 + n - 1) % n], m = G[i0], c = G[(i0 + 1) % n]; return ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])) * (ccw ? 1 : -1) > 0; };
    edges.push({ across, d, c: p[1], a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), side: out[1] > 0 ? 1 : 0, wall, i, k0: p[k], lo: Math.min(p[1 - k], q[1 - k]), hi: Math.max(p[1 - k], q[1 - k]), out, outer: turn(i) && turn((i + 1) % n) });
  }
  // a smaller upper storey (setback.js): its lean-to roofs on the walls moved in
  if (edges.some((e) => e.d < 0)) { const S = setbackPlan(h, edges, F); return S ? { setback: S } : false; }
  const along = edges.find((e) => !e.across && e.d !== 0);
  if (along) { b.message('error', `Overhang: the upper storey stands ${along.d} mm outside wall ${along.wall}, but the floor joists run along that wall and cannot cantilever over it; move the upper wall onto wall ${along.wall}.`, 'storey.overhang'); return false; }
  const out = edges.filter((e) => e.d > 0), far = out.find((e) => e.d > C.beam_max_mm);
  if (far) { b.message('error', `Overhang of ${far.d} mm over wall ${far.wall}: at most ${C.max_mm} mm with joists of 45 × ${C.deep_from_mm} or deeper (practice: NBC 9.23.9.9), up to ${C.beam_max_mm} mm with the joists doubled or tripled as built-up cantilever beams; a deeper overhang needs steel or glulam designed by the structural engineer – move the upper wall in.`, 'storey.overhang'); return false; }
  if (!out.length) return null;
  const deep = out.filter((e) => e.d > C.max_mm);
  if (deep.length) b.message('warning', `Overhang of ${deep.map((s) => `${s.d} mm over wall ${s.wall}`).join(' and ')}: deeper than the ${C.max_mm} mm of practice for single joists (NBC 9.23.9.9), so the joists are built up into cantilever beams of two or three plies screwed together, checked by calculation only (EN 1995-1-1 6.1, 7.2; back span at least ${C.backspan_ratio} × the overhang). The structural engineer designs them.`, 'storey.overhang');
  b.message('info', `Overhang (utkragning): the upper storey stands ${out.map((s) => `${s.d} mm outside wall ${s.wall}`).join(' and ')}; the floor joists cantilever over it with a rim joist on their ends under the upper wall, blocking between them over the wall below and an insulated, boarded underside.`, 'storey.overhang');
  // per band: the wall at its end that covers its width
  const bandOver = (g) => [0, 1].map((side) => out.find((e) => e.side === side && Math.abs(e.c - (side ? g.c1 : g.c0)) < 1 && e.a0 < g.a0 + 1 && e.a1 > g.a1 - 1)?.d ?? 0);
  return { over: [0, 1].map((side) => Math.max(0, ...out.filter((e) => e.side === side).map((e) => e.d))), walls: [0, 1].map((side) => out.find((e) => e.side === side)?.wall ?? '?'), bandOver };
}

/**
 * Under a roof with the floor as tie (tieroof.js) the upper storey takes the outline of the ground storey and moves its
 * eaves walls in as knee walls. Its eaves walls drawn straight out past those of the ground storey (2026-12-25) are an
 * overhang: the joists run on that far further past the wall below, the rafter feet on their ends (the roof as wide as
 * the upper outline), the underside insulated and boarded as under any overhang; tieroof.js checks the joist as tie with
 * the rafter foot on the longer end. Anything else drawn off the outline is an error, never moved back in silence.
 * @param {any} h ground storey @param {any} S the upper storey of the project
 * @returns {any} null on the outline, { over, walls, bandOver, outline } for an overhang, false after an error
 */
export function tieOverhang(h, S) {
  const { b, rules } = h, walls = S.walls, C = rules.framing.house.storey.overhang, P = h.outline, n = P.length;
  const on = (q) => P.some((p, i) => { const r = P[(i + 1) % n], L = Math.hypot(r[0] - p[0], r[1] - p[1]), t = ((q[0] - p[0]) * (r[0] - p[0]) + (q[1] - p[1]) * (r[1] - p[1])) / (L * L); return L > 0 && t > -1e-6 && t < 1 + 1e-6 && Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / L < 1; });
  // the middle as well: a set-back wall runs between two points on the gable walls
  const mid = (w) => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], ext = walls.filter((w) => w.exterior);
  if (ext.every((w) => [w.a, w.b, mid(w)].every(on))) return null;
  const refuse = (why) => { b.message('error', `Upper storey: ${why}; under a roof with the floor as tie (rafters or attic trusses stand on the joist ends) the upper storey is the whole ground storey with its eaves walls moved in as knee walls, or overhangs its eaves walls – draw the upper exterior walls on those of the ground storey or straight out past its eaves walls, or choose rafters on a ridge beam.`, 'storey.overhang'); return false; };
  if (n !== 4) return tieOverhangPlan(h, S, ext, mid, refuse);
  // the upper outline: the box of its exterior walls, every wall on one of its sides
  const F = crawlFrame(P), A = ext.flatMap((w) => [w.a, w.b]).map(F.ac), box = [0, 1].map((k) => [Math.min(...A.map((q) => q[k])), Math.max(...A.map((q) => q[k]))]);
  const onBox = (q) => [0, 1].some((k) => box[k].some((v) => Math.abs(q[k] - v) < 1));
  if (!ext.every((w) => [w.a, w.b, mid(w)].map(F.ac).every(onBox))) return refuse('the exterior walls of the upper storey do not form a rectangle');
  const G = P.map(F.ac), g = [0, 1].map((k) => [Math.min(...G.map((q) => q[k])), Math.max(...G.map((q) => q[k]))]);
  const wallAt = (k, v) => h.walls.find((w) => w.exterior && [w.a, w.b].every((q) => Math.abs(F.ac(q)[k] - v) < 1))?.id ?? '?';
  const sides = [[g[0][0] - box[0][0], 0, g[0][0]], [box[0][1] - g[0][1], 0, g[0][1]], [g[1][0] - box[1][0], 1, g[1][0]], [box[1][1] - g[1][1], 1, g[1][1]]].map(([d, k, v]) => ({ d: Math.round(d), k, wall: wallAt(k, v) }));
  const inside = sides.find((x) => x.d < 0), gable = sides.find((x) => x.k === 0 && x.d > 0);
  if (inside) return refuse(`the upper storey is set back ${-inside.d} mm from wall ${inside.wall} – the rafter feet would then stand on the floor inside the wall below with a second roof over the strip, which is not generated`);
  if (gable) return refuse(`the upper storey stands ${gable.d} mm outside gable wall ${gable.wall} – the last rafter pair would stand on the rim of lookout joists, which would then have to be its tie; that is not generated`);
  const far = sides.find((x) => x.d > C.max_mm);
  if (far) return refuse(`the upper storey stands ${far.d} mm outside wall ${far.wall}, more than the ${C.max_mm} mm the joists may run on past it with the rafter feet on their ends (practice, NBC 9.23.9.9)`);
  const over = [sides[2].d, sides[3].d];
  // a dormer front stands in the facade line: there on the tips of cantilevered trimmers
  const dm = (S.dormers ?? []).find((x) => { const w = walls.find((y) => y.id === x.wall); return w && [2, 3].some((i) => sides[i].d > 0 && Math.abs(F.ac(w.a)[1] - (i === 2 ? box[1][0] : box[1][1])) < 1); });
  if (dm) return refuse(`dormer ${dm.id} stands in wall ${dm.wall}, which overhangs the wall below – its front would stand on the tips of cantilevered trimmer joists, which is not generated; put the dormer on the other side`);
  tieOverhangInfo(h, sides.filter((x) => x.d > 0));
  const outline = P.map((p) => { const [a, c] = F.ac(p); const [x, y] = F.xy(Math.abs(a - g[0][0]) < 1 ? box[0][0] : box[0][1], Math.abs(c - g[1][0]) < 1 ? box[1][0] : box[1][1], 0); return [x, y]; });
  return { over, walls: [sides[2].wall, sides[3].wall], bandOver: () => over, outline, tie: true };
}

/**
 * tieOverhang on another plan (an L, a T, a U: a roof strip per depth): the upper exterior wall over each wall the joists
 * cross may stand further out, each by its own distance; the walls along the joists stay in place. The upper outline is
 * the ground outline with those walls moved out; bandOver gives the overhang of each band of the floor.
 */
function tieOverhangPlan(h, S, ext, mid, refuse) {
  const C = h.rules.framing.house.storey.overhang, P = h.outline, n = P.length, F = crawlFrame(P), G = P.map(F.ac);
  const ccw = G.reduce((t, p, i) => t + p[0] * G[(i + 1) % n][1] - G[(i + 1) % n][0] * p[1], 0) > 0, off = 'the exterior walls of the upper storey do not follow the outline of the ground storey';
  const lines = ext.map((w) => [F.ac(w.a), F.ac(w.b)]);
  const edges = G.map((p, i) => {
    const q = G[(i + 1) % n], k = Math.abs(p[1] - q[1]) < 1 ? 1 : 0, dir = Math.sign(q[1 - k] - p[1 - k]), out = (ccw ? 1 : -1) * dir * (k ? -1 : 1), m = (p[1 - k] + q[1 - k]) / 2;
    // the upper wall over the middle of this one: the nearest of those along it
    const over = lines.filter(([x, y]) => Math.abs(x[k] - y[k]) < 1 && Math.min(x[1 - k], y[1 - k]) < m && Math.max(x[1 - k], y[1 - k]) > m).map(([x]) => Math.round((x[k] - p[k]) * out)).sort((x, y) => Math.abs(x) - Math.abs(y));
    const wall = h.walls.find((w) => w.exterior && [w.a, w.b].map(F.ac).every((x) => Math.abs(x[k] - p[k]) < 1) && Math.min(F.ac(w.a)[1 - k], F.ac(w.b)[1 - k]) < m && Math.max(F.ac(w.a)[1 - k], F.ac(w.b)[1 - k]) > m)?.id ?? '?';
    return { k, d: over[0] ?? NaN, out, c: p[k], a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), side: out > 0 ? 1 : 0, wall };
  });
  if (edges.some((e) => Number.isNaN(e.d))) return refuse(off);
  const inside = edges.find((e) => e.d < 0), gable = edges.find((e) => !e.k && e.d > 0), far = edges.find((e) => e.d > C.max_mm);
  if (inside) return refuse(`the upper storey is set back ${-inside.d} mm from wall ${inside.wall} – the rafter feet would then stand on the floor inside the wall below with a second roof over the strip, which is not generated`);
  if (gable) return refuse(`the upper storey stands ${gable.d} mm outside gable wall ${gable.wall} – the last rafter pair would stand on the rim of lookout joists, which would then have to be its tie; that is not generated`);
  if (far) return refuse(`the upper storey stands ${far.d} mm outside wall ${far.wall}, more than the ${C.max_mm} mm the joists may run on past it with the rafter feet on their ends (practice, NBC 9.23.9.9)`);
  // each corner lies on one wall the joists cross: it moves with that wall; every upper wall must lie on the result
  const corner = (i) => { const e = [edges[i], edges[(i + n - 1) % n]].find((x) => x.k); return [G[i][0], G[i][1] + (e ? e.out * e.d : 0)]; };
  const U = G.map((_, i) => corner(i)), on = (q) => U.some((p, i) => { const r = U[(i + 1) % n], k = Math.abs(p[0] - r[0]) < 1 ? 0 : 1; return Math.abs(q[k] - p[k]) < 1 && q[1 - k] > Math.min(p[1 - k], r[1 - k]) - 1 && q[1 - k] < Math.max(p[1 - k], r[1 - k]) + 1; });
  // (a step between two strips may not close or turn round)
  const turned = U.some((p, i) => { const j = (i + 1) % n, k = edges[i].k; return !k && Math.abs(G[j][1] - G[i][1]) > 1 && (U[j][1] - p[1]) * Math.sign(G[j][1] - G[i][1]) < 100; });
  if (turned || !ext.every((w) => [w.a, w.b, mid(w)].map(F.ac).every(on))) return refuse(off);
  const past = edges.filter((e) => e.k && e.d > 0);
  for (const x of S.dormers ?? []) {
    const w = ext.find((y) => y.id === x.wall), A = w && [F.ac(w.a), F.ac(w.b)];
    if (A && past.some((e) => Math.abs(A[0][1] - (e.c + e.out * e.d)) < 1 && Math.abs(A[1][1] - A[0][1]) < 1 && Math.min(A[0][0], A[1][0]) < e.a1 - 1 && Math.max(A[0][0], A[1][0]) > e.a0 + 1)) return refuse(`dormer ${x.id} stands in wall ${x.wall}, which overhangs the wall below – its front would stand on the tips of cantilevered trimmer joists, which is not generated; put the dormer on the other side`);
  }
  tieOverhangInfo(h, past);
  const bandOver = (g) => [0, 1].map((side) => past.find((e) => e.side === side && Math.abs(e.c - (side ? g.c1 : g.c0)) < 1 && e.a0 < g.a0 + 1 && e.a1 > g.a1 - 1)?.d ?? 0);
  return { over: [0, 1].map((side) => Math.max(0, ...past.filter((e) => e.side === side).map((e) => e.d))), walls: [0, 1].map((side) => past.find((e) => e.side === side)?.wall ?? '?'), bandOver, outline: U.map(([a, c]) => F.xy(a, c, 0).slice(0, 2)), tie: true };
}

/** The message on an overhang under a tie roof. */
function tieOverhangInfo(h, past) {
  const { b } = h;
  b.message('info', `Overhang under the tie roof (utkragning): the upper storey stands ${past.map((x) => `${x.d} mm outside wall ${x.wall}`).join(' and ')}; the floor joists (or the bottom chords of the attic trusses) run on that far further past the wall below, the rafter feet on their ends, the underside insulated and boarded – ${h.project.building.roof.structure === 'attic_truss' ? 'tell the truss maker: the bottom chords run that far further past the wall' : 'the joist as tie is checked with the rafter foot on the longer end'}.`, 'storey.overhang');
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
 * @param {{ s: number, d: number, plies?: number }} o plies: 2 for doubled joists @param {number[]} over
 */
export function cantilevers(h, hU, F, g, { s, d, plies = 1 }, over) {
  const { rules, loads, b } = h, S = rules.structure, I = S.imposed.floor, C = rules.framing.house.storey.overhang, roof = h.project.building.roof;
  const gd = S.safety.gamma_d[loads.safetyClass], Cb = S.combination, out = [];
  const ulsOf = (G, Q) => ({ G, Q, uls: Math.max(gd * Cb.g_610a * G, gd * (Cb.g_610b * G + Cb.q * Q)), ulsPermanent: gd * Cb.g_610a * G });
  const self = (45 * plies * d * 1e-6 * b.cat.density('structural') * 9.81) / 1000;
  for (const side of [0, 1].filter((k) => over[k] > 0)) {
    const a = over[side], L = side ? g.sup.at(-1) - g.sup.at(-2) : g.sup[1] - g.sup[0], w = edgeWall(hU, F, g, over, side);
    const below = h.walls.find((x) => x.exterior && [x.a, x.b].every((p) => Math.abs(F.ac(p)[1] - (side ? g.c1 : g.c0)) < 1));
    const trib = w ? tributary(w, h.strips, roof, rules.framing.roof) / 1000 : 0, wall = (S.dead_loads.wall * hU.H) / 1000;
    const q = ulsOf((S.dead_loads.floor_intermediate * s) / 1000 + self, ((I.q + I.partitions) * s) / 1000);
    const P = ulsOf(((wall + loads.gRoof * trib) * s) / 1000, (loads.snow.s * trib * s) / 1000);
    // ψ2 of the variable load at the tip is that of snow, on the cantilever that of the floor: the larger counts for both
    const psi2 = Math.max(I.psi2, trib > 0 ? loads.snow.psi2 ?? 0 : 0);
    const o = { cls: clsOf(h, d), b: 45 * plies, h: d, a, L, bearing: below ? refOf(below).t : 95, serviceClass: loads.serviceClass, duration: I.duration, psi2, limit: S.deflection.joist, q, P, gBack: (S.dead_loads.floor_intermediate * s) / 1000 + self };
    // the back end lifts when the tip is loaded and the back span is not: angle brackets into the top plate there (as many
    // as it takes, at most two), rules/structure.yaml anchors.angle_bracket_uplift_screwed
    const lift = cantilever(S, o).lift, hold = S.anchors.angle_bracket_uplift_screwed.R, brackets = lift > 0 ? Math.min(2, Math.ceil(lift / hold)) : 0;
    const r = cantilever(S, { ...o, anchor: brackets * hold });
    // single joists: the limit of practice; built up of plies (a cantilever beam): by calculation up to beam_max_mm
    const max = plies > 1 ? C.beam_max_mm : d >= C.deep_from_mm ? C.max_mm : C.max_shallow_mm;
    r.checks.push(
      { check: `back span at least ${C.backspan_ratio} × the overhang (practice, IRC R502.3.3)`, ref: 'IRC Table R502.3.3(1) note c', value: L, limit: C.backspan_ratio * a, u: (C.backspan_ratio * a) / L, unit: 'mm' },
      plies > 1
        ? { check: `overhang at most ${max} mm with ${plies} plies 45 × ${d} as a built-up cantilever beam (rules overhang.beam_max_mm)`, ref: 'rules framing.yaml', value: a, limit: max, u: a / max, unit: 'mm' }
        : { check: `overhang at most ${max} mm with joists 45 × ${d} (practice, NBC 9.23.9.9)`, ref: 'NBC 9.23.9.9', value: a, limit: max, u: a / max, unit: 'mm' },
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
  const { b } = h, F = fl.F, near = b.parts.map((d) => bounds([d])).filter((y) => y.max[2] > fl.z0 + 1 && y.min[2] < fl.z0 + 70);
  for (const g of fl.groups) for (const c of (g.cant ?? []).filter((x) => x.brackets > 0)) {
    const n = g.sup.length - 1, k = c.side ? n - 1 : 0, st = fl.stairs?.g === g && fl.stairs.k === k ? fl.stairs : null;
    // the back end: over the next support (a butt joint) or at the rim on the far wall when the joist spans the house
    const back = c.side ? (n > 1 ? g.sup[n - 1] : ends(fl, g)[0]) : (n > 1 ? g.sup[1] : ends(fl, g)[1]), dir = c.side ? 1 : -1, cc = back + dir * 28;
    // the joists, and the trimmers of a stairs opening in that bay (a pack: a bracket on its outer faces); the tail joists end
    // in the hangers of the header, which hold them down
    const packs = [...packsOf(positions(fl, g).filter((x) => !st || x + 45 < st.sa0 - st.nt * 45 - 5 || x > st.sa1 + st.nt * 45 + 5)), ...(st ? [[st.sa0 - st.nt * 45, st.nt * 45], [st.sa1, st.nt * 45]] : [])];
    // on a face with room for the leg on the plate: not against the rim joist or the bracket of the joist beside it
    const open = (/** @type {number} */ x, /** @type {number} */ face) => { const P = F.xy(x + face, cc - WIDE / 2, fl.z0 + 1), Q = F.xy(x + face * 71, cc + WIDE / 2, fl.z0 + 70), lo = P.map((v, i) => Math.min(v, Q[i])), hi = P.map((v, i) => Math.max(v, Q[i])); return !near.some((y) => [0, 1, 2].every((i) => y.max[i] > lo[i] + 1 && y.min[i] < hi[i] - 1)); };
    for (const [a, w] of packs) { const faces = [[0, -1], [1, 1]].filter(([j, face]) => open(a + j * w, face)).slice(0, c.brackets); if (faces.length < c.brackets) fromBelow(h, fl, c, { a, w, cc, held: faces.length }); for (const [j, face] of faces) {
      const P = F.xy(a + j * w, cc - WIDE / 2, fl.z0), Q = F.xy(a + j * w + face * 70, cc + WIDE / 2, fl.z0 + 70); near.push({ min: P.map((v, i) => Math.min(v, Q[i])), max: P.map((v, i) => Math.max(v, Q[i])) });
      b.angleBracket({ ...BRACKET, c: F.xy(a + j * w, cc, fl.z0), nA: F.xy(face, 0, 0), nB: [0, 0, 1], note: `holds the back end of the cantilevered joist down on the top plate (uplift ${c.lift.toFixed(2)} kN, design)` });
      (h.backBrackets ??= []).push({ c: F.xy(a + j * w, cc, fl.z0), lift: c.lift / c.brackets });      // floorties.js counts on what is left of them
    } }
  }
  const open = fl.groups.flatMap((g) => g.cant ?? []).flatMap((c) => c.open ?? []);
  if (open.length) b.message('warning', `The back ends of ${open.length} cantilevered joists lift and have no room for an angle bracket or a screw on the top plate: ${open.join('; ')}. The structural engineer designs what holds them down.`, 'strength.floor');
  if (fl.plies > 1) plyScrews(h, fl);
  backUplift(h, fl);
  rimPoints(h, fl);
  const joist = fl.plies > 1 ? `${fl.plies} × 45 × ${fl.depth} ${clsOf(h, fl.depth)} (${fl.plies > 2 ? 'tripled' : 'doubled'})` : `45 × ${fl.depth} ${clsOf(h, fl.depth)}`;
  // on a plan of several bands (an L) the bands under one wall: the one that governs
  for (const c of worstBy(fl.groups.flatMap((g) => g.cant ?? []), (x) => x.below, (x) => x.result.utilisation)) {
    h.b.strengthResult('beam', `Floor joists of the upper storey: overhang over wall ${c.below}`, { L: c.a, load: c.load, ok: c.result.ok, result: c.result }, `${joist} c/c ${fl.spacing}, ${c.a} mm past the wall, back span ${Math.round(c.L)} mm; at the tip wall ${c.wall}${c.trib > 0 ? ` with ${Math.round(c.trib * 1000)} mm of roof` : ''} (${c.P.uls.toFixed(1)} kN per joist, design)${c.screwed ? `; the back end lifts ${c.lift.toFixed(2)} kN: angle brackets into the top plate, ${c.brackets} per joist, and where they have no room (${c.screwed} ×) screws ø6 from below through the top plate` : c.brackets ? `; the back end lifts ${c.lift.toFixed(2)} kN: angle brackets into the top plate, ${c.brackets} per joist` : ''}`, { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 });
  }
}

/**
 * The back end of a joist without room for its brackets: screws ø6 from below through the top plate, one in each ply that has no stud
 * under it. What they do not hold goes to c.open. @param {any} h @param {any} fl @param {any} c @param {{ a: number, w: number, cc: number, held: number }} o held: the brackets that fit
 */
function fromBelow(h, fl, c, { a, w, cc, held }) {
  const { b } = h, A = h.rules.structure.anchors, F = fl.F, left = c.lift - held * A.angle_bracket_uplift_screwed.R, n = Math.ceil(left / A.floor_screw_withdrawal - 1e-9), at = [];
  if (n <= 0) return;
  const solid = b.parts.map((/** @type {any} */ d) => bounds([d])), within = (/** @type {number[]} */ p, /** @type {number} */ r) => solid.some((/** @type {any} */ y) => [0, 1].every((i) => p[i] > y.min[i] - r && p[i] < y.max[i] + r) && p[2] > y.min[2] && p[2] < y.max[2]);
  for (let x = a + 22.5; x < a + w; x += 45) { const p = (/** @type {number} */ z) => F.xy(x, cc, z); if (at.length < n && within(p(fl.z0 - 20), -18) && within(p(fl.z0 + 50), -18) && !within(p(fl.z0 - 100), 12)) at.push(p(fl.z0 - 45)); }
  if (at.length < n) { (c.open ??= []).push(`${Math.round(a)} mm (${left.toFixed(1)} kN)`); return; }
  for (const pos of at) b.screw({ pos, dir: [0, 0, 1], through: 45, receive: 90, penetration: 60, type: 'structural_screw_6', label: 'top plate – back end of a cantilevered joist (from below)' });
  c.screwed = (c.screwed ?? 0) + 1;
  if (c.screwed === 1) c.result.checks.push({ check: 'uplift of the back end on screws ø6 from below through the top plate, where no bracket fits', ref: 'EN 1995-1-1 8.7.2', value: Math.round((left / n) * 100) / 100, limit: A.floor_screw_withdrawal, u: left / n / A.floor_screw_withdrawal, unit: 'kN' });
}

/** One of each key: the one with the largest value. @template T @param {T[]} list @param {(x: T) => string} key @param {(x: T) => number} val @returns {T[]} */
function worstBy(list, key, val) {
  const m = new Map();
  for (const x of list) if (!m.has(key(x)) || val(x) > val(m.get(key(x)))) m.set(key(x), x);
  return [...m.values()];
}

/**
 * The uplift of the back ends goes on down through the wall under them (the far wall, or the wall of the next support):
 * per metre of that wall the lift of the joists (design, EN 1990 EQU) against 0.9 × its own weight and the permanent load
 * that stands on it (the upper wall and its roof). Where that does not hold it, a steel strap from the top plate over a
 * stud to the bottom plate at every stud the line needs, and the anchor bolts of the bottom plate in tension; an error
 * where the bolts at their spacing do not hold it.
 */
function backUplift(h, fl) {
  const { b, rules } = h, S = rules.structure, A = S.anchors, F = fl.F, sp = rules.framing.house.anchor_spacing_mm;
  const found = fl.groups.flatMap((g) => (g.cant ?? []).filter((x) => x.lift > 0).map((c) => {
    const n = g.sup.length - 1, back = c.side ? (n > 1 ? g.sup[n - 1] : g.c0) : (n > 1 ? g.sup[1] : g.c1);
    const w = h.walls.find((x) => [x.a, x.b].every((p) => Math.abs(F.ac(p)[1] - back) < 1) && Math.min(F.ac(x.a)[0], F.ac(x.b)[0]) < g.a1 - 1 && Math.max(F.ac(x.a)[0], F.ac(x.b)[0]) > g.a0 + 1);
    return w ? { w, c } : null;
  }).filter(Boolean));
  // one wall under the back ends of several bands (an L): the band that lifts most
  for (const { w, c } of worstBy(found, (x) => x.w.id, (x) => x.c.lift)) {
    const up = h.lineLoads?.(w)?.up ?? 0, hold = 0.9 * (up + (S.dead_loads.wall * h.H) / 1000), q = (c.lift * 1000) / fl.spacing, net = q - hold;
    const rows = [{ check: `uplift of the back ends against 0.9 × the weight of wall ${w.id} and what stands on it`, ref: 'EN 1990 6.4.3.1 (EQU)', value: Math.round(q * 100) / 100, limit: Math.round(hold * 100) / 100, u: q / hold, unit: 'kN/m' }];
    if (net > 0) {
      const cc = Math.max(600, Math.min(sp, Math.floor((A.tension_strap / net) * 1000 / 600) * 600));
      rows[0].u = Math.min(rows[0].u, 1);
      rows.push({ check: `on a steel strap from the top plate over a stud to the bottom plate, c/c ${cc}`, ref: 'EN 1995-1-1 8.2.3, product data', value: Math.round(net * cc) / 1000, limit: A.tension_strap, u: (net * cc) / 1000 / A.tension_strap, unit: 'kN' },
        { check: `on an anchor bolt of the bottom plate, c/c ${sp}`, ref: 'product data', value: Math.round(net * sp) / 1000, limit: A.expansion_bolt_tension, u: (net * sp) / 1000 / A.expansion_bolt_tension, unit: 'kN' });
      (h.straps ??= []).push({ wall: w.id, cc, why: 'the back ends of the cantilevered joists lift' });      // placed by floorstraps.js
    }
    const top = rows.reduce((x, r) => (r.u > x.u ? r : x));
    b.strengthResult('anchor', `Uplift of the overhang through wall ${w.id}`, { ok: top.u <= 1, result: { checks: rows, utilisation: top.u, governs: top.check } }, `the back ends of the joists that cantilever over wall ${c.below} lift ${q.toFixed(2)} kN/m (design); wall ${w.id} and the load on it hold ${hold.toFixed(2)} kN/m${net > 0 ? `, the rest in steel straps and the anchor bolts` : ''}`, { code: 'strength.anchor' });
  }
}

/**
 * The rim joist on the joist ends under the upper wall carries that wall; beside each window or door of it the jack studs
 * bring half the header's load down as a point load, which may fall between two joists. The rim is checked as a beam over
 * the joist spacing with that point load in the middle and the wall's own line load (EN 1995-1-1 6.1, 7.2, L/300), the
 * bottom plate of the wall bearing across each joist top; the sheathing of the upper wall and the plate, which spread such
 * loads too, are not counted (on the safe side).
 */
function rimPoints(h, fl) {
  const { b, rules, loads } = h, S = rules.structure, hU = h.levels?.[1];
  if (!hU) return;
  for (const c of worstBy(fl.groups.flatMap((g) => g.cant ?? []), (x) => x.wall, (x) => x.P.uls)) {
    const w = hU.walls.find((x) => x.id === c.wall), ops = w ? hU.openings?.get(w.id) ?? [] : [];
    if (!ops.length) continue;
    const per = fl.spacing / 1000, line = { G: c.P.G / per, Q: c.P.Q / per, uls: c.P.uls / per, ulsPermanent: c.P.ulsPermanent / per };
    const o = ops.reduce((x, y) => (y.u1 - y.u0 > x.u1 - x.u0 ? y : x)), half = (o.u1 - o.u0) / 2000;
    const pt = { a: fl.spacing / 2, G: line.G * half, Q: line.Q * half, uls: line.uls * half, ulsPermanent: line.ulsPermanent * half };
    const r = beam(S, { cls: clsOf(h, fl.depth), b: 45, h: fl.depth, L: fl.spacing, uls: line.uls, ulsPermanent: line.ulsPermanent, G: line.G, Q: line.Q, points: [pt], psi2: loads.snow.psi2 ?? 0, serviceClass: loads.serviceClass, duration: S.snow.duration, limit: S.deflection.joist, bearing: refOf(w).t, bb: 45 * fl.plies, support: 'a joist (the bottom plate of the wall across its top)' });
    b.strengthResult('beam', `Rim joist under wall ${c.wall} of the overhang`, { L: fl.spacing, load: line, ok: r.ok, result: r }, `45 × ${fl.depth} ${clsOf(h, fl.depth)} over the joists c/c ${fl.spacing}; the jack studs beside opening ${o.id} (${Math.round(o.u1 - o.u0)} mm) put ${pt.uls.toFixed(1)} kN (design) on it between two joists, the sheathing of the wall not counted`, { code: 'strength.floor' });
  }
}

/**
 * Doubled or tripled joists: the plies screwed together from alternate sides in two rows (a screw through an outer ply
 * into the next), c/c 300 over the cantilever and a back span of twice its length behind the wall below (practice: they
 * act as one member where the moment is; Svenskt Trä, spikning av sammansatta balkar).
 */
function plyScrews(h, fl) {
  const { b } = h, F = fl.F, z0 = fl.z0, hj = fl.depth, J = new Set([ROLE.joist, ROLE.tailJoist, ROLE.trimmerJoist]);
  const boxes = b.parts.filter((d) => J.has(d.role)).map((d) => { const P = [...d.bottom, ...d.top]; return [0, 1, 2].map((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]); });
  const inside = (p) => boxes.some((q) => q.every(([lo, hi], k) => p[k] > lo + 1 && p[k] < hi - 1));
  for (const g of fl.groups) for (const side of [0, 1].filter((k) => (g.over ?? fl.over)[k] > 0)) {
    const ov = (g.over ?? fl.over)[side], cw = side ? g.c1 : g.c0, s = side ? 1 : -1, tip = cw + s * (ov - 60), back = cw - s * 2 * ov;
    const st = fl.stairs?.g === g ? fl.stairs : null, clear = (x) => !st || x + 45 < st.sa0 - st.nt * 45 - 5 || x > st.sa1 + st.nt * 45 + 5;   // the trimmers have their own
    for (const [a, w] of packsOf(positions(fl, g).filter(clear)).filter(([, w]) => w === 45 * fl.plies)) {
      for (let c = tip, k = 0; s * (c - back) > 0; c -= s * 300, k++) {
        const dd = k % 2 ? -1 : 1, x = dd > 0 ? a : a + w, z = z0 + (k % 2 ? hj * 0.7 : hj * 0.3);
        if (!Array.from({ length: fl.plies }, (_, i) => a + 22.5 + 45 * i).every((m) => inside(F.xy(m, c, z)))) continue;
        b.screw({ pos: F.xy(x, c, z), dir: F.xy(dd, 0, 0), through: 45, receive: 45, penetration: 40, type: 'structural_screw_6', label: `ply – ply of the ${fl.plies > 2 ? 'tripled' : 'doubled'} joist under the overhang` });
      }
    }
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
  for (const g of fl.groups) for (const side of [0, 1].filter((k) => (g.over ?? fl.over)[k] > 0)) {
    const d = (g.over ?? fl.over)[side], cw = side ? g.c1 : g.c0, s = side ? 1 : -1, ce = cw + s * d;
    const R = (c0, c1, z) => [[g.a0, c0], [g.a1, c0], [g.a1, c1], [g.a0, c1]].map(([a, c]) => F.xy(a, c, z));
    const n = [0, 0, 1], axis = F.xy(1, 0, 0);
    b.shape({ name: `Mineral wool ${t1}${t2 ? ` + ${t2}` : ''} between the joists of the overhang`, role: ROLE.insulation, poly: R(cw, ce - s * 45, z0), n, axis, t: hj, colour: '#f3d36b', layer: 'insulation', opacity: 0.35 });
    b.shape({ name: 'Vapour barrier PE under the floor board of the overhang', role: ROLE.vapourBarrier, poly: R(cw - s * 100, ce - s * 45, z0 + hj - 0.2), n, axis, t: 0.2, colour: '#9fc3d6', layer: 'sheets', opacity: 0.5 });
    b.shape({ name: `Wind barrier board ${K.wind_barrier_t} under the joists of the overhang`, role: ROLE.windBarrierBoard, poly: R(cw, ce, z0 - K.wind_barrier_t), n, axis, t: K.wind_barrier_t, colour: '#5a4630', layer: 'sheets' });
    b.shape({ name: `Soffit boards ${K.board.split('_').at(-1)} under the overhang, on battens ${K.batten}`, role: ROLE.soffit, poly: R(cw + s * K.wind_barrier_t, ce, z0 - t), n, axis, t: K.board_t, colour: '#c8b48c', layer: 'cladding' });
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
  // under a tie roof only the gables have an upper wall over the ground wall (the rafter feet on the other eaves)
  const gables = h.outline.reduce((x, p, i) => { const q = h.outline[(i + 1) % h.outline.length]; return x + (Math.abs(F.ac(p)[1] - F.ac(q)[1]) > 1 ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0); }, 0) / 1000;
  b.quantity('facade_flashing', fl.tie ? gables : Math.max(0, perim - edge), 'drip flashing in the level joint where the cladding of the upper storey hangs over that of the ground storey');
}

/** The depth of the soffit under the joists: wind barrier board, battens and boards. @param {any} rules */
export function soffitDepth(rules) {
  const K = rules.framing.house.storey.overhang.soffit;
  return K.wind_barrier_t + Number(K.batten.split('x')[0]) + K.board_t;
}

/** The floor over the outside air under the overhang (m², inside the wall lines, both sides). */
export function overhangArea(fl) {
  if (!fl?.over) return 0;
  return fl.groups.reduce((s, g) => s + ((g.a1 - g.a0) * ((g.over ?? fl.over)[0] + (g.over ?? fl.over)[1])) / 1e6, 0);
}
