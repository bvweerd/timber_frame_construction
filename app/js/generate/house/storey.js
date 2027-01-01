// A storey above the ground storey (docs/storeys.md): a two-storey house (2-plan) or a storey and a half (1½-plan,
// low knee walls under a sloping ceiling). The upper storey has its own walls, openings, rooms and a stairs opening;
// its exterior walls follow the outline of the ground storey. Between them an intermediate floor (*mellanbjälklag*)
// on the top plates of the ground storey: rim joists on the outside edge of the load-bearing frame, floor joists
// across the short side of the plan sized by calculation (bending, shear, bearing, deflection, 8 Hz of EN 1995-1-1
// 7.3.3), on interior walls of the ground storey where one span is too long (those walls then carry the floor), and
// the stairs opening with trimmers and headers (*växlar*) by calculation in joist hangers. The floor's load goes into
// the walls below: their headers and studs are checked with it (lineLoads).
import { sizeMember } from '../../structure/members.js';
import { struct, plateOn } from '../common.js';
import { crawlFrame, bands, vibration } from './crawl.js';
import { valleyLine } from './hiproof.js';
import { tributary as roofTributary } from './roofplan.js';
import { flight } from './stairs.js';
import { extent, refOf } from './plan.js';
import { floorWidth, wallAbove, FLOOR } from './floorgeom.js';
import { tiledRooms } from './floorload.js';
import { floorDead } from './loadpath.js';
import { cantilevers } from './overhang.js';
import { leanLoads } from './setback.js';
import { prepareLookouts } from './lookout.js';
import { beamLines, covers } from './floorbeam.js';

/** The storeys above the ground storey (the ground storey is building.walls/openings/rooms): [] or one. */
export function upperStoreys(project, b) {
  const list = (project.building.storeys ?? []).filter((s) => s && Array.isArray(s.walls));
  if (list.length > 1) b.message('error', `${list.length + 1} storeys: at most two are generated (a ground storey and one above); the others are kept in the project.`, 'storey.count');
  return list.slice(0, 1);
}

