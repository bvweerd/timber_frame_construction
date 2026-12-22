// A storey above the ground storey (docs/variants.md): a two-storey house (2-plan) or a storey and a half (1½-plan,
// low knee walls under a sloping ceiling). The upper storey has its own walls, openings, rooms and a stairs opening;
// its exterior walls follow the outline of the ground storey. Between them an intermediate floor (*mellanbjälklag*)
// on the top plates of the ground storey: rim joists on the outside edge of the load-bearing frame, floor joists
// across the short side of the plan sized by calculation (bending, shear, bearing, deflection, 8 Hz of EN 1995-1-1
// 7.3.3), on interior walls of the ground storey where one span is too long (those walls then carry the floor), and
// the stairs opening with trimmers and headers (*växlar*) by calculation in joist hangers. The floor's load goes into
// the walls below: their headers and studs are checked with it (lineLoads).
import { sizeMember } from '../../structure/members.js';
import { spacedPositions } from '../layout.js';
import { rectangles } from './slab.js';
import { subtract } from './layers.js';
import { norm } from '../../core/geometry.js';
import { crawlFrame, bands, wallAlong, frequency } from './crawl.js';
import { tributary as roofTributary } from './roofplan.js';
import { flight, buildStairs } from './stairs.js';
import { ROLE } from '../../core/roles.js';

const struct = (d, n = 1) => ({ kind: 'solid', width: 45 * n, depth: d, section: `45x${d}`, groups: ['structural'], cls: 'C24' });
const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;

/** The storeys above the ground storey (the ground storey is building.walls/openings/rooms): [] or one. */
export function upperStoreys(project, b) {
  const list = (project.building.storeys ?? []).filter((s) => s && Array.isArray(s.walls));
  if (list.length > 1) b.message('error', `${list.length + 1} storeys: at most two are generated (a ground storey and one above); the others are kept in the project.`, 'storey.count');
  return list.slice(0, 1);
}

/** Do two outlines have the same corners? */
export function sameOutline(p, q) {
  const a = new Set(p.map(key)), c = new Set(q.map(key));
  return a.size === c.size && [...a].every((x) => c.has(x));
}

/** The reference frame layer (load-bearing or partition) of a wall. */
export const refOf = (w) => w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame');

/**
 * The intermediate floor by calculation: one joist depth and spacing for the whole floor (the first of the rules that
 * passes everywhere), per band of the plan its supports – the exterior walls, interior walls the user marked
 * load-bearing, and only when that is not enough every interior wall across the band. @param {any} h lower storey
 */
