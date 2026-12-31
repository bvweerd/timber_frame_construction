// The sauna (bastu, room type sauna): a room in the room. Its lining stands on its own frame in front of the finished
// walls and under the ceiling: air gap, frame with mineral wool, aluminium foil on the warm side, battens, panel. So the
// frame, the plasterboard and the vapour barrier of the house stay as they are, and the gap lets what comes behind the
// foil dry. Counted: the lining, the benches, the heater by the volume, the door and the vents. Checked: size, height,
// door, heater, a way out for the moist air. Rules: framing.house.sauna; the places come from core/saunaplan.js.
import { ROLE } from '../../core/roles.js';
import { areaOf } from '../../core/furnish.js';
import { insidePoly, wallsOf, zones } from '../../core/furnishplan.js';
import { hasShower } from '../../core/finishes.js';
import { heaterFor, liningOf, saunaOf, saunaPlan } from '../../core/saunaplan.js';
import { ceilingOf } from './wetlining.js';
import { openingsAround } from './wetrooms.js';
import { boxPlace } from './electrical.js';

const edgesOf = (poly) => poly.map((a, i) => { const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, u, inn: [-u[1], u[0]] }; }).filter((e) => e.L > 1);
const sizeOf = (poly) => { const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].sort((p, q) => p - q); };
const middle = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** Members at c/c `cc` over a length, one at each end. */
export const rows = (L, cc) => Math.ceil(L / cc - 1e-6) + 1;

/** The walls round the room: { w, u0, u1, hi: the room lies on its side of +v, at(u, v): a point v mm from the face into the room }. */
function wallsRound(L, k, net) {
  const out = [];
  for (const e of edgesOf(net)) for (const w of wallsOf(L, k)) {
    if (Math.abs(w.u[0] * e.u[1] - w.u[1] * e.u[0]) > 0.01) continue;
    const off = (e.a[0] - w.o[0]) * w.v[0] + (e.a[1] - w.o[1]) * w.v[1]; if (off < w.lo - 60 || off > w.hi + 60) continue;
    const [s0, s1] = [e.a, e.b].map((p) => (p[0] - w.o[0]) * w.u[0] + (p[1] - w.o[1]) * w.u[1]).sort((p, q) => p - q), u0 = Math.max(0, s0), u1 = Math.min(w.len, s1), hi = e.inn[0] * w.v[0] + e.inn[1] * w.v[1] > 0;
    if (u1 - u0 > 50) out.push({ w, u0, u1, hi, at: (u, v) => [0, 1].map((i) => w.o[i] + w.u[i] * u + w.v[i] * (hi ? w.hi + v : w.lo - v)) });
  }
  return out;
}

/** The openings in the walls round the room up to its ceiling: { o, s, u0, u1, z1, m2 }. */
const opensIn = (L, sides, H) => sides.flatMap((s) => (L.openings[s.w.id] ?? []).map((o) => ({ o, s, u0: Math.max(o.u0, s.u0), u1: Math.min(o.u1, s.u1), z1: Math.min(o.z1, H) })).filter((x) => x.u1 - x.u0 > 50 && x.z1 > x.o.z0).map((x) => ({ ...x, m2: ((x.u1 - x.u0) * (x.z1 - x.o.z0)) / 1e6 })));

/**
 * What the lining takes, from the free floor of the room and the floor inside the lining. Lengths in m, areas in m².
 * @param {any} R framing.house.sauna @param {{ net: number[][], inner: number[][], H: number, open: number, gap: boolean, foil: boolean }} o H: inside, mm; open: m² of openings
 */
