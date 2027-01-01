// The plan as a home (docs/rooms.md): checks of the rooms the user drew, not of the structure. A bedroom
// big and wide enough for a bed with room beside it, daylight where people stay, a door to the rooms that need one,
// the stair in the hall rather than in a living room, and a room for the heat pump. On the entrance storey of a home
// the circulation and the accessibility of BFS 2024:12: halls wide enough to turn a wheelchair, doors with a free
// passage of 0.76 m and a bathroom of the accessible size (`accessChecks`). Under a sloping ceiling only the
// floor where the ceiling is at least `usable_height_mm` counts (the way Swedish practice measures a room under a
// roof). The values are practice and named rules (rules/framing.yaml house.rooms); everything is a warning: the
// user decides, the app says what it checked.
import { hasBath, hasKitchen } from '../../core/furnish.js';
import { polygonArea } from '../../core/geometry.js';
import { insidePoly } from '../../core/furnishplan.js';

/** The axis-aligned box of a polygon [x0, y0, x1, y1]. */
const box = (poly) => [Math.min(...poly.map((p) => p[0])), Math.min(...poly.map((p) => p[1])), Math.max(...poly.map((p) => p[0])), Math.max(...poly.map((p) => p[1]))];
const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) r = !r; } return r; };
/** Distance from p to the boundary of a polygon. */
function toEdge(p, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2;
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / L2)) : 0;
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * ab[0], p[1] - a[1] - t * ab[1]));
  }
  return d;
}
/** The inner face of a wall: how far its finished face lies from its line on the room side (mm). */
const face = (w) => Math.max(0, ...w.layers.map((l) => l.q));

/**
 * The free floor of a rectangular room: its box less the walls on its sides and, under a sloping ceiling, less the
 * floor where the ceiling is lower than usable_height_mm. [x0, y0, x1, y1] or null when the room is not a rectangle.
 */
export function freeFloor(lv, poly, band) {
  const [x0, y0, x1, y1] = box(poly);
  if (polygonArea(poly) < 0.95 * (x1 - x0) * (y1 - y0)) return null;
  const on = (axis, c, lo, hi) => lv.walls.filter((w) => {
    const along = axis === 'x' ? Math.abs(w.u[0]) > 0.99 : Math.abs(w.u[1]) > 0.99, k = axis === 'x' ? 1 : 0, m = 1 - k;
    if (!along || Math.abs(w.a[k] - c) > 50) return false;
    const a = Math.min(w.a[m], w.a[m] + w.u[m] * w.len), b = Math.max(w.a[m], w.a[m] + w.u[m] * w.len);
    return Math.min(b, hi) - Math.max(a, lo) > 300;
  }).reduce((t, w) => Math.max(t, face(w)), 0);
  let r = [x0 + on('y', x0, y0, y1), y0 + on('x', y0, x0, x1), x1 - on('y', x1, y0, y1), y1 - on('x', y1, x0, x1)];
  if (band) r = band.axis === 'y' ? [r[0], Math.max(r[1], band.lo), r[2], Math.min(r[3], band.hi)] : [Math.max(r[0], band.lo), r[1], Math.min(r[2], band.hi), r[3]];
  return r[2] > r[0] && r[3] > r[1] ? r : [r[0], r[1], r[0], r[1]];
}

/** Whether a rectangle dx × dy fits in a room of any shape, clear of the finished faces of every wall (knee walls too). */
function takes(lv, poly, dx, dy) {
  const [x0, y0, x1, y1] = box(poly), step = 25;
  const blocks = lv.walls.map((w) => { const f = face(w), e = [w.a[0] + w.u[0] * w.len, w.a[1] + w.u[1] * w.len]; return [Math.min(w.a[0], e[0]) - f, Math.min(w.a[1], e[1]) - f, Math.max(w.a[0], e[0]) + f, Math.max(w.a[1], e[1]) + f]; });
  for (let x = x0; x + dx <= x1; x += step) for (let y = y0; y + dy <= y1; y += step) {
    if (blocks.some((q) => q[0] < x + dx && q[2] > x && q[1] < y + dy && q[3] > y)) continue;
    if ([[x + 1, y + 1], [x + dx - 1, y + 1], [x + dx - 1, y + dy - 1], [x + 1, y + dy - 1]].every((c) => inside(c, poly))) return true;
  }
  return false;
}

/**
 * The band of a storey under a sloping roof where the ceiling is at least `usable` above the floor: inside the knee
 * walls (the eaves walls of the storey) by (usable − knee) / tan(pitch). null for a storey with full-height walls.
 */
export function usableBand(lv, roof, usable) {
  if (!lv.knee) return null;
  const axis = (roof.ridge ?? 'x') === 'x' ? 'y' : 'x', k = axis === 'y' ? 1 : 0;
  const eaves = lv.walls.filter((w) => (w.knee || w.exterior) && !w.dormerFront && Math.abs(w.u[1 - k]) > 0.99);
  if (eaves.length < 2) return null;
  const d = Math.max(0, usable - lv.H) / Math.tan((roof.pitch * Math.PI) / 180);
  const cs = eaves.map((w) => w.a[k]), lo = Math.min(...cs), hi = Math.max(...cs);
  const fLo = face(eaves.find((w) => w.a[k] === lo)), fHi = face(eaves.find((w) => w.a[k] === hi));
  return { axis, lo: lo + fLo + d, hi: hi - fHi - d };
}

