// The outdoor unit of an air/water heat pump (rules/services.yaml heat_pump_outdoor): on a ground stand beside the
// outer wall nearest the technical room, clear of every opening and away from the windows of the bedrooms (the fan runs
// at night), its pipes through the wall to the indoor module. A place the user gave (point `outdoor`) stays there.
import { ROLE } from '../../core/roles.js';

/** @param {any} h ground storey @param {any} S the collector of services.js @param {any} tech the technical room */
export function outdoorUnit(h, S, tech) {
  const { b, project, rules } = h, O = rules.services.heat_pump_outdoor;
  if (!O || project.site?.heating !== 'air_water_heat_pump' || !tech) return null;
  const lv = h.levels[0], walls = h.walls.filter((w) => w.exterior && w.bu.heated !== false), [W, D, H] = O.size_mm, mine = S.at('outdoor');
  const beds = new Set((project.building.rooms ?? []).filter((r) => r.type === 'bedroom').map((r) => r.id));
  const bedWindows = (w) => (lv.openings.get(w.id) ?? []).filter((o) => o.kind === 'window' && roomBehind(h, w, (o.u0 + o.u1) / 2, beds));
  let best = null;
  for (const w of walls) for (let u = W / 2 + 200; u <= w.len - W / 2 - 200; u += 100) {
    const at = [0, 1].map((k) => w.a[k] + w.u[k] * u), d = mine ? Math.hypot(at[0] - mine[0], at[1] - mine[1]) : 0;
    const open = (lv.openings.get(w.id) ?? []).some((o) => u + W / 2 > o.u0 - 100 && u - W / 2 < o.u1 + 100 && (o.kind !== 'window' || (o.z0 ?? 0) < O.stand_mm + H + 100));
    const near = bedWindows(w).some((o) => Math.max(o.u0 - u - W / 2, u - W / 2 - o.u1, 0) < O.bedroom_window_mm);
    const cost = mine ? d : Math.hypot(at[0] - tech.at[0], at[1] - tech.at[1]) + (open ? 1e6 : 0) + (near ? 1e5 : 0);
    if (!best || cost < best.cost) best = { w, u, at, cost, open, near };
  }
  if (!best) return null;
  const { w, u } = best, out = Math.min(...w.layers.map((l) => l.p)) - O.wall_gap_mm, P = (x, y) => [0, 1].map((k) => w.a[k] + w.u[k] * (u + x) + w.v[k] * (out - y));
  S.solid({ role: ROLE.serviceUnit, name: 'Outdoor unit of the heat pump', poly: [P(-W / 2, 0), P(W / 2, 0), P(W / 2, D), P(-W / 2, D)].map((p) => [...p, O.stand_mm]), n: [0, 0, 1], axis: [w.u[0], w.u[1], 0], t: H, colour: '#c9ccce' });
  S.solid({ role: ROLE.serviceUnit, name: 'Ground stand of the outdoor unit', poly: [P(-W / 2 + 50, 50), P(W / 2 - 50, 50), P(W / 2 - 50, D - 50), P(-W / 2 + 50, D - 50)].map((p) => [...p, 0]), n: [0, 0, 1], axis: [w.u[0], w.u[1], 0], t: O.stand_mm, colour: '#6d7275' });
  const at = P(0, D / 2).map(Math.round);
  S.mark({ id: 'outdoor', name: 'Outdoor unit of the heat pump', at, storey: 0 });
  const run = Math.hypot(at[0] - tech.at[0], at[1] - tech.at[1]) / 1000;
  b.item('heat_pump_stand', 1, `outdoor unit beside wall ${w.id}`);
  b.item('heat_pump_wall_kit', 1, `through wall ${w.id}, about ${Math.max(O.pipes_m, Math.ceil(run))} m of pipe to the indoor module`);
  if (best.open || best.near) b.message('warning', `Heat pump: the outdoor unit beside wall ${w.id} ${best.open ? 'stands in front of an opening' : `is within ${O.bedroom_window_mm / 1000} m of a bedroom window (its fan is heard at night)`}${mine ? ' – at the place you chose; it stays there' : ': no better place on the outer walls'}.`, 'services.outdoor');
  b.message('info', `Heat pump: the outdoor unit on a ground stand of ${O.stand_mm} mm beside wall ${w.id}, ${O.wall_gap_mm} mm out from the facade, its pipes through the wall about ${run.toFixed(1)} m to the indoor module in ${tech.room.name}; the condensate drains into the ground under it (frost-free, a gravel pit). The installer checks the distances of the maker and the noise at the neighbours.`, 'services.outdoor');
  return { wall: w.id, at };
}

/** Does the point u of wall w (just inside) lie in one of the rooms? */
function roomBehind(h, w, u, ids) {
  const inner = Math.max(...w.layers.map((l) => l.q)) + 200, p = [0, 1].map((k) => w.a[k] + w.u[k] * u + w.v[k] * inner);
  return (h.project.building.rooms ?? []).some((r) => ids.has(r.id) && inside(r.poly, p));
}
const inside = (poly, p) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