export function sizeFloor(h, hU) {
  const { b, rules, outline } = h, S = rules.structure, C = rules.framing.house.storey, I = S.imposed.floor, cat = b.cat;
  const F = crawlFrame(outline), P = outline.map(F.ac), g0 = S.dead_loads.floor_intermediate;
  for (const w of h.walls.filter((x) => x.exterior)) if (Math.abs(refOf(w).p) > 1) b.message('error', `Storey: wall ${w.id} (${w.bu.name}) has a frame outside its load-bearing frame; the floor of an upper storey bears on the load-bearing frame, so only build-ups with the load-bearing frame outermost are generated for two storeys.`, 'storey.buildup');
  const lines = h.walls.filter((w) => !w.exterior).map((w) => {
    const A = F.ac(w.a), B = F.ac(w.b);
    return Math.abs(A[1] - B[1]) < 1 ? { w, c: A[1], a0: Math.min(A[0], B[0]), a1: Math.max(A[0], B[0]), tw: refOf(w).t } : null;
  }).filter(Boolean);
  const extBearing = Math.min(...h.walls.filter((x) => x.exterior).map((w) => refOf(w).t)) - 45;
  const common = { S, cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const options = C.joist_spacings_mm.flatMap((s) => C.joist_depths.map((d) => ({ s, d })));
  // a band with its supports: every span must pass (strength, 8 Hz) and fit in a stock length
  const tryBand = (g, sup, { s, d }) => {
    const spans = sup.slice(1).map((c, i) => c - sup[i]), L = Math.max(...spans);
    const inner = sup.slice(1, -1).map((c) => lines.find((l) => Math.abs(l.c - c) < 1)?.tw ?? 70);
    const bearing = Math.min(extBearing, ...inner.map((t) => t / 2 - 2));
    const j = sizeMember({ ...common, candidates: [struct(d)], L, load: { g: g0, q: I.q + I.partitions, width: s }, limit: S.deflection.joist, bearing, support: sup.length > 2 ? 'the top plate (butt joint over the wall)' : 'the top plate' });
    const f = frequency(S, d, L, s, cat.density('structural'), g0);
    j.result.checks.push({ check: 'floor vibration: fundamental frequency', ref: 'EN 1995-1-1 7.3.3', value: f, limit: S.imposed.min_frequency_hz, u: S.imposed.min_frequency_hz / f, unit: 'Hz' });
    const fits = L + 90 <= cat.maxLengthOf('structural', `45x${d}`);
    return { ok: j.ok && f >= S.imposed.min_frequency_hz && fits, joist: j, L, fits };
  };
  const groups = bands(P).map((g) => {
    const across = lines.filter((l) => l.w.userLoadBearing !== false && l.c > g.c0 + 600 && l.c < g.c1 - 600 && l.a0 < g.a0 + 1 && l.a1 > g.a1 - 1);
    const marked = across.filter((l) => l.w.loadBearing);
    const sets = [marked, across].filter((x, i, arr) => i === 0 || x.length > arr[0].length);
    return { ...g, sets: sets.map((ls) => [g.c0, ...[...new Set(ls.map((l) => l.c))].sort((x, y) => x - y), g.c1]), across };
  });
  let pick = null;
  for (const k of [0, 1]) {
    for (const o of options) {
      const res = groups.map((g) => { const sup = g.sets[Math.min(k, g.sets.length - 1)]; return { sup, ...tryBand(g, sup, o) }; });
      if (res.every((r) => r.ok)) { pick = { ...o, res }; break; }
    }
    if (pick) break;
  }
  const last = options.at(-1);
  if (!pick) {
    pick = { ...last, res: groups.map((g) => { const sup = g.sets.at(-1); return { sup, ...tryBand(g, sup, last) }; }) };
    for (const [i, r] of pick.res.entries()) if (!r.ok) b.message('error', `Floor of the upper storey: no joist up to 45 × ${last.d} c/c ${last.s} passes over ${Math.round(r.L)} mm${r.fits ? '' : ' (longer than a stock length)'} in band ${i + 1} – put a load-bearing wall under it or ask the engineer for a glulam beam.`, 'strength.floor');
  }
  const out = groups.map((g, i) => ({ a0: g.a0, a1: g.a1, c0: g.c0, c1: g.c1, sup: pick.res[i].sup, joist: pick.res[i].joist, L: pick.res[i].L, fits: pick.res[i].fits }));
  // the walls that carry the floor are load-bearing from now on (their headers and studs are checked with it)
  const carrying = new Set();
  for (const g of out) for (const c of g.sup.slice(1, -1)) for (const l of lines.filter((x) => Math.abs(x.c - c) < 1 && x.a0 < g.a1 && x.a1 > g.a0)) carrying.add(l.w);
  for (const w of carrying) {
    if (!w.loadBearing) b.message('info', `Interior wall ${w.id} carries the floor of the upper storey (the joists span too far without it): it is load-bearing – its headers and studs are checked with the floor load.`, 'storey.carrying');
    w.loadBearing = true; w.carriesFloor = true;
  }
  const fl = { F, P, groups: out, depth: pick.d, spacing: pick.s, z0: h.H, board: C.floor_board };
  fl.zTop = fl.z0 + fl.depth + fl.board;
  fl.stairs = stairsOf(h, hU, fl);
  return fl;
}

/** The stairs opening of the upper storey in the floor frame, checked for size; its trimmers and headers sized. */
function stairsOf(h, hU, fl) {
  const { b, rules } = h, C = rules.framing.house.storey, T = C.stairs, s = hU.src.stairs;
  if (!s) { b.message('warning', 'Upper storey without a stairs opening: draw one (stairs) in the upper plan.', 'storey.stairs'); return null; }
  const [a0, c0] = fl.F.ac([Math.min(s.x0, s.x1), Math.min(s.y0, s.y1)]), [a1, c1] = fl.F.ac([Math.max(s.x0, s.x1), Math.max(s.y0, s.y1)]);
  const sa0 = Math.min(a0, a1), sa1 = Math.max(a0, a1), sc0 = Math.min(c0, c1), sc1 = Math.max(c0, c1);
  const g = fl.groups.find((x) => sa0 > x.a0 + 300 && sa1 < x.a1 - 300 && sc0 > x.c0 && sc1 < x.c1);
  const k = g ? g.sup.findIndex((c, i) => i + 1 < g.sup.length && sc0 > c && sc1 < g.sup[i + 1]) : -1;
  if (!g || k < 0) { b.message('error', 'Stairs opening: it must lie inside the floor, clear of the exterior walls and between two supports of the joists (not across a load-bearing wall).', 'storey.stairs'); return null; }
  const cs = g.sup[k], ce = g.sup[k + 1], L0 = sc0 - cs, L1 = ce - sc1;
  // an edge of the opening on the wall that carries the joists (at its face or inside it): no tail joists on that
  // side, an edge header in hangers along it and the stringer screwed to the wall (practice); between the face and
  // 300 mm there is no room for a header with tail joists
  const wallAt = (c) => h.walls.find((w) => !w.exterior && [w.a, w.b].every((p) => Math.abs(fl.F.ac(p)[1] - c) < 1) && Math.min(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) < sa0 + 1 && Math.max(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) > sa1 - 1);
  const faceOf = (w) => (w ? Math.max(...w.layers.map((l) => l.q)) : -Infinity);
  const onWall = [[L0, cs], [L1, ce]].map(([L, c]) => (L < 300 && L <= faceOf(wallAt(c)) + 5 ? wallAt(c) : null));
  const bad = [L0, L1].map((L, i) => L < 300 && !onWall[i]);
  if (bad.some(Boolean)) {
    const i = bad[0] ? 0 : 1, w = wallAt(i ? ce : cs), L = i ? L1 : L0;
    b.message('error', `Stairs opening: ${Math.round(L)} mm to the wall under the joists – keep at least 300 mm for the header and the tail joists${w ? `, or put its edge at the face of wall ${w.id} (${Math.round(faceOf(w))} mm from its centre line)` : ''}, or move it.`, 'storey.stairs');
    return null;
  }
  for (const w of onWall.filter(Boolean)) b.message('info', `Stairs opening: its edge lies at the face of wall ${w.id}, which carries the joists – no tail joists on that side, a 45 × ${fl.depth} edge header in joist hangers on the trimmers, the stringer screwed to the wall (practice).`, 'storey.stairs');
  // the free width and the length the headroom asks for (straight stair at the rise/going of the rules)
  const W = Math.min(sa1 - sa0, sc1 - sc0), Lg = Math.max(sa1 - sa0, sc1 - sc0);
  const t = fl.depth + fl.board + 28 + 13, F = flight(fl.zTop, T) ?? { h: T.rise_mm[1], d: T.going_min_mm }, need = (T.headroom_mm + t) / (F.h / F.d) + T.nosing_mm;
  if (W < T.min_width_mm) b.message('warning', `Stairs opening ${Math.round(W)} mm wide: a stair in a dwelling needs a free width of at least ${T.min_width_mm} mm (BBR 8:232).`, 'storey.stairs');
  if (Lg < need && s.shape !== 'quarter') b.message('warning', `Stairs opening ${Math.round(Lg)} mm long: a straight stair (rise ${F.h.toFixed(0)}, going ${F.d}) needs about ${Math.round(need)} mm for ${T.headroom_mm} mm headroom under the floor edge (BBR 8:232); lengthen it or plan a winding stair.`, 'storey.stairs');
  // headers (*växlar*) across the opening carry the tail joists; trimmers along it carry the headers (two point
  // loads, replaced by the uniform load with the same mid-span moment: on the safe side)
  const S = rules.structure, I = S.imposed.floor, common = { S, cat: b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const q = { g: S.dead_loads.floor_intermediate, q: I.q + I.partitions };
  const span = sa1 - sa0, wh = Math.max(...[L0, L1].filter((L, i) => !onWall[i]), 0) / 2;
  const header = sizeMember({ ...common, candidates: [2, 3].map((n) => struct(fl.depth, n)), L: span + 45, load: { ...q, width: wh }, limit: S.deflection.joist, bearing: 45, support: 'joist hangers on the trimmers' });
  const nh = header.width / 45, Lt = ce - cs;
  const trimmer = sizeMember({ ...common, candidates: [2, 3].map((n) => struct(fl.depth, n)), L: Lt, load: { ...q, width: fl.spacing / 2 + (span * (L0 / 2 + L1 / 2)) / Lt }, limit: S.deflection.joist, bearing: 45, support: 'the top plate' });
  const nt = trimmer.width / 45;
  report(b, 'Stairs opening: headers (växlar)', header, `${nh} × 45 × ${fl.depth} C24, span ${Math.round(span)} mm, in joist hangers`);
  report(b, 'Stairs opening: trimmers', trimmer, `${nt} × 45 × ${fl.depth} C24, span ${Math.round(Lt)} mm`);
  return { g, k, cs, ce, sa0, sa1, sc0, sc1, nh, nt, header, trimmer, onWall: onWall.map((w) => w?.id ?? null), length: Lg, width: W, rect: [Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.max(s.x0, s.x1), Math.max(s.y0, s.y1)] };
}

/**
 * Width of floor (mm) a wall of the lower storey carries: half the spans on each side where it is a support of the
 * joists, half a spacing for a wall along the joists (the edge joist), nothing otherwise.
 */
export function floorWidth(fl, w) {
  if (!fl) return 0;
  const A = fl.F.ac(w.a), B = fl.F.ac(w.b);
  if (Math.abs(A[1] - B[1]) > 1) return w.exterior ? fl.spacing / 2 : 0;
  let width = 0;
  for (const g of fl.groups) {
    if (Math.max(A[0], B[0]) <= g.a0 + 1 || Math.min(A[0], B[0]) >= g.a1 - 1) continue;
    const i = g.sup.findIndex((c) => Math.abs(c - A[1]) < 1);
    if (i < 0) continue;
    width = Math.max(width, ((i > 0 ? g.sup[i] - g.sup[i - 1] : 0) + (i < g.sup.length - 1 ? g.sup[i + 1] - g.sup[i] : 0)) / 2);
  }
  return width;
}

/** A wall of the upper storey on the same line as w (overlapping it), or null. */
export function wallAbove(hU, w) {
  const on = (x, p) => Math.abs((p[0] - x.a[0]) * x.u[1] - (p[1] - x.a[1]) * x.u[0]) < 1;
  return hU.walls.find((x) => Math.abs(Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) - 1) < 1e-6 && on(x, w.a) && on(x, w.b)
    && Math.min(...[x.a, x.b].map((p) => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1])) < w.len - 1
    && Math.max(...[x.a, x.b].map((p) => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1])) > 1) ?? null;
}

