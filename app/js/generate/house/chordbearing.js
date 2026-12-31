// A truss or rafter (45 wide) on what carries it: its whole reaction across the grain of its chord (EN 1995-1-1
// 6.1.5). Shared by the top plates of the walls (trussbearing.js) and the ledger of a lean-to roof (leanledger.js).
import { lineLoad } from '../../structure/loads.js';
import { weakest } from '../common.js';

const r2 = (x) => Math.round(x * 100) / 100, T = 45;

/** The design value (kN) of a permanent and a variable load. */
export const uls = (h, G, Q) => lineLoad(h.rules.structure, { g: 0, q: 0, width: 0, gLine: G, qLine: Q, safetyClass: h.loads.safetyClass }).uls;

/** The strength class of the bottom chord of a bought truss as it is drawn, and of the plate under it where one is given: the weakest. @param {any} h @param {string} [plate] its section */
export const chordClass = (h, plate) => weakest(h.rules.structure, [h.rules.framing.house_roof.truss.bottom_chord, ...(plate ? [plate] : [])].map((x) => h.b.cat.calcClass(x)));

/**
 * A truss on a support `contact` mm wide: the stress across the grain of its chord, which runs past the support on `past`
 * sides (30 mm each), against kc,90 on a separate support; cls the strength class.
 */
export function chordBearing(h, N, contact, past, cls) {
  const S = h.rules.structure, t = S.timber, m = t[cls], f = (t.k_c_90.discrete.solid * t.kmod[h.loads.serviceClass][S.snow.duration] * m.f_c_90_k) / m.gamma_M, s = (N * 1000) / (T * (contact + past * t.bearing_extra_mm));
  return { check: `bearing of the truss across the grain, ${Math.round(contact)} mm wide (snow)`, ref: 'EN 1995-1-1 6.1.5', value: r2(s), limit: r2(f), u: s / f, unit: 'MPa' };
}
