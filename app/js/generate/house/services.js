// Water, sewage and ventilation (rules/services.yaml): finds the technical room and the places where pipes go up between
// the timber, boxes them in where they pass a room (the pipe shaft, risers.js), and lets pipes.js and ducts.js draw them.
// The pipes are not part of the model's shapes: they are in layout.services.shapes, for the 3D view and their own plans.
// `building.installations: false` leaves them out; `building.services`: { side: where the sewage leaves, room: the
// technical room, points: { <id>: { at: [x, y], q: l/s, off: true, on: true } } } – every point the user placed stays there.
import { serviceFrost } from './servicefrost.js';
import { ownSupply } from './ownsupply.js';
import { ROLE, LAYER } from '../../core/roles.js';
import { furnished } from '../../core/furnishplan.js';
import { frameOf } from './roofplan.js';
import { boxOf, coveringAt } from './stove.js';
import { fixturesOf, sewer, water } from './pipes.js';
import { ventilation } from './ducts.js';
import { risers } from './risers.js';
import { cooker } from './cooker.js';
import { outdoorUnit } from './outdoorunit.js';
import { groundNear } from './slope.js';

/** @param {any} h ground storey @param {any} R the roof @param {any} L the layout so far */
export function services(h, R, L) {
  const { b, project, rules } = h, B = project.building, V = rules.services;
  if (!V || !project.heated || B.installations === false) return;
  const S = collector(h), riser = risers(h, S, L);
  L.services = { shafts: S.shafts };       // the furniture keeps clear of the shafts the user placed
  const levels = h.levels.map((_, k) => furnished(L, k)), rooms = levels.map((x) => x.rooms), fixtures = rooms.flatMap((r, k) => fixturesOf(r, V.sewer, k, S, b));
  if (!fixtures.length) return;
  b.begin('Water, sewage and ventilation', 'a proposal: the installers design, build and test the systems');
  riser.know(levels);
  const tech = techRoom(h, S, rooms[0]), high = fixtures.some((x) => x.storey), wcs = fixtures.filter((x) => x.kind === 'wc' && !!x.storey === high), near = (wcs.length ? wcs : fixtures.filter((x) => !!x.storey === high)).map((x) => x.at);
  const stack = riser.find({ id: 'stack', name: 'Sewage pipe up to the roof', d: V.sewer.main_mm, near: near[0], all: near, storeys: [...h.levels.keys()], roof: true, across: high ? 1.5 : 0, extra: high ? 40 : 0 });
  if (!stack && !high) b.message('warning', 'Sewage: no place found where the vent goes straight up between the joists and rafters. At least one vent goes through the roof (Säker Vatten 2026:1 B4.4.4): the plumber leads it aside with a fall.', 'services.stack');
  const sew = sewer(h, S, fixtures, stack), wat = water(h, S, fixtures, tech, sew, stack), ftx = (project.site?.ventilation ?? rules.physics.heating.systems[project.site?.heating]?.ventilation) === 'ftx', hob = cooker(h, S, rooms, riser, ftx), air = ventilation(h, S, rooms, tech, riser, hob);
  const own = ownSupply(h, sew), outdoor = outdoorUnit(h, S, tech), heat = heatRiser(h, riser, tech, stack), frost = serviceFrost(h, sew, wat, own);
  riser.build();
  report(h, V, { sew, wat, air, shafts: S.shafts });
  b.end();
  h.servicesKit = { S, tech, rooms, heat, stack };       // heatingpipes.js draws on, once the heat need of the rooms is known
  h.services = { shapes: S.shapes, hoods: S.hoods, points: S.points, sewer: sew, water: wat, air, cooker: hob, heating: null, shafts: S.shafts, stack: stack ? { at: stack.at } : null, own, frost, outdoor };
}

/** The heating pipes to the upper storey: a place for them in the pipe shaft, beside the stack. */
function heatRiser(h, riser, tech, stack) {
  if (h.levels.length < 2 || !tech || (h.project.site?.heating ?? '') === 'direct_electric') return null;
  const x = riser.find({ id: 'riser:heating', name: 'Heating pipes up', d: h.rules.services.heating.riser_mm, near: stack?.at ?? tech.manifold, storeys: [...h.levels.keys()], z1: h.levels[1].z + h.levels[1].H - 200 });
  if (!x) h.b.message('warning', 'Heating pipes: no place found for the pipes to the upper storey, clear of the joists, doors and furniture. Choose their place, or lead them up in a wall.', 'services.riser:heating');
  return x;
}