export function liningAmounts(R, { net, inner, H, open, gap, foil }) {
  const Q = R.lining, cc = Q.cc_mm, sum = (poly, f) => edgesOf(poly).reduce((s, e) => s + f(e.L), 0), around = sum(net, (x) => x) / 1000, within = sum(inner, (x) => x) / 1000, high = (H + Q.panel_mm + Q.batten_mm) / 1000;
  const [short, long] = sizeOf(net), [a, b] = sizeOf(inner), upright = sum(net, (x) => rows(x, cc)) * high, walls = within * (H / 1000) - open, ceiling = areaOf(inner) / 1e6, skin = walls + ceiling;
  return {
    walls, ceiling, panel: skin, foil: foil ? skin : 0, tape: foil ? skin / (Q.tape_roll_width_mm / 1000) + within + (inner.length * H) / 1000 : 0,
    battens: (gap ? upright : 0) + rows(H, cc) * within + (rows(b, cc) * a) / 1000,
    studs: upright + 2 * around, joists: (rows(long, cc) * short + 2 * long) / 1000, woolWalls: around * high - open, woolCeiling: areaOf(net) / 1e6,
  };
}

/** The boards and the frame of one bench: boards side by side and one on its front edge; two bearers, a cross piece every c/c, and a leg under each end of every bearer. */
export function benchAmounts(R, { L, depth }, top) {
  const B = R.bench;
  return { boards: ((Math.floor((depth + B.gap_mm) / (B.board_mm + B.gap_mm)) + 1) * L) / 1000, frame: (2 * L + rows(L, R.lining.cc_mm) * depth + 4 * top) / 1000 };
}

/** The holes of the vents: six air changes an hour through the intake, the exhaust one size larger. @param {any} R @param {number} m3 */
export function ventsFor(R, m3) {
  const V = R.vents, q = (m3 * V.changes_per_hour) / 3.6, need = (q / 1000 / V.speed_m_s) * 1e6, area = (d) => (Math.PI * d * d) / 4, i = V.sizes_mm.findIndex((d) => area(d) >= need), at = i < 0 ? V.sizes_mm.length - 1 : i;
  return { q, intake: V.sizes_mm[at], exhaust: V.sizes_mm[Math.min(at + 1, V.sizes_mm.length - 1)] };
}

/** @param {any} h house context, before the units are bought @param {any} L layout @param {any[][]} furniture furnished(...).rooms per storey @param {Record<string, any>} axesOf */
export function saunas(h, L, furniture, axesOf) {
  const { b } = h, R = h.rules.framing.house.sauna, list = furniture.flatMap((rooms, k) => rooms.filter((r) => r.room.type === 'sauna').map((r) => ({ ...r, k })));
  if (!R || !list.length) return;
  const doors = new Map();
  for (const lv of h.levels) lv.saunaDoors = doors;
  b.begin('Sauna', 'a lining on its own frame in front of the finished walls; the sheets of the heater and the lining decide');
  h.saunas = list.map((r) => one(h, L, R, r, furniture, axesOf, doors)).filter(Boolean);
  b.end();
  if (h.saunas.length) h.saunaStep = () => b.step(`Sauna (bastu), after the plasterboard, the tiles of its floor and the rough-in of its heater: the frame 45 × 45 clear of the walls on its battens, the joists 45 × ${R.lining.joist_mm} over it, mineral wool ${R.lining.frame_mm} mm in the walls and ${R.lining.joist_mm} mm in the ceiling, the sauna foil on the warm side with every lap and hole taped with aluminium tape, battens, the panel from the ceiling down with a few millimetres of air at the floor and the ceiling; the vents, the door, the benches screwed from below; the heater last, by the electrician.`);
}

