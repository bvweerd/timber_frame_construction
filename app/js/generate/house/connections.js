// Connections checked by calculation outside the racking (stability.js): joist hangers against their product data, the
// bottom plates of the interior walls, and the way of the wind uplift from the rafters down to the foundation. The
// values are in rules/structure.yaml (anchors, joist_hangers); docs/structural-review.md.
import { extent, refOf } from './plan.js';
import { timberFloor } from './frame.js';
import { rackingSheets, panels, result } from './bracing.js';
import { secondPlank } from './planks.js';
import { sheetNail } from '../../structure/screws.js';

const r2 = (x) => Math.round(x * 100) / 100;

/**
 * A joist hanger, chosen by the number of plies and the depth, with the force it carries (checked in hangerChecks).
 * @param {any} h @param {{ plies: number, depth: number, F: number, H?: number, U?: number, duration: string, what: string, pos: number[], n: number[], axis: number[], size: number[], note: string, second?: { along?: number[], up?: number, depth?: number } }} o
 *   second: it hangs on two planks, the second one takes half (planks.js) · F down, H sideways and U up, kN design
 */
export function hanger(h, { plies, depth, F, H = 0, U = 0, duration, what, second, ...o }) {
  const T = h.rules.structure.joist_hangers.types.filter((x) => plies <= x.plies), fit = T.filter((x) => x.plies === T[0]?.plies && depth >= x.min_depth);
  const t = fit.at(-1);
  if (!t) { h.b.message('error', `Joist hanger: none in the catalogue for ${plies} × 45 × ${depth} (${what}).`, 'strength.hanger'); return; }
  h.b.hardware({ id: t.item, label: 'joist hanger', ...o });
  (h.b.hangers ??= []).push({ t, F, H, U, duration, what, second: second ? secondPlank(h, { depth, ...o, ...second, F, duration }) : null });
}

/** The most loaded hanger of each kind against its product data. */
export function hangerChecks(h) {
  const { b, rules, loads } = h, S = rules.structure, list = b.hangers ?? [];
  if (!list.length) return;
  const rows = new Map();
  for (const x of list) {
    const k = S.timber.kmod[loads.serviceClass][x.duration] / S.joist_hangers.gamma_M, R1 = k * x.t.R1_k, R3 = k * x.t.R3_k, u = Math.hypot(x.F / R1, x.H / R3);
    if (!(rows.get(x.what)?.u >= u)) rows.set(x.what, { check: `${x.what}${x.H ? `, with ${x.H.toFixed(1)} kN sideways` : ''}`, ref: 'ETA-06/0270 (Simpson), EN 1995-1-1 8.3', value: r2(x.F), limit: r2(R1), u, unit: 'kN' });
    // up (the inner end of a lookout joist, lookout.js): against R2
    const R2 = k * (x.t.R2_k ?? 0), uu = x.U > 0 ? (R2 > 0 ? x.U / R2 : Infinity) : 0, key = `${x.what} (uplift)`;
    if (x.U > 0 && !(rows.get(key)?.u >= uu)) rows.set(key, { check: `${x.what}, uplift`, ref: 'ETA-06/0270 (Simpson) R2 (assumed as R3, verify), EN 1995-1-1 8.3', value: r2(x.U), limit: r2(R2), u: uu, unit: 'kN' });
  }
  const top = list.filter((x) => x.second).sort((x, y) => y.second.F / (y.second.n * y.second.R) - x.second.F / (x.second.n * x.second.R))[0], p = top?.second;
  if (p) rows.set('second plank', { check: `half of the load to the second plank on ${p.n} screws ø6 beside the hanger (${top.what})`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: r2(p.F), limit: r2(p.n * p.R), u: p.F / (p.n * p.R), unit: 'kN' });
  result(b, 'anchor', 'Joist hangers', `${list.length} hangers, every hole nailed with the anchor nails of the shopping list`, [...rows.values()], 'more plies, a deeper joist or a stronger hanger – ask the engineer.', 'strength.hanger');
}

