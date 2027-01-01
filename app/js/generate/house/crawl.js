// Crawl space (*krypgrund*) under a timber floor (docs/foundation.md): a foundation wall of lightweight concrete blocks
// on a strip footing around the outline, a sill on sill seal anchored to it, rim joists, floor joists across the
// short side of the plan sized by calculation (bending, shear, bearing, deflection and the 8 Hz of EN 1995-1-1 7.3.3
// for a floor), and where one span is too long glulam beams (*bärlinor*) on concrete piers, also by calculation.
// The floor: chipboard on the joists, mineral wool between them, a wind barrier board under them. The ground is
// covered with a moisture barrier and EPS; foundation vents in the walls. Top of the floor is z = 0.
import { sizeMember } from '../../structure/members.js';
import { lineLoad } from '../../structure/loads.js';
import { spacedPositions, struct } from '../common.js';
import { rectangles, roofLine } from './slab.js';
import { crawlGround } from './groundwork.js';
import { GROUND, pierHeight, pierPad, piers } from './piers.js';
import { innerWall, toeScrew, wantsWall } from './crawlinner.js';
import { addPack, packs, wallsAlong } from './crawlwalls.js';
import { floorBoardOf } from './heatedfloors.js';
import { norm } from '../../core/geometry.js';
import { beamOverPiers, footIn, footing, together, pockets } from './crawlload.js';
import { addBlocks, clearOfBlocks, planBlocks } from './crawlblocks.js';
import { joistWeight } from './loadpath.js';
import { ROLE } from '../../core/roles.js';
import { allSteps, crawlOnSlope, groundNear } from './slope.js';
import { groundBy, nearestOn } from '../../core/ground.js';
import { insidePoly } from '../../core/furnishplan.js';
import { wetDepth } from './wetfloor.js';


/** Joists run along c; a is the direction they are spaced in. Joists span the short side of the bounding box. */
export function crawlFrame(outline) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const alongY = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  return alongY
    ? { alongY, ac: (p) => [p[0], p[1]], xy: (a, c, z) => [a, c, z] }
    : { alongY, ac: (p) => [p[1], p[0]], xy: (a, c, z) => [c, a, z] };
}

/** Pieces of the plan between the a-coordinates of its corners, each with its c-interval: { a0, a1, c0, c1 }. */
export function bands(P) {
  const as = [...new Set(P.map((p) => Math.round(p[0])))].sort((x, y) => x - y), out = [];
  for (let i = 0; i + 1 < as.length; i++) {
    const am = (as[i] + as[i + 1]) / 2, cs = [];
    for (let k = 0; k < P.length; k++) {
      const p = P[k], q = P[(k + 1) % P.length];
      if (Math.abs(p[1] - q[1]) < 1 && Math.min(p[0], q[0]) < am && Math.max(p[0], q[0]) > am) cs.push(p[1]);
    }
    cs.sort((x, y) => x - y);
    for (let j = 0; j + 1 < cs.length; j += 2) {
      const last = out.find((g) => Math.abs(g.a1 - as[i]) < 1 && Math.abs(g.c0 - cs[j]) < 1 && Math.abs(g.c1 - cs[j + 1]) < 1);
      if (last) last.a1 = as[i + 1]; else out.push({ a0: as[i], a1: as[i + 1], c0: cs[j], c1: cs[j + 1] });
    }
  }
  return out;
}

/** Is there an edge of the outline at a (along c) that covers c? Then a beam or joist ends on the foundation wall. */
const wallAt = (P, a, c) => P.some((p, k) => { const q = P[(k + 1) % P.length]; return Math.abs(p[0] - a) < 1 && Math.abs(q[0] - a) < 1 && Math.min(p[1], q[1]) - 1 < c && Math.max(p[1], q[1]) + 1 > c; });

/** Does an edge of the outline at a overlap c0..c1? */
export const wallAlong = (P, a, c0, c1) => P.some((p, k) => { const q = P[(k + 1) % P.length]; return Math.abs(p[0] - a) < 1 && Math.abs(q[0] - a) < 1 && Math.min(p[1], q[1]) < c1 - 1 && Math.max(p[1], q[1]) > c0 + 1; });

/**
 * Joists and beams of one band by calculation. The load-bearing interior walls across the band (lines) are fixed
 * beam lines: each piece between them (and the foundation walls) gets the fewest bays whose joists pass and fit in a
 * stock length; every inner line a glulam beam on piers, under a wall with the wall's line load on it.
 * @param {{ c: number, id: string, G: number, Q: number, posts: number[], foot?: any }[]} lines
 */
