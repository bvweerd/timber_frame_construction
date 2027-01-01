// Helpers shared by the generators of the shed and of the house: spacing members, filling a surface with boards,
// the strength result of a header and the limits of the building type. spacedPositions and fillBoards are ported
// from Buildplans (`hoh`, `verdeelPlanken`; docs/provenance.md).

import { HEADER_KINDS } from '../structure/members.js';
import { percentOf } from '../core/rounding.js';
import { refOf } from './house/plan.js';

/** Height of a window: the project's, else the default of the rules (house or outbuilding). @param {any} o @param {any} rules */
export const windowHeight = (o, rules, shed = false) => o.height ?? rules.framing.opening[shed ? 'shed_window_height_mm' : 'window_height_mm'];

/** A solid section of n plies 45 × d, as structure/members.js sizes it (in the strength class of the catalogue). @param {number} d @param {number} [n] */
export const struct = (d, n = 1) => ({ kind: 'solid', width: 45 * n, depth: d, section: `45x${d}`, groups: ['structural'] });

/** The weakest of some strength classes: the least dense (it holds the fasteners), of equal ones the least strong. @param {any} S rules.structure @param {string[]} list */
export const weakest = (S, list) => list.reduce((p, q) => (S.timber[q].rho_k - S.timber[p].rho_k || S.timber[q].f_m_k - S.timber[p].f_m_k) < 0 ? q : p);
/** The strength class the calculation takes for structural timber 45 × depth, by the catalogue; of several depths the weakest. @param {any} h context @param {...number} depths */
export const clsOf = (h, ...depths) => weakest(h.rules.structure, depths.map((d) => h.b.cat.calcClass(`45x${d}`)));

/** The weakest top plate under joists that end on the lines `at` (across the joists): of the walls along them, by the catalogue; null where none stands there (a beam). @param {any} h the storey below @param {(p: number[]) => number[]} ac x, y → along the ridge or floor beams, across @param {number[]} at */
export function plateOn(h, ac, at) {
  const on = h.walls.filter((w) => at.some((c) => [w.a, w.b].every((p) => Math.abs(ac(p)[1] - c) < 1))).map((w) => h.b.cat.calcClass(refOf(w).stud));
  return on.length ? { cls: weakest(h.rules.structure, on) } : null;
}

/** Positions (lower edge) of members of width w between a0 and a1, at most c centre to centre, first and last at the ends. */
export function spacedPositions(a0, a1, w, c = 600) {
  const n = Math.max(1, Math.ceil((a1 - a0 - w) / c - 1e-9)), s = (a1 - a0 - w) / n;
  return Array.from({ length: n + 1 }, (_, i) => a0 + i * s);
}

/**
 * Fill a0..a1 with boards of width w and gap g: full boards, the last one ripped so the surface is filled; a last
 * strip under `min` makes the last two boards equally ripped. Ported from Buildplans `verdeelPlanken`.
 * @returns {{ a0: number, a1: number, rip?: number }[]}
 */
export function fillBoards(a0, a1, w, gap, min = 60) {
  const S = a1 - a0, rip = (b) => (b < w - 0.01 ? b : undefined);
  if (S <= w) return [{ a0, a1, rip: rip(S) }];
  const n = Math.ceil((S + gap) / (w + gap) - 1e-6);
  const last = S - (n - 1) * (w + gap);
  if (last < min) {
    if (n === 2) { const b2 = (S - gap) / 2; return [{ a0, a1: a0 + b2, rip: rip(b2) }, { a0: a1 - b2, a1, rip: rip(b2) }]; }
    const b2 = (w + last) / 2, out = [];
    for (let i = 0; i < n; i++) { const a = a0 + i * (w + gap) - (i === n - 1 ? w - b2 : 0), b = i >= n - 2 ? b2 : w; out.push({ a0: a, a1: a + b, rip: rip(b) }); }
    return out;
  }
  const out = [];
  let a = a0;
  for (let i = 0; i < n; i++) { const b = i === n - 1 ? Math.min(w, last) : w; out.push({ a0: a, a1: a + b, rip: rip(b) }); a += b + gap; }
  return out;
}

