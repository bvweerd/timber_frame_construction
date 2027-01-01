// The air of a sauna (sauna.js): the intake and the exhaust of the room, and the openings of the ventilated gap behind its
// lining, all as holes through the inner walls round it, clear of the openings and the timber.
// Rules: framing.house.sauna vents and gap_openings.
import { boxPlace } from './electrical.js';

/** The pipes of the vents: six air changes an hour through the intake, at most the largest size of the maker, and an exhaust twice as wide. @param {any} R @param {number} m3 */
export function ventsFor(R, m3) {
  const V = R.vents, q = (m3 * V.changes_per_hour) / 3.6, need = (q / 1000 / V.speed_m_s) * 1e6, intake = V.sizes_mm.find((d) => (Math.PI * d * d) / 4 >= need) ?? V.sizes_mm.at(-1);
  return { q, intake, exhaust: intake * V.exhaust_factor };
}

/** The exhaust valve of a room in l/s, 0 without one: as the ducts have it, or as the rules when no ducts are laid out. */
function valveOf(h, k, room) {
  const A = h.services?.air;
  if (A) return A.nets.filter((n) => n.kind === 'exhaust' && n.storey === k).flatMap((n) => n.runs).find((r) => r.id === `exhaust:${room.id}`)?.q ?? 0;
  return h.project.heated ? h.rules.services?.air?.exhaust?.[room.type] ?? 0 : 0;
}

/** Looks for a hole of d mm at the first of the heights `zs` that has a place, the lowest score first; adds it to `out`. */
function finder(h, L, R, { k, sides, beyond, axesOf }, out) {
  const inner = sides.filter((x) => !x.w.exterior);
  return (kind, d, zs, score) => {
    for (const z of zs) {
      let best = null;
      for (const x of inner) {
        const P = boxPlace(h, axesOf, x.w.id, k, x.hi), r = d / 2, clear = (u) => [[0, 0], [-r + 30, 0], [r - 30, 0], [0, r - 30], [0, 30 - r]].every(([p, q]) => !P?.hits(u + p, z + q));
        for (let u = x.u0 + 150 + r; u <= x.u1 - 150 - r; u += 25) {
          if ((L.openings[x.w.id] ?? []).some((o) => u + r + 60 > o.u0 && u - r - 60 < o.u1 && o.z0 < z + r && o.z1 > z - r - 60) || out.some((y) => y.wall === x.w.id && Math.hypot(y.u - u, y.z - z) < (y.d + d) / 2 + 100) || !clear(u)) continue;
          const p = x.at(u, 0), to = beyond(x, u); if (!to) continue;
          // not behind a machine or a cupboard of the other room, when there is a place beside it
          const q = x.at(u, -(x.w.hi - x.w.lo) - 200), hidden = (to.pieces ?? []).some((f) => f.kind !== 'turn' && q[0] > f.box[0] - r && q[0] < f.box[2] + r && q[1] > f.box[1] - r && q[1] < f.box[3] + r), v = score(p, to.room);
          if (v != null && (!best || v + (hidden ? 5000 : 0) < best.v)) best = { v: v + (hidden ? 5000 : 0), kind, wall: x.w.id, u, at: p.map(Math.round), dir: [0, 1].map((i) => (x.hi ? 1 : -1) * x.w.v[i]), to: to.room, d, z };
        }
      }
      if (best) { const { v: _, ...o } = best; out.push(o); return o; }
    }
    return null;
  };
}
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const shown = (list, q = null) => list.map(({ to, ...x }) => ({ ...x, u: Math.round(x.u), to: to.name ?? to.id, ...(q ? { q: q(to) } : {}) }));

/**
 * The vents of the sauna. The exhaust as far from the heater as possible, into a room with an exhaust valve when there is
 * one; the intake then over the heater (mechanical exhaust), and low beside it where the air has to rise by itself.
 * @param {any} c { k, name, m3, sides, beyond, at: the heater or null, heater, H, axesOf }
 */
