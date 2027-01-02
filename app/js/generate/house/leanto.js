// The lean-to roof over the strip in front of a set-back upper storey (*pulpettak mot vägg*, setback.js prepares it): the
// wall plate on the floor's rim over the ground eaves wall, the rafters up to the ledger (*bärlina*) on the upper wall,
// screwed into its studs; the covering of the main roof, fascia and the abutment flashing turned up the upper wall behind
// its cladding; studs and cladding in the triangles over the gable walls; the cold attic over the ceiling of the strip
// (loose-fill on the joists, ventilated in at the eaves and out through grilles in the triangles). Svenskt Trä, "Tak över
// uterum": the roof beams bear on a bärlina at the house wall, a flashing behind the wall's cladding.
import { rafterScrew } from './toescrews.js';
import { spacedPositions, clsOf, underlay } from '../common.js';
import { materialId } from './plan.js';
import { ROLE } from '../../core/roles.js';
import { windBarrier } from './facade.js';
import { leanWarm, leanWarmBuildUp } from './leanwarm.js';

const STRUCT = { groups: ['structural'], origin: 'rule:storey.setback' };

/** Pieces of [a0, a1] of at most maxL, the joints moved onto the nearest of `at` (stud centres). */
function pieces(a0, a1, maxL, at = []) {
  const n = Math.max(1, Math.ceil((a1 - a0) / maxL)), cuts = [a0];
  for (let i = 1; i < n; i++) {
    const want = a0 + ((a1 - a0) * i) / n, best = at.filter((x) => x > cuts.at(-1) + 600 && x < a1 - 600 && x - cuts.at(-1) <= maxL).reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p), want);
    cuts.push(best);
  }
  return [...cuts, a1].slice(1).map((c, i) => [cuts[i], c]);
}

/**
 * The parts of the lean-to roof and its quantities. Returns the eaves run for the gutter (drainage.js).
 * @param {any} h ground storey @param {any} hU upper storey @param {any} fl floor @param {any} members the framed walls @param {any} L the lean-to (setback.js prepareLean)
 */