function one(h, L, R, { room, net, k }, furniture, axesOf, doors) {
  const { b } = h, name = room.name ?? room.id, s = saunaOf(room, R), Z = zones(L, k);
  let plan = saunaPlan(room, net, Z, R);
  const [short, long] = plan.inner.length ? sizeOf(plan.inner).map(Math.round) : [0, 0];
  if (short < R.min_inner_mm[0] || long < R.min_inner_mm[1]) b.message('warning', `Room ${name}: ${long} × ${short} mm inside the lining of the sauna, which takes ${liningOf(R, s.gap)} mm of every wall – a bench and the heater need at least ${R.min_inner_mm[1]} × ${R.min_inner_mm[0]} mm (practice).`, 'sauna.size');
  if (!plan.inner.length) return null;
  if (sizeOf(net)[0] > R.lining.max_span_mm) b.message('warning', `Room ${name}: the joists 45 × ${R.lining.joist_mm} of the sauna ceiling span ${Math.round(sizeOf(net)[0])} mm – more than ${R.lining.max_span_mm} mm (practice): hang them from the ceiling in the middle, or make the sauna narrower.`, 'sauna.span');
  const H = heightOf(h, L, R, k, net, s, name), sides = wallsRound(L, k, net), open = opensIn(L, sides, H), around = openingsAround(L, k, net).doors;
  const rooms = furniture[k].filter((r) => r.room !== room), beyond = (/** @type {any} */ x, u) => rooms.find((r) => insidePoly(x.at(u, -(x.w.hi - x.w.lo) - 100), r.net));
  doorChecks(b, L, k, room, name, H, around, sides, beyond, s, doors);
  // the volume for the heater: glass, tile and stone without insulation count as more
  const inDoors = open.filter((x) => doors.has(x.o.id)), glazed = open.filter((x) => x.o.kind === 'window' || (x.s.w.exterior && x.o.u1 - x.o.u0 >= h.rules.framing.house.windows.glazed_door_min_mm));
  const glass = [...glazed, ...(s.door === 'glass' ? inDoors : [])].reduce((m, x) => m + x.m2, 0), m3 = (areaOf(plan.inner) / 1e6) * (H / 1000), sized = m3 + R.uninsulated_m3_per_m2 * (glass + s.hard);
  const heater = heaterOf(b, R, s, sized, name);
  // the plan with the heater that is counted: its place and that of the benches
  if (heater) plan = saunaPlan({ ...room, sauna: { ...room.sauna, heater: heater.kw } }, net, Z, R);
  const amounts = liningAmounts(R, { net, inner: plan.inner, H, open: open.reduce((m, x) => m + x.m2, 0), gap: s.gap, foil: s.foil });
  const tops = [H - R.bench.under_ceiling_mm, (H - R.bench.under_ceiling_mm) / 2].map((x) => Math.round(x / 10) * 10), benches = plan.benches.map((x) => ({ ...x, top: tops[x.kind === 'benchTop' ? 0 : 1] }));
  buy(b, R, name, amounts, benches, heater);
  if (!benches.length) b.message('warning', `Room ${name}: no place for a bench of ${R.bench.depth_mm} mm deep clear of the door – make the sauna larger, move the door or choose another wall for the benches.`, 'sauna.place');
  else if (benches[0].L < R.bench.lie_mm) b.message('info', `Room ${name}: the upper bench is ${Math.round(benches[0].L)} mm long – to sit on; to lie down it needs about ${R.bench.lie_mm} mm (practice).`, 'sauna.bench');
  if (heater && !plan.heater) b.message('warning', `Room ${name}: no place for the heater of ${heater.size_mm[0]} × ${heater.size_mm[1]} mm with ${R.clearance_mm.side} mm free at its sides and ${R.clearance_mm.front} mm in front, clear of the door and the benches – make the sauna larger or choose another wall. A heater nearer to wood than its sheet allows is a fire risk.`, 'sauna.place');
  const over = heater ? H - R.clearance_mm.floor - heater.size_mm[2] : Infinity;
  if (over < R.clearance_mm.ceiling) b.message('warning', `Room ${name}: ${over} mm between the heater of ${heater.kw} kW and the panel of the ceiling – its sellers give at least ${R.clearance_mm.ceiling} mm. A higher ceiling, or a heater whose sheet allows less.`, 'sauna.clearance');
  const vents = ventsOf(h, L, R, { k, name, m3, sides, beyond, at: plan.heater ? middle(plan.heater.box) : null, axesOf });
  b.item('sauna_vent', 2, `the intake and the exhaust of ${name}`);
  tell(b, R, h, { name, s, H, m3, sized, glass, heater, vents, benches, sides, room, amounts });
  draw(b, h.levels[k].z ?? 0, plan, H, R, open, benches, heater);
  return { id: room.id, storey: k, name, inner: plan.inner.map((p) => p.map(Math.round)), height: H, m3, sized, amounts, benches, vents, lining: liningOf(R, s.gap), gap: s.gap, foil: s.foil,
    heater: heater && { kw: heater.kw, item: heater.item, fuse: heater.fuse_a, z: R.connection_mm, at: plan.heater ? middle(plan.heater.box) : middle([...plan.inner[0], ...plan.inner[0]]), placed: !!plan.heater },
    on: sides.map((x) => ({ wall: x.w.id, u0: Math.round(x.u0), u1: Math.round(x.u1) })) };
}

