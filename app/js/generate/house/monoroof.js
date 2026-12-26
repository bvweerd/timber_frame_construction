// A mono-pitch roof (*pulpettak*) on factory mono trusses (*pulpettakstolar*): one plane from the low eaves to the high
// side, over a rectangular plan (one storey, or over the upper storey of two). The eaves walls are the same height: each truss stands on both with its
// bottom chord, and at the high side a tall end post carries the top chord up – the truss maker designs it. Between
// the end posts studs and noggins carry the wind barrier and the cladding of the high side; its top edge gets a
// flashing (*pulpettaksplåt*) over the fascia. The strip carries `mono`: +1 high at c1, −1 high at c0.
// On rafters (roof.structure 'ridge_beam') see monorafters.js: purlins in the gables, a knee wall on the high wall.
// A lean-to roof (*pulpettak mot befintlig vägg*): an extension whose existing wall runs along the ridge has its high
// side there. The trusses rest on a ledger (*bärregel*) screwed into the studs of the existing wall at the height of the
// top plates; the roof ends against that wall under an abutment flashing. The strip carries `lean` (the existing wall).
import { spacedPositions } from '../common.js';
import { leanWall } from './leanwall.js';
import { leanBeam } from './leanbeam.js';
import { ROLE } from '../../core/roles.js';
import { trussShapes } from './trussshape.js';
import { exposure } from './roofgable.js';
import { carryUp } from './eavescladding.js';
import { frameOf } from './roofplan.js';

/** The roof strips of a mono-pitch roof, all high on the side the project names (against an existing wall: one rectangle). @param {any} h */
export function markMono(h) {
  const roof = h.project.building.roof, s = h.strips[0];
  if (roof.shape !== 'mono' || !s) return;
  for (const x of h.strips) x.mono = roof.high === 'c0' ? -1 : 1;
  if (h.strips.length !== 1 || h.outline.length !== 4) return;
  // an existing wall along the ridge: the high side of a lean-to roof, unless the project puts the high side elsewhere
  const F = frameOf(roof.ridge ?? 'x'), along = (h.existing ?? []).filter((w) => Math.abs(F.ac(w.a)[1] - F.ac(w.b)[1]) < 1);
  const w = along[0]; if (!w) return;
  const k = Math.abs(F.ac(w.a)[1] - s.c1) < 1 ? 1 : -1;
  s.lean = { wall: w.id, k, against: roof.high && (roof.high === 'c0' ? -1 : 1) !== k, both: along.length > 1 };
  if (!roof.high) { s.mono = k; h.b.message('info', `Lean-to roof: the existing wall ${w.id} runs along the ridge, so the roof is high on that side and falls away from the existing building (Roof → High side).`, 'roof.mono'); }
}

/** What a mono-pitch roof can be built on; errors name the way out. @param {any} h @param {any} R @returns {boolean} */
export function monoAllowed(h, R) {
  const { b } = h, roof = R.roof, s = h.strips[0], no = (text) => { b.message('error', `Mono-pitch roof: ${text}`, 'roof.mono'); return false; };
  if (!s?.mono) return no('generated for a plan in strips along the ridge; choose a gable roof for this plan.');
  const structure = roof.structure ?? 'trusses';
  if (structure !== 'trusses' && structure !== 'ridge_beam') return no('built on factory mono trusses (pulpettakstolar) or on rafters (the ridge-beam structure: rafters on purlins and a knee wall) so far; choose one of those as the roof structure.');
  if (h.strips.length > 1 && structure !== 'trusses') return no('over an L-shaped plan built on factory mono trusses so far; choose trusses as the roof structure, or a gable roof.');
  if (h.strips.length > 1 && h.existing?.length) return no('against an existing building generated over a rectangular plan; choose a gable roof.');
  if (h.strips.some((x) => x.ends.some((e) => e?.existing))) return no('the roof ends against an existing building there; choose a gable roof.');
  if (s.lean?.both) return no('existing walls on both eaves sides: a roof between two buildings is not generated.');
  if (s.lean?.against) return no(`the low eaves would lie against the existing wall ${s.lean.wall}: its water and snow would run against the building; set the high side to that wall.`);
  if (roof.trussSupport === 'interior') return no('mono trusses on an interior support are not generated; set the truss support to "eaves to eaves".');
  if ((roof.heel ?? 0) > 0) return no('a raised heel is not generated under a mono-pitch roof; set it to 0.');
  if (roof.loft) return no('a storage loft is not generated under a mono-pitch roof; switch it off.');
  return true;
}

