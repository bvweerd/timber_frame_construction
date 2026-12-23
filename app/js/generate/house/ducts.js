// The ventilation ducts of a house (rules/services.yaml): with heat recovery (FTX) a unit, supply to the bedrooms and the
// living room and exhaust from the kitchen and wet rooms; with exhaust ventilation a fan and vents in the outer walls.
// The ducts lie on the ceiling joists or bottom chords of a cold attic, elsewhere in a lowered ceiling. Flows are a
// first estimate; the ventilation contractor designs, balances and reports the system (OVK).
import { ROLE } from '../../core/roles.js';
import { add } from '../../core/geometry.js';
import { insidePoly } from '../../core/furnishplan.js';
import { boxOf, hull, away } from './stove.js';
import { tube, lengthOf } from './pipes.js';
import { NAMES } from './risers.js';
import { bought } from './cooker.js';

const SUPPLY = '#4a90c2', EXHAUST = '#d58a2a', COOK = '#7d6b8a';
const DUCT = { supply: 'Supply air duct', exhaust: 'Exhaust air duct', cooker: 'Cooker hood duct' };
const centre = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

/** The rooms with their flow in l/s, brought up to the least flow over the floor, supply and exhaust in balance. */
export function flows(levels, V, min, C) {
  const out = [];
  levels.forEach((rooms, k) => rooms.forEach(({ room, net, m2, pieces }) => {
    const b = boxOf(net), c = insidePoly(centre(b), net) ? centre(b) : net.reduce((s, p) => [s[0] + p[0] / net.length, s[1] + p[1] / net.length], [0, 0]), cook = pieces.find((f) => f.kind === 'kitchen'), wet = pieces.find((f) => ['wc', 'shower', 'tub', 'washer'].includes(f.kind));
    const base = { room, storey: k, m2, net };
    if (cook) out.push({ ...base, kind: 'exhaust', q: V.exhaust.kitchen, at: centre(cook.box).map((x, i) => x + 500 * cook.dir[i]) });
    else if (V.exhaust[room.type]) out.push({ ...base, kind: 'exhaust', q: V.exhaust[room.type], at: wet ? centre(wet.box).map((x, i) => x + 150 * wet.dir[i]) : c });
    const s = room.type === 'bedroom' ? (pieces.some((f) => f.kind === 'bed2') ? V.supply.bedroom_large : V.supply.bedroom) : V.supply[room.type];
    if (s) out.push({ ...base, kind: 'supply', q: s, at: c });
  }));
  // the valves of the user: moved, with their own flow, taken away, or added in a room that had none
  levels.forEach((rooms, k) => rooms.forEach(({ room, net, m2 }) => { for (const kind of ['supply', 'exhaust']) if (C.own(`${kind}:${room.id}`).on && !out.some((x) => x.room === room && x.kind === kind)) { const b = boxOf(net); out.push({ room, storey: k, m2, net, kind, q: kind === 'supply' ? V.supply.bedroom : V.exhaust.wc, at: centre(b) }); } }));
  for (const x of out) { x.id = `${x.kind}:${x.room.id}`; const o = C.own(x.id); x.off = !!o.off; x.mine = !!C.at(x.id); x.at = C.at(x.id) ?? x.at; if (Number(o.q) > 0) { x.q = Number(o.q); x.fixed = true; } }
  const gone = out.filter((x) => x.off); out.splice(0, out.length, ...out.filter((x) => !x.off));
  const area = levels.flat().reduce((s, r) => s + r.m2, 0), sum = (k) => out.filter((x) => x.kind === k).reduce((s, x) => s + x.q, 0), total = Math.max(min * area, sum('supply'), sum('exhaust'));
  for (const k of ['supply', 'exhaust']) { const mine = out.filter((x) => x.kind === k && x.fixed).reduce((s, x) => s + x.q, 0), f = Math.max(0, total - mine) / (sum(k) - mine || 1); for (const x of out) if (x.kind === k && !x.fixed) x.q *= f; }
  return { list: out, gone, total, area, supply: sum('supply'), exhaust: sum('exhaust') };
}

