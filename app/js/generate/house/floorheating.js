// Water floor heating (golvvärme) of the storeys the project asks for (building.floorHeating): in the concrete of a
// slab on ground, or in grooved chipboard with aluminium plates on a timber floor (over a crawl space, an upper
// storey). Per room the heat need on the coldest day, the spacing and the water temperature that cover it, the loops
// with their way from the manifold, and what to buy. The pipes stay out from under the walls (heatinglayout.js).
// Checked against EN 1264 (surface temperature) and the makers' loop length; the installer sizes and balances it.
import { municipalityOf } from '../common.js';
import { finishOf } from '../../core/finishes.js';
import { outputPerK, surfaceTemperature, flow, pressureLoss } from '../../physics/heating.js';
import { heatedFloors } from './heatedfloors.js';
import { bandsOf, bare, fill, size, spread } from './heatingfill.js';
import { subtract } from './layers.js';
import { areaOf, crossings, doorways, feeds, freeFloor, lengthOf, loopsIn, PITCH, regions, wallBox } from './heatinglayout.js';

/** The covering of a room: tiles in a bathroom or where the floor finish is tiles (core/finishes.js), else what the project chose. */
const coveringOf = (FH, F, r, W) => (FH.bathroom.types.includes(r.type) ? FH.bathroom.covering : finishOf(r, W).floor === 'tiles' ? 'tile' : FH.coverings[F.covering] ? F.covering : 'wood');

/** Heat need (W) of a room at the design winter temperature: its share of walls, openings, roof, bridges and air. */
export function needOf(h, lv, k, r, Ti, Te) {
  const P = h.b.physics, el = P.elements, top = k === (h.levels ?? [h]).length - 1, outer = lv.walls.filter((x) => x.exterior);
  const list = ((k ? lv.src?.openings : h.project.building.openings) ?? []), high = el.filter((x) => x.kind === 'wall' && /^Gables/.test(x.name)).reduce((s, x) => s + x.A * x.U, 0);
  // the gables above the wall plate count for the rooms at the walls under them
  const under = (w) => Math.abs(w.u[(h.project.building.roof.ridge ?? 'x') === 'y' ? 0 : 1]) > 0.99, gableLength = outer.filter(under).reduce((s, w) => s + w.len, 0);
  let H = 0;
  for (const w of outer) {
    const L = freeTouch(r.poly, w); if (!L) continue;
    const e = el.find((x) => x.kind === 'wall' && x.name.startsWith(`Wall ${w.id} (`)); if (e) H += (e.A * e.U * L) / w.len;
    if (top && under(w)) H += (high * L) / gableLength;
    for (const o of list.filter((x) => x.wall === w.id)) {
      const at = [0, 1].map((i) => w.a[i] + w.u[i] * (w.len / 2 + o.centre)), x = el.find((y) => y.kind === 'opening' && new RegExp(`^(Window|Door) ${o.id} \\(`).test(y.name));
      if (x && near(at, r.poly)) H += x.A * x.U;
    }
  }
  const share = r.area / P.Atemp, roof = el.filter((x) => x.kind === 'roof');
  if (top) H += (roof.reduce((s, x) => s + x.A * x.U, 0) * r.area) / (P.Atemp / (h.levels ?? [h]).length);
  H += (P.bridges.reduce((s, x) => s + x.l * x.psi, 0) + P.HV) * share;
  return H * (Ti - Te);
}
/** Length (mm) of the edge of a room that lies on a wall. */
function freeTouch(poly, w) {
  const k = Math.abs(w.u[0]) > 0.99 ? 0 : 1, c = w.a[1 - k], lo = Math.min(w.a[k], w.a[k] + w.u[k] * w.len), hi = lo + w.len;
  return poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return Math.abs(p[1 - k] - c) < 60 && Math.abs(q[1 - k] - c) < 60 ? s + Math.max(0, Math.min(hi, Math.max(p[k], q[k])) - Math.max(lo, Math.min(p[k], q[k]))) : s; }, 0);
}
const near = (p, poly) => { const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]); return p[0] > Math.min(...xs) - 60 && p[0] < Math.max(...xs) + 60 && p[1] > Math.min(...ys) - 60 && p[1] < Math.max(...ys) + 60; };