function sizeBand(h, g, lines = [], P = []) {
  const { b, rules, loads } = h, S = rules.structure, C = rules.framing.house.crawl, I = S.imposed.floor, cat = b.cat;
  const common = { S, cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, duration: I.duration, psi2: I.psi2 };
  const load = (width, extra = {}) => ({ g: S.dead_loads.floor, q: I.q + I.partitions, width, ...extra });
  const fixed = [g.c0, ...lines.map((l) => l.c).filter((c) => c > g.c0 + 300 && c < g.c1 - 300).sort((x, y) => x - y), g.c1];
  const pieces = [];
  for (let i = 0; i + 1 < fixed.length; i++) {
    const span = fixed[i + 1] - fixed[i];
    let pick = null;
    for (let n = 1; n <= 6 && !pick; n++) {
      const L = span / n;
      for (const d of C.joist_depths) {
        const j = sizeMember({ ...common, candidates: [struct(d)], L, load: load(C.joist_spacing_mm), limit: S.deflection.joist, bearing: 45, support: n > 1 || fixed.length > 2 ? (wantsWall(h) ? 'the inner foundation wall' : 'the beam') : 'the sill' });
        const vib = vibration(S, d, j.cls, L, C.joist_spacing_mm, cat.density('structural'));
        j.result.checks.push(...vib);
        const fits = L + 90 <= cat.maxLengthOf('structural', `45x${d}`);
        if (j.ok && vib.every((x) => x.u <= 1) && fits) { pick = { n, L, joist: j, depth: d }; break; }
      }
    }
    if (!pick) return { error: `no joist up to 45 × ${C.joist_depths.at(-1)} passes over ${Math.round(span)} mm in up to 6 bays` };
    pieces.push({ c0: fixed[i], ...pick });
  }
  const sup = [g.c0, ...pieces.flatMap((p) => Array.from({ length: p.n }, (_, k) => p.c0 + (k + 1) * p.L))];
  const worst = pieces.reduce((x, p) => (p.depth > x.depth || (p.depth === x.depth && p.L > x.L) ? p : x));
  const out = { n: sup.length - 1, L: worst.L, joist: worst.joist, depth: Math.max(...pieces.map((p) => p.depth)), sup, lines: [] };
  if (out.n === 1) return out;
  // beams: glulam on piers, the widest pier spacing at which a beam passes; under a wall with its line load
  const joists = joistWeight(cat, out.depth, C.joist_spacing_mm);   // their own weight comes on the beams too
  const glulam = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([w]) => w <= C.beam_widths_max).sort((p, q) => p[0] * p[1] - q[0] * q[1])
    .map(([w, d]) => ({ kind: 'glulam', width: w, depth: d, section: `${w}x${d}`, groups: ['glulam'], cls: cat.glulamClass() }));
  const low = Math.min(...glulam.map((x) => x.depth));
  for (const [k, c] of sup.slice(1, -1).entries()) {
    const width = (sup[k + 2] - sup[k]) / 2, wall = lines.find((l) => Math.abs(l.c - c) < 1);
    // the user's other choice: a wall of blocks under the line (crawlinner.js)
    if (wantsWall(h)) { out.lines.push({ c, inner: true, wall, load: lineLoad(S, { ...load(width, { g: S.dead_loads.floor + joists }), gLine: wall?.G ?? 0, qLine: wall?.Q ?? 0, safetyClass: loads.safetyClass }) }); continue; }
    // every load of the wall at its place, on the piers as they come to stand (crawlload.js); first with piers at a regular
    // spacing and under the posts, then with one under the heaviest studs beside its openings too
    let found = null;
    const floor = load(width, { g: S.dead_loads.floor + joists }), q = lineLoad(S, { ...floor, safetyClass: loads.safetyClass }).uls;
    const ways = wall?.posts.length ? [[C.post_bearing_mm, []], [C.post_bearing_mm, heavyPlaces(wall.foot)]] : [[150, []], ...(wall ? [[150, heavyPlaces(wall.foot)]] : []), [C.post_bearing_mm, []]];
    for (const [bearing, more] of ways) for (const sp of found ? [] : C.pier_spacings_mm) {
      const line = pierLine(P, g, c, C, [...(wall?.posts ?? []), ...more], sp), own = beamOverPiers(h, { ...line, at: line.inner, q, foot: wall?.foot, near: low + bearing / 2 }), all = lineLoad(S, { ...floor, gLine: wall?.G ?? 0, qLine: wall?.Q ?? 0, safetyClass: loads.safetyClass }).uls, L = sp / 1000;
      // a beam that runs over a pier, at least two equal spans: R = 1.25 q L, V = 0.625 q L
      const beam = sizeMember({ ...common, candidates: glulam, L: sp, load: { ...floor, ...(wall ? { gLine: wall.G, qLine: wall.Q } : {}) }, limit: S.deflection.joist, bearing, support: 'the pier', moment: Math.max(0.125, own.M / (all * L * L)), shear: Math.max(0.625, own.V / (all * L)), reaction: Math.max(1.25, Math.max(0, ...own.R) / (all * L)) });
      if (beam?.ok && line.inner.every((a) => pierPad(h, onPier(a, beam, sp, wall, own.R[line.inner.indexOf(a)])).ok)) { found = { c, beam, pierSpacing: sp, wall, more, bearing, floorUls: q }; break; }
    }
    if (!found) return { ...out, error: `no glulam beam up to ${C.beam_widths_max} wide passes between piers ${C.pier_spacings_mm.at(-1)} mm apart${wall ? ` under wall ${wall.id}` : ''}` };
    out.lines.push(found);
  }
  return out;
}

/** What comes on the pier at a (kN, design): an inner support of the beam (1.25 q L) with the post over it, at least the reaction R of the beam with its loads at their places. */
const onPier = (a, beam, spacing, wall, R = 0) => Math.max((1.25 * beam.load.uls * spacing) / 1000 + ((wall?.posts ?? []).some((p) => Math.abs(p - a) < 1) ? wall.postLoad : 0), R);

/** The heaviest groups of studs of a wall that are no posts: where a pier right under them helps the beam most. */
function heavyPlaces(foot) {
  const all = [];
  for (const p of foot.points.filter((x) => !x.post)) { const o = all.find((x) => Math.abs(x.u - p.u) < 200); if (o) { o.P += p.G + p.Q; o.n++; o.u += (p.u - o.u) / o.n; } else all.push({ u: p.u, P: p.G + p.Q, n: 1 }); }
  const most = Math.max(0, ...all.map((x) => x.P)); return all.filter((x) => x.P > most / 2 && x.P > 8).map((x) => Math.round(x.u));
}

