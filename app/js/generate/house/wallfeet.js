// The fasteners of the bottom plate of every wall, each at its place and counted there: anchor bolts or plugs into a slab,
// screws through a timber floor into the joists or into noggins (kortlingar) between them, and the rim joist of a crawl
// space on its sill with the anchors of that sill. As many as the usual spacing gives, or as the racking calculation asks
// for (stability.js). Shown on the foundation plan and in the wall drawings (layout.wallJoints); after walltops.js.
import { ROLE } from '../../core/roles.js';
import { plateAnchors } from './connections.js';
import { result } from './bracing.js';
import { timberFloor } from './frame.js';
import { noggins, nogginRows } from './walltops.js';
import { screw, worst } from './planks.js';
import { blocking, infill } from './wallblocks.js';
import { EDGE, farthest, inWall, plateClass, present, solids, surroundings, plateForce } from './wallfix.js';
import { norm } from '../../core/geometry.js';

const r2 = (x) => Math.round(x * 100) / 100, T = 45, BESIDE = 600;
const at = (h) => ((h.levels?.length ?? 1) > 1 ? (h.onFloor ? ', upper storey' : ', ground storey') : '');

/** Places along pieces [u0, u1]: at most `max` apart and `end` from the ends of a piece, `n` or more in all, moved off what stands on the plate. */
export function spread(pieces, { max, end, n, min, busy = [] }) {
  const free = (u) => busy.every(([a, c]) => u < a - 35 || u > c + 35), out = [];
  // a stub of plate between two studs without room for a bolt is held by the studs
  const roomy = ([a, c]) => { for (let u = a + 41; u < c - 40; u += 5) if (free(u)) return true; return false; };
  const list = pieces.filter(([a, c]) => c - a > 80 && roomy([a, c])).map(([a, c]) => { const e = Math.min(end, (c - a) / 4), L = c - a - 2 * e; return { a, c, e, L, k: c - a < 400 ? 1 : Math.max(2, Math.ceil(L / max - 1e-9) + 1) }; });
  const gap = (p) => p.L / Math.max(1, p.k), count = () => list.reduce((s, p) => s + p.k, 0);
  while (list.length && count() < n) { const p = list.reduce((x, y) => (gap(y) > gap(x) ? y : x)); if (gap(p) < min) break; p.k++; }
  for (const p of list) for (let i = 0; i < p.k; i++) {
    const u = p.k === 1 ? (p.a + p.c) / 2 : p.a + p.e + (p.L * i) / (p.k - 1), ok = (x) => x > p.a + 40 && x < p.c - 40 && free(x) && out.every((y) => Math.abs(y - x) > Math.min(100, min * 0.6));
    const d = Array.from({ length: 61 }, (_, j) => j * 10).flatMap((x) => [x, -x]).find((x) => ok(u + x));
    if (d != null) out.push(u + d);
  }
  return out.sort((x, y) => x - y);
}

/**
 * The bottom plate on the flat under the straps of the joists that lift (floorstraps.js), between the bolts on either side: a bolt
 * more within 150 mm of a strap where it bends too much. The row goes to h.plateRows.
 * @param {any} h @param {any} w @param {any} s @param {number[]} us the bolts, added to @param {((u: number) => boolean) | null} clear null: plugs, the plate is held by the studs beside it @param {number[][]} stand
 */
