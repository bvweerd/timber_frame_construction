// The verge: the overhang of the roof at a gable. A batten 45 × 70 (vindskiveläkt) under the råspont along its edge takes the
// barge board; the underside is open (the råspont in sight, painted) or boxed in with the eaves (roof.eaves): boards from
// that batten to a second one at a ventilation gap from the cladding, and the end of the boxed eaves closed. The check:
// the råspont cantilevers from the gable truss or rafter with the snow, or a person at the edge. At a step to a lower roof
// strip the edge runs just past the cladding of the gable there (step_mm), always open.
// Under a roof on rafters (ridge beam, floor as tie, attic trusses) the gable wall ends under the end rafter: rafterBand
// carries its wind barrier, battens and cladding on over that rafter to the råspont.
import { ROLE } from '../../core/roles.js';
import { result } from './bracing.js';
import { cladShape, windBarrier } from './facade.js';
import { LOWEST_CLASS } from '../../core/catalog.js';

const WHITE = '#f1ede4', r2 = (x) => Math.round(x * 100) / 100;

/**
 * @param {any} h @param {any} R @param {any} out the result of buildRoof: vergeRuns (rooflayers.js) @param {{ lo: number, boxed: boolean, E: any, level: number | null }} o
 *   lo the thickness of the layers outside the framing · E rules house_roof.eaves_finish · level: the height of level boards under the eaves
 * @returns {number} m² of underside
 */
export function verge(h, R, out, { lo, boxed, E, level }) {
  rafterBand(h, R, out, lo);
  const { b } = h, A = R.A, ca = R.ca, V = E.verge, [bw, bd] = V.batten.split('x').map(Number);
  let m2 = 0, battens = 0, closing = 0;
  for (const r of out.vergeRuns ?? []) {
    const { a, dir, cm, ce, zT, wall } = r, w = r.step ? V.step_mm : R.ovG - lo, L = Math.abs(cm - ce) / ca, sd = Math.sign(ce - cm);
    if (w < bw) continue;
    // a board or batten in a plane square to the ridge, from depth p to q under the råspont, t thick from x inwards
    const strip = (name, role, x, t, p, q, c0, c1, colour) => b.shape({ name, role, poly: [[c0, p], [c1, p], [c1, q], [c0, q]].map(([c, d]) => A.p(x + (dir > 0 ? -t : 0), c, zT(c) - d / ca)), n: R.F.along, axis: A.d(0, sd * ca, -sd * R.tan * ca), t, colour, layer: 'cladding' });
    strip('Barge board (vindskiva)', ROLE.bargeBoard, a + dir * 22, 22, -r.bt, 145 - r.bt, cm, ce, WHITE);
    strip('Verge batten (vindskiveläkt)', ROLE.bargeFiller, a, bw, 0, bd, cm, ce, '#d9b36c');
    battens += L;
    // the boxed eaves run on to the edge: the boards of the verge stop at the wall line
    const cw = wall + sd * lo;
    m2 += (w * (boxed && !r.step ? Math.abs(cm - cw) / ca : L)) / 1e6;
    if (!boxed || r.step) continue;
    const xi = a - dir * (w - E.vent_gap_mm), end = r.depth;
    strip('Verge batten at the wall', ROLE.bargeFiller, xi + dir * bw, bw, 0, bd, cm, cw, '#d9b36c');
    battens += Math.abs(cm - cw) / ca;
    b.shape({ name: 'Boarding under the verge', role: ROLE.soffit, poly: [[a, cm], [a, cw], [xi, cw], [xi, cm]].map(([x, c]) => A.p(x, c, zT(c) - bd / ca)), n: A.d(0, -sd * R.tan * ca, -ca), axis: A.d(0, sd * ca, -sd * R.tan * ca), t: 22, colour: WHITE, layer: 'cladding' });
    // the box of the eaves closed at the gable: beside the overhang, and on the wall line up to the boards of the verge
    const top = (c) => zT(c) - (145 - r.bt - 20) / ca, low = (c) => (level ?? zT(c) - end / ca) - 22, x0 = a - (dir > 0 ? 22 : 0);
    const board = (poly, n, axis) => b.shape({ name: 'Closing board of the boxed eaves', role: ROLE.soffit, poly, n, axis, t: 22, colour: WHITE, layer: 'cladding' });
    const side = [[cw, low(cw)], [ce, low(ce)], [ce, Math.max(low(ce) + 1, top(ce))], [cw, top(cw)]];
    if (top(cw) > low(cw) + 10) board(side.map(([c, z]) => A.p(x0, c, z)), R.F.along, A.d(0, sd, 0));
    const zv = zT(cw) - bd / ca;
    board([[a, zv], [xi, zv], [xi, low(cw)], [a, low(cw)]].map(([x, z]) => A.p(x, cw, z)), A.d(0, sd, 0), R.F.along);
    closing += ((Math.abs(ce - cw) * (Math.max(0, top(cw) - low(cw)) + Math.max(0, top(ce) - low(ce)))) / 2 + w * (zv - low(cw))) / 1e6;
  }
  if (!battens) return 0;
  b.quantity('verge_batten_45x70', battens / 1000, boxed ? 'under the råspont along the verges for the barge board, and at the wall for the boards under the verge' : 'under the råspont along the verges, for the barge board');
  if (boxed) b.quantity('cladding_panel_22x120', m2 + closing, 'boarding under the verges, and closing the boxed eaves at the gables');
  if (boxed) b.quantity('eaves_vent', battens / 2000, 'mesh over the ventilation gap in the boarding under the verges');
  check(h, R, V);
  return m2 + (boxed ? closing : 0);
}

