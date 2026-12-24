// A mono-pitch roof (*pulpettak*) on factory mono trusses (*pulpettakstolar*): one plane from the low eaves to the high
// side, over a rectangular plan of one storey. The eaves walls are the same height: each truss stands on both with its
// bottom chord, and at the high side a tall end post carries the top chord up – the truss maker designs it. Between
// the end posts studs and noggins carry the wind barrier and the cladding of the high side; its top edge gets a
// flashing (*pulpettaksplåt*) over the fascia. The strip carries `mono`: +1 high at c1, −1 high at c0.
import { spacedPositions } from '../common.js';
import { ROLE } from '../../core/roles.js';
import { trussShapes } from './trussshape.js';
import { exposure } from './roofgable.js';
import { carryUp } from './eavescladding.js';

/** The roof strip of a mono-pitch roof: one rectangle, high on the side the project names. @param {any} h */
export function markMono(h) {
  const roof = h.project.building.roof, s = h.strips[0];
  if (roof.shape !== 'mono' || h.strips.length !== 1 || h.outline.length !== 4) return;
  s.mono = roof.high === 'c0' ? -1 : 1;
}

/** What a mono-pitch roof can be built on; errors name the way out. @param {any} h @param {any} R @returns {boolean} */
export function monoAllowed(h, R) {
  const { b, project } = h, roof = R.roof, s = h.strips[0], no = (text) => { b.message('error', `Mono-pitch roof: ${text}`, 'roof.mono'); return false; };
  if (!s?.mono) return no('generated for a rectangular plan (four exterior walls) so far; choose a gable roof for this plan.');
  if ((project.building.storeys ?? []).length) return no('generated over one storey so far; choose a gable roof for a house with an upper storey.');
  if ((roof.structure ?? 'trusses') !== 'trusses') return no('built on factory mono trusses (pulpettakstolar) so far; choose trusses as the roof structure.');
  if (s.ends.some(Boolean)) return no('the roof ends against an existing building there; choose a gable roof.');
  if (roof.trussSupport === 'interior') return no('mono trusses on an interior support are not generated; set the truss support to "eaves to eaves".');
  if ((roof.heel ?? 0) > 0) return no('a raised heel is not generated under a mono-pitch roof; set it to 0.');
  if (roof.loft) return no('a storage loft is not generated under a mono-pitch roof; switch it off.');
  return true;
}

/** The plan line of the high side, with the overhang: the "ridge" of the roof plan and the top of the covering. */
export const highEdge = (s, R) => (s.mono > 0 ? s.c1 + R.ov : s.c0 - R.ov);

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
    shape(['Truss bottom chord', ROLE.trussBottomChord], a, P([[0, H], [D, H], [D, H + hb], [hb / R.tan, H + hb]]));
    shape(['Truss top chord', ROLE.trussTopChord], a, P([[-R.ov, Z(-R.ov)], [D + R.ov, Z(D + R.ov)], [D + R.ov, top(D + R.ov)], [-R.ov, top(-R.ov)]]));
    // the tall end on the high wall, under the top chord
    shape(['Truss end post', ROLE.trussHeelPost], a, P([[D - tw, H + hb], [D, H + hb], [D, Z(D)], [D - tw, Z(D - tw)]]));
    // N webs: posts at the third points, diagonals from the foot of each post up to the next panel point
    for (const x of [D / 3, (2 * D) / 3]) bar(['Truss web', ROLE.trussWeb], a, [C(x), H + hb], [C(x), Z(x)]);
    for (const [x0, x1] of [[D / 3, (2 * D) / 3], [(2 * D) / 3, D - tw]]) bar(['Truss web', ROLE.trussWeb], a, [C(x0), H + hb], [C(x1), Z(x1)]);
    if (gable) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar(['Gable truss stud', ROLE.gableTrussStud], a, [c, H + hb], [c, zU(c)]);
    for (const c of [C(60), C(D - 60)]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, both bearings' });
    const span = Math.round(D), note = `mono-pitch truss (pulpettakstol): span ${span} mm (outside of the framing), pitch ${R.pitch}°, end post ${Math.round(Z(D) - H)} mm at the high wall, overhang ${R.ov} mm both sides, c/c ${sp}`;
    b.unit(gable ? 'gable_truss' : 'roof_truss', span, 1000, note, `mono, span ${span} mm, ${R.pitch}°`);
  });
  highSide(h, R, g, xs);
  b.infoLine('Truss order, mono-pitch roof', `${xs.length} mono trusses (pulpettakstolar, N webs), span ${Math.round(D)} mm, pitch ${R.pitch}°, overhang ${R.ov} mm at both eaves, the end post ${Math.round(Z(D) - H)} mm on the high wall; the truss maker designs them for the loads on the drawing (snow ${h.loads.snow.s.toFixed(2)} kN/m²).`);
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