/** The plan line of the high side, with the overhang: the "ridge" of the roof plan and the top of the covering. */
export const highEdge = (s, R) => (s.mono > 0 ? s.c1 + (s.lean ? -LEAN_GAP : R.ov) : s.c0 - (s.lean ? -LEAN_GAP : R.ov));

/** The gap between the high end of the trusses and the face of the existing wall (room for the underlay turned up and movement). */
const LEAN_GAP = 10;

/** Mono trusses of the strip as drawn shapes, a truss anchor at each bearing, the order line. */
export function monoTrusses(h, R, g) {
  const { b, H, rules } = h, T = R.HR.truss, { s, zU } = g, D = s.c1 - s.c0, A = R.A, k = s.mono;
  const C = (x) => (k > 0 ? s.c0 + x : s.c1 - x), Z = (x) => zU(C(x));                 // x from the low wall up the slope
  const hb = Number(T.bottom_chord.split('x')[1]), tw = Number(T.web.split('x')[1]), sp = rules.framing.roof.truss_spacing_mm;
  const xs = spacedPositions(s.a0, s.a1, 45, sp), { shape, bar } = trussShapes(h, R), top = (x) => Z(x) + R.hT / R.ca;
  const exposed = [0, 1].map((e) => exposure(h, R, g, e).length > 0);
  xs.forEach((a, i) => {
    const gable = (i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]);
    const P = (pts) => pts.map(([x, z]) => [C(x), z]);
    shape(['Truss bottom chord', ROLE.trussBottomChord], a, P([[0, H], [D - (s.lean ? LEAN_GAP : 0), H], [D - (s.lean ? LEAN_GAP : 0), H + hb], [hb / R.tan, H + hb]]));
    const hi = s.lean ? D - LEAN_GAP : D + R.ov;
    shape(['Truss top chord', ROLE.trussTopChord], a, P([[-R.ov, Z(-R.ov)], [hi, Z(hi)], [hi, top(hi)], [-R.ov, top(-R.ov)]]));
    // the tall end on the high wall, under the top chord
    const e1 = s.lean ? D - LEAN_GAP : D;
    shape(['Truss end post', ROLE.trussHeelPost], a, P([[e1 - tw, H + hb], [e1, H + hb], [e1, Z(e1)], [e1 - tw, Z(e1 - tw)]]));
    // N webs: posts at the third points, diagonals from the foot of each post up to the next panel point
    for (const x of [D / 3, (2 * D) / 3]) bar(['Truss web', ROLE.trussWeb], a, [C(x), H + hb], [C(x), Z(x)]);
    for (const [x0, x1] of [[D / 3, (2 * D) / 3], [(2 * D) / 3, e1 - tw]]) bar(['Truss web', ROLE.trussWeb], a, [C(x0), H + hb], [C(x1), Z(x1)]);
    if (gable) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar(['Gable truss stud', ROLE.gableTrussStud], a, [c, H + hb], [c, zU(c)]);
    for (const c of [C(60), C(D - 60 - (s.lean ? LEAN_GAP : 0))]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: s.lean ? 'each truss to the top plate and to the ledger on the existing wall' : 'each truss to the top plate, both bearings' });
    const span = Math.round(D), note = s.lean
      ? `mono-pitch truss (pulpettakstol) for a lean-to roof: span ${span} mm (outside of the framing to the existing wall), pitch ${R.pitch}°, end post ${Math.round(Z(D) - H)} mm on the ledger at the existing wall, overhang ${R.ov} mm at the low eaves only, c/c ${sp}`
      : `mono-pitch truss (pulpettakstol): span ${span} mm (outside of the framing), pitch ${R.pitch}°, end post ${Math.round(Z(D) - H)} mm at the high wall, overhang ${R.ov} mm both sides, c/c ${sp}`;
    b.unit(gable ? 'gable_truss' : 'roof_truss', span, 1000, note, `mono, span ${span} mm, ${R.pitch}°`);
  });
  if (s.lean && R.roof.leanSupport === 'posts') leanBeam(h, R, g, xs); else if (s.lean && R.roof.leanSupport === 'wall') leanWall(h, R, g, xs); else if (s.lean) ledger(h, R, g, xs); else highSide(h, R, g, xs);
  if (s.lean) b.infoLine('Truss order, mono-pitch roof', `${xs.length} mono trusses (pulpettakstolar, N webs), span ${Math.round(D)} mm, pitch ${R.pitch}°, overhang ${R.ov} mm at the low eaves, none at the existing wall, the end post ${Math.round(Z(D) - H)} mm on the ledger at the existing wall; the truss maker designs them for the loads on the drawing (snow ${h.loads.snow.s.toFixed(2)} kN/m²).`);
  else b.infoLine('Truss order, mono-pitch roof', `${xs.length} mono trusses (pulpettakstolar, N webs), span ${Math.round(D)} mm, pitch ${R.pitch}°, overhang ${R.ov} mm at both eaves, the end post ${Math.round(Z(D) - H)} mm on the high wall; the truss maker designs them for the loads on the drawing (snow ${h.loads.snow.s.toFixed(2)} kN/m²).`);
}