/** The piers under a beam line of a band: its ends (b0, b1: in a pocket of the foundation wall) and the piers between them, one under every post. */
function pierLine(P, g, c, C, under, pierSpacing) {
  const sill = Number(C.sill.split('x')[1]), b0 = wallAt(P, g.a0, c), b1 = wallAt(P, g.a1, c), a0 = g.a0 + (b0 ? sill : 0), a1 = g.a1 - (b1 ? sill : 0);
  const posts = [...new Set(under)].filter((a) => a > a0 + 100 && a < a1 - 100);
  const spaced = spacedPositions(a0 + (b0 ? 0 : 150), a1 - (b1 ? 0 : 150), 0, pierSpacing).filter((a) => (!b0 || a > a0 + 100) && (!b1 || a < a1 - 100));
  // a regular pier goes where the ones under posts and packs beside it keep the beam within its span
  let inner = [...spaced.filter((a) => posts.every((p) => Math.abs(p - a) > 300)), ...posts].sort((x, y) => x - y);
  for (const a of posts.length ? spaced : []) { const rest = inner.filter((x) => x !== a), line = [a0, ...rest, a1]; if (rest.length < inner.length && line.slice(1).every((x, i) => x - line[i] <= pierSpacing + 1)) inner = rest; }
  return { a0, a1, b0, b1, posts, inner };
}

/**
 * Fundamental frequency of a floor of simply supported joists (EN 1995-1-1 eq. 7.5): f1 = π / (2 L²) · √(EI / m),
 * EI per metre of width, m the mass of the permanent load g (kN/m²) per m² (the joists included).
 */
export function frequency(S, depth, cls, L, spacing, density, g = S.dead_loads.floor) {
  const E = S.timber[cls].E_0_mean * 1e6, I = (0.045 * (depth / 1000) ** 3) / 12 / (spacing / 1000);
  const m = (g * 1000) / 9.81 + (0.045 * depth / 1000 * density) / (spacing / 1000);
  return (Math.PI / (2 * (L / 1000) ** 2)) * Math.sqrt((E * I) / m);
}

/** Deflection (mm) of a joist under a 1 kN point load at midspan, shared with its neighbours (rules/structure.yaml, imposed.point). */
export function pointDeflection(S, depth, L, spacing, E, sheet = S.imposed.point) {
  const EI = (E * 45 * depth ** 3) / 12, across = (sheet.sheet_E * sheet.sheet_t ** 3) / 12, beta = (EI / spacing / across) * (spacing / L) ** 4;
  const kappa = beta <= 0.3 ? 0.4 + 2.9 * beta - 4.7 * beta * beta : Math.min(1, 0.8 + 0.2 * beta);
  return (kappa * 1000 * L ** 3) / (48 * EI);
}

/** The vibration checks of a floor of joists: 8 Hz and 1.5 mm under 1 kN. @returns {any[]} checks for the result of the joist */
export function vibration(S, depth, cls, L, spacing, density, g = S.dead_loads.floor) {
  const f = frequency(S, depth, cls, L, spacing, density, g), w = pointDeflection(S, depth, L, spacing, S.timber[cls].E_0_mean), f0 = S.imposed.min_frequency_hz, w0 = S.imposed.point.limit_mm;
  return [{ check: 'floor vibration: fundamental frequency', ref: 'EN 1995-1-1 7.3.3', value: f, limit: f0, u: f0 / f, unit: 'Hz' },
    { check: 'floor vibration: deflection under 1 kN', ref: 'EN 1995-1-1 7.3.3 (7.3), Svenskt Trä', value: w, limit: w0, u: w / w0, unit: 'mm' }];
}

/**
 * The timber floor over a crawl space or a basement (basement.js, h.cellar): its bands with their joists, beams and packs, one
 * joist depth, and the levels of the sill. Sizes only, nothing is drawn yet. @param {any} h house context
 */