/** The height inside: what the user chose or the rules propose, at most what fits under the lowest ceiling of the room. */
function heightOf(h, L, R, k, net, s, name) {
  const Q = R.lining, ceil = ceilingOf(h, L, k), low = Math.min(...net.map(ceil)), most = Math.floor((low - Q.void_mm - Q.joist_mm - Q.batten_mm - Q.panel_mm) / 10) * 10, H = Math.min(s.height, most), [lo, hi] = R.height_range_mm;
  if (s.ownHeight != null && s.ownHeight > most) h.b.message('warning', `Room ${name}: a sauna of ${s.ownHeight} mm high does not fit – under a ceiling of ${Math.round(low)} mm its own insulated ceiling leaves at most ${most} mm, which is counted.`, 'sauna.height');
  if (H < lo) h.b.message('warning', `Room ${name}: ${H} mm high inside – makers of heaters ask for at least ${lo} mm in a sauna, for the distance of the heater to the ceiling.`, 'sauna.height');
  else if (H > hi) h.b.message('warning', `Room ${name}: ${H} mm high inside – over ${hi} mm the heat stays above the benches and the sauna warms up slowly (practice): choose ${lo} to ${hi} mm.`, 'sauna.height');
  return H;
}

/** The door: there, outwards, under the ceiling; from where the sauna is reached, and where the shower is. */
function doorChecks(b, L, k, room, name, H, around, sides, beyond, s, doors) {
  const from = [];
  if (!around.length) b.message('warning', `Room ${name}: no door in its walls – a sauna needs a door that opens outwards and has no lock.`, 'sauna.door');
  for (const d of around) {
    const x = sides.find((y) => y.w === d.wall || y.w.id === d.wall.id), toHi = d.wall.exterior === (d.o.opens === 'other');
    if (!d.exterior) { doors.set(d.o.id, s.door === 'wood' ? 'sauna_door_wood' : 'sauna_door_glass'); const r = x && beyond(x, (d.o.u0 + d.o.u1) / 2); if (r) from.push(r.room); }
    if (x && toHi === x.hi) b.message('warning', `Room ${name}: door ${d.o.id} opens into the sauna – it has to open outwards, with a push and without a lock, so nobody who gets unwell lies in front of it (practice). Turn it over under "Opens to".`, 'sauna.door');
    if (d.o.z1 > H) b.message('warning', `Room ${name}: door ${d.o.id} is ${Math.round(d.o.z1)} mm high and the ceiling of the sauna ${H} mm – a lower door (sauna doors are sold from 1890 mm high) or a higher ceiling.`, 'sauna.door');
  }
  if (around.length && !from.some(hasShower)) {
    const near = ((k ? L.storeys[k].rooms : L.rooms) ?? []).filter((r) => r !== room && hasShower(r));
    b.message('info', near.length ? `Room ${name}: its door does not open into a room with a shower; the nearest is ${near[0].name ?? near[0].id}. One washes before and cools down after the sauna: a door between the two keeps wet feet off the other floors (practice).` : `Room ${name}: no shower on this storey – one washes before and cools down after a sauna (practice).`, 'sauna.shower');
  }
}

