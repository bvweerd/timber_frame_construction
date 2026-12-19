// The house generators: plan → roof strips and loads → roof supports (posts of a ridge beam) → openings (headers by
// calculation) → slab → per wall its framed layers and the other layers → junctions (corner and T screws) → roof
// (trusses or rafters on a ridge beam, covering, gables, ceiling) → windows and doors → summary. docs/plan.md §7, §11.
import { axes } from '../../core/builder.js';
import { resolvePlan, extent } from './plan.js';
import { resolveOpenings } from './openings.js';
import { frameVertical, frameHorizontal, screwCrossings, gridCentres } from './frame.js';
import { otherLayers } from './layers.js';
import { slab } from './slab.js';
import { roofStrips } from './roofplan.js';
import { houseLoads } from './openings.js';
import { prepareRoof, buildRoof } from './roof.js';
import { stability } from './stability.js';
import { physics } from './physics.js';

/** @param {any} project house project @param {any} rules @param {any} b builder */
export function generateHouse(project, rules, b) {
  const B = project.building, H = B.wallHeight;
  const plan = resolvePlan(project, rules, b);
  const pins = (project.pins ?? []).filter((p) => p && typeof p === 'object');
  const h = { project, rules, b, H, ...plan, doorHead: rules.framing.opening.door_heights_mm[0], pins, pinReport: new Map() };
  const rs = roofStrips(plan.outline, B.roof.ridge ?? 'x');
  h.strips = rs.strips; h.stripError = rs.error;
  const loads = h.loads = houseLoads(h);
  const R = prepareRoof(h);                         // before the walls: a ridge beam puts posts on them
  h.openings = resolveOpenings(h).openings;
  const openings = h.openings;
  const slabInfo = slab(h);
  const members = new Map(), axesOf = {};
  for (const w of h.walls) {
    const A = axes(b, { o: [w.a[0], w.a[1], 0], u: [w.u[0], w.u[1], 0], v: [w.v[0], w.v[1], 0] });
    axesOf[w.id] = A;
    members.set(w.id, wall(h, w, A, openings.get(w.id)));
  }
  joints(h, axesOf, members);
  const roof = buildRoof(h, R, members);
  stability(h, roof, members);
  physics(h, roof, members);
  houseUnits(h);
  // a pin that matched nothing this run (the plan changed) is kept in the project and reported
  for (const p of pins) if (!h.pinReport.has(p.id)) { h.pinReport.set(p.id, 'unused'); b.message('warning', `Pin ${p.id} (${p.kind}, wall ${p.wall}) matches nothing in this plan any more; it is kept – remove it in the wall drawing if it is not needed.`, 'pin.unused'); }
  b.pinReport = Object.fromEntries(h.pinReport);
  const type = rules.buildingTypes[project.settings.buildingType];
  if (type?.permit) b.message('info', `${type.name}: ${type.permit}`, 'type.info');
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
  b.infoLine('Plan', `${(plan.area / 1e6).toFixed(1)} m² inside the outline of the framing, wall height ${H} mm`);
  return {
    members: new Map([...members].map(([id, m]) => [id, m.ref])), loads,
    layout: layout(h, axesOf, slabInfo, roof),
  };
}

/** Where battens of the next layer may join: the centres of the full-height studs of the layer behind. */
function jointCentres(members, H) {
  return [...new Set(members.filter((m) => m.u1 - m.u0 < 100 && m.z1 - m.z0 > H - 200).map((m) => (m.u0 + m.u1) / 2))].sort((a, b) => a - b);
}

/** One wall: begin/end around its framed layers (outside → inside) and its other layers. */
function wall(h, w, A, opens) {
  const { b } = h;
  b.begin(`Wall ${w.id}`, `${w.bu.name}${w.exterior ? '' : ' (interior)'}`);
  const frames = w.layers.filter((l) => l.kind === 'frame');
  const refLayer = frames.find((l) => l.role === 'loadbearing' || l.role === 'partition') ?? frames[0];
  const framed = new Map();
  let prev = null;
  for (const l of frames) {
    const vertical = l.direction !== 'horizontal';
    // backing studs for walls that join: in the innermost vertical frame on that side
    const inner = frames.filter((x) => x.direction !== 'horizontal').pop();
    const backing = l === inner && !w.layers.some((x) => x.kind === 'frame' && x.direction === 'horizontal' && x.p >= l.q) ? w.backing : [];
    let m;
    if (vertical) m = frameVertical(h, w, A, l, opens, { ref: l === refLayer, plates: l.role !== 'service', backing, posts: l === refLayer ? (w.posts ?? []) : [] });
    else m = frameHorizontal(h, w, A, l, opens, prev ? jointCentres(prev.m, h.H) : gridCentres(...extent(w, l), 600));
    // a layer that lies against the one before it is screwed to it where they cross
    if (prev && Math.abs(prev.l.q - l.p) < 0.5 && (!vertical || l.role === 'service')) screwCrossings(A, m, l, prev.m, `${l.role} layer – ${prev.l.role} layer`);
    framed.set(l, m);
    prev = { l, m };
  }
  otherLayers(h, w, A, opens, framed);
  b.end();
  return { ref: framed.get(refLayer), framed, refLayer };
}

