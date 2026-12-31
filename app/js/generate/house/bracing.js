// What the stability checks and the connections share: the sheets and pieces of wall that brace the house, and how a
// result is reported.
import { sheetNail } from '../../structure/screws.js';
import { extent, refOf } from './plan.js';
import { percentOf } from '../../core/rounding.js';

/**
 * The sheets of a wall that brace it: only those fixed to the frame that carries the load (or the studs of a partition),
 * with at most a membrane between. A plasterboard on the battens of a service cavity, or a wind barrier on an outer
 * insulation frame, is not fixed along its edges to the braced frame (EN 1995-1-1 9.2.4.2) and does not count.
 * @param {any[]} layers
 */
export function rackingSheets(layers) {
  const solid = layers.filter((l) => l.kind !== 'membrane');
  return solid.filter((l, i) => l.kind === 'sheet' && [solid[i - 1], solid[i + 1]].some((n) => n?.kind === 'frame' && (n.role === 'loadbearing' || n.role === 'partition')));
}

/**
 * Full-height sheathed pieces of a wall between the openings (with their studs), at least min_panel long, each with
 * its sheets: { p length, eff effective length }. Every sheet counts by its own width b (the joints c/c sheet_width
 * from the start of the wall): b · min(1, b / (h/2)), and not at all under h / 4 (EN 1995-1-1 9.2.4.2 (2), (4)).
 */
export function panels(h, wall, min) {
  const ref = refOf(wall);
  const [u0, u1] = extent(wall, ref);
  let pieces = [[u0, u1]];
  for (const o of h.openings.get(wall.id) ?? []) pieces = pieces.flatMap(([a, c]) => (a < o.u1 + o.k && c > o.u0 - o.k ? [[a, o.u0 - o.k], [o.u1 + o.k, c]] : [[a, c]]));
  const W = h.rules.framing.house.sheet_width_mm, b0 = h.H / 2;
  return pieces.filter(([a, c]) => c - a >= min).map(([a, c]) => {
    const cuts = [a, ...Array.from({ length: Math.ceil((c - u0) / W) }, (_, i) => u0 + (i + 1) * W).filter((x) => x > a + 1 && x < c - 1), c];
    return { a, p: c - a, eff: cuts.slice(1).map((x, i) => x - cuts[i]).reduce((t, x) => t + (x < h.H / 4 ? 0 : x * Math.min(1, x / b0)), 0) };
  });
}

/**
 * Design capacity of one fastener at the edge of a sheet under wind (kN), null for a sheet that does not brace. The joint has
 * two materials: kmod = √(kmod of the timber · kmod of the sheet) (EN 1995-1-1 2.3.2.1 (2)), the sheet in its own service class.
 * The value of the rules stands for studs of C24, a lighter
 * class of the stud section takes its share. @param {any} h @param {string} material @param {string} [stud] section
 */
export function edgeFastener(h, material, stud) {
  const S = h.rules.structure, x = S.racking.sheets[material];
  if (!x) return null;
  const c = h.loads.serviceClass, kmod = Math.sqrt(S.timber.kmod[c][S.wind.duration] * x.kmod[Math.max(c, x.class ?? 1) - 1]);
  return ((kmod * x.F_f_Rk) / x.gamma_M) * (stud && x.nail ? sheetNail(S, h.b.cat.calcClass(stud), x.nail) : 1);
}

/** Racking capacity of a full-height wall of these layers per metre (kN/m, EN 1995-1-1 9.2.4.2 (4), (5)). close: OSB nailed closer at its edges. */
export function rackingPerMetre(h, layers, close = false, stud = undefined) {
  const RK = h.rules.structure.racking, other = RK.other_face;
  const f = rackingSheets(layers).map(({ material }) => { const x = RK.sheets[material]; return { material, v: x ? (edgeFastener(h, material, stud) ?? 0) / ((close && x.s_close ? x.s_close : x.s) / 1000) : 0 }; }).sort((p, q) => q.v - p.v);
  return (f[0]?.v ?? 0) + f.slice(1).reduce((a, x) => a + (x.material === f[0].material ? other.alike : other.different) * x.v, 0);
}

/**
 * The wind force a wall takes (kN, design), the largest of the two wind directions with the twist of the building
 * (stability.js; docs/architecture.md). at: 'top' what comes in at its top plate, 'foot' what leaves at its bottom plate.
 * @param {any} h ground storey or a level of it @param {string} id wall @param {'top'|'foot'} [at]
 */
export function windForce(h, id, at = 'foot') { return Math.max(0, ...(h.windForces ?? []).filter((x) => x.wall === id).map((x) => x[at])); }

/** Push a result and report it. */
export function result(b, kind, member, section, checks, help, code) {
  const worst = checks.reduce((a, c) => (c.u > a.u ? c : a), checks[0]);
  const ok = worst.u <= 1;
  b.strength.push({ kind, member, section, ok, utilisation: worst.u, governs: worst.check, checks });
  if (ok) b.message('info', `${member}: ${section}, utilisation ${percentOf(worst.u)} % (${worst.check}).`, code);
  else b.message('error', `Strength: ${member} – ${section} reaches ${percentOf(worst.u)} % in ${worst.check}; ${help}`, code);
  return ok;
}
