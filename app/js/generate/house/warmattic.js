// An insulated storage attic (*isolerat förråd*, *varm vind*; roof.loft.kind 'warm') under a one-storey roof of
// rafter pairs with collar ties on the ceiling joists (ceilingtie.js, tieroof.js). The roof space up to the collars is
// inside the envelope; the builder's usual detail (rules house_roof.warm_attic, docs/roofs.md): mineral wool
// between the rafters (a 50 mm ventilated gap under the råspont stays), a cross-battened layer under them (korsregling,
// wool between) deep enough for the target U, the vapour barrier inside it and plasterboard – down to the wall plate,
// no knee walls; a flat ceiling under the collars with loose-fill on it and a cold ventilated space above; the gables up
// to the collars insulated between the gable studs with the same cross-battened layer inside. The floor lies on the
// ceiling joists (loft.js), with no insulation between the attic and the rooms below. A storage room, not a habitable
// room: no daylight or room-height check; the floor with usable_height_mm or more is reported.
import { flatCeiling } from './loftladder.js';
import { underside } from './roofplan.js';
import { ROLE } from '../../core/roles.js';
import { atticEdge, crossBattens } from './warmframe.js';
import { doorway, shared, stepPartitions, studInside } from './warmstep.js';
import { warmBuildUp } from './warmbuildup.js';

/** A convex polygon [c, z] cut off under z = zMin. */
function above(p, zMin) {
  return p.flatMap((a, i) => {
    const q = p[(i + 1) % p.length], in0 = a[1] >= zMin, in1 = q[1] >= zMin, f = (zMin - a[1]) / (q[1] - a[1]);
    return [...(in0 ? [a] : []), ...(in0 !== in1 ? [[a[0] + f * (q[0] - a[0]), zMin]] : [])];
  });
}

/**
 * The envelope of the warm attic: the shapes of its insulation and finishes, the quantities, and out.warm for the
 * energy balance (areas of the slope, the collar ceiling and the gables, the floor areas). The room ceiling under the
 * ceiling joists stays (plasterboard on battens), without loose-fill or a vapour barrier: it is inside.
 * @param {any} h the top storey with H at the top of the ceiling joists @param {any} R @param {any} out
 */