/** The reference frame layer (load-bearing or partition) of a wall. */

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
  }).filter(Boolean), beams = beamLines(h, F);
  lines.push(...beams);
  const extBearing = Math.min(...h.walls.filter((x) => x.exterior).map((w) => refOf(w).t)) - 45;
  const common = { S, cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const tiled = tiledRooms(h, F);     // the joists under a tiled room carry its tiles too (the floor of joists has one size)
  const over = hU.overhang?.over ?? null;
  // an overhang whose tip no single joist carries: doubled, then tripled joists (plies screwed together) are tried last
  const options = [1, ...(over && !hU.tie ? [2, 3] : [])].flatMap((plies) => C.joist_spacings_mm.flatMap((s) => C.joist_depths.map((d) => ({ s, d, plies }))));
  // a band with its supports: every span must pass (strength, vibration) and fit in a stock length
  const tryBand = (g, sup, { s, d, plies = 1 }) => {
    const spans = sup.slice(1).map((c, i) => c - sup[i]), L = Math.max(...spans);
    const inner = sup.slice(1, -1).map((c) => Math.min(...lines.filter((l) => Math.abs(l.c - c) < 1 && l.a0 < g.a1 && l.a1 > g.a0).map((l) => l.tw), Infinity)).map((t) => (Number.isFinite(t) ? t : 70));
    const bearing = Math.min(extBearing, ...inner.map((t) => t / 2 - 2));
    const j = sizeMember({ ...common, candidates: [struct(d)], L, load: { g: g0 + (tiled.some((T) => Math.min(...T.map((p) => p[0])) < g.a1 && Math.max(...T.map((p) => p[0])) > g.a0) ? S.dead_loads.tiles_on_timber : 0), q: I.q + I.partitions, width: s }, limit: S.deflection.joist, bearing, onto: plateOn(h, F.ac, sup), support: sup.length > 2 ? 'the top plate (butt joint over the wall)' : 'the top plate' });
    const vib = vibration(S, d, j.cls, L, s, cat.density('structural'), g0);
    j.result.checks.push(...vib);
    const fits = L + 90 + (g.over ? g.over[0] + g.over[1] : 0) <= cat.maxLengthOf('structural', `45x${d}`);
    // an overhang (overhang.js): the joists cantilever past the wall below on that side (under a tie roof the rafter feet
    // stand on their ends: tieroof.js checks them as ties with that end)
    const cant = g.over?.some((x) => x > 0) && !hU.tie ? cantilevers(h, hU, F, { ...g, sup }, { s, d, plies }, g.over) : null;
    return { ok: j.ok && vib.every((x) => x.u <= 1) && fits && (!cant || cant.ok), joist: j, L, fits, cant: cant?.res ?? null };
  };
  const groups = bands(P).map((g) => {
    const near = lines.filter((l) => l.w.userLoadBearing !== false && l.c > g.c0 + 600 && l.c < g.c1 - 600), across = near.filter((l) => l.a0 < g.a0 + 1 && l.a1 > g.a1 - 1);
    // a beam (floorbeam.js) with the walls on its line covers the band together with them
    for (const l of beams) if (!across.some((x) => Math.abs(x.c - l.c) < 1) && covers(near.filter((x) => Math.abs(x.c - l.c) < 1), g.a0, g.a1)) across.push(l);
    const marked = across.filter((l) => l.w.loadBearing);
    const sets = [marked, across].filter((x, i, arr) => i === 0 || x.length > arr[0].length);
    // a smaller upper storey (setback.js): the wall under its set-back wall is always a support
    const sb = (hU.setback ?? []).filter((S) => !S.along && S.cw > g.c0 + 1 && S.cw < g.c1 - 1 && g.a0 > S.a0 - 1 && g.a1 < S.a1 + 1).map((S) => S.cw);
    return { ...g, over: hU.overhang?.bandOver(g) ?? null, sets: sets.map((ls) => [g.c0, ...[...new Set([...ls.map((l) => l.c), ...sb])].sort((x, y) => x - y), g.c1]), across };
  });
  // attic trusses (attictruss.js) are the floor: their bottom chord by the truss maker, on the walls the user marked or free
  const T = hU.tie && h.project.building.roof.structure === 'attic_truss' ? rules.framing.house_roof.attic_truss : null;
  let pick = null;
  if (T) {
    const o = { s: T.spacing_mm, d: Number(T.bottom_chord.split('x')[1]) };
    pick = { ...o, res: groups.map((g) => ({ sup: g.sets[0], ...tryBand(g, g.sets[0], o), fits: true })) };
    for (const r of pick.res) if (r.L > T.max_span_mm) b.message('error', `Attic trusses: ${Math.round(r.L)} mm between the bearings is more than the ${T.max_span_mm} mm truss makers recommend; mark a wall along the ridge as load-bearing, or make the house narrower.`, 'roof.attic');
  }
  for (const k of T ? [] : [0, 1]) {
    for (const o of options) {
      const res = groups.map((g) => { const sup = g.sets[Math.min(k, g.sets.length - 1)]; return { sup, ...tryBand(g, sup, o) }; });
      if (res.every((r) => r.ok)) { pick = { ...o, res }; break; }
    }
    if (pick) break;
  }
  const last = options.filter((o) => o.plies === 1).at(-1);
  if (!pick) {
    pick = { ...last, res: groups.map((g) => { const sup = g.sets.at(-1); return { sup, ...tryBand(g, sup, last) }; }) };
    for (const [i, r] of pick.res.entries()) if (!r.ok && r.cant?.some((x) => !x.result.ok) && r.joist.ok) b.message('error', `Floor of the upper storey: no joist up to 45 × ${last.d} c/c ${last.s}, single, doubled or tripled, carries the overhang over wall ${r.cant.find((x) => !x.result.ok).below} (${r.cant.find((x) => !x.result.ok).result.governs}) – make the overhang shorter, or ask the engineer for a beam under it.`, 'strength.floor');
    else if (!r.ok) b.message('error', `Floor of the upper storey: no joist up to 45 × ${last.d} c/c ${last.s} passes over ${Math.round(r.L)} mm${r.fits ? '' : ' (longer than a stock length)'} in band ${i + 1} – put a load-bearing wall under it (a wide open passage in that wall makes its header the glulam beam, up to about 3.6 m) or ask the engineer for a longer beam.`, 'strength.floor');
  }
  if (pick.plies > 1) {
    const single = groups.map((g) => { const sup = g.sets.at(-1); return tryBand(g, sup, last); }), c = single.flatMap((r) => r.cant ?? []).find((x) => !x.result.ok);
    const how = pick.plies > 2 ? 'tripled – three plies' : 'doubled – two plies';
    b.message('warning', `Floor of the upper storey: no single joist up to 45 × ${last.d} c/c ${last.s} carries the overhang${c ? ` over wall ${c.below} (${c.result.governs})` : ''}; the joists are ${how} 45 × ${pick.d} c/c ${pick.s}, screwed together, checked as one member of ${45 * pick.plies} (EN 1995-1-1 6.1, 7.2). The structural engineer confirms them; a shorter overhang needs single joists.`, 'strength.floor');
  }
  const out = groups.map((g, i) => ({ a0: g.a0, a1: g.a1, c0: g.c0, c1: g.c1, over: g.over, sup: pick.res[i].sup, joist: pick.res[i].joist, L: pick.res[i].L, fits: pick.res[i].fits, cant: pick.res[i].cant ?? null, offPlate: offPlates(h, F, { ...g, sup: pick.res[i].sup }, lines) }));
  // the walls that carry the floor are load-bearing from now on (their headers and studs are checked with it)
  const carrying = new Set();
  for (const g of out) for (const c of g.sup.slice(1, -1)) for (const l of lines.filter((x) => Math.abs(x.c - c) < 1 && x.a0 < g.a1 && x.a1 > g.a0)) carrying.add(l.w);
  for (const w of carrying) {
    if (!w.loadBearing) b.message('info', `Interior wall ${w.id} carries the floor of the upper storey (the joists span too far without it): it is load-bearing – its headers and studs are checked with the floor load.`, 'storey.carrying');
    w.loadBearing = true; w.carriesFloor = true;
  }
  // the floor board covers the upper storey only; over the strip of a set-back storey the joists carry the ceiling of the
  // lean-to attic (setback.js), the rims stay on the ground walls
  const fl = { attic: !!T, F, P, groups: out, depth: pick.d, spacing: pick.s, plies: pick.plies ?? 1, z0: h.H, board: C.floor_board, over, setback: hU.setback ?? null, outline: over || hU.setback ? hU.outline : outline, Pout: over ? hU.outline.map(F.ac) : P };
  fl.zTop = fl.z0 + fl.depth + fl.board;
  fl.stairs = stairsOf(h, hU, fl);
  // an overhang over a gable wall: the lookout joists (lookout.js)
  fl.look = prepareLookouts(h, hU, fl);
  if (fl.look) fl.Pout = hU.outline.map(F.ac);
  return fl;
}