/**
 * Line loads (kN/m) from above on a wall of the lower storey: the floor, the walls of the upper storey on its line
 * and the roof they carry. G permanent, Q variable (snow and imposed floor load together, on the safe side).
 */
export function lineLoads(h, hU, fl) {
  const { rules, project, loads } = h, S = rules.structure, I = S.imposed.floor;
  return (w) => {
    const wf = floorWidth(fl, w) / 1000, up = wallAbove(hU, w);
    // under a tie roof the rafter feet stand on the joist ends over the eaves walls (no wall above them)
    const carrier = up && (up.exterior || up.loadBearing) ? up : hU.tie && w.exterior && !up ? w : null;
    const roofW = carrier ? roofTributary(carrier, h.strips, project.building.roof, rules.framing.roof) / 1000 : 0;
    const G = S.dead_loads.floor_intermediate * wf + (up ? S.dead_loads.wall * hU.H / 1000 : 0) + loads.gRoof * roofW;
    const Q = (I.q + I.partitions) * wf + loads.snow.s * roofW;
    return { G, Q, floor: wf > 0, roof: roofW };
  };
}

/** Build the intermediate floor: rim joists, joists, the stairs opening, boards, sound insulation, the ceiling below. */
export function buildFloor(h, fl, hU) {
  const { b } = h;
  b.begin('Intermediate floor', `joists 45 × ${fl.depth} c/c ${fl.spacing}, chipboard ${fl.board}`);
  fl.cuts = squashBlocks(h, fl);
  const st = fl.stairs;
  if (st) for (const k of fl.cuts) if (k.a1 > st.sa0 - st.nt * 45 - 5 && k.a0 < st.sa1 + st.nt * 45 + 5 && k.c1 > st.cs - 1 && k.c0 < st.ce + 1) h.b.message('error', 'Stairs opening: its trimmers run into the squash blocks under a post of the ridge beam; move the opening clear of the post.', 'storey.stairs');
  void hU;
  rims(h, fl);
  for (const g of fl.groups) joists(h, fl, g);
  if (fl.stairs) opening(h, fl, fl.stairs);
  if (fl.stairs) fl.flight = buildStairs(h, fl, hU);
  surfaces(h, fl);
  b.end();
  for (const [i, g] of fl.groups.entries()) report(b, `Floor joists of the upper storey, band ${i + 1}`, g.joist, `45 × ${fl.depth} C24 c/c ${fl.spacing}, spans ${g.sup.slice(1).map((c, k) => Math.round(c - g.sup[k])).join(' + ')} mm`);
}

/**
 * Under a post of the ridge beam on an upper exterior wall the floor zone gets squash blocks (short studs, grain
 * vertical) over the depth of the frame, so the post load reaches the studs below without crushing the rim joist
 * across its grain; the rim joist and the edge joist stop at them (they lie on the top plate). Returns the cut-outs.
 */