/** @param {any} h house context, after physics() @param {any[][]} furniture the rooms with their furniture per storey @returns {any[]} one entry per heated storey, for the drawings */
export function floorHeating(h, furniture = []) {
  const { b, project } = h, F = project.building.floorHeating, FH = h.rules.physics?.floor_heating;
  if (!F || !(F.ground || F.upper) || !FH) return [];
  if (!project.heated) { b.message('warning', 'Floor heating: this building is not heated – no floor heating generated.', 'heating.unheated'); return []; }
  const kinds = heatedFloors(h);
  if (F.upper && kinds.length < 2) b.message('info', 'Floor heating: there is no upper storey to heat.', 'heating.upper');
  if (/^direct_electric$/.test(project.site.heating ?? '')) b.message('warning', 'Floor heating: water in the pipes needs a heat source that heats water (a heat pump, district heating, a pellet boiler); the project has direct electric heating – choose another one under Energy.', 'heating.source');
  return kinds.flatMap((type, k) => (type ? [storeyHeating(h, h.levels?.[k] ?? h, k, type, F, FH, furniture[k] ?? [])].filter(Boolean) : []));
}

function storeyHeating(h, lv, k, type, F, FH, furniture) {
  const { b, project } = h, where = k ? 'upper storey' : 'ground storey', B = project.building;
  const list = ((k ? lv.rooms : B.rooms) ?? []).filter((r) => r.poly?.length >= 4 && r.poly.every((p, i) => { const q = r.poly[(i + 1) % r.poly.length]; return Math.abs(p[0] - q[0]) < 1 || Math.abs(p[1] - q[1]) < 1; }));
  if (!list.length) { b.message('warning', `Floor heating, ${where}: no rooms are drawn, and every room gets loops of its own – draw the rooms in the plan first.`, 'heating.rooms'); return null; }
  const St = k ? lv.src?.stairs : null, holes = St ? [[Math.min(St.x0, St.x1), Math.max(St.x0, St.x1), Math.min(St.y0, St.y1), Math.max(St.y0, St.y1)]] : [];
  // no pipes under the kitchen units and the fridge: no heat needed there, food keeps badly and the units are screwed down
  const fixed = furniture.flatMap((r) => r.pieces.filter((q) => FH.pipe_free.includes(q.kind) && (q.kind === 'tub' || !F.underKitchen)).map(({ kind, box: [x0, y0, x1, y1] }) => ({ kind, box: [x0, x1, y0, y1] }))).concat(h.stove && !k ? [{ kind: 'stove', box: plateBox(h.stove.plate) }] : []), units = fixed.map((x) => x.box);
  const rooms = list.map((r) => ({ id: r.id, name: r.name ?? r.id, type: r.type, finish: r.finish, poly: r.poly, follows: r.thermostat, area: areaOf(freeFloor(lv, r.poly, 0, holes)), free: freeFloor(lv, r.poly, FH.wall_gap_mm, holes, units) }));
  const walls = lv.walls.map((w) => wallBox(w, FH.wall_gap_mm - PITCH)).concat(holes, units), boxes = lv.walls.map((w) => wallBox(w, FH.bolt_gap_mm)).concat(holes, units), doors = doorways(lv, rooms, k ? lv.openingList ?? [] : B.openings ?? [], FH.wall_gap_mm);
  const heat = rooms.filter((r) => !FH.skip_rooms.includes(r.type) && r.free.length), Te = municipalityOf(h.rules, project.site)?.dvut ?? municipalityOf(h.rules, { municipality: 'Stockholm' })?.dvut ?? -15;
  if (!heat.length) return null;
  const M = manifoldOf(lv, rooms, k ? F.manifoldUpper : F.manifold, FH, k ? lv.openings : h.openings), ways = feeds(rooms, doors, M.at, M.room, boxes);
  const joists = type === 'timber' ? (k ? h.floor.F.alongY : h.foundation.frame === 'y') : null;       // the runs lie across the joists
  const water = heatOf(h, lv, k, type, F, FH, heat, Te);
  const loops = [], passing = new Map(rooms.map((r, i) => [i, new Map()])), axis = joists == null ? null : joists ? 'x' : 'y';
  // the rooms at the far ends first: their pipes pass through the others, whose loops then lie beside them
  const order = heat.map((r) => ({ r, i: rooms.indexOf(r), way: ways.get(rooms.indexOf(r)) })).sort((p, q) => (q.way?.legs.length ?? 0) - (p.way?.legs.length ?? 0) || p.i - q.i);
  for (const { r, i, way } of order) {
    if (!way) { b.message('warning', `Floor heating, ${where}: ${r.name} has no door or open side to the rest of the storey – its pipes would have to cross a wall; no loops drawn there.`, 'heating.route'); continue; }
    const legs = [...passing.get(i).values()], mine = loopsFor(r, legs, way, { walls, boxes, axis, FH, type });
    r.passing = legs.reduce((s, l) => s + l.pipes, 0); r.bare = size(bare(r.free, mine.map((l) => l.pts), r.bands.map((b) => b.box)));
    if (!mine.length && r.passing) { b.message('info', `Floor heating, ${where}: ${r.name} gets no loop of its own – the ${r.passing} pipes that pass through it heat it.`, 'heating.passing'); continue; }
    if (!mine.length) { b.message('warning', `Floor heating, ${where}: no loop fits in ${r.name}${way.len > FH.loop_max_mm / 3 ? ` – it lies ${Math.round(way.len / 1000)} m of pipe from the manifold; choose a manifold room nearer to the middle` : ' – it is too narrow between its walls; a radiator or an electric mat'}.`, 'heating.loop'); continue; }
    for (const g of way.legs) { const m = passing.get(g.room), key = JSON.stringify(g.pts), l = m.get(key) ?? { ...g, pipes: 0 }; l.pipes += 2 * mine.length; m.set(key, l); }
    loops.push(...mine.map((l) => ({ ...l, room: r.id, name: r.name, spacing: l.spacing ?? r.spacing })));
  }
  for (const { r } of order) if (r.bare > FH.bare_max_m2) b.message('info', `Floor heating, ${where}: about ${r.bare.toFixed(1)} m² of ${r.name} lies more than 250 mm from a pipe – the drawn loops do not reach it; the installer shifts them, or put a wardrobe there.`, 'heating.bare');
  loops.sort((p, q) => rooms.findIndex((r) => r.id === p.room) - rooms.findIndex((r) => r.id === q.room)).forEach((l, i) => { l.no = i + 1; });
  // the pipes between two rooms, in the doorway itself
  const doorBands = [...passing.values()].flatMap((m) => [...m.values()]).flatMap((l) => bandsOf([{ pts: l.door, pipes: l.pipes }], []));
  const cross = crossings(loops.map((l) => l.pts));
  if (cross) b.message('info', `Floor heating, ${where}: ${cross} place(s) where the drawn pipes cross; the installer lays them round each other.`, 'heating.cross');
  if (!loops.length) return null;
  for (const r of heat) { const mine = loops.filter((l) => l.room === r.id), A = mine.reduce((s, l) => s + l.area, 0); for (const l of mine) l.flow = flow(((r.need + r.down) * l.area) / A, FH.water.drop); }
  for (const l of loops) l.loss = pressureLoss(FH.pipe, l.flow, l.length);
  const worst = Math.max(...loops.map((l) => l.loss)), pump = { flow: loops.reduce((s, l) => s + l.flow, 0), loss: worst, head: worst + FH.pump.fixed_kpa };
  const out = { bands: [...heat.flatMap((r) => r.bands ?? []), ...doorBands], fixed, pump, hole: holes[0] ?? null, storey: k, type, where, rooms: heat.map(({ free, bands, ...r }) => r), loops, manifold: { at: M.at, room: rooms[M.room].name }, water, Te, doors: doors.filter((d) => d.wall) };
  out.zones = zonesOf(h, out);
  report(h, out, FH);
  buy(b, out);
  return out;
}