/**
 * The floor under the dormers of a storey, where a person can stand: from the upper header of the dormer (its roof
 * meets the roof there) to its front wall, between the cheeks. Boxes [x0, y0, x1, y1] in plan.
 */
export function dormerFloors(lv, roof) {
  const ridgeX = (roof.ridge ?? 'x') === 'x';
  return (lv.dormers ?? []).filter((d) => d.calc).map((d) => {
    const c0 = d.cF - d.sd * d.extDepth, c1 = d.calc.G.cOf(d.calc.G.xh0), c = [Math.min(c0, c1), Math.max(c0, c1)], a = [d.aL + 35, d.aR - 35];
    return ridgeX ? [a[0], c[0], a[1], c[1]] : [c[0], a[0], c[1], a[1]];
  });
}

/** Where an opening of the storey lies in plan (its centre on the wall line). */
function openingAt(lv, o) {
  const w = lv.walls.find((x) => x.id === o.wall);
  if (!w) return null;
  const u = w.len / 2 + Number(o.centre ?? 0);
  return { p: [w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u], w };
}

/**
 * The largest circle that fits on the free floor of a room (its diameter, mm): the short side of the free floor of a
 * rectangle, else sampled on a 50 mm grid inside the polygon less the deepest wall face of the storey.
 */
function freeCircle(lv, poly, band) {
  const f = freeFloor(lv, poly, band);
  if (f) return Math.min(f[2] - f[0], f[3] - f[1]);
  const [x0, y0, x1, y1] = box(poly), step = 50;
  // the thickest finished wall along the edges of this room, not of the whole house
  const along = (x) => poly.some((a, i) => { const q = poly[(i + 1) % poly.length], d = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1; return Math.abs((x.u[0] * (q[1] - a[1]) - x.u[1] * (q[0] - a[0])) / d) < 0.01 && Math.abs((a[0] - x.a[0]) * x.u[1] - (a[1] - x.a[1]) * x.u[0]) < 50; });
  const near = lv.walls.filter(along), fc = Math.max(0, ...(near.length ? near : lv.walls).map(face));
  let r = 0;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) {
    const p = [x, y];
    if (band && (band.axis === 'y' ? y < band.lo || y > band.hi : x < band.lo || x > band.hi)) continue;
    if (inside(p, poly)) r = Math.max(r, toEdge(p, poly) - fc);
  }
  return 2 * r;
}

/**
 * The narrowest leg of a room that is not a rectangle (an L or a T hall): the floor (inside the finished faces) that no
 * square of `w` mm fitting in the room covers, on a grid of 100 mm; the m² of it, 0 where every part is that wide.
 */
function narrowPart(lv, poly, w) {
  const [x0, y0, x1, y1] = box(poly), g = 100, nx = Math.ceil((x1 - x0) / g), ny = Math.ceil((y1 - y0) / g), n = Math.round(w / g);
  // each edge of the room with the finished face of the wall along it
  const edges = poly.map((a, i) => { const q = poly[(i + 1) % poly.length], d = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, u = [(q[0] - a[0]) / d, (q[1] - a[1]) / d];
    const wl = lv.walls.find((x) => Math.abs(x.u[0] * u[1] - x.u[1] * u[0]) < 0.01 && Math.abs((a[0] - x.a[0]) * x.u[1] - (a[1] - x.a[1]) * x.u[0]) < 50);
    return { a, q, f: wl ? face(wl) : 0 }; });
  const clear = (p) => edges.every(({ a, q, f }) => toEdge(p, [a, q]) >= f + g / 2 - 1);
  const ok = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => { const p = [x0 + (i + 0.5) * g, y0 + (j + 0.5) * g]; return inside(p, poly) && clear(p); }));
  const floor = ok.map((c) => c.map((x) => x && 1)), covered = ok.map((c) => c.map(() => false));
  for (let i = 0; i + n <= nx; i++) for (let j = 0; j + n <= ny; j++) {
    let fits = true; for (let a = i; a < i + n && fits; a++) for (let c = j; c < j + n; c++) if (!ok[a][c]) { fits = false; break; }
    if (fits) for (let a = i; a < i + n; a++) for (let c = j; c < j + n; c++) covered[a][c] = true;
  }
  let left = 0; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (floor[i][j] && !covered[i][j]) left++;
  return (left * g * g) / 1e6;
}

/**
 * Circulation and accessibility of the entrance storey of a home (rules house.rooms, BFS 2024:12): a hall at least
 * hall_min_width_mm wide (every storey, practice) with room for the turning circle on the entrance storey, a door
 * with a free passage of door_free_passage_mm into every room of the entrance storey, and an accessible bathroom
 * (bathroom_accessible_mm of free floor) on it. Warnings only.
 */
