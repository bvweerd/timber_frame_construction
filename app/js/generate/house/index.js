// The house generators: plan → roof strips and loads → roof supports (posts of a ridge beam) → openings (headers by
// calculation) → slab → per wall its framed layers and the other layers → junctions (corner and T screws) → roof
// (trusses or rafters on a ridge beam, covering, gables, ceiling) → windows and doors → summary. docs/plan.md §7, §11.
import { axes } from '../../core/builder.js';
import { resolvePlan, extent } from './plan.js';
import { resolveOpenings } from './openings.js';
import { frameVertical, frameHorizontal, screwCrossings, gridCentres } from './frame.js';
import { otherLayers } from './layers.js';
import { slab } from './slab.js';
import { crawlSpace } from './crawl.js';
import { roofStrips, frameOf } from './roofplan.js';
import { houseLoads } from './openings.js';
import { prepareRoof, buildRoof } from './roof.js';
import { stability } from './stability.js';
import { physics } from './physics.js';
import { checkType } from '../summary.js';

/** @param {any} project house project @param {any} rules @param {any} b builder */
export function generateHouse(project, rules, b) {
  const B = project.building, H = B.wallHeight;
  const plan = resolvePlan(project, rules, b);
  const pins = (project.pins ?? []).filter((p) => p && typeof p === 'object');
  const h = { project, rules, b, H, ...plan, doorHead: rules.framing.opening.door_heights_mm[0], pins, pinReport: new Map() };
  const rs = roofStrips(plan.outline, B.roof.ridge ?? 'x');
  h.strips = rs.strips; h.stripError = rs.error;
  againstExisting(h);
  const loads = h.loads = houseLoads(h);
  const R = prepareRoof(h);                         // before the walls: a ridge beam puts posts on them
  h.openings = resolveOpenings(h).openings;
  const openings = h.openings;
  const slabInfo = h.foundation = B.foundation.kind === 'crawl' ? crawlSpace(h) : slab(h);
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
  buildSteps(h);
  // a pin that matched nothing this run (the plan changed) is kept in the project and reported
  for (const p of pins) if (!h.pinReport.has(p.id)) { h.pinReport.set(p.id, 'unused'); b.message('warning', `Pin ${p.id} (${p.kind}, wall ${p.wall}) matches nothing in this plan any more; it is kept – remove it in the wall drawing if it is not needed.`, 'pin.unused'); }
  b.pinReport = Object.fromEntries(h.pinReport);
  footprint(h, roof);
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
  b.infoLine('Plan', `${(plan.area / 1e6).toFixed(1)} m² inside the outline of the framing, wall height ${H} mm`);
  return {
    members: new Map([...members].map(([id, m]) => [id, m.ref])), loads,
    layout: layout(h, axesOf, slabInfo, roof),
  };
}

/** A roof strip whose gable end lies on an existing wall ends there: no overhang, no gable, a flashing. */
function againstExisting(h) {
  const F = frameOf(h.project.building.roof.ridge ?? 'x');
  for (const w of h.existing) {
    const P = F.ac(w.a), Q = F.ac(w.b);
    if (Math.abs(P[0] - Q[0]) > 1) { h.b.message('error', `Existing wall ${w.id} runs along the ridge: a roof against the eaves side of an existing building (a lean-to roof) is not generated yet; turn the ridge across that wall.`, 'roof.existing'); continue; }
    const c0 = Math.min(P[1], Q[1]), c1 = Math.max(P[1], Q[1]);
    for (const s of h.strips) for (const [e, a] of [[0, s.a0], [1, s.a1]]) if (!s.ends[e] && Math.abs(a - P[0]) < 1 && s.c0 > c0 - 1 && s.c1 < c1 + 1) s.ends[e] = { existing: w.id, c0: s.c0, c1: s.c1 };
  }
  // the existing building as a see-through block for orientation (not built, not counted)
  for (const w of h.existing) {
    const o = [-w.v[0], -w.v[1]], P = (u, d, z) => [w.a[0] + w.u[0] * u + o[0] * d, w.a[1] + w.u[1] * u + o[1] * d, z];
    h.b.shape({ name: `Existing building (wall ${w.id}, not part of the work)`, poly: [P(-1000, 0, 0), P(w.len + 1000, 0, 0), P(w.len + 1000, 0, h.H + 1500), P(-1000, 0, h.H + 1500)], n: [o[0], o[1], 0], axis: [w.u[0], w.u[1], 0], t: 300, colour: '#b9b9b9', opacity: 0.35, layer: 'existing' });
  }
  for (const o of h.project.building.openings) if (h.existing.some((w) => w.id === o.wall)) h.b.message('info', `Opening ${o.id} is in the existing wall ${o.wall}: it is not framed here – an opening in a load-bearing existing wall needs its own header, designed by the structural engineer.`, 'opening.existing');
}

/**
 * Byggnadsarea (outside of the exterior walls, cladding included) and the ridge above the ground, checked against the
 * building type. The outline of an orthogonal plan grown by d: A + P·d + 4·d² (four more convex than reflex corners).
 */
