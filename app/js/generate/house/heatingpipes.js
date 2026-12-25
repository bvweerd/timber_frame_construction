// The heating pipes of a house (rules/services.yaml `heating`): from the heat source to the manifolds of the floor heating
// and of the radiators, a radiator under the windows of every room without floor heating, a towel radiator in every
// bathroom. Runs after physics() and floorHeating(), which give the heat need of the rooms; the way up is reserved
// earlier (services.js). With direct electric heating the radiators are electric and there are no pipes.
import { ROLE } from '../../core/roles.js';
import { insidePoly, wallsOf, zones } from '../../core/furnishplan.js';
import { flow, pressureLoss, radiatorOutput as output } from '../../physics/heating.js';
import { municipalityOf } from '../common.js';
import { needOf } from './floorheating.js';
import { boxOf, meets } from './stove.js';
import { tube, lengthOf } from './pipes.js';

const FLOW = '#c0392b', RETURN = '#2f6fb0';
const turn = (p, q) => [p, [q[0], p[1]], q].filter((r, i, a) => !i || Math.abs(r[0] - a[i - 1][0]) + Math.abs(r[1] - a[i - 1][1]) > 1);

/** @param {any} h after floorHeating() @param {any} L the layout @param {any[][]} furniture rooms per storey */
export function heatingPipes(h, L, furniture) {
  const K = h.servicesKit; if (!K?.tech || !h.b.physics || !h.services) return;
  const { b, project } = h, V = h.rules.services.heating, { S } = K, electric = (project.site?.heating ?? h.rules.physics.heating.default) === 'direct_electric';
  const Te = municipalityOf(h.rules, project.site)?.dvut ?? municipalityOf(h.rules, { municipality: 'Stockholm' })?.dvut ?? -15, indoor = h.rules.physics.usage.indoor_temperature, FB = h.rules.physics.floor_heating.bathroom;
  const mean = (V.supply_c + V.return_c) / 2, rads = [], towels = [];
  b.begin('Heating pipes and radiators', 'a proposal: the installer designs, balances and tests the system');
  for (const [k, lv] of h.levels.entries()) {
    const rooms = furniture[k] ?? [], floor = new Set((h.heating ?? []).filter((H) => H.storey === k).flatMap((H) => [...H.loops.map((l) => l.room), ...H.rooms.filter((r) => r.passing).map((r) => r.id)]));
    const c = { h, S, V, L, lv, k, walls: wallsOf(L, k), zones: zones(L, k), electric, taken: [] }, idle = [], list = [];
    for (const r of rooms) {
      const id = r.room.id, bath = FB.types.includes(r.room.type);
      if (bath && project.building.services?.towel !== 'none') { const x = towel(c, r, { need: needOf(h, lv, k, { ...r.room, area: r.m2 }, FB.indoor, Te), floor: floor.has(id), mean, indoor: FB.indoor }); if (x) towels.push(x); }
      if (floor.has(id) && !S.own(`radiator:${id}`).on) continue;
      const need = needOf(h, lv, k, { ...r.room, area: r.m2 }, indoor, Te);
      if (S.own(`radiator:${id}`).on || (!V.skip_rooms.includes(r.room.type) && need >= V.least_w)) list.push({ r, need }); else if (!bath && r.room.type !== 'garage') idle.push({ r, need });
    }
    // rooms without a radiator are kept warm by the rooms beside them
    const share = idle.reduce((s, x) => s + x.need, 0) / (list.reduce((s, x) => s + x.need, 0) || 1);
    for (const x of list) rads.push(...radiators(c, x.r, x.need * (1 + Math.min(share, 0.5)), mean - indoor));
  }
  const pipes = electric ? null : waterPipes(h, K, V, L, rads, towels.filter((x) => x.water));
  const power = rads.reduce((s, x) => s + x.need, 0) + (h.heating ?? []).reduce((s, H) => s + H.water.need + H.water.down, 0);
  report(h, V, { rads, towels, pipes, electric, power, Te });
  b.end();
  h.services.heating = rads.length || towels.length || pipes ? { electric, radiators: rads, towels, supply: V.supply_c, return: V.return_c, power, Te, ...pipes } : null;
}

