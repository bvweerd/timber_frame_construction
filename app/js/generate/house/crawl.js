// Crawl space (*krypgrund*) under a timber floor (docs/variants.md): a foundation wall of lightweight concrete blocks
// on a strip footing around the outline, a sill on sill seal anchored to it, rim joists, floor joists across the
// short side of the plan sized by calculation (bending, shear, bearing, deflection and the 8 Hz of EN 1995-1-1 7.3.3
// for a floor), and where one span is too long glulam beams (*bärlinor*) on concrete piers, also by calculation.
// The floor: chipboard on the joists, mineral wool between them, a wind barrier board under them. The ground is
// covered with a moisture barrier and EPS; foundation vents in the walls. Top of the floor is z = 0.
import { sizeMember } from '../../structure/members.js';
import { lineLoad } from '../../structure/loads.js';
import { spacedPositions, struct } from '../common.js';
import { rectangles, roofLine } from './slab.js';
import { crawlGround, groundOf, onGround } from './groundwork.js';
import { floorBoardOf } from './heatedfloors.js';
import { norm } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';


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
 * @param {{ c: number, id: string, G: number, Q: number, posts: number[] }[]} lines
 */
function sizeBand(h, g, lines = []) {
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
        const j = sizeMember({ ...common, candidates: [struct(d)], L, load: load(C.joist_spacing_mm), limit: S.deflection.joist, bearing: 45, support: n > 1 || fixed.length > 2 ? 'the beam' : 'the sill' });
        const vib = vibration(S, d, L, C.joist_spacing_mm, cat.density('structural'));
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
  const glulam = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([w]) => w <= C.beam_widths_max).sort((p, q) => p[0] * p[1] - q[0] * q[1])
    .map(([w, d]) => ({ kind: 'glulam', width: w, depth: d, section: `${w}x${d}`, groups: ['glulam'], cls: cat.group('glulam')?.strength_class ?? 'GL30c' }));
  for (const [k, c] of sup.slice(1, -1).entries()) {
    const width = (sup[k + 2] - sup[k]) / 2, wall = lines.find((l) => Math.abs(l.c - c) < 1);
    let found = null;
    for (const sp of C.pier_spacings_mm) {
      const beam = sizeMember({ ...common, candidates: glulam, L: sp, load: load(width, wall ? { gLine: wall.G, qLine: wall.Q } : {}), limit: S.deflection.joist, bearing: 150, support: 'the pier', shear: 0.625, reaction: 1.25 });   // a beam that runs over a pier: two equal spans, R = 1.25 q L, V = 0.625 q L
      if (beam?.ok) { found = { c, beam, pierSpacing: sp, wall }; break; }
    }
    if (!found) return { ...out, error: `no glulam beam up to ${C.beam_widths_max} wide passes between piers ${C.pier_spacings_mm.at(-1)} mm apart${wall ? ` under wall ${wall.id}` : ''}` };
    out.lines.push(found);
  }
  return out;
}

/**
 * Fundamental frequency of a floor of simply supported joists (EN 1995-1-1 eq. 7.5): f1 = π / (2 L²) · √(EI / m),
 * EI per metre of width, m the mass of the permanent load g (kN/m²) per m² (the joists included).
 */
export function frequency(S, depth, L, spacing, density, g = S.dead_loads.floor) {
  const E = S.timber.C24.E_0_mean * 1e6, I = (0.045 * (depth / 1000) ** 3) / 12 / (spacing / 1000);
  const m = (g * 1000) / 9.81 + (0.045 * depth / 1000 * density) / (spacing / 1000);
  return (Math.PI / (2 * (L / 1000) ** 2)) * Math.sqrt((E * I) / m);
}