export function buildLean(h, hU, fl, members, L) {
  const { b, rules } = h, C = rules.framing.house.storey.setback, F = L.F, X = L.X, U = L.U, sg = L.sg;
  const up = hU.walls.find((w) => w.id === L.upper), ref = members.get(up.id)?.ref ?? [];
  const P = (a, x, z) => F.xy(a, X(x), z), top = (x) => U(x) + L.hr / L.ca, maxL = (s) => b.cat.maxLengthOf('structural', s) - 2 * b.cat.endTrim - b.cat.kerf;
  const z0 = L.zRoof + C.flashing_up_mm + C.sill_clear_mm;
  for (const o of hU.openings.get(up.id) ?? []) if (hU.z + o.z0 < z0) b.message('error', `Lean-to roof: ${o.kind === 'door' ? 'door' : 'window'} ${o.id} in wall ${L.upper} begins ${Math.round(o.z0)} mm above the upper floor, under the abutment flashing of the lean-to roof (it reaches ${Math.round(z0 - hU.z)} mm with ${C.flashing_up_mm} mm up the wall and ${C.sill_clear_mm} mm to the sill) – raise its sill, make the lean-to lower (Roof → Pitch of the lean-to roof) or move it to another wall.`, 'roof.lean');
  b.begin('Lean-to roof', `rafters 45 × ${L.hr} c/c ${C.rafter_spacing_mm} on a ledger on wall ${L.upper}, ${L.pitch}°`);
  // the wall plate (hammarband), flat on the rim and the joist ends over the ground eaves wall, screwed down into the rim
  const xs = spacedPositions(L.a0, L.a1, 45, C.rafter_spacing_mm);
  for (const [i, [a0, a1]] of pieces(L.a0, L.a1, maxL(C.wall_plate), xs.map((a) => a + 22.5)).entries()) {
    b.box({ name: 'Wall plate of the lean-to roof (hammarband)', role: ROLE.topPlate, section: C.wall_plate, min: P(a0, 0, L.zJ), max: P(a1, L.pw, L.zP), ...STRUCT, element: `lean/plate/${i}`, note: L.along ? 'flat on the edge joist over the ground gable wall; the rafters stand on it' : 'flat on the rim joist and the joist ends over the ground eaves wall; the rafters stand on it' });
    for (let a = a0 + 150; a < a1 - 100; a += 600) b.screw({ pos: P(a, 22.5, L.zP - 1), dir: [0, 0, -1], through: L.tp, receive: fl.depth, penetration: 60, type: 'structural_screw_6', label: 'lean-to wall plate – rim joist (from above)' });
  }
  // the ledger (bärlina) through the wind barrier into every stud of the upper wall: screws by the line load (ULS 6.10b)
  const St = rules.structure, V = (St.safety.gamma_d[h.loads.safetyClass] ?? 1) * (St.combination.g_610b * L.high.G + St.combination.q * L.high.Q);
  const studs = ref.filter((m) => m.u1 - m.u0 < 100 && m.z0 <= L.zL - L.dl - hU.z + 1 && m.z1 >= L.zL - hU.z - 1).map((m) => (m.u0 + m.u1) / 2);
  const along = (u) => F.ac([up.a[0] + up.u[0] * u, up.a[1] + up.u[1] * u])[0], studA = [...new Set(studs.map((u) => Math.round(along(u))))].sort((p, q) => p - q);
  const gap = studA.slice(1).reduce((m, a, i) => Math.max(m, a - studA[i]), 0), per = Math.max(C.min_screws_per_stud, Math.ceil((V * Math.max(600, gap)) / 1000 / C.fv_rd_kN));
  for (const [i, [a0, a1]] of pieces(L.a0, L.a1, maxL(C.ledger), studA).entries()) b.box({ name: 'Ledger on the upper wall (bärlina)', role: ROLE.beam, section: C.ledger, min: P(a0, L.xw - 45, L.zL - L.dl), max: P(a1, L.xw, L.zL), ...STRUCT, element: `lean/ledger/${i}`, note: `screwed through the wind barrier into every stud of wall ${L.upper}, ${per} screws each; the rafters stand on it` });
  for (const a of studA) for (let k = 0; k < per; k++) {
    const z = L.zL - L.dl / 2 + (k - (per - 1) / 2) * Math.min(60, (L.dl - 60) / Math.max(1, per - 1));
    b.screw({ pos: P(a, L.xw - 45, z), dir: F.xy(0, sg, 0), through: 45 + L.wb, receive: L.t, penetration: C.penetration_mm, type: C.screw, label: 'lean-to ledger – stud of the upper wall' });
  }
  // the rafters: a seat on the wall plate, a notch on the ledger, a screw from above and a rafter anchor at each end
  const xl = L.xw - 45;
  for (const [i, a] of xs.entries()) {
    // convex pieces (the checks see convex parts): the body, and the tail, the seat and the notch as pieces of it
    const bodyP = [[L.pw, L.zP], [xl, U(xl)], [xl, top(xl)], [L.pw, top(L.pw)]];
    const draw = (poly, x) => b.part({ name: 'Rafter of the lean-to roof', role: ROLE.rafter, section: `45x${L.hr}`, poly: poly.map(([c, z]) => P(a, c, z)), n: F.xy(1, 0, 0), axis: F.xy(0, sg * L.ca, Math.sin(Math.atan(L.tan))), ...STRUCT, ...x });
    const whole = draw(bodyP, { length: (L.xh + L.ov) / L.ca, element: `lean/rafter/${i}`, note: `bird's mouth on the wall plate (${Math.round(L.pw * L.tan)} mm deep), notched onto the ledger, plumb cut 10 mm from the wind barrier of wall ${L.upper}` });
    for (const [k, poly] of [[[-L.ov, U(-L.ov)], [0, U(0)], [0, top(0)], [-L.ov, top(-L.ov)]], [[0, L.zP], [L.pw, L.zP], [L.pw, top(L.pw)], [0, top(0)]], [[xl, L.zL], [L.xh, L.zL], [L.xh, top(L.xh)], [xl, top(xl)]]].entries()) draw(poly, { of: whole, element: `lean/rafter/${i}/piece/${k}` });
    rafterScrew(b, { foot: P(a + 22.5, L.pw / 2, L.zP), top: P(a + 22.5, L.pw / 2, top(L.pw / 2) - 1), receive: L.tp, penetration: 35, type: 'structural_screw_8', label: 'lean-to rafter – wall plate (from above, + rafter anchor)' }, { side: F.xy(1, 0, 0), along: F.xy(0, 1, 0) });
    b.screw({ pos: P(a + 22.5, xl + 22.5, top(xl + 22.5) - 1), dir: [0, 0, -1], through: top(xl + 22.5) - L.zL, receive: L.dl, penetration: 60, type: 'structural_screw_8', label: 'lean-to rafter – ledger (from above, + rafter anchor)' });
    const side = i === xs.length - 1 ? -1 : 1, aa = side > 0 ? a + 46 : a - 1;
    b.hardware({ id: 'truss_anchor', pos: F.xy(aa, X(L.pw / 2), L.zP + 40), n: F.xy(1, 0, 0), axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each lean-to rafter to the wall plate' });
    b.hardware({ id: 'truss_anchor', pos: F.xy(aa, X(xl + 22.5), L.zL - 40), n: F.xy(1, 0, 0), axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each lean-to rafter to the ledger' });
  }
  const warm = !!h.project.building.roof.leanWarm;
  gableTriangles(h, fl, xs, warm, L);
  b.end();
  const run = leanCovering(h, hU, fl, L);
  if (warm) leanWarm(h, fl, xs, L);
  else leanAttic(h, hU, fl, xs, L);
  L.plan = leanPlan(h, xs, L);
  b.message('info', `Lean-to roof: the ledger ${C.ledger} on wall ${L.upper} carries the high side, ${V.toFixed(1)} kN/m (ULS); ${per} screws ${b.cat.fasteners.screws[C.screw]?.diameter ?? 8} mm into every stud (${C.fv_rd_kN} kN each, EN 1995-1-1 8.2.2 by hand); the studs of wall ${L.upper} carry it down to the floor and wall ${L.below} – the structural engineer checks the connection.`, 'roof.lean');
  b.infoLine('Lean-to roof', `${xs.length} rafters 45 × ${L.hr} ${clsOf(h, L.hr)} c/c ${C.rafter_spacing_mm}, ${L.pitch}°, from the wall plate over wall ${L.wall} to the ledger ${C.ledger} on wall ${L.upper}; snow ${L.s0.toFixed(2)}–${L.s.toFixed(2)} kN/m² from the wall plate to the upper wall (the drift as a triangle); the roof meets the wall ${Math.round(L.zRoof - hU.z)} mm above the upper floor, the abutment flashing ${C.flashing_up_mm} mm up behind the cladding`);
  return run;
}

/**
 * The lean-to in plan for the drawings (layout.lean): the covering's outline, the abutment line at the upper wall, the
 * eaves, the lines of the wall plate and the ledger, the rafter positions (along the strip) and what they are.
 */
function leanPlan(h, xs, L) {
  const C = h.rules.framing.house.storey.setback, F = L.F, P = (a, x) => F.xy(a, L.X(x), 0).slice(0, 2), verge = 90;
  const line = (x, a0 = L.a0, a1 = L.a1) => [P(a0, x), P(a1, x)];
  return {
    poly: [P(L.a0 - verge, -L.ov), P(L.a1 + verge, -L.ov), P(L.a1 + verge, L.xw), P(L.a0 - verge, L.xw)],
    abutment: line(L.xw, L.a0 - verge, L.a1 + verge), eaves: line(-L.ov, L.a0 - verge, L.a1 + verge), plate: line(L.pw / 2), ledger: line(L.xw - 22.5),
    down: F.xy(0, -L.sg, 0).slice(0, 2), axis: F.alongY ? 0 : 1, rafters: xs.map((a) => a + 22.5), pitch: L.pitch, rafter: `45x${L.hr}`, cls: clsOf(h, L.hr), spacing: C.rafter_spacing_mm,
    ledgerSection: C.ledger, plateSection: C.wall_plate, wall: L.upper, eavesWall: L.wall, across: !!L.across,
  };
}

/**
 * Studs over each gable wall under the end rafter, on the rim joist; the cladding and wind barrier of the triangle. A warm
 * lean-to turns them (rules warm_gable_stud) inwards from the end rafter for the wool between them.
 */
function gableTriangles(h, fl, xs, warm, L) {
  const { b } = h, F = L.F, X = L.X, U = L.U, P = (a, x, z) => F.xy(a, X(x), z), C = h.rules.framing.house.storey.setback;
  const gd = warm ? leanWarmBuildUp(h, L.hr).gst : 45, sec = warm ? C.warm_gable_stud : '45x70', sx = warm ? 45 : 70;
  let m2 = 0;
  for (const [e, a] of [[0, xs[0]], [1, xs.at(-1)]]) {
    const g0 = e ? a + 45 - gd : a, gc = a + 22.5;
    for (let x = L.pw + 300; x + sx < L.xw - 45 - 10; x += 600) {
      const zt = U(x);
      if (zt - L.zJ < 150) continue;
      b.box({ name: 'Gable stud of the lean-to roof', role: ROLE.gableStud, section: sec, min: P(g0, x, L.zJ), max: P(g0 + gd, x + sx, zt), ...STRUCT, element: `lean/gable/${e}/${Math.round(x)}`, note: warm ? 'turned, on the rim joist and the joists of the gable wall, its outer edge under the end rafter; wool between the studs, the wind barrier and the cladding outside, vapour barrier and plasterboard inside' : 'on the rim joist of the gable wall, under the end rafter; carries the wind barrier and the cladding of the triangle' });
      b.screw({ pos: P(gc, x + sx / 2, L.zJ + 40), dir: [0, 0, -1], through: 40, receive: fl.depth, penetration: 35, type: 'structural_screw_5', label: 'lean-to gable stud – rim joist (toe screw)' });
      b.screw({ pos: P(gc, x + sx / 2, zt - 40), dir: [0, 0, 1], through: 50, receive: L.hr, penetration: 50, type: 'structural_screw_5', label: 'lean-to gable stud – end rafter (toe screw)' });
    }
    m2 += ((L.xh * (U(L.xh) - L.zJ + L.zP - L.zJ)) / 2) / 1e6;
  }
  const g = h.walls.find((w) => w.exterior && Math.abs(F.ac(w.a)[1] - F.ac(w.b)[1]) > 1), cl = g?.layers.find((l) => l.kind === 'cladding');
  if (cl) {
    const id = materialId(b.cat, cl), zb = fl.zTop, top = (x) => U(x) + L.hr / L.ca;
    b.quantity(id, m2, 'the triangles of the lean-to roof over the gable walls');
    // the cladding of each triangle in the plane of the gable's cladding, from the top of the floor zone up under the barge board
    for (const [a, k] of [[L.a0 + cl.p, 1], [L.a1 - cl.q, -1]]) b.shape({ name: 'Cladding of the lean-to triangle', role: ROLE.cladding, poly: [[0, zb], [L.xw, zb], [L.xw, top(L.xw)], [0, top(0)]].map(([x, z]) => P(a, x, z)), n: F.xy(k, 0, 0), axis: F.xy(0, 1, 0), t: cl.t, colour: b.cat.material(id)?.colour ?? '#b8925a', layer: 'cladding' });
  }
  b.quantity(windBarrier(h.project).id, m2, 'the triangles of the lean-to roof over the gable walls, behind the cladding');
  b.quantity('batten_28x70', (m2 / 0.6) * 1.1, 'cavity battens in the triangles of the lean-to roof');
  L.gableM2 = m2;
}

/**
 * The covering (boarding, underlay, battens, covering) as on the main roof, the fascia at the eaves and the abutment
 * flashing against the upper wall; quantities. Returns the eaves run for the gutter.
 */
function leanCovering(h, hU, fl, L) {
  const { b, rules } = h, C = rules.framing.house.storey.setback, F = L.F, X = L.X, sg = L.sg;
  const cov = rules.framing.house_roof.coverings[h.project.building.roof.covering], sa = Math.sin(Math.atan(L.tan));
  const top = (x) => L.U(x) + L.hr / L.ca, verge = 90, aL = L.a0 - verge, aR = L.a1 + verge, n = F.xy(0, -sg * sa, L.ca);
  const plane = (name, role, x0, x1, off, t, colour, layer = 'roof') => b.shape({ name, role, poly: [[aL, x0], [aR, x0], [aR, x1], [aL, x1]].map(([a, x]) => { const p = F.xy(a, X(x), top(x)); return p.map((v, i) => v + n[i] * off); }), n, axis: F.xy(1, 0, 0), t, colour, layer });
  const boarding = cov.boarding ? Number(cov.boarding.split('x')[0]) : 0;
  if (boarding) plane('Roof boarding of the lean-to roof (råspont)', ROLE.roofBoarding, -L.ov, L.xh, 0, boarding, '#c9a877');
  plane(`Covering of the lean-to roof (${h.project.building.roof.covering.replace(/_/g, ' ')})`, ROLE.roofCovering, -L.ov, L.xh, L.build - cov.tile_mm, cov.tile_mm, cov.colour);
  // the abutment flashing: on the covering and up the wind barrier of the upper wall, behind the cladding
  plane('Abutment flashing of the lean-to roof (vägganslutningsplåt)', ROLE.facadeFlashing, L.xh - 150, L.xh, L.build, 1, '#3d4247');
  const zw = L.zRoof - 40, zt = L.zRoof + C.flashing_up_mm, xf = L.xw - 1;
  b.shape({ name: 'Abutment flashing of the lean-to roof (vägganslutningsplåt)', role: ROLE.facadeFlashing, poly: [[aL, zw], [aR, zw], [aR, zt], [aL, zt]].map(([a, z]) => F.xy(a, X(xf), z)), n: F.xy(0, -sg, 0), axis: F.xy(1, 0, 0), t: 1, colour: '#3d4247', layer: 'roof' });
  const zf = L.U(-L.ov), fh = Math.round(L.hr + 30);
  b.shape({ name: 'Fascia of the lean-to roof', role: ROLE.fascia, poly: [[aL, zf - 10], [aR, zf - 10], [aR, zf - 10 + fh], [aL, zf - 10 + fh]].map(([a, z]) => F.xy(a, X(-L.ov - 22), z)), n: F.xy(0, sg, 0), axis: F.xy(1, 0, 0), t: 22, colour: '#e8e4da', layer: 'cladding' });
  const len = (aR - aL) / 1000, m2 = (len * (L.xh + L.ov)) / L.ca / 1000;
  if (boarding) b.quantity('roof_boarding_23', m2, `lean-to roof ${m2.toFixed(1)} m²`);
  b.item('roof_underlay', underlay(rules.framing.underlay, [{ m2, up: (L.xh + L.ov) / L.ca }]).rolls, `lean-to roof ${m2.toFixed(1)} m² + overlap, turned up the upper wall behind the flashing`);
  if (cov.counter_batten) b.quantity('counter_batten_25', m2 / 0.6, 'lean-to roof, along the slope over each rafter');
  if (cov.batten) b.quantity('tile_batten_38', m2 / (cov.batten_spacing_mm / 1000), `lean-to roof, c/c ${cov.batten_spacing_mm}`);
  const c = h.project.building.roof.covering;
  if (c === 'concrete_tiles') b.quantity('concrete_tile', m2, `lean-to roof ${m2.toFixed(1)} m²`);
  if (c === 'sheet_metal') b.quantity('roof_sheet', m2, `lean-to roof ${m2.toFixed(1)} m²`);
  if (c === 'shingles') { b.item('shingles', Math.ceil((m2 * 1.1) / 2), `lean-to roof ${m2.toFixed(1)} m² + 10 %`); b.item('drip_edge', Math.ceil((len + 2 * (L.xh + L.ov) / L.ca / 1000) / 1.9), 'lean-to roof: eaves and verges'); }
  const verges = (2 * (L.xh + L.ov)) / L.ca / 1000;
  b.quantity('fascia_board', len + verges, 'lean-to roof: fascia along the eaves, barge boards on the triangles');
  if (c !== 'shingles') b.quantity('verge_flashing', verges, 'lean-to roof: along the verges');
  b.quantity('abutment_flashing', len, `where the lean-to roof meets wall ${L.upper} (vägganslutning), ${C.flashing_up_mm} mm up behind its cladding`);
  b.quantity('eaves_flashing', len, 'lean-to roof: on the boarding along the eaves, down into the gutter');
  L.m2 = m2;
  return { sd: -sg, u: aL, v: aR, c: X(-L.ov), z: top(-L.ov), depth: L.hr, tan: L.tan, build: L.build, reach: L.xh + L.ov, covering: c, lean: true, facade: L.ce, ...(L.across ? { across: true, frame: { ridge: F.alongY ? 'x' : 'y', strip: { a0: L.a0, a1: L.a1, c0: L.ce, c1: L.ce } } } : {}) };
}

/**
 * The cold attic of the lean-to over the ceiling of the strip: loose-fill on the joists up to the rules' depth where the
 * rafters leave room (a ventilation gap under them), the vapour barrier under the joists, wind deflectors at the eaves,
 * ventilation in at the eaves and out through grilles high in the triangles. Sets L.fill (thickness over the depth) and
 * L.ceilingM2 for the energy balance.
 */
function leanAttic(h, hU, fl, xs, L) {
  const { b, rules } = h, C = rules.framing.house.storey.setback, Ci = rules.framing.house_roof.ceiling, F = L.F, X = L.X;
  const ins = h.project.building.roof.insulation ?? Ci.insulation_mm;
  const hi = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q))));
  const x0 = hi, x1 = L.d + (L.cw - L.cs) * L.sg, n = 12;
  const fill = Array.from({ length: n }, (_, i) => { const x = x0 + ((x1 - x0) * (i + 0.5)) / n; return Math.max(0, Math.min(ins, L.U(Math.min(x, L.xh)) - C.vent_gap_mm - fl.z0)); });
  const mean = fill.reduce((s, t) => s + t, 0) / n, A = ((L.a1 - L.a0 - 2 * hi) * (x1 - x0)) / 1e6;
  b.shape({ name: `Loose-fill on the ceiling of the lean-to attic (${Math.round(mean)} mm on average)`, role: ROLE.looseFill, poly: [[L.a0 + hi, x0], [L.a1 - hi, x0], [L.a1 - hi, x1], [L.a0 + hi, x1]].map(([a, x]) => F.xy(a, X(x), fl.z0)), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: mean, colour: '#f3d36b', layer: 'insulation', opacity: 0.3 });
  b.shape({ name: 'Vapour barrier under the ceiling joists of the lean-to attic', role: ROLE.vapourBarrier, poly: [[L.a0 + hi, x0], [L.a1 - hi, x0], [L.a1 - hi, x1], [L.a0 + hi, x1]].map(([a, x]) => F.xy(a, X(x), fl.z0 - 0.2)), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: 0.2, colour: '#9fc3d6', layer: 'sheets', opacity: 0.5 });
  b.quantity('loose_fill_wool', (A * mean) / 1000, `on the ceiling under the lean-to roof, ${Math.round(Math.min(...fill))}–${Math.round(Math.max(...fill))} mm between and over the joists (cold attic)`);
  b.quantity('vapour_barrier_pe', A * 1.1, 'under the ceiling joists of the strip under the lean-to roof, lapped onto the vapour barrier of the walls');
  b.quantity('vapour_barrier_tape', A / 2.5, 'laps of the ceiling under the lean-to roof');
  b.quantity('wind_deflector', Math.ceil((xs.length - 1) / 2), 'between the lean-to rafters over the wall plate (one piece cut in two per bay of 600)');
  if (h.project.heated) {
    b.quantity('eaves_vent', (L.a1 - L.a0) / 1000, 'the inlet of the lean-to attic along its eaves');
    b.quantity('gable_vent', 2 * Math.max(1, Math.ceil((L.d / 1000) * 0.5)), 'the outlet of the lean-to attic: high in both triangles at the upper wall (practice)');
  }
  L.fill = fill; L.ceilingM2 = A; L.fillMean = mean; L.ins = ins;
  b.infoLine('Ceiling under the lean-to roof', `${A.toFixed(1)} m², ${Math.round(Math.min(...fill))}–${Math.round(Math.max(...fill))} mm loose-fill on the joists (${Math.round(mean)} mm on average, ${C.vent_gap_mm} mm of air under the rafters), cold attic ventilated at the eaves and through the triangles`);
}
