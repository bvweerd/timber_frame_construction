// Finishes of the wet rooms and the entrance (rules/services.yaml wet_rooms): per room its floor and wall finish
// (core/finishes.js), the wet room build-up after GVK Säkra Våtrum 2026 – wet room board on the walls, a membrane system
// (foil on boards and timber, roll-on on a slab: GVK 8.4.2), tiles with adhesive and grout, the fall to the drain – and
// per shower its drain, screen and drain water heat recovery. Counted on the shopping list; checked against the figures
// of GVK and Säker Vatten 2026:1 where they give one. The certified wet room company builds it and gives the certificate.
import { ROLE } from '../../core/roles.js';
import { areaOf } from '../../core/furnish.js';
import { wallsOf } from '../../core/furnishplan.js';
import { finishOf, showerOf, hasShower, FLOORS, WALLS } from '../../core/finishes.js';

const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** Distance from a point to a box [x0, y0, x1, y1]. */
const toBox = (p, b) => Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3]));
const edgesOf = (net) => net.map((a, i) => { const b = net[(i + 1) % net.length], L = near(a, b); return { a, b, L, u: [(b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1)] }; }).filter((e) => e.L > 1);

/**
 * The openings in the walls around a room: area (m²) and the doors (middle, exterior or not). @param {any} L layout
 * @param {number} storey @param {number[][]} net the free floor of the room
 */
export function openingsAround(L, storey, net) {
  let area = 0; const doors = [];
  for (const e of edgesOf(net)) for (const w of wallsOf(L, storey)) {
    if (Math.abs(w.u[0] * e.u[1] - w.u[1] * e.u[0]) > 0.01) continue;
    const off = (e.a[0] - w.o[0]) * w.v[0] + (e.a[1] - w.o[1]) * w.v[1]; if (off < w.lo - 60 || off > w.hi + 60) continue;
    const s0 = (e.a[0] - w.o[0]) * w.u[0] + (e.a[1] - w.o[1]) * w.u[1], s1 = (e.b[0] - w.o[0]) * w.u[0] + (e.b[1] - w.o[1]) * w.u[1];
    for (const o of L.openings?.[w.id] ?? []) {
      const lap = Math.min(o.u1, Math.max(s0, s1)) - Math.max(o.u0, Math.min(s0, s1)); if (lap < 100) continue;
      area += (lap * (o.z1 - o.z0)) / 1e6;
      const m = (o.u0 + o.u1) / 2;
      if (o.kind !== 'window' && o.product !== 'passage') doors.push({ at: [w.o[0] + w.u[0] * m + w.v[0] * off, w.o[1] + w.u[1] * m + w.v[1] * off], exterior: !!w.exterior && o.product !== 'garage_door', wall: w, o, off });
    }
  }
  return { area, doors };
}

/** The tiled zone in front of an exterior door: its box clipped to the free floor (m²). */
function entryZone(net, d, [along, deep]) {
  const w = d.wall, inn = d.off >= 0 ? 1 : -1, m = (d.o.u0 + d.o.u1) / 2, pt = (u, v) => [w.o[0] + w.u[0] * u + w.v[0] * v, w.o[1] + w.u[1] * u + w.v[1] * v];
  const p = pt(m - along / 2, d.off), q = pt(m + along / 2, d.off + inn * deep), box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  const half = (poly, i, lim, sg) => poly.flatMap((a, j) => { const b = poly[(j + 1) % poly.length], da = sg * (a[i] - lim), db = sg * (b[i] - lim), f = da / (da - db), x = da * db < 0 ? [[a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]] : []; return da >= 0 ? [a, ...x] : x; });
  const c = half(half(half(half(net, 0, box[0], 1), 0, box[2], -1), 1, box[1], 1), 1, box[3], -1);
  return c.length > 2 ? areaOf(c) / 1e6 : 0;
}

