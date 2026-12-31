// The sewage and tap water pipes of a house (rules/services.yaml): the drains of the proposed furnishing, one lying main
// under the floor with branches at 45°, the stack with its vent through the roof, and a pipe from the manifold to every
// tap. A proposal that keeps the pipes clear of the timber; the plumber designs the system.
import { ROLE } from '../../core/roles.js';
import { insidePoly } from '../../core/furnishplan.js';
import { showerOf } from '../../core/finishes.js';
import { flowOf, tapPressure } from './waterpressure.js';
import { plotOf, toBoundary } from '../../core/plot.js';
import { groundNear } from './slope.js';

const mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const man = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
export const SIDES = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] };
export const lengthOf = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((x, k) => x - pts[i][k])), 0);

/** The drains and taps of the rooms of a storey, from its furnishing. @param {any[]} rooms furnished(...).rooms @param {any} S rules.services.sewer @param {any} [b] the builder, for a warning @param {any} C the collector: places of the user, points */
export function fixturesOf(rooms, S, storey, C, b = null) {
  const out = [];
  for (const { room, net, pieces } of rooms) {
    const add = (kind, at, size, tap = kind) => {
      const same = out.filter((x) => x.kind === kind && x.room === room).length, id = `drain:${room.id}:${kind.replace(/ /g, '-')}${same ? same + 1 : ''}`, x = { id, kind, tap, at: (C.at(id) ?? at).map(Math.round), d: S.sizes[size], room, storey };
      out.push(x); C.mark({ id, name: `Drain: ${NAMES[kind]}`, at: x.at, storey, d: x.d, room: room.name, proposed: at.map(Math.round) });
    };
    // a bathtub has its own outlet and trap at its end, on a branch of its own; the floor drain of the room lies in
    // the shower, or in front of the tub when there is no shower (practice; Säker Vatten: a floor drain in a wet room)
    let drain = false;
    const shower = pieces.some((f) => f.kind === 'shower');
    for (const f of pieces) {
      const c = mid(f.box), [dx, dy] = f.dir, w = dx ? f.box[3] - f.box[1] : f.box[2] - f.box[0], d = dx ? f.box[2] - f.box[0] : f.box[3] - f.box[1];
      const at = (off, along = 0) => [c[0] + dx * (off - d / 2) - dy * along, c[1] + dy * (off - d / 2) + dx * along];      // off: from the wall
      if (f.kind === 'wc') add('wc', at(f.mark === 'wch' ? S.wc_hung_from_wall_mm : S.wc_from_wall_mm), 'wc');
      else if (f.kind === 'basin') add('basin', at(60), 'basin');
      // a linear drain (duschränna) lies along the wall of the shower, the floor falls one way to it (wetrooms.js)
      else if (f.kind === 'shower') { add('floor drain', f.drain === 'linear' ? at(S.linear_from_wall_mm) : c, 'floor_drain', 'shower'); out.at(-1).linear = f.drain === 'linear'; if (showerOf(room).head === 'rain') out.at(-1).rain = true; drain = true; }
      else if (f.kind === 'tub') {
        add('bath', at(d / 2, -(w / 2 - 150)), 'bath', 'tub');
        if (!shower) { const p = at(d + 300); if (insidePoly(p, net)) { add('floor drain', p, 'floor_drain', null); drain = true; } }
      }
      else if (f.kind === 'kitchen') add('sink', at(60, -0.22 * w), 'sink');
      else if (f.kind === 'washer') add('washer', at(60), 'washer');
    }
    // a floor drain where a washing machine or a heat pump stands (Säker Vatten 4.5): in front of it, else in the
    // middle of the free floor; the washing machine keeps its own outlet (a 50 mm branch with a trap) beside it
    const wet = pieces.find((f) => f.kind === 'washer' || f.kind === 'pump');
    if (wet && !drain) {
      const c = mid(wet.box), k = 250 + (wet.dir[0] ? wet.box[2] - wet.box[0] : wet.box[3] - wet.box[1]) / 2, p = [c[0] + wet.dir[0] * k, c[1] + wet.dir[1] * k];
      const m = net.reduce((s, q) => [s[0] + q[0] / net.length, s[1] + q[1] / net.length], [0, 0]);
      const at = [p, m].find((q) => insidePoly(q, net));
      if (at) add('floor drain', at, 'floor_drain', null);
      else b?.message('warning', `Room ${room.name}: no place found for the floor drain the washing machine or heat pump needs (Säker Vatten) – place one in the plan.`, 'services.floorDrain');
    }
  }
  return out;
}