export function ventsOf(h, L, R, c) {
  const { b } = h, { k, name, m3, sides, at, H } = c, V = R.vents, S = ventsFor(R, m3), out = [], find = finder(h, L, R, c, out), inner = sides.filter((x) => !x.w.exterior), from = at ?? inner[0]?.at((inner[0].u0 + inner[0].u1) / 2, 0), valve = (room) => valveOf(h, k, room);
  const ex = from && find('exhaust', S.exhaust, [V.exhaust_mm], (p, r) => -far(p, from) + (valve(r) ? 0 : 1e5)), fan = !!ex && valve(ex.to) > 0;
  const over = R.clearance_mm.floor + (c.heater ?? R.heaters.at(-1)).size_mm[2] + V.above_heater_mm, z = fan ? Math.min(over, H - S.intake / 2 - 50) : V.low_intake_mm;
  const inn = from && find('intake', S.intake, [z], (p) => far(p, from) + (ex && far(p, ex.at) < V.apart_mm ? 1e4 : 0));
  if (!ex || !inn) b.message('warning', `Room ${name}: no place in its inner walls for an intake Ø ${S.intake} mm and an exhaust Ø ${S.exhaust} mm, clear of the door and the studs – a heater needs fresh air and the moist air has to get out. Give the sauna a longer wall towards a room, or let the ventilation contractor lead a duct of its own.`, 'sauna.vent');
  else if (far(ex.at, inn.at) < V.apart_mm) b.message('warning', `Room ${name}: the intake and the exhaust lie less than ${V.apart_mm} mm apart, there is no better place clear of the studs and the furniture – the fresh air leaves before it passes the benches. Let the ventilation contractor lead a duct to the other side.`, 'sauna.vent');
  if (ex && h.project.heated && !fan) b.message('warning', `Room ${name}: its moist air goes to ${ex.to.name ?? ex.to.id}, a room without an exhaust valve – put the sauna beside a bathroom or a laundry, or let the ventilation contractor give it an exhaust of its own.`, 'sauna.vent');
  if (fan && Math.round(valve(ex.to)) < Math.round(S.q)) b.message('warning', `Room ${name}: it needs about ${Math.round(S.q)} l/s of air while it is hot, and the exhaust valve of ${ex.to.name ?? ex.to.id} takes ${Math.round(valve(ex.to))} l/s – part of the moist air stays in the house. Let the ventilation contractor size that valve for the sauna, or make the sauna smaller.`, 'sauna.vent');
  return { ...S, fan, holes: shown(out, valve) };
}

/**
 * The openings of the gap behind the lining, through the inner walls: low at the floor and high over the ceiling of the
 * sauna. Not into a room with a membrane on its walls. @param {any} c as ventsOf, with `taken`: the holes that are there @returns {any[]}
 */
export function gapOpenings(h, L, R, c) {
  const G = R.gap_openings, Q = R.lining, out = [...c.taken], find = finder(h, L, R, c, out), wet = h.rules.services?.wet_rooms?.membrane_all ?? [], r = G.size_mm / 2, steps = (/** @type {number} */ a, /** @type {number} */ z) => { const l = []; for (let x = a; x <= z; x += 10) l.push(x); return l; };
  const top = c.H + Q.panel_mm + Q.batten_mm + Q.joist_mm, made = [];
  for (const [kind, zs] of /** @type {[string, number[]][]} */ ([['gapLow', steps(G.low_mm[0], G.low_mm[1])], ['gapHigh', steps(top + r, c.ceiling - r)]])) for (let i = 0; i < G.each; i++) {
    const first = made.find((x) => x.kind === kind), x = find(kind, G.size_mm, zs, (p, room) => (wet.includes(room.type) || (first && far(p, first.at) < G.apart_mm) ? null : first ? -far(p, first.at) : 0));
    if (x) made.push(x);
  }
  return shown(made);
}
