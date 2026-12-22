// Roof: rafter pairs (two rafters with a tie beside them, nail plate at the ridge), gable studs under the end pairs,
// roof boarding (råspont), underlay + shingles, drip edge, fascia, barge boards with fillers.
// Ported from `spanten` and `dak` in Buildplans ontwerpen/tuinhuis.js and bouwstenen/dak.js (docs/provenance.md).
import { norm, clip } from '../core/geometry.js';
import { spacedPositions, fillBoards } from './layout.js';
import { ROLE } from '../core/roles.js';

/** Rafter pairs and gable studs. @param {any} c */
export function rafters(c) {
  const { project, b, X, Y, ta, ca, sa, ov, tP, ts, yw, zTop, hR, zU, zR, zRidge, STRUCT, rules } = c;
  const pitch = project.building.roof.pitch, R = rules.framing.roof;
  const xR = spacedPositions(-X + tP, X - tP, ts, R.rafter_spacing_mm);
  const yE = Y + ov;                                             // end of the rafter (square cut)
  const tieH = Number(R.tie_section.split('x')[1]);
  xR.forEach((xs, i) => {
    const last = i === xR.length - 1;
    const xt = last ? xs - ts : xs + ts;                         // tie beside the rafter, towards the inside
    b.begin('Rafter pair', 'two rafters with a tie beside them (carriage bolts), nail plate at the ridge');
    for (const s of [-1, 1]) {
      const P = (y, z) => [xs, y, z];
      b.part({ name: 'Rafter', role: ROLE.rafter, section: `45x${hR}`, ...STRUCT, origin: 'rule:roof.rafter', element: `roof/rafter/${i}/${s < 0 ? 'front' : 'back'}`, poly: [P(s * yE, zU(yE)), P(0, zU(0)), P(0, zR(0)), P(s * yE, zR(yE))], n: [1, 0, 0], axis: norm([0, -s * ca, sa]), length: yE / ca + hR * ta, angleA: pitch, angleB: 90 - pitch, note: 'both ends cut plumb; birdsmouth-free seat on the top plate' });
    }
    b.box({ name: 'Tie', role: ROLE.tie, section: R.tie_section, ...STRUCT, origin: 'rule:roof.tie', element: `roof/tie/${i}`, min: [xt, -yw, zTop], max: [xt + ts, yw, zTop + tieH] });
    for (const s of [-1, 1]) {
      for (const dy of [60, 160]) { const y = s * (yw - dy), zc = Math.min(zTop + 110, (zU(y) + zTop + tieH) / 2 + 15); b.bolt({ pos: [last ? xs - ts : xs, y, Math.max(zc, zU(y) + 30)], dir: [1, 0, 0], grip: 90, d: 10, label: 'rafter – tie (carriage bolt)' }); }
      for (const dx of [12, 33]) b.screw({ pos: [xt + dx, s * (yw - 47.5), zTop + tieH], dir: [0, 0, -1], through: tieH, receive: 45, penetration: 40, type: 'structural_screw_8', label: 'tie – top plate' });
    }
    for (const sx of [-1, 1]) b.hardware({ id: 'nail_plate', pos: [sx < 0 ? xs : xs + ts, 0, (zU(0) + zR(0)) / 2], n: [sx, 0, 0], axis: [0, 1, 0], size: [160, 100, 1.5], label: 'nail plate (ridge)', note: 'rafters at the ridge, both sides' });
    b.end();
  });
  // gable studs under the end rafter pairs, between the wall studs, for the cladding
  const gableMembers = { left: [], right: [] };
  for (const [xs, id] of [[xR[0], 'left'], [xR[xR.length - 1], 'right']]) {
    // gable studs at ≤ 600, only where they become at least 120 high (at the eaves the rafter is right above)
    const yMax = yw - 120 / ta - 22.5, nG = Math.max(1, Math.ceil((2 * yMax) / 600));
    const ys = Array.from({ length: nG + 1 }, (_, i) => -yMax + (i * 2 * yMax) / nG).filter((y) => nG % 2 === 0 || Math.abs(y) <= yMax + 1);
    for (const yc of ys) {
      const y0 = yc - 22.5, y1 = yc + 22.5;
      let poly = [[y0, zTop], [y1, zTop], [y1, zRidge], [y0, zRidge]];
      poly = clip(poly, [ta, 1], zTop + yw * ta); poly = clip(poly, [-ta, 1], zTop + yw * ta);   // z ≤ zU(y)
      const zMax = Math.max(...poly.map((q) => q[1]));
      b.part({ name: 'Gable stud', role: ROLE.gableStud, section: '45x95', ...STRUCT, origin: 'rule:roof.gableStud', element: `roof/gable/${id}/${Math.round(yc)}`, poly: poly.map(([y, z]) => [xs, y, z]), n: [1, 0, 0], axis: [0, 0, 1], length: zMax - zTop, note: 'top cut sloping under the rafter' });
      gableMembers[id].push({ role: 'gableStud', u0: y0, u1: y1, z0: zTop, z1: zMax });
      for (const dy of [-12, 12]) b.screw({ pos: [xs + 22.5, yc + dy, zTop - ts], dir: [0, 0, 1], through: ts, receive: 300, penetration: 60, type: 'structural_screw_6', label: 'top plate – gable stud (from below)' });
      b.screw({ pos: [xs + 22.5, yc, zR(yc)], dir: [0, 0, -1], through: hR / ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
    }
  }
  return { xR, yE, gableMembers };
}

/** Point in a roof plane: s along the slope from the ridge, x across, h normal to the plane. */
const slopePlane = (o, d, n) => (s, x, h = 0) => [x, o[1] + s * d[1] + h * n[1], o[2] + s * d[2] + h * n[2]];

/** Roof boarding, covering, drip edge, fascia; barge boards with fillers on the gables. @param {any} c */
export function roofing(c) {
  const { project, b, X, Y, ca, sa, tP, hR, zU, zR, xR, yE, BOARDS, rules } = c;
  const pitch = project.building.roof.pitch, R = rules.framing;
  const [bt, bw] = R.roof.roof_boarding.split('x').map(Number);
  const xD0 = -X - 30, xD1 = X + 30, Lsl = yE / ca;            // boarding along x; slope length ridge → end
  let dripLength = 0, dripPieces = 0;
  for (const s of [-1, 1]) {
    const d = [0, s * ca, -sa], nD = [0, s * sa, ca];
    const Q = slopePlane([0, 0, zR(0)], d, nD);
    for (const q of fillBoards(0, Lsl, bw, 0)) {
      b.part({ name: 'Roof boarding (råspont)', role: ROLE.roofBoarding, section: R.roof.roof_boarding, ...BOARDS, works: true, origin: 'rule:roof.boarding', note: 'tongue and groove', poly: [Q(q.a0, xD0), Q(q.a0, xD1), Q(q.a1, xD1), Q(q.a1, xD0)], n: nD, axis: [1, 0, 0], length: xD1 - xD0, rip: q.rip });
      const sm = (q.a0 + q.a1) / 2;
      for (const xs of xR) b.screw({ pos: Q(sm, xs + 22.5, bt), dir: nD.map((v) => -v), through: bt, receive: hR, penetration: 40, type: 'deck_screw', label: 'roof boarding – rafter' });
    }
    // underlay + shingles as one layer
    const kgM2 = 11, s0 = -30, s1 = Lsl + 10, x0 = xD0 - 10, x1 = xD1 + 10;
    b.shape({ name: 'Shingles on underlay', role: ROLE.roofCovering, poly: [Q(s0, x0, 20), Q(s0, x1, 20), Q(s1, x1, 20), Q(s1, x0, 20)], n: nD, axis: [1, 0, 0], t: 5, colour: '#2f3033', kg: (((x1 - x0) * (s1 - s0)) / 1e6) * kgM2 });
    // drip edge along the eaves and the verges
    const strip = (pts, n) => b.shape({ name: 'Drip edge (droppkantsplåt)', role: ROLE.dripEdge, poly: pts, n, axis: norm(pts[1].map((v, i) => v - pts[0][i])), t: 1.5, colour: '#1f2022', kg: 0.5 });
    strip([Q(Lsl, x0, 25), Q(Lsl, x1, 25), Q(Lsl, x1, -25), Q(Lsl, x0, -25)], d);
    for (const [x, sg] of [[x0, -1], [x1, 1]]) strip([Q(0, x, 25), Q(Lsl, x, 25), Q(Lsl, x, -25), Q(0, x, -25)], [sg, 0, 0]);
    dripLength += (x1 - x0) + 2 * Lsl;
    dripPieces += Math.ceil(((x1 - x0) + 2 * Lsl) / 1900);
    // fascia on the rafter ends
    const zb = zU(yE), yb = s * yE;
    b.box({ name: 'Fascia', role: ROLE.fascia, section: R.cladding.fascia, ...BOARDS, origin: 'rule:roof.fascia', note: 'on the plumb rafter ends, between the barge boards', min: [-X, s < 0 ? yb - 22 : yb, zb], max: [X, s < 0 ? yb : yb + 22, zb + 145] });
    for (const xs of xR) for (const dz of [-30, 30]) b.screw({ pos: [xs + 22.5, s * (yE + 22), zb + 72.5 + dz], dir: [0, -s, 0], through: 22, receive: hR, penetration: 50, type: 'deck_screw', label: 'fascia – rafter' });
  }
  const m2 = (2 * Lsl * (xD1 - xD0)) / 1e6, m2t = m2.toFixed(1);
  b.item('roof_underlay', Math.ceil((m2 * 1.15) / 10), `${m2t} m² roof + overlap; strips parallel to the eaves, 10 cm overlap`);
  b.item('shingles', Math.ceil((m2 * 1.1) / 2), `${m2t} m² + 10 % cutting waste, starter row and ridge`);
  b.item('roofing_nails', Math.max(1, Math.ceil(m2 / 15)), 'about 4 nails per shingle strip + underlay');
  b.item('drip_edge', dripPieces, `eaves and verges (${(dripLength / 1000).toFixed(1)} m, 2 m lengths with 100 mm overlap)`);
  // barge boards on the gables, under the boarding overhang; a filler in the overhang between barge board and end rafter
  for (const sx of [-1, 1]) for (const s of [-1, 1]) {
    const yA = s * (yE + 22), zt = zR, h = 145 / ca, x = sx < 0 ? -X - 22 : X;
    const P = (y, z) => [x, y, z];
    b.part({ name: 'Barge board', role: ROLE.bargeBoard, section: R.cladding.fascia, ...BOARDS, origin: 'rule:roof.barge', poly: [P(0, zt(0) - h), P(yA, zt(yA) - h), P(yA, zt(yA)), P(0, zt(0))], n: [1, 0, 0], axis: norm([0, yA, zt(yA) - zt(0)]), length: (yE + 22) / ca, angleA: 90 - pitch, angleB: 90 - pitch, note: 'mitred with the other barge board at the ridge; bottom cut plumb, flush with the fascia' });
    const xf = sx < 0 ? -X : X - 22, F = (y, z) => [xf, y, z], yf0 = s * (Y - tP), yf1 = s * yE;
    b.part({ name: 'Barge filler', role: ROLE.bargeFiller, section: '22x95', ...BOARDS, origin: 'rule:roof.bargeFiller', poly: [F(yf0, zt(yf0) - 95 / ca), F(yf1, zt(yf1) - 95 / ca), F(yf1, zt(yf1)), F(yf0, zt(yf0))], n: [1, 0, 0], axis: norm([0, s * ca, -sa]), length: (yE - Y + tP) / ca, note: 'in the roof overhang against the end rafter, as thick as the cladding' });
    for (const f of [0.25, 0.75]) { const y = yf0 + f * (yf1 - yf0); b.screw({ pos: [sx * X, y, zt(y) - 47 / ca], dir: [-sx, 0, 0], through: 22, receive: 45, penetration: 30, type: 'deck_screw', label: 'filler – end rafter' }); }
    for (let y = 300; y < yE - 60; y += 500) b.screw({ pos: [sx * (X + 22), s * y, zt(s * y) - 50 / ca], dir: [-sx, 0, 0], through: 44, receive: 45, penetration: 30, type: 'deck_screw', label: 'barge board – end rafter (through cladding/filler)' });
  }
  return { roofArea: m2 };
}