/** What pipes.js, risers.js and ducts.js draw with, and the geometry they ask: the timber, a free bay, the attic, the points of the user. */
function collector(h) {
  const { b } = h, F = frameOf(h.project.building.roof.ridge ?? 'x'), shapes = [], hoods = [], points = [], own = h.project.building.services?.points ?? {};
  const timber = [...b.parts, ...b.shapes.filter((x) => /^truss/.test(x.role))].map((d) => { const q = [...d.bottom, ...d.bottom.map((p) => p.map((x, k) => x + d.n[k] * d.t))], z = q.map((p) => p[2]); return { d, box: boxOf(q), z0: Math.min(...z), z1: Math.max(...z) }; });
  const joist = b.parts.find((d) => d.role === ROLE.joist && Math.min(...d.bottom.map((p) => p[2])) > h.H - 20), top = h.levels.at(-1), zt = (top.z ?? 0) + top.H, roof = h.project.building.roof;
  const cold = b.shapes.some((x) => x.role === ROLE.looseFill && Math.abs(x.bottom[0][2] - zt) < 400) && !top.knee && roof.loft?.kind !== 'warm', chords = timber.filter((x) => (x.d.role === ROLE.ceilingJoist || x.d.role === ROLE.trussBottomChord) && x.z0 > zt - 30 && x.z1 < zt + 400);
  const crossing = (a, r, z, c0, c1) => timber.some((x) => { if (x.z1 < z || x.z0 > z + 400) return false; const p = F.ac([x.box[0], x.box[1]]), q = F.ac([x.box[2], x.box[3]]), A = [Math.min(p[0], q[0]), Math.max(p[0], q[0])], C = [Math.min(p[1], q[1]), Math.max(p[1], q[1])]; return A[1] - A[0] < 250 && a + r > A[0] && a - r < A[1] && C[1] > Math.min(c0, c1) && C[0] < Math.max(c0, c1); });
  const keep = (o) => { const n0 = b.shapes.length; b.shape({ layer: LAYER.services, kg: 0, ...o }); shapes.push(...b.shapes.splice(n0)); };
  return { F, shapes, hoods, points, shafts: [], joistAxis: joist && Math.abs(joist.U[0]) > 0.5 ? 0 : 1, solid: keep,
    attic: cold && chords.length ? { zBase: Math.max(...chords.map((x) => x.z1)) } : null,
    /** The place the user gave a point, or null. */
    at: (id) => { const p = own[id]?.at; return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? p.map(Number) : null; },
    own: (id) => own[id] ?? {},
    /** A point that is drawn, listed and can be moved. */
    mark: (o) => { points.push({ ...o, at: o.at.map(Math.round), own: !!own[o.id]?.at }); return o; },
    near: (p, z0, z1) => Math.min(Infinity, ...timber.filter((x) => x.z1 > z0 && x.z0 < z1).map((x) => Math.hypot(Math.max(x.box[0] - p[0], 0, p[0] - x.box[2]), Math.max(x.box[1] - p[1], 0, p[1] - x.box[3])))),
    bay: (a, r, z, c0, c1) => { for (let i = 0; i <= 14; i++) for (const s of i ? [1, -1] : [1]) if (!crossing(a + s * i * 25, r, z, c0, c1)) return a + s * i * 25; return a; },
    hood: (at, z, d, over, name) => {
      const n = 12, poly = (r, z0) => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos((2 * Math.PI * i) / n), at[1] + r * Math.sin((2 * Math.PI * i) / n), z0]), tan = coveringAt(b, at)?.tan ?? 0;
      b.shape({ name, role: ROLE.roofHood, poly: poly(d / 2, z - (d / 2) * tan), n: [0, 0, 1], axis: [1, 0, 0], t: over + (d / 2) * tan, colour: '#2f3133', layer: 'roof', kg: 2 });
      b.shape({ name, role: ROLE.roofHood, poly: poly(d / 2 + 35, z + over), n: [0, 0, 1], axis: [1, 0, 0], t: 70, colour: '#2f3133', layer: 'roof', kg: 1 });
      for (const x of b.shapes.slice(-2)) x.slope = coveringAt(b, at)?.n;
      hoods.push({ at, vent: /vent through/.test(name), cooker: /cooker/.test(name) });
    },
    wallVent: (w, u, z, size, name) => {
      const v = Math.min(...w.layers.map((l) => l.p)), P = (x, y) => [0, 1].map((k) => w.a[k] + w.u[k] * x + w.v[k] * (v - 2)).concat(y), s = size / 2;
      b.shape({ name, role: ROLE.wallVent, poly: [P(u - s, z - s), P(u + s, z - s), P(u + s, z + s), P(u - s, z + s)], n: [-w.v[0], -w.v[1], 0], axis: [w.u[0], w.u[1], 0], t: 25, colour: '#50565a', layer: 'cladding', kg: 0.5 });
    } };
}