/** Places along the walls of a room for something `len` long and `deep` deep: its box, the window over it, what stands before it. */
function places({ walls, zones: Z, L, taken }, r, len, deep, height) {
  const out = [];
  for (const w of walls) for (const [face, sg] of [[w.hi, 1], [w.lo, -1]]) {
    const at = (u, v) => [0, 1].map((i) => w.o[i] + w.u[i] * u + w.v[i] * (face + sg * v)), ops = (L.openings[w.id] ?? []).filter((o) => !o.gable);
    for (let u = len / 2 + 60; u <= w.len - len / 2 - 60; u += 50) {
      const p = at(u, deep / 2 + 20); if (!insidePoly(p, r.net) || ![-1, 1].every((e) => insidePoly(at(u + (e * len) / 2, deep / 2), r.net))) continue;
      const box = boxOf([at(u - len / 2, 0), at(u + len / 2, deep + 40)]), near = ops.filter((o) => o.u1 > u - len / 2 - 40 && o.u0 < u + len / 2 + 40);
      if (near.some((o) => o.kind !== 'window' || o.z0 < height) || taken.some((x) => meets(x, box)) || Z.keep.some((x) => meets(x, box))) continue;
      out.push({ p, u, wall: w.id, outer: w.exterior, n: [w.v[0] * sg, w.v[1] * sg], t: w.u, box, win: near.length === 1 ? Math.abs(u - (near[0].u0 + near[0].u1) / 2) : null, in: r.pieces.filter((f) => f.kind !== 'turn' && meets(f.box, box)).map((f) => f.kind) });
    }
  }
  return out;
}

/** The place the user gave, moved to the face of the nearest wall of the room. */
function ownPlace(c, r, id, len, deep) {
  const q = c.S.at(id); if (!q) return null;
  let best = null;
  for (const w of c.walls) for (const [face, sg] of [[w.hi, 1], [w.lo, -1]]) {
    const d = [q[0] - w.o[0], q[1] - w.o[1]], u = Math.max(len / 2, Math.min(w.len - len / 2, d[0] * w.u[0] + d[1] * w.u[1])), at = (x, v) => [0, 1].map((i) => w.o[i] + w.u[i] * x + w.v[i] * (face + sg * v)), p = at(u, deep / 2 + 20), far = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (insidePoly(p, r.net) && (!best || far < best.far)) best = { p, u, wall: w.id, n: [w.v[0] * sg, w.v[1] * sg], t: w.u, box: boxOf([at(u - len / 2, 0), at(u + len / 2, deep + 40)]), far, in: [], mine: true };
  }
  return best;
}
/** What is in the way of a place the user chose. */
const inTheWay = (c, r, x, height) => c.zones.keep.some((q) => meets(q, x.box)) || r.pieces.some((f) => f.kind !== 'turn' && !/bed|sofa|desk/.test(f.kind) && meets(f.box, x.box)) || (c.L.openings[x.wall] ?? []).some((o) => !o.gable && o.u1 > x.u - 200 && o.u0 < x.u + 200 && (o.kind !== 'window' || o.z0 < height));

