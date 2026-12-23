// Where pipes and ducts go straight up between the joists and rafters, and the pipe shaft (rörschakt) around them where
// they pass a room: studs, mineral wool and plasterboard against a wall, clear of doors and furniture.
import { ROLE } from '../../core/roles.js';
import { wallsOf, insidePoly } from '../../core/furnishplan.js';
import { away, boxOf, blockers, coveringAt, meets } from './stove.js';

const RANK = { laundry: 0, technical: 0, bathroom_laundry: 0, bathroom: 100, wc: 200, storage: 300, hall: 700, entrance: 700, kitchen: 900 };
const square = (p, r) => [p[0] - r, p[1] - r, p[0] + r, p[1] + r];
const joined = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/** @param {any} h @param {any} S the collector of services.js @param {any} L layout */
export function risers(h, S, L) {
  const { b } = h, V = h.rules.services.sewer.stack, G = h.rules.services.shaft, last = h.levels.length - 1, skin = G.stud_mm + G.board_mm, taken = [];
  const all = blockers(b, 60).map((x) => { const z = [...x.d.bottom, ...x.d.bottom.map((p) => p.map((q, k) => q + x.d.n[k] * x.d.t))].map((p) => p[2]); return { ...x, box: boxOf(x.poly), z0: Math.min(...z), z1: Math.max(...z) }; });
  const walls = h.levels.map((_, k) => wallsOf(L, k)), at = (w, u, v) => [0, 1].map((k) => w.o[k] + w.u[k] * u + w.v[k] * v), wallBoxes = walls.map((ws) => ws.map((w) => boxOf([at(w, 0, w.lo), at(w, w.len, w.hi)])));
  let levels = [];
  const clear = (p, r, z0, z1) => all.every((x) => x.z1 < z0 || x.z0 > z1 || p[0] + r < x.box[0] || p[0] - r > x.box[2] || p[1] + r < x.box[1] || p[1] - r > x.box[3] || away(p, x.poly) >= r);
  const roomAt = (p, k) => levels[k].rooms.find((x) => insidePoly(p, x.net));
  /** The outside of the shaft around a pipe that stands against a face of a wall. */
  const around = (w, u, face, sg, d, extra) => boxOf([at(w, u - d / 2 - V.free_mm - skin - extra, face), at(w, u + d / 2 + V.free_mm + skin + extra, face + sg * (V.to_wall_mm + d + V.free_mm + skin))]);
  /** The shaft of a pipe at a place the user chose: against a wall that is near, else free in the room. */
  const chosenBox = (p, k, d, extra) => {
    let box = square(p, d / 2 + V.free_mm + skin + extra), best = 260;
    for (const w of walls[k]) for (const [face, sg] of [[w.hi, 1], [w.lo, -1]]) {
      const q = [p[0] - w.o[0], p[1] - w.o[1]], u = q[0] * w.u[0] + q[1] * w.u[1], v = (q[0] * w.v[0] + q[1] * w.v[1] - face) * sg;
      if (u < 0 || u > w.len || v < d / 2 || v - d / 2 > best) continue;
      best = v - d / 2; box = boxOf([at(w, u - d / 2 - V.free_mm - skin - extra, face), at(w, u + d / 2 + V.free_mm + skin + extra, face + sg * (v + d / 2 + V.free_mm + skin))]);
    }
    return box;
  };
  const enclose = (k, box, name) => { const x = S.shafts.find((q) => q.storey === k && meets([q.box[0] - G.join_mm, q.box[1] - G.join_mm, q.box[2] + G.join_mm, q.box[3] + G.join_mm], box)); if (x) { x.box = joined(x.box, box); if (!x.pipes.includes(name)) x.pipes.push(name); } else S.shafts.push({ storey: k, box, pipes: [name] }); };
  // the shafts of the places the user chose come first: the furniture goes around them
  const own = S.at('stack'); if (own) for (const k of h.levels.keys()) enclose(k, chosenBox(own, k, h.rules.services.sewer.main_mm, last ? 40 : 0), 'Sewage pipe up to the roof');
  const C = h.rules.services.cooker, wide = { 'riser:cooker': C.duct_mm.roof + 2 * C.insulation_mm, 'riser:heating': h.rules.services.heating.riser_mm };
  for (const id of last ? ['hood', 'riser:exhaust', 'riser:supply', 'riser:cooker', 'riser:heating'] : []) { const p = S.at(id); if (p) for (const k of id === 'riser:heating' ? h.levels.keys() : [last]) enclose(k, chosenBox(p, k, wide[id] ?? h.rules.services.air.duct.main_mm, 0), NAMES[id]); }

  /**
   * A pipe going up: `storeys` are the storeys it passes (it needs a shaft there), z0–z1 where timber is in its way.
   * @param {{ id: string, name: string, d: number, near: number[], all?: number[][], storeys: number[], roof?: boolean, z0?: number, z1?: number, across?: number, extra?: number, free?: number }} o
   */
  const find = ({ id, name, d, near, all: many = [near], storeys, roof = false, z0 = 60, z1 = Infinity, across = 0, extra = 0, free = V.free_mm }) => {
    const r = d / 2 + free, chosen = S.at(id), dist = (p) => many.reduce((s, q) => s + Math.hypot(p[0] - q[0], p[1] - q[1]) + across * Math.abs(p[1 - S.joistAxis] - q[1 - S.joistAxis]), 0) / many.length;
    const blocked = (p) => taken.some((x) => Math.hypot(x.at[0] - p[0], x.at[1] - p[1]) < (x.d + d) / 2 + 20) || (roof && !coveringAt(b, p)) || !clear(p, r, z0, z1);
    let best = null;
    if (chosen) { best = { p: chosen }; if (blocked(chosen)) b.message('warning', `${name}: the place you chose meets a member of the frame, another pipe or no roof on its way up. It stays where you put it: move it, or let the app find a place.`, `services.${id}`); }
    else if (storeys.length) for (const k of new Set([storeys[0], storeys.at(-1)])) for (const w of walls[k]) for (const [face, sg] of w.exterior ? [[w.hi, 1]] : [[w.hi, 1], [w.lo, -1]]) for (let u = 100; u < w.len - 100; u += 50) {
      const p = at(w, u, face + sg * (d / 2 + V.to_wall_mm)), in_ = storeys.map((q) => roomAt(p, q)); if (in_.some((x) => !x)) continue;
      const box = around(w, u, face, sg, d, extra), beside = S.shafts.some((x) => x.storey === storeys.at(-1) && meets([x.box[0] - G.join_mm, x.box[1] - G.join_mm, x.box[2] + G.join_mm, x.box[3] + G.join_mm], box));
      const loose = storeys.filter((q) => !wallBoxes[q].some((x) => meets([x[0] - 5, x[1] - 5, x[2] + 5, x[3] + 5], box))).length;      // a column in the middle of a room
      const cost = dist(p) + 2500 * loose + in_.reduce((s, x) => s + (RANK[x.room.type] ?? 3000), 0) - (beside ? 1500 : 0);
      if ((best && cost >= best.cost) || storeys.some((q) => [...levels[q].keep, ...levels[q].low].some((x) => meets(x, box)) || levels[q].rooms.some((x) => x.pieces.some((f) => f.kind !== 'turn' && meets(f.box, box))) || wallBoxes[q].some((x) => meets(x, square(p, d / 2 + 5)))) || blocked(p)) continue;
      best = { p, cost, box, loose: beside ? 0 : loose };
    }
    else for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) { const p = [near[0] + i * 50, near[1] + j * 50], cost = Math.hypot(i, j); if ((best && cost >= best.cost) || blocked(p)) continue; best = { p, cost }; }
    if (!best) return null;
    if (best.loose) b.message('info', `${name}: on one storey its pipe shaft stands free in the room, because no wall of both storeys and no free bay meet nearer by. Drag it, or put a wall of the upper storey over one below.`, `services.${id}`);
    const c = best.p.map(Math.round), x = { id, at: c, d, zRoof: coveringAt(b, c)?.z ?? h.levels[last].z + h.levels[last].H };
    taken.push(x); for (const k of storeys) enclose(k, best.box && !chosen ? best.box : chosenBox(c, k, d, extra), name);
    S.mark({ id, name, at: c, storey: storeys[0] ?? last, d });
    return x;
  };

  /** The shafts in 3D and on the list. */
  const build = () => {
    for (const x of S.shafts) {
      const z = x.storey ? h.levels[x.storey].z : 0, H = h.levels[x.storey].H, [x0, y0, x1, y1] = x.box, t = G.board_mm, sides = [[[x0, y0], [x1, y0 + t]], [[x0, y1 - t], [x1, y1]], [[x0, y0 + t], [x0 + t, y1 - t]], [[x1 - t, y0 + t], [x1, y1 - t]]];
      const at0 = (p) => wallBoxes[x.storey].some((q) => p[0] > q[0] - 5 && p[0] < q[2] + 5 && p[1] > q[1] - 5 && p[1] < q[3] + 5), free = sides.filter(([p, q]) => !at0([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
      x.free = free.map(([p, q]) => [p, q]);
      for (const [p, q] of free) S.solid({ role: ROLE.pipeShaft, name: 'Pipe shaft (rörschakt)', poly: [[p[0], p[1], z], [q[0], p[1], z], [q[0], q[1], z], [p[0], q[1], z]], n: [0, 0, 1], axis: [1, 0, 0], t: H, colour: '#e9e5da', opacity: 0.45 });
      const run = free.reduce((s, [p, q]) => s + Math.max(q[0] - p[0], q[1] - p[1]), 0);
      b.quantity('stud_45x45_shaft', (4 * H + (Math.ceil(H / G.rail_cc_mm) + 1) * run) / 1000, 'studs and noggins of the pipe shafts');
      b.quantity('gypsum_13', (run * H) / 1e6, 'pipe shafts'); b.quantity('mineral_wool_45', (run * H) / 1e6, 'pipe shafts, against the sound of the pipes');
      b.item('shaft_hatch', 1, 'one per pipe shaft, at the access point or the valves');
    }
  };
  return { find, build, know: (x) => { levels = x; } };
}
export const NAMES = { hood: 'Exhaust hood on the roof', 'riser:exhaust': 'Exhaust air duct up', 'riser:supply': 'Supply air duct up', 'riser:cooker': 'Cooker hood duct up', 'riser:heating': 'Heating pipes up' };
