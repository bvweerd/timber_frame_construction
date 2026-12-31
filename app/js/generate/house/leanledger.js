// The ledger (*bärregel*) of a lean-to roof on the existing wall, under trusses (monoroof.js) or rafters
// (leanrafters.js): what lands on it stops 10 mm short of the wall, so it bears on less than the width of the ledger. The
// first ledger of the rules that takes one truss or rafter across the grain, between two studs and on the screws of one
// stud: where a truss stands beside a stud nearly all of it goes into that stud, so all of it is counted there. Not
// calculated: how the load reaches the existing wall and what that wall carries (the structural engineer).
import { sizeMember } from '../../structure/members.js';
import { chordBearing, uls } from './chordbearing.js';
import { result } from './bracing.js';

const r2 = (x) => Math.round(x * 100) / 100, size = (x) => x.split('x').map(Number);

/** The gap between the high end of the trusses or rafters and the face of the existing wall (room for the underlay turned up and movement). */
export const LEAN_GAP = 10;

/** The width (mm) of the i-th ledger of the rules (0: the one that is taken when it is enough). */
export const ledgerRoom = (rules, i) => size(rules.framing.house_roof.lean_to.ledgers[i])[0];

/**
 * @param {any} h @param {{ G: number, Q: number, what: string, chord: string }} o G, Q: one truss or rafter on it (kN, characteristic); chord: the strength class of what lands on it
 * @returns {{ section: string, width: number, depth: number, groups: string[], per: number, step: number, N: number, checks: any[], ok: boolean }}
 */
export function sizeLedger(h, { G, Q, what, chord }) {
  const { rules, loads, b } = h, S = rules.structure, T = S.timber, L = rules.framing.house_roof.lean_to, N = uls(h, G, Q), sc = loads.serviceClass, gl = b.cat.glulamClass();
  let out = null;
  for (const section of L.ledgers) {
    const [width, depth] = size(section), glulam = width > 45, cls = glulam ? gl : b.cat.calcClass(section), m = T[cls], contact = width - LEAN_GAP, per = Math.max(L.min_screws_per_stud, Math.ceil(N / L.fv_rd_kN - 1e-9));
    // from above on the ledger: 45 mm along its grain and 30 mm more on both sides
    const f = (T.k_c_90.continuous[glulam ? 'glulam' : 'solid'] * T.kmod[sc][S.snow.duration] * m.f_c_90_k) / m.gamma_M, s = (N * 1000) / (contact * (45 + 2 * T.bearing_extra_mm));
    const member = sizeMember({ S, cat: b.cat, snow: loads.snow, serviceClass: sc, safetyClass: loads.safetyClass, candidates: [{ kind: glulam ? 'glulam' : 'solid', width, depth, section, groups: [glulam ? 'glulam' : 'structural'], cls }], L: L.stud_spacing_mm,
      load: { g: 0, q: 0, width: 0 }, limit: S.deflection.header, bearing: 45, points: [{ u: L.stud_spacing_mm / 2, G, Q }] });
    const room = 1 + Math.floor((depth - 2 * L.screw_edge_mm) / L.screw_step_mm), checks = [
      { ...chordBearing(h, N, contact, 1, chord), check: `${what} on the ledger: across the grain of its chord, ${contact} mm wide (snow)` },
      { check: `ledger under ${what}: across its grain (snow)`, ref: 'EN 1995-1-1 6.1.5', value: r2(s), limit: r2(f), u: s / f, unit: 'MPa' },
      // the support of the ledger is the screws, not a bearing: left out
      ...member.result.checks.filter((c) => !/^bearing/.test(c.check)).map((c) => ({ ...c, check: `ledger between two studs: ${c.check}`, value: r2(c.value), limit: r2(c.limit) })),
      { check: `${per} screws into the stud beside ${what}`, ref: 'EN 1995-1-1 8.2.2', value: r2(N), limit: r2(per * L.fv_rd_kN), u: N / (per * L.fv_rd_kN), unit: 'kN' },
      ...(per > room ? [{ check: `room for the screws in the depth of the ledger (${room} above each other)`, ref: 'rule house_roof.lean_to', value: per, limit: room, u: per / room, unit: '' }] : []),
    ];
    out = { section, width, depth, groups: [glulam ? 'glulam' : 'structural'], per, step: Math.min(60, (depth - 2 * L.screw_edge_mm) / Math.max(1, per - 1)), N, checks, ok: checks.every((c) => c.u <= 1) };
    if (out.ok) return out;
  }
  return out;
}

/** The result of the ledger as a row of the strength table. */
export const ledgerRow = (h, K, wall, spacing) => result(h.b, 'bearing', `Ledger on the existing wall ${wall}`, `${K.section.replace('x', ' × ')}, ${K.N.toFixed(1)} kN each c/c ${spacing}, ${K.per} screws per stud`, K.checks,
  'no ledger of the rules carries it: choose a beam on posts or a wall of its own beside the existing wall (Roof → support of the high side).', 'strength.ledger');