function accessChecks(h, R, perLevel) {
  const { b, project } = h, home = perLevel.some(({ rooms }) => rooms.some((r) => (R.dwelling_types ?? []).includes(r.type)));
  if (!home || project.settings?.holidayHome || project.heated === false || h.existing?.length || !R.door_free_passage_mm) return;
  const law = 'BFS 2024:12', fritid = ' (not for a holiday home, fritidshus, PBL 8 kap. 6 §: set it under House)';
  // the entrance storey: the ground storey, or the one above where only it has an exterior door (a house on a slope
  // entered upstairs, suterräng); it comes first, and the checks of the entrance storey are made there
  const door = (l) => l.opens.some((o) => o.kind === 'door' && o.at.w.exterior !== false && o.product !== 'garage_door'), E = !door(perLevel[0]) ? perLevel.findIndex(door) : 0;
  const levels = E > 0 ? [perLevel[E], ...perLevel.filter((_, i) => i !== E)] : perLevel;
  if (E > 0) b.message('info', `Rooms: the ground storey has no entrance door, the upper storey has: it is taken as the entrance storey (entréplan) for the checks of BFS 2024:12 2 kap. 12 §.`, 'rooms.entranceStorey');
  levels.forEach(({ lv, rooms, opens, band, storey }, k) => {
    for (const r of rooms.filter((x) => (R.hall_types ?? []).includes(x.type))) {
      const name = `${r.name ?? r.id}${storey}`, f = freeFloor(lv, r.poly, band), d = freeCircle(lv, r.poly, band);
      const w = f ? Math.min(f[2] - f[0], f[3] - f[1]) : null;
      // a hall that is not a rectangle: the part of it narrower than the hall width (small niches are let pass)
      const narrow = !f && !band ? narrowPart(lv, r.poly, R.hall_min_width_mm) : 0;
      if (narrow > (R.hall_niche_m2 ?? 0.3)) b.message('warning', `Room ${name}: about ${narrow.toFixed(1)} m² of the hall is narrower than ${R.hall_min_width_mm} mm inside the walls (a leg of the L or a passage) – practice after SS 91 42 21 is at least ${R.hall_min_width_mm} mm, to pass with a pram, a walker or furniture.`, 'rooms.hallWidth');
      else if (w != null && w < R.hall_min_width_mm) b.message('warning', `Room ${name}: the hall is ${Math.round(w)} mm wide inside the walls – practice after SS 91 42 21 is at least ${R.hall_min_width_mm} mm, to pass with a pram, a walker or furniture.`, 'rooms.hallWidth');
      else if (!k && d < R.turning_circle_mm) b.message('warning', `Room ${name}: no free circle of Ø ${R.turning_circle_mm} mm in the hall of the entrance storey (largest ${Math.round(d)} mm) – ${law} 1 kap. 6 § sets it as the turning space of a wheelchair in a dwelling${fritid}.`, 'rooms.turning');
    }
    if (k) return;
    // doors on the entrance storey: every room reached through a door needs one with the free passage
    const passage = (o) => o.width - (R.door_frame_loss_mm ?? 0);
    handleSide(b, R, rooms, opens, storey);
    doorFronts(b, R, lv, rooms, opens, storey, fritid);
    helpBed(b, R, levels, fritid);
    for (const r of rooms.filter((x) => !(R.access_exempt_types ?? []).includes(x.type))) {
      const doors = opens.filter((o) => o.kind === 'door' && toEdge(o.at.p, r.poly) < R.edge_tolerance_mm && o.at.w.exterior === false);
      if (doors.length && !doors.some((o) => passage(o) >= R.door_free_passage_mm)) {
        const o = doors.reduce((a, c) => (c.width > a.width ? c : a));
        b.message('warning', `Room ${r.name ?? r.id}${storey}: the widest door into it (${o.id}, ${o.width} mm opening) gives about ${Math.round(passage(o))} mm of free passage – ${law} 1 kap. 6 § asks ${R.door_free_passage_mm} mm on the entrance storey of a dwelling (a 9M door, opening ± ${R.door_free_passage_mm + R.door_frame_loss_mm} mm)${fritid}.`, 'rooms.doorWidth');
      }
    }
    // the entrance door: one exterior door of the entrance storey with entrance_free_passage_mm (former BBR guidance, practice)
    const outer = [...new Map(opens.filter((o) => o.kind === 'door' && o.at.w.exterior !== false).map((o) => [o.id, o])).values()];
    if (R.entrance_free_passage_mm && outer.length && !outer.some((o) => passage(o) >= R.entrance_free_passage_mm)) {
      const o = outer.reduce((a, c) => (c.width > a.width ? c : a));
      b.message('warning', `Entrance door ${o.id}${storey}: ${o.width} mm opening gives about ${Math.round(passage(o))} mm of free passage – Boverket's guidance to the former BBR asked ${R.entrance_free_passage_mm} mm at the entrance door of a dwelling (practice now; BFS 2024:12 1 kap. 6 § asks ${R.door_free_passage_mm} mm): a door of ${R.entrance_free_passage_mm + (R.door_frame_loss_mm ?? 0)} mm or more.`, 'rooms.entranceWidth');
    }
    // the accessible bathroom on the entrance storey (2 kap. 9 and 12 §§)
    const [a, c] = R.bathroom_accessible_mm ?? [1700, 1900], baths = rooms.filter((x) => (R.hygiene_types ?? []).includes(x.type));
    const where = perLevel.length > 1 ? ' on the entrance storey' : '';
    // a WC room of the accessible size can be that room when a shower fits in it (personal hygiene is washing too)
    const wcs = rooms.filter((x) => (R.wc_types ?? []).includes(x.type)).map((r) => { const f = freeFloor(lv, r.poly, band); return { r, s: f ? [f[2] - f[0], f[3] - f[1]].sort((x, y) => x - y) : null }; }).filter(({ s }) => s && s[0] >= a && s[1] >= c);
    if (!baths.length && wcs.length) { b.message('info', `Room ${wcs[0].r.name ?? wcs[0].r.id}${storey}: a WC of the accessible size (${a / 1000} × ${c / 1000} m of free floor or more) is taken as the room for personal hygiene${where} (${law} 2 kap. 9 and 12 §§) – it has to take a shower as well: keep a floor drain and the place for it, or make it a bathroom${fritid}.`, 'rooms.bathroomEntrance'); return; }
    if (!baths.length) { b.message('warning', `Rooms: no bathroom${where} – ${law} 2 kap. 9 and 12 §§ ask for at least one accessible room for personal hygiene (WC and shower)${where}${fritid}.`, 'rooms.bathroomEntrance'); return; }
    const sizes = baths.map((r) => { const f = freeFloor(lv, r.poly, band); return { r, s: f ? [f[2] - f[0], f[3] - f[1]].sort((x, y) => x - y) : null }; });
    if (sizes.some(({ s }) => !s || (s[0] >= a && s[1] >= c))) return;
    const best = sizes.reduce((m, x) => (x.s[0] * x.s[1] > m.s[0] * m.s[1] ? x : m));
    b.message('warning', `Room ${best.r.name ?? best.r.id}${storey}: ${Math.round(best.s[0])} × ${Math.round(best.s[1])} mm inside the walls – the smallest accessible bathroom is about ${a / 1000} × ${c / 1000} m of free floor (Boverket after SS 91 42 21; ${law} 2 kap. 9 §: one accessible room for personal hygiene${where}, room to turn Ø ${R.turning_circle_mm} mm)${fritid}.`, 'rooms.bathroomSize');
  });
}