export function timberFloor(h) {
  const { b, outline, rules } = h, C = rules.framing.house.crawl;
  const F = crawlFrame(outline), P = outline.map(F.ac);
  // load-bearing interior walls across the joists: a beam line on piers under each (the joists bear on it)
  const S = rules.structure, along = wallsAlong(h, F), lines = h.walls.filter((w) => !w.exterior && w.loadBearing).map((w) => {
    const A = F.ac(w.a), B = F.ac(w.b), line = h.lineLoads?.(w) ?? roofLine(h, w);
    if (Math.abs(A[1] - B[1]) > 1) return null;      // along the joists: a pack of joists under it (crawlwalls.js)
    const standing = (w.posts ?? []).filter((p) => !p.header), posts = standing.map((p) => F.ac([w.a[0] + w.u[0] * p.u, w.a[1] + w.u[1] * p.u])[0]);
    return { id: w.id, c: A[1], a0: Math.min(A[0], B[0]), a1: Math.max(A[0], B[0]), G: line.G + (S.dead_loads.wall * h.H) / 1000, Q: line.Q, posts, postLoad: Math.max(0, ...standing.map((p) => p.N ?? 0)), foot: footIn(h, F, w) };
  }).filter(Boolean);
  // walls on one line share a beam; a wall over a part of the band gets a beam over the whole band, with its load all along
  const walls = lines.reduce((/** @type {any[]} */ out, l) => { const o = out.find((x) => Math.abs(x.c - l.c) < 1); if (!o) return [...out, { ...l, ids: [l.id], spans: [[l.a0, l.a1]] }]; Object.assign(o, { id: `${o.id} + ${l.id}`, G: Math.max(o.G, l.G), Q: Math.max(o.Q, l.Q), posts: [...o.posts, ...l.posts], postLoad: Math.max(o.postLoad, l.postLoad), foot: together([o.foot, l.foot]) }); o.ids.push(l.id); o.spans.push([l.a0, l.a1]); return out; }, []);
  const groups = bands(P).map((g) => ({ ...g, ...sizeBand(h, g, walls.filter((l) => l.spans.some(([a0, a1]) => Math.min(a1, g.a1) - Math.max(a0, g.a0) > 100)), P) }));
  for (const l of walls) if (!groups.some((g) => g.lines?.some((x) => x.wall === l))) b.message('warning', h.cellar ? `Basement: load-bearing wall ${l.id} stands too near a basement wall for a beam line of its own – ask the engineer (a doubled rim joist, or move the wall).` : `Crawl space: load-bearing wall ${l.id} stands too near a foundation wall for a beam line of its own – ask the engineer (a doubled rim joist, or move the wall).`, 'crawl.wallPart');
  for (const g of groups) if (g.error) b.message('error', h.cellar ? `Basement, the floor over it: ${g.error} – add a load-bearing line or ask the engineer.` : `Crawl space: ${g.error} – add a load-bearing line or ask the engineer.`, 'strength.floor');
  // one joist depth for the whole floor (the deepest any band needs), so the floor is flat on one sill level
  // under a tiled wet room the depth GVK 5.1.1 gives for the span (wetfloor.js), when the table has one
  const hj = Math.max(...groups.map((g) => g.depth ?? C.joist_depths.at(-1)), wetDepth(h, C, groups));
  for (const g of groups) if (g.depth && g.depth < hj) { g.needed = g.depth; g.depth = hj; }
  const reactions = packs(h, groups, along, hj, (g) => [g.a0 + (wallAlong(P, g.a0, g.c0, g.c1) ? 45 : 0), g.a1 - (wallAlong(P, g.a1, g.c0, g.c1) ? 45 : 0)]);
  for (const g of groups) if (!g.error) planBlocks(h, F, g, hj);
  const zJ = -C.floor_board, zU = zJ - hj, zS = zU - Number(C.sill.split('x')[0]);
  const A = h.area / 1e6, Pm = outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => outline[(i + 1) % outline.length][k] - p[k])), 0) / 1000;
  return { F, P, groups, hj, reactions, zJ, zU, zS, zG: -C.floor_above_ground_mm, A, Pm, sill: Number(C.sill.split('x')[1]) };
}

/** What the drawings, the checks of the loads and the physics read of that floor (layout.slab). @param {any} h @param {any} T timberFloor() */
export const floorInfo = (h, { F, groups, hj, zS, zG, A, Pm, sill }) => ({ kind: 'crawl', grooved: floorBoardOf(h, 0) !== 'floor_chipboard_22', zSill: zS, area: A, perimeter: Pm, joistDepth: hj, zGround: zG, groups: groups.map((g) => ({ a0: g.a0, a1: g.a1, c0: g.c0, c1: g.c1, n: g.n, depth: g.depth, walls: (g.lines ?? []).filter((x) => x.wall).flatMap((x) => x.wall.ids), packs: (g.packs ?? []).map((p) => ({ wall: p.wall.id, a0: p.a0, a1: p.a1, n: p.n, piers: p.piers })) })), sill, frame: F.alongY ? 'y' : 'x' });