const plateBox = (q) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };

/**
 * The loops of one room: snakes in its rectangles, or, where those leave floor bare, loops that follow its shape. The
 * strips of the pipes that pass (r.bands) are spread over the floor that stays free.
 */
function loopsFor(r, legs, way, { walls, boxes, axis, FH, type }) {
  const own = { pts: [way.pts.at(-1)], before: way.pts.slice(0, -1) }, big = (ls) => (ls.some((l) => l.area >= 1) ? ls.filter((l) => l.area >= 1) : ls);       // a corner of less than a square metre is left to the pipes beside it
  const { links, parts } = regions(r.free, legs, way.pts, r.spacing, boxes, (x) => bandsOf(x, walls));
  const snakes = big(parts.flatMap((p) => loopsOf(p, r, way, axis, FH.loop_max_mm)));
  const of = (loops, ls) => { const bands = spread(bandsOf(ls, walls), r.free, loops.flatMap((l) => l.cells ?? [boxOf(l.pts)])); return { loops, bands, bare: size(bare(r.free, loops.map((l) => l.pts), bands.map((b) => b.box))) }; };
  // a link that no loop uses is not laid
  const used = links.filter((k) => snakes.some((l) => k.pts.slice(1).some((p) => l.feed.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1)) || l.feed.slice(-2).some((q, i, a) => i && onLine(q, k.pts) && Math.hypot(q[0] - k.pts[0][0], q[1] - k.pts[0][1]) > 1)));
  let best = of(snakes, [...legs, ...used]);
  const strips = bandsOf(legs, walls).map((b) => b.box), floor = r.free.flatMap((x) => subtract(x, strips));
  for (const s of type === 'timber' ? [r.spacing] : FH.slab.spacings_mm.filter((x) => x <= r.spacing)) for (const a of axis ? [axis] : ['x', 'y']) {
    const loops = fill(floor, [...legs, own], { s, axis: a, boxes, max: FH.loop_max_mm, least: 1 }).map((l) => ({ ...l, doors: way.doors, spacing: s })), x = of(loops, legs);
    if (x.bare < best.bare - 0.4 && loops.length) best = x;
  }
  // a loop of a few metres beside the pipes that pass is not worth a place on the manifold: those pipes take its floor
  if (legs.length) { const x = of(best.loops.filter((l) => lengthOf(l.pts) >= FH.loop_min_mm), legs); if (x.loops.length < best.loops.length && x.bare < best.bare + 0.7) best = x; }
  r.bands = best.bands;
  return best.loops;
}
const onLine = (q, pts) => pts.slice(1).some((b, i) => { const a = pts[i]; return Math.abs(Math.hypot(a[0] - q[0], a[1] - q[1]) + Math.hypot(b[0] - q[0], b[1] - q[1]) - Math.hypot(a[0] - b[0], a[1] - b[1])) < 1; });
const boxOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };

