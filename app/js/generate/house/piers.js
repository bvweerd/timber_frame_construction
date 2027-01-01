// Concrete piers on cast pads under the beams and packs of joists of a crawl space, and the checks of a footing on the
// ground: the pressure (rules/structure.yaml foundation.ground) and the concrete as an unreinforced footing.
import { lineLoad } from '../../structure/loads.js';
import { groundOf, onGround } from './groundwork.js';
import { groundNear, pierOnSlope } from './slope.js';
import { plainPier } from '../../structure/groundwall.js';
import { ROLE } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';

/** The pressure on the ground (design, kPa) and the concrete as an unreinforced footing (EN 1992-1-1 12.9.3). */
export function groundChecks(h, su, a, hF, B, square = false) {
  const S = h.rules.structure, g = groundOf(S, h.project.building.foundation), sg = g.kind ? onGround(h.rules, su, B, square) : su;   // ground not known: no spread, the safe side
  const D = S.foundation, fctd = (D.concrete.alpha_ct_pl * D.concrete.C25.f_ctk_005) / D.concrete.gamma_c, lim = g.kpa;
  const need = Math.sqrt((3 * su) / 1000 / fctd), have = a > 0 ? (0.85 * hF) / a : Infinity;
  return [
    { check: 'pressure on the ground', ref: 'SS-EN 1997-1, table value of the ground (rules foundation.ground)', value: sg, limit: lim, u: sg / lim, unit: 'kPa' },
    { check: 'concrete as unreinforced footing: 0.85·hF/a ≥ √(3σgd/fctd)', ref: 'SS-EN 1992-1-1 12.9.3', value: have, limit: need, u: need / have, unit: '' },
  ];
}

/** The top of the pad (z) of a pier or cast column at [a, c] of the crawl frame. On a slope the pad goes down with the ground. */
const padTop = (h, F, /** @type {number[]} */ [a, c]) => (h.cellar ? h.cellar.zF : (h.terrain ? Math.round(groundNear(h, F.xy(a, c, 0))) : -h.rules.framing.house.crawl.floor_above_ground_mm) - h.rules.framing.house.crawl.footing_below_ground_mm);
/** The height of that pier under something at zTop. @param {any} h @param {any} F @param {number[]} at @param {number} zTop */
export const pierHeight = (h, F, at, zTop) => Math.max(0, zTop - padTop(h, F, at));

/**
 * The smallest pad of the rules under a pier 200 × 200, H mm high, with N kN (design) on it: the thinnest that passes, then the
 * narrowest. The pier weighs on it as well, and in a basement the floor over it. `load`: N with the pier (kN).
 */
export function pierPad(h, N, H = 0) {
  const S = h.rules.structure, C = h.rules.framing.house.crawl, over = h.cellar ? h.rules.framing.house.basement.slab_mm : 0;
  const load = N + lineLoad(S, { g: (S.foundation.concrete_kn_m3 * 0.2 * H) / 1000, q: 0, width: 200, safetyClass: h.loads.safetyClass }).uls;
  let r;
  for (const t of C.pier_pad_thickness_mm) {
    const own = lineLoad(S, { g: (S.foundation.concrete_kn_m3 * (t + over)) / 1000, q: 0, width: 1000, safetyClass: h.loads.safetyClass }).uls;
    for (const B of C.pier_pads_mm) { const checks = groundChecks(h, load / (B / 1000) ** 2 + own, (B - 200) / 2, t, B, true); r = { B, t, load, checks, ok: checks.every((x) => x.u <= 1) }; if (r.ok) return r; }
  }
  return r;
}

const TUBE = 600;
/** The form tubes of 600 mm, with their concrete, one on the other in a pier (catalogue: concrete_pier). @param {number} height mm */
export const tubes = (height) => Math.max(1, Math.ceil((height - 1) / TUBE));

