// What the stability checks and the connections share: the sheets and pieces of wall that brace the house, and how a
// result is reported.
import { extent, highest, refOf } from './plan.js';
import { percentOf } from '../../core/rounding.js';
import { sheetNail } from '../../structure/screws.js';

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
 * The effective length of the sheets over [x0, x1] of a panel with these joints: b · min(1, b / (h/2)), nothing under h / 4
 * (EN 1995-1-1 9.2.4.2 (2), (4)). h is the height of the wall where the sheet stands: of a raked wall its highest place there.
 * A sheet with an edge at one of bare (no timber behind it, sheetframe.js) is not nailed all round: nothing.
 */
export function sheetWidths(h, wall, x0, x1, joints, bare = []) {
  const cuts = [x0, ...joints.filter((x) => x > x0 + 1 && x < x1 - 1), x1], loose = (x) => bare.some((y) => Math.abs(y - x) < 2);
  return cuts.slice(1).reduce((t, x, i) => { const w = x - cuts[i], H = w > 1 ? highest(wall, cuts[i], x, h.H) : Infinity; return t + (w < H / 4 || loose(x) || loose(cuts[i]) ? 0 : w * Math.min(1, w / (H / 2))); }, 0);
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
  const W = h.rules.framing.house.sheet_width_mm;
  // the faces with their share of the capacity (rackingFaces)
  const laid = (wall.layers ?? []).some((l) => l.sheets), S = laid ? rackingFaces(h, wall.layers, h.b.cat.calcClass(ref.stud), h.nailClose).filter((x) => x.layer.sheets && x.v > 0).map((x) => ({ s: x.layer.sheets, k: x.v })) : [], all = S.reduce((t, x) => t + x.k, 0);
  // the sheets as they are laid (sheetframe.js): at an inner corner the inside sheet starts at the face of the other wall
  const eff = (a, c, s) => sheetWidths(h, wall, Math.max(a, s?.u0 ?? a), Math.min(c, s?.u1 ?? c), s?.joints ?? Array.from({ length: Math.ceil((c - u0) / W) }, (_, i) => u0 + (i + 1) * W), s?.bare);
  return pieces.map(([a, c]) => (S.length ? [Math.max(a, Math.min(...S.map((x) => x.s.u0))), Math.min(c, Math.max(...S.map((x) => x.s.u1)))] : [a, c])).filter(([a, c]) => c - a >= min)
    .map(([a, c]) => ({ a, p: c - a, eff: S.length ? S.reduce((t, x) => t + (x.k / all) * eff(a, c, x.s), 0) : eff(a, c, null) }));
}

/**
 * Design capacity of one fastener at the edge of a sheet under wind (kN), null for a sheet that does not brace. The joint has
 * two materials: kmod = √(kmod of the timber · kmod of the sheet) (EN 1995-1-1 2.3.2.1 (2)), the sheet in its own service class.
 * In lighter timber than C24 it holds less (screws.js sheetNail).
 * @param {any} h @param {string} material @param {string} cls strength class of the timber it goes in
 */
export function edgeFastener(h, material, cls) {
  const S = h.rules.structure, x = S.racking.sheets[material];
  if (!x) return null;
  const c = h.loads.serviceClass, kmod = Math.sqrt(S.timber.kmod[c][S.wind.duration] * x.kmod[Math.max(c, x.class ?? 1) - 1]);
  return (kmod * x.F_f_Rk * sheetNail(S, cls, x.nail)) / x.gamma_M;
}

/** The sheets that brace a wall with what each adds per metre (kN/m), the strongest first, the others by other_face (EN 1995-1-1 9.2.4.2 (4), (5)). */
function rackingFaces(h, layers, cls, close = 0) {
  const RK = h.rules.structure.racking, other = RK.other_face;
  const f = rackingSheets(layers).map((layer) => { const { material } = layer, x = RK.sheets[material]; return { layer, material, v: x ? (edgeFastener(h, material, cls) ?? 0) / ((close && x.s_close ? close : x.s) / 1000) : 0 }; }).sort((p, q) => q.v - p.v);
  return f.map((x, i) => (i ? { ...x, v: (x.material === f[0].material ? other.alike : other.different) * x.v } : x));
}

/** Racking capacity of a full-height wall of these layers per metre (kN/m). cls: the class of the studs; close: the spacing (mm) of the nails of OSB nailed closer at its edges, or 0. */
export function rackingPerMetre(h, layers, cls, close = 0) { return rackingFaces(h, layers, cls, close).reduce((a, x) => a + x.v, 0); }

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