/** The room of the unit, the water manifold and the heat pump, and the place for them: over the washing machine, else at the heat pump. */
function techRoom(h, S, rooms) {
  const wish = h.project.building.services?.room, order = ['laundry', 'technical', 'bathroom_laundry', 'storage', 'hall', 'bathroom', 'kitchen'];
  const r = rooms.find((x) => x.room.id === wish) ?? order.map((t) => rooms.find((x) => x.room.type === t)).find(Boolean); if (!r) return null;
  const f = ['washer', 'dryer', 'pump', 'coats', 'shelf', 'basin', 'kitchen'].map((k) => r.pieces.find((x) => x.kind === k)).find(Boolean), b = f?.box ?? boxOf(r.net), at = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2].map(Math.round), dir = f?.dir ?? [0, 1];
  // the manifold hangs beside the unit, on the side with the most room
  const U = h.rules.services.air.unit, B = boxOf(r.net), side = [-dir[1], dir[0]], k = side[0] ? 0 : 1, off = U.width_mm / 2 + 300, pump = rooms.flatMap((x) => x.pieces).find((x) => x.kind === 'pump')?.box, s = B[k + 2] - at[k] > at[k] - B[k] ? 1 : -1, beside = at.map((x, i) => (i === k ? Math.min(B[k + 2] - 150, Math.max(B[k] + 150, x + s * off)) : x));
  return { room: r.room, at: S.at('unit') ?? at, manifold: S.at('manifold') ?? beside, dir, net: r.net, heater: pump ? [(pump[0] + pump[2]) / 2, (pump[1] + pump[3]) / 2].map(Math.round) : null };
}

const WAY = { n: 'the back of the plan', e: 'the right', s: 'the front of the plan', w: 'the left' };

function report(h, V, { sew, wat, air, shafts }) {
  const { b } = h, ground = h.terrain && sew ? Math.round(groundNear(h, sew.out)) : h.foundation?.zGround ?? -h.rules.framing.house.floor_above_ground_mm, crawl = h.foundation?.kind === 'crawl';
  if (sew) b.message('info', `Sewage: a main Ø${V.sewer.main_mm} under the floor to ${WAY[sew.side]}, fall ${Math.round(V.sewer.fall * 1000)} mm per m, branches at 45°. At the facade its underside lies ${Math.round(-sew.zEnd)} mm below the finished floor, ${Math.round(ground - sew.zEnd)} mm below the ground: check that level against the connection of the municipality before you dig.`, 'services');
  if (sew && h.cellar) b.message('info', 'Pipes in an unheated basement: the sewer hangs under the timber floor with its fall and goes down along the wall and out through a sealed sleeve; insulate it, and keep tap water in the insulated floor on the warm side or insulate it and add a heating cable (Säker Vatten 2026:1 B4.1.8). Mind the headroom under the pipe.', 'services.frost');
  else if (sew && crawl) b.message('info', 'Pipes in a crawl space: insulate the sewage pipe, and keep tap water out of the cold space (Säker Vatten 2026:1 B4.1.8): in the insulated floor on the warm side, the service with a heating cable.', 'services.frost');
  if (wat) b.message('info', `Water: a manifold in ${wat.room}, from there one pipe in pipe without joints to each of the ${wat.runs.length} taps, ${Math.round(wat.length / 1000)} m together. An authorised plumber (Säker Vatten) does the work.`, 'services.water');
  if (shafts.length) b.message('info', `Pipe shafts: ${shafts.length}, where pipes go up through a room: studs 45 × 45, mineral wool against the sound and plasterboard; a hatch at every access point. Keep them out of the shower zone.`, 'services.shaft');
  if (air) b.message('info', `Ventilation: about ${Math.round(air.total)} l/s for ${Math.round(air.area)} m². The flows are an estimate: the ventilation contractor designs and balances the system, and an inspection (OVK) comes before use.`, 'services.air');
  // on a slab they are in the ground: groundwork.js writes that step, before the pour
  if (crawl) b.step('pipes_crawl', `Pipes under the floor, when the joists lie and before the floor is closed: the sewage main and its branches to the plan with a fall of ${Math.round(V.sewer.fall * 1000)} mm per m, hung from the joists and insulated, out through the foundation wall; the water service in its protective pipe with its heating cable, the tap water between the joists on the warm side; tested and photographed before they are covered.`);
  b.step('pipes_inside', 'Pipes and ducts inside: the stack and the vent, the tap water from the manifold, the ventilation ducts before the insulation of the ceiling; every passage through the vapour barrier, the underlay and the wind barrier sealed with its own collar. Then the pipe shafts.');
}
