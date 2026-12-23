// Water floor heating (generate/house/floorheating.js): the pipes on the plan are the pipes on the list, none lies
// under a wall or crosses one outside a doorway, every loop fits on its coil, the heat needs of the rooms add up to
// the house, and generated houses with it give no error of their own.
import { cat, rules, project, run, rng } from './shared.mjs';
import { randomHouse } from '../../app/js/import/generate.js';
import { addStorey } from '../../app/js/core/planedit.js';
import { hasKitchen } from '../../app/js/core/furnish.js';
import { crossings, lengthOf, meets, wallBox } from '../../app/js/generate/house/heatinglayout.js';

const FH = rules.physics.floor_heating, HOUSES = ['referenceHouse', 'twoStorey', 'crawlHouse', 'bungalowTorsby', 'storeyAndHalf', 'storeyAndHalfTie', 'storeyAndHalfPurlins'];
const heated = (p, F = {}) => { p.building.floorHeating = { ground: true, upper: true, covering: 'wood', ...F }; return p; };
const model = (p) => run(p, cat, rules).model;
const amount = (m, id) => m.quantities.get(id)?.amount ?? 0;

/** The walls as boxes, cut open at the doors, from the layout. */
function closedWalls(m, H, clear) {
  const L = m.layout;
  return L.storeys[H.storey].walls.flatMap((id) => {
    const A = L.wallAxes[id], [p, q] = L.spans[id], at = (u, v) => [0, 1].map((k) => A.o[k] + A.u[k] * u + A.v[k] * v), doors = (L.openings[id] ?? []).filter((o) => o.kind === 'door').sort((a, b) => a.u0 - b.u0), cuts = [0, ...doors.flatMap((o) => [o.u0, o.u1]), L.lengths[id]], out = [];
    for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] > cuts[i]) { const [a, b] = [at(cuts[i], p - clear), at(cuts[i + 1], q + clear)]; out.push({ id, box: [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])] }); }
    return out;
  });
}

/** Every rule a storey with floor heating keeps. */
function layoutOk(m, name, fail) {
  for (const H of m.layout.heating) {
    const walls = closedWalls(m, H, 40), where = `${name}, ${H.where}`;
    for (const l of H.loops) {
      if (l.length > FH.loop_max_mm + 1) fail(`${where}: loop ${l.no} is ${Math.round(l.length)} mm`);
      if (Math.abs(l.length - lengthOf(l.pts) - 2 * lengthOf(l.feed)) > 1) fail(`${where}: loop ${l.no}: the length on the list is not the length drawn`);
      for (const pts of [l.pts, l.feed]) for (let i = 1; i < pts.length; i++) for (const w of walls) if (meets(pts[i - 1], pts[i], w.box)) { fail(`${where}: loop ${l.no} (${l.name}) meets wall ${w.id} at ${pts[i - 1].map(Math.round)} – ${pts[i].map(Math.round)}`); i = pts.length; break; }
      for (const x of H.fixed) for (const pts of [l.pts, l.feed]) if (pts.some((p, i) => i && meets(pts[i - 1], p, x.box))) fail(`${where}: loop ${l.no} runs under the ${x.kind}`);
      if (!(l.loss > 0 && l.loss < 40)) fail(`${where}: loop ${l.no} loses ${l.loss} kPa`);
      if (H.hole && l.pts.some((p, i) => i && meets(l.pts[i - 1], p, H.hole))) fail(`${where}: loop ${l.no} runs over the stairs opening`);
      if (!(l.flow > 0 && l.flow < 5)) fail(`${where}: loop ${l.no} flows ${l.flow} l/min`);
    }
    for (const l of H.loops) if (crossings([l.pts])) fail(`${where}: loop ${l.no} crosses itself`);
    if (walls.some((w) => H.manifold.at[0] > w.box[0] && H.manifold.at[0] < w.box[1] && H.manifold.at[1] > w.box[2] && H.manifold.at[1] < w.box[3])) fail(`${where}: the manifold stands in a wall`);
  }
}