/** The heater the user chose or the one whose range holds the volume; a warning where they do not fit. */
function heaterOf(b, R, s, sized, name) {
  const own = s.heater == null ? null : R.heaters.find((x) => x.kw === s.heater), last = R.heaters.at(-1), m3 = sized.toFixed(1);
  if (s.heater != null && !own) b.message('warning', `Room ${name}: a heater of ${s.heater} kW is not in the catalogue – counted as proposed; choose ${R.heaters.map((x) => x.kw).join(', ')} kW.`, 'sauna.heater');
  const heater = own ?? heaterFor(R, sized);
  if (!heater) b.message('warning', `Room ${name}: ${m3} m³ to heat, more than the ${last.m3[1]} m³ of the largest heater of the catalogue (${last.kw} kW) – none is counted. Make the sauna lower or smaller, insulate the glass and stone, or ask a maker for a larger heater.`, 'sauna.heater');
  else if (sized > heater.m3[1] + 1e-6) b.message('warning', `Room ${name}: the heater of ${heater.kw} kW is made for ${heater.m3[0]}–${heater.m3[1]} m³ and has ${m3} m³ to heat – it does not get the sauna warm and wears out: choose a larger one.`, 'sauna.heater');
  else if (sized < heater.m3[0] - 1e-6) b.message('warning', `Room ${name}: the heater of ${heater.kw} kW is made for ${heater.m3[0]}–${heater.m3[1]} m³ and has only ${m3} m³ to heat – too large: the air gets hot before the stones do. ${heater === R.heaters[0] ? 'Make the sauna larger, or ask a maker for a smaller heater.' : 'Choose a smaller one.'}`, 'sauna.heater');
  return heater;
}

/** The lining, the benches and the heater on the shopping list. */
function buy(b, R, name, a, benches, heater) {
  const Q = (id, n, note) => { if (n > 0.005) b.quantity(id, n, note); }, B = benches.map((x) => benchAmounts(R, x, x.top)), at = `the sauna ${name}`;
  Q('sauna_batten_22x45', a.battens, `${at}: the air gap behind the frame and behind the panel`);
  Q('sauna_stud_45x45', a.studs + B.reduce((s, x) => s + x.frame, 0), `${at}: the frame of the walls and the benches`);
  Q('sauna_joist_45x95', a.joists, `${at}: its own ceiling`);
  Q('mineral_wool_45', a.woolWalls, `the walls of ${at}`);
  Q('mineral_wool_95', a.woolCeiling, `the ceiling of ${at}`);
  Q('sauna_foil', a.foil, `${at}: on the warm side, under the battens of the panel`);
  Q('sauna_foil_tape', a.tape, `${at}: the laps, the corners and the joint of wall and ceiling`);
  Q('sauna_panel_15', a.panel, `${at}: walls and ceiling`);
  Q('sauna_bench_board_28x90', B.reduce((s, x) => s + x.boards, 0), `${at}: the benches (lavar)`);
  if (benches.length) b.item('sauna_bench_screw', 1, `${at}: the bench boards, from below`);
  if (heater) { b.item(heater.item, 1, at); b.item('sauna_stones', 1, `${at}; the sheet of the heater gives the amount`); }
}

/**
 * The vents: the intake low in an inner wall near the heater, the exhaust as far from it as possible, in a wall towards a
 * room with an exhaust valve when there is one. Clear of the openings and of the timber.
 */