/** @param {any} h house context */
export function crawlSpace(h) {
  const { b, outline, rules } = h, C = rules.framing.house.crawl;
  if (outline.length < 4) return;
  const T = timberFloor(h), { F, P, groups, hj, reactions, zJ, zU, zS, zG, A, Pm } = T;
  const courses = Math.ceil((zS - (zG - C.footing_below_ground_mm)) / (C.block.height + 10)), zF = zS - courses * (C.block.height + 10);
  b.begin('Crawl space', 'foundation wall, sill, floor joists and beams, floor');
  // on a sloping plot the footing goes down in steps of whole courses (slope.js); on a level one it is one piece a side
  const steps = allSteps(h, { zF, course: C.block.height + 10, below: C.footing_below_ground_mm });
  perimeter(h, F, P, { zS, zU, steps, hj });
  const inner = /** @type {any[]} */ ([]);
  for (const g of groups) if (!g.error) band(h, F, P, g, { zJ, zU, zS, zF, zG, inner });
  if (wantsWall(h) && !inner.length) b.message('info', 'Crawl space: the joists span from foundation wall to foundation wall, so no wall in the middle is needed.', 'crawl.innerNone');
  layers(h, F, { zJ, zU, zG, hj, A });
  // on a slope: spread through the lowest wall, weighing as the highest
  const low = Math.min(...steps.flatMap((e) => e.pieces.map((p) => p.zF))), { wide: wider, load } = footing(h, { half: Math.max(0, ...groups.map((g) => g.L ?? 0)) / 2000, wallHeight: (zS - zF) / 1000, tallest: (zS - low) / 1000, reactions, F, zS, steps, floorG: rules.structure.dead_loads.floor + joistWeight(b.cat, hj, C.joist_spacing_mm) });
  crawlOnSlope(h, { zS, steps, load });
  b.end();
  const m2 = h.terrain ? steps.flatMap((e) => e.pieces).reduce((s, p) => s + ((p.u1 - p.u0) * (zS - p.zF)) / 1e6, 0) : Pm * (zS - zF) / 1000, risers = steps.flatMap((e) => e.pieces.slice(1).map((p, i) => Math.abs(p.zF - e.pieces[i].zF))).reduce((s, x) => s + x, 0);
  b.quantity('lightweight_block_290', m2, h.terrain ? `foundation wall, ${courses} courses of ${C.block.height} + joint on the high side, more where the ground falls` : `foundation wall, ${courses} courses of ${C.block.height} + joint`);
  b.quantity('concrete_c25', Pm * C.footing[0] / 1000 * C.footing[1] / 1000 + (risers * C.footing[0] * C.footing[1]) / 1e9, `strip footing ${C.footing[0]} × ${C.footing[1]}${risers ? ' with its steps' : ''}`);
  b.quantity('sill_seal', Pm, `under the sill ${C.sill}`);
  b.item('chemical_anchor', Math.ceil(Pm / (rules.framing.house.anchor_spacing_mm / 1000)) + outline.length, `sill to the foundation wall, at most ${rules.framing.house.anchor_spacing_mm} c/c and 300 from the corners`);
  b.item('foundation_vent', Math.max(4, Math.ceil(Pm / (C.vent_spacing_mm / 1000))), `at least one per ${C.vent_spacing_mm / 1000} m of foundation wall, on all sides`);
  const clear = zU - C.wind_barrier - (zG + C.ground_eps_mm);
  if (clear < C.min_clear_mm) b.message('warning', `Crawl space: ${Math.round(clear)} mm between the ground insulation and the underside of the floor – less than the ${C.min_clear_mm} mm to crawl in and inspect it (practice); raise the floor.`, 'crawl.height');
  const n = groups.reduce((s, g) => s + (g.n ?? 1), 0) - groups.length;
  b.infoLine('Crawl space', `${A.toFixed(1)} m², foundation wall ${Pm.toFixed(1)} m of block 290 (${courses} courses), floor ${C.floor_above_ground_mm} mm above the ground, ${Math.round(clear)} mm to crawl in; joists 45 × ${hj} c/c ${C.joist_spacing_mm}${n ? (inner.length ? `, ${n} foundation wall(s) under the middle` : `, ${n} glulam beam line(s) on piers`) : ''}`);
  const lower = h.terrain ? (p) => { const { q } = nearestOn(outline, p), e = steps.reduce((x, y) => (off(y, q) < off(x, q) ? y : x)), u = Math.hypot(q[0] - e.a[0], q[1] - e.a[1]); return zF - (e.pieces.find((s) => u <= s.u1 + 1) ?? e.pieces.at(-1)).zF; } : undefined;
  const ground = crawlGround(h, { zF, zG, inner, lower });
  b.step('crawl', `Crawl space: the foundation vents in the block wall, one per ${C.vent_spacing_mm / 1000} m; ${inner.length ? `leave one opening of ${inner[0].gap || C.inner_opening_mm[0]} mm in every inner wall to crawl through, up to its sill, and vents for the air` : 'cast the piers'}; moisture barrier and ${C.ground_eps_mm} mm EPS on the ground; the sill ${C.sill} on sill seal with anchor bolts, rim joists, ${inner.length ? 'the same sill on the inner wall' : 'glulam beams on the pier brackets'}, joists at the marked c/c. A dehumidifier is advisable in a crawl space (Fuktcentrum).`);
  b.step('crawl_floor', 'Floor over the crawl space: wind barrier board under the joists, mineral wool between them without gaps, chipboard glued and screwed on top; keep it dry until the roof is on.');
  return { ...floorInfo(h, T), ground, inner, wider, ...(h.terrain ? { steps: steps.map((e) => ({ a: e.a, b: e.b, pieces: e.pieces })) } : {}) };
}

/** How far q lies from the line of edge e (between its ends). */
const off = (e, q) => { const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), u = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L], r = [q[0] - e.a[0], q[1] - e.a[1]], s = r[0] * u[0] + r[1] * u[1]; return Math.abs(r[0] * u[1] - r[1] * u[0]) + Math.max(0, -s, s - L); };

/**
 * Every edge of the outline with `strip(w, z0, z1, …, from, to)`: a strip `w` wide along its inside, from u = from to u = to.
 * Edges across the joists run through; the others end against them at an outward corner.
 */
export function edgeStrips(F, P) {
  const n = P.length, area = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0), ccw = area > 0;
  return P.map((_, i) => {
    const p = P[i], q = P[(i + 1) % n], across = Math.abs(p[1] - q[1]) < 1;   // constant c: the joists end on it
    const d = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], inw = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
    const turn = (k) => { const a = P[(k + n - 1) % n], m = P[k], c = P[(k + 1) % n]; return ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])) * (ccw ? 1 : -1) > 0; };
    const convex = [turn(i), turn((i + 1) % n)];
    const strip = (w, z0, z1, name, colour, layer, from = 0, to = Infinity) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), s0 = Math.max(from, !across && convex[0] ? w : 0), s1 = L - Math.min(to, L - (!across && convex[1] ? w : 0));
      const at = (u, v) => [p[0] + d[0] * u + inw[0] * v, p[1] + d[1] * u + inw[1] * v];
      return { L, s0, s1, at, quad: (v0, v1) => [at(s0, v0), at(L - s1, v0), at(L - s1, v1), at(s0, v1)].map(([a, c]) => F.xy(a, c, z0)), z0, z1, name, colour, layer };
    };
    return { i, d, inw, strip };
  });
}