/** The manifold: the chosen room, else a room for pipes and machines, beside an inner wall clear of the doors. */
function manifoldOf(lv, rooms, chosen, FH, openings) {
  const wanted = rooms.findIndex((r) => r.id === chosen), i = wanted >= 0 ? wanted : [...FH.manifold_rooms.map((t) => rooms.findIndex((r) => r.type === t && r.free.length)), rooms.findIndex((r) => r.free.length)].find((x) => x >= 0);
  const r = rooms[i], doors = lv.walls.flatMap((w) => (openings.get(w.id) ?? []).filter((o) => o.kind === 'door').map((o) => ({ at: [0, 1].map((k) => w.a[k] + w.u[k] * ((o.u0 + o.u1) / 2)), half: (o.u1 - o.u0) / 2 })));
  const spots = r.free.flatMap(([x0, x1, y0, y1]) => [0.2, 0.35, 0.5, 0.65, 0.8].flatMap((f) => { const x = x0 + f * (x1 - x0), y = y0 + f * (y1 - y0); return [[x, y0], [x, y1], [x0, y], [x1, y]]; }));
  const outer = lv.walls.filter((w) => w.exterior).map((w) => wallBox(w, FH.wall_gap_mm + 10)), hit = (p, B) => p[0] > B[0] && p[0] < B[1] && p[1] > B[2] && p[1] < B[3];
  const byWall = (p) => lv.walls.some((w) => hit(p, wallBox(w, FH.wall_gap_mm + 10)));
  const cost = (p) => (outer.some((B) => hit(p, B)) ? 5000 : 0) + (byWall(p) ? 0 : 9000) + Math.max(0, ...doors.map((d) => Math.max(0, d.half + 500 - Math.hypot(p[0] - d.at[0], p[1] - d.at[1])))) * 10 + Math.min(...doors.map((d) => Math.hypot(p[0] - d.at[0], p[1] - d.at[1])), 1e4) / 10;
  return { room: i, at: spots.sort((p, q) => cost(p) - cost(q))[0] };
}

