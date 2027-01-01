// Connections checked by calculation outside the racking (stability.js): joist hangers against their product data, the
// bottom plates of the interior walls, and the way of the wind uplift from the rafters down to the foundation. The
// values are in rules/structure.yaml (anchors, joist_hangers); docs/structural-review.md.
import { extent, refOf } from './plan.js';
import { timberFloor } from './frame.js';
import { edgeFastener, rackingSheets, panels, result, windForce } from './bracing.js';
import { secondPlank } from './planks.js';
import { pullOf } from '../../structure/screws.js';
import { weakest } from '../common.js';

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

/**
 * The sill of a crawl space on its block wall against sliding: more anchors than c/c 1200 where the wind along the walls asks for
 * them, in every wall for its own share (with the twist) and together for the whole wind (the inner walls pass theirs through the floor).
 */
export function sillAnchors(h, dir, Fd) {
  const { b, rules } = h, A = rules.structure.anchors, sp = rules.framing.house.anchor_spacing_mm;
  const on = h.walls.filter((w) => w.exterior && (Math.abs(w.u[0]) >= 0.5) === (dir === 'x')).map((w) => { const own = Math.ceil(w.len / sp) + 1, F = windForce(h, w.id); return { w, own, F, n: Math.max(own, Math.ceil(F / A.chemical_anchor_shear - 1e-9)) }; });
  const own = on.reduce((a, x) => a + x.own, 0), n = Math.max(on.reduce((a, x) => a + x.n, 0), Math.ceil(Fd / A.chemical_anchor_shear));
  (h.sillNeed ??= {})[dir] = { n, walls: Object.fromEntries(on.map((x) => [x.w.id, x.n])) };     // placed by wallfeet.js
  if (n > own) {
    b.message('info', `Anchors: the wind along ${dir} needs ${n} anchors in the sills along ${dir} instead of ${own} at ${sp} c/c; the extra ${n - own} are on the shopping list.`, 'strength.anchors');
  }
  return { check: 'sliding: sill anchors in the foundation wall', ref: 'EN 1995-1-1 8, product data', value: r2(Fd), limit: r2(n * A.chemical_anchor_shear), u: Fd / (n * A.chemical_anchor_shear), unit: 'kN' };
}

/**
 * An eaves wall whose sheathing does not hold the uplift beside the racking, or that has none: steel straps from the top plate
 * over a stud to the bottom plate, at the spacing they carry, and beside every opening for the half of the roof over it, with the
 * bolts that pass that pull into the slab. Adds the check rows; the places by wall are in h.upliftStraps.
 * @param {any} lv storey @param {any} w eaves wall @param {number} line kN/m at its top plate @param {number} foot the same less the weight of the wall
 */
function straps(lv, w, line, foot, rows) {
  const { rules } = lv, A = rules.structure.anchors, T = A.tension_strap, sp = rules.framing.house.anchor_spacing_mm;
  const c = Math.min(sp, Math.floor((T / line) * 1000 / 600) * 600 || 600), opens = lv.openings.get(w.id) ?? [];
  // a strap at both ends of the wall, beside every opening and every c between them
  const sides = opens.map((o) => { const F = (line * (o.u1 - o.u0 + c)) / 2000; return { o, F, n: Math.min(2, Math.max(1, Math.ceil(F / T - 1e-9))), Fb: (foot * (o.u1 - o.u0 + sp)) / 2000 }; });
  const at = { wall: w.id, spacing: c, line, sides: sides.map((x) => ({ opening: x.o.id, straps: x.n, bolts: 1, F: r2(x.F) })) };     // placed by floorstraps.js, the bolts by wallfeet.js
  (lv.upliftStraps ??= []).push(at);
  rows.push({ check: `uplift on a steel strap over a stud of wall ${w.id}, c/c ${c}`, ref: 'EN 1995-1-1 8.2.3', value: r2((line * c) / 1000), limit: T, u: (line * c) / 1000 / T, unit: 'kN' });
  const top = sides.reduce((a, x) => (!a || x.F / x.n > a.F / a.n ? x : a), null);
  if (top) rows.push({ check: `uplift on the ${top.n === 1 ? 'strap' : '2 straps'} beside opening ${top.o.id} in wall ${w.id}`, ref: 'EN 1995-1-1 8.2.3', value: r2(top.F), limit: top.n * T, u: top.F / (top.n * T), unit: 'kN' });
  // into the slab: the bolt beside the opening, and as many more as the pull asks for (at most 3 in the foot of the wall there)
  if (!timberFloor(lv) && foot > 0 && sides.length) {
    const Z = A.expansion_bolt_tension, list = sides.map((x) => ({ ...x, k: Math.min(3, Math.max(1, Math.ceil(x.Fb / Z - 1e-9))) })), worst = list.reduce((a, x) => (x.Fb / x.k > a.Fb / a.k ? x : a));
    for (const [i, x] of list.entries()) at.sides[i].bolts = x.k;
    rows.push({ check: `uplift on the ${worst.k === 1 ? 'anchor bolt' : `${worst.k} anchor bolts`} beside opening ${worst.o.id} in wall ${w.id}`, ref: 'EN 1991-1-4, product data', value: r2(worst.Fb), limit: worst.k * Z, u: worst.Fb / (worst.k * Z), unit: 'kN' });
  }
  return { w, c };
}