function squashBlocks(h, fl) {
  const { b } = h, { F } = fl, cuts = [];
  for (const w of h.walls.filter((x) => x.posts?.some((p) => p.fromAbove))) {
    const t = refOf(w).t, v0 = w.exterior ? 0 : -t / 2;
    for (const p of w.posts.filter((x) => x.fromAbove)) {
      const u0 = p.u - p.half, u1 = p.u + p.half, n = Math.round((u1 - u0) / 45);
      const G = (u, v) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v];
      const pts = [G(u0, v0), G(u1, v0 + t)].map(F.ac);
      cuts.push({ a0: Math.min(pts[0][0], pts[1][0]), a1: Math.max(pts[0][0], pts[1][0]), c0: Math.min(pts[0][1], pts[1][1]), c1: Math.max(pts[0][1], pts[1][1]), inner: !w.exterior });
      for (let k = 0; k < n; k++) {
        const ua = u0 + k * 45, A0 = G(ua, v0), A1 = G(ua + 45, v0 + t);
        const lo = [Math.min(A0[0], A1[0]), Math.min(A0[1], A1[1]), fl.z0], hi = [Math.max(A0[0], A1[0]), Math.max(A0[1], A1[1]), fl.z0 + fl.depth];
        b.box({ name: 'Squash block', role: ROLE.squashBlock, section: `45x${t}`, min: lo, max: hi, groups: ['structural'], origin: 'rule:storey.squashBlock', element: `storey/squash/${w.id}/${Math.round(p.u)}/${k}`, note: `under the ridge post on wall ${p.fromAbove}: grain vertical, carries the post through the floor onto wall ${w.id}` });
        const c = G(ua + 22.5, v0 + t - 1);
        b.screw({ pos: [c[0], c[1], fl.z0 + 40], dir: norm([-w.v[0] * 0.6, -w.v[1] * 0.6, -0.8]), through: 50, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'squash block – top plate (toe screw)' });
      }
    }
  }
  return cuts;
}

/** Pieces of [c0, c1] at a..a+w outside the cut-outs. */
function around(cuts, a, w, c0, c1) {
  let out = [[c0, c1]];
  for (const k of cuts.filter((x) => !x.inner)) if (a + w > k.a0 + 0.5 && a < k.a1 - 0.5) out = out.flatMap(([x, y]) => (k.c1 <= x || k.c0 >= y ? [[x, y]] : [[x, k.c0], [k.c1, y]].filter(([p, q]) => q - p > 1)));
  return out;
}

/** Pieces of [a0, a1] at c..c+w outside the cut-outs (a rim across c). */
function aroundA(cuts, c, w, a0, a1) {
  let out = [[a0, a1]];
  for (const k of cuts.filter((x) => !x.inner)) if (c + w > k.c0 + 0.5 && c < k.c1 - 0.5) out = out.flatMap(([x, y]) => (k.a1 <= x || k.a0 >= y ? [[x, y]] : [[x, k.a0], [k.a1, y]].filter(([p, q]) => q - p > 1)));
  return out;
}