function liftedPlate(h, w, s, us, clear, stand) {
  const loads = (h.liftLoads ?? []).filter((/** @type {any} */ x) => x.wall === w.id); if (!loads.length) return;
  const S = h.rules.structure, t = S.timber[plateClass(h, w)], fd = (S.timber.kmod[h.loads.serviceClass][S.wind.duration] * t.f_m_k) / t.gamma_M, W = ((s.q - s.p) * T ** 2) / 6;
  const worstAt = (/** @type {any} */ x) => {
    const piece = s.bottom.find((/** @type {any} */ y) => y.u0 < x.u && y.u1 > x.u), on = (clear ? us : stand.map(([a, c]) => (a + c) / 2).filter((u) => Math.abs(u - x.u) > 30)).filter((u) => piece && u > piece.u0 && u < piece.u1);
    const a = Math.max(...on.filter((u) => u <= x.u)), c = Math.min(...on.filter((u) => u > x.u)), all = loads.filter((/** @type {any} */ y) => y.u > a && y.u < c && piece && y.u > piece.u0 && y.u < piece.u1);
    // between two bolts as a beam, past the last one as a cantilever
    const M = all.reduce((/** @type {number} */ m, /** @type {any} */ y) => m + y.F * (isFinite(a) && isFinite(c) ? ((Math.min(x.u, y.u) - a) * (c - Math.max(x.u, y.u))) / (c - a) : isFinite(a) ? y.u - a : isFinite(c) ? c - y.u : 9999), 0);
    return (1000 * M) / W;
  };
  for (const x of loads) {
    let m = worstAt(x);
    if (m > fd && clear) for (let r = 58; r <= 150 && m > fd; r += 2) for (const u of [x.u + r, x.u - r]) if (m > fd && clear(u) && s.bottom.some((/** @type {any} */ y) => u > y.u0 + 40 && u < y.u1 - 40)) { us.push(u); m = worstAt(x); }
  }
  for (const x of loads) { const m = worstAt(x); (h.plateRows ??= []).push({ check: `bottom plate pulled up between its ${clear ? 'bolts' : 'studs'}, wall ${w.id} at ${Math.round(x.u)} mm`, ref: 'EN 1995-1-1 6.1.6', value: r2(m), limit: r2(fd), u: m / fd, unit: 'N/mm²' }); }
}

/** On a slab: the anchor bolts of a wall that braces the house or stands outside, the plugs of the others. */
function onSlab(h, w, A, s, members) {
  const { b, rules } = h, p = plateAnchors(h, w), bolt = p.item === 'expansion_bolt_120', F = plateForce(h, w, 'foot'), need = Math.max(p.n, bolt ? Math.ceil(F / p.each - 1e-9) : 0, ...(h.feet ?? []).filter((x) => x.wall === w).map((x) => x.n));
  const holds = (h.holdDowns ?? []).filter((x) => x.wall === w.id).flatMap((x) => (x.at ?? []).map((f, i) => [f - (i ? 80 : 0), f + (i ? 0 : 80)]));
  // the angle bracket at the foot of every stud, on either side, where the wind asks for one (studends.js)
  const beside = (h.studEnds ?? []).some((x) => x.wall === w.id && !x.n) ? 72 : 0;
  // and those of the king studs (kingends.js)
  for (const x of h.kingEnds ?? []) if (x.wall === w.id && x.foot.brackets) holds.push([Math.min(x.face, x.face + x.side * 72), Math.max(x.face, x.face + x.side * 72)]);
  const stand = (members.get(w.id)?.ref ?? []).filter((m) => m.z0 < 60 && m.z1 > 100 && m.u1 - m.u0 < 200).map((m) => [m.u0 - beside, m.u1 + beside]);
  const us = spread(s.bottom.map((x) => [x.u0, x.u1]), { max: bolt ? rules.framing.house.anchor_spacing_mm : rules.framing.fixings.interior_plate.spacing_mm, end: 300, n: need, min: bolt ? 150 : 200, busy: [...stand, ...holds] }), v = (s.p + s.q) / 2;
  // beside the openings of a wall with straps against uplift (connections.js): as many bolts as pass that pull into the slab
  const clear = (u) => [...stand, ...holds].every(([a, c]) => u < a - 35 || u > c + 35) && us.every((y) => Math.abs(y - u) >= 100);
  for (const x of (h.upliftStraps ?? []).filter((y) => bolt && y.wall === w.id).flatMap((y) => y.sides)) {
    const o = (h.openings.get(w.id) ?? []).find((y) => y.id === x.opening); if (!o) continue;
    for (const [e, d] of [[o.u0, -1], [o.u1, 1]]) {
      const piece = s.bottom.find((y) => y.u0 < e + d * 60 && y.u1 > e + d * 60), near = (u) => d * (u - e) > 0 && d * (u - e) <= BESIDE; if (!piece) continue;
      for (let r = 60; r <= BESIDE && us.filter(near).length < x.bolts; r += 5) { const u = e + d * r; if (u > piece.u0 + 40 && u < piece.u1 - 40 && clear(u)) us.push(u); }
    }
  }
  // where the joists over it lift the wall (floorstraps.js): a bolt more beside that strap
  const lifted = (h.liftBolts ?? []).filter((y) => bolt && y.wall === w.id), no = lifted.filter((x) => {
    for (let r = 60; r <= 500; r += 5) for (const u of [x.u + r, x.u - r]) if (clear(u) && s.bottom.some((y) => u > y.u0 + 40 && u < y.u1 - 40)) { us.push(u); return false; }
    return true;
  });
  if (no.length) b.message('warning', `Wall ${w.id}: no place for an anchor bolt beside the steel strap at ${no.map((x) => Math.round(x.u)).join(', ')} mm, where the floor above lifts the wall; move an opening away from it.`, 'strength.anchors');
  liftedPlate(h, w, s, us, bolt ? clear : null, stand);
  us.sort((x, y) => x - y);
  for (const u of us) b.hardware({ id: p.item, pos: A.p(u, v, T), n: [0, 0, 1], axis: A.d(1, 0, 0), size: bolt ? [40, 40, 4] : [20, 20, 2], label: bolt ? 'anchor bolt' : 'hammer-in plug', note: bolt ? 'bottom plates of the exterior and the bracing interior walls to the slab, at the places on the foundation plan and the wall drawings' : 'bottom plates of the other interior walls to the slab; mind the pipes of a floor heating' });
  return { kind: bolt ? 'bolt' : 'plug', u: us, need, each: p.each, F, points: us.map((u) => A.p(u, v, 0).slice(0, 2)) };
}