/** The radiators of one room: under its windows first, as many and as long as its heat need asks. */
function radiators(c, r, need, dT) {
  const { S, V, h, k, electric } = c, R = V.radiator, z = h.levels[k].z ?? 0, perM = electric ? V.electric.w_per_m : output(R.w_per_m, 50, R.exponent, dT), lengths = electric ? V.electric.watts : R.lengths_mm, clear = R.from_floor_mm + R.height_mm + R.sill_gap_mm, long = (len) => (electric ? V.electric.length_mm : len), out = [];
  const cost = (x) => (x.win != null ? Math.min(x.win, 900) : x.outer ? 1200 : 2200) + (x.in.length ? 1500 : 0), fits = (len) => places(c, r, len, R.depth_mm, clear).filter((x) => x.in.every((f) => /bed|sofa|desk/.test(f))).sort((p, q) => cost(p) - cost(q))[0];
  let left = need, gone = 0;
  for (let i = 1; i <= R.most && (left > 0.03 * need || i === 1); i++) {
    const id = `radiator:${r.room.id}${i > 1 ? `:${i}` : ''}`, own = S.own(id);
    const wish = Number(own.len) || null, want = lengths.find((x) => (x / 1000) * perM >= left * 0.97) ?? lengths.at(-1), tries = wish ? [wish] : [want, ...lengths.filter((x) => x < want).reverse()];
    let best = null; for (const len of tries) { const x = ownPlace(c, r, id, long(len), R.depth_mm) ?? fits(long(len)); if (x) { best = { ...x, len }; break; } }
    if (!best) break;
    if (own.off) { gone++; left -= (best.len / 1000) * perM; c.taken.push(best.box); continue; }       // taken away by the user: its place stays empty
    if (best.mine && inTheWay(c, r, best, clear)) h.b.message('warning', `Radiator in ${r.room.name}: at the place you chose a door, a low window or a cabinet is in its way. It stays where you put it: move it a little.`, `services.${id}`);
    const w = (best.len / 1000) * perM, x = { id, room: r.room.id, name: r.room.name, storey: k, at: best.p.map(Math.round), wall: best.wall, n: best.n, t: best.t, len: best.len, w, need: 0 };
    c.taken.push(best.box); left -= w; out.push(x);
    body(S, electric ? 'Electric radiator' : 'Radiator', electric ? { ...x, len: V.electric.length_mm } : x, R, z, '#f4f4f1');
    S.mark({ id, name: electric ? 'Electric radiator' : 'Radiator', at: x.at, storey: k, room: r.room.name, w, len: best.len });
    if (electric) h.b.item(`radiator_el_${best.len}`, 1, r.room.name); else { h.b.item(`radiator_22_500_${best.len}`, 1, r.room.name); h.b.item('radiator_valves', 1, 'one per radiator'); h.b.item('radiator_box', 1, 'one per radiator'); }
  }
  const got = out.reduce((s, x) => s + x.w, 0); for (const x of out) x.need = (need * x.w) / got;
  if (got < need * 0.95) h.b.message('warning', `Heating of ${r.room.name}: it needs about ${Math.round(need)} W on the coldest day and gets ${Math.round(got)} W from ${out.length} radiator(s)${gone ? ', after you took one away' : out.some((x) => S.own(x.id).len) ? ' of the length you chose' : '; no more free wall was found'}. Floor heating, a longer radiator or a freer wall.`, `services.radiator:${r.room.id}`);
  return out;
}