/** The roof frame seen along the ridge: outlines (c, z) of what stands between z0 and z1, each once. */
function profile(b, F, z0, z1) {
  const seen = new Map();
  for (const d of [...b.parts, ...b.shapes.filter((x) => /^truss|^loftHatch$|^chimney$/.test(x.role))]) {
    if ([ROLE.roofBoarding, ROLE.claddingBoard].includes(d.role)) continue;
    const q = [...d.bottom, ...d.bottom.map((p) => add(p, d.n.map((x) => x * d.t)))].map((p) => [F.ac(p)[1], p[2]]), zs = q.map((p) => p[1]);
    if (Math.max(...zs) < z0 || Math.min(...zs) > z1) continue;
    const poly = hull(q), key = poly.map((p) => p.map((x) => Math.round(x / 5)).join()).join(';');
    if (!seen.has(key)) seen.set(key, poly);
  }
  return [...seen.values()];
}

/** The line along the ridge for a main duct: clear of the timber, near its branches. @returns {{ c: number, z: number } | null} */
function lineFor(polys, cs, D, zBase, span, taken) {
  let best = null;
  for (const up of [0, 150, 300]) for (let c = span[0]; c <= span[1]; c += 50) {
    const z = zBase + D / 2 + 10 + up, cost = cs.reduce((s, x) => s + Math.abs(x - c), 0) + up * 6;
    if ((best && cost >= best.cost) || taken.some((t) => Math.abs(t - c) < D + 60) || polys.some((p) => away([c, z], p) < D / 2 + 15)) continue;
    best = { c, z, cost };
  }
  return best;
}

/** One system (supply, exhaust or the cooker hood) of a storey: a main along the ridge or the hall, a branch to every valve. */
function network(h, S, { list, from, colour, kind, attic, taken, k, V = h.rules.services.air.duct }) {
  const F = S.F, z0 = k ? h.levels[k].z + h.levels[k].H : h.H, pts = list.map((x) => ({ x, ac: F.ac(x.at) })), A0 = F.ac(from.at), cs = [...pts.map((p) => p.ac[1]), A0[1]];
  const main = V.main_mm, branch = V.branch_mm, runs = []; let line = null, lost = false;
  if (attic) {
    attic.polys ??= profile(h.b, F, attic.zBase, attic.zBase + 700);
    line = lineFor(attic.polys, cs, main, attic.zBase, [Math.min(...cs) - 300, Math.max(...cs) + 300], taken);
    if (!line) lost = true;
  }
  if (!line) { const s = [...cs].sort((p, q) => p - q), c = s[Math.floor(s.length / 2)]; line = { c: taken.some((t) => Math.abs(t - c) < main + 60) ? c + main + 80 : c, z: z0 - main / 2 - 20 }; }
  taken.push(line.c);
  const above = !!attic && !lost, as = [A0[0], ...pts.map((p) => (p.a = above ? S.bay(p.ac[0], branch / 2 + V.free_mm, attic.zBase, p.ac[1], line.c) : p.ac[0]))], P = (a, c, z) => [...F.xy(a, c), z];
  const trunk = [P(Math.min(...as), line.c, line.z), P(Math.max(...as), line.c, line.z)], name = DUCT[kind];
  tube(S, ROLE.airDuct, `${name}: main`, trunk, main, colour);
  tube(S, ROLE.airDuct, `${name}: to the unit`, [P(A0[0], line.c, line.z), [...from.at, line.z], [...from.at, from.z]], main, colour);
  let m = 0;
  for (const p of pts) {
    const lift = above && taken.some((t) => Math.abs(t - line.c) > 1 && (t - line.c) * (t - p.ac[1]) < 0) ? main + 20 : 0, z = line.z + lift, a1 = p.x.mine ? p.ac[0] : p.a, end = [P(p.a, line.c, z), P(p.a, p.ac[1], z), ...(p.x.mine ? [P(a1, p.ac[1], z)] : []), P(a1, p.ac[1], z0 - (above ? 41 : main + 40))], at = end.at(-1).slice(0, 2);
    tube(S, ROLE.airDuct, `${name}: branch`, end, branch, colour); m += lengthOf(end);
    if (kind === 'cooker') { const y = end.at(-1), low = z0 - main / 2 - 20, d = [[...y.slice(0, 2), Math.min(y[2], z0)], [...y.slice(0, 2), low], [...p.x.at, low], [...p.x.at, p.x.top]]; tube(S, ROLE.airDuct, `${name}: branch`, d, branch, colour); runs.push({ id: p.x.id, pts: end.map((q) => q.slice(0, 2)), at: p.x.at }); m += lengthOf(d); continue; }
    if (p.x.mine && above && S.near(at, z0, z0 + 150) < branch / 2) h.b.message('info', `Ventilation: a joist or bottom chord lies over the valve in ${p.x.room.name} at the place you chose. Shift it a little when you mount it.`, `services.${p.x.id}`);
    S.solid({ role: ROLE.airDuct, name: kind === 'supply' ? 'Supply air valve' : 'Exhaust air valve', poly: Array.from({ length: 12 }, (_, i) => [at[0] + 85 * Math.cos((i * Math.PI) / 6), at[1] + 85 * Math.sin((i * Math.PI) / 6), z0 - (above ? 61 : main + 60)]), n: [0, 0, 1], axis: [1, 0, 0], t: 20, colour: '#fff' });
    S.mark({ id: p.x.id, name: kind === 'supply' ? 'Supply air valve' : 'Exhaust air valve', at, storey: k, d: branch, q: p.x.q, room: p.x.room.name });
    runs.push({ id: p.x.id, pts: end.slice(0, -1).map((q) => q.slice(0, 2)), at, q: p.x.q, room: p.x.room.name });
  }
  return { kind, storey: k, trunk: trunk.map((q) => q.slice(0, 2)), link: [F.xy(A0[0], line.c), from.at], runs, above, lost, main: lengthOf(trunk) + Math.abs(A0[1] - line.c) + Math.abs(line.z - from.z), branches: m };
}