/**
 * The fasteners of the bottom plate of a wall in its own storey: their number and what one carries sideways (kN).
 * Exterior walls as frame.js places them; an interior wall that braces the house is bolted like them.
 */
export function plateAnchors(h, wall) {
  const { rules } = h, A = rules.structure.anchors, HF = rules.framing.house, I = rules.framing.fixings.interior_plate, floor = timberFloor(h);
  const len = wall.len - (h.openings.get(wall.id) ?? []).filter((o) => o.kind === 'door' && !wall.exterior).reduce((a, o) => a + o.width, 0);
  if (floor) return { item: 'plate_screw', each: A.floor_screw_shear, min: 150, n: wall.exterior ? Math.floor((len - 250) / (floor.spacing ?? 600)) + 1 : Math.ceil(len / I.spacing_mm) + 1 };
  const bolted = wall.exterior || rackingSheets(wall.layers).length > 0;
  return bolted ? { item: 'expansion_bolt_120', each: A.expansion_bolt_shear, min: 300, n: Math.max(2, Math.ceil(len / HF.anchor_spacing_mm) + 1) } : { item: I.slab, each: 0, min: 300, n: Math.max(2, Math.ceil(len / I.spacing_mm) + 1) };
}

/** The bottom plates of the interior walls on the shopping list (the exterior ones: frame.js). */
export function interiorPlates(h) {
  for (const w of h.walls.filter((x) => !x.exterior && !x.cheek)) { const p = plateAnchors(h, w); h.b.item(p.item, p.n, `bottom plate of interior wall ${w.id}${p.item === 'plate_screw' ? '' : '; mind the pipes of a floor heating'}`); }
}

/** The sill of a crawl space on its block wall against sliding: more anchors than c/c 1200 where the wind asks for them. */
export function sillAnchors(h, dir, Fd) {
  const { b, rules } = h, A = rules.structure.anchors, sp = rules.framing.house.anchor_spacing_mm;
  const on = h.walls.filter((w) => w.exterior && (Math.abs(w.u[0]) >= 0.5) === (dir === 'x')), own = on.reduce((a, w) => a + Math.ceil(w.len / sp) + 1, 0), n = Math.max(own, Math.ceil(Fd / A.chemical_anchor_shear));
  if (n > own) {
    b.item('chemical_anchor', n - own, 'extra sill anchors from the racking calculation');
    b.message('info', `Anchors: the wind along ${dir} needs ${n} anchors in the sills along ${dir} instead of ${own} at ${sp} c/c; the extra ${n - own} are on the shopping list.`, 'strength.anchors');
  }
  return { check: 'sliding: sill anchors in the foundation wall', ref: 'EN 1995-1-1 8, product data', value: r2(Fd), limit: r2(n * A.chemical_anchor_shear), u: Fd / (n * A.chemical_anchor_shear), unit: 'kN' };
}

/** Where the edge nails are used up by the racking: a steel strap from the top plate over a stud to the bottom plate, at every anchor bolt spacing or closer. */
function straps(h, line, ridge, rows) {
  const { b, rules } = h, T = rules.structure.anchors.tension_strap, walls = h.walls.filter((w) => w.exterior && (Math.abs(w.u[0]) >= 0.5) === (ridge === 'x'));
  const c = Math.min(rules.framing.house.anchor_spacing_mm, Math.floor((T / line) * 1000 / 600) * 600 || 600), n = walls.reduce((a, w) => a + Math.ceil(w.len / c) + 1, 0);
  b.item('tension_strap', n, `on the studs of the eaves walls, at most ${c} c/c and beside the openings (wind uplift)`);
  b.message('info', `Wind uplift: ${line.toFixed(1)} kN/m at the eaves is more than the edge nails of the sheathing hold beside the racking; ${n} steel straps from the top plate over a stud to the bottom plate, at most ${c} c/c, on the shopping list.`, 'strength.anchor');
  rows.push({ check: `uplift on a steel strap over a stud, c/c ${c}`, ref: 'EN 1995-1-1 8.2.3', value: r2((line * c) / 1000), limit: T, u: (line * c) / 1000 / T, unit: 'kN' });
}

