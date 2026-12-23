// The cooker hood (spiskåpa) over the hob and its duct (imkanal): straight up through the roof with a fan of its own, to
// the ventilation unit, or none with a carbon filter (`building.services.cooker`: '' | unit | recirculate | none). The
// duct is insulated to EI 15 all the way out (BFS 2024:7 4 kap. 22 §); upstairs it stands in a pipe shaft.
import { ROLE } from '../../core/roles.js';
import { tube, lengthOf } from './pipes.js';

const COLOUR = '#7d6b8a';

/** Where the hob stands in a kitchen of the furnishing proposal (`part` of its width from the middle), and the middle of a hood over it. */
export function hobOf({ box: [x0, y0, x1, y1], dir: [dx, dy] }, depth, part = 0.2) {
  const c = [(x0 + x1) / 2, (y0 + y1) / 2], w = dx ? y1 - y0 : x1 - x0, d = dx ? x1 - x0 : y1 - y0, along = part * w, off = depth / 2 - d / 2;
  return [c[0] + dx * off - dy * along, c[1] + dy * off + dx * along].map(Math.round);
}

/** Beside the windows of the kitchen wall when there is room for it, and 600 mm from the sink; null: a window lies behind every place. */
function besideWindows(lv, f, A) {
  const w = f.dir[0] ? f.box[3] - f.box[1] : f.box[2] - f.box[0], glass = (p) => lv.walls.some((x) => { const q = [p[0] - x.a[0], p[1] - x.a[1]], u = q[0] * x.u[0] + q[1] * x.u[1]; return Math.abs(q[0] * x.v[0] + q[1] * x.v[1]) < A.depth_mm + 500 && Math.abs(x.u[0] * f.dir[0] + x.u[1] * f.dir[1]) < 0.1 && (lv.openings.get(x.id) ?? []).some((o) => o.kind === 'window' && u > o.u0 - A.width_mm / 2 && u < o.u1 + A.width_mm / 2); });
  return [0.2, 0.25, 0.3, 0.35, 0.4, 0.15, 0.1, 0.05, 0, -0.4].find((s) => Math.abs(s) * w <= w / 2 - A.width_mm / 2 + 1 && Math.abs(s + 0.22) * w >= 600 && !glass(hobOf(f, A.depth_mm, s))) ?? null;
}

/**
 * The hood and, with a way out of its own, its duct through the roof. @param {any} h @param {any} S the collector of services.js
 * @param {any[][]} levels rooms with their furniture per storey @param {any} riser risers.js @param {boolean} ftx heat recovery
 */