/** Deflection (mm) of a joist under a 1 kN point load at midspan, shared with its neighbours (rules/structure.yaml, imposed.point). */
export function pointDeflection(S, depth, L, spacing, E = S.timber.C24.E_0_mean, sheet = S.imposed.point) {
  const EI = (E * 45 * depth ** 3) / 12, across = (sheet.sheet_E * sheet.sheet_t ** 3) / 12, beta = (EI / spacing / across) * (spacing / L) ** 4;
  const kappa = beta <= 0.3 ? 0.4 + 2.9 * beta - 4.7 * beta * beta : Math.min(1, 0.8 + 0.2 * beta);
  return (kappa * 1000 * L ** 3) / (48 * EI);
}

/** The vibration checks of a floor of joists: 8 Hz and 1.5 mm under 1 kN. @returns {any[]} checks for the result of the joist */
export function vibration(S, depth, L, spacing, density, g = S.dead_loads.floor) {
  const f = frequency(S, depth, L, spacing, density, g), w = pointDeflection(S, depth, L, spacing), f0 = S.imposed.min_frequency_hz, w0 = S.imposed.point.limit_mm;
  return [{ check: 'floor vibration: fundamental frequency', ref: 'EN 1995-1-1 7.3.3', value: f, limit: f0, u: f0 / f, unit: 'Hz' },
    { check: 'floor vibration: deflection under 1 kN', ref: 'EN 1995-1-1 7.3.3 (7.3), Svenskt Trä', value: w, limit: w0, u: w / w0, unit: 'mm' }];
}

