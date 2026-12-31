// The windows and outer doors of a dwelling against the rules a window maker asks about before he makes them: a way out
// of every storey through a window (BFS 2024:7), glass that a person can fall against or through and windows a child can
// fall out of (BFS 2024:9), and the glass a home needs for daylight (BFS 2024:8, estimated by the 10 % of SS 91 42 01).
// The result is layout.windows, one row per bought unit (doors inside too), for the schedule (output/windowschedule.js). It changes nothing:
// a window is the user's. Values: rules framing.house.windows.
import { groundAt } from '../../core/ground.js';
import { insidePoly } from '../../core/furnishplan.js';
import { sourceOf } from './fire.js';
import { dormerFloors, freeFloor, usableBand } from './rooms.js';

/** The room behind an opening: the first one 300 mm inside or outside the wall; none behind a window of the attic. */
function roomAt(L, wid, o) {
  if (o.attic) return null;
  const A = L.wallAxes[wid], [lo, hi] = L.spans[wid], u = (o.u0 + o.u1) / 2, k = L.storeyOf?.[wid] ?? 0;
  for (const v of [hi + 300, lo - 300]) {
    const p = [A.o[0] + A.u[0] * u + A.v[0] * v, A.o[1] + A.u[1] * u + A.v[1] * v], r = (L.storeys[k].rooms ?? []).find((x) => x.poly?.length >= 3 && insidePoly(p, x.poly));
    if (r) return r;
  }
  return null;
}

/** A point 500 mm outside a wall of the layout, at u along it. */
const outsideOf = (L, wid, u) => { const A = L.wallAxes[wid]; return [0, 1].map((k) => A.o[k] + A.u[k] * u - A.v[k] * 500); };

/** One row of the schedule. @param {any} h @param {any} L the layout @param {any} R rules framing.house.windows */
function rowOf(h, L, R, wid, o) {
  const k = L.storeyOf?.[wid] ?? 0, src = sourceOf(h.project, o.id) ?? {}, width = Math.round(o.u1 - o.u0), height = Math.round(o.z1 - o.z0), sill = Math.round(o.z0);
  const fall = Math.round((L.storeys[k].z ?? 0) + o.z0 - (L.ground ? groundAt(L, outsideOf(L, wid, (o.u0 + o.u1) / 2)) : L.groundZ ?? 0)), window = o.kind === 'window', free = [width - R.free_loss_mm, height - R.free_loss_mm];
  const glazed = window || (o.product !== 'garage_door' && width >= R.glazed_door_min_mm), fire = !!src.fireRated, tilt = o.product === 'window_tilt_turn';
  const E = R.escape, escape = window && !o.attic && !fire && free[0] >= E.width_mm && free[1] >= E.height_mm && free[0] + free[1] >= E.sum_mm && sill <= E.sill_mm && fall <= E.fall_mm;
  const low = glazed && sill < R.glass.low_mm, G = R.glass;
  const U = h.rules.physics.openings, id = U[o.product] ? o.product : window ? 'window_house' : width >= 1500 ? 'patio_door' : 'door_house';
  return {
    outer: true, u: h.project.heated === false ? null : U[id]?.U ?? null, id: o.id, wall: wid, storey: k, kind: o.kind, room: roomAt(L, wid, o), width, height, sill, fall, hinge: window && !tilt ? null : o.hinge ?? 'left', product: o.product ?? null, fire, escape, ...(tilt ? { tilt } : {}), ...(glazed && !o.gable && src.screen ? { screen: true } : {}),
    glass: low ? (fall > G.fall_mm ? 'laminated' : 'safety') : null,
    child: glazed && !fire && k > 0 && fall >= R.child.fall_mm && sill < R.child.sill_mm ? (sill < R.child.lock_below_mm ? 'lock' : 'catch') : null,
    light: glazed ? (width * height * (1 - (U[id]?.frame ?? 0.25))) / 1e6 : 0,
  };
}

/** An outer door one walks out of. */
const wayOut = (r) => r.kind === 'door' && r.product !== 'garage_door';