export function cooker(h, S, levels, riser, ftx) {
  const { b } = h, V = h.rules.services.cooker, A = V.hood, wish = h.project.building.services?.cooker;
  const k = levels.findIndex((r) => r.some((x) => x.pieces.some((f) => f.kind === 'kitchen'))); if (k < 0 || wish === 'none') return null;
  const r = levels[k].find((x) => x.pieces.some((f) => f.kind === 'kitchen')), f = r.pieces.find((x) => x.kind === 'kitchen'), id = `cooker:${r.room.id}`, code = `services.${id}`;
  const lv = h.levels[k], z = lv.z ?? 0, part = besideWindows(lv, f, A), at = S.at(id) ?? hobOf(f, A.depth_mm, part ?? 0.2), out = wish === 'unit' ? 'unit' : wish === 'recirculate' ? 'recirculate' : 'roof', top = z + A.z_mm + A.height_mm, ceiling = z + lv.H, last = h.levels.length - 1;
  const [dx] = f.dir, w = (dx ? A.depth_mm : A.width_mm) / 2, d = (dx ? A.width_mm : A.depth_mm) / 2, q = V.flow_l_s[out] ?? null, D = V.duct_mm[out], pump = /exhaust_air/.test(h.project.site?.heating ?? '');
  S.solid({ role: ROLE.cookerHood, name: 'Cooker hood', poly: [[at[0] - w, at[1] - d, z + A.z_mm], [at[0] + w, at[1] - d, z + A.z_mm], [at[0] + w, at[1] + d, z + A.z_mm], [at[0] - w, at[1] + d, z + A.z_mm]], n: [0, 0, 1], axis: [1, 0, 0], t: A.height_mm, colour: '#c9ccd0' });
  S.mark({ id, name: 'Cooker hood', at, storey: k, d: D, q, room: r.room.name });
  b.item(out === 'roof' ? 'cooker_hood_fan' : out === 'unit' ? 'cooker_hood' : 'cooker_hood_filter', 1, `over the hob, ${r.room.name}`);
  const X = { at, storey: k, id, out, top, D, d: D ?? null, q, room: r.room, part: S.at(id) ? null : part, up: /** @type {any} */ (null), length: 0 };
  if (part === null && !S.at(id)) b.message('info', `Cooker hood: a window lies behind the hob in ${r.room.name}. Curtains and an open window do not go with a hob: put the kitchen on another wall (click the room), or take a hood that hangs from the ceiling.`, code);
  if (out === 'recirculate') { b.message('info', 'Cooker hood with a carbon filter: it takes grease and part of the smell, no moisture. The exhaust valve in the kitchen does that; change the filter as the maker writes.', code); return X; }
  b.message('info', `Duct of the cooker hood: insulated to ${V.fire_class} against wood all the way out (BFS 2024:7 4 kap. 22 §), with a hatch to clean it.`, code);
  if (out === 'unit') {
    if (pump && !ftx) b.message('warning', 'Cooker hood on an exhaust air heat pump: the makers do not allow it, because grease settles on the coil of the heat pump. Give the hood a duct of its own through the roof, or a carbon filter.', code);
    else b.message('info', `Cooker hood on the ventilation unit: a hood without a fan of its own, on the connection past the heat exchanger that the maker gives for it, about ${q} l/s while you cook. Not over a gas flame.`, code);
    return X;
  }
  const outer = D + 2 * V.insulation_mm, storeys = [...h.levels.keys()].filter((x) => x > k);
  const x = riser.find({ id: 'riser:cooker', name: 'Cooker hood duct up', d: outer, near: at, storeys, roof: true, z0: ceiling - 30, free: 15 });
  if (!x) { b.message('warning', 'Cooker hood: no free way straight up through the roof near the hob, clear of the timber and of the rooms above. Put the duct where you want it, or choose the ventilation unit or a carbon filter.', code); return X; }
  const zc = ceiling - outer / 2 - 20, way = [[...at, top], [...at, zc], [...x.at, zc], [...x.at, x.zRoof]];
  tube(S, ROLE.airDuct, 'Cooker hood duct, insulated', way, outer, COLOUR);
  S.hood(x.at, x.zRoof, D + 90, 500, 'Roof hood of the cooker hood');
  X.up = x; X.length = lengthOf(way);
  bought(b, X, D, V);
  b.item('cooker_roof_hood', 1, 'for the covering you choose'); b.item('duct_collar', 1, 'the duct of the cooker hood through the vapour barrier');
  const aside = Math.hypot(x.at[0] - at[0], x.at[1] - at[1]); if (aside > 1500 && last > k) b.message('info', `Cooker hood: its duct runs ${(aside / 1000).toFixed(1)} m under the ceiling to the pipe shaft of the upper storey, in a lowered part or in the top cabinets.`, code);
  b.message('info', `Cooker hood with a fan of its own: about ${q} l/s through a duct Ø${D} through the roof, with a damper that closes when it is off. That air has to come in again: open a window a little${ftx ? ', or let the ventilation unit blow in more while you cook' : ''}${h.stove ? '; with the wood stove burning always, else the hood draws smoke into the room' : ''}.`, code);
  return X;
}

/** The duct of the hood on the material list. */
export function bought(b, X, D, V) {
  b.item(`duct_${D}_3000`, Math.ceil((X.length * 1.1) / 3000), `cooker hood, ${(X.length / 1000).toFixed(1)} m`);
  b.item('duct_fitting', 3, 'cooker hood: bends and the damper'); b.item('duct_fire_insulation_m', Math.ceil(X.length / 1000 + 0.5), `cooker hood, ${V.insulation_mm} mm, ${V.fire_class}`);
}