/** The lying main towards one side of the house at lateral coordinate `lat`, with its branches at 45°. */
function mainTo(side, lat, points, edge) {
  const n = SIDES[side], v = [-n[1], n[0]], on = (p) => p[0] * n[0] + p[1] * n[1], off = (p) => p[0] * v[0] + p[1] * v[1], xy = (a, b) => [n[0] * a + v[0] * b, n[1] * a + v[1] * b];
  const branches = points.map((q) => { const a = on(q.at), b = off(q.at), k = Math.min(Math.abs(b - lat), 400), join = a + k; return { ...q, join, pts: [q.at, xy(a, lat + Math.sign(b - lat) * k), xy(join, lat)] }; });
  const start = Math.min(...branches.map((x) => x.join)), end = edge(xy(0, lat), n);
  for (const x of branches) x.pts = x.pts.filter((p, i, a) => !i || man(p, a[i - 1]) > 1);
  return { side, start, end, main: [xy(start, lat), xy(end, lat)], branches, total: end - start + branches.reduce((s, x) => s + lengthOf(x.pts), 0) };
}

/** Where a line from inside leaves the outline in direction n. */
export function leaves(outline, p, n) {
  let far = -Infinity;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length], k = n[0] ? 1 : 0;
    if (Math.abs(a[k] - b[k]) < 1 || (p[k] - a[k]) * (p[k] - b[k]) > 0) return;
    far = Math.max(far, a[1 - k] * n[1 - k]);
  });
  return far;
}

/** The cheapest main: every side (or the chosen one), in line with a WC, the stack or another drain. A main beside a strip of the foundation costs more. */
export function lyingSewer(points, outline, strips, chosen) {
  let best = null;
  for (const side of SIDES[chosen] ? [chosen] : Object.keys(SIDES)) for (const q of points) {
    const n = SIDES[side], v = [-n[1], n[0]], lat = q.at[0] * v[0] + q.at[1] * v[1], M = mainTo(side, lat, points, (p, d) => leaves(outline, p, d));
    if (!Number.isFinite(M.end)) continue;
    const along = strips.filter((s) => Math.abs((s.b[0] - s.a[0]) * v[0] + (s.b[1] - s.a[1]) * v[1]) < 1 && Math.abs(s.a[0] * v[0] + s.a[1] * v[1] - lat) < 250).length;
    const cost = M.total + (q.kind === 'wc' ? 0 : 800) + along * 3000;
    if (!best || cost < best.cost) best = { ...M, cost };
  }
  return best;
}

/** Pipe as boxes along its points (z per point), for the 3D view. */
export function tube(S, role, name, pts, d, colour) {
  pts.slice(1).forEach((b, i) => {
    const a = pts[i], u = [0, 1, 2].map((k) => b[k] - a[k]), L = Math.hypot(...u); if (L < 1) return;
    const e = u.map((x) => x / L), side = Math.abs(e[2]) > 0.9 ? [1, 0, 0] : [-e[1], e[0], 0].map((x) => x / Math.hypot(e[0], e[1])), up = [side[1] * e[2] - side[2] * e[1], side[2] * e[0] - side[0] * e[2], side[0] * e[1] - side[1] * e[0]];
    const ring = Array.from({ length: 8 }, (_, j) => { const w = ((j + 0.5) * Math.PI) / 4; return a.map((x, k) => x + (d / 2) * 1.08 * (side[k] * Math.cos(w) + up[k] * Math.sin(w))); });
    S.solid({ role, name, poly: ring, n: e, axis: side, t: L, colour });
  });
}