/** Block wall, footing, sill and rim joists along every edge of the outline. */
function perimeter(h, F, P, { zS, zU, steps, hj }) {
  const { b, rules } = h, C = rules.framing.house.crawl;
  for (const E of edgeStrips(F, P)) {
    const { i, d, strip } = E;
    for (const [k, { u0, u1, zF }] of steps[i].pieces.entries()) {
      const blk = strip(C.block.width, zF, zS, '', '', '', u0, u1);
      b.shape({ name: 'Foundation wall (lättklinker 290)', role: ROLE.foundationWall, poly: blk.quad(0, C.block.width), n: [0, 0, 1], axis: F.xy(d[0], d[1], 0), t: zS - zF, colour: '#9d9a92', layer: 'floor' });
      // at a step the deeper footing runs on under the higher one, as thick as the step is high
      const lap = [steps[i].pieces[k - 1], steps[i].pieces[k + 1]].map((o) => (o && o.zF > zF ? C.footing[1] : 0));
      const ft = strip(0, zF - C.footing[1], zF, '', '', '', u0, u1), off = (C.block.width - C.footing[0]) / 2;
      b.shape({ name: 'Strip footing', role: ROLE.footing, poly: ft.quad(off, off + C.footing[0]).map((x) => [x[0], x[1], zF - C.footing[1]]), n: [0, 0, 1], axis: F.xy(d[0], d[1], 0), t: C.footing[1], colour: '#bdbdbd', layer: 'floor' });
      for (const [e, w] of lap.entries()) if (w) {
        const up = steps[i].pieces[e ? k + 1 : k - 1].zF, st = strip(0, zF - C.footing[1], up - C.footing[1], '', '', '', e ? u1 : u0 - w, e ? u1 + w : u0);
        b.shape({ name: 'Step of the strip footing', role: ROLE.footing, poly: st.quad(off, off + C.footing[0]), n: [0, 0, 1], axis: F.xy(d[0], d[1], 0), t: up - zF, colour: '#bdbdbd', layer: 'floor' });
      }
    }
    sillAndRim(h, F, E, { zS, zU, hj });
  }
}

/** Sill and rim joist on one edge, in stock lengths (they lie on the wall: a joint anywhere). */
export function sillAndRim(h, F, { i, inw, strip }, { zS, zU, hj }) {
  const { b, rules } = h, C = rules.framing.house.crawl, sill = Number(C.sill.split('x')[1]), maxL = b.cat.maxLengthOf('structural', C.sill);
  for (const [w, sec, z0, name, role] of [[sill, C.sill, zS, 'Sill', 'sill'], [45, `45x${hj}`, zU, 'Rim joist', 'rim']]) {
    const s = strip(w, z0, z0), len = s.L - s.s0 - s.s1, pieces = Math.max(1, Math.ceil(len / maxL));
    for (let k = 0; k < pieces; k++) {
      const u0 = s.s0 + (k * len) / pieces, u1 = s.s0 + ((k + 1) * len) / pieces;
      const c0 = s.at(u0, 0), c1 = s.at(u1, w), lo = F.xy(Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), z0), hi = F.xy(Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1]), z0 + (role === 'sill' ? Number(C.sill.split('x')[0]) : hj));
      b.box({ name, role: role === 'sill' ? ROLE.sillPlate : ROLE.rimJoist, section: sec, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: `rule:crawl.${role}`, element: `crawl/${role}/${i}/${k}`, note: role === 'sill' ? 'on sill seal, anchor bolts ≤ 1200 c/c' : 'joists screwed through the rim joist, 2 screws each' });
      // the rim joist toe-screwed to the sill from its inside face, every 600
      if (role === 'rim') for (let u = u0 + 150; u < u1 - 100; u += 600) {
        const [a, c] = s.at(u, 45);
        b.screw({ pos: F.xy(a, c, zU + 40), dir: norm(F.xy(-inw[0] * 0.25, -inw[1] * 0.25, -0.97)), through: 41, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'rim joist – sill (toe screws)' });
      }
    }
  }
}

