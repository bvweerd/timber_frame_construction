// The air of a sauna (sauna.js): the place of its heater with the intake and the exhaust, chosen together, and the openings
// of the ventilated gap behind its lining; all as holes through the inner walls round it, clear of the openings and the
// timber. Rules: framing.house.sauna vents and gap_openings.
import { boxPlace } from './electrical.js';
import { isTall } from '../../core/furnish.js';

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

const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** Two holes in one wall that leave too little wall between them. */
const touch = (x, y) => x.wall === y.wall && Math.hypot(y.u - x.u, y.z - x.z) < (y.d + x.d) / 2 + 100;

/**
 * Every place of a hole of d mm at the height z: { wall, u, at, dir, to: the other room, wet: its wall has a membrane,
 * behind: the piece of furniture before it }. Never to a garage, a meter cupboard or another sauna, nor in a shower or
 * over a bathtub.
 */
function spotsIn(h, L, R, { k, sides, beyond, axesOf }) {
  const all = h.rules.services?.wet_rooms?.membrane_all ?? [], sealed = (room) => all.includes(room.type) && !!h.wetRooms?.some((x) => x.id === room.id && x.storey === k);
  return (/** @type {string} */ kind, /** @type {number} */ d, /** @type {number} */ z) => {
    const out = [], r = d / 2;
    for (const x of sides.filter((s) => !s.w.exterior)) {
      const P = boxPlace(h, axesOf, x.w.id, k, x.hi), clear = (u) => [[0, 0], [-r + 30, 0], [r - 30, 0], [0, r - 30], [0, 30 - r]].every(([p, q]) => !P?.hits(u + p, z + q)), thick = x.w.hi - x.w.lo;
      for (let u = x.u0 + 150 + r; u <= x.u1 - 150 - r; u += 25) {
        if ((L.openings[x.w.id] ?? []).some((o) => u + r + 60 > o.u0 && u - r - 60 < o.u1 && o.z0 < z + r && o.z1 > z - r - 60)) continue;
        const to = beyond(x, u); if (!to || R.vents.closed_to.includes(to.room.type) || !clear(u)) continue;
        const a = x.at(u - r, -thick - 10), b = x.at(u + r, -thick - 250), on = (/** @type {any} */ f) => f.box[0] < Math.max(a[0], b[0]) && f.box[2] > Math.min(a[0], b[0]) && f.box[1] < Math.max(a[1], b[1]) && f.box[3] > Math.min(a[1], b[1]);
        const before = (to.pieces ?? []).filter((f) => f.kind !== 'turn' && on(f)); if (before.some((f) => f.kind === 'shower' || f.kind === 'tub')) continue;
        out.push({ kind, wall: x.w.id, u, at: x.at(u, 0).map(Math.round), dir: [0, 1].map((i) => (x.hi ? 1 : -1) * x.w.v[i]), to: to.room, d, z, wet: sealed(to.room), behind: before.find((f) => isTall(f.kind) || z - r < R.vents.low_piece_mm)?.name ?? null });
      }
    }
    return out;
  };
}
const shown = (list, q = null) => list.map(({ to, ...x }) => ({ ...x, u: Math.round(x.u), to: to.name ?? to.id, ...(q ? { q: q(to) } : {}) }));

/**
 * The air of the sauna: a function that chooses, of the places the heater can have, the one with the best intake and
 * exhaust. The exhaust goes to a room with an exhaust valve, else to a wet room, else to a room nobody sleeps in; it is not
 * nearer to the heater than the intake where the walls allow it. With a valve (a fan) the intake is over the heater, else low.
 * @param {any} c { k, name, m3, sides, beyond, heater, H, axesOf }
 */