function footprint(h, roof) {
  const { b, rules, project, walls } = h;
  const ext = walls.filter((w) => w.exterior);
  const d = ext.length ? Math.max(0, ...ext.map((w) => -Math.min(...w.layers.map((l) => l.p)))) : 0;
  const P = h.outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => h.outline[(i + 1) % h.outline.length][k] - p[k])), 0);
  const m2 = (h.area + P * d + 4 * d * d) / 1e6;
  const ridge = roof.ridgeHeight - (h.foundation?.zGround ?? -rules.framing.house.floor_above_ground_mm);
  checkType(b, rules.buildingTypes[project.settings.buildingType], m2, ridge);
  b.infoLine('Footprint', `${m2.toFixed(1)} m² outside of the walls (byggnadsarea), ridge ${Math.round(ridge)} mm above the ground`);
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
        const target = walls.find((x) => x.id === J.other), tm = target && members.get(target.id);
        if (!tm) continue;                                // against an existing wall: fixed into it on site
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

/** The build sequence of a house, phase by phase (practice: AMA Hus, Svenskt Trä; the order a builder follows). */
function buildSteps(h) {
  const { b, project } = h, B = project.building, ext = h.walls.find((w) => w.exterior)?.bu, rb = B.roof.structure === 'ridge_beam';
  const service = ext?.layers.some((l) => l.kind === 'frame' && l.role === 'service');
  b.step(`Walls: build each wall flat on the slab from its wall drawing (sheets K) – bottom plate on a sill sealer (syllisolering), studs at the marked positions, king and jack studs, headers and sills; square it (equal diagonals), sheath the outside with the wind barrier (joints on studs), raise, plumb and brace; anchor bolts through the bottom plate at ≤ ${h.rules.framing.house.anchor_spacing_mm} c/c; corner and T-junction screws as drawn.`);
  b.step(rb
    ? 'Roof: posts and the limträ ridge beam on their supports (check the bearings), rafters on the wall plate and the beam with rafter hangers or screws as drawn; gable framing.'
    : 'Roof: order the trusses from the truss maker with the truss order (span, pitch, loads); lift them on, set them at the marked spacing, plumb and brace them (temporary and permanent diagonal bracing as the truss maker prescribes), a truss anchor at every bearing.');
  b.step(`Weather-tight: råspont on the ${rb ? 'rafters' : 'trusses'}, underlay, counter battens and battens, ${B.roof.covering.replace(/_/g, ' ')}, ridge, fascia and barge boards, eaves ventilation; then the windows and doors in the openings (wedges, frame screws, sealing strip, flashing) – the house is closed before the insulation goes in.`);
  b.step('Cladding: cavity battens on the wind barrier, cladding from the bottom up with an insect mesh at the bottom of the cavity, corner boards, window and door trims; paint or stain.');
  b.step(`Insulation and vapour barrier: mineral wool in the walls without gaps, the vapour barrier (ångspärr) on the warm side with taped laps and sealed penetrations, lapped onto the ceiling barrier${service ? ', then the service cavity (installationsskikt) battens with insulation – cables and boxes go here, not through the barrier' : ''}.`);
  b.step(rb ? 'Sloping ceiling: insulation between the rafters with the ventilated gap above, vapour barrier, battens, plasterboard.' : 'Ceiling: vapour barrier under the trusses, ceiling battens (glespanel), plasterboard; loose-fill insulation in the attic by the installer, eaves vents kept open.');
  b.step('Finishing: plasterboard on the walls (joints on studs, two layers where fire or wet rooms ask for it), interior doors, wet rooms by a certified installer (Säker Vatten / BKR), the electrical installation by an authorised electrician (see home_electrical_plans).');
}

/** Windows and doors of the house as bought units, priced by size. */
function houseUnits(h) {
  const { b } = h;
  for (const [wid, list] of h.openings) for (const o of list) {
    const w = o.width - 20, ht = Math.round(o.height) - 20;     // unit = rough opening − 20 mm
    const heated = h.project.heated;
    const id = o.product ?? (o.kind === 'window' ? (heated ? 'window_house' : 'window_unheated') : !o.exterior ? 'door_interior' : !heated ? 'door_unheated' : o.width >= 1500 ? 'patio_door' : 'door_house');
    b.unit(id, w, ht, `${o.id} in wall ${wid}`);
  }
}

const rules0 = (h) => h.rules.framing.house;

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
  return { kind: 'house', length: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys), zF: 0, zTop: h.H, frames, openings, wallAxes, spans, exterior, lengths, outline: h.outline, rooms: h.project.building.rooms, slab: slabInfo, roofOutline, roofRects: rects, zRidge: roof.ridgeHeight, refLayer, groundZ: slabInfo?.zGround ?? -rules0(h).floor_above_ground_mm, existing: h.existing.map((w) => ({ id: w.id, a: w.a, b: w.b, v: w.v })) };
}