/**
 * The outside of the gable over the end rafter, from its underside to the råspont, along both slopes: without it the
 * wool between the last two rafters would lie open to the wind. The gables of trusses are clad up to the råspont already
 * (roofgable.js). @param {any} h @param {any} R @param {any} out @param {number} lo
 */
function rafterBand(h, R, out, lo) {
  if (!R.ridgeBeam && !(R.tie && !R.coldTie)) return;
  const { b } = h, A = R.A, clad = h.walls.find((w) => w.exterior)?.layers.find((l) => l.kind === 'cladding'), barrier = windBarrier(h.project);
  if (!clad) return;
  const board = Math.min(lo, clad.t ?? 22), note = 'over the end rafters at the gables, up to the råspont';
  let m2 = 0;
  for (const { cm, zT, wall: end, line, at, dir, depth, past } of out.vergeRuns ?? []) {
    const wall = line ?? end;                                   // at a step the run itself goes on over the eaves
    if (Math.abs(cm - wall) < 1) continue;
    const band = (x, t) => ({ poly: [[wall, zT(wall) - depth / R.ca], [cm, zT(cm) - depth / R.ca], [cm, zT(cm)], [wall, zT(wall)]].map(([c, z]) => A.p(at + dir * (past + x) - (dir > 0 ? t : 0), c, z)), n: R.F.along, axis: [0, 0, 1], t });
    cladShape(b, { name: 'Gable cladding', role: ROLE.cladding, ...band(lo, Math.max(1, board)), colour: '#c8b48c', layer: 'cladding' }, A.d(dir, 0, 0)).strip = true;
    if (lo > board + barrier.t) b.shape({ name: 'Wind barrier (gable)', role: ROLE.windBarrier, ...band(barrier.t, barrier.t), colour: '#e9e4da', layer: 'sheets' });
    m2 += (Math.abs(cm - wall) * depth) / R.ca / 1e6;
  }
  if (m2 < 0.01) return;
  b.quantity(`cladding_panel_${clad.board}`, m2, note);
  b.quantity(barrier.id, m2, note);
  b.quantity('batten_28x70', (m2 / 0.6) * 1.1, `nailing battens of the cladding ${note}`);
}

/** The råspont out over the gable, per metre along the slope: snow and its own weight, or a person on the batten at the edge. */
function check(h, R, V) {
  const S = h.rules.structure, m = S.timber[LOWEST_CLASS], gd = S.safety.gamma_d[h.loads.safetyClass], C = S.combination, l = R.ovG / 1000, t = Number(R.cov.boarding.split('x')[0]);
  const g = S.dead_loads.roof[R.roof.covering] ?? 0.6, W = (1000 * t * t) / 6, k = S.timber.kmod[2], kh = Math.min(m.kh_max, (m.kh_ref / t) ** m.kh_exp);
  // per m² along the slope: across the boards only the part square to it; the barge board and its batten at the edge
  const own = (g * R.ca * l * l) / 2 + V.edge_kn_m * R.ca * l, snow = (h.loads.snow.s * R.ca * R.ca * l * l) / 2, man = (S.imposed.roof_access.Q * R.ca * l) / (V.spread_mm / 1000);
  const sig = (M) => (gd * M * 1e6) / W, row = (what, ref, M, dur) => { const f = (k[dur] * kh * m.f_m_k) / m.gamma_M; return { check: what, ref, value: r2(sig(M)), limit: r2(f), u: sig(M) / f, unit: 'N/mm²' }; };
  result(h.b, 'joint', 'Overhang of the roof at the gables', `råspont ${t} mm cantilevering ${Math.round(R.ovG)} mm from the gable truss or rafter`, [
    row('bending under snow', 'EN 1995-1-1 6.1.6', C.g_610b * own + C.q * snow, S.snow.duration),
    row(`bending under a person at the edge (${S.imposed.roof_access.Q} kN, spread over ${V.spread_mm} mm by the batten)`, 'BFS 2024:6 17 §', C.g_610b * own + C.q * man, S.imposed.roof_access.duration),
  ], 'a smaller overhang at the gables, or noggins (utstickare) back to the second truss.', 'strength.verge');
}
