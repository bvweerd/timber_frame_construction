// The electrical connections of the installations: heat source, ventilation unit, cooker hood, manifold of the floor
// heating, electric radiators and towel radiators, each on the nearest wall and clear of the timber (rules/services.yaml
// `electricity`). import/electrical.js sends them to home_electrical_plans. Runs after heatingPipes(). No messages: the
// electrician decides, and the electrical plan checks them.
import { insidePoly, wallsOf } from '../../core/furnishplan.js';
import { boxPlace } from './electrical.js';

const HEATERS = /_heat_pump$/;

/** The heat source as the electrical app sets it: its outdoor unit (air/water), or none. */
const outdoorUnit = (heating) => (heating === 'air_water_heat_pump' ? 'air_water' : 'none');

/** @param {any} h after heatingPipes() @param {any} L the layout @param {any[][]} furniture rooms per storey @param {Record<string, any>} axesOf */
export function consumers(h, L, furniture, axesOf) {
  const s = h.services, V = h.rules.services.electricity; if (!s) return;
  const W = V.watts, Z = V.height_mm, U = h.rules.services.air.unit, heating = h.project.site?.heating ?? h.rules.physics.heating.default, H = s.heating, out = [];
  const roomAt = (at, k) => (furniture[k] ?? []).find((r) => insidePoly(at, r.net)) ?? null;
  const add = (o, at, k, z, { room = roomAt(at, k), aside = 0, wall = '' } = {}) => {
    const p = room && place({ h, L, axesOf, V }, room, at, k, z, aside, wall);
    if (p) out.push({ ...o, id: `tf-${o.key.replace(/:/g, '-')}`, storey: k, room: room.room.id, at: at.map(Math.round), z, ...p });
  };
  if (H?.heater && heating !== 'air_water_heat_pump') add({ key: 'heater', label: 'Heat source', w: W[heating] ?? 0, ...(HEATERS.test(heating) ? { appliance: 'heat_pump' } : {}) }, H.heater, 0, Z.heater, { aside: 400 });
  if (s.air && !s.air.pump) add({ key: 'unit', label: s.air.ftx ? 'Ventilation unit (FTX)' : 'Exhaust fan', w: s.air.ftx ? W.ftx : W.exhaust_fan, appliance: s.air.ftx ? 'ftx' : 'fan' }, s.air.unit.at, 0, Z.unit, { aside: U.width_mm / 2 + 100 });
  if (s.cooker) add({ key: 'hood', label: 'Cooker hood', w: W.hood, appliance: 'hood', fixture: 'tf-hob' }, s.cooker.at, s.cooker.storey, Z.hood);
  for (const F of h.heating ?? []) if (F.manifold?.at) add({ key: `floorheating:${F.storey}`, label: 'Floor heating manifold', w: W.floor_manifold }, F.manifold.at, F.storey, Z.manifold);
  for (const t of H?.towels ?? []) if (t.kind !== 'water') add({ key: t.id, label: 'Towel radiator', w: h.rules.services.heating.towel.element_w, appliance: 'towel_radiator' }, t.at, t.storey, Z.towel, { wall: t.wall, aside: t.len / 2 - 50 });
  if (H?.electric) groups(H.radiators, V.group_w).forEach(([x, n]) => add({ key: x.id, label: 'Electric radiator', w: x.w, appliance: 'radiator', circuit: `Heating ${n}` }, x.at, x.storey, Z.radiator, { wall: x.wall, aside: h.rules.services.heating.electric.length_mm / 2 }));
  for (const x of h.saunas ?? []) if (x.heater) add({ key: `sauna:${x.id}`, label: 'Sauna heater', w: x.heater.kw * 1000, circuit: 'Sauna' }, x.heater.at, x.storey, x.heater.z);
  s.power = { points: out, outdoorUnit: outdoorUnit(heating), fixtures: fixtures(s, furniture) };
}

/** Radiators in the order of the rooms on groups of at most `max` W: [radiator, number of the group]. */
export function groups(list, max) {
  let n = 0, sum = Infinity;
  return list.map((x) => { if (sum + x.w > max) { n++; sum = 0; } sum += x.w; return [x, n]; });
}