/** A storey needs a second way out: a window for escape, or on the ground storey two outer doors. */
function escapes(h, L, R, rows) {
  const E = R.escape, where = (k) => (L.storeys.length > 1 ? (k ? 'the upper storey' : 'the ground storey') : 'the house');
  L.storeys.forEach((st, k) => {
    const mine = rows.filter((r) => r.storey === k), ways = mine.filter((r) => r.escape).length + (k ? 0 : mine.filter(wayOut).length);
    if (!(st.rooms ?? []).length) return;
    const size = `a free opening of at least ${E.width_mm} × ${E.height_mm} mm, width and height together ${E.sum_mm} mm, its lower edge at most ${E.sill_mm} mm above the floor and ${E.fall_mm / 1000} m above the ground`;
    if (ways < (k ? 1 : 2)) h.b.message('warning', `Windows: ${where(k)} has no second way out in a fire – no window with ${size} (BFS 2024:7 7 kap. 14 and 16 §§, 26 §; the free opening is taken ${R.free_loss_mm} mm less than the hole in the wall). Make one window larger or lower its sill.`, 'windows.escape');
    else {
      const beds = (st.rooms ?? []).filter((r) => r.type === 'bedroom' && !mine.some((w) => w.room?.id === r.id && (w.escape || (!k && wayOut(w)))));
      if (beds.length) h.b.message('info', `Windows: no window to climb out of in ${beds.map((r) => r.name ?? r.id).join(', ')} – ${where(k)} has another one, which is what BFS 2024:7 asks; one in every bedroom is good practice: ${size}.`, 'windows.escapeBedroom');
    }
  });
}

/** A room of another shape than a rectangle, cut to the band where one can stand. */
function inBand(poly, band) {
  if (!band) return poly;
  const k = band.axis === 'y' ? 1 : 0, cut = (P, at, side) => P.flatMap((a, i) => {
    const b = P[(i + 1) % P.length], ia = side * (a[k] - at) >= 0, ib = side * (b[k] - at) >= 0, f = (at - a[k]) / (b[k] - a[k]), x = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    return ia ? (ib ? [a] : [a, x]) : ib ? [x] : [];
  });
  return cut(cut(poly, band.lo, 1), band.hi, -1);
}