export const NAMES = { wc: 'WC', bath: 'bathtub', basin: 'basin', sink: 'kitchen sink', washer: 'washing machine', 'floor drain': 'floor drain' };
const GREY = '#8a5a3c', BLUE = '#2f6fb0', RED = '#c0392b';

/**
 * Sewage: the lying main under the floor, the pipes of the upper storey to the stack, the vent. @param {any} h
 * @param {any} S the collector of services.js @param {any[]} fixtures @param {any} stack { at, zRoof } or null
 */
export function sewer(h, S, fixtures, stack) {
  const { b } = h, V = h.rules.services.sewer, F = h.foundation, crawl = F?.kind === 'crawl', low = fixtures.filter((x) => !x.storey), high = fixtures.filter((x) => x.storey);
  const points = [...low, ...(stack ? [{ kind: high.length ? 'stack' : 'vent', at: stack.at, d: V.main_mm }] : [])];
  if (!points.length) return null;
  const M = lyingSewer(points, h.outline, F?.strips ?? [], h.project.building.services?.side); if (!M) return null;
  const under = crawl ? F.zSill + (F.joistDepth ? 45 : 0) : Math.min(-100, ...b.shapes.filter((x) => x.role === ROLE.groundInsulation).map((x) => x.bottom[0][2]), ...b.shapes.filter((x) => x.role === ROLE.groundInsulation).map((x) => x.top[0][2]));
  const z0 = under - V.under_mm - V.main_mm / 2, longest = Math.max(...M.branches.map((x) => lengthOf(x.pts) + 0)), n = SIDES[M.side], on = (p) => p[0] * n[0] + p[1] * n[1];
  const zAt = (a) => z0 - V.fall * (longest + a - M.start), main = M.main.map((p) => [...p, zAt(on(p))]), out = [...M.main[1].map((x, k) => x + n[k] * V.outside_mm), zAt(M.end + V.outside_mm)];
  const drop = crawl ? dropAtWall(h, out, V) : 0, back = Math.min(V.outside_mm, (M.end - M.start) / 2), inside = M.main[1].map((x, k) => x - n[k] * back);   // down inside the wall, and out through it under the ground
  tube(S, ROLE.sewer, 'Sewage main under the floor', drop ? [main[0], [...inside, zAt(M.end - back)], ...[[inside, M.end - back], [M.main[1], M.end]].map(([p, a]) => [...p, zAt(a) + drop]), [out[0], out[1], out[2] + drop]] : [...main, out], V.main_mm, GREY);
  for (const x of M.branches) {
    const L = lengthOf(x.pts); let s = 0;
    const p3 = x.pts.map((p, i) => { if (i) s += man(p, x.pts[i - 1]) > 0 ? Math.hypot(p[0] - x.pts[i - 1][0], p[1] - x.pts[i - 1][1]) : 0; return [...p, zAt(x.join) + V.fall * (L - s)]; });
    tube(S, ROLE.sewer, 'Sewage branch', p3, x.d, GREY);
    if (x.kind !== 'stack' && x.kind !== 'vent') tube(S, ROLE.sewer, 'Drain up through the floor', [p3[0], [...x.at, x.kind === 'floor drain' ? 0 : x.kind === 'wc' ? 10 : 450]], x.d, GREY);
  }
  const zEnd = zAt(M.end) + drop - V.main_mm / 2, up = upper(h, S, high, stack, V);
  if (stack) {
    const x = M.branches.find((q) => q.kind === 'stack' || q.kind === 'vent'), z = zAt(x.join) + V.fall * lengthOf(x.pts);
    tube(S, ROLE.sewer, high.length ? 'Sewage stack with its vent' : 'Vent of the sewage pipe', [[...stack.at, z], [...stack.at, stack.zRoof]], V.main_mm, GREY);
    S.hood(stack.at, stack.zRoof, V.main_mm + 30, V.vent_over_roof_mm, 'Sewage vent through the roof (avloppsluftare)');
    b.item('sewer_vent_hood', 1, 'for the covering you choose; insulate the pipe in the cold attic');
    b.item('duct_collar', 1, 'the sewage vent through the vapour barrier');
  }
  // bought: per diameter, in lengths of 3 m
  const by = { 110: (M.end - M.start + V.outside_mm - drop) + (stack ? stack.zRoof + 1000 : 0) + up.m[110], 75: up.m[75], 50: up.m[50] };
  for (const x of M.branches) by[x.d] += lengthOf(x.pts) + 500;
  for (const [d, L] of Object.entries(by)) if (L > 0) b.item(`sewer_${d}_3000`, Math.ceil((L * 1.1) / 3000), `${(L / 1000).toFixed(1)} m and 10 % for cutting`);
  b.item('sewer_branch', M.branches.length + high.length, 'one per drain');
  b.item('sewer_access', 1 + (high.length ? 1 : 0), high.length ? 'on the main and at the foot of the stack' : 'on the main, before it leaves the house');
  const drains = fixtures.filter((x) => x.kind === 'floor drain' && !x.linear).length, lines = fixtures.filter((x) => x.linear).length;
  if (drains) b.item('floor_drain_75', drains, 'a room with a shower, bathtub, washing machine or heat pump');
  if (lines) b.item('linear_drain_800', lines, 'the shower with a linear drain along its wall');
  if (F?.ground && !crawl) sleeves(h, low.length + (stack ? 1 : 0) + 2);
  return { side: M.side, main: M.main, out: out.slice(0, 2), branches: M.branches.map(({ kind, at, d, pts, room }) => ({ kind, name: NAMES[kind] ?? kind, at, d, pts, room: room?.name })), upper: up.runs, zEnd, zStart: zAt(M.start) - V.main_mm / 2, ...(drop ? { drop: Math.round(-drop) } : {}), fall: V.fall, length: M.end - M.start, stack: stack ? { at: stack.at, storeys: high.length ? 2 : 1 } : null };
}