export function warmAttic(h, R, out) {
  const { b } = h, fl = R.tieInfo.fl, d = fl.depth, H0 = h.H - d, hi = fl.insideFace, WA = R.HR.warm_attic, L = R.HR.loft;
  const W = warmBuildUp(h, R), C = R.collar, ca = R.ca, tan = R.tan;
  let slopeA = 0, woolA = 0, collarA = 0, gableA = 0, floorA = 0, usableA = 0, endA = 0;
  let room = 0;
  for (const s of h.strips) {
    // at a step to the next strip, a cold attic: up to the inside of the insulated partition there (warmstep.js)
    // at a gable of its own: up to the inside of the gable studs with their cross battens and plasterboard, which is nearer
    // the outside than the inside of the wall of the storey below (hi); the wool runs on to the studs themselves
    const gable = Math.min(hi, 95 + W.D2 + 13), r0 = s.a0 + (s.ends[0] ? 0 : hi), r1 = s.a1 - (s.ends[1] ? 0 : hi), a0 = s.a0 + (s.ends[0] ? studInside(s, 0) : gable), a1 = s.a1 - (s.ends[1] ? studInside(s, 1) : gable), len = a1 - a0;
    const w0 = s.a0 + studInside(s, 0), w1 = s.a1 - studInside(s, 1), lenF = (s.ends[1] ? a1 : r1) - (s.ends[0] ? a0 : r0);
    // the room ceiling under the joists (inside the envelope)
    flatCeiling(b, R, [r0, r1, s.c0 + hi, s.c1 - hi], H0 - 28 - 13, out.hatch);
    room += ((r1 - r0) * (s.c1 - s.c0 - 2 * hi)) / 1e6;
    const zU = (c) => underside(s, h.H, tan)(c) + R.lift, cm = (s.c0 + s.c1) / 2;
    const zc = C.flat?.z ?? zU(s.c0) + C.zu - 41;                                           // underside of the collar ceiling
    const cL = Math.min(cm, s.c0 + (zc + (W.D2 + 13) / ca - zU(s.c0)) / tan), cR = s.c0 + s.c1 - cL;
    // the slope, each side: wool between the rafters, the cross-battened layer, plasterboard – from the wall line to the
    // collar ceiling (shapes in the plane of a section, extruded along the ridge)
    const E = atticEdge(R, W.D2);
    crossBattens(h, R, s, W.D2, zc, [0, 1].map((e) => studInside(s, e)), [0, 1].map((e) => (s.ends[e]?.through && !s.ends[e].bare ? doorway(h, R, s, e) : null)));
    stepPartitions(h, R, s, zc);
    // the low lining (fotskiva) on the ends of the heel blocks, between the floor and the sloping plasterboard
    if (E.knee > 20) for (const c of [s.c0 + E.x, s.c1 - E.x]) b.shape({ name: 'Low lining at the eaves of the storage attic: plasterboard', role: ROLE.ceiling, poly: [[a0, h.H + L.floor_mm], [a1, h.H + L.floor_mm], [a1, h.H + L.floor_mm + E.knee], [a0, h.H + L.floor_mm + E.knee]].map(([a, z]) => R.A.p(a, c, z)), n: R.F.across, axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
    if (E.knee > 20) b.quantity('batten_28x70', (4 * len) / 1000, 'on the ends of the heel blocks and under the lowest cross batten: the edges of the low lining of the storage attic');
    for (const side of [0, 1]) {
      const m = (c) => (side ? s.c0 + s.c1 - c : c);
      const band = (lo, up, name, colour, layer, zMin = -Infinity, from = s.c0) => {
        const pts = above([[from, zU(from) + lo / ca], [cL, zU(cL) + lo / ca], [cL, zU(cL) + up / ca], [from, zU(from) + up / ca]], zMin).map(([c, z]) => [m(c), z]);
        b.shape({ name, role: layer === 'insulation' ? ROLE.insulation : ROLE.ceiling, poly: pts.map(([c, z]) => R.A.p(layer === 'insulation' ? w0 : a0, c, z)), n: R.F.along, axis: R.F.across, t: layer === 'insulation' ? w1 - w0 : len, colour, layer, opacity: layer === 'insulation' ? 0.25 : 1 });
      };
      band(0, W.th, `Mineral wool ${W.th} between the rafters`, '#f3d36b', 'insulation');
      band(-W.D2, 0, `Cross battens 45 × ${W.D2} with mineral wool (storage attic)`, '#f3d36b', 'insulation', h.H);          // on the ceiling joists
      band(-W.D2 - 13, -W.D2, 'Sloping ceiling of the storage attic: plasterboard', '#f2f2ee', 'sheets', h.H + L.floor_mm, s.c0 + E.x);
      // the ends of the joists on the wall plate: wool between them, in from the eaves blocking, as deep as the joists
      b.shape({ name: 'Mineral wool between the joist ends at the eaves', role: ROLE.insulation, poly: [[s.c0 + 45, H0], [s.c0 + hi, H0], [s.c0 + hi, h.H], [s.c0 + 45, h.H]].map(([c, z]) => R.A.p(a0, m(c), z)), n: R.F.along, axis: R.F.across, t: len, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
      endA += (len * d) / 1e6;
    }
    // the loose-fill on the collar ceiling, 50 mm under the rafters at its edges
    const top = zc + 41 + W.fill, zI = (c) => zU(Math.min(c, s.c0 + s.c1 - c)) - 50 / ca, e0 = Math.min(cm, cL + Math.max(0, top - zI(cL)) / tan), e1 = s.c0 + s.c1 - e0;
    b.shape({ name: `Loose-fill on the collar ceiling ${W.fill}`, role: ROLE.looseFill, poly: [[cL, zc + 41], [cR, zc + 41], [cR, Math.min(top, zI(cR))], [e1, top], [e0, top], [cL, Math.min(top, zI(cL))]].map(([c, z]) => R.A.p(a0, c, z)), n: R.F.along, axis: R.F.across, t: len, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
    // the gables up to the collar ceiling (both ends): a rectangle up to the wall line of the rafters, two slope
    // triangles and the strip between them under the collar ceiling
    // (at a step to an insulated attic beside it only what stands outside that one)
    const section = ((s.c1 - s.c0) * (zU(s.c0) - h.H) + (cL - s.c0) * (zc - zU(s.c0)) + (cR - cL) * (zc - zU(s.c0))) / 1e6;
    for (const e of [0, 1]) gableA += s.ends[e]?.bare ? 0 : s.ends[e]?.through ? Math.max(0, section - shared(h, R, s, e)) : section;
    gableA -= (R.gableWins ?? []).flat().reduce((x, w) => x + (w.c1 - w.c0) * (w.z1 - w.z0), 0) / 1e6;
    slopeA += (2 * (cL - s.c0) * len) / ca / 1e6; woolA += (2 * (cL - s.c0) * (w1 - w0)) / ca / 1e6;
    collarA += ((cR - cL) * len) / 1e6;
    // the floor of the attic inside the walls; usable where the inner face (and the collar ceiling) is 1.9 m above it
    const zF = h.H + L.floor_mm, need = zF + WA.usable_height_mm;
    const cU = Math.min(cm, s.c0 + (need + (W.D2 + 13) / ca - zU(s.c0)) / tan);
    floorA += ((s.c1 - s.c0 - 2 * E.x) * lenF) / 1e6;
    usableA += zc >= need ? ((s.c0 + s.c1 - 2 * cU) * lenF) / 1e6 : 0;
  }
  // for the detail drawings (output/details.js): the eaves and the ridge; attic: the layers under the rafters
  const s0 = h.strips[0];
  out.eavesDetail ??= { sloping: W.th, attic: { D2: W.D2, floor: L.floor_mm, depth: d, edge: atticEdge(R, W.D2).x, knee: atticEdge(R, W.D2).knee }, along: R.F.along, across: R.F.across, a0: s0.a0, a1: s0.a1, c0: s0.c0, open: !s0.ends[0], H: h.H, hi, lift: R.lift, tan, ca, hT: R.tieInfo.rafter.depth, ov: R.ov, gap: 50, tie: true };
  // quantities: the wool, the cross battens c/c 600 along the ridge, the vapour barrier and plasterboard of the envelope
  b.quantity(`mineral_wool_${W.th}`, woolA * 0.92, `between the rafters of the storage attic (${W.th} mm, a 50 mm ventilated gap under the boarding)`);
  b.quantity(`mineral_wool_${W.D2}`, (woolA + gableA) * 0.92, `between the cross battens 45 × ${W.D2} of the slope and the gables of the storage attic`);
  // the joist ends: whole layers of 95 in the depth inside the blocking
  b.quantity('mineral_wool_95', endA * 0.92 * Math.ceil((hi - 45) / 95), 'between the joist ends at the eaves of the storage attic, in from the blocking to the inside of the wall');
  b.quantity('mineral_wool_95', gableA * 0.92, 'between the gable studs of the storage attic');
  b.quantity('loose_fill_wool', (collarA * W.fill) / 1000, `on the ceiling under the collar ties, ${W.fill} mm (cold space above, ventilated)`);
  const env = slopeA + collarA + gableA;
  b.quantity('vapour_barrier_pe', env, 'storage attic: slope, collar ceiling and gables, lapped onto the vapour barrier of the walls');
  b.quantity('vapour_barrier_tape', env / 2.5, 'storage attic: laps and joints');
  b.quantity('gypsum_13', env, 'storage attic: slope, collar ceiling and gables');
  out.chord = d; out.trussSpacing = fl.spacing;
  const own = { bu: W, slope: slopeA, collar: collarA, gable: gableA, floor: floorA, usable: usableA, room }, all = [...(out.warm?.parts ?? []), { ...own, strip: s0.id }], sum = (k) => all.reduce((t, x) => t + x[k], 0);
  out.warm = { bu: all.reduce((p, x) => (x.bu.U > p.bu.U ? x : p)).bu, slope: sum('slope'), collar: sum('collar'), gable: sum('gable'), floor: sum('floor'), usable: sum('usable'), room: sum('room'), parts: all };
  b.infoLine(`Storage attic (insulated)${s0.ends.some((x) => x?.through) ? `, roof strip ${s0.id + 1}` : ''}`, `inside the envelope: sloping ceiling ${slopeA.toFixed(1)} m² (mineral wool ${W.th} between the rafters + ${W.D2} between cross battens, U ${W.U.toFixed(3)}), ceiling under the collars ${collarA.toFixed(1)} m² (${W.fill} mm loose-fill, U ${W.Uc.toFixed(3)}), gables ${gableA.toFixed(1)} m² (U ${W.Ug.toFixed(3)}); floor ${floorA.toFixed(1)} m² inside the walls (${(out.atticFloors?.[s0.id] ?? out.loft?.floor ?? 0).toFixed(1)} m² floored on the joists designed for it), ${usableA.toFixed(1)} m² with ${WA.usable_height_mm} mm or more – storage (förråd), not a habitable room`);
}

/** The step of the insulation, once for all the attics (after their partitions). @param {any} h @param {any} out */
export function warmSteps(h, out) {
  const kinds = new Map(out.warm.parts.map((p) => [`${p.bu.th}/${p.bu.D2}`, p.bu]));
  for (const W of kinds.values()) h.b.step('inside', `Storage attic: mineral wool ${W.th} between the rafters (the 50 mm gap under the råspont stays open from the eaves to the ridge), cross battens 45 × ${W.D2} c/c 600 under the rafters with wool between, the vapour barrier taped to that of the walls; the gables likewise; the ceiling under the collars with ${W.fill} mm loose-fill blown onto it; the plasterboard after the airtightness test.`);
}