/** The joists under a storey's floor (a timber floor: the intermediate floor or over a crawl space) as plan boxes, or null on a slab. */
function joistsUnder(h, k) {
  const fl = h.floor, crawl = h.foundation?.kind === 'crawl';
  if (k ? !fl : !crawl) return null;
  const roles = new Set([ROLE.joist, ROLE.trimmerJoist, ROLE.tailJoist]), z0 = k ? fl.z0 - 10 : -2000, z1 = k ? fl.z0 + fl.depth + 10 : 60;
  return h.b.parts.filter((d) => roles.has(d.role)).map((d) => { const q = [...d.bottom, ...d.bottom.map((p) => p.map((x, i) => x + d.n[i] * d.t))], z = q.map((p) => p[2]); return { box: [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))], z0: Math.min(...z), z1: Math.max(...z) }; }).filter((x) => x.z1 > z0 && x.z0 < z1).map((x) => x.box);
}

/**
 * @param {any} h house context, after services and the floor heating @param {any} L layout @param {any[][]} furniture furnished(...).rooms per storey
 */
export function wetRooms(h, L, furniture) {
  const { b, project, rules } = h, W = rules.services?.wet_rooms;
  if (!W || !project.heated || project.kind !== 'house') return;
  const list = [];
  for (const [k, rooms] of furniture.entries()) for (const r of rooms) {
    const x = roomFinish(h, L, k, r, W); if (x) list.push(x);
  }
  if (!list.length) { h.wetRooms = []; return; }
  b.begin('Wet rooms and tiles', 'GVK Säkra Våtrum 2026: a GVK or BKR authorised company builds the membrane and gives the wet room certificate (våtrumsintyg, kontrollplan)');
  const sum = (f) => list.reduce((s, x) => s + f(x), 0), Q = (id, a, note) => { if (a > 0.005) b.quantity(id, a, note); };
  Q('floor_tiles', sum((x) => x.tilesFloor), 'klinker on the floors');
  Q('wall_tiles', sum((x) => x.tilesWall), 'kakel on the walls');
  Q('tile_adhesive', sum((x) => x.tilesFloor + x.tilesWall), 'under the floor and wall tiles');
  Q('tile_grout', sum((x) => x.tilesFloor + x.tilesWall), 'the joints of the tiles');
  board(h, W, sum((x) => x.board));
  membrane(h, W, list);
  Q('fall_compound', sum((x) => x.compound), 'on the 22 mm floor chipboard: at least 12 mm, with the fall to the drain (GVK 5.1.3)');
  for (const x of list) shower(h, L, W, x);
  b.end();
  const wet = list.filter((x) => x.membrane > 0);
  if (wet.length) b.message('info', `Wet rooms: ${wet.map((x) => x.name).join(', ')} with a membrane after GVK Säkra Våtrum 2026 – ${sum((x) => x.membrane).toFixed(1)} m² (foil on the boards${list.some((x) => x.liquid) ? ', rolled on on the slab' : ''}), ${sum((x) => x.tilesFloor).toFixed(1)} m² of floor tiles and ${sum((x) => x.tilesWall).toFixed(1)} m² of wall tiles on the list. A certified wet room company gives the wet room certificate (våtrumsintyg) of the kontrollplan.`, 'wet.summary');
  h.wetRooms = list.map(({ id, storey, name, floor, wall, falls, shower: s, drainAt }) => ({ id, storey, name, floor, wall, falls, shower: s, drainAt }));
}