/** The checks of the rooms on every storey (h.levels); messages only. */
export function roomChecks(h) {
  const { b, rules, project } = h, R = rules.framing.house.rooms, B = project.building, roof = B.roof ?? {};
  if (!R) return;
  const all = [], perLevel = [];
  h.levels.forEach((lv, k) => {
    const rooms = (k ? lv.rooms : B.rooms) ?? [], band = usableBand(lv, roof, R.usable_height_mm);
    const opens = (k ? lv.openingList : B.openings ?? []).map((o) => ({ ...o, at: openingAt(lv, o) })).filter((o) => o.at);
    const storey = h.levels.length > 1 ? (k ? ' (upper storey)' : ' (ground storey)') : '';
    perLevel.push({ lv, k, band, storey, opens, rooms: rooms.filter((x) => x.poly?.length >= 3) });
    for (const r of rooms.filter((x) => x.poly?.length >= 3)) {
      all.push(r);
      const name = `${r.name ?? r.id}${storey}`, near = (o) => toEdge(o.at.p, r.poly) < R.edge_tolerance_mm;
      if (r.type === 'bedroom') {
        const f = freeFloor(lv, r.poly, band);
        if (f) {
          // the floor under a dormer counts too, as far as it lies outside the band with headroom
          const extra = dormerFloors(lv, roof).map((d) => { const q = box(r.poly), c = [Math.max(d[0], q[0]), Math.max(d[1], q[1]), Math.min(d[2], q[2]), Math.min(d[3], q[3])], i = band?.axis === 'x' ? 0 : 1; return c[2] > c[0] && c[3] > c[1] ? (c[3 - i] - c[1 - i]) * Math.max(0, c[2 + i] - Math.max(c[i], band.hi), Math.min(c[2 + i], band.lo) - c[i]) : 0; }).reduce((t, x) => t + x, 0);
          const dx = f[2] - f[0], dy = f[3] - f[1], A = (dx * dy + extra) / 1e6, wmin = Math.min(dx, dy);
          const under = band ? ` with at least ${R.usable_height_mm} mm to the sloping ceiling` : '';
          if (A < R.bedroom_min_m2) b.message('warning', `Room ${name}: ${A.toFixed(1)} m² of free floor${under} – a bedroom for one bed needs about ${R.bedroom_min_m2} m² (${R.source_short}).`, 'rooms.size');
          if (wmin < R.bedroom_min_width_mm) b.message('warning', `Room ${name}: ${Math.round(wmin)} mm wide inside the walls${under} – a bed with room to walk beside it needs at least ${R.bedroom_min_width_mm} mm (${R.source_short}); move a wall or join it with the room beside it.`, 'rooms.width');
        }
      }
      if ((R.aspect_types ?? []).includes(r.type)) {
        const f = freeFloor(lv, r.poly, band), [s, l] = f ? [f[2] - f[0], f[3] - f[1]].sort((p, q) => p - q) : [1, 1];
        if (l > R.max_aspect * s) b.message('warning', `Room ${name}: ${Math.round(l)} × ${Math.round(s)} mm is long and narrow – a room up to ${R.max_aspect} times as long as wide is easier to furnish (practice); move or add a wall.`, 'rooms.aspect');
      }
      if ((R.daylight_types ?? []).includes(r.type) && !opens.some((o) => near(o) && o.at.w.exterior !== false && (o.kind === 'window' || (o.kind === 'door' && o.width >= R.glazed_door_min_mm))) && !(lv.roofWindows ?? []).some((x) => insidePoly(x.P, r.poly)))
        b.message('warning', `Room ${name}: no window – a room where people stay more than for a moment needs daylight and a view out (BFS 2024:8 4 kap. 1–2 §§; the window per room is practice from the former BBR); add a window${k && lv.knee ? ' (in a gable or a dormer)' : ''}.`, 'rooms.daylight');
      if ((R.door_types ?? []).includes(r.type) && !opens.some((o) => near(o) && o.kind === 'door'))
        b.message('warning', `Room ${name}: no door in its walls – a ${r.type} needs a door to reach it and to close it.`, 'rooms.door');
    }
    // a bathroom on any storey: a place wide enough to stand at the shower, the WC and the basin, not a passage; under
    // a sloping ceiling where one can stand, a dormer counted in
    for (const r of rooms.filter((x) => x.poly?.length >= 3 && (R.hygiene_types ?? []).includes(x.type) && R.bathroom_min_width_mm)) {
      const clip = (q, p) => [Math.max(q[0], p[0]), Math.max(q[1], p[1]), Math.min(q[2], p[2]), Math.min(q[3], p[3])], f = freeFloor(lv, r.poly, band);
      if (!f) continue;
      const parts = [f, ...dormerFloors(lv, roof).map((d) => clip(d, box(r.poly)))].filter((q) => q[2] > q[0] && q[3] > q[1]).map((q) => [q[2] - q[0], q[3] - q[1]].sort((p, q2) => p - q2));
      const best = parts.reduce((m, q) => (q[0] > m[0] ? q : m), [0, 0]);
      if (best[0] < R.bathroom_min_width_mm || best[0] * best[1] < R.bathroom_min_m2 * 1e6)
        b.message('warning', `Room ${r.name ?? r.id}${storey}: ${Math.round(best[0])} × ${Math.round(best[1])} mm of floor${band ? ` with at least ${R.usable_height_mm} mm to the ceiling` : ''} – a bathroom with a shower, a WC and a basin needs at least ${R.bathroom_min_width_mm} mm of width and ${R.bathroom_min_m2} m² (${R.source_short}); move a wall${band ? ' towards the ridge or add a dormer over it' : ''}.`, 'rooms.bathroomWidth');
    }
    // the laundry: room for the washer, the dryer and a rack, and a door from the hall (practice)
    for (const r of rooms.filter((x) => x.poly?.length >= 3).filter((x) => (R.laundry_types ?? []).includes(x.type) && R.laundry_wall_mm)) {
      const name = `${r.name ?? r.id}${storey}`, f = freeFloor(lv, r.poly, band);
      if (f) {
        const [s0, s1] = [f[2] - f[0], f[3] - f[1]].sort((p, q) => p - q), [ba, bc] = R.bathroom_accessible_mm ?? [1700, 1900];
        const need = r.type === 'laundry' ? R.laundry_wall_mm * R.laundry_depth_mm : ba * bc + R.laundry_wall_mm * 600;
        if (s1 < R.laundry_wall_mm || s0 < R.laundry_depth_mm - (r.type === 'laundry' ? 0 : 600) || s0 * s1 < need)
          b.message('warning', `Room ${name}: ${Math.round(s0)} × ${Math.round(s1)} mm inside the walls – a laundry needs ${R.laundry_wall_mm} mm of wall for the washing machine, the dryer and a rack or bench, 600 deep with ${R.laundry_depth_mm - 600} free in front${r.type === 'laundry' ? '' : `, besides the ${ba / 1000} × ${bc / 1000} m of the bathroom`} (practice after SS 91 42 21).`, 'rooms.laundry');
      }
      const doors = opens.filter((o) => o.kind === 'door' && toEdge(o.at.p, r.poly) < R.edge_tolerance_mm), others = rooms.filter((x) => x !== r && x.poly?.length >= 3);
      const from = doors.flatMap((o) => others.filter((x) => toEdge(o.at.p, x.poly) < R.edge_tolerance_mm).map((x) => x.type));
      if (doors.length && from.length && !from.some((t) => (R.laundry_from_types ?? []).includes(t)))
        b.message('warning', `Room ${name}: its door opens into ${[...new Set(from)].join(' / ')} – practice reaches the laundry from the hall, so washing and the heat pump are not carried or serviced through a bedroom or the living room.`, 'rooms.laundryReach');
    }
    // the stair: in the hall or a landing, at both ends (practice: not through a living room or a bedroom)
    const st = k && h.floor?.stairs ? lv.src?.stairs : null;
    if (st) {
      const c = [(st.x0 + st.x1) / 2, (st.y0 + st.y1) / 2];
      for (const [list, where] of [[B.rooms ?? [], 'ground storey'], [rooms, 'upper storey']]) {
        const r = list.find((x) => x.poly?.length >= 3 && inside(c, x.poly));
        if (r && !(R.stairs_types ?? []).includes(r.type)) b.message('warning', `Stairs: on the ${where} the stair is in ${r.name ?? r.id} (${r.type}) – practice puts it in the hall or on a landing, so nobody walks through a living room or a bedroom to reach it; move the opening or draw the hall around it.`, 'rooms.stairs');
      }
    }
  });
  accessChecks(h, R, perLevel);
  // the main bedroom: a double bed to walk round on both sides in at least one bedroom of a house
  const beds = perLevel.flatMap(({ lv, rooms }) => rooms.filter((r) => r.type === 'bedroom').map((r) => ({ lv, r })));
  if (R.main_bed_mm && beds.length && !h.existing?.length && h.area / 1e6 >= R.main_bed_from_m2) {
    const across = R.main_bed_mm[0] + 2 * R.main_bed_side_mm, along = R.main_bed_mm[1] + R.main_bed_foot_mm;
    if (!beds.some(({ lv, r }) => takes(lv, r.poly, across, along) || takes(lv, r.poly, along, across)))
      b.message('warning', `Rooms: no bedroom takes a bed of ${R.main_bed_mm.join(' × ')} mm with ${R.main_bed_side_mm} mm to walk on both sides and ${R.main_bed_foot_mm} mm at the foot (${across} × ${along} mm free inside the walls). Make one bedroom larger (practice).`, 'rooms.mainBed');
  }
  // a heat pump needs its own place: a laundry or a technical room, not a cupboard in a living room (practice)
  const heat = project.site?.heating ?? '', needs = (R.heat_pump_heating ?? []).includes(heat);
  if (needs && project.heated !== false && !h.existing?.length && all.length && !all.some((r) => (R.heat_pump_types ?? []).includes(r.type)))
    b.message('warning', `Rooms: the heating (${heat.replace(/_/g, ' ')}) needs a place for the heat pump – a laundry or a technical room (tvätt/teknik) with a floor drain; none of the rooms is one (practice, the manufacturer's installation space).`, 'rooms.heatPump');
}

