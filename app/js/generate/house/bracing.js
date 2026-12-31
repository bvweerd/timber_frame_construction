// What the stability checks and the connections share: the sheets and pieces of wall that brace the house, and how a
// result is reported.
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

/** The effective length of the sheets over [x0, x1] of a panel with these joints: b · min(1, b / (h/2)), nothing under h / 4 (EN 1995-1-1 9.2.4.2 (2), (4)). */
export function sheetWidths(h, x0, x1, joints) {
  const cuts = [x0, ...joints.filter((x) => x > x0 + 1 && x < x1 - 1), x1];
  return cuts.slice(1).map((x, i) => x - cuts[i]).reduce((t, x) => t + (x < h.H / 4 ? 0 : x * Math.min(1, x / (h.H / 2))), 0);
}

/**
 * Full-height sheathed pieces of a wall between the openings (with their studs), at least min_panel long, each with
 * its sheets: { p length, eff effective length }. Every sheet counts by its own width b between the joints it is laid with (two
 * layers with other joints: the mean by their share of the capacity; without a layout c/c sheet_width from the start of the wall): b · min(1, b / (h/2)), and not at all under h / 4 (EN 1995-1-1 9.2.4.2 (2), (4)).
 */
export function panels(h, wall, min) {
  const ref = refOf(wall);
  const [u0, u1] = extent(wall, ref);
  let pieces = [[u0, u1]];
  for (const o of h.openings.get(wall.id) ?? []) pieces = pieces.flatMap(([a, c]) => (a < o.u1 + o.k && c > o.u0 - o.k ? [[a, o.u0 - o.k], [o.u1 + o.k, c]] : [[a, c]]));
  const W = h.rules.framing.house.sheet_width_mm, RK = h.rules.structure?.racking;
  // the faces with their share of the capacity: the strongest, and other_face of the others (9.2.4.2 (5); stability.js)
  const S = rackingSheets(wall.layers ?? []).filter((l) => l.sheets && RK?.sheets[l.material]).map((l) => { const x = RK.sheets[l.material]; return { s: l.sheets, k: x.F_f_Rk / x.gamma_M / ((h.nailClose && x.s_close) || x.s) }; }).sort((x, y) => y.k - x.k)
    .map((x, i) => ({ s: x.s, k: x.k * (i ? RK.other_face : 1) })), all = S.reduce((t, x) => t + x.k, 0);
  // the sheets as they are laid (sheetframe.js): at an inner corner the inside sheet starts at the face of the other wall
  const eff = (a, c, s) => sheetWidths(h, Math.max(a, s?.u0 ?? a), Math.min(c, s?.u1 ?? c), s?.joints ?? Array.from({ length: Math.ceil((c - u0) / W) }, (_, i) => u0 + (i + 1) * W));
  return pieces.map(([a, c]) => (S.length ? [Math.max(a, Math.min(...S.map((x) => x.s.u0))), Math.min(c, Math.max(...S.map((x) => x.s.u1)))] : [a, c])).filter(([a, c]) => c - a >= min)
    .map(([a, c]) => ({ a, p: c - a, eff: S.length ? S.reduce((t, x) => t + (x.k / all) * eff(a, c, x.s), 0) : eff(a, c, null) }));
}

/** Push a result and report it. */
export function result(b, kind, member, section, checks, help, code) {
  const worst = checks.reduce((a, c) => (c.u > a.u ? c : a), checks[0]);
  const ok = worst.u <= 1;
  b.strength.push({ kind, member, section, ok, utilisation: worst.u, governs: worst.check, checks });
  if (ok) b.message('info', `${member}: ${section}, utilisation ${percentOf(worst.u)} % (${worst.check}).`, code);
  else b.message('error', `Strength: ${member} – ${section} reaches ${percentOf(worst.u)} % in ${worst.check}; ${help}`, code);
  return ok;
}