/** On a timber floor: screws ø6 through the plate and the floor boards into the rim joist, the joists or noggins. */
function onFloor(h, w, A, all, s) {
  const { rules } = h, S = rules.structure, An = S.anchors, I = rules.framing.fixings.interior_plate, F = plateForce(h, w, 'foot'), board = timberFloor(h).board, z = -board, dur = S.wind.duration, len = s.bottom.reduce((a, x) => a + x.u1 - x.u0, 0);
  const there = present(h, w, all, ROLE.bottomPlate).filter((x) => x.z < 60), on = s.near.filter((x) => x.kind === 'timber' && Math.abs(x.z1 - z) < 4 && x.z1 - x.z0 > 60), free = [];
  const onPlate = (u, e) => s.bottom.some((p) => u > p.u0 + e && u < p.u1 - e), clear = (u) => onPlate(u, 40) && s.studs.every((y) => y.u1 < u - 14 || y.u0 > u + 14 || y.z0 > 60);
  for (const x of on) {
    // clear of the end of a joist that stops over the wall: 7 d (EN 1995-1-1 table 8.2, predrilled)
    const over = x.u1 - x.u0 <= 200, a = Math.max(x.v0 + (over && x.v0 > s.p + 1 ? 7 * 6 : EDGE), s.p + EDGE), c = Math.min(x.v1 - (over && x.v1 < s.q - 1 ? 7 * 6 : EDGE), s.q - EDGE);
    if (c < a - 0.1) continue;
    if (!over) { for (let u = x.u0 + 60; u <= x.u1 - 60; u += 10) if (clear(u)) free.push({ u, v: w.exterior ? Math.max(a, Math.min(c, s.p + 22.5)) : (a + c) / 2, row: 0, x }); }
    else { const u = [0, 5, -5, 8, -8].map((d) => (x.u0 + x.u1) / 2 + d).find(clear); if (u != null) for (const [i, v] of (c - a > 34 ? [(a + c) / 2 - 17, (a + c) / 2 + 17] : [(a + c) / 2]).entries()) free.push({ u, v, row: i, x }); }
  }
  const each = An.floor_screw_shear, n0 = w.exterior ? 0 : Math.ceil(len / I.spacing_mm) + 1, mine = [], placed = there.map((x) => ({ u: x.u })), ends = [s.bottom[0].u0, s.bottom.at(-1).u1];
  const fits = (c) => mine.every((x) => Math.abs(x.u - c.u) >= 75 || (x.x === c.x && x.v !== c.v && c.x.u1 - c.x.u0 <= 200)) && there.every((x) => Math.abs(x.u - c.u) >= 75);
  while ((there.length + mine.length) * each < F - 1e-6 || there.length + mine.length < n0) {
    const open = free.filter(fits), row = Math.min(...open.map((c) => c.row)), f = farthest(open.filter((c) => c.row === row), placed, ends);
    if (!f) break;
    mine.push(f.x); placed.push({ u: f.x.u });
  }
  for (const c of mine) A.screw([c.u, c.v, T], [0, 0, -1], { through: T + board, receive: 140, penetration: 60, type: 'structural_screw_6', label: w.exterior ? 'bottom plate – rim joist (through the floor)' : 'bottom plate – joist (through the floor)' });
  let cap = (there.length + mine.length) * each, n = there.length + mine.length, nogg = [];
  if (!w.exterior && (cap < F - 1e-6 || !n)) {
    // between two joists: noggins flush with the top of the joists, two screws in each
    nogg = noggins(h, w, A, s, { up: false, z, on, need: Math.max(0, F - cap), count: Math.max(2, Math.ceil((len - 600) / I.spacing_mm) + 1), R: Math.min(each, screw(S, 'structural_screw_5', plateClass(h, w), T, 33, h, dur)), plates: s.bottom });
    for (const g of nogg) { for (const v of g.at) A.screw([g.u, v, T], [0, 0, -1], { through: T + board, receive: T, penetration: 33, type: 'structural_screw_5', label: 'bottom plate – noggin (through the floor)' }); cap += g.R; n += g.at.length; mine.push(...g.at.map(() => ({ u: g.u }))); }
  }
  // over the joint of two joists: blocks between the joists, along the wall
  const blocks = !w.exterior && (cap < F - 1e-6 || !n) ? blocking(h, w, A, s, { z, on, clear, need: Math.max(0, F - cap), count: n0 - n, R: Math.min(each, screw(S, 'structural_screw_5', plateClass(h, w), T, 33, h, dur)) }) : [];
  for (const g of blocks) { for (const [i, u] of g.at.entries()) { A.screw([u, g.m + (i % 2 ? 17 : -17), T], [0, 0, -1], { through: T + board, receive: T, penetration: 33, type: 'structural_screw_5', label: 'bottom plate – block (through the floor)' }); mine.push({ u }); } cap += g.R; n += g.at.length; }
  const between = !w.exterior && (cap < F - 1e-6 || !n) ? infill(h, w, A, s, { z, on, clear, need: Math.max(0, F - cap), count: n0 - n, R: each }) : [];
  for (const g of between) { for (const u of g.at) { A.screw([u, g.m, T], [0, 0, -1], { through: T + board, receive: 95, penetration: 70, type: 'structural_screw_6', label: 'bottom plate – infill (through the floor)' }); mine.push({ u }); } cap += g.R; n += g.at.length; }
  blocks.push(...between);
  return { kind: 'screw', blocks, u: [...there, ...mine].map((x) => x.u), n, cap, F, nogg, need: n0, rows: nogginRows(h, w, nogg, Math.max(0, F - (cap - nogg.reduce((a, x) => a + x.R, 0))), 'under') };
}