function ventsOf(h, L, R, { k, name, m3, sides, beyond, at, axesOf }) {
  const { b } = h, V = R.vents, S = ventsFor(R, m3), wet = h.rules.services?.air?.exhaust ?? {}, out = [], inner = sides.filter((x) => !x.w.exterior), from = at ?? inner[0]?.at((inner[0].u0 + inner[0].u1) / 2, 0);
  const find = (d, z, score) => {
    let best = null;
    for (const x of inner) {
      const P = boxPlace(h, axesOf, x.w.id, k, x.hi), r = d / 2, clear = (u) => [[0, 0], [-r + 30, 0], [r - 30, 0], [0, r - 30], [0, 30 - r]].every(([p, q]) => !P?.hits(u + p, z + q));
      for (let u = x.u0 + 150 + r; u <= x.u1 - 150 - r; u += 25) {
        if ((L.openings[x.w.id] ?? []).some((o) => u + r + 60 > o.u0 && u - r - 60 < o.u1 && o.z0 < z + r) || out.some((y) => y.wall === x.w.id && Math.abs(y.u - u) < 400) || !clear(u)) continue;
        const p = x.at(u, 0), to = beyond(x, u); if (!to) continue;
        // not behind a machine or a cupboard of the other room, when there is a place beside it
        const q = x.at(u, -(x.w.hi - x.w.lo) - 200), hidden = (to.pieces ?? []).some((f) => f.kind !== 'turn' && q[0] > f.box[0] - r && q[0] < f.box[2] + r && q[1] > f.box[1] - r && q[1] < f.box[3] + r);
        const v = score(Math.hypot(p[0] - from[0], p[1] - from[1]), to.room) + (hidden ? 5000 : 0) + (out.some((y) => Math.hypot(p[0] - y.at[0], p[1] - y.at[1]) < V.apart_mm) ? 1e4 : 0);
        if (!best || v < best.v) best = { v, wall: x.w.id, u, at: p.map(Math.round), dir: [0, 1].map((i) => (x.hi ? 1 : -1) * x.w.v[i]), to: to.room, d, z };
      }
    }
    if (best) { const { v: _, ...o } = best; out.push(o); }
    return best;
  };
  if (from) {
    const exhaust = find(S.exhaust, V.exhaust_mm, (d, r) => -d + (wet[r.type] ? 0 : 1e5)), intake = find(S.intake, V.intake_mm, (d) => d);
    if (exhaust) out[0].kind = 'exhaust'; if (intake) out.at(-1).kind = 'intake';
  }
  const ex = out.find((x) => x.kind === 'exhaust'), inn = out.find((x) => x.kind === 'intake');
  if (!ex || !inn) b.message('warning', `Room ${name}: no place in its inner walls for an intake Ø ${S.intake} mm and an exhaust Ø ${S.exhaust} mm, clear of the door and the studs – a heater needs fresh air and the moist air has to get out. Give the sauna a longer wall towards a room, or let the ventilation contractor lead a duct of its own.`, 'sauna.vent');
  else if (Math.hypot(ex.at[0] - inn.at[0], ex.at[1] - inn.at[1]) < V.apart_mm) b.message('warning', `Room ${name}: the intake and the exhaust lie less than ${V.apart_mm} mm apart, there is no better place clear of the studs and the furniture – the fresh air leaves before it passes the benches. Let the ventilation contractor lead a duct to the other side.`, 'sauna.vent');
  if (ex && h.project.heated && !wet[ex.to.type]) b.message('warning', `Room ${name}: its moist air goes to ${ex.to.name ?? ex.to.id}, a room without an exhaust valve – put the sauna beside a bathroom or a laundry, or let the ventilation contractor give it an exhaust of its own.`, 'sauna.vent');
  return { ...S, holes: out.map(({ to, ...x }) => ({ ...x, u: Math.round(x.u), to: to.name ?? to.id, q: wet[to.type] ?? 0 })) };
}