/**
 * The way of the wind uplift under the anchors of the rafters: the edge nails of the sheathing carry it from the top
 * plate past the studs to the bottom plate (the screws into the end grain of the studs are not counted), together with
 * the racking of the same wall; the bottom plate of an upper storey into the rim joist; a ridge beam or purlin through
 * its rafter screws, and the brackets at both ends of its posts.
 * Every eaves wall is looked at on its own, in every storey: the roof of a storey and a half stands on the ones of the ground storey.
 * @param {any} h top storey @param {{ net: number, line: number, wallLine: number }} o kN/m² on the roof, kN/m at the top
 *   plate of an eaves wall, and the same less the weight of the wall
 */
export function upliftPath(h, { net, line, wallLine }) {
  const { b, rules, project } = h, S = rules.structure, A = S.anchors, RK = S.racking, rows = [], strapped = [];
  const ridge = project.building.roof.ridge ?? 'x';
  let load = line;                                                   // at the top plate of the storey, less the weight of the walls above
  for (const lv of [...(h.levels ?? [h])].reverse()) {
    const eaves = lv.walls.filter((w) => w.exterior && (Math.abs(w.u[0]) >= 0.5) === (ridge === 'x') && !w.top), rack = Math.min(0.99, lv.rackU?.[ridge] ?? 0), foot = Math.max(0, load - (0.9 * S.dead_loads.wall * lv.H) / 1000), held = [];
    if (!eaves.length) continue;
    for (const w of eaves) {
      const per = Math.max(0, ...rackingSheets(w.layers).map((l) => ((edgeFastener(lv, l.material, b.cat.calcClass(refOf(w).stud)) ?? 0) / (RK.sheets[l.material]?.s ?? 1)) * 1000)), [u0, u1] = extent(w, refOf(w));
      // a wall without a closed panel holds nothing with its sheathing
      const cap = ((per * panels(lv, w, RK.min_panel_mm).reduce((a, p) => a + p.p, 0)) / (u1 - u0)) * Math.sqrt(1 - rack * rack);
      if (load > cap) strapped.push(straps(lv, w, load, foot, rows)); else if (cap > 0) held.push({ w, cap });
    }
    const low = held.reduce((a, x) => (!a || x.cap < a.cap ? x : a), null);
    if (low) rows.push({ check: `uplift through the edge nails of the sheathing, with the racking of the wall (wall ${low.w.id})`, ref: 'EN 1995-1-1 9.2.4.2', value: r2(load), limit: r2(low.cap), u: load / low.cap, unit: 'kN/m' });
    load = foot;
  }
  if (strapped.length) b.message('info', `Wind uplift: ${line.toFixed(1)} kN/m at the eaves is more than the edge nails of the sheathing hold beside the racking, or a wall has no closed sheathed panel: steel straps from the top plate over a stud to the bottom plate (${strapped.map((x) => `wall ${x.w.id}: at most ${x.c} c/c`).join('; ')}; and beside every opening), at the places in the wall drawings.`, 'strength.anchor');
  if (h.onFloor) { const F = (wallLine * (h.onFloor.spacing ?? 600)) / 1000; rows.push({ check: 'uplift on a screw of the bottom plate into the rim joist', ref: 'EN 1995-1-1 8.7.2', value: r2(F), limit: A.floor_screw_withdrawal, u: F / A.floor_screw_withdrawal, unit: 'kN' });
    // and from the rim joist into the top plate of the wall under it: its toe screws ø5 × 80 every 600 (floorparts.js), 35 deep
    const X = S.fasteners.structural_screw_5, R = pullOf(S, { cls: weakest(S, (h.levels?.[0] ?? h).walls.filter((w) => w.exterior).map((w) => b.cat.calcClass(refOf(w).stud))), d: X.thread, dh: X.dh, pen: 35, screw: true, serviceClass: h.loads.serviceClass, duration: S.wind.duration });
    rows.push({ check: 'uplift on a toe screw of the rim joist into the top plate under it, c/c 600', ref: 'EN 1995-1-1 8.7.2', value: r2(wallLine * 0.6), limit: r2(R), u: (wallLine * 0.6) / R, unit: 'kN' });
    // with the wind into the top of the wall in the same screws: walltops.js
    if (h.levels?.[0]) h.levels[0].rimUplift = { u: (wallLine * 0.6) / R, ridge }; }
  const up = Math.max(0, net), sp = rules.framing.roof.rafter_spacing_mm / 1000;
  for (const s of h.strips) for (const l of s.beamLines ?? []) {
    const what = l.kind === 'ridge' ? 'ridge beam' : 'purlin', w = l.width / 1000, reach = Math.max(...l.sup.map((x, i) => ((l.sup[i + 1] ?? x) - (l.sup[i - 1] ?? x)) / 2)) / 1000;
    const Fr = (up * w * sp) / (l.kind === 'ridge' ? 2 : 1), Fp = up * w * reach;
    rows.push({ check: `uplift on the screw of a rafter into the ${what}`, ref: 'EN 1995-1-1 8.7.2', value: r2(Fr), limit: A.screw_8_withdrawal, u: Fr / A.screw_8_withdrawal, unit: 'kN' });
    rows.push({ check: `uplift of the ${what} on the two brackets of a post`, ref: 'EN 1995-1-1 8.3.2', value: r2(Fp), limit: 2 * A.angle_bracket_uplift, u: Fp / (2 * A.angle_bracket_uplift), unit: 'kN' });
  }
  if (rows.length) result(b, 'anchor', 'Wind uplift from the roof to the foundation', `${line.toFixed(2)} kN/m at the top plate of the eaves walls, net ${net.toFixed(2)} kN/m² on the roof (design, 0.9 × dead load)`, rows, 'tension straps over the studs and at the posts – ask the engineer.', 'strength.anchor');
}