/** Rim joists on the top plates along the outline, joined anywhere (they lie on the plate); toe-screwed to it. */
function rims(h, fl) {
  const { b } = h, { F, P } = fl, n = P.length, z0 = fl.z0, hj = fl.depth, maxL = b.cat.maxLengthOf('structural', `45x${hj}`) - 2 * b.cat.endTrim - b.cat.kerf;   // a piece with its end trims fits the stock length
  const area = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0), ccw = area > 0;
  const turn = (k) => { const a = P[(k + n - 1) % n], m = P[k], c = P[(k + 1) % n]; return ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])) * (ccw ? 1 : -1) > 0; };
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], across = Math.abs(p[1] - q[1]) < 1, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (across && fl.tie) continue;                 // under a tie roof: eaves blocking between the joists instead
    const d = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], inw = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
    // rims across c run through the corners; the others stop short of an outer corner and run into an inner one
    const s0 = across || fl.tie ? 0 : turn(i) ? 45 : -45, s1 = across || fl.tie ? 0 : turn((i + 1) % n) ? 45 : -45, len = L - s0 - s1, pieces = Math.max(1, Math.ceil(len / maxL));
    const at = (u, v) => [p[0] + d[0] * u + inw[0] * v, p[1] + d[1] * u + inw[1] * v];
    const spans = [];
    for (let k = 0; k < pieces; k++) {
      const u0 = s0 + (k * len) / pieces, u1 = s0 + ((k + 1) * len) / pieces;
      if (across) {
        // across c (the joists end on it): around the squash blocks too (a runs with u or against it)
        const ca = at(u0, 0)[0], cb = at(u1, 0)[0], cc = Math.min(at(u0, 0)[1], at(u0, 45)[1]);
        for (const [x, y] of aroundA(fl.cuts ?? [], cc, 45, Math.min(ca, cb), Math.max(ca, cb))) spans.push(ca < cb ? [u0 + (x - ca), u0 + (y - ca)] : [u0 + (ca - y), u0 + (ca - x)]);
        continue;
      }
      // along c: around the squash blocks (c runs with u or against it)
      const ca = at(u0, 0)[1], cb = at(u1, 0)[1], aa = Math.min(at(u0, 0)[0], at(u0, 45)[0]);
      for (const [x, y] of around(fl.cuts ?? [], aa, 45, Math.min(ca, cb), Math.max(ca, cb))) spans.push(ca < cb ? [u0 + (x - ca), u0 + (y - ca)] : [u0 + (ca - y), u0 + (ca - x)]);
    }
    for (const [k, [u0, u1]] of spans.entries()) {
      const c0 = at(u0, 0), c1 = at(u1, 45), lo = F.xy(Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), z0), hi = F.xy(Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1]), z0 + hj);
      b.box({ name: 'Rim joist', role: ROLE.rimJoist, section: `45x${hj}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:storey.rim', element: `storey/rim/${i}/${k}`, note: 'on the top plate, outside face in the wall line; mineral wool on its inside, the vapour barrier lapped around it' });
      for (const u of u1 - u0 < 400 ? [(u0 + u1) / 2] : Array.from({ length: Math.floor((u1 - u0 - 250) / 600) + 1 }, (_, j) => u0 + 150 + j * 600)) {
        const [a, c] = at(u, 45);
        b.screw({ pos: F.xy(a, c, z0 + 40), dir: norm(F.xy(-inw[0] * 0.25, -inw[1] * 0.25, -0.97)), through: 41, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'rim joist – top plate (toe screws)' });
      }
    }
  }
}

/**
 * Where a joist of band g ends at the eaves: against the rim joist, or – under a tie roof (tieroof.js) – past the
 * wall line, cut along the underside of the rafter foot. [start, end] in c.
 */
const ends = (fl, g) => (fl.tie ? [g.c0 - fl.tie.e, g.c1 + fl.tie.e] : [g.c0 + 45, g.c1 - 45]);

/**
 * The members of band g that reach the eaves on side 0 (c0) or 1 (c1): the regular joists, where the stairs bay
 * touches that side the trimmers instead of the joists they replace. Under a tie roof each carries a rafter foot.
 */
export function eavesMembers(fl, g, side = 0) {
  const st = fl.stairs?.g === g ? fl.stairs : null, bay = side ? g.sup.length - 2 : 0;
  if (!st || st.k !== bay) return positions(fl, g);
  const zone = [st.sa0 - st.nt * 45 - 5, st.sa1 + st.nt * 45 + 5];
  return [...positions(fl, g).filter((a) => !(a + 45 > zone[0] && a < zone[1]) || (a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5)), st.sa0 - st.nt * 45, st.sa1].sort((x, y) => x - y);
}

/**
 * Regular joist positions of a band (clear of the rim joists along the edges of the plan); a joist that would run
 * into a squash block over an interior wall is replaced by one each side of it.
 */
export function positions(fl, g) {
  const e0 = wallAlong(fl.P, g.a0, g.c0, g.c1), e1 = wallAlong(fl.P, g.a1, g.c0, g.c1);
  let out = spacedPositions(g.a0 + (e0 ? 45 : 0), g.a1 - (e1 ? 45 : 0), 45, fl.spacing);
  for (const k of (fl.cuts ?? []).filter((x) => x.inner && x.c0 > g.c0 && x.c1 < g.c1 && x.a1 > g.a0 && x.a0 < g.a1)) {
    if (!out.some((a) => a + 45 > k.a0 - 1 && a < k.a1 + 1)) continue;
    out = out.filter((a) => !(a + 45 > k.a0 - 1 && a < k.a1 + 1));
    for (const a of [k.a0 - 45, k.a1]) if (out.every((x) => Math.abs(x - a) >= 45)) out.push(a);
    out.sort((x, y) => x - y);
  }
  // under a tie roof a rafter stands on every joist end: a joist that would run into the trimmers of the stairs opening
  // moves onto the nearest ply of the trimmer, so its rafter has a joist end (or the trimmer) under it at both eaves
  const st = fl.tie && fl.stairs?.g === g ? fl.stairs : null;
  if (st) {
    const plies = [...Array.from({ length: st.nt }, (_, j) => st.sa0 - (st.nt - j) * 45), ...Array.from({ length: st.nt }, (_, j) => st.sa1 + j * 45)];
    out = out.map((a) => (a + 45 > st.sa0 - st.nt * 45 - 5 && a < st.sa1 + st.nt * 45 + 5 && !(a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5) ? plies.reduce((p, q) => (Math.abs(q - a) < Math.abs(p - a) ? q : p)) : a));
    out = [...new Set(out)].sort((x, y) => x - y);
  }
  // a dormer (dormer.js): a doubled joist under each trimmer rafter, the two plies centred on the cheek line
  for (const d of fl.tie ? fl.dormers ?? [] : []) for (const ac of [d.aL, d.aR]) {
    if (ac < g.a0 || ac > g.a1) continue;
    out = out.filter((a) => !(a + 45 > ac - 45 - 0.5 && a < ac + 45 + 0.5));
    out = [...new Set([...out, ac - 45, ac])].sort((x, y) => x - y);
  }
  return out;
}

/** The dormer whose opening joist a (between its trimmers) reaches the eaves on side 0 or 1 of band g, or null. */
export function dormerAt(fl, g, a, side) {
  const bay = side ? g.sup.length - 2 : 0;
  return (fl.tie ? fl.dormers ?? [] : []).find((d) => (d.sd < 0 ? 0 : 1) === side && bay >= 0 && a >= d.aL + 45 - 0.5 && a + 45 <= d.aR - 45 + 0.5) ?? null;
}

/** Joists of one band: a piece per span, butt joint over a carrying wall with a nail plate each side. */
function joists(h, fl, g) {
  const { b } = h, { F } = fl, zU = fl.z0, hj = fl.depth, st = fl.stairs?.g === g ? fl.stairs : null, n = g.sup.length - 1;
  const maxL = b.cat.maxLengthOf('structural', `45x${hj}`) - 2 * b.cat.endTrim - b.cat.kerf;
  for (const a of positions(fl, g)) for (let k = 0; k < n; k++) {
    // in the bay of the stairs opening the trimmers and tail joists replace the joists that would cross it
    if (st && k === st.k && a + 45 > st.sa0 - st.nt * 45 - 5 && a < st.sa1 + st.nt * 45 + 5) continue;
    // under a dormer the joist stops at the floor header in the facade (its rafter is cut at the upper header)
    const d0 = k === 0 && dormerAt(fl, g, a, 0), d1 = k === n - 1 && dormerAt(fl, g, a, 1);
    const c0 = d0 ? g.c0 + 90 : k === 0 ? ends(fl, g)[0] : g.sup[k], c1 = d1 ? g.c1 - 90 : k === n - 1 ? ends(fl, g)[1] : g.sup[k + 1];
    // an edge joist on the top plate of a wall below stops at the squash blocks under a post
    // a span longer than a stock length (rejected in sizeFloor: it needs a support) is drawn in stock-length pieces
    const split = ([x, y]) => { const m = g.fits ? 1 : Math.ceil((y - x) / maxL); return Array.from({ length: m }, (_, j) => [x + ((y - x) * j) / m, x + ((y - x) * (j + 1)) / m, [j === 0 && x !== c0, j === m - 1 && y !== c1]]); };
    for (const [i, [x, y, plate]] of around(fl.cuts ?? [], a, 45, c0, c1).flatMap(split).entries()) piece(h, fl, g, a, x, y, { first: k === 0 && x === c0 && !d0, last: k === n - 1 && y === c1 && !d1, name: 'Floor joist', role: ROLE.joist, element: `storey/joist/${Math.round(a)}/${k}${i ? `/${i}` : ''}`, plate, hangers: [...(d0 && x === c0 ? [1] : []), ...(d1 && y === c1 ? [-1] : [])] });
    if (k > 0) for (const side of [0, 1]) b.hardware({ id: 'nail_plate', pos: F.xy(a + side * 45, g.sup[k], zU + hj / 2), n: F.xy(side ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), size: [160, 100, 1.5], label: 'nail plate', note: fl.tie ? 'butt joint of the floor joists over the carrying wall (the joist is a tie: plates checked in tension)' : 'butt joint of the floor joists over the carrying wall' });
  }
  if (fl.tie) eavesBlocking(h, fl, g);
  for (const d of fl.tie ? fl.dormers ?? [] : []) if (d.aL >= g.a0 && d.aR <= g.a1) floorHeader(h, fl, g, d);
}

/**
 * Under a dormer: the floor header in the facade between the trimmer joists, 2 × 45 on the top plate of the wall
 * below; the joists under the dormer end on it in joist hangers, a nail plate over and under each joint (the joist
 * pulls on it: the rafter on its other end pushes it out), into the trimmer joists in hangers (dormer.js checks it).
 */
function floorHeader(h, fl, g, d) {
  const { b } = h, { F } = fl, z0 = fl.z0, hj = fl.depth, side = d.sd < 0 ? 0 : 1, a0 = d.aL + 45, a1 = d.aR - 45;
  const cIn = side ? g.c1 - 90 : g.c0 + 90, cOf = (x) => (side ? g.c1 - x : g.c0 + x);
  for (let j = 0; j < 2; j++) {
    const lo = F.xy(a0, cOf(45 * j), z0), hi = F.xy(a1, cOf(45 * (j + 1)), z0 + hj);
    b.box({ name: 'Floor header (dormer)', role: ROLE.dormerFloorHeader, section: `45x${hj}`, min: lo.map((x, k) => Math.min(x, hi[k])), max: lo.map((x, k) => Math.max(x, hi[k])), groups: ['structural'], origin: 'rule:storey.dormerHeader', element: `storey/dormerHeader/${d.id}/${j}`, note: `2 × 45 screwed together, in joist hangers on the trimmer joists; ties the joists under dormer ${d.id} to the trimmers` });
    for (const [a, dir] of [[d.aL - 45, 1], [d.aR + 45, -1]]) b.screw({ pos: F.xy(a, cOf(45 * j + 22.5), z0 + hj / 2), dir: F.xy(dir, 0, 0), through: 90, receive: 400, penetration: 50, type: 'structural_screw_8', label: 'trimmer joist – floor header (through the trimmer)' });
  }
  for (let a = a0 + 300; a < a1 - 100; a += 600) b.screw({ pos: F.xy(a, cOf(0), z0 + hj / 2), dir: F.xy(0, side ? -1 : 1, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'floor header – 2 × 45 together' });
  for (const a of [a0, a1]) b.hardware({ id: 'joist_hanger', pos: F.xy(a, cOf(45), z0 + hj / 2), n: F.xy(a === a0 ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), size: [110, hj - 20, 2], label: 'joist hanger', note: 'floor header in the trimmer joist' });
  for (const a of positions(fl, g).filter((x) => dormerAt(fl, g, x, side) === d)) {
    b.hardware({ id: 'joist_hanger', pos: F.xy(a + 22.5, cIn, z0 + hj / 2), n: F.xy(0, side ? -1 : 1, 0), axis: F.xy(1, 0, 0), size: [65, hj - 20, 2], label: 'joist hanger', note: 'joist under the dormer in the floor header' });
    for (const [z, nz] of [[z0 + hj, 1], [z0, -1]]) b.hardware({ id: 'nail_plate', pos: F.xy(a + 22.5, cIn, z), n: [0, 0, nz], axis: F.xy(0, 1, 0), size: [160, 100, 1.5], label: 'nail plate', note: 'over the joint of joist and floor header (tension: the joist is a tie)' });
    b.screw({ pos: F.xy(a + 22.5, cOf(0), z0 + hj / 2), dir: F.xy(0, side ? -1 : 1, 0), through: 90, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'floor header – joist (through the header)' });
  }
}

/**
 * Under a tie roof the joists run through the wall line: blocking between them on the top plate of each eaves wall
 * instead of the rim joist (it closes the floor zone and holds the joists upright).
 */
function eavesBlocking(h, fl, g) {
  const { b } = h, { F } = fl, z0 = fl.z0, hj = fl.depth;
  const e0 = wallAlong(fl.P, g.a0, g.c0, g.c1), e1 = wallAlong(fl.P, g.a1, g.c0, g.c1);
  for (const [side, c] of [[0, g.c0], [1, g.c1 - 45]]) {
    const xs = eavesMembers(fl, g, side), st = fl.stairs?.g === g && fl.stairs.k === (side ? g.sup.length - 2 : 0) ? fl.stairs : null;
    const dm = (fl.dormers ?? []).filter((d) => (d.sd < 0 ? 0 : 1) === side).map((d) => [d.aL - 45, d.aR + 45]);
    const occ = [[g.a0 - 1, g.a0 + (e0 ? 45 : 0)], ...dm, ...xs.map((a) => [a, a + 45 * (st && (Math.abs(a - (st.sa0 - st.nt * 45)) < 1 || Math.abs(a - st.sa1) < 1) ? st.nt : 1)]), [g.a1 - (e1 ? 45 : 0), g.a1 + 1]].sort((p, q) => p[0] - q[0]);
    for (let i = 0, top = -Infinity; i + 1 < occ.length; i++) {
      top = Math.max(top, occ[i][1]);
      const a0 = top, a1 = occ[i + 1][0];
      if (a1 - a0 < 50) continue;
      const lo = F.xy(a0, c, z0), hi = F.xy(a1, c + 45, z0 + hj);
      b.box({ name: 'Eaves blocking', role: ROLE.eavesBlocking, section: `45x${hj}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:storey.eavesBlocking', element: `storey/blocking/${side}/${Math.round(a0)}`, note: 'between the joists on the top plate of the eaves wall (the joists run on as ties of the rafters)' });
      for (const [x, d] of [[a0, 1], [a1, -1]]) b.screw({ pos: F.xy(x - d * 45, c + 22.5, z0 + hj / 2), dir: F.xy(d, 0, 0), through: 45, receive: a1 - a0, penetration: 60, type: 'structural_screw_6', label: 'joist – eaves blocking (through the joist)', pair: true });
    }
  }
}