/** Piers on their pads under a beam or a pack of joists `width` wide at the places [a, c] of the crawl frame, their top at zTop. */
export function piers(h, F, places, { pad, zTop, width, acrossA = false, note, what, N = 0 }) {
  const { b } = h, { B, t } = pad;
  const base = (a, c) => padTop(h, F, [a, c]);
  if (!places.length) return;
  if (h.cellar) { columns(h, F, places, { pad, zTop, width, acrossA, note, what, N }); return; }
  b.quantity('concrete_c25', places.length * (B / 1000) ** 2 * (t / 1000), `pads ${B} × ${B} × ${t} under the piers`);
  const sq = (a, c, k, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => F.xy(a + x * k, c + y * k, z));
  if (h.terrain) pierOnSlope(h, N, zTop - Math.min(...places.map(([a, c]) => base(a, c))), what);
  let n = 0;
  for (const [a, c] of places) {
    const z0 = base(a, c); n += tubes(zTop - z0);
    b.shape({ name: 'Pad under a pier', role: ROLE.footing, poly: sq(a, c, B / 2, z0 - t), n: [0, 0, 1], axis: F.xy(1, 0, 0), t, colour: '#bdbdbd', layer: 'floor' });
    b.shape({ name: 'Concrete pier', role: ROLE.pier, poly: sq(a, c, 100, z0), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: zTop - z0, colour: '#a8a8a8', layer: 'floor' });
    b.hardware({ id: 'pier_bracket', pos: F.xy(a, c, zTop - 3), n: [0, 0, 1], axis: acrossA ? F.xy(0, 1, 0) : F.xy(1, 0, 0), size: [width + 10, 150, 3], label: 'pier bracket', note });
  }
  b.item('concrete_pier', n, `${what}: form tubes ø200 × ${TUBE}, one on the other`);
}

/** Cast columns from a pad under the slab of a basement (h.cellar.zF: its underside) up to a beam or a pack of joists. */
function columns(h, F, places, { pad: { B, t }, zTop, width, acrossA, note, what, N }) {
  const { b, rules } = h, K = rules.framing.house.basement, D = rules.structure.foundation, w = K.column_mm, z0 = h.cellar.zF, H = zTop - z0, n = places.length, R = rules.framing.house.groundwork.bars;
  const sq = (a, c, k, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => F.xy(a + x * k, c + y * k, z));
  for (const [a, c] of places) {
    b.shape({ name: 'Pad under a column', role: ROLE.footing, poly: sq(a, c, B / 2, z0 - t), n: [0, 0, 1], axis: F.xy(1, 0, 0), t, colour: '#bdbdbd', layer: 'floor' });
    b.shape({ name: 'Concrete column', cast: true, role: ROLE.pier, poly: sq(a, c, w / 2, z0), n: [0, 0, 1], axis: F.xy(1, 0, 0), t: H, colour: '#a8a8a8', layer: 'floor' });
    b.hardware({ id: 'pier_bracket', pos: F.xy(a, c, zTop - 3), n: [0, 0, 1], axis: acrossA ? F.xy(0, 1, 0) : F.xy(1, 0, 0), size: [width + 10, 150, 3], label: 'pier bracket', note });
    h.cellar.columns.push({ at: F.xy(a, c, 0).slice(0, 2), pad: B, t });
  }
  b.quantity('concrete_c25', (n * (B * B * t + w * w * H)) / 1e9, `columns ${w} × ${w} on pads ${B} × ${B} × ${t} ${what}`);
  b.quantity('rebar_12', (n * (4 * (H + t + R.bond * R.d) + 2 * Math.ceil(B / R.strip_cc_mm) * (B - 2 * R.cover_mm))) / 1000, `4 ø${R.d} in every column with their starters, the pads c/c ${R.strip_cc_mm} both ways`);
  const own = lineLoad(rules.structure, { g: (D.concrete_kn_m3 * w * H) / 1e6, q: 0, width: w, safetyClass: h.loads.safetyClass }).uls, checks = plainPier({ N: N + own, b: w, h: w, L: H, f_ck: D.reinforced.f_ck, alpha_cc_pl: D.concrete.alpha_cc_pl, gamma_c: D.concrete.gamma_c });
  b.strengthResult('foundation', `Basement: columns ${what}`, { checks, ok: checks.every((x) => x.u <= 1) }, `${w} × ${w} mm C25/30, ${Math.round(H)} mm high, ${N.toFixed(1)} kN (design), counted without its bars`, { code: 'strength.foundation', error: (top) => `Strength: the columns of the basement ${what} reach ${percentOf(top.u)} % in ${top.check}; a thicker or reinforced column, by the engineer.` });
}

/** The texts of the strength result of a footing on the ground. */
export const GROUND = {
  code: 'strength.foundation',
  info: (top, r, member, name) => `${member}: ${name}, utilisation ${percentOf(top.u)} % (the ground: see the message foundation.ground).`,
  error: (top, r, member) => `Strength: ${member} – ${r.B} mm wide reaches ${percentOf(top.u)} % in ${top.check}; ask the engineer (a wider, reinforced footing, or piers closer together).`,
};