/** Over a crawl space: the rim joist on its sill (toe screws ø5), closer where the wall above slides on it, and the anchors of the sill. */
function onSill(h, w, A, all, need) {
  const { b, rules } = h, S = rules.structure, F = plateForce(h, w, 'foot'), C = rules.framing.house.crawl, sp = rules.framing.house.anchor_spacing_mm, zU = h.foundation.zSill + Number(C.sill.split('x')[0]);
  const local = (role, re) => all.filter((x) => x.d.role === role && re.test(x.d.element ?? '')).map((x) => inWall(w, h.z ?? 0, x)).filter((x) => x.v0 > -30 && x.v0 < 30 && x.u1 - x.u0 > 200), rims = local(ROLE.rimJoist, /^crawl\/rim/), sills = local(ROLE.sillPlate, /^crawl\/sill/);
  const have = b.fixings.filter((f) => f.label === 'rim joist – sill (toe screws)').map((f) => { const p = [f.pos[0] - w.a[0], f.pos[1] - w.a[1]]; return { u: p[0] * w.u[0] + p[1] * w.u[1], v: p[0] * w.v[0] + p[1] * w.v[1], along: f.dir[0] * w.u[0] + f.dir[1] * w.u[1] }; }).filter((x) => Math.abs(x.along) < 0.1 && x.v > 0 && x.v < 90 && x.u > 0 && x.u < w.len);
  const R = screw(S, 'structural_screw_5', plateClass(h, w), 41, 38, h, S.wind.duration), free = [], placed = [...have];
  for (const x of rims) for (let u = Math.max(100, x.u0 + 60); u <= Math.min(w.len - 100, x.u1 - 60); u += 10) free.push({ u, v: x.v1 });
  while (placed.length * R < F - 1e-6) {
    const f = farthest(free.filter((c) => placed.every((x) => Math.abs(x.u - c.u) >= 60)), placed, [0, w.len]);
    if (!f) break;
    placed.push(f.x);
    b.screw({ pos: A.p(f.x.u, f.x.v, zU + 40), dir: norm(A.d(0, -0.25, -0.97)), through: 41, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'rim joist – sill (toe screws)' });
  }
  // the anchors of the sill: clear of the joists that stand on it
  const joists = all.filter((x) => x.d.role === ROLE.joist && x.d.element?.startsWith('crawl/')).map((x) => inWall(w, h.z ?? 0, x)).filter((x) => x.v0 < 145 && x.v1 > 45 && x.u1 - x.u0 < 100).map((x) => [x.u0, x.u1]);
  const v = Math.max(...sills.map((x) => x.v1), 145) - 50, us = spread(sills.map((x) => [Math.max(0, x.u0), Math.min(w.len, x.u1)]), { max: sp, end: 300, n: need, min: 150, busy: joists });
  for (const u of us) b.hardware({ id: 'chemical_anchor', pos: A.p(u, v, zU), n: [0, 0, 1], axis: A.d(1, 0, 0), size: [40, 40, 4], label: 'sill anchor', note: 'the sill to the foundation wall, at the places on the wall drawings' });
  return { rim: placed.map((x) => x.u), sill: us, R, F, row: { check: `rim joist on the sill under wall ${w.id}: ${placed.length} toe screws ø5`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: r2(F), limit: r2(placed.length * R), u: placed.length ? F / (placed.length * R) : 9, unit: 'kN' } };
}