/** The wall the user chose for a kitchen has to have room for it. @param {any} h @param {any[][]} furniture per storey, core/furnishplan.js */
export function kitchenChecks(h, furniture) {
  for (const { room, pieces } of furniture.flat()) if (/tub|both/.test(room.bath ?? '') && hasBath(room) && !pieces.some((q) => q.kind === 'tub')) h.b.message('warning', `Room ${room.name ?? room.id}: a bathtub of 1500 × 700 mm with 0.7 m free floor in front of it does not fit there with the doors – choose a shower, or a larger room.`, 'room.bath');
  for (const { room, pieces } of furniture.flat()) if (room.bath === 'both' && hasBath(room) && pieces.some((q) => q.kind === 'tub') && !pieces.some((q) => q.kind === 'shower')) h.b.message('warning', `Room ${room.name ?? room.id}: the bathtub fits, a shower of 800 × 800 mm beside it does not – a larger room, or a shower over the bathtub.`, 'room.bath');
  for (const { room, pieces } of furniture.flat()) if (room.kitchen && hasKitchen(room) && !pieces.some((q) => q.kind === 'kitchen')) h.b.message('warning', `Room ${room.name ?? room.id}: a kitchen of 2.4 m with 1.1 m free floor in front of it does not fit against the ${room.kitchen} wall, clear of the doors; the plans show none – choose another wall.`, 'room.kitchen');
}

