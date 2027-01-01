// Windows and doors as bought units, checks of the building type, strength (simple), info, dimensions and steps.
// The joinery itself (Buildplans kozijn.js) is not ported yet: phase 1 buys ready-made units. docs/plan.md §11.
import { ROLE } from '../core/roles.js';
import { frameScrews } from './fixings.js';
import { openingTrim } from './house/openingtrim.js';
import { checkType, checkNeighbour, siteClimate } from './common.js';

/** Windows and doors: a unit per opening, drawn as a panel in the rough opening. @param {any} c */
export function units(c) {
  const { b, zF, openings, axes: A } = c;
  for (const [wall, list] of Object.entries(openings)) for (const o of list) {
    const door = o.kind === 'door', inset = 10;                   // rough opening = unit + 20 mm
    const P = (u, z) => A[wall].p(u, 30, zF + z);
    b.shape({ name: door ? `Door ${o.id}` : `Window ${o.id}`, role: door ? ROLE.door : ROLE.window, poly: [P(o.u0 + inset, o.z0 + (door ? 0 : inset)), P(o.u1 - inset, o.z0 + (door ? 0 : inset)), P(o.u1 - inset, o.z1 - inset), P(o.u0 + inset, o.z1 - inset)], n: A[wall].d(0, 1, 0), axis: A[wall].d(1, 0, 0), t: door ? 45 : 40, colour: door ? '#6b4a2e' : '#9cc3d8', kg: door ? 35 : 15 });
    b.item(door ? 'door_outbuilding' : 'window_outbuilding', 1, `${wall} wall`);
    b.item('frame_screw', frameScrews(c.rules.framing.fixings.units, o.u1 - o.u0 - 20, o.z1 - o.z0 - 20), 'windows and doors');
    openingTrim(b, c.rules.framing, o, o.u1 - o.u0, o.z1 - o.z0, false, SHED_TRIM);
  }
  paintShed(b, c.rules.framing);
}

/** Of the trim round a unit what a shed gets: casings and flashings outside, the sealing strip in the joint. */
const SHED_TRIM = new Set(['casing_outside', 'head_flashing', 'sill_flashing', 'joint_wool']);

/** The paint outside: the cladding, and the trim (casings, corner boards, fascia, barge boards). @param {any} b @param {any} rules rules.framing */
function paintShed(b, rules) {
  const P = rules.paint, m2 = (...roles) => b.parts.filter((p) => roles.includes(p.role)).reduce((s, p) => s + (p.length * Number(String(p.section).split('x')[1])) / 1e6, 0);
  const casing = ((b.quantities.get('casing_outside')?.amount ?? 0) * (rules.opening_trim.casing_mm + P.edge_mm)) / 1000;
  b.quantity('facade_paint', (m2(ROLE.claddingBoard) * P.coats) / P.m2_per_l, 'cladding: two coats');
  b.quantity('trim_paint', ((m2(ROLE.cornerBoard, ROLE.fascia) + casing) * P.coats) / P.m2_per_l, 'casings, corner boards, fascia and barge boards: two coats');
}