/** The feet of all walls. @param {any} h ground storey @param {Record<string, any>} axesOf per wall @param {Map<string, any>} members per wall */
export function wallFeet(h, axesOf, members) {
  const { b, rules } = h; const all = solids(b);
  for (const lv of h.levels ?? [h]) {
    lv.footing = [];
    const floor = timberFloor(lv), rims = [];
    // the sill anchors of a direction (connections.js sillAnchors): what each wall needs, and together what the whole wind needs
    const crawl = lv === h && h.foundation?.kind === 'crawl', sills = (w) => { const dir = Math.abs(w.u[0]) >= 0.5 ? 'x' : 'y', N = h.sillNeed?.[dir], own = N?.walls[w.id] ?? Math.ceil(w.len / rules.framing.house.anchor_spacing_mm) + 1, sum = Object.values(N?.walls ?? {}).reduce((a, x) => a + x, 0); return N && N.n > sum ? Math.ceil((own * N.n) / sum - 1e-9) : own; };
    for (const w of lv.walls.filter((x) => !x.cheek && axesOf[x.id])) {
      const A = axesOf[w.id], s = surroundings(lv, w, all);
      if (!s?.bottom.length) continue;
      const r = floor ? onFloor(lv, w, A, all, s) : onSlab(lv, w, A, s, members);
      if (r.nogg?.length || r.blocks?.length) solids(b, all);
      if (crawl && w.exterior) { const x = onSill(lv, w, A, all, sills(w)); r.rim = x.rim; r.sill = x.sill; rims.push(x.row); }
      lv.footing.push({ ...r, w });
    }
    if (lv.plateRows?.length) result(b, 'anchor', 'Bottom plates under the joists that lift', 'the plate on the flat under the steel straps of the walls below', [worst(lv.plateRows)], 'an anchor bolt closer to the strap – ask the engineer.', 'strength.anchors');
    // a wall whose studs leave no room for all its bolts
    const short = worst(lv.footing.filter((x) => x.kind === 'bolt' && x.u.length < x.need && x.F > 0).map((x) => ({ check: `wall ${x.w.id}: ${x.u.length} anchor bolts have a place between the studs`, ref: 'EN 1995-1-1 8, product data', value: r2(x.F), limit: r2(x.u.length * x.each), u: x.u.length ? x.F / (x.u.length * x.each) : 9, unit: 'kN' })));
    const bolted = worst(lv.footing.filter((x) => x.kind === 'bolt' && x.w.exterior && x.F > 0).map((x) => ({ check: `bottom plate of wall ${x.w.id}: ${x.u.length} anchor bolts, the force along the wall and the wind square to it together`, ref: 'EN 1995-1-1 8, product data', value: r2(x.F), limit: r2(x.u.length * x.each), u: x.u.length ? x.F / (x.u.length * x.each) : 9, unit: 'kN' })));
    if (bolted && bolted.u <= 1) result(b, 'anchor', `Feet of the outer walls on the concrete${at(lv)}`, 'anchor bolts through the bottom plates', [bolted], 'more closed wall along that direction, so each wall takes less – ask the engineer.', 'strength.anchors');
    if (short && short.u > 1) result(b, 'anchor', `Anchor bolts between the studs${at(lv)}`, 'bolts in the bottom plates', [short], 'more closed wall along that direction, so each wall takes less – ask the engineer.', 'strength.anchors');
    const loaded = lv.footing.filter((x) => x.kind === 'screw' && x.F > 0), rows = [worst(rims.filter((x) => x.value > 0)), worst(loaded.map((x) => ({ check: `bottom plate of wall ${x.w.id} on the floor: ${x.n} screws ø6`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: r2(x.F), limit: r2(x.cap), u: x.cap > 0 ? x.F / x.cap : 9, unit: 'kN' }))), worst(loaded.flatMap((x) => x.rows.filter((y) => y.unit === 'kN'))), worst(loaded.flatMap((x) => x.rows.filter((y) => y.unit !== 'kN')))].filter(Boolean);
    if (rows.length) result(b, 'joint', `Feet of the walls on the timber floor${at(lv)}`, 'screws through the floor into the rim joists, the joists or noggins', rows, 'more closed wall along that direction, so each wall takes less – ask the engineer.', 'strength.racking');
  }
  if (h.foundation?.anchors) h.foundation.anchors = h.footing.filter((x) => x.points).flatMap((x) => x.points.map((p, i) => ({ at: p, wall: x.w.id, u: x.u[i], kind: x.kind })));
  if (h.foundation && !h.foundation.anchors) h.foundation.anchors = [];
}