/** One joist piece from c0 to c1 at a, with its screws: through the rim into an end, toe screws into the plate. */
function piece(h, fl, g, a, c0, c1, { first, last, name, role, element, n = 1, section, hangers = [], plate = [false, false] }) {
  const { b } = h, { F } = fl, zU = fl.z0, hj = fl.depth, zJ = zU + hj;
  const lo = F.xy(a, c0, zU), hi = F.xy(a + 45 * n, c1, zJ);
  // under a tie roof the end past the wall is cut along the underside of the rafter foot (the heel)
  const heel = [fl.tie && first && c0 < g.c0 - 1, fl.tie && last && c1 > g.c1 + 1];
  for (let i = 0; i < n; i++) {
    const l2 = F.xy(a + 45 * i, c0, zU), h2 = F.xy(a + 45 * (i + 1), c1, zJ);
    const note = [n > 1 ? `${n} × 45 screwed together every 300` : '', heel.some(Boolean) ? 'end past the wall cut along the rafter foot (heel), a nail plate each side' : ''].filter(Boolean).join('; ') || undefined;
    if (heel.some(Boolean)) b.part({ name, role, section: section ?? `45x${hj}`, poly: [[c0, zU], [c1, zU], [heel[1] ? g.c1 : c1, zJ], [heel[0] ? g.c0 : c0, zJ]].map(([c, z]) => F.xy(a + 45 * i, c, z)), n: F.xy(1, 0, 0), axis: F.xy(0, 1, 0), length: c1 - c0, groups: ['structural'], origin: 'rule:storey.joist', element: `${element}/${i}`, note });
    else b.box({ name, role, section: section ?? `45x${hj}`, min: l2.map((x, j) => Math.min(x, h2[j])), max: l2.map((x, j) => Math.max(x, h2[j])), groups: ['structural'], origin: 'rule:storey.joist', element: `${element}/${i}`, note });
    if (i > 0) for (let c = (heel[0] ? g.c0 : c0) + 150; c < (heel[1] ? g.c1 : c1) - 100; c += 300) b.screw({ pos: F.xy(a + 45 * (i + 1), c, zU + hj / 2), dir: F.xy(-1, 0, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: `${name.toLowerCase()} – ${n} × 45 together` });
  }
  void lo; void hi;
  for (const [end, cc, dir] of [[first, g.c0, 1], [last, g.c1, -1]]) if (end && !fl.tie) for (let i = 0; i < n; i++) b.screw({ pos: F.xy(a + 45 * i + 22.5, cc, zU + hj / 2), dir: F.xy(0, dir, 0), through: 45, receive: 300, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist', pair: true });
  // toe screws into the top plate under each bearing end (not into a joist hanger)
  const [s0, s1] = ends(fl, g), bear = (c) => (Math.abs(c - s0) < 1 ? g.c0 + (fl.tie ? 40 : 85) : Math.abs(c - s1) < 1 ? g.c1 - (fl.tie ? 40 : 85) : null);
  for (const [cc, sgn, onPlate] of [[c0, 1, plate[0]], [c1, -1, plate[1]]]) {
    if (hangers.includes(sgn)) continue;
    const inner = g.sup.slice(1, -1).some((s) => Math.abs(s - cc) < 1), c = onPlate ? cc + sgn * 40 : bear(cc) ?? (inner ? cc + sgn * 20 : null);
    if (c == null) continue;
    b.screw({ pos: F.xy(a + 45 * n - 1, c, zU + 35), dir: norm(F.xy(-0.35, 0, -0.94)), through: 37, receive: 200, penetration: 40, type: 'structural_screw_5', label: `${name.toLowerCase()} – top plate (toe screw)` });
  }
}

/** The stairs opening: trimmers along it, headers across it in joist hangers, tail joists to the supports. */
function opening(h, fl, st) {
  const { b } = h, { F } = fl, g = st.g, zU = fl.z0, hj = fl.depth, n = g.sup.length - 1;
  const first = st.k === 0, last = st.k === n - 1;
  const c0 = first ? ends(fl, g)[0] : st.cs, c1 = last ? ends(fl, g)[1] : st.ce;
  const ta = [st.sa0 - st.nt * 45, st.sa1];
  for (const [i, a] of ta.entries()) piece(h, fl, g, a, c0, c1, { first, last, name: 'Trimmer joist', role: ROLE.trimmerJoist, element: `storey/trimmer/${i}`, n: st.nt });
  // on the side of a wall (st.onWall) one 45 as the edge of the floor: it carries no tail joists
  const wall = st.onWall ?? [null, null], nOf = (i) => (wall[i] ? 1 : st.nh);
  const hc = [st.sc0 - nOf(0) * 45, st.sc1];
  for (const [i, c] of hc.entries()) {
    for (let j = 0; j < nOf(i); j++) {
      const lo = F.xy(st.sa0, c + 45 * j, zU), hi = F.xy(st.sa1, c + 45 * (j + 1), zU + hj);
      b.box({ name: wall[i] ? 'Edge header (opening on the wall)' : 'Header joist (växel)', role: wall[i] ? ROLE.edgeHeader : ROLE.headerJoist, section: `45x${hj}`, min: lo.map((x, k) => Math.min(x, hi[k])), max: lo.map((x, k) => Math.max(x, hi[k])), groups: ['structural'], origin: 'rule:storey.header', element: `storey/header/${i}/${j}`, note: wall[i] ? `the edge of the floor along wall ${wall[i]}, in joist hangers on the trimmers; the boards are screwed to it` : `${st.nh} × 45 screwed together, in joist hangers on the trimmers` });
      // into the trimmers through their side (the hanger carries; the screws hold it in place)
      for (const [a, dir] of [[st.sa0 - st.nt * 45, 1], [st.sa1 + st.nt * 45, -1]]) b.screw({ pos: F.xy(a, c + 45 * j + 22.5, zU + hj / 2), dir: F.xy(dir, 0, 0), through: 45 * st.nt, receive: 400, penetration: 50, type: 'structural_screw_8', label: 'trimmer – header (through the trimmer)' });
    }
    for (const a of [st.sa0, st.sa1]) b.hardware({ id: 'joist_hanger', pos: F.xy(a, c + (45 * nOf(i)) / 2, zU + hj / 2), n: F.xy(a === st.sa0 ? 1 : -1, 0, 0), axis: F.xy(0, 1, 0), size: [45 * nOf(i) + 20, hj - 20, 2], label: 'joist hanger', note: 'header in the trimmer' });
  }
  // tail joists from the supports to the headers, at the regular positions inside the opening's width
  const tails = positions(fl, g).filter((a) => a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5);
  for (const a of tails) {
    if (!wall[0]) piece(h, fl, g, a, c0, hc[0], { first, last: false, name: 'Tail joist', role: ROLE.tailJoist, element: `storey/tail/${Math.round(a)}/0`, hangers: [-1] });
    if (!wall[1]) piece(h, fl, g, a, hc[1] + 45 * st.nh, c1, { first: false, last, name: 'Tail joist', role: ROLE.tailJoist, element: `storey/tail/${Math.round(a)}/1`, hangers: [1] });
    for (const c of [hc[0], hc[1] + 45 * st.nh].filter((x, i) => !wall[i])) {
      b.hardware({ id: 'joist_hanger', pos: F.xy(a + 22.5, c, zU + hj / 2), n: F.xy(0, c === hc[0] ? -1 : 1, 0), axis: F.xy(1, 0, 0), size: [65, hj - 20, 2], label: 'joist hanger', note: 'tail joist in the header' });
      const dir = c === hc[0] ? 1 : -1;
      b.screw({ pos: F.xy(a + 22.5, c + dir * (45 * st.nh), zU + hj / 2), dir: F.xy(0, -dir, 0), through: 45 * st.nh, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'header – tail joist (through the header)' });
    }
  }
  // the sides open to fall from: three (the stair at the fourth), less a long side along a wall
  const free = 2 * (st.sa1 - st.sa0) + (st.sc1 - st.sc0) - wall.filter(Boolean).length * (st.sa1 - st.sa0);
  b.item('railing_indoor', Math.ceil(free / 1000), 'm around the stairs opening, 900 high (BBR 8:2321 protection against falling)');
}

/** Boards, sound insulation and the ceiling of the room below, as layers per rectangle minus the stairs opening. */
function surfaces(h, fl) {
  const { b, rules, outline } = h, C = rules.framing.house.storey, zU = fl.z0, hj = fl.depth;
  const hole = fl.stairs ? [[fl.stairs.rect[0], fl.stairs.rect[2], fl.stairs.rect[1], fl.stairs.rect[3]]] : [];
  const rects = rectangles(outline).flatMap(([x0, y0, x1, y1]) => subtract([x0, x1, y0, y1], hole));
  const R = ([x0, x1, y0, y1], z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  for (const r of rects) {
    b.shape({ name: `Floor chipboard ${fl.board}`, role: ROLE.floorSheet, poly: R(r, zU + hj), n: [0, 0, 1], axis: [1, 0, 0], t: fl.board, colour: '#d8c29a', layer: 'sheets' });
    b.shape({ name: `Sound insulation ${C.sound_insulation_mm} between the joists`, role: ROLE.insulation, poly: R(r, zU), n: [0, 0, 1], axis: [1, 0, 0], t: C.sound_insulation_mm, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
    b.shape({ name: 'Ceiling below: plasterboard on battens', role: ROLE.ceiling, poly: R(r, zU - 28 - 13), n: [0, 0, 1], axis: [1, 0, 0], t: 13, colour: '#f2f2ee', layer: 'sheets' });
  }
  const A = rects.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0), 0) / 1e6;
  b.quantity('floor_chipboard_22', A, 'intermediate floor, glued in the joints and to the joists, screwed');
  b.quantity(`mineral_wool_${C.sound_insulation_mm}`, A * 0.93, 'sound insulation between the joists of the intermediate floor');
  b.quantity('batten_28x70', A / (C.ceiling_batten_spacing_mm / 1000), `ceiling battens (glespanel) under the joists, c/c ${C.ceiling_batten_spacing_mm}`);
  b.quantity('gypsum_13', A, 'ceiling of the ground storey');
  const perim = outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => outline[(i + 1) % outline.length][k] - p[k])), 0) / 1000;
  b.quantity(`mineral_wool_${C.sound_insulation_mm}`, perim * hj / 1000, 'on the inside of the rim joists (insulation in the wall line)');
  b.quantity('vapour_barrier_pe', perim * 0.6, 'strip around the rim joists, lapped to the vapour barrier of the walls below and above');
  fl.area = A;
}

/** b.strength and a message for a member sized by calculation. */
function report(b, member, r, name) {
  if (!r) return;
  b.strength.push({ kind: 'beam', member, section: name, span: r.L, load: r.load, ok: r.ok, utilisation: r.result?.utilisation, governs: r.result?.governs, checks: r.result?.checks ?? [] });
  const top = (r.result?.checks ?? []).reduce((a, c) => (c.u > a.u ? c : a), { u: 0 });
  b.message(r.ok && top.u <= 1 ? 'info' : 'error', `${member}: ${name}, utilisation ${Math.round(top.u * 100)} % (${top.check}).`, 'strength.floor');
}