/** The need of every room, its pipe spacing, the surface temperature; the water temperature of the whole storey. */
function heatOf(h, lv, k, type, F, FH, rooms, Te) {
  const W = FH.water, el = h.b.physics.elements.find((e) => e.kind === 'floor'), Uf = k || !el ? 0 : el.U;
  for (const r of rooms) {
    r.wet = FH.bathroom.types.includes(r.type);
    r.Ti = r.wet ? FH.bathroom.indoor : h.rules.physics.usage.indoor_temperature;
    r.covering = coveringOf(FH, F, r, h.rules.services?.wet_rooms);
    r.limit = r.wet ? FH.bathroom.surface : FH.coverings[r.covering].surface;
    r.need = needOf(h, lv, k, r, r.Ti, Te);
    r.q = r.need / Math.max(0.5, areaOf(r.free));
    const spacings = type === 'timber' ? [FH.timber.spacing_mm] : FH.slab.spacings_mm, mean = (s) => r.Ti + r.q / outputPerK(FH, type, s, r.covering);
    r.spacing = spacings.find((s) => mean(s) <= W.target_mean) ?? spacings.at(-1);
    r.mean = mean(r.spacing);
    r.surface = surfaceTemperature(r.q, r.Ti);
    r.down = Uf * r.area * (r.mean - Te);
  }
  const mean = Math.max(...rooms.map((r) => r.mean));
  return { mean, supply: mean + W.drop / 2, drop: W.drop, need: rooms.reduce((s, r) => s + r.need, 0), down: rooms.reduce((s, r) => s + r.down, 0) };
}

/** As few loops over one part of a room as keep each within the longest loop. */
function loopsOf(p, r, way, axis, max) {
  const feed = lengthOf(p.feed);
  for (let n = 1; n <= 8; n++) {
    const L = loopsIn(p.box, p.at, n, r.spacing, axis)?.map((l) => ({ ...l, feed: p.feed, doors: way.doors, length: lengthOf(l.pts) + 2 * feed }));
    if (!L) return [];
    if (L.every((l) => l.length <= max)) return L;
  }
  return [];
}

/** The rooms on one thermostat: every room its own, or with the room the user chose (room.thermostat). @returns {{ main: any, rooms: any[] }[]} */
function zonesOf(h, H) {
  const by = new Map(H.rooms.map((r) => [r.id, r])), main = (r) => { const seen = new Set([r.id]); let q = r; while (q.follows && by.has(q.follows) && !seen.has(q.follows)) { q = by.get(q.follows); seen.add(q.id); } return q; };
  const zones = H.rooms.filter((r) => main(r) === r).map((r) => ({ main: r, rooms: H.rooms.filter((q) => main(q) === r) })), left = H.rooms.filter((r) => !zones.some((z) => z.rooms.includes(r)));
  for (const r of left) zones.push({ main: r, rooms: [r] });       // rooms that follow each other in a ring: each its own
  for (const z of zones) if (z.rooms.some((r) => r.wet !== z.main.wet)) h.b.message('info', `Floor heating, ${H.where}: ${z.rooms.map((r) => r.name).join(', ')} share the thermostat in ${z.main.name} – a bathroom wants a warmer floor than a dry room, also in summer; a thermostat of its own suits it better.`, 'heating.zone');
  return zones;
}