/** @param {any} h house context */
export function crawlSpace(h) {
  const { b, outline, rules } = h, C = rules.framing.house.crawl;
  if (outline.length < 4) return;
  const F = crawlFrame(outline), P = outline.map(F.ac);
  // load-bearing interior walls across the joists: a beam line on piers under each (the joists bear on it)
  const S = rules.structure, walls = h.walls.filter((w) => !w.exterior && w.loadBearing).map((w) => {
    const A = F.ac(w.a), B = F.ac(w.b), line = h.lineLoads?.(w) ?? roofLine(h, w);
    if (Math.abs(A[1] - B[1]) > 1) { b.message('warning', `Crawl space: load-bearing wall ${w.id} runs along the joists – put a doubled joist under it (the engineer checks it); beam lines on piers are generated only under walls across the joists.`, 'crawl.wallAlong'); return null; }
    const standing = (w.posts ?? []).filter((p) => !p.header), posts = standing.map((p) => F.ac([w.a[0] + w.u[0] * p.u, w.a[1] + w.u[1] * p.u])[0]);
    return { id: w.id, c: A[1], a0: Math.min(A[0], B[0]), a1: Math.max(A[0], B[0]), G: line.G + (S.dead_loads.wall * h.H) / 1000, Q: line.Q, posts, postLoad: Math.max(0, ...standing.map((p) => p.N ?? 0)) };
  }).filter(Boolean);
  const groups = bands(P).map((g) => ({ ...g, ...sizeBand(h, g, walls.filter((l) => l.a0 < g.a0 + 1 && l.a1 > g.a1 - 1)) }));
  for (const l of walls) if (!groups.some((g) => g.lines?.some((x) => x.wall === l))) b.message('warning', `Crawl space: load-bearing wall ${l.id} does not run across a whole band of the floor – no beam line under it; ask the engineer (a doubled joist or a beam on its own piers).`, 'crawl.wallPart');
  for (const g of groups) if (g.error) b.message('error', `Crawl space: ${g.error} – add a load-bearing line or ask the engineer.`, 'strength.floor');
  // one joist depth for the whole floor (the deepest any band needs), so the floor is flat on one sill level
  const hj = Math.max(...groups.map((g) => g.depth ?? C.joist_depths.at(-1)));
  for (const g of groups) if (g.depth && g.depth < hj) { g.needed = g.depth; g.depth = hj; }
  const zJ = -C.floor_board, zU = zJ - hj, zS = zU - Number(C.sill.split('x')[0]), zG = -C.floor_above_ground_mm;
  const courses = Math.ceil((zS - (zG - C.footing_below_ground_mm)) / (C.block.height + 10)), zF = zS - courses * (C.block.height + 10);
  const A = h.area / 1e6, Pm = outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => outline[(i + 1) % outline.length][k] - p[k])), 0) / 1000;
  b.begin('Crawl space', 'foundation wall, sill, floor joists and beams, floor');
  perimeter(h, F, P, { zS, zU, zJ, zF, hj });
  for (const g of groups) if (!g.error) band(h, F, P, g, { zJ, zU });
  layers(h, F, { zJ, zU, zG, hj, A });
  footingCheck(h, groups, (zS - zF) / 1000);
  b.end();
  const sill = Number(C.sill.split('x')[1]);
  b.quantity('lightweight_block_290', Pm * (zS - zF) / 1000, `foundation wall, ${courses} courses of ${C.block.height} + joint`);
  b.quantity('concrete_c25', Pm * C.footing[0] / 1000 * C.footing[1] / 1000, `strip footing ${C.footing[0]} × ${C.footing[1]}`);
  b.quantity('sill_seal', Pm, `under the sill ${C.sill}`);
  b.item('chemical_anchor', Math.ceil(Pm / (rules.framing.house.anchor_spacing_mm / 1000)) + outline.length, `sill to the foundation wall, at most ${rules.framing.house.anchor_spacing_mm} c/c and 300 from the corners`);
  b.item('foundation_vent', Math.max(4, Math.ceil(Pm / (C.vent_spacing_mm / 1000))), `at least one per ${C.vent_spacing_mm / 1000} m of foundation wall, on all sides`);
  const clear = zU - C.wind_barrier - (zG + C.ground_eps_mm);
  if (clear < C.min_clear_mm) b.message('warning', `Crawl space: ${Math.round(clear)} mm between the ground insulation and the underside of the floor – less than the ${C.min_clear_mm} mm to crawl in and inspect it (practice); raise the floor.`, 'crawl.height');
  const n = groups.reduce((s, g) => s + (g.n ?? 1), 0) - groups.length;
  b.infoLine('Crawl space', `${A.toFixed(1)} m², foundation wall ${Pm.toFixed(1)} m of block 290 (${courses} courses), floor ${C.floor_above_ground_mm} mm above the ground, ${Math.round(clear)} mm to crawl in; joists 45 × ${hj} c/c ${C.joist_spacing_mm}${n ? `, ${n} glulam beam line(s) on piers` : ''}`);
  const ground = crawlGround(h, { zF, zG });
  b.step(`Crawl space: the foundation vents in the block wall, one per ${C.vent_spacing_mm / 1000} m; cast the piers; moisture barrier and ${C.ground_eps_mm} mm EPS on the ground; the sill ${C.sill} on sill seal with anchor bolts, rim joists, glulam beams on the pier brackets, joists at the marked c/c; wind barrier board under, mineral wool between, chipboard glued and screwed on top. A dehumidifier is advisable in a crawl space (Fuktcentrum).`);
  return { kind: 'crawl', grooved: floorBoardOf(h, 0) !== 'floor_chipboard_22', zSill: zS, area: A, perimeter: Pm, joistDepth: hj, zGround: zG, groups: groups.map((g) => ({ a0: g.a0, a1: g.a1, c0: g.c0, c1: g.c1, n: g.n, depth: g.depth, walls: (g.lines ?? []).filter((x) => x.wall).map((x) => x.wall.id) })), sill, frame: F.alongY ? 'y' : 'x', ground };
}