/**
 * The high side between the end posts: a noggin between the top chords at the wall line and a stud under it in the
 * middle of each bay (c/c 600 with the end posts); the wind barrier and the cladding carried up to the top chords.
 */
function highSide(h, R, g, xs) {
  const { b, H } = h, { s, zU } = g, A = R.A, k = s.mono, cw = k > 0 ? s.c1 : s.c0, d = 95, inner = cw - k * d, nog = cw - k * 45;
  const zTop = zU(cw) + R.hT / R.ca, nTop = Math.min(zU(nog), zU(cw)) + R.hT / R.ca, nBot = nTop - 95, STRUCT = { groups: ['structural'], origin: 'rule:roof.mono' };
  xs.slice(1).forEach((a1, i) => {
    const a0 = xs[i] + 45, m = (a0 + a1) / 2;
    A.box('Mono high-side noggin', '45x95', [a0, Math.min(nog, cw), nBot], [a1, Math.max(nog, cw), nTop], { ...STRUCT, role: ROLE.gableStud, element: `roof/${s.id}/mono/noggin/${i}`, note: 'between the top chords at the high wall' });
    A.box('Mono high-side stud', '45x95', [m - 22.5, Math.min(inner, cw), H], [m + 22.5, Math.max(inner, cw), nBot], { ...STRUCT, role: ROLE.gableStud, element: `roof/${s.id}/mono/stud/${i}`, note: 'on the top plate, under the noggin' });
    for (const [z, dz, c] of [[H + 40, -1, cw - (k * d) / 2], [nBot - 40, 1, cw - (k * 45) / 2]]) A.screw([m, c, z], [0, 0, dz], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'mono high-side stud – top plate / noggin (toe screws)' });
    for (const [a, da] of [[a0 - 45, 1], [a1 + 45, -1]]) A.screw([a, cw - (k * 45) / 2, (nBot + nTop) / 2], [da, 0, 0], { through: 45, receive: 45, penetration: 40, type: 'structural_screw_5', label: 'mono noggin – end post of the truss', pair: true });
  });
  const m2 = carryUp(h, R, s, { name: 'Cladding of the high side (mono-pitch roof)', z0: H, z1: zTop, note: `the high side of the mono-pitch roof above the top plate`, sides: [k] });
  b.infoLine('High side, mono-pitch roof', `${(m2).toFixed(1)} m² of cladding over ${Math.round(zTop - H)} mm above the top plate along the high wall, on studs c/c 600 between the end posts; the cold attic is ventilated at the low eaves and under the high edge.`);
}