/** What was checked, and the summary of the storey. */
function report(h, H, FH) {
  const { b } = h, W = H.water, L = H.loops.reduce((s, l) => s + l.length, 0) / 1000, longest = Math.max(...H.loops.map((l) => l.length)) / 1000, title = `Floor heating, ${H.where}`;
  const A = H.rooms.reduce((s, r) => s + r.area, 0);
  b.infoLine(title, `${H.loops.length} loops, ${Math.round(L)} m of pipe 17 × 2.0, longest ${Math.round(longest)} m, manifold in ${H.manifold.room}; ${Math.round((W.need + W.down) / 100) / 10} kW at ${H.Te} °C outside, water ${Math.round(W.supply)}/${Math.round(W.supply - W.drop)} °C`);
  b.message('info', `${title}: ${H.type === 'slab' ? 'pipes tied under the mesh in the slab' : 'grooved chipboard with aluminium plates, c/c 200'}; heat need ${Math.round(W.need / A)} W/m² at the design winter temperature ${H.Te} °C (one day, SMHI 1991–2020), covered with water of ${Math.round(W.supply)} °C; loops at most ${FH.loop_max_mm / 1000} m, one room per loop.${H.fixed.some((x) => x.kind !== 'tub') ? ' No pipes under the kitchen units, at the place of the furnishing proposal: move the kitchen with the wall in the panel of the room, or shift the pipes on site.' : ''} The installer sizes the flows and the heat source.`, 'heating.floor');
  b.message('info', `${title}: the pump of the mixing unit has to move ${H.pump.flow.toFixed(1)} l/min against ${Math.round(H.pump.head)} kPa (${(H.pump.head / 9.81).toFixed(1)} m): ${H.pump.loss.toFixed(1)} kPa in the longest way through a loop, calculated for a smooth pipe (Blasius) with ${Math.round((FH.pipe.bends - 1) * 100)} % for bends, and ${FH.pump.fixed_kpa} kPa for the manifold, its valves and the mixing unit (practice); compare it with the pump curve of the maker.`, 'heating.pump');
  for (const l of H.loops) if (l.loss > FH.pump.loop_max_kpa) b.message('warning', `${title}: loop ${l.no} (${l.name}) loses ${Math.round(l.loss)} kPa at ${l.flow.toFixed(1)} l/min, above the ${FH.pump.loop_max_kpa} kPa that keeps a manifold in balance (practice): a manifold room nearer to it or a smaller heat need.`, 'heating.pressure');
  for (const r of H.rooms) {
    if (r.surface > r.limit + 0.05) b.message('warning', `${title}: ${r.name} needs ${Math.round(r.q)} W/m², a floor surface of ${r.surface.toFixed(1)} °C – above ${r.limit} °C (${r.wet ? 'bathroom' : FH.coverings[r.covering].name}, EN 1264 and the floor makers): add a radiator, better windows or more insulation.`, 'heating.surface');
    if (r.mean > FH.water.mean_max + 0.05) b.message('warning', `${title}: ${r.name} needs ${Math.round(r.q)} W/m² through ${FH.coverings[r.covering].name} – water of ${r.mean.toFixed(1)} °C on average, above the ${FH.water.mean_max} °C a heat pump gives efficiently: a floor covering that lets more heat through, a radiator or less heat loss.`, 'heating.water');
  }
  if (H.type === 'timber') {
    b.message('info', `${title}: the grooved boards carry the floor themselves on joists at most 600 c/c (maker's data), laid across the joists, glued and screwed between the grooves; fix nothing deeper than 20 mm into the floor over the pipes.`, 'heating.boards');
    if (H.rooms.some((r) => r.wet)) b.message('info', `${title}: a bathroom on a timber floor needs a floor build-up the wet-room rules accept over the pipes (boards or levelling compound under the waterproofing, fall to the drain); the certified installer decides it.`, 'heating.wet');
  }
}

/** The shopping list of one storey. */
function buy(b, H) {
  const L = H.loops.reduce((s, l) => s + l.length, 0) / 1000, n = H.loops.length;
  b.quantity('heating_pipe_17', L, `floor heating, ${H.where}: ${n} loops, each in one piece without a joint`);
  b.item('heating_manifold_loop', n, 'floor heating, one per loop');
  b.item('heating_shunt', 1, 'floor heating, one per manifold');
  b.item('heating_cabinet', 1, 'floor heating, one per manifold');
  b.item('room_thermostat', H.zones.length, 'floor heating, one per zone');
  const doors = H.loops.reduce((s, l) => s + l.doors, 0);
  if (doors) b.item('protective_pipe', 2 * doors, 'floor heating: both pipes of a loop through a doorway');
  if (H.type === 'slab') b.item('pipe_tie', Math.ceil(L / 0.5), 'floor heating: the pipe to the mesh, c/c 500');
  else b.item('heat_plate_17', Math.floor(H.loops.reduce((s, l) => s + (l.area * 1000) / l.spacing, 0) / 1.3), 'floor heating: in the grooves, 150 between the plates');
}