/** Block wall, footing, sill and rim joists along every edge of the outline. Edges across the joists run through. */
function perimeter(h, F, P, { zS, zU, zJ, zF, hj }) {
  const { b, rules } = h, C = rules.framing.house.crawl, sill = Number(C.sill.split('x')[1]), maxL = b.cat.maxLengthOf('structural', C.sill);
  const n = P.length, area = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0), ccw = area > 0;
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], across = Math.abs(p[1] - q[1]) < 1;   // constant c: the joists end on it
    const d = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], inw = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
    const turn = (k) => { const a = P[(k + n - 1) % n], m = P[k], c = P[(k + 1) % n]; return ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])) * (ccw ? 1 : -1) > 0; };
    const convex = [turn(i), turn((i + 1) % n)];
    const strip = (w, z0, z1, name, colour, layer) => {
      const s0 = !across && convex[0] ? w : 0, s1 = !across && convex[1] ? w : 0, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const at = (u, v) => [p[0] + d[0] * u + inw[0] * v, p[1] + d[1] * u + inw[1] * v];
      return { L, s0, s1, at, quad: (v0, v1) => [at(s0, v0), at(L - s1, v0), at(L - s1, v1), at(s0, v1)].map(([a, c]) => F.xy(a, c, z0)), z0, z1, name, colour, layer };
    };
    const blk = strip(C.block.width, zF, zS);
    b.shape({ name: 'Foundation wall (lättklinker 290)', role: ROLE.foundationWall, poly: blk.quad(0, C.block.width), n: [0, 0, 1], axis: F.xy(d[0], d[1], 0), t: zS - zF, colour: '#9d9a92', layer: 'floor' });
    const ft = strip(0, zF - C.footing[1], zF), off = (C.block.width - C.footing[0]) / 2;
    b.shape({ name: 'Strip footing', role: ROLE.footing, poly: ft.quad(off, off + C.footing[0]).map((x) => [x[0], x[1], zF - C.footing[1]]), n: [0, 0, 1], axis: F.xy(d[0], d[1], 0), t: C.footing[1], colour: '#bdbdbd', layer: 'floor' });
    // sill and rim joist in stock lengths (they lie on the wall: a joint anywhere)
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
    void zJ;
  }
}