const polyArea = (p) => Math.abs(p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2e6;

/** Daylight: at least half of the floor of the rooms where people stay in rooms with enough glass. */
function daylight(h, L, R, rows) {
  const types = h.rules.framing.house.rooms?.daylight_types ?? [], area = polyArea;
  // the floor inside the walls; under a sloping ceiling where one can stand (SS 21054), a dormer counted in
  const roofOf = h.project.building.roof ?? {}, usable = h.rules.framing.house.rooms?.usable_height_mm ?? 1900;
  const floorOf = (r, k) => {
    const lv = h.levels?.[k] ?? h, f = freeFloor(lv, r.poly, usableBand(lv, roofOf, usable)), xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    if (!f) return area(inBand(r.poly, usableBand(lv, roofOf, usable)));
    const cut = (d) => Math.max(0, Math.min(d[2], Math.max(...xs)) - Math.max(d[0], Math.min(...xs))) * Math.max(0, Math.min(d[3], Math.max(...ys)) - Math.max(d[1], Math.min(...ys)));
    const both = (d) => Math.max(0, Math.min(d[2], f[2]) - Math.max(d[0], f[0])) * Math.max(0, Math.min(d[3], f[3]) - Math.max(d[1], f[1]));
    return ((f[2] - f[0]) * (f[3] - f[1]) + (k ? dormerFloors(lv, roofOf).reduce((a, d) => a + cut(d) - both(d), 0) : 0)) / 1e6;
  };
  const rooms = L.storeys.flatMap((st, k) => (st.rooms ?? []).filter((r) => types.includes(r.type) && r.poly?.length >= 3).map((r) => {
    return { r, A: floorOf(r, k), glass: rows.filter((w) => w.storey === k && w.room?.id === r.id).reduce((a, w) => a + w.light, 0) };
  }));
  const poor = rooms.filter((x) => x.glass < R.daylight_share * x.A), total = rooms.reduce((a, x) => a + x.A, 0), dark = poor.reduce((a, x) => a + x.A, 0);
  if (!poor.length) return;
  const list = poor.map((x) => `${x.r.name ?? x.r.id} ${x.glass.toFixed(2)} of ${(R.daylight_share * x.A).toFixed(2)} m²`).join(', '), pct = Math.round(R.daylight_share * 100);
  if (dark > total / 2) h.b.message('warning', `Daylight: more than half of the living area has less glass than ${pct} % of its floor (${list}) – BFS 2024:8 4 kap. 1 § asks a daylight factor of 1 % over at least half of it; ${pct} % glass is the simplified method of SS 91 42 01 (practice). Add or enlarge windows, or have the daylight factor calculated.`, 'windows.daylight');
  else h.b.message('info', `Daylight: less glass than ${pct} % of the floor in ${list}. BFS 2024:8 4 kap. 1 § counts the whole home (half of the area), and that passes by this simplified method (SS 91 42 01, practice).`, 'windows.daylight');
}

/**
 * The heat of the sun in summer per room (Miljöbyggnad 3.1, indicator 2, the simplified method): 800 W/m² on the glass of
 * the worst direction, or 560 on two of them together, times g, over the floor of the room. North does not count.
 */
function summerHeat(h, L, R, rows) {
  const Q = R.summer, types = h.rules.framing.house.rooms?.daylight_types ?? [], sun = new Map((h.sun ?? []).map((w) => [w.id, w])), hot = [], down = [];
  L.storeys.forEach((st, k) => (st.rooms ?? []).filter((r) => types.includes(r.type) && r.poly?.length >= 3).forEach((r) => {
    const A = polyArea(r.poly);
    // f: what a shade on the windows without a screen lets through; s: what the screens of the project do
    const loadAt = (f, s = Q.shade.outside) => {
      const by = { E: 0, S: 0, W: 0 };
      for (const w of rows) { const x = w.storey === k && w.room?.id === r.id && sun.get(w.id); if (x && by[x.dir] != null) by[x.dir] += x.glass * x.g * (w.screen ? Math.min(s, f) : f); }
      const v = Object.values(by).sort((p, q) => q - p);
      return Math.max(Q.one_w * v[0], Q.two_w * (v[0] + v[1])) / A;
    };
    const load = loadAt(1), bare = loadAt(1, 1);
    if (load < bare - 0.5) down.push(`${r.name ?? r.id} from ${Math.round(bare)} to ${Math.round(load)} W/m²`);
    if (load > Q.limit) hot.push({ r, load, shade: loadAt(Q.shade.outside) > Q.limit ? 0 : loadAt(Q.shade.between) > Q.limit ? 1 : loadAt(Q.shade.inside) > Q.limit ? 2 : 3 });
  }));
  if (down.length) h.b.message('info', `Summer: the external screens bring the sun in ${down.join(', ')} of floor, counted with ${Math.round(Q.shade.outside * 100)} % of the heat left behind a closed screen (a usual value of makers; bronze is ${Q.limit}). They only help while they are down: a sun and wind sensor closes them when nobody is at home.`, 'windows.screenSummer');
  const need = ['less glass, or glass with a lower g-value: a screen or awning outside is not enough', 'a screen, awning or shutter outside', 'a blind between the panes, or a screen outside', 'a light-coloured blind inside'];
  for (const [k, what] of need.entries()) {
    const rooms = hot.filter((x) => x.shade === k); if (!rooms.length) continue;
    h.b.message(k ? 'info' : 'warning', `Summer: the sun through the windows of ${rooms.map((x) => `${x.r.name ?? x.r.id} (${Math.round(x.load)} W/m²)`).join(', ')} gives more than ${Q.limit} W per m² of floor, the bronze level for homes in Miljöbyggnad 3.1 (a voluntary label, simplified method). What helps: ${what}. A light timber house warms up fast: plan the shading with the windows.`, 'windows.summer');
  }
}

/** The windows that tilt and turn: the largest sash of their fittings, and what opening inwards asks. */
function tiltTurn(h, R, rows) {
  const T = R.tilt_turn, list = rows.filter((r) => r.tilt); if (!list.length) return;
  for (const r of list) {
    const w = r.width - T.frame_mm, z = r.height - T.frame_mm, m2 = (w * z) / 1e6;
    if (w > T.max_width_mm || z > T.max_height_mm || m2 > T.max_m2 || w > T.max_ratio * z) h.b.message('warning', `Window ${r.id}: one tilt-and-turn sash of ${w} × ${z} mm is larger than its fittings carry (at most ${T.max_width_mm} × ${T.max_height_mm} mm, ${T.max_m2} m², width at most ${T.max_ratio} × the height; product data of MACO) – split it in two windows, or make it smaller.`, 'windows.tiltTurn');
  }
  h.b.message('info', `Windows ${list.map((r) => r.id).join(', ')} tilt and turn inwards (kipp-dreh): the sash turns into the room over its full width, so keep the window board, the tap of a worktop and tall furniture out of its way. Air with it wide open for a few minutes: tilted for hours it cools the wall round it, and a tilted window does not keep a burglar out.`, 'windows.tiltTurnUse');
}

/** A row of a door inside: its size, its room and its hinges. */
const innerRow = (L, wid, o) => ({ outer: false, u: null, id: o.id, wall: wid, storey: L.storeyOf?.[wid] ?? 0, kind: o.kind, room: roomAt(L, wid, o), width: Math.round(o.u1 - o.u0), height: Math.round(o.z1 - o.z0), sill: Math.round(o.z0), fall: 0, hinge: o.hinge ?? 'left', product: o.product ?? null, fire: false, escape: false, glass: null, child: null, light: 0 });

/** The roof windows (roofwindow.js): their frame, the glass, the storey under the roof. */
const roofRows = (h, L) => (L.roofWindows ?? []).map((w) => {
  const c = [0, 1].map((i) => w.poly.reduce((a, p) => a + p[i], 0) / w.poly.length), k = L.storeys.length - 1, U = h.rules.physics.openings.roof_window, [width, height] = h.rules.framing.house_roof.roof_window.sizes[w.size];
  return { outer: true, u: U.U, id: w.id, wall: null, storey: k, kind: 'roofWindow', room: (L.storeys[k].rooms ?? []).find((x) => x.poly?.length >= 3 && insidePoly(c, x.poly)) ?? null, width, height, sill: w.sill ?? null, fall: 0, hinge: null, product: null, fire: false, escape: false, glass: null, child: null, light: (width * height * (1 - U.frame)) / 1e6 };
});

/** The rows of the schedule and, for a heated dwelling, the messages. @param {any} h the context of the ground storey @param {any} L its layout */
export function windowRules(h, L) {
  const R = h.rules.framing.house.windows, home = h.project.heated !== false, joined = !!h.existing?.length;
  const all = Object.entries(L.openings).flatMap(([wid, list]) => list.filter((o) => o.product !== 'passage').map((o) => (L.exterior?.[wid] === false || o.exterior === false ? innerRow(L, wid, o) : rowOf(h, L, R, wid, o)))).concat(roofRows(h, L)), rows = all.filter((r) => r.outer);
  if (!home) return all.map((r) => ({ ...r, escape: false, child: null }));
  if (!joined) escapes(h, L, R, rows);
  tiltTurn(h, R, rows);
  const names = (f) => rows.filter(f).map((r) => r.id).join(', '), low = names((r) => r.glass === 'safety'), deep = names((r) => r.glass === 'laminated'), kids = names((r) => r.child);
  if (low || deep) h.b.message('info', `Glass lower than ${R.glass.low_mm} mm above the floor: ${[low && `safety glass (toughened or laminated) in ${low}`, deep && `laminated glass that a person does not fall through in ${deep}, more than ${R.glass.fall_mm / 1000} m above the ground`].filter(Boolean).join('; ')} – BFS 2024:9 30 and 31 §§; order the window with it.`, 'windows.glass');
  if (kids) h.b.message('info', `Child safety catches on the windows and doors ${kids}: they can be opened where a fall is more than ${R.child.fall_mm / 1000} m and start less than ${R.child.sill_mm / 1000} m above the floor (BFS 2024:9 4 §); below ${R.child.lock_below_mm} mm a catch that locks shut and holds an opening of at most 100 mm.`, 'windows.child');
  // an extension: the ways out and the light of its rooms also come through the existing house, which is not in the project
  if (joined) { h.b.message('info', 'Windows: the ways out in a fire, the daylight and the sun in summer are not checked for an extension – they also depend on the existing house.', 'windows.extension'); return all; }
  daylight(h, L, R, rows);
  summerHeat(h, L, R, rows);
  return all;
}
