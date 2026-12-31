// The framing round a loft hatch: noggins at its ends between two joists or bottom chords that are never cut, a trimmer
// beside it, and the check of the ladder with a person on it on that framing and on the joists beside the hatch.
import { ROLE } from '../../core/roles.js';
import { sizeMember } from '../../structure/members.js';
import { struct, clsOf } from '../common.js';
import { result } from './bracing.js';

/**
 * Noggins at the ends of a loft hatch with an angle bracket in each corner away from the hatch; the trimmer screwed to
 * the joist where it lies against it, else on an angle bracket at each end.
 * @param {any} h @param {any} R @param {any} o ga, gb: the faces of the two members · ta: the trimmer · c0h–c1h: the
 *   hatch · H, hb: underside and depth of the members · ct: the ceiling joists of a tie roof, g the first of the two
 */
export function hatchFraming(h, R, { ga, gb, ta, c0h, c1h, H, hb, chord, ct = null, g = 0 }) {
  const { b } = h, A = R.A, fr = { groups: ['structural'], origin: 'rule:house_roof.loft' }, zM = H + hb / 2;
  for (const [c, n, out] of [[c0h - 45, 'start', -1], [c1h, 'end', 1]]) {
    A.box('Hatch noggin (nogging)', chord, [ga, c, H], [gb, c + 45, H + hb], { ...fr, role: ROLE.hatchNoggin, element: `loft/noggin/${n}` });
    // an angle bracket in each inner corner of noggin and chord, on the side away from the hatch
    const cf = out < 0 ? c : c + 45;
    for (const [a, sd] of [[ga, 1], [gb, -1]]) b.angleBracket({ c: A.p(a, cf, zM), nA: A.d(sd, 0, 0), nB: A.d(0, out, 0), note: `hatch noggin – ${ct ? 'ceiling joist' : 'truss bottom chord'}` });
  }
  A.box('Hatch trimmer', chord, [ta, c0h, H], [ta + 45, c1h, H + hb], { ...fr, role: ROLE.hatchTrimmer, element: 'loft/trimmer' });
  for (const [c, d] of [[c0h - 44, 1], [c1h + 44, -1]]) A.screw([ta + 22.5, c, zM], [0, d, 0], { through: 45, receive: 400, penetration: 60, type: 'structural_screw_6', label: 'hatch noggin – trimmer' });
  // a screw into end grain only holds it in place: the trimmer is carried by the joist beside it or by a bracket
  if (gb - ta - 45 < 5) for (let c = c0h + 100; c < c1h - 50; c += 300) A.screw([ta, c, zM], [1, 0, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'hatch trimmer – the joist or chord beside it', pair: true });
  else for (const [c, d] of [[c0h, 1], [c1h, -1]]) b.angleBracket({ c: A.p(ta + 45, c, zM), nA: A.d(1, 0, 0), nB: A.d(0, d, 0), note: 'hatch trimmer – noggin, on the side away from the hatch' });
  hatchLoad(h, R, { L: gb - ga, c0h, c1h, hb, ct, g });
}

/** How far the second plank of a joist beside the hatch stays from its supports (clear of the nailing plates there). */
const PLY_END = 700;

function doubling(h, R, { a, sd, c0, c1 }, hb) {
  const H = h.H - hb;
  R.A.box('Doubled joist beside the hatch', `45x${hb}`, [a, c0, H], [a + 45, c1, H + hb], { groups: ['structural'], role: ROLE.hatchTrimmer, origin: 'rule:house_roof.loft', element: `loft/double/${Math.round(a)}`, note: 'screwed to the ceiling joist beside the hatch: the ladder makes it bend too much alone' });
  for (let c = c0 + 100; c < c1 - 50; c += 300) R.A.screw([sd > 0 ? a : a + 45, c, H + hb / 2], [sd, 0, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'joist beside the hatch – 2 × 45 together', pair: true });
}