/** Record the calculation of a header (b.strength) and report it: info when it passes, an error naming the check when not. */
export function reportHeader(b, o, H, extra = '') {
  const pct = (u) => `${percentOf(u)} %`;
  const name = `${H.kind === 'solid' ? `${H.plies ?? 2} × ${H.section} ${H.cls}${H.sandwich ? `, a sandwich with ${H.sandwich.core} mm mineral wool (1 outside, ${H.plies - 1} inside),` : ''}` : `limträ ${H.section} ${H.cls}`} on ${H.jacks} jack stud${H.jacks > 1 ? 's' : ''} each side`;
  b.strength.push({ kind: 'beam', member: `Header ${o.id}`, section: name, span: H.L, jacks: H.jacks, load: H.load, ok: H.ok, utilisation: H.result?.utilisation, governs: H.result?.governs, checks: H.result?.checks ?? [] });
  if (!H.result) return;
  if (H.ok) b.message('info', `Header ${o.id} (${o.wall}, opening ${o.width} mm): ${name}, utilisation ${pct(H.result.utilisation)} (${H.result.governs}; line load ${H.load.uls.toFixed(2)} kN/m ULS${extra}).`, 'strength.header');
  else if (!HEADER_KINDS.includes(o.header ?? 'auto')) b.message('error', `Strength: header ${o.id} – the chosen section, ${name}, reaches ${pct(H.result.utilisation)} in ${H.result.governs}; it is not replaced – choose another section or auto.`, 'strength.header');
  else b.message('error', `Strength: header ${o.id} – no ${['solid', 'packed'].includes(o.header) ? 'solid' : o.header === 'glulam' ? 'glulam' : ''} section passes; the largest, ${name}, reaches ${pct(H.result.utilisation)} in ${H.result.governs}${extra}${['solid', 'packed'].includes(o.header) ? ' – a narrower opening, more support (a post or a wall under the load) or a glulam (limträ) header' : ''}.`, 'strength.header');
}

/**
 * Limits of the building type (rules/building_types.yaml): footprint and ridge height. A type without limits (a house)
 * only gives its permit text.
 * @param {any} b builder @param {any} type @param {number} m2 byggnadsarea @param {number} ridge mm above the ground
 * @param {string} [measured] what m2 is the outside of (a carport has no walls)
 */
export function checkType(b, type, m2, ridge, measured = 'outside of the walls') {
  if (!type) { b.message('warning', 'Building type: this project names one the app does not know, so the limits for area, height and boundary are not checked. Choose the building type.', 'type.info'); return; }
  if (type.max_area_m2 == null) { if (type.permit) b.message('info', `${type.name}: ${type.permit}`, 'type.info'); return; }
  if (m2 > type.max_area_m2 + 1e-6) b.message('warning', `Footprint ${m2.toFixed(1)} m² (${measured}): larger than ${type.max_area_m2} m², the limit without a permit – a building permit (bygglov) is needed.`, 'type.area');
  if (type.max_ridge_mm != null && ridge > type.max_ridge_mm) b.message('warning', `Ridge height ${Math.round(ridge)} mm above the ground: without a building permit (bygglov) it may be at most ${(type.max_ridge_mm / 1000).toFixed(1)} m.`, 'type.ridge');
  b.message('info', `${type.name}: up to ${type.max_area_m2} m²${type.max_ridge_mm != null ? ` and ${(type.max_ridge_mm / 1000).toFixed(1)} m ridge height` : ''}; at least ${(type.boundary_distance_mm / 1000).toFixed(1)} m from the boundary (closer only with the neighbours' written consent). ${type.permit}`, 'type.info');
}

/**
 * Fire: the nearest other building (site.neighbour, only the user knows it) against rules/building_types.yaml
 * fire_distance: what is asked. The facing walls of a house are checked in house/fire.js.
 * @param {any} b @param {any} rules @param {any} project @param {number} m2 byggnadsarea of this building
 */