/** The towel radiator of a bathroom: on a free wall outside the shower, over the WC or the washing machine when there is no other. */
function towel(c, r, { need, floor, mean, indoor }) {
  const { S, V, h, k } = c, T = V.towel, id = `towel:${r.room.id}`, own = S.own(id), b = h.b; if (own.off) return null;
  const wish = h.project.building.services?.towel, kind = c.electric || wish === 'electric' ? 'electric' : wish === 'water' ? 'water' : 'both';
  const wet = r.pieces.filter((f) => f.kind === 'shower' || f.kind === 'tub').map((f) => f.box), dist = (p) => Math.min(9999, ...wet.map((q) => Math.hypot(Math.max(q[0] - p[0], 0, p[0] - q[2]), Math.max(q[1] - p[1], 0, p[1] - q[3])) - T.width_mm / 2));
  const over = (x) => x.in.some((f) => /wc|washer|dryer/.test(f)), free = places(c, r, T.width_mm, T.depth_mm, 1e4).filter((x) => x.in.every((f) => /wc|washer|dryer/.test(f)));
  const far = (x) => dist(x.p), good = free.filter((x) => far(x) >= T.from_shower_mm), cost = (x) => far(x) + (over(x) ? 5000 : 0) + (x.outer ? 400 : 0), best = ownPlace(c, r, id, T.width_mm, T.depth_mm) ?? (good.length ? good.sort((p, q) => cost(p) - cost(q))[0] : free.sort((p, q) => far(q) - far(p))[0]);
  if (!best) { b.message('info', `Towel radiator in ${r.room.name}: no free wall 500 mm wide was found. Put it where you want it: click the room and add it, then drag it.`, `services.${id}`); return null; }
  const name = kind === 'electric' ? 'Electric towel radiator' : 'Towel radiator', w = kind === 'electric' ? T.element_w : output(T.w_at_30, 30, T.exponent, mean - indoor), at = best.p.map(Math.round), up = over(best) ? 500 : 0;
  if (best.mine && inTheWay(c, r, { ...best, in: [] }, 1e4)) b.message('warning', `Towel radiator in ${r.room.name}: at the place you chose a door, a window or a cabinet is in its way. It stays where you put it: move it a little.`, `services.${id}`);
  if (kind !== 'water' && far(best) < T.from_shower_mm) b.message('warning', `Towel radiator in ${r.room.name}: it hangs ${Math.max(0, Math.round(far(best) / 10) * 10)} mm from the shower or bathtub. An electric one within ${T.from_shower_mm} mm (zone 2, SS 436 40 00 part 701) has to be made for that zone: ask the electrician, or move it.`, `services.${id}`);
  const x = { id, room: r.room.id, name: r.room.name, storey: k, at, wall: best.wall, n: best.n, t: best.t, len: T.width_mm, w, water: kind !== 'electric', kind };
  c.taken.push(best.box); ladder(S, name, x, T, (h.levels[k].z ?? 0) + up);
  S.mark({ id, name, at, storey: k, room: r.room.name, w, len: T.width_mm });
  if (kind === 'electric') b.item('towel_radiator_electric', 1, r.room.name); else { b.item('towel_radiator_water', 1, r.room.name); b.item('radiator_valves', 1, 'one per radiator'); b.item('radiator_box', 1, 'one per radiator'); }
  if (kind === 'both') b.item('towel_element', 1, `${r.room.name}: dry towels in summer too, when the heating is off`);
  if (!floor && need > w) b.message('info', `Heating of ${r.room.name}: it needs about ${Math.round(need)} W on the coldest day, the towel radiator gives ${Math.round(w)} W${kind === 'both' ? ` on the water and up to ${T.element_w} W on its element` : ''}. Floor heating there is comfortable on tiles, or add a radiator: click the room.`, `services.${id}`);
  return x;
}

/** A panel on the wall. */
function body(S, name, { at, n, t, len }, R, z, colour) {
  const P = (u, v) => [0, 1].map((i) => at[i] + t[i] * u + n[i] * v).concat(z + R.from_floor_mm), d = R.depth_mm / 2;
  S.solid({ role: ROLE.radiator, name, poly: [P(-len / 2, -d), P(len / 2, -d), P(len / 2, d), P(-len / 2, d)], n: [0, 0, 1], axis: [t[0], t[1], 0], t: R.height_mm, colour });
}
/** Two uprights with bars between them. */
function ladder(S, name, { at, n, t, len }, T, z) {
  const P = (u, h) => [0, 1].map((i) => at[i] + t[i] * u + n[i] * 10).concat(z + h), lo = T.from_floor_mm, hi = lo + T.height_mm;
  for (const s of [-1, 1]) tube(S, ROLE.radiator, name, [P((s * (len - 40)) / 2, lo), P((s * (len - 40)) / 2, hi)], 36, '#d5d8da');
  for (let y = lo + 60; y < hi; y += 120) tube(S, ROLE.radiator, name, [P(-(len - 40) / 2, y), P((len - 40) / 2, y)], 22, '#d5d8da');
}