/**
 * Free floor beside the handle side of the interior doors of the entrance storey, on the side each opens towards
 * (the left of its wall, as drawn): a point door_handle_free_mm beyond the edge of the opening, 600 mm into the room,
 * still on the floor of that room. Practice, verify: an info.
 */
function handleSide(b, R, rooms, opens, storey) {
  const F = R.door_handle_free_mm; if (!F) return;
  const tight = [];
  for (const o of opens.filter((x) => x.kind === 'door' && x.at.w.exterior === false && x.product !== 'passage' && x.width < 1500)) {
    const { p, w } = o.at, f = o.opens === 'other' ? -1 : 1, n = [-w.u[1] * f, w.u[0] * f], s = o.hinge === 'right' ? -1 : 1, at = (a, c) => [p[0] + w.u[0] * a + n[0] * c, p[1] + w.u[1] * a + n[1] * c];
    const room = rooms.find((r) => insidePoly(at(0, 600), r.poly)), behind = rooms.find((r) => insidePoly(at(0, -600), r.poly));
    if (!room || [room, behind].some((r) => (R.access_exempt_types ?? []).includes(r?.type))) continue;   // a door to a storage room or the like
    if (!insidePoly(at(s * (o.width / 2 + F - 50), 600), room.poly)) tight.push(`${o.id} (${room.name ?? room.id})`);
  }
  if (tight.length) b.message('info', `Doors with less than ${F} mm of free floor beside the handle side, on the side they open towards: ${tight.join(', ')}${storey} – a wheelchair cannot get beside the leaf to pull it open; hinge the door on the other side, or move it along the wall (practice after SS 91 42 21, verify).`, 'rooms.handle');
}