/** The connections on top of the unit: uteluft, tilluft, frånluft and avluft; with exhaust ventilation the last two. */
function connections(tech, ftx, U) {
  const [dx, dy] = tech.dir, at = (u, v) => [tech.at[0] - dy * u + dx * v, tech.at[1] + dx * u + dy * v].map(Math.round), a = U.width_mm / 4, c = U.depth_mm / 4;
  return ftx ? { outdoor: at(-a, -c), supply: at(-a, c), exhaust: at(a, c), used: at(a, -c) } : { exhaust: at(-a, 0), used: at(a, 0) };
}

/**
 * The ventilation. @param {any} h @param {any} S collector and geometry of services.js @param {any[]} furniture rooms per storey
 * @param {any} tech where the unit stands @param {any} riser risers.js @param {any} [hob] the cooker hood (cooker.js)
 */
export function ventilation(h, S, furniture, tech, riser, hob = null) {
  const { b } = h, V = h.rules.services.air, D = V.duct, site = h.project.site ?? {}, hs = h.rules.physics.heating.systems[site.heating] ?? {}, kind = site.ventilation ?? hs.ventilation ?? 'exhaust', ftx = kind === 'ftx', Q = flows(furniture, V, h.rules.physics.ventilation.min_flow, S);
  if (!tech || !Q.list.some((x) => x.kind === 'exhaust')) return null;
  for (const x of Q.list) if (!x.mine && !x.storey && Math.hypot(x.at[0] - tech.at[0], x.at[1] - tech.at[1]) < 900) { const p = tech.at.map((c, k) => c + 900 * tech.dir[k]); if (insidePoly(p, x.net)) x.at = p; }   // beside the unit, not in it
  const top = h.levels.length - 1, U = V.unit, zu = U.z_mm + U.height_mm, C = connections(tech, ftx, U), systems = ftx ? ['exhaust', 'supply'] : ['exhaust'], nets = [], taken = hob?.up ? [S.F.ac(hob.up.at)[1]] : [], lostUp = [], pump = !ftx && /exhaust_air/.test(site.heating ?? ''), zc = h.H - 120;
  /** From a connection of the unit to a free bay beside it, and up. */
  const up = (id, conn, colour, name, o) => {
    const x = riser.find({ id, name: NAMES[id], d: D.main_mm, near: conn, storeys: top ? [top] : [], z0: h.H - 30, free: D.free_mm, ...o });
    if (!x) { lostUp.push(id); return null; }
    tube(S, ROLE.airDuct, name, [[...conn, zu], [...conn, zc], [...x.at, zc], [...x.at, o.z]].map((p) => (p[2] === null ? [p[0], p[1], x.zRoof] : p)), D.main_mm, colour);
    return x;
  };
  const hood = up('hood', C.used, '#8c6d46', 'Used air to the roof hood', { roof: true, z: null });
  for (const s of systems) for (const k of h.levels.keys()) {
    const list = Q.list.filter((x) => x.kind === s && x.storey === k); if (!list.length) continue;
    const colour = s === 'supply' ? SUPPLY : EXHAUST, attic = k === top ? S.attic : null, over = attic || k; let from = { at: C[s], z: zu };
    if (over) { const zEnd = attic ? attic.zBase : h.levels[k].z + h.levels[k].H - 100, x = up(`riser:${s}`, C[s], colour, s === 'supply' ? 'Supply air duct up' : 'Exhaust air duct up', { z: zEnd, z1: zEnd + (attic ? 300 : 0) }); from = { at: x?.at ?? C[s], z: x ? zEnd : zu }; }
    nets.push(network(h, S, { list, from, colour, kind: s, attic, taken: k === top ? taken : [], k }));
  }
  if (hob?.out === 'unit') hoodOnUnit(h, S, hob, { C, tech, U, up, zu, top, taken });
  if (hood) { S.hood(hood.at, hood.zRoof, 330, 450, 'Exhaust hood of the ventilation (avluftshuv)'); b.item('air_hood_160', 1, 'for the covering you choose'); }
  if (lostUp.length) b.message('warning', `Ventilation: no free place between the joists and rafters near the unit for ${lostUp.length} of its ducts up. Move the unit, or put the duct where you want it; the ventilation contractor chooses the way.`, 'services.hood');
  unit(S, tech, U, ftx, pump);
  // bought
  const lengths = nets.reduce((s, n) => ({ main: s.main + n.main, branches: s.branches + n.branches }), { main: 0, branches: 0 }), up2 = hood ? hood.zRoof - zu + 500 : 0, cold = nets.filter((n) => n.above).reduce((s, n) => s + n.main + n.branches, 0) + (S.attic && hood ? hood.zRoof - S.attic.zBase : 0);
  const mainM = lengths.main + up2 + (top ? systems.length * (h.levels[top].z - zu + 2500) : 0) + (ftx ? 1500 : 0), valves = nets.reduce((s, n) => s + n.runs.length, 0);
  if (ftx) { b.item('ftx_unit', 1, `for about ${Math.round(Q.total)} l/s, in ${tech.room.name}`); b.item('condensate_trap', 1, 'from the unit to the floor drain'); } else if (!pump) b.item('exhaust_fan', 1, `for about ${Math.round(Q.total)} l/s`);
  b.item('duct_160_3000', Math.ceil((mainM * 1.1) / 3000), `${(mainM / 1000).toFixed(1)} m of main ducts`);
  if (lengths.branches) b.item('duct_125_3000', Math.ceil((lengths.branches * 1.1) / 3000), `${(lengths.branches / 1000).toFixed(1)} m of branches`);
  b.item('duct_fitting', 3 * valves + 6, 'bends and branches, estimate');
  b.item('air_valve_125', valves, ftx ? 'supply and exhaust valves' : 'exhaust valves');
  b.item('duct_silencer', ftx ? 2 : 1, 'between the unit and the rooms');
  if (cold > 0) b.item('duct_insulation_m', Math.ceil(cold / 1000), 'ducts in the cold attic, besides the loose-fill over them');
  b.item('duct_collar', nets.filter((n) => n.above).reduce((s, n) => s + n.runs.length + 1, 0) + (hood ? 1 : 0), 'where a duct goes through the vapour barrier');
  const vents = ftx ? [] : outdoorVents(h, S, Q, V), bad = [...(hood ? [hood.at] : []), ...S.hoods.filter((x) => x.vent || x.cooker).map((x) => x.at), ...(h.stove ? [h.stove.at] : [])];
  const intake = ftx ? intakeAt(h, S, tech, bad, V) : null;
  if (intake) { tube(S, ROLE.airDuct, 'Outdoor air to the unit', [[...C.outdoor, zu], [...C.outdoor, intake.z], [...intake.at, intake.z]], D.main_mm, '#7fb3a6'); b.item('air_intake_160', 1, `in wall ${intake.wall}`); }
  notes(h, S, Q, nets, V, ftx);
  return { system: kind, ftx, pump, total: Q.total, area: Q.area, unit: { at: tech.at, room: tech.room.name, connections: C }, nets, hood: hood?.at ?? null, intake, vents, rooms: Q.list.map((x) => ({ room: x.room.name, storey: x.storey, kind: x.kind, q: x.q })) };
}