/** The messages: the summary, the vapour barrier, the electricity, the air and the floor. */
function tell(b, R, h, { name, s, H, m3, sized, glass, heater, vents, benches, sides, room, amounts }) {
  const outer = sides.some((x) => x.w.exterior), Q = R.lining, add = sized - m3;
  b.infoLine(`Sauna ${name}`, `${m3.toFixed(1)} m³ inside, ${H} mm high; ${heater ? `heater ${heater.kw} kW` : 'no heater'}; ${amounts.panel.toFixed(1)} m² of panel`);
  if (heater) b.message('info', `Room ${name}: a sauna of ${m3.toFixed(1)} m³ inside its lining${add > 0.005 ? `, counted as ${sized.toFixed(1)} m³ for ${(glass + s.hard).toFixed(1)} m² of glass and stone without insulation (${R.uninsulated_m3_per_m2} m³ per m²)` : ''}: an electric heater of ${heater.kw} kW, made for ${heater.m3[0]}–${heater.m3[1]} m³.${benches.length > 1 ? ` Benches at ${benches[1].top} and ${benches[0].top} mm.` : ''} Put a guard rail round the heater; its sheet gives the distances to wood and decides.`, 'sauna.summary');
  if (heater) b.message('info', `Room ${name}: the heater takes ${heater.kw} kW on a group of its own, 400 V three-phase, 3 × ${heater.fuse_a} A with a cable ${heater.cable} mm² (its sellers). Check the main fuse of the house beside the heat pump and the hob. Sockets and switches do not go into a sauna, and a cable in it has to stand the heat (SS 436 40 00 part 703, not read): an authorised electrician does the work.`, 'sauna.electricity');
  const ex = vents.holes.find((x) => x.kind === 'exhaust'), inn = vents.holes.find((x) => x.kind === 'intake');
  if (ex && inn) b.message('info', `Room ${name}: about ${Math.round(vents.q)} l/s of air while it is hot (${R.vents.changes_per_hour} changes an hour): in from ${inn.to}, as near the heater as the walls allow, ${inn.z} mm above the floor, Ø ${inn.d} mm; out to ${ex.to} as far from it as possible, ${ex.z} mm above the floor, Ø ${ex.d} mm${ex.q ? `, where the exhaust valve takes ${ex.q} l/s` : ''}. Leave the exhaust open after use, so the sauna dries. No opening to the outside: it can turn the air round and fool the thermostat of the heater.`, 'sauna.air');
  if (outer && !s.gap) b.message('warning', `Room ${name}: its lining lies against the outer wall without an air gap – ${s.foil ? 'the mineral wool of the sauna is then closed in between its foil and the vapour barrier of the house: two tight layers, and moisture between them cannot dry' : 'moist air of the sauna then cools down on the vapour barrier of the house, behind its own mineral wool'}. Keep the gap of ${Q.gap_mm} mm.`, 'sauna.moisture');
  else if (outer) b.message('info', `Room ${name}: the outer wall keeps its own vapour barrier, whole and in its place. The sauna stands in front of it with ${Q.gap_mm} mm of air between them, open at the floor and above the ceiling of the sauna to the room beside it: the wool of the sauna lies between two tight layers only if that gap is closed. Do not take the vapour barrier of the house out, and do not join it to the sauna foil.`, 'sauna.vapour');
  if (!s.foil && s.gap) b.message('info', `Room ${name}: no sauna foil, as the guide of Tylö builds it: the lining then dries through the air gap alone. Makers of other heaters (Harvia) ask for foil on the warm side: follow the sheet of the heater.`, 'sauna.foil');
  if (!s.gap && !outer && s.foil) b.message('info', `Room ${name}: no air gap behind the lining. Its walls are inner walls without a vapour barrier, so moisture can still dry to the other side.`, 'sauna.gap');
  const floor = room.finish?.floor;
  if (floor && !/^(tiles|vinyl)$/.test(floor)) b.message('warning', `Room ${name}: the floor finish is "${floor}" – water is thrown on the stones and the floor is washed: choose tiles or wet room vinyl on the whole floor, with duckboards over it.`, 'sauna.floor');
  else b.message('info', `Room ${name}: a watertight floor with an upstand behind the lining (practice: GVK does not describe a sauna). No floor drain in the sauna: its water seal dries out in the heat; let the floor fall to the door, to the drain of the shower beside it.`, 'sauna.floor');
  if (!h.project.heated) b.message('info', `Room ${name}: in a building without heating the lining is the only insulation: ${Q.frame_mm} mm in the walls and ${Q.joist_mm} mm in the ceiling are the values of a sauna inside a warm house. A sauna of its own outside asks for more; the app does not size that.`, 'sauna.unheated');
}