/**
 * The floor on both sides of an accessible door of the entrance storey (BFS 2024:12 2 kap. 3 §: room to open and close
 * it from a wheelchair): at least the plan measure of the wheelchair of a dwelling (1 kap. 6 §, `wheelchair_mm`) has to
 * fit on the free floor in front of the opening, square to the door or along its wall over 700 mm of the opening,
 * clear of the finished faces of the walls. One such door per room is enough (Boverket's guidance: one door per room);
 * an exterior door is looked at from inside. A warning names the room and the side that is short.
 */
function doorFronts(b, R, lv, rooms, opens, storey, fritid) {
  const [cw, cl] = R.wheelchair_mm ?? []; if (!cw) return;
  const exempt = (r) => (R.access_exempt_types ?? []).includes(r?.type);
  const blocks = lv.walls.map((w) => { const f = face(w), e = [w.a[0] + w.u[0] * w.len, w.a[1] + w.u[1] * w.len]; return { w, q: [Math.min(w.a[0], e[0]) - f, Math.min(w.a[1], e[1]) - f, Math.max(w.a[0], e[0]) + f, Math.max(w.a[1], e[1]) + f] }; });
  /** Whether the box a0..a1 along the wall, c0..c1 off its line (towards side s) is free floor of room r. */
  const free = (o, s, r, a0, a1, c0, c1) => {
    const { p, w } = o.at, n = [-w.u[1] * s, w.u[0] * s], at = (a, c) => [p[0] + w.u[0] * a + n[0] * c, p[1] + w.u[1] * a + n[1] * c];
    const cs = [at(a0, c0), at(a1, c0), at(a1, c1), at(a0, c1)], q = box(cs), m = 1;
    if (blocks.some((x) => x.w !== w && x.q[0] < q[2] - m && x.q[2] > q[0] + m && x.q[1] < q[3] - m && x.q[3] > q[1] + m)) return false;
    const mid = [(a0 + a1) / 2, (c0 + c1) / 2];
    return [...cs, at(mid[0], c0), at(mid[0], c1), at(a0, mid[1]), at(a1, mid[1]), at(...mid)].every((c) => insidePoly(c, r.poly));
  };
  /**
   * Whether the wheelchair fits in front of door o on side s (room r there); on the side the leaf opens to, clear of
   * the quarter circle it sweeps (hinge at its jamb, the leaf as wide as the opening), so the leaf passes the chair.
   */
  const fits = (o, s, r) => {
    const f = Math.max(0, ...o.at.w.layers.map((l) => (s > 0 ? l.q : -l.p))) + 1, h = o.width / 2;
    const swings = o.at.w.exterior === false && s === (o.opens === 'other' ? -1 : 1), ah = o.hinge === 'right' ? h : -h, dir = -Math.sign(ah);
    const inLeaf = (a, c) => Math.sign(a - ah) !== -dir && Math.hypot(a - ah, c - f) < o.width - 1;
    const clear = (a0, a1, c0, c1) => !swings || ![0, 0.5, 1].some((x) => [0, 0.5, 1].some((y) => inLeaf(a0 + (a1 - a0) * x, c0 + (c1 - c0) * y)));
    for (let a = -h; a + cw <= h + 1; a += 50) if (clear(a, a + cw, f, f + cl) && free(o, s, r, a, a + cw, f, f + cl)) return true;            // square to the door
    const lap = Math.min(cw, o.width);
    for (let a = -h + lap - cl; a <= h - lap; a += 50) if (clear(a, a + cl, f, f + cw) && free(o, s, r, a, a + cl, f, f + cw)) return true;     // along its wall
    // past the swing: in front of the door beyond the open leaf, or along the wall past the handle jamb
    if (swings) for (let a = -h - cw / 2; a + cw <= h + cw / 2 + 1; a += 50) if (free(o, s, r, a, a + cw, f + o.width, f + o.width + cl)) return true;
    if (swings) for (const a of [h, -h - cl].filter((x) => Math.sign(x + cl / 2) === dir)) if (free(o, s, r, a, a + cl, f, f + cw)) return true;
    return false;
  };
  const short = new Map();   // room → the doors into it and the side each is short on
  const ok = new Set();
  for (const o of opens.filter((x) => x.kind === 'door' && x.product !== 'passage')) {
    const side = [1, -1].map((s) => ({ s, r: rooms.find((r) => insidePoly([o.at.p[0] - o.at.w.u[1] * s * 600, o.at.p[1] + o.at.w.u[0] * s * 600], r.poly)) })).filter((x) => x.r);
    if (!side.length || side.some((x) => exempt(x.r))) continue;
    const bad = side.filter((x) => !fits(o, x.s, x.r));
    for (const { r } of side) {
      if (!bad.length) ok.add(r);
      else short.set(r, [...(short.get(r) ?? []), `${o.id}: ${bad.map((x) => x.r.name ?? x.r.id).join(' / ')}`]);
    }
  }
  const list = [...short].filter(([r]) => !ok.has(r));
  if (list.length) b.message('warning', `Doors on the entrance storey without room for a wheelchair of ${cw / 1000} × ${cl / 1000} m (BFS 2024:12 1 kap. 6 §) on the floor in front of them (room: door, the side that is short): ${list.map(([r, d]) => `${r.name ?? r.id} (${d.join(', ')})`).join('; ')}${storey} – 2 kap. 3 § asks room to open and close a door from a wheelchair, at one door into every room; move the door away from the corner or widen the room in front of it${fritid}.`, 'rooms.doorFront');
}