/** The cooker hood on a connection of its own in the middle of the unit: over the attic or under the ceiling, insulated. */
function hoodOnUnit(h, S, hob, { C, tech, U, up, zu, top, taken }) {
  const V = h.rules.services.cooker, k = hob.storey, attic = k === top ? S.attic : null, D = hob.D + 2 * V.insulation_mm; let from = { at: tech.at, z: zu };
  if (attic || k) { const z = attic ? attic.zBase : h.levels[k].z + h.levels[k].H - 100, x = up('riser:cooker', tech.at, COOK, 'Cooker hood duct up', { d: D, z, z1: z + (attic ? 300 : 0) }); if (!x) return; from = { at: x.at, z }; }
  C.cooker = tech.at.slice();
  const n = network(h, S, { list: [{ ...hob, mine: false }], from, colour: COOK, kind: 'cooker', attic, taken: k === top ? taken : [], k, V: { ...h.rules.services.air.duct, main_mm: D, branch_mm: D } });
  hob.net = { trunk: n.trunk, link: n.link, runs: n.runs }; hob.length = n.main + n.branches + from.z - U.z_mm - U.height_mm;
  bought(h.b, hob, hob.D, V); if (attic) h.b.item('duct_collar', 2, 'the duct of the cooker hood through the vapour barrier');
}