/** On a slope: how far the main goes down inside the wall to leave the house under the ground (0 or less). */
function dropAtWall(h, out, V) {
  if (!h.terrain && !h.cellar) return 0;
  return Math.min(0, Math.round(groundNear(h, out) - h.rules.framing.house.slope.pipe_cover_mm - V.main_mm / 2 - out[2]));
}

/** The collars of the membrane: the pipes that are drawn, plus water and electricity. */
function sleeves(h, n) {
  const x = h.b.items.find((q) => q.id === 'cast_in_collar');
  if (x) { x.count = n; x.note = `one per pipe through the membrane: ${n - 2} for the sewage, the water and the electricity`; }
}

/** The drains upstairs to the stack: along the joists in their bay, across them under the joists in a lowered ceiling. */
function upper(h, S, list, stack, V) {
  const m = { 110: 0, 75: 0, 50: 0 }, runs = [], { b } = h;
  if (!list.length) return { m, runs };
  if (!stack) { b.message('error', 'Sewage: no place found for the stack of the upper storey, clear of the joists, doors and furniture of both storeys. Choose its place, or move the bathrooms over each other.', 'services.stack'); return { m, runs }; }
  const fl = h.floor, k = S.joistAxis, cross = [], far = [], onJoist = [], moved = [];
  for (const x0 of list) {
    // a drain over a joist goes down beside it: shifted across the joists into the nearer bay, an offset bend under the fixture
    const hit = (p) => S.near(p, fl.z0 + 20, fl.z0 + fl.depth) < x0.d / 2 + 5, shift = hit(x0.at) ? bayBeside(x0.at, 1 - k, hit, fl.spacing) : 0;
    const x = shift ? { ...x0, at: x0.at.map((v, i) => (i === 1 - k ? v + shift : v)) } : x0;
    if (shift) moved.push(`${NAMES[x.kind]} ${Math.abs(Math.round(shift))} mm`);
    const d = [stack.at[0] - x.at[0], stack.at[1] - x.at[1]], over = Math.abs(d[1 - k]), corner = k ? [x.at[0], stack.at[1]] : [stack.at[0], x.at[1]], L = Math.abs(d[0]) + over * 0 + Math.abs(d[1]);
    const crosses = over > fl.spacing / 2, zIn = fl.z0 + fl.depth / 2, zUn = crosses ? fl.z0 - x.d / 2 - 10 : zIn, pts = [x.at, corner, stack.at].filter((p, i, a) => !i || man(p, a[i - 1]) > 1);
    tube(S, ROLE.sewer, 'Drain of the upper storey', [[...x.at, fl.zTop], ...pts.map((p, i) => [...p, zUn + V.fall * lengthOf(pts.slice(i))])], x.d, GREY);
    m[x.d] += L + 500; runs.push({ kind: x.kind, name: NAMES[x.kind], at: x.at, d: x.d, pts, under: crosses, room: x.room.name });
    if (crosses) cross.push(x);
    if (L > (x.kind === 'wc' ? V.stack_to_wc_mm : V.stack_to_other_mm)) far.push(`${NAMES[x.kind]} ${(L / 1000).toFixed(1)} m`);
    if (hit(x.at)) onJoist.push(NAMES[x.kind]);
  }
  if (cross.length) b.message('info', `Sewage of the upper storey: ${cross.length} of the ${list.length} pipes would cross the joists. They go under the joists in a lowered ceiling: no hole of that size in a joist.`, 'services.lowered');
  if (far.length) b.message('warning', `Sewage of the upper storey: far from the stack (${far.join(', ')}). Säker Vatten 2026:1 gives at most ${V.stack_to_wc_mm / 1000} m for a WC and ${V.stack_to_other_mm / 1000} m for the rest in a floor 200 mm deep: put the bathroom nearer to the stack, or choose another place for it.`, 'services.far');
  if (moved.length) b.message('info', `Sewage of the upper storey: a joist lies under the outlet of ${moved.map((t) => t.replace(/ \d+ mm$/, '')).join(', ')}; the drain goes down beside it in the next bay (${moved.join(', ')} across the joists), with an offset bend under the fixture. No joist is cut.`, 'services.joist');
  if (onJoist.length) b.message('info', `Sewage of the upper storey: a joist lies under ${onJoist.join(', ')}. Shift the fixture a little, or trim the joist, before the joists are laid.`, 'services.joist');
  return { m, runs };
}