/**
 * Free space for help at a bed in at least one bedroom of the entrance storey (BFS 2024:12 2 kap. 10 and 12 §§): a bed
 * of `help_bed_mm` with `help_side_mm` along its far long side and a free square of `help_front_mm` in front of its
 * near long side (Boverket's figures) – one rectangle clear of the walls, in either direction (it has to be possible to
 * arrange, after moving the furniture): a warning when no bedroom takes it. `help_foot_mm` at the foot has no figure
 * in the rules (practice): an info when only that is missing. With every bedroom upstairs (12 §) the bed place of the
 * entrance storey may be in another room (`help_other_types`): an info names the first that takes it, a warning when none does.
 */
function helpBed(b, R, perLevel, fritid) {
  const [bw, bl] = R.help_bed_mm ?? []; if (!bw) return;
  const lv = perLevel[0].lv, beds = perLevel[0].rooms.filter((r) => r.type === 'bedroom' && r.poly?.length >= 3);
  const across = bw + R.help_side_mm + R.help_front_mm, along = Math.max(bl, R.help_front_mm), foot = Math.max(bl + (R.help_foot_mm ?? 0), R.help_front_mm);
  const one = (r, dx, dy) => takes(lv, r.poly, dx, dy) || takes(lv, r.poly, dy, dx);
  if (!beds.length) {
    // every bedroom upstairs: the bed place of the entrance storey in another room (12 §)
    if (perLevel.length < 2 || !perLevel.slice(1).some((l) => l.rooms.some((r) => r.type === 'bedroom'))) return;
    const types = R.help_other_types ?? [], other = perLevel[0].rooms.filter((r) => types.includes(r.type) && r.poly?.length >= 3);
    const r = other.find((x) => one(x, across, foot)) ?? other.find((x) => one(x, across, along)), side = R.help_side_mm, sq = R.help_front_mm / 1000;
    if (r) b.message('info', `Rooms: every bedroom is upstairs, so the bed place of the entrance storey (BFS 2024:12 2 kap. 10 and 12 §§) is in room ${r.name ?? r.id}: it takes a bed of ${bw} × ${bl} mm with ${side} mm along its far long side and ${sq} × ${sq} m free in front of the near one${one(r, across, foot) ? '' : ` (not the ${R.help_foot_mm} mm at its foot, practice)`} – it has to be possible to arrange there, after moving the furniture.`, 'rooms.helpBed');
    else b.message('warning', `Rooms: every bedroom is upstairs, and no room of the entrance storey (${types.join(', ')}) takes a bed of ${bw} × ${bl} mm with ${side} mm along its far long side and ${sq} × ${sq} m free in front of the near one (${across} × ${along} mm inside the walls) – BFS 2024:12 2 kap. 10 and 12 §§ ask a bed place with free space for help on the entrance storey; a bedroom or a larger room there.`, 'rooms.helpBed');
    return;
  }
  const fit = (dx, dy) => beds.some((r) => one(r, dx, dy));
  const where = perLevel.length > 1 ? ' on the entrance storey (12 §)' : '', side = R.help_side_mm, sq = R.help_front_mm / 1000;
  if (!fit(across, along)) b.message('warning', `Rooms: no bedroom${where} takes a bed of ${bw} × ${bl} mm with ${side} mm along its far long side and ${sq} × ${sq} m free in front of the near one (${across} × ${along} mm inside the walls) – BFS 2024:12 2 kap. 10 § asks free space for help along both long sides and at the foot of at least one bed (the measures are Boverket's guidance after SS 91 42 21); make one bedroom larger${fritid}.`, 'rooms.helpBed');
  else if (foot > along && !fit(across, foot)) b.message('info', `Rooms: no bedroom${where} takes a bed of ${bw} × ${bl} mm with ${side} mm along its far long side, ${sq} × ${sq} m free in front of the near one and ${R.help_foot_mm} mm at its foot (${across} × ${foot} mm inside the walls) – BFS 2024:12 2 kap. 10 § asks free space for help at the foot as well; the ${R.help_foot_mm} mm is practice, verify${fritid}.`, 'rooms.helpBedFoot');
}