/** The unit on the wall in 3D, with its connections. */
function unit(S, tech, U, ftx, pump) {
  const [dx] = tech.dir, w = (dx ? U.depth_mm : U.width_mm) / 2, d = (dx ? U.width_mm : U.depth_mm) / 2, [x, y] = tech.at, name = ftx ? 'Ventilation unit (FTX)' : pump ? 'Connections of the exhaust air heat pump' : 'Exhaust fan';
  S.solid({ role: ROLE.serviceUnit, name, poly: [[x - w, y - d, U.z_mm], [x + w, y - d, U.z_mm], [x + w, y + d, U.z_mm], [x - w, y + d, U.z_mm]], n: [0, 0, 1], axis: [1, 0, 0], t: U.height_mm, colour: '#dfe3e6' });
  S.mark({ id: 'unit', name, at: tech.at, storey: 0, room: tech.room.name });
}

/** What the user should know: the speed, lowered ceilings, the balance after their own changes. */
function notes(h, S, Q, nets, V, ftx) {
  const { b } = h, D = V.duct, speed = Q.total / 1000 / (Math.PI * (D.main_mm / 2000) ** 2), down = nets.filter((n) => !n.above);
  if (speed > D.velocity_max) b.message('info', `Ventilation: ${Math.round(Q.total)} l/s through one main duct Ø${D.main_mm} is ${speed.toFixed(1)} m/s, more than the ${D.velocity_max} m/s for a quiet house: split the main duct or take a larger one.`, 'services.speed');
  if (down.some((n) => n.lost)) b.message('info', `Ventilation: the attic has no free line for a main duct. It lies under the ceiling, in a lowered part of about ${V.lowered_mm} mm (hall, storage) or boxed in.`, 'services.lowered');
  else if (down.length) b.message('info', `Ventilation: where no cold attic lies above, the ducts lie under the ceiling, in a lowered part of about ${V.lowered_mm} mm (hall, storage) or boxed in. No hole of that size in a joist.`, 'services.lowered');
  const dry = Q.list.find((x) => x.kind === 'exhaust' && /laundry/.test(x.room.type)); if (dry) b.message('info', `Ventilation of ${dry.room.name}: about ${Math.round(dry.q)} l/s through its own exhaust valve, for the moisture of the washing. A tumble dryer that blows its air out gets its own duct outside, not this valve; a condensing dryer needs none.`, `services.${dry.id}`);
  for (const x of Q.gone.filter((q) => q.kind === 'exhaust')) b.message('warning', `Ventilation: you took the exhaust valve out of ${x.room.name}. Moist air and smells need a way out there (BFS 2024:8).`, `services.${x.id}`);
  if (ftx && Math.abs(Q.supply - Q.exhaust) > 0.1 * Q.total) b.message('warning', `Ventilation: with your flows the supply is ${Math.round(Q.supply)} l/s and the exhaust ${Math.round(Q.exhaust)} l/s. With heat recovery they are about equal, the exhaust a little larger.`, 'services.balance');
}

/** The nearest place on an outer wall to a point the user chose. */
function onWall(walls, p) {
  let best = null;
  for (const w of walls) { const q = [p[0] - w.a[0], p[1] - w.a[1]], u = Math.max(100, Math.min(w.len - 100, q[0] * w.u[0] + q[1] * w.u[1])), at = [0, 1].map((k) => w.a[k] + w.u[k] * u), d = Math.hypot(at[0] - p[0], at[1] - p[1]); if (!best || d < best.d) best = { w, u, at, d }; }
  return best;
}
const cutsOpening = (lv, w, u, m) => (lv.openings.get(w.id) ?? []).some((o) => u > o.u0 - m && u < o.u1 + m);