export const checks = [
  ['floor heating: nothing without it', (fail) => { const m = model(project.referenceHouse()); if (m.layout.heating.length || amount(m, 'heating_pipe_17') || m.messages.some((x) => x.code.startsWith('heating.'))) fail('floor heating without the setting'); }],
  ...HOUSES.map((n) => [`floor heating: ${n}`, (fail) => {
    const m = model(heated(project[n]())), H = m.layout.heating, P = m.physics;
    if (!H.length) { fail('no floor heating'); return; }
    layoutOk(m, n, fail);
    for (const x of H) for (const r of x.rooms) if (!x.loops.some((l) => l.room === r.id) && !m.messages.some((y) => /^heating\.(passing|loop|route)$/.test(y.code) && y.text.includes(r.name))) fail(`${x.where}: ${r.name} has no loop and no message says so`);
    for (const x of H) for (const r of x.rooms) if (r.bare > FH.bare_max_m2) fail(`${x.where}: ${r.bare.toFixed(1)} m² of ${r.name} has no pipe near it`);
    const drawn = H.flatMap((x) => x.loops).reduce((s, l) => s + l.length, 0) / 1000;
    if (Math.abs(amount(m, 'heating_pipe_17') - drawn) > 0.1) fail(`list ${amount(m, 'heating_pipe_17')} m of pipe, drawn ${drawn}`);
    // the rooms together against the envelope of the house, without the floor: only the floor under inner walls is missing
    const Te = H[0].Te, el = P.elements.filter((e) => e.kind !== 'floor'), house = (el.reduce((s, e) => s + e.A * e.U, 0) + P.bridges.reduce((s, x) => s + x.l * x.psi, 0) + P.HV) * (rules.physics.usage.indoor_temperature - Te), rooms = H.reduce((s, x) => s + x.water.need, 0);
    if (rooms < 0.94 * house || rooms > 1.06 * house) fail(`the rooms need ${Math.round(rooms)} W, the house ${Math.round(house)} W`);
    if (H.some((x) => crossings(x.loops.map((l) => l.pts))) && !m.messages.some((x) => x.code === 'heating.cross')) fail('pipes cross and no message says so');
    const front = m.layout.storeys[0].walls.flatMap((id) => (m.layout.openings[id] ?? []).filter((o) => o.kind === 'door').map((o) => { const A = m.layout.wallAxes[id]; return { o, at: [0, 1].map((k) => A.o[k] + A.u[k] * ((o.u0 + o.u1) / 2)) }; }));
    for (const d of front) if (Math.hypot(H[0].manifold.at[0] - d.at[0], H[0].manifold.at[1] - d.at[1]) < (d.o.u1 - d.o.u0) / 2) fail(`the manifold stands in front of door ${d.o.id}`);
  }]),
  ['floor heating: the timber floors get grooved boards, the slab does not', (fail) => {
    const c = model(heated(project.crawlHouse())), s = model(heated(project.referenceHouse())), two = model(heated(project.twoStorey(), { ground: false }));
    if (!amount(c, 'floor_chipboard_grooved_22') || amount(c, 'floor_chipboard_22')) fail('crawl space: the floor boards are not the grooved ones');
    if (amount(s, 'floor_chipboard_grooved_22')) fail('slab: grooved boards on the list');
    if (two.layout.heating.length !== 1 || two.layout.heating[0].type !== 'timber' || !amount(two, 'floor_chipboard_grooved_22')) fail('only the upper storey: not as asked');
  }],
  ['floor heating: the choices of the user count', (fail) => {
    const p = project.referenceHouse(), room = p.building.rooms.find((r) => r.type === 'bedroom') ?? p.building.rooms[1], m = model(heated(p, { manifold: room.id })), H = m.layout.heating[0];
    if (H.manifold.room !== (room.name ?? room.id)) fail(`the manifold stands in ${H.manifold.room}, asked was ${room.name}`);
    const mean = (covering) => model(heated(project.crawlHouse(), { covering })).layout.heating[0].rooms.find((r) => r.type === 'bedroom').mean;
    if (!(mean('vinyl') < mean('wood'))) fail('vinyl does not need cooler water than wood');
    const at = (k, o = {}) => { const q = project.referenceHouse(); Object.assign(q.building.rooms.find((r) => hasKitchen(r)), k ? { kitchen: k } : {}); return model(heated(q, o)); };
    const L = at('front'), R = at('back'), fx = (x) => x.layout.heating[0].fixed.find((u) => u.kind === 'kitchen')?.box;
    if (!fx(L) || !fx(R) || !(fx(L)[3] < fx(R)[2])) fail(`room.kitchen: the kitchen does not follow the wall chosen: ${fx(L)} – ${fx(R)}`);
    if (at(null, { underKitchen: true }).layout.heating[0].fixed.length) fail('pipes under the kitchen asked, still kept out');
    const cold = project.referenceHouse(); cold.heated = false; cold.building.buildUps.exterior = 'wall_unheated_95';
    if (!model(heated(cold)).messages.some((x) => x.code === 'heating.unheated')) fail('an unheated building with floor heating gives no message');
  }],
  ['floor heating: generated houses', (fail) => {
    const r = rng(77);
    for (let i = 0; i < 40; i++) {
      const p = heated(randomHouse(r), { covering: ['wood', 'vinyl', 'tile'][i % 3] }); p.building.sheathing = 'osb';
      if (i % 3 === 1) p.building.foundation = { kind: 'crawl' };
      if (i % 5 === 4) addStorey(p.building, { knee: false, wallHeight: 2400 });
      const m = model(p); layoutOk(m, `house ${i}`, fail);
      for (const x of m.layout.heating) for (const q of x.rooms) if (q.bare > Math.max(3, q.area * 0.3) && !m.messages.some((y) => /^heating\.(loop|route)$/.test(y.code) && y.text.includes(q.name))) fail(`house ${i}, ${x.where}: ${q.bare.toFixed(1)} of ${q.area.toFixed(1)} m² of ${q.name} has no pipe near it`);
      if (m.messages.some((x) => x.type === 'error' && x.code.startsWith('heating.'))) fail(`house ${i}: an error of the floor heating`);
      for (const l of m.layout.heating.flatMap((x) => x.loops)) if (![l.length, l.flow, ...l.pts.flat()].every(Number.isFinite)) fail(`house ${i}: loop ${l.no} is not a number`);
    }
  }],
  ['floor heating: no pipes under a bathtub, rooms on one thermostat', (fail) => {
    const p = project.referenceHouse(), R = p.building.rooms, bath = R.find((r) => /^bathroom/.test(r.type)), beds = R.filter((r) => r.type === 'bedroom');
    p.building.floorHeating = { ground: true };
    const count = (m) => m.items.find((x) => x.id === 'room_thermostat').count, one = count(run(p, cat, rules).model);
    bath.bath = 'tub'; beds[1].thermostat = beds[0].id;
    const m = run(p, cat, rules).model, H = m.layout.heating[0], tub = H.fixed.find((x) => x.kind === 'tub');
    if (count(m) !== one - 1) fail(`${count(m)} thermostats, ${one - 1} expected`);
    if (!tub && !m.messages.some((x) => x.code === 'room.bath')) fail('a bathtub that is neither drawn nor refused');
    if (tub) { const [a, b, c, d] = tub.box; for (const l of H.loops) for (const q of l.pts) if (q[0] > a + 1 && q[0] < b - 1 && q[1] > c + 1 && q[1] < d - 1) fail('a pipe under the bathtub'); }
    // rooms that follow each other in a ring keep their own
    beds[0].thermostat = beds[1].id; if (count(run(p, cat, rules).model) !== one) fail('a ring of thermostats loses one');
  }],
];