export function airOf(h, L, R, c) {
  const { k, m3, sides, H } = c, V = R.vents, S = ventsFor(R, m3), spots = spotsIn(h, L, R, c), W = h.rules.services?.wet_rooms ?? {}, wets = [...(W.membrane_all ?? []), ...(W.membrane_floor ?? [])], valve = (/** @type {any} */ room) => valveOf(h, k, room);
  const rank = (room) => (valve(room) ? 0 : wets.includes(room.type) ? 1 : room.type === 'bedroom' ? 3 : 2), all = spots('exhaust', S.exhaust, V.exhaust_mm), least = Math.min(...all.map((x) => rank(x.to))), outs = all.filter((x) => rank(x.to) === least), fan = least === 0;
  const over = R.clearance_mm.floor + (c.heater ?? R.heaters.at(-1)).size_mm[2] + V.above_heater_mm, ins = spots('intake', S.intake, fan ? Math.min(over, H - S.intake / 2 - 50) : V.low_intake_mm);
  const side = sides.find((x) => !x.w.exterior), pairs = outs.flatMap((e) => ins.filter((i) => !touch(e, i)).map((i) => ({ e, i, close: far(e.at, i.at) < V.apart_mm, cost: (far(e.at, i.at) < V.apart_mm ? 5e4 : 0) + (e.behind ? 1e4 : 0) + (i.behind ? 1e4 : 0) + (i.wet ? 300 : 0) })));
  return (/** @type {any[]} */ places) => {
    let best = null;
    for (const place of places.length ? places : [null]) {
      const p = place ? [(place.box[0] + place.box[2]) / 2, (place.box[1] + place.box[3]) / 2] : side?.at((side.u0 + side.u1) / 2, 0); if (!p) continue;
      const base = place ? (place.window ? 1e7 : 0) + 0.3 * Math.min(place.d % 1e6, 1e4) : 0, near = new Map(), D = (x) => { if (!near.has(x)) near.set(x, far(x.at, p)); return near.get(x); };
      for (const q of pairs) { const di = D(q.i), de = D(q.e), v = base + q.cost + (place && de < di ? 1e5 : 0) + 3 * di - de; if (!best || v < best.v) best = { v, place, ...q, di, de, reversed: !!place && de < di }; }
      // no two holes: what there is, the exhaust far from the heater
      if (!pairs.length) for (const x of outs.length ? outs : ins) { const v = base + (x.behind ? 1e4 : 0) + (outs.length ? -1 : 1) * D(x); if (!best || v < best.v) best = { v, place, ...(outs.length ? { e: x } : { i: x }), reversed: false }; }
    }
    best ??= { place: places.length ? places.reduce((a, b) => (b.d < a.d ? b : a)) : null, reversed: false };
    const mm = (/** @type {number} */ x) => (best.place && x != null ? Math.round(x / 10) * 10 : null), { e, i, close, reversed, place } = best;
    return { place, reversed, close: !!close, to: e?.to ?? null, vents: { ...S, fan, di: mm(best.di), de: mm(best.de), holes: shown([e, i].filter(Boolean), valve) } };
  };
}

/** What has to be said of the vents that were chosen. @param {any} h @param {any} R @param {string} name @param {any} air the result of airOf */
export function airChecks(h, R, name, { reversed, close, to, vents }) {
  const { b } = h, V = R.vents, ex = vents.holes.find((x) => x.kind === 'exhaust');
  if (vents.holes.length < 2) b.message('warning', `Room ${name}: no place in its inner walls for an intake Ø ${vents.intake} mm and an exhaust Ø ${vents.exhaust} mm, clear of the door and the studs – a heater needs fresh air and the moist air has to get out. Give the sauna a longer wall towards a room, or let the ventilation contractor lead a duct of its own.`, 'sauna.vent');
  else if (reversed) b.message('warning', `Room ${name}: the exhaust lies ${vents.de} mm from the middle of the heater and the intake ${vents.di} mm – the warm air leaves before it reaches the benches, and these walls have no better place. Choose another wall for the heater or the benches, move the door, or let the ventilation contractor lead a duct to the other side.`, 'sauna.vent');
  else if (close) b.message('warning', `Room ${name}: the intake and the exhaust lie less than ${V.apart_mm} mm apart, there is no better place clear of the studs and the furniture – the fresh air leaves before it passes the benches. Let the ventilation contractor lead a duct to the other side.`, 'sauna.vent');
  if (ex && !vents.fan && (h.project.heated || to.type === 'bedroom')) b.message('warning', `Room ${name}: its moist air goes to ${ex.to}, a room without an exhaust valve – put the sauna beside a bathroom or a laundry, or let the ventilation contractor give it an exhaust of its own.`, 'sauna.vent');
  if (ex && vents.fan && Math.round(ex.q) < Math.round(vents.q)) b.message('warning', `Room ${name}: it needs about ${Math.round(vents.q)} l/s of air while it is hot, and the exhaust valve of ${ex.to} takes ${Math.round(ex.q)} l/s – part of the moist air stays in the house. Let the ventilation contractor size that valve for the sauna, or make the sauna smaller.`, 'sauna.vent');
}