/** Where outdoor air comes in: an outer wall near the unit, clear of its openings and away from the hoods. */
function intakeAt(h, S, tech, bad, V) {
  const walls = h.walls.filter((x) => x.exterior && x.bu.heated !== false), heights = [330, 430, 530, 650].map((x) => h.H - x), fits = (at, z) => S.near(at, z - V.duct.main_mm / 2 - 10, z + V.duct.main_mm / 2 + 10) >= V.duct.main_mm / 2, close = (at) => bad.filter((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < V.apart_mm).length, mine = S.at('intake'); let best = null;
  if (mine) {
    const q = onWall(walls, mine); best = { wall: q.w.id, at: q.at, u: q.u, close: close(q.at), z: heights.find((z) => fits(q.at, z)) };
    if (cutsOpening(h.levels[0], q.w, q.u, 150) || !best.z) h.b.message('warning', `Ventilation: the outdoor air intake at the place you chose in wall ${q.w.id} meets a stud, a lintel or an opening. It stays where you put it: move it a little.`, 'services.intake');
  } else for (const w of walls) for (let u = 400; u < w.len - 400; u += 100) {
    const at = [0, 1].map((k) => w.a[k] + w.u[k] * u);
    const z = cutsOpening(h.levels[0], w, u, 250) ? null : heights.find((x) => fits(at, x)); if (!z) continue;
    const n = close(at), cost = Math.hypot(at[0] - tech.at[0], at[1] - tech.at[1]) + n * 4000;
    if (!best || cost < best.cost) best = { wall: w.id, at, u, z, cost, close: n };
  }
  if (!best) { h.b.message('warning', 'Ventilation: no free place in an outer wall for the outdoor air; the ventilation contractor chooses it.', 'services.intake'); return null; }
  S.wallVent(h.walls.find((w) => w.id === best.wall), best.u, best.z ?? heights[0], 220, 'Outdoor air intake');
  S.mark({ id: 'intake', name: 'Outdoor air intake', at: best.at, storey: 0, d: V.duct.main_mm });
  if (best.close) h.b.message('warning', `Ventilation: the outdoor air intake in wall ${best.wall} lies within ${V.apart_mm / 1000} m of the exhaust hood, the sewage vent or the chimney (seen from above; practice).`, 'services.intake');
  return { wall: best.wall, at: best.at.map(Math.round), z: best.z ?? heights[0] };
}

/** Exhaust ventilation: vents high in the outer walls of the bedrooms and the living room. */
function outdoorVents(h, S, Q, V) {
  const out = [];
  for (const x of Q.list.filter((q) => q.kind === 'supply')) {
    const lv = h.levels[x.storey], n = Math.max(1, Math.round(x.q / V.outdoor_vent_l_s)), spots = [], low = lv.H < 2000, z = (lv.z ?? 0) + (low ? 1900 : Math.min(lv.H - 350, 2100)), edge = low ? 1400 : 300;
    // under a sloping ceiling the vents go in the gables, away from the eaves
    const walls = lv.walls.filter((q) => q.exterior && q.bu.heated !== false && !(low && Math.abs(S.F.ac(q.u)[0]) > 0.5));
    for (const w of walls) for (let u = edge; u < w.len - edge; u += 100) {
      const at = [0, 1].map((k) => w.a[k] + w.u[k] * u), inn = [0, 1].map((k) => at[k] + w.v[k] * 500);
      if (insidePoly(inn, x.room.poly) && !cutsOpening(lv, w, u, 200)) spots.push({ w, u, at });
    }
    for (let i = 0; i < n; i++) {
      const id = `vent:${x.room.id}:${i + 1}`, mine = S.at(id), s = mine ? onWall(walls, mine) : spots[Math.floor(((i + 0.5) * spots.length) / n)]; if (!s || S.own(id).off) continue;
      S.wallVent(s.w, s.u, z, 150, 'Outdoor air vent'); S.mark({ id, name: 'Outdoor air vent', at: s.at, storey: x.storey, room: x.room.name, q: x.q / n }); out.push({ at: s.at, storey: x.storey, room: x.room.name });
    }
  }
  if (out.length) h.b.item('outdoor_vent', out.length, 'high in the outer walls of bedrooms and living rooms');
  return out;
}