/** Per wall what the drawings show: the fasteners of its plates and the noggins over it (u along the wall). */
export function wallJoints(h) {
  const out = {}, walls = new Map((h.levels ?? [h]).flatMap((lv) => lv.walls.map((w) => [w.id, w])));
  // the straps past the floor, on the sheet of both walls they join
  const past = (h.levels ?? []).flatMap((lv) => (lv.onFloor ? lv.holdDowns ?? [] : []).flatMap((x) => (x.straps ?? []).filter((y) => y && !y.rod).map((y) => ({ x, y, lv }))));
  for (const lv of h.levels ?? [h]) {
    for (const x of lv.footing ?? []) out[x.w.id] = { foot: { kind: x.kind, u: x.u }, ...(x.rim ? { rim: x.rim, sill: x.sill } : {}), ...(x.nogg?.length || x.blocks?.length ? { footNoggins: [...x.nogg, ...x.blocks].map((g) => g.u) } : {}) };
    for (const x of lv.strapped ?? []) out[x.wall] = { ...out[x.wall], straps: x.u };
    for (const x of lv.tops ?? []) out[x.w.id] = { ...out[x.w.id], top: { u: x.u, rim: x.floor }, ...(x.nogg.length || x.blocks?.length ? { topNoggins: [...x.nogg, ...(x.blocks ?? [])].map((g) => g.u) } : {}) };
  }
  for (const { x, y, lv } of past) {
    const w = walls.get(x.wall), v = walls.get(y.wall);
    if (!v) { if (out[x.wall]) (out[x.wall].floorStraps ??= []).push({ u: y.u, n: y.n, up: true, reach: y.z1 - lv.z }); continue; }
    const p = [0, 1].map((k) => w.a[k] + w.u[k] * y.to), u = (p[0] - v.a[0]) * v.u[0] + (p[1] - v.a[1]) * v.u[1];
    for (const [id, s] of [[x.wall, { u: y.u, n: y.n, up: true, reach: y.z1 - lv.z }], [y.wall, { u, n: y.n, up: false, reach: h.H - y.z0 }]]) if (out[id]) (out[id].floorStraps ??= []).push(s);
  }
  return out;
}