/** The finish of one room: areas, the membrane and the fall. Null when nothing is counted. */
function roomFinish(h, L, k, { room, net, pieces }, W) {
  const { b } = h, name = room.name ?? room.id, type = room.type ?? '';
  const around = openingsAround(L, k, net), door = around.doors.some((d) => d.exterior), f = finishOf(room, W, door);
  if (f.own.floor != null && !FLOORS.includes(f.own.floor)) b.message('warning', `Room ${name}: floor finish "${f.own.floor}" is not known – counted as "${f.floor}"; choose tiles, a tiled zone at the door or other.`, 'wet.finish');
  if (f.own.wall != null && !WALLS.includes(f.own.wall)) b.message('warning', `Room ${name}: wall finish "${f.own.wall}" is not known – counted as "${f.wall ?? 'none'}"; choose tiles, tiles in the shower or paint.`, 'wet.finish');
  const all = (W.membrane_all ?? []).includes(type), floorOnly = (W.membrane_floor ?? []).includes(type);
  if (f.floor === 'other' && !f.wall && !all && !floorOnly) return null;
  const H = h.levels?.[k]?.H ?? h.H, A = areaOf(net) / 1e6, edges = edgesOf(net), perim = edges.reduce((s, e) => s + e.L, 0) / 1000;
  const wallArea = Math.max(0, (perim * H) / 1000 - around.area), shw = pieces.find((p) => p.kind === 'shower'), tub = pieces.find((p) => p.kind === 'tub');
  const wet = all || floorOnly, tiled = f.floor === 'tiles', slab = !k && h.foundation?.kind !== 'crawl';
  // Säker Vatten 2026:1 B4.2.2: a washing machine stands in a room with a watertight floor and a floor drain
  if (pieces.some((p) => p.kind === 'washer') && !tiled) b.message('warning', `Room ${name}: a washing machine on a floor finish "${f.floor}" – Säker Vatten 2026:1 B4.2.2 puts it in a room with a watertight floor and a floor drain (in a kitchen only on a tested drip tray with a leak sensor).`, 'wet.washer');
  if (wet && !tiled) b.message('warning', `Room ${name}: the floor finish is "${f.floor}" – GVK 8.1.1 asks for a membrane on the whole floor of a ${type.replace('_', ' and ')} (an approved wet room vinyl is one); the app counts the membrane and the fall only under tiles.`, 'wet.floor');
  // tiles on the walls: every wall, or the walls of the shower and the bathtub to the ceiling
  const touching = (p) => (p ? edges.reduce((s, e) => s + boxOnEdge(p.box, e), 0) : 0), showerWalls = ((touching(shw) + touching(tub)) * H) / 1e6;
  const tilesWall = f.wall === 'tiles' ? wallArea : f.wall === 'shower' ? Math.min(wallArea, showerWalls) : 0;
  const tilesFloor = tiled ? A : f.floor === 'entry' ? around.doors.filter((d) => d.exterior).reduce((s, d) => s + entryZone(net, d, W.entry_zone_mm), 0) : 0;
  if (all && f.wall === 'paint' && shw) b.message('warning', `Room ${name}: painted walls in the shower – the walls of the shower place need a membrane under tiles or an approved wet room vinyl (GVK 4.1, 8.1.1); a painted system (Måleribranschens Våtrumskontroll) is for wet zone 2.`, 'wet.wall');
  const up = (W.upstand_mm?.[f.wall === 'tiles' ? 'tiles' : 'paint'] ?? 130) / 1000;
  const membraneWall = !wet || !tiled ? 0 : all ? wallArea : perim * up, membrane = !wet || !tiled ? 0 : A + membraneWall;
  const drainAt = (h.services?.points ?? []).filter((p) => p.storey === k && p.id.startsWith(`drain:${room.id}:floor-drain`)).map((p) => p.at);
  const falls = wet && tiled && drainAt.length ? fallOf(h, W, { name, net, shw, drain: drainAt[0], doors: around.doors, laundry: !shw && !tub, linear: shw && showerOf(room).drain === 'linear' }) : null;
  const sg = areaSign(net) > 0 ? 1 : -1, corners = net.length, reflex = net.filter((p, i) => { const a = net[(i + net.length - 1) % net.length], c = net[(i + 1) % net.length]; return sg * ((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) < 0; }).length;
  return {
    id: room.id, storey: k, name, type, room, pieces, net, floor: f.floor, wall: f.wall, A, perim, H, all, tilesFloor, tilesWall, membrane, membraneWall, liquid: membrane > 0 && slab, slab,
    board: (W.board_rooms ?? []).includes(type) ? wallArea : 0, corners, reflex, falls, drainAt: drainAt[0] ?? null,
    compound: falls && !slab ? (A * (W.timber_compound_mm + falls.far / 2)) / 1000 : 0, shower: shw && hasShower(room) ? showerOf(room) : null,
  };
}
const areaSign = (poly) => poly.reduce((t, p, i) => { const q = poly[(i + 1) % poly.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
/** Length (mm) of the side of a box that lies on an edge of the room. */
function boxOnEdge(box, e) {
  const k = Math.abs(e.u[0]) > 0.99 ? 0 : Math.abs(e.u[1]) > 0.99 ? 1 : -1; if (k < 0) return 0;
  const c = e.a[1 - k], lo = Math.min(e.a[k], e.b[k]), hi = Math.max(e.a[k], e.b[k]);
  if (Math.abs(box[1 - k] - c) > 30 && Math.abs(box[3 - k] - c) > 30) return 0;
  return Math.max(0, Math.min(hi, box[2 + k]) - Math.max(lo, box[k]));
}

/**
 * The fall to the drain (mm/m and the rise in mm): the shower at the design fall of GVK 6.4.4, the rest of the room at
 * its design fall; the membrane at the door at least 20 mm above the flange (GVK 6.4.3). A laundry falls over its whole floor.
 */
export function fallOf(h, W, { name, net, shw, drain, doors, laundry, linear }) {
  const { b } = h, F = W.fall, zone = shw?.box ?? [drain[0], drain[1], drain[0], drain[1]];
  const depth = shw ? (shw.dir[0] ? zone[2] - zone[0] : zone[3] - zone[1]) : 0, inShower = shw && linear ? depth - W.linear_drain.from_wall_mm : shw ? Math.max(...[[zone[0], zone[1]], [zone[2], zone[1]], [zone[2], zone[3]], [zone[0], zone[3]]].map((p) => near(p, drain))) : 0;
  const rest = Math.max(0, ...net.map((p) => toBox(p, zone)));
  let fallRest = F.design_rest, fallShower = shw ? F.design_shower : null;
  const d0 = doors.filter((d) => !d.exterior).sort((p, q) => toBox(p.at, zone) - toBox(q.at, zone))[0];
  const door = d0 ? toBox(d0.at, zone) : null;
  if (!laundry && d0) {
    // towards the door: from the drain to the edge of the shower at its fall, then the rest of the floor at its fall
    const edge = [Math.max(zone[0], Math.min(d0.at[0], zone[2])), Math.max(zone[1], Math.min(d0.at[1], zone[3]))], s = shw ? near(drain, edge) / 1000 : 0, d = door / 1000;
    const riseAt = (fs, fr) => (fs ?? 0) * s + fr * d, R = W.door_rise_mm, before = riseAt(fallShower, fallRest);
    if (before < R) {
      fallRest = Math.min(F.rest[1], Math.ceil(((R - (fallShower ?? 0) * s) / Math.max(d, 1e-3)) * 2) / 2);
      if (shw && riseAt(fallShower, fallRest) < R && s > 0) fallShower = Math.min(F.shower[1], Math.ceil((R - fallRest * d) / s));
      if (riseAt(fallShower, fallRest) >= R - 0.01) b.message('info', `Room ${name}: at the design falls the membrane at the door lies only ${before.toFixed(0)} mm above the drain; GVK 6.4.3 asks at least ${R} mm – the floor falls ${fallShower ? `${fallShower} mm/m in the shower and ` : ''}${fallRest} mm/m on the rest (GVK: ${F.shower[0]}–${F.shower[1]} and ${F.rest[0]}–${F.rest[1]}).`, 'wet.fall');
      else b.message('warning', `Room ${name}: the door is too near the drain – even at the steepest falls GVK 6.4.3 allows (${F.shower[1]} mm/m in the shower, ${F.rest[1]} on the rest) the membrane at the door lies ${riseAt(fallShower, fallRest).toFixed(0)} mm above the drain, less than ${R} mm. Move the door or the shower, or a threshold.`, 'wet.fall');
    }
  }
  // the drain at least 200 mm from the membrane on the wall, from its outer flange (a linear drain is made for the wall)
  if (!linear) {
    const toWall = Math.min(...edgesOf(net).map((e) => { const t = Math.max(0, Math.min(e.L, (drain[0] - e.a[0]) * e.u[0] + (drain[1] - e.a[1]) * e.u[1])); return near(drain, [e.a[0] + e.u[0] * t, e.a[1] + e.u[1] * t]); })) - W.drain_flange_mm;
    if (toWall < W.drain_to_wall_mm - 1) b.message('warning', `Room ${name}: the floor drain lies ${Math.max(0, Math.round(toWall))} mm from the wall, measured from its outer flange – at least ${W.drain_to_wall_mm} mm (GVK 6.2.2, Säker Vatten 2026:1 B4.4.5.1) unless the drain is approved for a place at the wall. Move it in the plan.`, 'wet.drainWall');
  }
  const showerRise = ((fallShower ?? 0) * inShower) / 1000, far = showerRise + (fallRest * rest) / 1000;
  return { shower: fallShower, rest: fallRest, rise: Math.round(showerRise + (fallRest * (door ?? rest)) / 1000), far: Math.round(far), linear: !!linear };
}

/** The wet room board in place of the plasterboard on the walls of the bathrooms (the same area). */
function board(h, W, area) {
  if (!(area > 0.005)) return;
  const { b } = h, g = b.quantities.get('gypsum_13');
  b.quantity(W.board, area, 'on the walls of the bathrooms, in place of the plasterboard (GVK 5.4)');
  if (g) { g.amount = Math.max(0, g.amount - area); g.notes.add('less the walls of the bathrooms (wet room board)'); }
}

/** The membrane system: foil glued on the boards and timber floors, rolled on on a slab; primer, joint strip, corners, collars. */
function membrane(h, W, list) {
  const { b } = h, M = W.membrane, rs = list.filter((x) => x.membrane > 0); if (!rs.length) return;
  const foil = rs.reduce((s, x) => s + x.membraneWall + (x.liquid ? 0 : x.A), 0), liquid = rs.reduce((s, x) => s + (x.liquid ? x.A : 0), 0);
  b.quantity(M.primer, foil + liquid, 'on the boards and the floor before the membrane');
  if (foil > 0) { b.quantity(M.foil, foil, 'tätskiktsfolie on the wet room boards and timber floors (GVK 8.4.2: no liquid membrane on boards in the shower and wet zone 1)'); b.quantity(M.adhesive, foil, 'glues the foil'); }
  if (liquid > 0) b.quantity(M.liquid, liquid, 'rolled on the slab floor in two coats');
  const tape = rs.reduce((s, x) => s + x.perim + (x.all ? (x.corners * x.H) / 1000 : 0) + (x.liquid ? 0 : x.A) / (M.foil_width_mm / 1000) + x.membraneWall / (M.foil_width_mm / 1000), 0);
  b.quantity(M.tape, tape, 'the joints of the foil, the corners and the joint between floor and wall');
  const inner = rs.reduce((s, x) => s + x.corners - x.reflex, 0), outer = rs.reduce((s, x) => s + x.reflex, 0);
  b.item('membrane_inner_corner', inner, 'one in every inner corner of the floor');
  if (outer) b.item('membrane_outer_corner', outer, 'one on every outer corner of the floor');
  const C = W.collars, pipes = rs.filter((x) => x.all).reduce((s, x) => s + x.pieces.reduce((t, p) => t + (C[p.kind] ?? 0), 0), 0), wcs = rs.reduce((s, x) => s + x.pieces.filter((p) => p.kind === 'wc').length, 0);
  if (pipes) b.item('membrane_collar_pipe', pipes, 'one per pipe through the membrane on the walls: the tap water and the 50 mm drains');
  if (wcs) b.item('membrane_collar_wc', wcs, 'the WC outlet through the floor membrane');
  const round = rs.reduce((s, x) => s + (x.drainAt && !x.falls?.linear ? 1 : 0), 0);
  if (round) b.item('membrane_drain_collar', round, 'connects the membrane to the clamping ring of the floor drain (GVK 9.1)');
}

/** The shower: the fall build-up and floor heating, the linear drain between the joists, the screen, the heat recovery. */
function shower(h, L, W, x) {
  const { b } = h, k = x.storey, s = x.shower, heat = (h.heating ?? []).find((q) => q.storey === k), hr = heat?.rooms?.find((q) => q.id === x.id);
  if (x.falls) {
    const how = x.slab ? `the slab is cast about ${x.falls.far} mm lower in the room, with the fall to the drain${hr ? ' over the heating pipes under the mesh' : ''}` : `${W.timber_compound_mm} to ${W.timber_compound_mm + x.falls.far} mm of fall mortar on the 22 mm chipboard`;
    b.infoLine(`Wet room ${x.name}`, `fall ${x.falls.shower ? `${x.falls.shower} mm/m in the shower, ` : ''}${x.falls.rest} mm/m on the rest${x.falls.linear ? ', one way to the linear drain' : ''} (GVK 6.4.3); ${how}`);
    if (hr && heat.type === 'timber') {
      b.message('info', `Room ${x.name}: floor heating on a timber floor – it lies under the membrane in the levelling compound; on not before 28 days after the tiles, at most 3 °C a day up (GVK 5.3).`, 'wet.heating');
      if (hr.surface > 27.05) b.message('warning', `Room ${x.name}: the floor heating needs a floor surface of ${hr.surface.toFixed(1)} °C; GVK 5.3 allows at most 27 °C in a wet room on a timber floor – a towel radiator or radiator for the rest of the heat.`, 'wet.heatingSurface');
    }
  }
  const shw = x.pieces.find((p) => p.kind === 'shower');
  if (!s || !shw) return;
  if (s.drain === 'linear') linearBetweenJoists(h, W, x, shw);
  if (s.screen !== 'none') b.item(s.screen === 'fixed' ? 'shower_screen_fixed' : 'shower_door', 1, `the shower of ${x.name}; fixed in the plywood or a noggin behind the tiles, every hole sealed`);
  if (s.screen === 'fixed') accessible(h, L, W, x, shw);
  if (s.screen === 'door') b.message('info', `Room ${x.name}: a shower door that swings out and folds flat against the wall keeps the shower in the free floor of the bathroom (practice after Boverket's guidance to the former BBR 3:146; BFS 2024:12 gives no figure).`, 'wet.screen');
  if (s.recovery) recovery(h, L, x);
}

/** A linear drain on a timber floor lies between two joists, on noggins on all four sides (Säker Vatten B4.4.5.2). */
function linearBetweenJoists(h, W, x, shw) {
  const J = joistsUnder(h, x.storey); if (!J?.length) return;
  const D = W.linear_drain, [dx, dy] = shw.dir, c = [(shw.box[0] + shw.box[2]) / 2, (shw.box[1] + shw.box[3]) / 2], d = dx ? shw.box[2] - shw.box[0] : shw.box[3] - shw.box[1];
  const m = x.drainAt ?? [c[0] + dx * (D.from_wall_mm - d / 2), c[1] + dy * (D.from_wall_mm - d / 2)], along = [-dy, dx], a = D.length_mm / 2, w = D.width_mm / 2;
  const box = [m[0] - Math.abs(along[0]) * a - Math.abs(dx) * w, m[1] - Math.abs(along[1]) * a - Math.abs(dy) * w, m[0] + Math.abs(along[0]) * a + Math.abs(dx) * w, m[1] + Math.abs(along[1]) * a + Math.abs(dy) * w];
  const hits = J.filter((j) => j[0] < box[2] && j[2] > box[0] && j[1] < box[3] && j[3] > box[1]); if (!hits.length) return;
  const j = hits[0], joistsAlongX = j[2] - j[0] > j[3] - j[1], drainAlongX = Math.abs(along[0]) > 0.5, where = x.storey ? 'the floor between the storeys' : 'the floor over the crawl space';
  if (joistsAlongX !== drainAlongX) h.b.message('warning', `Room ${x.name}: the linear drain (${D.length_mm} mm) runs along the wall of the shower, across the joists of ${where}, and does not fit in one bay – choose a round floor drain, or let the engineer trim the joists with a header.`, 'wet.linearJoist');
  else {
    const k = drainAlongX ? 1 : 0, gap = Math.min(...hits.map((q) => Math.min(Math.abs(q[2 + k] - box[k]), Math.abs(box[2 + k] - q[k])))) + 1;
    h.b.message('warning', `Room ${x.name}: a joist of ${where} lies under the linear drain – move the drain ${Math.round(gap)} mm across the joists in the plan so it lies in one bay, or choose a round floor drain. It rests on noggins on all four sides (Säker Vatten 2026:1 B4.4.5.2).`, 'wet.linearJoist');
  }
}

/** A fixed screen takes the shower out of the free floor of 1.7 × 1.9 m of the accessible bathroom (BFS 2024:12 2 kap. 9 §). */
function accessible(h, L, W, x, shw) {
  const R = h.rules.framing.house.rooms ?? {}, P = h.project;
  if (x.storey || P.settings?.holidayHome || h.existing?.length || !(R.hygiene_types ?? []).includes(x.type)) return;
  const net = x.net, [a, c] = R.bathroom_accessible_mm ?? [1700, 1900]; if (!net) return;
  const xs = net.map((p) => p[0]), ys = net.map((p) => p[1]), B = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], s = shw.box;
  const fits = (r) => { const d = [r[2] - r[0], r[3] - r[1]].sort((p, q) => p - q); return d[0] >= a && d[1] >= c; };
  if (!fits(B)) return;      // rooms.js already speaks of the size
  const parts = [[s[2], B[1], B[2], B[3]], [B[0], B[1], s[0], B[3]], [B[0], s[3], B[2], B[3]], [B[0], B[1], B[2], s[1]]];
  if (!parts.some(fits)) h.b.message('warning', `Room ${x.name}: the fixed shower screen takes the shower out of the free floor – ${a / 1000} × ${c / 1000} m no longer fits beside it (BFS 2024:12 2 kap. 9 §, Boverket's figure). A door that swings out and folds against the wall, or no screen, keeps it.`, 'wet.screenAccess');
}

/** Drain water heat recovery: horizontal under the shower on the ground storey, vertical in the drain down through the storey below. */
function recovery(h, L, x) {
  const { b } = h, T = h.rules.services.shower_heat, up = x.storey > 0;
  b.item(T.items[up ? 'vertical' : 'horizontal'], 1, `the shower of ${x.name}: ${up ? 'in its drain down through the storey below' : 'under the shower floor'}`);
  if (up && !(L.services?.shafts ?? []).some((q) => q.storey === x.storey - 1)) b.message('warning', `Room ${x.name}: the vertical heat exchanger hangs in the drain under the shower, about 1.5 m down through the storey below – there is no pipe shaft there: box it in (rörschakt) or choose no heat recovery.`, 'wet.recoveryShaft');
  if (!up) b.message('info', `Room ${x.name}: the horizontal heat exchanger lies under the shower floor – in a slab in a recess under the shower, on a timber floor between the joists. SBUF 13571 tested it under a raised shower floor, which takes away the level access: keep the shower floor level (BFS 2024:12).`, 'wet.recovery');
}