/** The rectangles of an orthogonal polygon, in bands along x. */
function bands(poly) {
  const xs = [...new Set(poly.map((p) => Math.round(p[0])))].sort((a, b) => a - b);
  return xs.slice(1).flatMap((x1, i) => {
    const x0 = xs[i], m = (x0 + x1) / 2, ys = edgesOf(poly).filter((e) => Math.min(e.a[0], e.b[0]) < m && Math.max(e.a[0], e.b[0]) > m).map((e) => e.a[1]).sort((a, b) => a - b);
    return ys.filter((_, j) => j % 2).map((y1, j) => [x0, ys[2 * j], x1, y1]);
  });
}

/** The panel, the benches and the heater in the 3D model. */
function draw(b, z0, plan, H, R, open, benches, heater) {
  const t = R.lining.panel_mm, wood = '#e3c695', slab = ([x0, y0, x1, y1], z, d, o) => b.shape({ poly: [[x0, y0, z0 + z], [x1, y0, z0 + z], [x1, y1, z0 + z], [x0, y1, z0 + z]], n: [0, 0, 1], axis: x1 - x0 > y1 - y0 ? [1, 0, 0] : [0, 1, 0], t: d, kg: 0, ...o });
  for (const e of edgesOf(plan.inner)) {
    // the openings of the wall behind this side, along it
    const cut = open.filter((x) => { const v = (x.s.hi ? 1 : -1), n = [0, 1].map((i) => v * x.s.w.v[i]); return n[0] * e.inn[0] + n[1] * e.inn[1] > 0.99 && Math.abs((x.s.at(x.u0, 0)[0] - e.a[0]) * e.inn[0] + (x.s.at(x.u0, 0)[1] - e.a[1]) * e.inn[1]) < 200; })
      .map((x) => ({ s: [x.u0, x.u1].map((u) => { const p = x.s.at(u, 0); return Math.max(0, Math.min(e.L, (p[0] - e.a[0]) * e.u[0] + (p[1] - e.a[1]) * e.u[1])); }).sort((p, q) => p - q), z: [x.o.z0, x.z1] })).filter((x) => x.s[1] - x.s[0] > 1).sort((p, q) => p.s[0] - q.s[0]);
    const face = (s0, s1, a, c) => { if (s1 - s0 > 1 && c - a > 1) { const P = (s, z) => [e.a[0] + e.u[0] * s - e.inn[0] * t, e.a[1] + e.u[1] * s - e.inn[1] * t, z0 + z]; b.shape({ name: 'Sauna panel', role: ROLE.saunaPanel, poly: [P(s0, a), P(s1, a), P(s1, c), P(s0, c)], n: [...e.inn, 0], axis: [...e.u, 0], t, colour: wood, kg: 0 }); } };
    let s = 0;
    for (const x of cut) { face(s, x.s[0], 0, H); face(Math.max(s, x.s[0]), x.s[1], 0, x.z[0]); face(Math.max(s, x.s[0]), x.s[1], x.z[1], H); s = Math.max(s, x.s[1]); }
    face(s, e.L, 0, H);
  }
  for (const r of bands(plan.inner)) slab(r, H, t, { name: 'Sauna panel', role: ROLE.saunaPanel, colour: wood });
  for (const x of benches) slab(x.box, x.top - 28, 28, { name: 'Sauna bench', role: ROLE.saunaBench, colour: '#d8b98c' });
  if (heater && plan.heater) slab(plan.heater.box, R.clearance_mm.floor, heater.size_mm[2], { name: 'Sauna heater', role: ROLE.saunaHeater, colour: '#3d3f42' });
}