/** The mains from the heat source to the manifolds, and a pair of pipes to every radiator. */
function waterPipes(h, K, V, L, rads, towels) {
  const { b } = h, { S, tech, heat } = K, floors = h.heating ?? [], all = [...rads, ...towels]; if (!all.length && !floors.length) return null;
  const crawl = h.foundation?.kind === 'crawl', zLow = crawl ? -60 : -90, mid = (B) => [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], B = boxOf(tech.net), at = S.at('heater') ?? tech.heater ?? mid(B).map((x, i) => (tech.at[i] + x) / 2), inn = (p) => p.map((x, i) => Math.round(Math.min(B[i + 2] - 150, Math.max(B[i] + 150, x))));
  // the manifold of the radiators beside that of the tap water, on the same wall
  const v = [tech.manifold[0] - tech.at[0], tech.manifold[1] - tech.at[1]], g = Math.hypot(...v) || 1, spots = [500, -500, 1100, -1100].map((s) => inn(tech.manifold.map((x, i) => x + (v[i] / g) * s))), clear = (p) => Math.min(Math.hypot(p[0] - tech.manifold[0], p[1] - tech.manifold[1]), Math.hypot(p[0] - at[0], p[1] - at[1]), 450);
  const M = S.at('heatmanifold') ?? spots.sort((p, q) => clear(q) - clear(p))[0], runs = [], mains = [], name = 'Heating pipe';
  const pair = (pts, d, o) => { for (const [s, colour, label] of /** @type {[number, string, string][]} */ ([[-1, FLOW, 'flow'], [1, RETURN, 'return']])) tube(S, ROLE.heatingPipe, `${name}: ${label}`, pts.map((p) => [p[0] + s * o, p[1] + s * o, p[2]]), d, colour); };
  /** A pair of mains in the floor from the heat source, sized for its watts. */
  const main = (to, W, up, what) => {
    const l = flow(W, V.supply_c - V.return_c), d = V.mains_mm.find((x) => l / 60000 / ((Math.PI * ((x - 2) / 1000) ** 2) / 4) <= V.velocity_max) ?? V.mains_mm.at(-1), low = turn(at, up ? heat.at : to), zF = up ? h.floor.z0 + h.floor.depth / 2 : 0, high = up ? turn(heat.at, to) : [];
    const pts = [[...at, 700], ...low.map((p) => [...p, zLow]), ...high.map((p) => [...p, zF]), [...to, up ? h.floor.zTop + 400 : 400]]; pair(pts, d + 10, 30);
    mains.push({ pts: low, storey: 0, d, w: W, what }); if (up) mains.push({ pts: high, storey: 1, d, w: W, what }); return 2 * lengthOf(pts);
  };
  let m = 0, r = 0; const w = (l) => l.reduce((s, x) => s + (x.need || x.w), 0), storeys = [0, 1].map((k) => all.filter((x) => x.storey === k)), manifolds = [];
  for (const H of floors) if (!H.storey || heat) m += main(H.manifold.at.map(Math.round), H.water.need + H.water.down, !!H.storey, `floor heating, ${H.where}`);
  for (const [k, list] of storeys.entries()) {
    if (!list.length || (k && !heat)) continue;
    const from = k ? heat.at : M; m += main(from, w(list), !!k, k ? 'radiators, upper storey' : 'radiators, ground storey'); manifolds.push({ at: from, storey: k, n: list.length });
    const z = k ? h.floor.z0 + h.floor.depth / 2 : zLow, base = k ? h.floor.zTop : 0;
    list.forEach((x, i) => { const pts = turn(from, x.at), o = 25 + 12 * (i % 3), p = [[...from, base + 400], ...pts.map((q) => [...q, z]), [...x.at, base + (x.id.startsWith('towel') ? V.towel.from_floor_mm : V.radiator.from_floor_mm)]]; pair(p, V.pipe_mm, o); r += 2 * lengthOf(p); runs.push({ id: x.id, storey: k, pts, length: 2 * lengthOf(p), w: x.need || x.w }); });
    if (!k) S.mark({ id: 'heatmanifold', name: 'Radiator manifold', at: M, storey: 0, room: tech.room.name });
    b.item('radiator_manifold_loop', list.length, 'one per radiator'); if (!k) b.item('radiator_cabinet', 1, `in ${tech.room.name}`);
  }
  S.mark({ id: 'heater', name: 'Heat source', at: at.map(Math.round), storey: 0, room: tech.room.name });
  b.item('heating_main_m', Math.ceil((m * 1.1) / 1000), 'flow and return from the heat source to the manifolds');
  if (r) b.item('heating_rir_50', Math.ceil((r * 1.08) / 50000), `${Math.round(r / 1000)} m, flow and return to every radiator in one piece`);
  return { heater: at.map(Math.round), manifolds, mains, runs, length: m + r, balance: balance(V, runs) };
}