/** Joists (pieces between the supports) and beams on piers of one band. */
function band(h, F, P, g, { zJ, zU }) {
  const { b, rules } = h, C = rules.framing.house.crawl, sill = Number(C.sill.split('x')[1]);
  // a joist line next to a foundation wall (anywhere along the band) stays clear of its rim joist
  const e0 = wallAlong(P, g.a0, g.c0, g.c1), e1 = wallAlong(P, g.a1, g.c0, g.c1);
  const sup = g.sup;
  for (const a of spacedPositions(g.a0 + (e0 ? 45 : 0), g.a1 - (e1 ? 45 : 0), 45, C.joist_spacing_mm)) {
    for (let k = 0; k < g.n; k++) {
      const c0 = k === 0 ? g.c0 + 45 : sup[k], c1 = k === g.n - 1 ? g.c1 - 45 : sup[k + 1];
      const lo = F.xy(a, c0, zU), hi = F.xy(a + 45, c1, zJ);
      b.box({ name: 'Floor joist', role: ROLE.joist, section: `45x${g.depth}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['structural'], origin: 'rule:crawl.joist', element: `crawl/joist/${Math.round(a)}/${k}`, note: g.n > 1 ? 'butt joint over the beam, nailing plate both sides' : 'end on the sill against the rim joist' });
      // through the rim joist into the end of the joist; over a beam toe-screwed into it
      for (const [end, cc, dir] of [[k === 0, g.c0, 1], [k === g.n - 1, g.c1, -1]]) {
        if (end) b.screw({ pos: F.xy(a + 22.5, cc, zU + g.depth / 2), dir: F.xy(0, dir, 0), through: 45, receive: 300, penetration: 80, type: 'structural_screw_6', label: 'rim joist – floor joist', pair: true });
      }
      const off = g.lines?.length ? Math.min(40, ...g.lines.map((x) => x.beam.width / 2 - 8)) : 40;
      for (const [over, cc, dir] of [[k > 0, c0 + off, 1], [k < g.n - 1, c1 - off, -1]]) {
        // beside a foundation wall the beam ends in its pocket and the joist lies on the sill – where the sill ends (a reflex
        // corner of the plan) there is nothing under the tip
        const sup0 = k > 0 && dir > 0 ? c0 : c1, side = a + 17 < g.a0 + sill ? g.a0 : a + 17 > g.a1 - sill ? g.a1 : null;
        const bears = side == null || !wallAt(P, side, sup0) || (wallAt(P, side, cc - 3) && wallAt(P, side, cc + 3));
        if (over && bears) b.screw({ pos: F.xy(a + 44, cc, zU + 35), dir: norm(F.xy(-0.35, 0, -0.94)), through: 37, receive: 200, penetration: 40, type: 'structural_screw_5', label: 'floor joist – beam (toe screw)' });
      }
    }
  }
  b.strengthResult('beam', `Floor joists, ${Math.round(g.c1 - g.c0)} mm in ${g.n} bay(s)`, g.joist, `45 × ${g.depth} C24 c/c ${C.joist_spacing_mm}, span ${Math.round(g.L)} mm${g.needed ? ` (45 × ${g.needed} would pass here; one depth for the whole floor)` : ''}`, FLOOR);
  if (g.n === 1 || !g.lines?.length) return;
  for (const { c, beam, pierSpacing, wall } of g.lines) {
    b.strengthResult('beam', `Floor beams (bärlinor)${wall ? ` under wall ${wall.id}` : ''}, piers c/c ${pierSpacing}`, beam, `limträ ${beam.section} ${beam.cls}${wall ? `, with the wall's ${wall.G.toFixed(1)} + ${wall.Q.toFixed(1)} kN/m (G + Q)` : ''}`, FLOOR);
    const [bw, bd] = [beam.width, beam.depth];
    // an end on the foundation wall bears in a pocket of the block wall, inside the sill
    const b0 = wallAt(P, g.a0, c), b1 = wallAt(P, g.a1, c), a0 = g.a0 + (b0 ? sill : 0), a1 = g.a1 - (b1 ? sill : 0);
    // a pier under every post on the wall above as well (the post load goes straight down)
    const posts = (wall?.posts ?? []).filter((a) => a > a0 + 100 && a < a1 - 100);
    const spaced = spacedPositions(a0 + (b0 ? 0 : 150), a1 - (b1 ? 0 : 150), 0, pierSpacing).filter((a) => (!b0 || a > a0 + 100) && (!b1 || a < a1 - 100));
    const inner = [...spaced.filter((a) => posts.every((p) => Math.abs(p - a) > 300)), ...posts].sort((x, y) => x - y);
    // in stock lengths, joined over a pier
    const maxL = b.cat.maxLengthOf('glulam', beam.section), cuts = [a0];
    for (const a of inner) if (a - cuts.at(-1) > maxL - 300 || (a1 - cuts.at(-1) > maxL && inner.filter((x) => x > a).every((x) => x - cuts.at(-1) > maxL))) cuts.push(a);
    cuts.push(a1);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const lo = F.xy(cuts[k], c - bw / 2, zU - bd), hi = F.xy(cuts[k + 1], c + bw / 2, zU);
      b.box({ name: 'Floor beam (bärlina)', role: ROLE.beam, section: beam.section, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), groups: ['glulam'], origin: 'rule:crawl.beam', element: `crawl/beam/${Math.round(c)}/${k}`, note: `${(k === 0 && b0) || (k === cuts.length - 2 && b1) ? 'end in a pocket of the foundation wall; ' : ''}joints over a pier, on a pier bracket at every pier` });
    }
    // the pads under the piers: an inner support of the beam (1.25 q L) and a post on it, on the ground
    const z0 = -C.floor_above_ground_mm - C.footing_below_ground_mm, tp = C.pier_pad_thickness_mm;
    const N = (1.25 * beam.load.uls * pierSpacing) / 1000 + (posts.length ? wall.postLoad : 0), pad = pierPad(h, N);
    b.strengthResult('foundation', `Crawl space: pads under the piers${wall ? ` of wall ${wall.id}` : ''} at ${Math.round(c)}`, pad, `${pad.B} × ${pad.B} × ${tp} mm, ${N.toFixed(1)} kN (design) on a pier`, GROUND);
    if (inner.length) b.quantity('concrete_c25', inner.length * (pad.B / 1000) ** 2 * (tp / 1000), `pads ${pad.B} × ${pad.B} × ${tp} under the piers`);
    for (const a of inner) {
      b.shape({ name: 'Pad under a pier', role: ROLE.footing, poly: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => F.xy(a + (x * pad.B) / 2, c + (y * pad.B) / 2, z0 - tp)), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: tp, colour: '#bdbdbd', layer: 'floor' });
      b.shape({ name: 'Concrete pier', role: ROLE.pier, poly: [F.xy(a - 100, c - 100, z0), F.xy(a + 100, c - 100, z0), F.xy(a + 100, c + 100, z0), F.xy(a - 100, c + 100, z0)], n: [0, 0, 1], axis: F.xy(1, 0, 0), t: zU - bd - z0, colour: '#a8a8a8', layer: 'floor' });
      b.hardware({ id: 'pier_bracket', pos: F.xy(a, c, zU - bd - 3), n: [0, 0, 1], axis: F.xy(1, 0, 0), size: [bw + 10, 150, 3], label: 'pier bracket', note: 'beam on pier' });
    }
    b.item('concrete_pier', inner.length, `under the floor beam at ${Math.round(c)} (c/c ≤ ${pierSpacing}${posts.length ? `, ${posts.length} under posts` : ''})`);
  }
}

/** Floor boards, insulation, wind barrier board and the ground cover as layers per rectangle of the plan. */
function layers(h, F, { zJ, zU, zG, hj, A }) {
  const { b, rules, outline } = h, C = rules.framing.house.crawl;
  const batts = b.cat.batts(), t1 = batts.find((x) => x <= hj), t2 = batts.find((x) => x <= hj - t1);
  for (const [x0, y0, x1, y1] of rectangles(outline)) {
    const R = (z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    b.shape({ name: 'Floor chipboard 22', role: ROLE.floorSheet, poly: R(zJ), n: [0, 0, 1], axis: [1, 0, 0], t: C.floor_board, colour: '#d8c29a', layer: 'sheets' });
    b.shape({ name: 'Mineral wool between the joists', role: ROLE.insulation, poly: R(zU), n: [0, 0, 1], axis: [1, 0, 0], t: hj, colour: '#f3d36b', layer: 'insulation' });
    b.shape({ name: 'Wind barrier board 12 under the joists', role: ROLE.windBarrierBoard, poly: R(zU - C.wind_barrier), n: [0, 0, 1], axis: [1, 0, 0], t: C.wind_barrier, colour: '#5a4630', layer: 'sheets' });
    b.shape({ name: 'EPS on the ground of the crawl space', role: ROLE.groundInsulation, poly: R(zG), n: [0, 0, 1], axis: [1, 0, 0], t: C.ground_eps_mm, colour: '#ececec', layer: 'floor' });
  }
  b.quantity(floorBoardOf(h, 0), A, 'floor on the joists, glued in the joints, screwed');
  b.quantity(`mineral_wool_${t1}`, A * 0.93, `between the joists 45 × ${hj}`);
  if (t2) b.quantity(`mineral_wool_${t2}`, A * 0.93, `second layer between the joists 45 × ${hj}`);
  b.quantity('wind_barrier_board_12', A, 'under the joists, held by battens');
  b.quantity('batten_28x70', A / 0.6, 'under the joists, hold the wind barrier board and the wool');
  b.quantity('radon_membrane', A, 'moisture barrier on the ground of the crawl space');
  b.quantity('eps_s100_100', A * (C.ground_eps_mm / 100), 'on the moisture barrier on the ground');
  void F;
}

/** The pressure on the ground (design, kPa) and the concrete as an unreinforced footing (EN 1992-1-1 12.9.3). */
function groundChecks(h, su, a, hF, B, square = false) {
  const S = h.rules.structure, g = groundOf(S, h.project.building.foundation), sg = g.kind ? onGround(h.rules, su, B, square) : su;   // ground not known: no spread, the safe side
  const D = S.foundation, fctd = (D.concrete.alpha_ct_pl * D.concrete.C25.f_ctk_005) / D.concrete.gamma_c, lim = g.kpa;
  const need = Math.sqrt((3 * su) / 1000 / fctd), have = a > 0 ? (0.85 * hF) / a : Infinity;
  return [
    { check: 'pressure on the ground', ref: 'SS-EN 1997-1, table value of the ground (rules foundation.ground)', value: sg, limit: lim, u: sg / lim, unit: 'kPa' },
    { check: 'concrete as unreinforced footing: 0.85·hF/a ≥ √(3σgd/fctd)', ref: 'SS-EN 1992-1-1 12.9.3', value: have, limit: need, u: need / have, unit: '' },
  ];
}

/** The smallest pad of the rules under a pier 200 × 200 with N kN (design). */
function pierPad(h, N) {
  const S = h.rules.structure, C = h.rules.framing.house.crawl, t = C.pier_pad_thickness_mm, own = lineLoad(S, { g: (S.foundation.concrete_kn_m3 * t) / 1000, q: 0, width: 1000, safetyClass: h.loads.safetyClass }).uls;
  let r;
  for (const B of C.pier_pads_mm) { const checks = groundChecks(h, N / (B / 1000) ** 2 + own, (B - 200) / 2, t, B, true); r = { B, checks, ok: checks.every((x) => x.u <= 1) }; if (r.ok) break; }
  return r;
}

/** The strip footing under the foundation wall: the heaviest exterior wall, half a floor span, the block wall and itself. */
function footingCheck(h, groups, wallHeight) {
  const { b, rules, loads } = h, S = rules.structure, C = rules.framing.house.crawl, D = S.foundation, I = S.imposed.floor, [B, t] = C.footing;
  const half = Math.max(0, ...groups.map((g) => g.L ?? 0)) / 2000;
  const lines = h.walls.filter((w) => w.exterior).map((w) => { const l = h.lineLoads?.(w) ?? roofLine(h, w); return { w, G: l.G + (S.dead_loads.wall * h.H) / 1000 + S.dead_loads.floor * half + D.block_wall_kn_m2 * wallHeight + (D.concrete_kn_m3 * B * t) / 1e6, Q: l.Q + (I.q + I.partitions) * half }; });
  if (!lines.length) return;
  const uls = (x) => lineLoad(S, { g: 0, q: 0, width: 0, gLine: x.G, qLine: x.Q, safetyClass: loads.safetyClass }).uls, x = lines.reduce((p, q) => (uls(q) > uls(p) ? q : p));
  const checks = groundChecks(h, uls(x) / (B / 1000), (B - C.block.width) / 2, t, B);
  b.strengthResult('foundation', 'Crawl space: strip footing under the foundation wall', { B, checks, ok: checks.every((y) => y.u <= 1) }, `${B} × ${t} mm, wall ${x.w.id} ${x.G.toFixed(1)} + ${x.Q.toFixed(1)} kN/m (G + Q)`, GROUND);
}

/** The texts of the strength result of a footing on the ground. */
const GROUND = {
  code: 'strength.foundation',
  info: (top, r, member, name) => `${member}: ${name}, utilisation ${Math.round(top.u * 100)} % (the ground: see the message foundation.ground).`,
  error: (top, r, member) => `Strength: ${member} – ${r.B} mm wide reaches ${Math.round(top.u * 100)} % in ${top.check}; ask the engineer (a wider, reinforced footing, or piers closer together).`,
};

/** A floor member passes when its calculation does and no check exceeds 100 %. */
const FLOOR = { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 };
