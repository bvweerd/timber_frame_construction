// A warm lean-to (building.roof.leanWarm): the strip under the lean-to roof of a set-back upper storey inside the
// envelope, insulated in the slope as the sloping ceiling of an insulated storage attic (warmattic.js) – mineral wool
// between the rafters under a ventilated gap below the boarding, cross battens on edge under the rafters with a second
// layer of wool, the vapour barrier and plasterboard; the triangles over the gable walls insulated between turned studs.
// The ceiling under the strip stays (plasterboard on battens) without loose-fill or vapour barrier: it is inside.
// Svenskt Trä Träguiden (snedtak, uppstolpat/isolerat pulpettak), Isover sloping-roof details; practice.
import { ROLE } from '../../core/roles.js';
import { digitsOver } from '../../core/rounding.js';
import { uValue } from '../../physics/thermal.js';

/** The supports a piece reaches with at least 80 mm (10 d) past the screw. */
const held = (at, p, q) => at.filter((x) => x >= p + 80 && x <= q - 80);

/** Pieces of [p, q] within max, lapped side by side 150 past a rafter centre (as warmframe.js). */
function lapped(p, q, at, max) {
  const LAP = 150, cuts = [p];
  while (q - cuts.at(-1) + LAP > max) {
    const from = cuts.at(-1), next = at.filter((x) => x > from + 300 && x - from + 2 * LAP <= max && x < q - 300).at(-1);
    if (next == null) break;
    cuts.push(next);
  }
  return [...cuts, q].slice(1).map((x, i, all) => [cuts[i] - (i ? LAP : 0), x + (i < all.length - 1 ? LAP : 0)]);
}

/**
 * The layers of the warm lean-to: the wool between the rafters (a ventilated gap above it), the cross-battened layer
 * deep enough for the U aimed at (rules warm_attic.target_u), and the triangles over the gable walls.
 * @param {any} h @param {number} hr rafter depth
 */
export function leanWarmBuildUp(h, hr) {
  const { rules, b } = h, PH = rules.physics, M = PH.materials, S = PH.surface, C = rules.framing.house.storey.setback, WA = rules.framing.house_roof.warm_attic;
  const sp = C.rafter_spacing_mm, gst = Number(C.warm_gable_stud.split('x')[1]);
  const th = b.cat.batts().filter((t) => t >= 70).find((t) => t <= hr - C.vent_gap_mm) ?? 70;
  const framed = (name, d) => ({ name, d, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / sp, lambdaFrame: M.timber.lambda });
  const inner = [{ name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true }, { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu }];
  const slope = (D2) => [framed(`rafters 45x${hr} + mineral wool ${th}`, th), framed(`cross battens 45x${D2} + mineral wool ${D2}`, D2), ...inner];
  const u = (layers, Rsi) => uValue(layers, { Rsi, Rse: Rsi });   // ventilated outside: Rse = Rsi (EN ISO 6946 6.9.4)
  const D2 = WA.cross_batten_depths.find((d) => u(slope(d), S.Rsi.up).U <= WA.target_u) ?? WA.cross_batten_depths.at(-1);
  const layers = slope(D2), U = u(layers, S.Rsi.up).U;
  const gable = [framed(`gable studs ${C.warm_gable_stud} + mineral wool ${gst}`, gst), ...inner], Ug = u(gable, S.Rsi.wall).U;
  if (U > WA.target_u) b.message('warning', `Warm lean-to: its sloping ceiling reaches U ${U.toFixed(digitsOver(U, WA.target_u, 3))} W/m²K with the deepest cross-battened layer (45 × ${D2}) – more than the ${WA.target_u} aimed at (rules warm_attic.target_u).`, 'roof.lean');
  return { th, D2, gst, layers, U, gable, Ug };
}

/**
 * The envelope of the warm lean-to: the cross battens (parts), the shapes of the wool, vapour barrier and plasterboard in
 * the slope, the quantities; L.warm for the energy balance (physics.js). The gable studs are turned (gableTriangles).
 * @param {any} h @param {any} fl @param {number[]} xs left edges of the rafters @param {any} L the lean-to
 */