/**
 * The ledger (*bärregel*) of a lean-to roof: a 45 mm member along the existing wall between the new side walls, its top
 * at the top plates, screwed into every stud of the existing wall (rule house_roof.lean_to); the end posts of the
 * trusses stand on it. The existing wall then carries the high side of the roof: the engineer checks it.
 */
function ledger(h, R, g, xs) {
  const { b, H, rules } = h, { s } = g, A = R.A, k = s.mono, L = rules.framing.house_roof.lean_to, [, dl] = L.ledger.split('x').map(Number);
  const cw = k > 0 ? s.c1 : s.c0, c0 = cw - k * 45, side = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q)))), a0 = s.a0 + side, a1 = s.a1 - side;
  A.box('Ledger on the existing wall (bärregel)', L.ledger, [a0, Math.min(c0, cw), H - dl], [a1, Math.max(c0, cw), H], { groups: ['structural'], origin: 'rule:house_roof.lean_to', role: ROLE.beam, element: `roof/${s.id}/lean/ledger`, note: 'screwed into every stud of the existing wall; the trusses stand on it' });
  // the load on it: half the roof, dead load and snow (ULS, 6.10b)
  const S = rules.structure, D = s.c1 - s.c0, { gRoof, snow } = h.loads, V = (S.safety.gamma_d[h.loads.safetyClass] ?? 1) * (S.combination.g_610b * gRoof + 1.5 * snow.s) * (D / 2) / 1000;
  const per = Math.max(L.min_screws_per_stud, Math.ceil((V * L.stud_spacing_mm) / 1000 / L.fv_rd_kN)), rows = per;
  for (let a = a0 + L.stud_spacing_mm / 2; a < a1 - 100; a += L.stud_spacing_mm) for (let i = 0; i < rows; i++) {
    A.screw([a, c0, H - dl / 2 + (i - (rows - 1) / 2) * Math.min(60, (dl - 60) / Math.max(1, rows - 1))], [0, k, 0], { through: 45 + L.cladding_mm, penetration: L.penetration_mm, type: L.screw, label: 'ledger – stud of the existing wall', existing: true });
  }
  // each truss screwed down into the ledger besides its anchor
  for (const a of xs) A.screw([a + 22.5, c0 + (k * 22.5), H + 45], [0, 0, -1], { through: 45, receive: dl, penetration: 60, type: 'structural_screw_6', label: 'truss bottom chord – ledger (from above)' });
  b.message('info', `Lean-to roof: the ledger ${L.ledger} along the existing wall ${s.lean.wall} carries the high side of the roof, ${V.toFixed(1)} kN/m (ULS); ${per} screws ${b.cat.fasteners.screws[L.screw].diameter} mm into every stud of the existing wall (c/c ${L.stud_spacing_mm} assumed, ${L.fv_rd_kN} kN each). The structural engineer checks that the existing wall and its foundation carry it, and how it is fixed to the studs actually found.`, 'roof.lean');
  b.infoLine('Lean-to roof against the existing wall', `ledger ${L.ledger} × ${((a1 - a0) / 1000).toFixed(2)} m, its top at the top plates (${H} mm); the existing cladding removed along it, the ledger screwed through the wind barrier into each stud; the abutment flashing over the top of the roof, under the existing cladding; the cold attic ventilated at the low eaves and out through the gable triangles at the high end.`);
}
