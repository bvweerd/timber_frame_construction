// Windows and doors as bought units, checks of the building type, strength (simple), info, dimensions and steps.
// The joinery itself (Buildplans kozijn.js) is not ported yet: phase 1 buys ready-made units. docs/plan.md §11.
import { ROLE } from '../core/roles.js';

/** Windows and doors: a unit per opening, drawn as a panel in the rough opening. @param {any} c */
export function units(c) {
  const { b, zF, openings, axes: A } = c;
  for (const [wall, list] of Object.entries(openings)) for (const o of list) {
    const door = o.kind === 'door', inset = 10;                   // rough opening = unit + 20 mm
    const P = (u, z) => A[wall].p(u, 30, zF + z);
    b.shape({ name: door ? `Door ${o.id}` : `Window ${o.id}`, role: door ? ROLE.door : ROLE.window, poly: [P(o.u0 + inset, o.z0 + (door ? 0 : inset)), P(o.u1 - inset, o.z0 + (door ? 0 : inset)), P(o.u1 - inset, o.z1 - inset), P(o.u0 + inset, o.z1 - inset)], n: A[wall].d(0, 1, 0), axis: A[wall].d(1, 0, 0), t: door ? 45 : 40, colour: door ? '#6b4a2e' : '#9cc3d8', kg: door ? 35 : 15 });
    b.item(door ? 'door_outbuilding' : 'window_outbuilding', 1, `${wall} wall`);
  }
}

/**
 * Limits of the building type (rules/building_types.yaml): footprint and ridge height. A type without limits (a house)
 * only gives its permit text.
 * @param {any} b builder @param {any} type @param {number} m2 byggnadsarea (outside of the walls) @param {number} ridge mm above the ground
 */
export function checkType(b, type, m2, ridge) {
  if (!type) return;
  if (type.max_area_m2 == null) { if (type.permit) b.message('info', `${type.name}: ${type.permit}`, 'type.info'); return; }
  if (m2 > type.max_area_m2 + 1e-6) b.message('warning', `Footprint ${m2.toFixed(1)} m² (outside of the walls): larger than ${type.max_area_m2} m² is no ${type.name.toLowerCase()} – a building permit (bygglov) is needed.`, 'type.area');
  if (type.max_ridge_mm != null && ridge > type.max_ridge_mm) b.message('warning', `Ridge height ${Math.round(ridge)} mm above the ground: a ${type.name.toLowerCase()} may be at most ${(type.max_ridge_mm / 1000).toFixed(1)} m high.`, 'type.ridge');
  b.message('info', `${type.name}: up to ${type.max_area_m2} m²${type.max_ridge_mm != null ? ` and ${(type.max_ridge_mm / 1000).toFixed(1)} m ridge height` : ''}; at least ${(type.boundary_distance_mm / 1000).toFixed(1)} m from the boundary (closer only with the neighbours' consent). ${type.permit}`, 'type.info');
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
  b.step('Piers: dig the holes below the frost depth, set the form tubes level at height (diagonals equal) and fill them. Lay the rim joists on them and fix them with angle brackets and expansion anchors.');
  b.step('Floor: joists at ≤ 600 c/c between the rim joists (2 structural screws per end), check that it is square; screw the floor boards on.');
  b.step('Walls: build them flat on the floor – bottom plate, studs, top plate; king and jack studs with a double header around the door and windows. Raise them, plumb them and screw them together; brace them temporarily.');
  b.step('Rafter pairs: make them on the ground (two rafters + tie, carriage bolts, nail plate at the ridge), set them at 600 on the top plates and screw them down. Gable studs under the end pairs.');
  b.step('Roof boarding on the rafters, underlay over it (bottom to top, 10 cm overlap), drip edge along the edges, shingles and ridge strips. Fascia and barge boards.');
  b.step('Cladding: horizontal boards from the bottom up (tongue up), one countersunk screw per stud; corner boards on the corners.');
  b.step('Windows and door: set the units in the rough openings with wedges, frame screws and sealing strip; paint or oil everything.');
}