/** The holes behind furniture and through a membrane: no fault of the plan, but work for the builder. @param {any} b @param {string} name @param {any[]} holes vents and gap openings @param {Record<string, boolean>} [racking] the walls that brace the house */
export function holeNotes(b, name, holes, racking = {}) {
  const seen = new Set();
  for (const x of holes.filter((y) => y.behind)) {
    const what = x.kind === 'exhaust' ? 'the exhaust of the sauna' : x.kind === 'intake' ? 'the intake of the sauna' : 'an opening of its air gap', key = [what, x.behind, x.to].join('|'); if (seen.has(key)) continue; seen.add(key);
    b.message('info', `Room ${name}: in the proposed furnishing ${what} comes out behind this piece in ${x.to}: ${x.behind}. The walls have no better place: keep the piece clear of the opening, or put it elsewhere, so the air can pass.`, 'sauna.behind');
  }
  const wet = [...new Set(holes.filter((x) => x.wet).map((x) => x.to))];
  if (wet.length) b.message('info', `Room ${name}: a vent goes through a wall with a membrane, to ${wet.join(', ')}. Make the hole before the membrane is laid; the certified wet room company seals the membrane round the pipe. It is planned outside the place of the shower and the bathtub.`, 'sauna.membrane');
  const brace = holes.filter((x) => racking[x.wall]);
  if (brace.length) b.message('info', `Room ${name}: ${brace.length} holes for its air, up to Ø ${Math.max(...brace.map((x) => x.d))} mm, go through the sheets of ${[...new Set(brace.map((x) => x.wall))].join(', ')}, which brace the house; the wind calculation does not take them off. Cut them round and clear of the studs and noggins, and let the structural engineer decide whether the sheet needs a frame round the largest.`, 'sauna.racking');
}

/**
 * The openings of the gap behind the lining, through the inner walls: low at the floor and high over the ceiling of the
 * sauna. Not into a room with a membrane on its walls. @param {any} c as airOf, with `taken`: the holes that are there and `ceiling` @returns {any[]}
 */
export function gapOpenings(h, L, R, c) {
  const G = R.gap_openings, Q = R.lining, spots = spotsIn(h, L, R, c), no = h.rules.services?.wet_rooms?.membrane_all ?? [], r = G.size_mm / 2, steps = (/** @type {number} */ a, /** @type {number} */ z) => { const l = []; for (let x = a; x <= z; x += 10) l.push(x); return l; };
  const top = c.H + Q.panel_mm + Q.batten_mm + Q.joist_mm, made = [];
  for (const [kind, zs] of /** @type {[string, number[]][]} */ ([['gapLow', steps(G.low_mm[0], G.low_mm[1])], ['gapHigh', steps(top + r, c.ceiling - r)]])) {
    const at = zs.map((z) => spots(kind, G.size_mm, z).filter((x) => !no.includes(x.to.type) && ![...c.taken, ...made].some((y) => touch(x, y))));
    for (let i = 0; i < G.each; i++) {
      const first = made.find((x) => x.kind === kind), v = (x) => (x.behind ? 1e5 : 0) - (first ? far(x.at, first.at) : 0);
      // one that furniture covers only where no height has a free one
      const lists = at.map((l) => l.filter((x) => !first || far(x.at, first.at) >= G.apart_mm)), l = lists.find((m) => m.some((x) => !x.behind)) ?? lists.find((m) => m.length);
      if (l) made.push(l.reduce((a, x) => (v(x) < v(a) ? x : a)));
    }
  }
  return shown(made);
}
