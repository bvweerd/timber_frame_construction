// A lean-to roof on rafters (*pulpettak mot befintlig vägg* on rafters; roof.structure 'ridge_beam', monorafters.js):
// the rafters run from the low wall, over the purlins, to a ledger (*bärregel*) screwed into the studs of the existing
// wall – there is no new high wall and no knee wall. The ledger's top lies under the rafters' inner bearing edge; each
// rafter sits on it (its top edge planed to the pitch, or the rafter notched, hak) with a screw from above and a rafter anchor, its end 10 mm
// short of the existing wall (the underlay turned up, movement). The ledger carries the high reaction of the rafters
// into the existing wall: screws by rule house_roof.lean_to as under trusses (monoroof.js ledger); the engineer checks
// the existing wall. The abutment flashing (rooflayers.js) covers the joint.
import { seatOf } from './rafternotch.js';
import { LEAN_GAP, ledgerRow, sizeLedger } from './leanledger.js';
import { leanBeam } from './leanbeam.js';
import { clsOf } from '../common.js';
import { leanWall } from './leanwall.js';

/** The gap between the high end of the rafters and the face of the existing wall. */
export const RAFTER_GAP = LEAN_GAP;

/**
 * The support of the rafters at the high side, built, in the shape monorafters.js uses for the knee wall: the outer
 * edge of the bearing (cw), its inner edge (cIn), its top (zK), the seat width (t). roof.leanSupport as under trusses:
 * the ledger on the existing wall (default), a glulam beam on posts of its own beside it (leanbeam.js) or a stud wall of
 * its own (leanwall.js), their tops under the bearing edge of the rafters. null where the support could not be built.
 */
export function leanSupport(h, R, g, info) {
  const { s, zU } = g, k = s.mono, line = k > 0 ? s.c1 : s.c0, how = R.roof.leanSupport ?? 'ledger', L = h.rules.framing.house_roof.lean_to;
  const side = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q))));
  const base = { lean: how, k, hr: info.rafter.depth, w: { id: s.lean.wall }, high: info.high, a0: s.a0 + side, a1: s.a1 - side };   // its extent: the end rafters stand on the gable walls
  const topAt = (cIn, t) => zU(cIn) + (R.notch ? seatOf(R, t).dv : 0);
  if (how === 'ledger') {
    const each = info.high * 1e-6 * h.rules.framing.roof.rafter_spacing_mm, X = sizeLedger(h, { G: h.loads.gRoof * each, Q: h.loads.snow.s * each, what: 'a rafter', chord: clsOf(h, info.rafter.depth) }), t = X.width;
    const K = { ...base, X, cw: line, cIn: line - k * t, t, zK: topAt(line - k * t, t), under: X.depth };
    leanLedger(h, R, g, K); return K;
  }
  const cOut = line - k * L.beam_gap_mm, width = info.high;
  const x = how === 'posts' ? leanBeam(h, R, g, [], { width, topOf: (bw) => topAt(cOut - k * bw, bw) }) : leanWall(h, R, g, [], { width, topOf: (d) => topAt(cOut - k * d, d) });
  return x ? { ...base, cw: x.cOut, cIn: x.cIn, t: Math.abs(x.cOut - x.cIn), zK: x.top, under: x.under } : null;   // under: the depth the screws from the rafters go into
}

/**
 * The ledger: one member (or pieces within the stock, joined over a stud of the existing wall) between the gable walls,
 * screwed into every stud of the existing wall (c/c of the rule, assumed); the load on it is the reaction of the
 * rafters at the high side (ULS 6.10b). Messages for the engineer, like the ledger under trusses.
 */
function leanLedger(h, R, g, K) {
  const { b, rules } = h, { s } = g, A = R.A, k = s.mono, L = rules.framing.house_roof.lean_to, { section, depth: dl, groups, per, step, N } = K.X, sp = rules.framing.roof.rafter_spacing_mm;
  const side = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q)))), a0 = s.a0 + side, a1 = s.a1 - side;
  const max = b.cat.maxLengthOf(groups[0], section) - 2 * b.cat.endTrim - b.cat.kerf, n = Math.ceil((a1 - a0) / max);
  const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? a0 : i === n ? a1 : a0 + Math.round(((a1 - a0) * i) / n / L.stud_spacing_mm) * L.stud_spacing_mm));
  cuts.slice(1).forEach((x1, i) => A.box('Ledger on the existing wall (bärregel)', section, [cuts[i], Math.min(K.cIn, K.cw), K.zK - dl], [x1, Math.max(K.cIn, K.cw), K.zK], { groups, origin: 'rule:house_roof.lean_to', role: 'beam', element: `roof/${s.id}/lean/ledger${n > 1 ? `/${i}` : ''}`, note: `screwed into every stud of the existing wall; its top edge planed to the pitch, the rafters sit on it${n > 1 ? '; pieces joined over a stud' : ''}` }));
  const V = (N * 1000) / sp, c0 = K.cIn;
  for (let a = a0 + L.stud_spacing_mm / 2; a < a1 - 100; a += L.stud_spacing_mm) for (let i = 0; i < per; i++) {
    A.screw([a, c0, K.zK - dl / 2 + (i - (per - 1) / 2) * step], [0, k, 0], { through: K.t + L.cladding_mm, penetration: L.penetration_mm, type: L.screw, label: 'ledger – stud of the existing wall', existing: true });
  }
  ledgerRow(h, K.X, s.lean.wall, sp);
  b.message('info', `Lean-to roof on rafters: the ledger ${section} on the existing wall ${s.lean.wall}, its top ${Math.round(K.zK - h.H)} mm above the top plates, carries the high end of the rafters, ${V.toFixed(1)} kN/m (ULS); ${per} screws ${b.cat.fasteners.screws[L.screw].diameter} mm into every stud of the existing wall (c/c ${L.stud_spacing_mm} assumed, ${L.fv_rd_kN} kN each). The structural engineer checks that the existing wall and its foundation carry it, and how it is fixed to the studs actually found.`, 'roof.lean');
  b.infoLine('Lean-to roof on rafters against the existing wall', `ledger ${section} × ${((a1 - a0) / 1000).toFixed(2)} m, its top ${Math.round(K.zK)} mm above the slab; the existing cladding removed along it, the ledger screwed through the wind barrier into each stud; the rafters on it ${RAFTER_GAP} mm short of the wall; the abutment flashing over the top of the roof, under the existing cladding; the sloping ceiling insulated between the rafters, its vapour barrier taped to the existing wall.`);
}