export function checkNeighbour(b, rules, project, m2) {
  const N = project.site?.neighbour, F = rules.buildingTypes.fire_distance, d = N?.distance;
  const annex = /^complement/.test(project.settings.buildingType ?? ''), own = annex && m2 <= F.small_m2;
  if (F && d == null && annex && !own) b.message('info', `Fire: no distance to another building entered. Nearer than ${F.free_mm / 1000} m the walls that face each other need protection against fire; a closed garage and an annex to live in need it towards your own house too (BFS 2024:7 6 kap. 5 and 8 §§). Enter the distance and the app checks it.`, 'fire.distance');
  if (d == null || !(d >= 0) || !F) return;
  const m = (d / 1000).toFixed(1);
  if (d >= F.free_mm) b.message('info', `Fire: the nearest other building at ${m} m – checked against ${F.free_mm / 1000} m (BFS 2024:7 6 kap. 5 §).`, 'fire.distance');
  else if (N.small || own) b.message('info', `Fire: the nearest other building at ${m} m: an outbuilding of at most ${F.small_m2} m² beside a house needs no protection against fire between them (BFS 2024:7 6 kap. 10 §).`, 'fire.distance');
  else {
    const free = F.unrated.find(([lo, hi]) => d >= lo && d < hi)?.[2] ?? 0;
    const text = `Fire: the nearest other building at ${m} m, nearer than ${F.free_mm / 1000} m: the facing walls need a fire separation, shared over both but at least ${F.rating} in each, with at most ${free} m² of windows and other parts without a fire class (BFS 2024:7 6 kap. 5 and 7 §§).`;
    if (project.kind === 'house' && N.side) b.message('info', text, 'fire.distance');
    else b.message('warning', `${text} ${project.kind === 'house' ? 'Say on which side of the plan it stands: the walls, windows and eaves on that side are then checked.' : project.kind === 'carport' ? 'An open carport has no walls to separate with: put it further away, or have a fire engineer look at it with the municipality.' : 'The app does not design it for a shed: put the walls with windows elsewhere or move the shed.'}`, 'fire.distance');
  }
}

/** The entry of rules/climate.yaml for the municipality of the site (older projects may use a town name). @param {any} rules @param {any} site */
export function municipalityOf(rules, site) {
  const C = rules.climate, name = C?.aliases?.[site?.municipality] ?? site?.municipality;
  return name ? C?.municipalities.find((m) => m.name === name) : undefined;
}

/**
 * The design winter temperature (DVUT, one day, 1991–2020) for the heating power: the plot's own when the project gives it
 * (site.dvut, e.g. from SMHI's list for the nearest station or a correction for its height), else the town of the municipality,
 * else Stockholm. @param {any} rules @param {any} site
 */
export function designTemperature(rules, site) {
  return Number.isFinite(site?.dvut) ? site.dvut : municipalityOf(rules, site)?.dvut ?? municipalityOf(rules, { municipality: 'Stockholm' })?.dvut ?? -15;
}

/** Snow and wind of the project against the zones of its municipality (BFS 2024:6): too low is a warning. @param {any} b @param {any} rules @param {any} site @param {boolean} wind */
export function siteClimate(b, rules, site, wind) {
  const m = municipalityOf(rules, site);
  if (!m) return;
  for (const [what, value, [lo, hi], town, unit] of [['Snow load', site.snowLoad, m.sk_zones, m.sk_town, 'kN/m²'], ...(wind ? [['Wind speed', site.windSpeed, m.vb_zones, m.vb_town, 'm/s']] : [])]) {
    if (value == null) continue;
    const zones = lo === hi ? `is one zone, ${lo} ${unit}` : `has zones from ${lo} to ${hi} ${unit}, the town of ${m.name} ${town}`;
    if (value < lo) b.message('warning', `${what}: ${value} ${unit} is lower than any zone of ${m.name}, which ${zones} (BFS 2024:6; the maps changed in 2025). Choose the municipality again or enter the value of the plot.`, 'site.climate');
    else if (lo !== hi) b.message('info', `${what}: ${value} ${unit}. ${m.name} ${zones}; look up the plot on Boverket's map (rules/climate.yaml).`, 'site.climate');
  }
}

/**
 * Rolls of roofing underlay for slopes: whole strips along the eaves, each lapped over the one below, the top one over the
 * ridge or hip or up the wall, unless the other side of the ridge does (`to`: up to the ridge only). @param {any} U rules underlay @param {{ m2: number, up: number, to?: boolean }[]} slopes area and length up the slope (mm)
 * @returns {{ rolls: number, metres: number }} metres of strip
 */
export function underlay(U, slopes) {
  const metres = slopes.reduce((sum, { m2, up, to }) => sum + Math.max(1, Math.ceil((up + (to ? 0 : U.ridge_mm) - U.lap_mm) / (U.width_mm - U.lap_mm))) * ((m2 * 1e6) / up + 2 * U.cut_mm) / 1000, 0);
  return { metres, rolls: Math.ceil((metres * (1 + U.end_lap_mm / (U.roll_m * 1000))) / U.roll_m) };
}
