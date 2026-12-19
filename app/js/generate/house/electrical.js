// The electrical points of home_electrical_plans in the framing (phase 10, docs/electrical.md): every wall point is
// a box (apparatdosa) in the innermost framed layer on its side of the wall – the service cavity of an exterior wall
// when there is one, else the main frame behind the vapour barrier – and a conduit that drops to it from above
// (förtrådat rör from the attic or the floor above, the common way in a Swedish timber house). The boxes are checked
// against the framing: a box that hits a stud, batten or noggin is a warning with the nearest free place, a box in an
// opening an error, a box through the vapour barrier a warning (airtight boxes, sealed conduits); the drop gets a hole
// or a notch in every member it crosses. Nothing is moved: the electrical plan decides where a point goes (rule 3).
// Results: b.electrical { boxes, holes }, drawn in the wall drawings and the floor plan.
import { inside, partBounds } from '../../core/geometry.js';

const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];

/**
 * @param {any} h the context of the ground storey (h.levels: every storey) @param {Record<string, any>} axesOf
 */
export function electrical(h, axesOf) {
  const { b, project, rules } = h, E = rules.framing.house.electrical, pts = project.building.electrical?.points ?? [];
  if (!pts.length) return;
  const levels = h.levels ?? [h], r = E.box_mm / 2, boxes = [], holes = [], lost = [], airtight = [], outside = [], side = [];
  let ceiling = 0;
  // the parts of each wall, by the element they were made for
  const partsOf = new Map();
  for (const d of b.parts) { const m = /^wall\/([^/]+)\//.exec(d.element ?? ''); if (m) { if (!partsOf.has(m[1])) partsOf.set(m[1], []); partsOf.get(m[1]).push(d); } }
  for (const p of pts) {
    if (!p.wall) { ceiling++; continue; }
    const lv = levels[p.storey ?? 0] ?? h, w = lv.walls.find((x) => x.id === p.wall), A = axesOf[p.wall];
    if (!w || !A) { lost.push(p.id); continue; }
    const frames = w.layers.filter((l) => l.kind === 'frame'), left = [-w.u[1], w.u[0]];
    const toHigh = p.face * Math.sign(dot2(left, w.v)) > 0;          // facing +v (the inside of an exterior wall)
    if (w.exterior && !toHigh) { outside.push(p.id); continue; }
    // the layer the box sits in: the innermost frame on its side; its depth from that face
    const l = toHigh ? frames.reduce((a, c) => (c.q > a.q ? c : a)) : frames.reduce((a, c) => (c.p < a.p ? c : a));
    const v0 = toHigh ? Math.max(l.p, l.q - E.box_depth_mm) : l.p, v1 = toHigh ? l.q : Math.min(l.q, l.p + E.box_depth_mm);
    const parts = partsOf.get(p.wall) ?? [], openings = lv.openings.get(p.wall) ?? [];
    const hits = (u, z) => {
      for (const d of parts) for (const du of [-r - E.clearance_mm, 0, r + E.clearance_mm]) for (const dz of [-r - E.clearance_mm, 0, r + E.clearance_mm]) for (const v of [v0 + 2, v1 - 2]) {
        if (inside(d, A.p(u + du, v, z + dz), 0.1)) return d;
      }
      return null;
    };
    const box = { id: p.id, type: p.type, wall: p.wall, storey: p.storey ?? 0, u: p.u, z: p.z, layer: l.role, v: [v0, v1], ok: true };
    boxes.push(box);
    const inOpening = openings.find((o) => p.u > o.u0 - r && p.u < o.u1 + r && p.z > o.z0 - r && p.z < o.z1 + r);
    if (inOpening) { box.ok = false; b.message('error', `Electrical point ${p.id} (${p.type}) on wall ${p.wall} lies in opening ${inOpening.id}: move it in the electrical plan.`, 'electrical.box'); continue; }
    const hit = hits(p.u, p.z);
    if (hit) {
      box.ok = false; box.hit = hit.name;
      // the nearest place along the wall where the box is clear (looked up, not applied)
      let free = null;
      for (let k = 5; k <= 400 && free == null; k += 5) for (const s of [-1, 1]) if (free == null && !hits(p.u + s * k, p.z) && !openings.some((o) => p.u + s * k > o.u0 - r && p.u + s * k < o.u1 + r && p.z > o.z0 - r && p.z < o.z1 + r)) free = s * k;
      b.message('warning', `Electrical point ${p.id} (${p.type}) on wall ${p.wall} at ${Math.round(p.u)} mm from its start, ${Math.round(p.z)} high: its box hits the ${hit.name.toLowerCase()}${free != null ? ` – the nearest free place is ${Math.abs(free)} mm to the ${free < 0 ? 'start' : 'end'} of the wall` : ''}. Move the point in the electrical plan, or pin the stud in the wall drawing.`, 'electrical.box');
    }
    if (w.exterior && w.bu?.heated && l.role !== 'service') airtight.push(p.id);   // an unheated wall has no vapour barrier
    // the conduit drops from the top of the wall: blocked by an opening above the box (fed from the side then)
    if (!box.ok) continue;                                   // no conduit to a box that has to move
    if (openings.some((o) => p.u > o.u0 && p.u < o.u1 && o.z0 > p.z)) { side.push(p.id); continue; }
    drop(h, { p, A, parts, l, v: (v0 + v1) / 2, from: p.z + r, holes, E });
  }
  if (lost.length) b.message('warning', `Electrical points on walls that are not in this plan any more: ${lost.join(', ')} – import the electrical plan again or remove them.`, 'electrical.wall');
  if (airtight.length) b.message('warning', `${airtight.length} electrical boxes in exterior walls without a service cavity go through the vapour barrier (${airtight.join(', ')}): use airtight boxes (lufttäta apparatdosor) and seal every conduit, or choose a build-up with a service cavity (BBR 6:255, airtightness; practice).`, 'electrical.airtight');
  if (outside.length) b.message('info', `${outside.length} points on the outside of the exterior walls (${outside.join(', ')}): their boxes sit on a mounting block in the cladding; the conduit through the wall is sealed in the wind barrier and the vapour barrier.`, 'electrical.outside');
  if (side.length) b.message('info', `${side.length} points under an opening (${side.join(', ')}): fed along the wall from the side, through the studs beside the opening (holes drilled by the electrician, in the middle of the stud).`, 'electrical.side');
  if (ceiling) b.message('info', `${ceiling} ceiling points: airtight ceiling boxes (lufttäta takdosor) where they pass the vapour barrier of the ceiling, the conduits above it.`, 'electrical.ceiling');
  const inService = boxes.filter((x) => x.layer === 'service').length;
  b.infoLine('Electrical', `${boxes.length} wall boxes from the electrical plan (${inService} in the service cavity), ${holes.filter((x) => x.kind === 'hole').length} holes Ø ${E.conduit_hole_mm} and ${holes.filter((x) => x.kind === 'notch').length} notches for the conduits; see the wall drawings`);
  h.electricalStep = (`Electrical rough-in (by the authorised electrician, before the plasterboard): ${boxes.length} wall boxes at the marked places, the conduits from above through the holes and notches of the wall drawings (Ø ${E.conduit_hole_mm}); ${airtight.length ? 'airtight boxes and sealed conduits where they pass the vapour barrier; ' : ''}inspection before the walls are closed.`);   // in the build sequence before the finishing (index.js buildSteps)
  b.electrical = { boxes, holes };
}

/** The holes of one drop: every member of the wall the conduit crosses from the box up to the top of the wall. */
function drop(h, { p, A, parts, l, v, from, holes, E }) {
  const top = Math.max(...parts.map((d) => partBounds(d)[2][1])) - (A.p(0, 0, 0)[2]);
  let cur = null;
  for (let z = from + 1; z <= top + 1; z += 4) {
    const d = parts.find((x) => inside(x, A.p(p.u, v, z), 0.1));
    if (d && d === cur?.d) { cur.z1 = z; continue; }
    if (cur) holes.push(hole(cur, p, l, E));
    cur = d ? { d, z0: z, z1: z } : null;
  }
  if (cur) holes.push(hole(cur, p, l, E));
}

/** A hole through a member, or a notch where a hole would take more than its share of the width. */
function hole({ d, z0, z1 }, p, l, E) {
  const width = l.q - l.p, kind = E.conduit_hole_mm <= E.max_hole_ratio * width ? 'hole' : 'notch';
  return { wall: p.wall, point: p.id, storey: p.storey ?? 0, u: p.u, z0: Math.round(z0), z1: Math.round(z1), d: E.conduit_hole_mm, member: d.name, kind };
}