/** The ladder and a person on it, all on the noggin at one end of the hatch, down to the joists beside the hatch. */
function hatchLoad(h, R, { L, c0h, c1h, hb, ct, g }) {
  const { b, rules, loads } = h, S = rules.structure, I = S.imposed.stairs, Kg = R.HR.loft.hatch.ladder_kn, C = S.combination, P = { G: Kg, Q: I.Q };
  const common = { S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [struct(hb)], limit: S.deflection.joist, bearing: 45 };
  const nog = sizeMember({ ...common, L, load: { g: 0, q: 0, width: 0 }, points: [{ u: L / 2, ...P }], support: 'the angle brackets' });
  const F = S.safety.gamma_d[loads.safetyClass] * Math.max(C.g_610a * P.G, C.g_610b * P.G + C.q * P.Q) / 2, cap = S.anchors.angle_bracket_shear;
  const rows = nog.result.checks.filter((x) => !/^bearing/.test(x.check)).map((x) => ({ ...x, check: `noggin: ${x.check}` }));
  rows.push({ check: 'angle bracket of a noggin on the joist', ref: 'EN 1995-1-1 8.3.1.1, product data', value: F, limit: cap, u: F / cap, unit: 'kN' });
  if (ct) rows.push(...besideJoists(h, R, { common, P, c0h, c1h, hb, ct, g }));
  result(b, 'beam', 'Loft hatch framing', `noggins 45 × ${hb} over ${Math.round(L)} mm between ${ct ? 'uncut ceiling joists' : 'uncut bottom chords'}, a loft ladder with a person on it (${Kg} + ${I.Q} kN)`, rows, 'move the hatch nearer to a wall under the joists, or ask the engineer.', 'strength.hatch');
}

/**
 * The two joists beside the hatch with half of that load where the noggin meets them, over their own load and the pull of
 * the roof: the person on the ladder, or the storage load on the loft floor – a point load Qk does not count together with qk
 * (EN 1991-1-1 6.2.1 (4)).
 */
function besideJoists(h, R, { common, P, c0h, c1h, hb, ct, g }) {
  const { rules, loads } = h, S = rules.structure, lo = S.imposed.loft;
  /** @type {Map<string, any>} the worst of each check, over both joists */
  const worst = new Map();
  const doubled = [];
  for (const [n, j] of [ct.joists[g], ct.joists[g + 1]].entries()) for (const c of [c0h - 22, c1h + 22]) for (const person of [true, false]) {
    const i = j.sup.findIndex((x, k) => k + 1 < j.sup.length && c > x && c < j.sup[k + 1]);
    if (i < 0) continue;
    const r = sizeMember({ ...common, L: j.sup[i + 1] - j.sup[i], load: { g: ct.gC + (j.loft ? lo.g : 0), q: j.loft && !person ? lo.q : 0, width: ct.trib }, points: [{ u: c - j.sup[i], G: P.G / 2, Q: person ? P.Q / 2 : 0 }], support: 'the top plate' });
    // strong enough but too limp: a second 45 on the side away from the hatch, between the nailing plates at its ends. The
    // ends stay single: they add at most (2e/L)² of the single deflection
    const fin = r.result.checks.find((x) => x.check === 'final deflection');
    if (fin?.u > 1 && r.L > 4 * PLY_END) {
      const f = 0.5 + 0.5 * ((2 * PLY_END) / r.L) ** 2;
      Object.assign(fin, { check: 'final deflection, doubled beside the hatch', value: fin.value * f, u: fin.u * f });
      if (!doubled.some((x) => x.n === n)) doubled.push({ n, a: n ? j.a + 45 : j.a - 45, sd: n ? -1 : 1, c0: j.sup[i] + PLY_END, c1: j.sup[i + 1] - PLY_END });
    }
    for (const x of r.result.checks) if (!(worst.get(x.check)?.u >= x.u)) worst.set(x.check, x);
  }
  for (const x of doubled) doubling(h, R, x, hb);
  if (!worst.size) return [];
  const m = S.timber[clsOf(h, hb)], kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / hb) ** m.kh_exp)), ft = (S.timber.kmod[loads.serviceClass][S.snow.duration] * kh * m.f_t_0_k) / m.gamma_M;
  const t = ((R.tieInfo.H ?? 0) * 1000) / (45 * hb) / ft, bend = Math.max(...[...worst.values()].filter((x) => /^bending/.test(x.check)).map((x) => x.u));
  return [...[...worst.values()].map((x) => ({ ...x, check: `joist beside the hatch: ${x.check}` })),
    { check: 'joist beside the hatch as tie: pull of the rafters + bending with the ladder', ref: 'EN 1995-1-1 6.2.3 (6.17)', value: t + bend, limit: 1, u: t + bend, unit: '' }];
}