/** The place on a wall of the room nearest to `at`, `aside` mm along it, clear of openings and timber when there is one near. */
function place({ h, L, axesOf, V }, room, at, k, z, aside, wall) {
  let best = null;
  for (const w of wallsOf(L, k)) for (const [face, sg] of [[w.hi, 1], [w.lo, -1]]) {
    if (wall && w.id !== wall) continue;
    const d = [at[0] - w.o[0], at[1] - w.o[1]], u = Math.max(0, Math.min(w.len, d[0] * w.u[0] + d[1] * w.u[1])), P = (x, v) => [0, 1].map((i) => w.o[i] + w.u[i] * x + w.v[i] * (face + sg * v)), far = Math.hypot(P(u, 0)[0] - at[0], P(u, 0)[1] - at[1]);
    if ([0, 100, -100].some((x) => insidePoly(P(u + x, 60), room.net)) && (!best || far < best.far)) best = { w, face, sg, u, P, far };
  }
  if (!best) return null;
  const { w, sg, P } = best, Q = boxPlace(h, axesOf, w.id, k, sg > 0), r = h.rules.framing.house.electrical.box_mm / 2 + 20, inRoom = (u) => u > r && u < w.len - r && insidePoly(P(u - r, 60), room.net) && insidePoly(P(u + r, 60), room.net);
  const ok = (u) => inRoom(u) && !(L.openings[w.id] ?? []).some((o) => u > o.u0 - r - 40 && u < o.u1 + r + 40) && !Q?.hits(u, z);
  // on the side away from the shower or bathtub first
  const wet = room.pieces.filter((f) => f.kind === 'shower' || f.kind === 'tub').map((f) => [(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2]), dry = (u) => Math.min(9999, ...wet.map((c) => Math.hypot(P(u, 0)[0] - c[0], P(u, 0)[1] - c[1])));
  const tries = [best.u + aside, best.u - aside].sort((a, b) => dry(b) - dry(a)), steps = Array.from({ length: Math.floor(V.search_mm / 25) + 1 }, (_, i) => i * 25);
  const u = steps.flatMap((i) => tries.flatMap((t) => [t + i, t - i].sort((a, b) => dry(b) - dry(a)))).find(ok) ?? tries.find(inRoom) ?? best.u;
  // as the electrical points are kept: from the start of the wall as drawn, n to its left
  const lv = k ? h.project.building.storeys[k - 1] : h.project.building, D = lv.walls.find((x) => x.id === w.id); if (!D) return null;
  const len = Math.hypot(D.b[0] - D.a[0], D.b[1] - D.a[1]), t = [(D.b[0] - D.a[0]) / len, (D.b[1] - D.a[1]) / len], q = P(u, 0), e = [q[0] - D.a[0], q[1] - D.a[1]];
  return { wall: w.id, u: Math.round(e[0] * t[0] + e[1] * t[1]), n: Math.round(-e[0] * t[1] + e[1] * t[0]), face: sg * (-t[1] * w.v[0] + t[0] * w.v[1]) > 0 ? 1 : -1 };
}

const KIND = { shower: 'shower', tub: 'bath', basin: 'washbasin', wc: 'toilet', washer: 'washing_machine', dryer: 'tumble_dryer' };

/** The wet pieces, the machines, the hob and the sink where the pipes and the hood go, so the electrical plan furnishes the rooms the same way. */
function fixtures(s, furniture) {
  const out = [];
  for (const [k, rooms] of furniture.entries()) for (const r of rooms) for (const f of r.pieces) {
    const type = KIND[f.kind]; if (!type) continue;
    const [x0, y0, x1, y1] = f.box, side = !!f.dir?.[0];
    out.push({ id: `tf-${type}-${r.room.id}${out.some((x) => x.id === `tf-${type}-${r.room.id}`) ? '-2' : ''}`, type, storey: k, room: r.room.id, at: [(x0 + x1) / 2, (y0 + y1) / 2], w: side ? y1 - y0 : x1 - x0, d: side ? x1 - x0 : y1 - y0, dir: f.dir ?? [0, 1] });
  }
  const C = s.cooker, sink = C && s.points.find((p) => p.id === `drain:${C.room.id}:sink`), dir = C && furniture[C.storey].find((r) => r.room.id === C.room.id)?.pieces.find((f) => f.kind === 'kitchen')?.dir;
  if (C) out.push({ id: 'tf-hob', type: 'hob', storey: C.storey, room: C.room.id, at: C.at, w: 600, d: 600, dir: dir ?? [0, 1] });
  if (sink) out.push({ id: 'tf-sink', type: 'sink', storey: C.storey, room: C.room.id, at: sink.at, w: 800, d: 600, dir: dir ?? [0, 1] });
  return out;
}