/** @param {any} c */
export function summary(c) {
  const { project, rules, b, L, D, X, Y, ca, ov, tP, ts, joistSpan, hJ, zTop, hR, zRidge, openings } = c;
  const B = project.building, type = rules.buildingTypes[project.settings.buildingType];
  // strength: the simple Buildplans checks until phase 4 (snow 2.5 kN/m², floor 2 kN/m²)
  const qS = 2.5e-3 * 600;
  b.bending({ name: 'Rafter (snow 2.5 kN/m²)', L: Y / ca, t: hR, w: ts, n: 1, P: 0.625 * qS * ca * (Y / ca) });
  b.bending({ name: 'Floor joist (2 kN/m²)', L: joistSpan, t: hJ, w: ts, n: 1, P: 0.625 * 2e-3 * 600 * (D - 2 * tP - 2 * ts) });
  // headers are sized by calculation in layout.js (structure/members.js)
  // building type
  const m2 = (L * D) / 1e6;
  checkType(b, type, m2, zRidge);
  checkNeighbour(b, rules, project, m2);
  siteClimate(b, rules, project.site ?? {}, false);
  if (B.roof.pitch < rules.framing.roof.min_pitch_shingles) b.message('error', `Roof pitch ${B.roof.pitch}° is below the minimum for shingles (${rules.framing.roof.min_pitch_shingles}°).`, 'roof.pitch');
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
  const nW = Object.values(openings).flat().filter((o) => o.kind === 'window').length, nD = Object.values(openings).flat().length - nW;
  b.infoLine('Outside size', `${L} × ${D} mm (${m2.toFixed(1)} m²), ridge at ${Math.round(zRidge)} mm`);
  b.infoLine('Walls', `framing 45 × 95 at 600 c/c, wall height ${B.wallHeight} mm, horizontal cladding 22 × 95`);
  b.infoLine('Floor', `joists 45 × ${hJ} at 600 c/c on concrete piers, floor boards 28 × 120`);
  b.infoLine('Roof', `gable roof ${B.roof.pitch}°, rafters 45 × ${hR} at ± 600 with a tie, overhang ${ov} mm, shingles`);
  b.infoLine('Openings', `${nD} door(s), ${nW} window(s), bought as ready-made units`);
  b.dimension('front', [-X, 0, 0], [X, 0, 0], 'h', 'bottom', 0);
  b.dimension('front', [-X, 0, 0], [-X, 0, zRidge], 'v', 'left', 0);
  b.dimension('side', [0, -Y, 0], [0, Y, 0], 'h', 'bottom', 0);
  b.dimension('side', [0, -Y, 0], [0, -Y, zTop], 'v', 'left', 0);
  if (c.wind?.pad) b.step('shed_pads', `Pads: dig every hole ${c.rules.structure.shed_bracing.pad_mm} mm deeper and ${c.wind.pad} × ${c.wind.pad} mm wide at the bottom, cast the pad with a bar ø12 up into the tube, set the tube on it, and fill and pack the soil on the pad: its weight holds the shed down in the wind.`);
  b.step('piers', 'Piers: dig the holes below the frost depth, set the form tubes level at height (diagonals equal) and fill them. Lay the rim joists on them and fix them with angle brackets and expansion anchors.');
  b.step('floor', 'Floor: joists at ≤ 600 c/c between the rim joists (2 structural screws per end), check that it is square; screw the floor boards on.');
  b.step('walls', 'Walls: build them flat on the floor – bottom plate, studs, top plate; king and jack studs with a double header around the door and windows. Raise them, plumb them and screw them together; brace them temporarily.');
  if (c.wind) b.step('wind_bracing', `Wind bracing, before the cladding: crosses of perforated steel strap on the outside of the frame, from the top corner to the rim joist or the outer floor joist, pulled tight, ${c.wind.nails} anchor nails at each end${c.wind.fold ? ', the upper end folded over the top plate' : ''}; a cross on the top plates before the rafter pairs go on${c.wind.uplift ? '; a steel strap from the top plate over a stud to the rim joist every 1200 mm in the front and back wall' : ''}. Keep temporary braces until the roof boarding is on.`);
  b.step('roof', 'Rafter pairs: make them on the ground (two rafters + tie, carriage bolts, nail plate at the ridge), set them at 600 on the top plates and screw them down. Gable studs under the end pairs.');
  b.step('close_eaves', 'Close the eaves: a block between every two rafter pairs on the top plate, insect mesh over the gap above it.');
  b.step('weathertight', 'Roof boarding on the rafters, underlay over it (bottom to top, 10 cm overlap), drip edge along the edges, shingles and ridge strips. Fascia and barge boards.');
  b.step('cladding', 'Cladding: horizontal boards from the bottom up (tongue up), one countersunk screw per stud; corner boards on the corners.');
  b.step('openings', 'Windows and door: set the units in the rough openings with wedges, frame screws and sealing strip; casings (foder) round them outside, a head flashing over every casing and a sill flashing under the window. Paint the cladding and the trim outside, two coats.');
}