/**
 * Beside an exterior wall along the joists: the strip between its load-bearing frame and the top plate of an interior wall
 * that carries the joists, which stops at the inner face of that exterior wall. In a thick wall (a crossed layer and a
 * service layer inside the frame) it is wide enough for a joist that would lie on neither. [from, to] in a at the start and
 * the end of band g, or null.
 */
function offPlates(h, F, g, lines) {
  return [0, 1].map((e) => {
    const edge = e ? g.a1 : g.a0, sg = e ? -1 : 1; let from = -Infinity, to = -Infinity;   // from the edge inwards
    for (const c of g.sup.slice(1, -1)) {
      const along = h.walls.find((w) => { const A = F.ac(w.a), B = F.ac(w.b); return w.exterior && Math.abs(A[0] - edge) < 1 && Math.abs(B[0] - edge) < 1 && Math.min(A[1], B[1]) < c && Math.max(A[1], B[1]) > c; });
      const on = lines.filter((l) => Math.abs(l.c - c) < 1 && l.a0 < g.a1 && l.a1 > g.a0);
      if (!along || !on.length || on.some((l) => l.w.beam)) continue;   // a beam on posts (floorbeam.js) has no plate that stops there
      const starts = on.flatMap(({ w }) => { const [u0, u1] = extent(w, refOf(w)); return [u0, u1].map((u) => (F.ac([w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u])[0] - edge) * sg); });
      from = Math.max(from, refOf(along).q); to = Math.max(to, Math.min(...starts));
    }
    return to > from ? (e ? [edge - to, edge - from] : [edge + from, edge + to]) : null;
  });
}