/**
 * The balance of the radiators: the flow of each from its watts and the drop of the water, the friction in its pair of
 * pipes from the manifold, and the preset (Kv) of its valve that makes every way lose as much as the worst one plus the
 * valve's own least drop – the same water temperature at every radiator. The pump head without the heat source. @returns {any}
 */
export function balance(V, runs) {
  const B = V.balance, list = runs.filter((x) => x.w > 0).map((x) => { const q = flow(x.w, V.supply_c - V.return_c); return { id: x.id, q, loss: pressureLoss(B.pipe, q, x.length) }; });
  if (!list.length) return null;
  const worst = Math.max(...list.map((x) => x.loss));
  for (const x of list) { x.valve = worst - x.loss + B.valve_min_kpa; x.kv = Math.round(((x.q * 60) / 1000 / Math.sqrt(x.valve / 100)) * 1000) / 1000; }
  return { flow: list.reduce((s, x) => s + x.q, 0), worst, head: worst + B.valve_min_kpa + B.manifold_kpa, list };
}

function report(h, V, { rads, towels, pipes, electric, power, Te }) {
  const { b } = h; if (!rads.length && !towels.length && !pipes) return;
  if (electric) b.message('info', `Heating: ${rads.length} electric radiators for ${Math.round(power / 100) / 10} kW at ${Te} °C outside, no heating pipes. Water in pipes needs another heat source: choose it under Heating.`, 'services.heating');
  else b.message('info', `Heating pipes: from the heat source to ${rads.length} radiators and ${towels.length} towel radiators${h.heating?.length ? ' and the manifold of the floor heating' : ''}, about ${Math.round(power / 100) / 10} kW at ${Te} °C outside. Radiators are sized for water of ${V.supply_c}/${V.return_c} °C (EN 442), which suits a heat pump. Every pipe in one piece in its protective pipe, joints only in the cabinet or in sight.`, 'services.heating');
  const Bl = pipes?.balance;
  if (Bl) b.message('info', `Radiators in balance: ${Bl.flow.toFixed(1)} l/min in all at ${V.supply_c}/${V.return_c} °C; the longest way loses ${Bl.worst.toFixed(1)} kPa in its pipes, so the pump moves the water against about ${Math.round(Bl.head)} kPa plus the heat source (${V.balance.manifold_kpa} kPa for the manifold, ${V.balance.valve_min_kpa} kPa at the valve – practice). Presets of the valves (Kv, m³/h at 1 bar): ${Bl.list.map((x) => `${x.id.replace(/^(radiator|towel):/, '$1 ')} ${x.kv}`).join(', ')}. Calculated for a smooth pipe (Blasius); the installer sets and checks them.`, 'services.balance');
  if (rads.length) b.message('info', `Radiators: under the windows where they fit, ${V.radiator.from_floor_mm} mm above the floor; put noggins in the wall for their brackets, and keep curtains and sofas off them.`, 'services.heating');
  b.step(electric ? 'Electric radiators and towel radiators: noggins in the wall for their brackets, a circuit for each group by the electrician.' : 'Heating pipes: the mains and the pairs of pipes to the radiators in their protective pipes before the floor is closed, boxes in the wall at 100 mm above the floor, noggins for the brackets; tested under pressure before they are covered, filled and bled at the end.');
}