/** Screws at the junctions: exterior corners (end stud to end stud) and walls that join another wall (T). */
function joints(h, axesOf, members) {
  const { b, H, walls } = h;
  const zs = [300, H / 2, H - 300];
  for (const w of walls) {
    const A = axesOf[w.id], ref = members.get(w.id).refLayer, ts = Number(ref.stud.split('x')[0]);
    const [u0, u1] = extent(w, ref);
    for (const e of [0, 1]) {
      const J = w.ends[e], dir = e === 0 ? [-1, 0, 0] : [1, 0, 0], uFace = e === 0 ? u0 + ts : u1 - ts;
      if (J.type === 'corner' && !J.through && w.exterior) {
        const v = ref.p + (J.convex ? ts / 2 : ref.t - ts / 2);
        for (const z of zs) A.screw([uFace, v, z], dir, { through: ts, receive: ref.t, penetration: 80, type: 'structural_screw_6', label: `corner: wall ${w.id} – wall ${J.other}`, pair: true });
      }
      // a reflex corner: the end studs of the vertical service layers meet in front of the frames; screw them together
      if (J.type === 'corner' && !J.through && w.exterior && !J.convex) {
        for (const l of members.get(w.id).framed.keys()) if (l.role === 'service' && l.direction !== 'horizontal') {
          const t = Number(l.stud.split('x')[0]), uf = e === 0 ? extent(w, l)[0] + t : extent(w, l)[1] - t;
          for (const z of zs) A.screw([uf, (l.p + l.q) / 2, z], dir, { through: t, receive: t, penetration: 30, type: 'structural_screw_5', label: `corner: service layer ${w.id} – ${J.other}` });
        }
      }
      if (J.type === 'corner' && !J.through && !w.exterior) for (const z of zs) A.screw([uFace, 0, z], dir, { through: ts, receive: ref.t, penetration: 60, type: 'structural_screw_6', label: `corner: wall ${w.id} – wall ${J.other}`, pair: true });
      if (J.type === 'T') {
        // through the plasterboard of the other wall into its backing studs or service battens
        const target = walls.find((x) => x.id === J.other), tm = members.get(target.id);
        const innermost = [...tm.framed.keys()].reduce((x, l) => (l.q > x.q ? l : x));
        const behind = tm.framed.get(innermost);
        const gyp = -J.ext() - Math.max(...[...tm.framed.keys()].map((l) => l.q));   // finished face − face of the framing
        const zRows = behind.filter((m) => m.role === 'batten').map((m) => (m.z0 + m.z1) / 2);
        const zt = [...new Set(zRows.length ? zRows.filter((z) => z > 200 && z < H - 200) : zs)].slice(0, 4);
        for (const z of zt) for (const v of zRows.length ? [0] : [-25, 25]) A.screw([uFace, v, z], dir, { through: ts + Math.max(0, gyp), receive: 45, penetration: 40, type: 'structural_screw_6', label: `wall ${w.id} – wall ${J.other} (through the plasterboard)` });
      }
    }
  }
}

/** Windows and doors of the house as bought units, priced by size. */
function houseUnits(h) {
  const { b } = h;
  for (const [wid, list] of h.openings) for (const o of list) {
    const w = o.width - 20, ht = Math.round(o.height) - 20;     // unit = rough opening − 20 mm
    const id = o.kind === 'window' ? 'window_house' : !o.exterior ? 'door_interior' : o.width >= 1500 ? 'patio_door' : 'door_house';
    b.unit(id, w, ht, `${o.id} in wall ${wid}`);
  }
}

/** What the views need: the plane of each wall, the reference frame extents, openings, depths, rooms. */
function layout(h, axesOf, slabInfo, roof) {
  const wallAxes = {}, frames = {}, openings = {}, spans = {}, exterior = {}, lengths = {}, refLayer = {};
  for (const w of h.walls) {
    const A = axesOf[w.id];
    wallAxes[w.id] = { o: A.p(0, 0, 0), u: A.d(1, 0, 0), v: A.d(0, 1, 0) };
    const ref = w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame');
    frames[w.id] = extent(w, ref);
    refLayer[w.id] = ref.role;
    openings[w.id] = h.openings.get(w.id) ?? [];
    spans[w.id] = [Math.min(...w.layers.map((l) => l.p)), Math.max(...w.layers.map((l) => l.q))];
    exterior[w.id] = w.exterior;
    lengths[w.id] = w.len;
  }
  const xs = h.outline.map((p) => p[0]), ys = h.outline.map((p) => p[1]);
  const rects = roof.rects;
  const roofOutline = rects.length ? [Math.min(...rects.map((r) => r.x0)), Math.min(...rects.map((r) => r.y0)), Math.max(...rects.map((r) => r.x1)), Math.max(...rects.map((r) => r.y1))] : null;
  return { kind: 'house', length: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys), zF: 0, zTop: h.H, frames, openings, wallAxes, spans, exterior, lengths, outline: h.outline, rooms: h.project.building.rooms, slab: slabInfo, roofOutline, roofRects: rects, zRidge: roof.ridgeHeight, refLayer };
}