/**
 * The way of the wind uplift under the anchors of the rafters: the edge nails of the sheathing carry it from the top
 * plate past the studs to the bottom plate (the screws into the end grain of the studs are not counted), together with
 * the racking of the same wall; the bottom plate of an upper storey into the rim joist; a ridge beam or purlin through
 * its rafter screws, and the brackets at both ends of its posts.
 * @param {any} h top storey @param {{ net: number, line: number, wallLine: number }} o kN/m² on the roof, kN/m at the top
 *   plate of an eaves wall, and the same less the weight of the wall
 */
export function upliftPath(h, { net, line, wallLine }) {
  const { b, rules, project } = h, S = rules.structure, A = S.anchors, RK = S.racking, kmod = S.timber.kmod[h.loads.serviceClass][S.wind.duration], rows = [];
  const ridge = project.building.roof.ridge ?? 'x', rack = Math.min(0.99, h.rackU?.[ridge] ?? 0);
  const caps = h.walls.filter((w) => w.exterior && (Math.abs(w.u[0]) >= 0.5) === (ridge === 'x')).map((w) => {
    const per = Math.max(0, ...rackingSheets(w.layers).map((l) => RK.sheets[l.material]).filter(Boolean).map((x) => ((kmod * x.F_f_Rk * sheetNail(S, b.cat.calcClass(refOf(w).stud), x.nail)) / x.gamma_M / x.s) * 1000));
    const [u0, u1] = extent(w, refOf(w));
    return (per * panels(h, w, RK.min_panel_mm).reduce((a, p) => a + p.p, 0)) / (u1 - u0);
  }).filter((x) => x > 0);
  const cap = caps.length ? Math.min(...caps) * Math.sqrt(1 - rack * rack) : 0;
  if (line > cap) straps(h, line, ridge, rows);
  else if (cap) rows.push({ check: 'uplift through the edge nails of the sheathing, with the racking of the wall', ref: 'EN 1995-1-1 9.2.4.2', value: r2(line), limit: r2(cap), u: line / cap, unit: 'kN/m' });
  if (h.onFloor) { const F = (wallLine * (h.onFloor.spacing ?? 600)) / 1000; rows.push({ check: 'uplift on a screw of the bottom plate into the rim joist', ref: 'EN 1995-1-1 8.7.2', value: r2(F), limit: A.floor_screw_withdrawal, u: F / A.floor_screw_withdrawal, unit: 'kN' }); }
  const up = Math.max(0, net), sp = rules.framing.roof.rafter_spacing_mm / 1000;
  for (const s of h.strips) for (const l of s.beamLines ?? []) {
    const what = l.kind === 'ridge' ? 'ridge beam' : 'purlin', w = l.width / 1000, reach = Math.max(...l.sup.map((x, i) => ((l.sup[i + 1] ?? x) - (l.sup[i - 1] ?? x)) / 2)) / 1000;
    const Fr = (up * w * sp) / (l.kind === 'ridge' ? 2 : 1), Fp = up * w * reach;
    rows.push({ check: `uplift on the screw of a rafter into the ${what}`, ref: 'EN 1995-1-1 8.7.2', value: r2(Fr), limit: A.screw_8_withdrawal, u: Fr / A.screw_8_withdrawal, unit: 'kN' });
    rows.push({ check: `uplift of the ${what} on the two brackets of a post`, ref: 'EN 1995-1-1 8.3.2', value: r2(Fp), limit: 2 * A.angle_bracket_uplift, u: Fp / (2 * A.angle_bracket_uplift), unit: 'kN' });
  }
  if (rows.length) result(b, 'anchor', 'Wind uplift from the roof to the foundation', `${line.toFixed(2)} kN/m at the top plate of the eaves walls, net ${net.toFixed(2)} kN/m² on the roof (design, 0.9 × dead load)`, rows, 'tension straps over the studs and at the posts – ask the engineer.', 'strength.anchor');
}