/** How far to shift a point across the joists (axis a) to the nearest place where hit() is false, up to one spacing; 0 if none. */
function bayBeside(p, a, hit, spacing) {
  for (let d = 10; d <= spacing; d += 10) for (const sg of [1, -1]) { const q = [...p]; q[a] += sg * d; if (!hit(q)) return sg * d; }
  return 0;
}

/** The tap water: the service, the manifold and a cold and a hot pipe to every tap. */
export function water(h, S, fixtures, tech, sew, stack) {
  const { b } = h, V = h.rules.services.water, taps = fixtures.filter((x) => x.tap), hot = new Set(['basin', 'shower', 'tub', 'sink']);
  if (!taps.length || !tech) return null;
  S.free = SIDES[S.joistAxis ? 'n' : 'e'];
  const slow = [], runs = [], crawl = h.foundation?.kind === 'crawl', zLow = crawl ? -60 : -50;
  let m = 0;
  for (const x of taps) {
    // upstairs: under the ground floor to the shaft of the stack, up in it, and on in the upper floor
    const turn = (p, q) => [p, [q[0], p[1]], q].filter((r, i, a) => !i || man(r, a[i - 1]) > 1), M = tech.manifold, up = x.storey && stack ? [stack.at[0], stack.at[1]] : null, low = turn(M, up ?? x.at), high = up ? turn(up, x.at) : [], way = up ? high : low;
    const base = x.storey ? h.floor.zTop : 0, zUp = x.storey ? h.floor.z0 + h.floor.depth / 2 : 0, L = lengthOf(low) + (up ? lengthOf(high) : 0) + 2 * V.rise_mm + base, warm = hot.has(x.tap);
    for (const [on, colour, off, name] of /** @type {[boolean, string, number, string][]} */ ([[true, BLUE, -20, 'Cold water, pipe in pipe'], [warm, RED, 20, 'Hot water, pipe in pipe']])) if (on) {
      const p = [...low.map((q) => [q[0] + off, q[1] + off, zLow]), ...high.map((q) => [q[0] + off, q[1] + off, zUp])], beside = (/** @type {any[]} */ q) => (up && Math.hypot(q[0] - off - up[0], q[1] - off - up[1]) < 1 ? [q[0] + 90 * S.free[0], q[1] + 90 * S.free[1], q[2]] : q);
      const r = p.map(beside); tube(S, ROLE.waterPipe, name, [[r[0][0], r[0][1], V.rise_mm], ...r, [r.at(-1)[0], r.at(-1)[1], base + V.rise_mm]], V.pipe.duct_mm, colour); m += L;
    }
    const wait = ((L / 1000) * Math.PI * (V.pipe.inner_mm / 2) ** 2) / 1000 / flowOf(V, x);
    if (warm && wait > V.hot_wait_s) slow.push(`${x.tap === 'sink' ? 'kitchen sink' : x.tap} ${x.room.name} ${Math.round(wait)} s`);
    runs.push({ tap: x.tap, ...(x.rain ? { rain: true } : {}), at: x.at, storey: x.storey, pts: way, hot: warm, length: L }); if (up && !runs.some((r) => r.riser)) runs.push({ tap: null, riser: true, at: up, storey: 0, pts: low, hot: true, length: 0 });
  }
  const start = sew ? sew.out.map((c, k) => c + (SIDES[sew.side][1 - k] ? 300 : 0)) : null, sideways = sew && SIDES[sew.side][0], service = start ? [start, sideways ? [tech.manifold[0], start[1]] : [start[0], tech.manifold[1]], tech.manifold] : null;
  const dip = crawl && service && sew.drop ? Math.min(-300, sew.zEnd) : -300, foot = service && sew.drop ? start.map((c, k) => c - SIDES[sew.side][k] * 2 * h.rules.services.sewer.outside_mm) : null;
  if (service) { tube(S, ROLE.waterPipe, 'Water service in its protective pipe', [...(foot ? [[...start, dip], [...foot, dip], ...[foot, ...service.slice(1)].map((p) => [...p, -300])] : service.map((p) => [...p, crawl ? -300 : sew.zStart])), [...tech.manifold, 400]], 50, BLUE); }
  // the service pipe outside the house: to the plot boundary where the sewer leaves and the connection point beyond it (servicefrost.js)
  const Q = plotOf(h.outline, h.project), n = sew?.out && SIDES[sew.side], o = sew?.out, V2 = h.rules.services.frost;
  const outside = n && V2 && h.project.building.services?.water !== 'well' ? Math.max(0, toBoundary(Q, o, n)) + V2.connection_beyond_mm : 0;
  const pressure = tapPressure(h, runs, (service ? lengthOf(service) : 0) + outside), mL = runs.filter((r) => r.large).reduce((t, r) => t + r.length * (1 + Number(r.hot)), 0), mS = m - mL;
  if (mS > 0) b.item('pex_roll_50', Math.ceil((mS * 1.08) / 50000), `${Math.round(mS / 1000)} m to ${taps.length - runs.filter((r) => r.large).length} taps, each pipe in one piece from the manifold`);
  if (mL > 0) b.item(V.pipe_large.item, Math.ceil((mL * 1.08) / 50000), `${Math.round(mL / 1000)} m of ${V.pipe_large.outer_mm} mm to the taps that need the pressure`);
  if (service) b.item(pressure?.serviceItem ?? 'water_service_32', Math.ceil(lengthOf(service) / 1000 + 1), 'from 1 m outside the house to the manifold');
  b.item('water_manifold', 1, `in ${tech.room.name}, with the water meter`);
  b.item('tap_box', runs.filter((x) => x.tap).reduce((s, x) => s + 1 + Number(x.hot), 0), 'one per pipe');
  b.item('outdoor_tap', 1, 'on the facade, beside a tap indoors');
  if (slow.length) b.message('info', `Hot water: a long wait at ${slow.join(', ')} (practice: at most ${V.hot_wait_s} s). Put the water heater nearer, or let the plumber add a circulation pipe.`, 'services.hot');
  S.mark({ id: 'manifold', name: 'Water manifold and meter', at: tech.manifold, storey: 0, room: tech.room.name });
  return { manifold: tech.manifold, room: tech.room.name, runs, service, length: m, pressure };
}