/** The steps for the joints of the walls: under the lowest timber floor, at the floor between the storeys, and at the top before the ceilings. @param {any} b @param {any} h @param {'ground' | 'floor' | 'top'} where */
export function jointSteps(b, h, where) {
  const up = (h.levels ?? []).find((lv) => lv.onFloor), top = up ?? h, noggin = (l) => l?.some((x) => x.nogg?.length || x.blocks?.length);
  if (where === 'ground') {
    if (timberFloor(h) && noggin(h.footing)) b.step(h.cellar ? 'cellar_noggins' : 'crawl_noggins', 'Noggins under the walls on the floor, when the joists lie and before the floor chipboard: noggins (kortlingar) 45 × 95 on the flat between the joists under the walls that stand between them, an angle bracket at each end, at the places in the wall drawings (sheets K); the bottom plates are screwed into them later.');
    return;
  }
  if (where === 'floor') {
    if (!up) return;
    const straps = up?.holdDowns?.some((x) => x.straps?.some((y) => y?.wall)), tied = up?.floorTies?.length;
    b.step('joint_floor', `Joints at the intermediate floor, by the wall drawings (sheets K) and the floor framing plan: the rim joists and the joists toe-screwed to the top plates, closer in the walls that take much wind${noggin(h.tops) || noggin(up?.footing) ? '; noggins (kortlingar) 45 × 95 on the flat between the joists over and under the interior walls that run along them, an angle bracket at each end, before the floor boards' : ''}; the bottom plates of the upper walls screwed through the floor into the rim joist, a joist or a noggin, never into the boards alone${straps ? '; the steel straps (hålband) from the end studs of the braced panels past the floor onto the studs below, every nail as drawn, before the wind barrier and the plasterboard go over them' : ''}${tied ? '; under the ends of the braced panels that have no stud under them, before the floor boards: blocks upright between the joists, or a piece of joist on the face of the joist, angle brackets in their upright corners and at the supports of those joists, as drawn, every one with connector screws 5 × 40 (ankarskruv), not with nails; before the joists lie, the top plates under those supports strapped over the studs (hålband) to the bottom plate, and over a wide opening screwed down into the header; then the hold-down on its rod M12 through floor and block, or the strap through a slot in the floor boards onto the block' : ''}.`);
    return;
  }
  b.step('joint_tops', `Joints at the tops of the walls, before the ceilings and the loft insulation, by the wall drawings (sheets K) and the roof framing plan: the trusses, rafters or joists screwed to the top plates of the exterior walls, the gables too: that joint takes the wind into the walls${noggin(top.tops) ? '; noggins (kortlingar) 45 × 95 on the flat between them over the interior walls that run along them, an angle bracket at each end, two screws in the top plate' : ''}.`);
}