/**
 * The rectangle of an opening with its two edges across the joists moved in.
 * @param {(p: number[]) => number[]} ac  plan to [along, across] of the floor
 * @param {{x0: number, x1: number, y0: number, y1: number}} s
 * @param {number[]} give  mm at the low and the high side, in the direction across
 */
const shrunk = (ac, s, give) => {
  const o = ac([0, 0])[1], dx = ac([1, 0])[1] - o, dy = ac([0, 1])[1] - o, [u, v] = Math.abs(dx) > 0.5 ? ['x0', 'x1'] : ['y0', 'y1'];
  const [lo, hi] = [Math.min(s[u], s[v]), Math.max(s[u], s[v])], [a, z] = dx + dy > 0 ? give : [give[1], give[0]];
  return { [u]: lo + a, [v]: hi - z };
};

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
  const wallAt = (c) => [...h.walls, ...(h.beams ?? [])].find((w) => !w.exterior && [w.a, w.b].every((p) => Math.abs(fl.F.ac(p)[1] - c) < 1) && Math.min(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) < sa0 + 1 && Math.max(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) > sa1 - 1);
  const faceOf = (w) => (w ? Math.max(...w.layers.map((l) => l.q)) : -Infinity);
  const onWall = [[L0, cs], [L1, ce]].map(([L, c]) => (L < 300 && L <= faceOf(wallAt(c)) + 5 ? wallAt(c) : null));
  const bad = [L0, L1].map((L, i) => L < 300 && !onWall[i]);
  if (bad.some(Boolean)) {
    const i = bad[0] ? 0 : 1, w = wallAt(i ? ce : cs), L = i ? L1 : L0;
    b.message('error', `Stairs opening: ${Math.round(L)} mm to the wall under the joists – keep at least 300 mm for the header and the tail joists${w ? `, or put its edge at the face of wall ${w.id} (${Math.round(faceOf(w))} mm from its centre line)` : ''}, or move it.`, 'storey.stairs');
    return null;
  }
  // an edge in the boards of the wall only (another board on it, chosen later): the opening gives way, the studs stay free
  const give = [L0, L1].map((L, i) => (onWall[i] && !onWall[i].beam && L < faceOf(onWall[i]) - 5 && faceOf(onWall[i]) - L <= 30 ? faceOf(onWall[i]) - L : 0));
  if (give.some(Boolean)) {
    for (const [i, d] of give.entries()) if (d) b.message('info', `Stairs opening: its edge lay ${Math.round(d)} mm inside the boards of wall ${onWall[i].id}; drawn at the face of the wall, so the opening is that much smaller than drawn in the plan.`, 'storey.stairs');
    hU.src = { ...hU.src, stairs: { ...s, ...shrunk(fl.F.ac, s, give) } };
    return stairsOf(h, hU, fl);
  }
  // an edge inside the wall: the stairs and the header would stand in its studs
  for (const [i, w] of onWall.entries()) { const L = [L0, L1][i]; if (w && !w.beam && L < faceOf(w) - 5) { b.message('error', `Stairs opening: its edge lies ${Math.round(faceOf(w) - L)} mm inside wall ${w.id}, where the stairs and the header would stand in the studs; move the opening by that much, to the face of the wall (${Math.round(faceOf(w))} mm from its centre line).`, 'storey.stairs'); return null; } }
  for (const w of onWall.filter(Boolean)) if (w.beam) b.message('info', `Stairs opening: its edge lies beside beam ${w.id}, which carries the joists – no tail joists on that side, a 45 × ${fl.depth} edge header in joist hangers on the trimmers.`, 'storey.stairs');
  else b.message('info', `Stairs opening: its edge lies at the face of wall ${w.id}, which carries the joists – no tail joists on that side, a 45 × ${fl.depth} edge header in joist hangers on the trimmers, the stringer screwed to the wall (practice).`, 'storey.stairs');
  // the free width and the length the headroom asks for (straight stair at the rise/going of the rules)
  if (fl.attic && sa1 - sa0 > rules.framing.house_roof.attic_truss.max_opening_mm) { b.message('error', `Stairs opening: ${Math.round(sa1 - sa0)} mm across the attic trusses – it must lie between two trusses, parallel to them, at most ${rules.framing.house_roof.attic_truss.max_opening_mm} mm wide (a truss is not cut); turn the stairs or choose rafters with the floor as tie.`, 'roof.attic'); return null; }
  const W = Math.min(sa1 - sa0, sc1 - sc0), Lg = Math.max(sa1 - sa0, sc1 - sc0);
  const t = fl.depth + fl.board + 28 + 13, F = flight(fl.zTop, T) ?? { h: T.rise_mm[1], d: T.going_min_mm, run: undefined }, need = (T.headroom_mm + t) / (F.h / F.d) + T.nosing_mm;
  if (W < T.min_width_mm) b.message('warning', `Stairs opening ${Math.round(W)} mm wide: a stair in a dwelling needs a free width of at least ${T.min_width_mm} mm (practice, former BBR 8:232).`, 'storey.stairs');
  if (Lg < need && !['quarter', 'winder', 'half', 'halfwinder'].includes(s.shape)) b.message('warning', `Stairs opening ${Math.round(Lg)} mm long: a straight stair (rise ${F.h.toFixed(0)}, going ${F.d}) needs about ${Math.round(need)} mm for ${T.headroom_mm} mm headroom under the floor edge (BFS 2024:9 2 kap. 25 §); lengthen it or plan a winding stair.`, 'storey.stairs');
  // headers (*växlar*) across the opening carry the tail joists; trimmers along it carry the headers (two point
  // loads, replaced by the uniform load with the same mid-span moment: on the safe side)
  const S = rules.structure, I = S.imposed.floor, common = { S, cat: b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const q = { g: S.dead_loads.floor_intermediate, q: I.q + I.partitions };
  // the stair hangs on the edge it arrives at: each stringer half of the flight over half the width, a point load where
  // the stringer meets the edge. Along the joists the stringers hang on a header, near its ends (shear more than bending);
  // across them on a trimmer, between its headers – so the direction of the stair changes the trimming. Counted on every
  // edge it can arrive at, with the floor's own dead load for the stair
  const span = sa1 - sa0, half = (F.run ?? Lg) / 2, along = sc1 - sc0 >= span;
  const kind = h.project.building.stairs ?? T.kind, ts = kind === 'cut' ? 45 : 56, ex = T.clearance_mm + ts / 2;
  // two flights side by side in the opening (stairs.js splitHalf): only the upper one hangs on the edge, in one half of it,
  // so its inner stringer comes near the middle of the edge
  const split = ['half', 'halfwinder'].includes(s.shape) && W >= 2 * T.min_width_mm + T.half_gap_mm, Wf = split ? (W - T.half_gap_mm) / 2 : W;
  const kN = (g, m2) => (g * m2) / 1e6, Rs = { G: kN(q.g, (Wf / 2) * half), Q: kN(I.q, (Wf / 2) * half) };
  const wh = Math.max(...[L0, L1].filter((L, i) => !onWall[i]), 0) / 2;
  const hp = along ? [22.5 + ex, 22.5 + Wf - ex].map((u) => ({ u, ...Rs })) : [];
  const header = sizeMember({ ...common, candidates: [2, 3].map((n) => struct(fl.depth, n)), L: span + 45, ...(hp.length ? { points: hp } : {}), load: { ...q, width: wh }, limit: S.deflection.joist, bearing: 45, support: 'joist hangers on the trimmers' });
  const nh = header.width / 45, Lt = ce - cs;
  // on a trimmer: the reaction of each header (its tail joists), and the stringers where the stair arrives across the joists
  // (along them: one stringer through each end of the header it hangs on, at the header nearer mid-span)
  const near = Math.abs(L0 - Lt / 2) < Math.abs(Lt - L1 - Lt / 2) ? L0 : Lt - L1;
  // (across them, split: the half of the opening nearer mid-span)
  const u0 = [L0, Lt - L1 - Wf].reduce((p, x) => (Math.abs(x + Wf / 2 - Lt / 2) < Math.abs(p + Wf / 2 - Lt / 2) ? x : p));
  const tp = along ? [{ u: near, ...Rs }] : [u0 + ex, u0 + Wf - ex].map((u) => ({ u, ...Rs }));
  const points = [...[[L0, L0], [Lt - L1, L1]].map(([u, L]) => ({ u, G: kN(q.g, (span / 2) * (L / 2)), Q: kN(q.q, (span / 2) * (L / 2)) })), ...tp];
  const trimmer = sizeMember({ ...common, candidates: [2, 3, 4].map((n) => struct(fl.depth, n)), L: Lt, points, load: { ...q, width: fl.spacing / 2 }, limit: S.deflection.joist, bearing: 45, onto: plateOn(h, fl.F.ac, [cs, ce]), support: 'the top plate' });
  const nt = fl.attic ? 2 : trimmer.width / 45;                  // attic trusses: a doubled truss each side, by the truss maker
  b.strengthResult('beam', 'Stairs opening: headers (växlar)', header, `${nh} × 45 × ${fl.depth} ${header.cls}, span ${Math.round(span)} mm, in joist hangers${!along ? '' : split ? `, the stringers of a stair along the joists hung on it (2 × ${(Rs.G + Rs.Q).toFixed(2)} kN, one of them near mid-span)` : `, the stringers of a stair along the joists hung on it (2 × ${(Rs.G + Rs.Q).toFixed(2)} kN, ${Math.round(ex)} mm from the trimmers)`}`, FLOOR);
  let tails;
  if (fl.attic) {
    // as many tail joists side by side as pass
    const least = Math.ceil((span + 45) / fl.spacing) - 1, size = (n) => sizeMember({ ...common, candidates: [struct(fl.depth)], L: Math.max(L0, L1), load: { ...q, width: (span + 45) / (n + 1) }, limit: S.deflection.joist, bearing: 45, onto: plateOn(h, fl.F.ac, [cs, ce]), support: 'the top plate and joist hangers' });
    tails = [least, least + 1, least + 2].find((n) => size(n).ok) ?? least + 2;
    const tail = size(tails);
    b.strengthResult('beam', 'Stairs opening: tail joists between the attic trusses', tail, `${tails} × 45 × ${fl.depth} ${tail.cls} side by side, span ${Math.round(Math.max(L0, L1))} mm`, FLOOR);
  } else b.strengthResult('beam', 'Stairs opening: trimmers', trimmer, `${nt} × 45 × ${fl.depth} ${trimmer.cls}, span ${Math.round(Lt)} mm, ${along ? 'the headers on it' : `the stringers of a stair across the joists hung on it (2 × ${(Rs.G + Rs.Q).toFixed(2)} kN)`}`, FLOOR);
  return { g, k, cs, ce, sa0, sa1, sc0, sc1, nh, nt, tails, header, trimmer, onWall: onWall.map((w) => w?.id ?? null), stringers: { ...Rs, across: !along, at: along ? hp.map((x) => x.u) : [ex, Wf - ex], span: span + 45 }, length: Lg, width: W, rect: [Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.max(s.x0, s.x1), Math.max(s.y0, s.y1)] };
}