export function leanWarm(h, fl, xs, L) {
  const { b } = h, C = h.rules.framing.house.storey.setback, F = L.F, X = L.X, sg = L.sg, W = leanWarmBuildUp(h, L.hr), D2 = W.D2;
  const sa = Math.sin(Math.atan(L.tan)), nrm = F.xy(0, -sg * sa, L.ca), upS = F.xy(0, sg * L.ca, sa), xl = L.xw - 45, x0 = L.pw;
  const P = (a, x, d = 0) => F.xy(a, X(x), L.U(x)).map((v, i) => v - nrm[i] * d);
  const sec = `45x${D2}`, max = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf, mid = xs.map((a) => a + 22.5);
  // the rows from where the battens clear the wall plate (the lining below runs onto the joists) to the ledger
  const first = x0 + (D2 + 5) / L.ca / L.tan, last = xl - 45 * L.ca - D2 * sa - 5, run = (last + 45 * L.ca - first) / L.ca, rows = [];
  for (let t = 0; t < run - 45 - 250; t += 600) rows.push(first + t * L.ca);
  rows.push(last);
  b.begin('Warm lean-to', `cross battens 45 × ${D2} on edge c/c 600 under the rafters, mineral wool ${W.th} + ${D2}, vapour barrier, plasterboard`);
  for (const [k, x] of rows.entries()) for (const [i, [p, q]] of lapped(xs[0] + W.gst, xs.at(-1) + 45 - W.gst, mid, max).entries()) {
    // every second piece beside the first: they lap side by side under a rafter
    const xi = x + (i % 2 ? (k === rows.length - 1 ? -45 : 45) * L.ca : 0);
    b.part({ name: 'Cross batten of the warm lean-to', role: ROLE.batten, section: sec, poly: [P(p, xi), P(q, xi), P(q, xi, D2), P(p, xi, D2)], n: upS, axis: F.xy(1, 0, 0), length: q - p, groups: ['structural'], origin: 'rule:storey.setback', element: `lean/warm/${k}/${i}`, note: 'on edge under the lean-to rafters, along the upper wall, the pieces lapped side by side under a rafter' });
    for (const a of held(mid, p, q)) b.screw({ pos: P(a, xi + 22.5 * L.ca, D2), dir: nrm, through: D2, receive: L.hr, penetration: 60, type: 'structural_screw_8', label: 'warm lean-to cross batten – rafter' });
  }
  b.end();
  // the wool between the rafters (the gap above it stays open from the eaves to the abutment), the second layer, the lining
  const aL = xs[0] + 45, aR = xs.at(-1), A = ((aR - aL) * (xl - x0)) / L.ca / 1e6, x1 = last + 45 * L.ca;
  const plane = (name, role, d, t, colour, layer, opacity, f = d ? first : x0, g = d ? x1 : xl) => b.shape({ name, role, poly: [[aL, f], [aR, f], [aR, g], [aL, g]].map(([a, x]) => P(a, x, d)), n: nrm, axis: F.xy(1, 0, 0), t, colour, layer, opacity });
  plane(`Mineral wool ${W.th} between the lean-to rafters`, ROLE.insulation, 0, W.th, '#f3d36b', 'insulation', 0.3);
  plane(`Mineral wool ${D2} between the cross battens of the lean-to`, ROLE.insulation, D2, D2, '#f3d36b', 'insulation', 0.3);
  plane('Vapour barrier of the warm lean-to', ROLE.vapourBarrier, D2 + 0.2, 0.2, '#9fc3d6', 'sheets', 0.5);
  plane('Plasterboard of the warm lean-to', ROLE.plasterboard, D2 + 13.2, 13, '#ecebe6', 'sheets', 1);
  const G = L.gableM2;
  b.quantity(`mineral_wool_${W.th}`, A * 0.92, `between the lean-to rafters (${W.th} mm, a ${C.vent_gap_mm} mm ventilated gap under the boarding)`);
  b.quantity(`mineral_wool_${D2}`, A * 0.92, `between the cross battens 45 × ${D2} under the lean-to rafters`);
  b.quantity(`mineral_wool_${W.gst}`, G * 0.92, `between the turned studs ${C.warm_gable_stud} of the triangles of the lean-to`);
  b.quantity('vapour_barrier_pe', (A + G) * 1.1, 'warm lean-to: slope and triangles, lapped onto the vapour barrier of the upper wall and of the ground eaves wall');
  b.quantity('vapour_barrier_tape', (A + G) / 2.5, 'warm lean-to: laps and joints');
  b.quantity('gypsum_13', A + G, 'warm lean-to: slope and triangles');
  b.quantity('wind_deflector', Math.ceil((xs.length - 1) / 2), 'between the lean-to rafters over the wall plate: the ventilated gap stays open over the wool (one piece cut in two per bay of 600)');
  b.quantity('eaves_vent', (2 * (L.a1 - L.a0)) / 1000, 'the ventilated gap of the warm lean-to: in along its eaves, out under the abutment flashing at the upper wall');
  L.warm = { bu: W, slope: A, gable: G };
  L.ceilingM2 = 0;
  b.infoLine('Warm lean-to', `inside the envelope: sloping ceiling ${A.toFixed(1)} m² (mineral wool ${W.th} between the rafters + ${D2} between cross battens, U ${W.U.toFixed(3)}), triangles ${G.toFixed(1)} m² (U ${W.Ug.toFixed(3)}); the ceiling under the strip is inside (plasterboard on battens, no loose-fill)`);
  b.step('inside', `Warm lean-to: mineral wool ${W.th} between the lean-to rafters (the ${C.vent_gap_mm} mm gap under the råspont open from the eaves to the abutment flashing, which is ventilated), cross battens 45 × ${D2} c/c 600 under the rafters with wool between, wool between the turned studs of the triangles, the vapour barrier taped to that of the upper wall and of the ground eaves wall; the plasterboard after the airtightness test.`);
}