/** Joists (pieces between the supports) and beams on piers of one band. */
export function band(h, F, P, g, { zJ, zU, zS, zF, zG, inner }) {
  const { b, rules } = h, C = rules.framing.house.crawl, sill = Number(C.sill.split('x')[1]);
  // a joist line next to a foundation wall (anywhere along the band) stays clear of its rim joist
  const e0 = wallAlong(P, g.a0, g.c0, g.c1), e1 = wallAlong(P, g.a1, g.c0, g.c1);
  const sup = g.sup;
  const lo0 = g.a0 + (e0 ? 45 : 0), hi0 = g.a1 - (e1 ? 45 : 0), places = clearOfBlocks(spacedPositions(lo0, hi0, 45, C.joist_spacing_mm), g, lo0, hi0);
  for (const a of places) {
    for (let k = 0; k < g.n; k++) {
      if (g.packs?.some((p) => p.k === k && a < p.a1 - 1 && a + 45 > p.a0 + 1)) continue;      // the pack under a wall takes its place
      const c0 = k === 0 ? g.c0 + 45 : sup[k], c1 = k === g.n - 1 ? g.c1 - 45 : sup[k + 1];
      const lo = F.xy(a, c0, zU), hi = F.xy(a + 45, c1, zJ);
      b.box({ name: 'Floor joist', role: ROLE.joist, section: `45x${g.depth}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:crawl.joist', element: `crawl/joist/${Math.round(a)}/${k}`, note: g.n > 1 ? `butt joint over the ${g.lines[0]?.inner ? 'sill on the inner wall' : 'beam'}, nailing plate both sides` : 'end on the sill against the rim joist' });
      // through the rim joist into the end of the joist; over a beam toe-screwed into it
      for (const [end, cc, dir] of [[k === 0, g.c0, 1], [k === g.n - 1, g.c1, -1]]) {
        if (end) b.screw({ pos: F.xy(a + 22.5, cc, zU + g.depth / 2), dir: F.xy(0, dir, 0), through: 45, receive: 300, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist', pair: true });
      }
      const off = g.lines?.length ? Math.min(40, ...g.lines.map((x) => (x.inner ? 48 : x.beam.width / 2 - 8))) : 40;
      for (const [over, cc, dir] of [[k > 0, c0 + off, 1], [k < g.n - 1, c1 - off, -1]]) {
        // beside a foundation wall the beam ends in its pocket and the joist lies on the sill – where the sill ends (a reflex
        // corner of the plan) there is nothing under the tip
        const sup0 = k > 0 && dir > 0 ? c0 : c1, side = a + 17 < g.a0 + sill ? g.a0 : a + 17 > g.a1 - sill ? g.a1 : null;
        const bears = side == null || !wallAt(P, side, sup0) || (wallAt(P, side, cc - 3) && wallAt(P, side, cc + 3));
        if (over && bears) b.screw(g.lines[0]?.inner ? toeScrew(F, a, cc, zU) : { pos: F.xy(a + 44, cc, zU + 35), dir: norm(F.xy(-0.35, 0, -0.94)), through: 37, receive: 200, penetration: 40, type: 'structural_screw_5', label: 'floor joist – beam (toe screw)' });
      }
    }
  }
  for (const p of g.packs ?? []) addPack(h, F, g, p, { zJ, zU });
  addBlocks(h, F, g, { places, zJ, zU, lo: lo0, hi: hi0 });
  b.strengthResult('beam', `Floor joists, ${Math.round(g.c1 - g.c0)} mm in ${g.n} bay(s)`, g.joist, `45 × ${g.depth} ${g.joist.cls} c/c ${C.joist_spacing_mm}, span ${Math.round(g.L)} mm${g.needed ? ` (45 × ${g.needed} would pass here; one depth for the whole floor)` : ''}`, FLOOR);
  if (g.n === 1 || !g.lines?.length) return;
  if (g.lines[0].inner) {
    const joists = [...places.map((a) => [a, a + 45]), ...(g.packs ?? []).map((p) => [p.a0, p.a1])];
    // on a slope the wall in the middle stands on one level, that of the lowest ground along it
    const course = C.block.height + 10, low = (c) => (h.terrain ? Math.max(0, Math.ceil((zG - Math.min(...Array.from({ length: 21 }, (_, i) => groundBy(h.terrain, F.xy(g.a0 + ((g.a1 - g.a0) * i) / 20, c, 0))))) / course - 1e-6)) * course : 0);
    for (const l of g.lines) inner.push(innerWall(h, F, l, { a0: g.a0, a1: g.a1, ends: [wallAt(P, g.a0, l.c), wallAt(P, g.a1, l.c)], joists, zS, zU, zF: zF - low(l.c), zG }));
    return;
  }
  for (const { c, beam, pierSpacing, wall, extra = [], more, bearing, floorUls } of g.lines) {
    b.strengthResult('beam', `Floor beams (bärlinor)${wall ? ` under wall ${wall.id}` : ''}, piers c/c ${pierSpacing}`, beam, `limträ ${beam.section} ${beam.cls}${wall ? `, with the wall's ${wall.G.toFixed(1)} + ${wall.Q.toFixed(1)} kN/m (G + Q)` : ''}`, FLOOR);
    const [bw, bd] = [beam.width, beam.depth];
    // a pier under every post on the wall above as well (the post load goes straight down); an end on the foundation wall
    // bears in a pocket of the block wall, inside the sill
    const { a0, a1, b0, b1, posts, inner } = pierLine(P, g, c, C, [...(wall?.posts ?? []), ...more, ...extra.map((x) => x.a)], pierSpacing), { R, ends } = beamOverPiers(h, { a0, a1, at: inner, q: floorUls, foot: wall?.foot });
    pockets(h, F, { c, beam, ends, at: [b0 && [g.a0, 1], b1 && [g.a1, -1]], zU, wall });
    // in stock lengths, joined over a pier
    const maxL = b.cat.maxLengthOf('glulam', beam.section), cuts = [a0];
    for (const a of inner) if (a - cuts.at(-1) > maxL - 300 || (a1 - cuts.at(-1) > maxL && inner.filter((x) => x > a).every((x) => x - cuts.at(-1) > maxL))) cuts.push(a);
    cuts.push(a1);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const lo = F.xy(cuts[k], c - bw / 2, zU - bd), hi = F.xy(cuts[k + 1], c + bw / 2, zU);
      b.box({ name: 'Floor beam (bärlina)', role: ROLE.beam, section: beam.section, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['glulam'], origin: 'rule:crawl.beam', element: `crawl/beam/${Math.round(c)}/${k}`, note: `${(k === 0 && b0) || (k === cuts.length - 2 && b1) ? 'end in a pocket of the foundation wall; ' : ''}joints over a pier, on a pier bracket at every pier` });
    }
    if (bearing > 150) for (const a of inner.filter((x) => !wall?.posts.length || wall.posts.some((p) => Math.abs(p - x) < 1))) b.hardware({ id: 'bearing_plate', pos: F.xy(a, c, zU - bd), n: [0, 0, 1], axis: F.xy(1, 0, 0), size: [bearing, bw, rules.structure.bearing_plate.thickness_mm], label: 'steel bearing plate', note: 'between the floor beam and the pier' });
    // the pads under the piers: an inner support of the beam (1.25 q L) and a post or a pack of joists on it, on the ground
    const loadAt = (a) => onPier(a, beam, pierSpacing, wall, R[inner.indexOf(a)]) + extra.filter((x) => Math.abs(x.a - a) < 1).reduce((t, x) => t + x.N, 0);
    const pads = inner.map((a) => ({ a, N: loadAt(a), pad: pierPad(h, loadAt(a), pierHeight(h, F, [a, c], zU - bd)) })), worst = pads.reduce((x, y) => (!x || y.pad.load > x.pad.load ? y : x), null) ?? { N: loadAt(NaN), pad: pierPad(h, loadAt(NaN), pierHeight(h, F, [(a0 + a1) / 2, c], zU - bd)) };
    b.strengthResult('foundation', h.cellar ? `Basement: pads under the columns${wall ? ` of wall ${wall.id}` : ''} at ${Math.round(c)}` : `Crawl space: pads under the piers${wall ? ` of wall ${wall.id}` : ''} at ${Math.round(c)}`, worst.pad, `${worst.pad.B} × ${worst.pad.B} × ${worst.pad.t} mm, ${worst.pad.load.toFixed(1)} kN (design) with the weight of the pier`, GROUND);
    const sizes = new Map(); for (const x of pads) { const k = `${x.pad.B}/${x.pad.t}`; sizes.set(k, [...(sizes.get(k) ?? []), x]); }
    for (const list of sizes.values()) piers(h, F, list.map((x) => [x.a, c]), { pad: list[0].pad, zTop: zU - bd, width: bw, note: 'beam on pier', what: `under the floor beam at ${Math.round(c)} (c/c ≤ ${pierSpacing}${posts.length ? `, ${posts.length} under posts or doubled joists` : ''})`, N: list.reduce((m, x) => Math.max(m, x.N), 0) });
  }
}

/** Floor boards, insulation, wind barrier board and the ground cover as layers per rectangle of the plan. */
export function layers(h, F, { zJ, zU, zG, hj, A }) {
  const { b, rules, outline } = h, C = rules.framing.house.crawl;
  const batts = b.cat.batts(), t1 = batts.find((x) => x <= hj), t2 = batts.find((x) => x <= hj - t1);
  for (const [x0, y0, x1, y1] of rectangles(outline)) {
    const R = (z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    b.shape({ name: 'Floor chipboard 22', role: ROLE.floorSheet, poly: R(zJ), n: [0, 0, 1], axis: [1, 0, 0], t: C.floor_board, colour: '#d8c29a', layer: 'sheets' });
    b.shape({ name: 'Mineral wool between the joists', role: ROLE.insulation, poly: R(zU), n: [0, 0, 1], axis: [1, 0, 0], t: hj, colour: '#f3d36b', layer: 'insulation' });
    b.shape({ name: 'Wind barrier board 12 under the joists', role: ROLE.windBarrierBoard, poly: R(zU - C.wind_barrier), n: [0, 0, 1], axis: [1, 0, 0], t: C.wind_barrier, colour: '#5a4630', layer: 'sheets' });
    // on a slope the ground inside follows the ground outside: laid in triangles that do
    if (!h.cellar) for (const poly of h.terrain ? draped(h, [x0, y0, x1, y1]) : [R(zG)]) b.shape({ name: 'EPS on the ground of the crawl space', role: ROLE.groundInsulation, poly, n: [0, 0, 1], axis: [1, 0, 0], t: C.ground_eps_mm, colour: '#ececec', layer: 'floor' });
  }
  b.quantity(floorBoardOf(h, 0), A, 'floor on the joists, glued in the joints, screwed');
  b.quantity(`mineral_wool_${t1}`, A * 0.93, `between the joists 45 × ${hj}`);
  if (t2) b.quantity(`mineral_wool_${t2}`, A * 0.93, `second layer between the joists 45 × ${hj}`);
  b.quantity('wind_barrier_board_12', A, 'under the joists, held by battens');
  b.quantity('batten_28x70', A / 0.6, 'under the joists, hold the wind barrier board and the wool');
  if (h.cellar) return;
  b.quantity('radon_membrane', A, 'moisture barrier on the ground of the crawl space');
  b.quantity('eps_s100_100', A * (C.ground_eps_mm / 100), 'on the moisture barrier on the ground');
  void F;
}

/** A rectangle of the plan as triangles on the finished ground, about 2 m wide. */
function draped(h, [X0, Y0, X1, Y1]) {
  const w = h.rules.framing.house.crawl.block.width, inside = (x, y) => insidePoly([x, y], h.outline), mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2;   // between the walls: up to the block wall where the outline is
  const x0 = X0 + (inside(X0 - 50, my) ? 0 : w), x1 = X1 - (inside(X1 + 50, my) ? 0 : w), y0 = Y0 + (inside(mx, Y0 - 50) ? 0 : w), y1 = Y1 - (inside(mx, Y1 + 50) ? 0 : w);
  const nx = Math.max(1, Math.round((x1 - x0) / 2000)), ny = Math.max(1, Math.round((y1 - y0) / 2000)), P = (i, j) => { const p = [x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny]; return [...p, groundNear(h, p)]; }, out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push([P(i, j), P(i + 1, j), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i, j + 1)]);
  return out;
}

/** A floor member passes when its calculation does and no check exceeds 100 %. */
const FLOOR = { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 };