/**
 * Line loads (kN/m) from above on a wall of the lower storey: the floor, the walls of the upper storey on its line
 * and the roof they carry. G permanent, Q variable (snow and imposed floor load together, on the safe side); up: the part
 * of G that stands on the wall of the upper storey; parts: what it is made of, for landings.js.
 */
export function lineLoads(h, hU, fl) {
  const { rules, project, loads } = h, S = rules.structure, I = S.imposed.floor, known = new Map();
  // the drifted snow in the valleys of a roof with wings, by wall
  const drifted = (x) => { if (!known.has(x)) known.set(x, valleyLine(h, x)); return known.get(x); };
  return (w) => {
    // under an overhang (overhang.js) the wall carries the cantilevers: the floor on them and the upper wall at their tips,
    // levered up by (1 + a / L) over the back span (the lift at the far wall is not taken off there: on the safe side)
    // (under a tie roof the rafter feet on the longer joist ends: the same lever, the roof from the outer edge)
    const cant = fl.groups.flatMap((g) => g.cant ?? []).find((x) => x.below === w.id) ?? tieCant(hU, fl, w), k = cant ? 1 + cant.a / cant.L : 1;
    const wf = (floorWidth(fl, w) + (cant ? cant.a * (1 + cant.a / (2 * cant.L)) : 0)) / 1000;
    // under the set-back wall of a smaller upper storey (setback.js) the wall below is in its frame, not on its line
    const sbk = (fl.setback ?? []).find((S) => S.belows.includes(w.id));
    // under the lookouts over a gable (lookout.js): the floor on them over the back span and the overhang, the upper gable
    // wall at their tips levered up by (1 + d / L)
    const look = (fl.look ?? []).find((z) => z.wall === w.id), kl = look ? 1 + look.d / look.L : 1;
    if (look) return lookLoads(h, hU, fl, look, kl);
    const up = cant ? hU.walls.find((x) => x.id === cant.wall) ?? null : sbk ? hU.walls.find((x) => x.id === sbk.upper) ?? null : wallAbove(hU, w);
    // under a tie roof the rafter feet stand on the joist ends over the eaves walls (no wall above them)
    const carrier = up && (up.exterior || up.loadBearing) ? up : hU.tie && w.exterior && !up ? w : null;
    // an interior support of attic trusses: the knee posts and collars bring a part of the roof to it too (estimate)
    const mid = fl.attic && !w.exterior && wf > 0 ? rules.framing.house_roof.attic_truss.roof_on_support * (h.strips[0].c1 - h.strips[0].c0) / 1000 : 0;
    const onWall = carrier ? (k * roofTributary(cant?.edge ?? carrier, h.strips, project.building.roof, rules.framing.roof)) / 1000 : 0, roofW = onWall || mid;
    const over = (up ? (k * S.dead_loads.wall * hU.H) / 1000 : 0) + loads.gRoof * onWall, G = floorDead(h, fl) * wf + over + loads.gRoof * (roofW - onWall);
    // and the lean-to roof in front of it: its low side on the ground eaves wall, its high side through the upper wall
    const lean = leanLoads(h, w);
    // the ceiling joists of a tie roof on the upper storey (ceilingtie.js): an interior wall above that carries them
    const ceil = up && !up.exterior && up.carriesCeiling && hU.lineLoads ? hU.lineLoads(up) : { G: 0, Q: 0 };
    const valley = carrier ? k * drifted(cant?.edge ?? carrier) : 0, Q = (I.q + I.partitions) * wf + loads.snow.s * roofW + lean.Q + ceil.Q + valley;
    return { G: G + lean.G + k * ceil.G, Q, floor: wf > 0, roof: roofW, lean: lean.G, own: roofW - onWall, solar: loads.gSolar * roofW, up: over + (sbk ? lean.G : 0), parts: { wf, onWall, mid, k, cant: !!cant, ceil, valley, carrier: carrier && carrier !== w ? carrier.id : null } };
  };
}


/**
 * The line loads on a gable wall under lookout joists (lookout.js): the floor on them (its reaction over the wall, (d + L)² / 2L),
 * the upper gable wall at their tips and the verge of the roof on it, levered up by k = 1 + d / L (the lift at the doubled
 * joist is not taken off: on the safe side). @param {any} h @param {any} hU @param {any} fl @param {any} z @param {number} k
 */
function lookLoads(h, hU, fl, z, k) {
  const S = h.rules.structure, I = S.imposed.floor, loads = h.loads, wf = ((z.d + z.L) ** 2) / (2 * z.L) / 1000;
  const over = (k * z.P.G * 1000) / fl.spacing;   // the upper gable wall and the verge on it, per lookout → per metre
  const roofW = (k * (h.project.building.roof.overhang ?? 0)) / 1000;
  return { G: floorDead(h, fl) * wf + over, Q: (I.q + I.partitions) * wf + loads.snow.s * roofW, floor: true, roof: roofW, own: 0, up: over };
}

/**
 * An eaves wall of the ground storey under an overhang under a tie roof (overhang.js tieOverhang): { a, L, edge } – the
 * overhang, the span of the joists and the wall moved out to the edge of the roof, or null. @param {any} hU @param {any} fl @param {any} w
 */
function tieCant(hU, fl, w) {
  if (!hU.tie || !fl.over || !w.exterior) return null;
  const F = fl.F, A = F.ac(w.a), B = F.ac(w.b);
  if (Math.abs(A[1] - B[1]) > 1) return null;
  for (const g of fl.groups) for (const side of [0, 1]) {
    const d = (g.over ?? fl.over)[side], c = side ? g.c1 : g.c0, s = side ? 1 : -1;
    if (d > 0 && Math.abs(A[1] - c) < 1) return { a: d, L: g.c1 - g.c0, edge: { ...w, a: F.xy(A[0], c + s * d).slice(0, 2), b: F.xy(B[0], c + s * d).slice(0, 2) } };
  }
  return null;
}
