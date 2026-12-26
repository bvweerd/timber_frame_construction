// The electrical points of home_electrical_plans in the framing (phase 10, docs/electrical.md): every wall point is
// a box (apparatdosa) in the innermost framed layer on its side of the wall – the service cavity of an exterior wall
// when there is one, else the main frame behind the vapour barrier – and a conduit that drops to it from above
// (förtrådat rör from the attic or the floor above, the common way in a Swedish timber house). The boxes are checked
// against the framing: a box that hits a stud, batten or noggin is a warning with the nearest free place, a box in an
// opening an error, a box through the vapour barrier a warning (airtight boxes, sealed conduits); the drop gets a hole
// or a notch in every member it crosses. A box under an opening is fed sideways: a horizontal run at the height of the
// box through the studs beside the opening (holes centred in the depth of the stud) to the first stud bay clear of the
// opening, and from there the drop. Every storey: a point carries its storey (import/electrical.js fromProject).
// Ceiling points: a ceiling box (takdosa) between the ceiling battens (glespanel) of a flat ceiling, screwed to the side
// of a batten or to a bridge of batten between two of them; a box that hits a batten is a warning with the nearest free
// place. Nothing is moved: the electrical plan decides where a point goes (rule 3).
// Results: b.electrical { boxes, holes, ceiling }, drawn in the wall drawings and the floor plan.
import { conduits } from './conduits.js';
import { storeyCeiling } from './floorceiling.js';
import { inside, partBounds } from '../../core/geometry.js';
import { frameOf } from './roofplan.js';

const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];

/**
 * @param {any} h the context of the ground storey (h.levels: every storey) @param {Record<string, any>} axesOf
 */
export function electrical(h, axesOf) {
  const { b, project, rules } = h, E = rules.framing.house.electrical, pts = project.building.electrical?.points ?? [];
  if (!pts.length) return;
  const levels = h.levels ?? [h], r = E.box_mm / 2, boxes = [], holes = [], lost = [], airtight = [], outside = [], side = [], ceilingPts = [];
  // the parts of each wall, by the element they were made for
  const partsOf = new Map();
  for (const d of b.parts) { const m = /^wall\/([^/]+)\//.exec(d.element ?? ''); if (m) { if (!partsOf.has(m[1])) partsOf.set(m[1], []); partsOf.get(m[1]).push(d); } }
  for (const p of pts) {
    if (!p.wall) { ceilingPts.push(p); continue; }
    const lv = levels[p.storey ?? 0] ?? h, w = lv.walls.find((x) => x.id === p.wall), A = axesOf[p.wall];
    if (!w || !A) { lost.push(p.id); continue; }
    const toHigh = p.face * Math.sign(dot2([-w.u[1], w.u[0]], w.v)) > 0;          // facing +v (the inside of an exterior wall)
    if (w.exterior && !toHigh) { outside.push(p.id); continue; }
    const { l, v0, v1, hits } = placeIn(w, A, partsOf.get(p.wall) ?? [], toHigh, E), parts = partsOf.get(p.wall) ?? [], openings = lv.openings.get(p.wall) ?? [];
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
    // holes are drilled in the middle of the depth of the member (rules framing.house.electrical)
    const vc = (l.p + l.q) / 2;
    if (openings.some((o) => p.u > o.u0 && p.u < o.u1 && o.z0 > p.z)) {
      const run = sideways({ p, w, A, parts, openings, v: vc, r, E });
      if (!run) { side.push(p.id); continue; }
      box.run = { u: run.u, z: run.z };
      for (const x of run.crossings) holes.push(hole({ d: x.d, z0: run.z, z1: run.z }, p, l, E, { u: x.u, run: 'horizontal' }));
      drop(h, { p, u: run.u, A, parts, l, v: vc, from: run.z + E.conduit_hole_mm, holes, E });
      continue;
    }
    drop(h, { p, u: p.u, A, parts, l, v: vc, from: p.z + r, holes, E });
  }
  const ceiling = ceilingBoxes(h, ceilingPts);
  if (lost.length) b.message('warning', `Electrical points on walls that are not in this plan any more: ${lost.join(', ')} – import the electrical plan again or remove them.`, 'electrical.wall');
  if (airtight.length) b.message('warning', `${airtight.length} electrical boxes in exterior walls without a service cavity go through the vapour barrier (${airtight.join(', ')}): use airtight boxes (lufttäta apparatdosor) and seal every conduit, or choose a build-up with a service cavity (airtightness, practice).`, 'electrical.airtight');
  if (outside.length) b.message('info', `${outside.length} points on the outside of the exterior walls (${outside.join(', ')}): their boxes sit on a mounting block in the cladding; the conduit through the wall is sealed in the wind barrier and the vapour barrier.`, 'electrical.outside');
  if (side.length) b.message('info', `${side.length} points under an opening with no stud bay beside it within ${E.side_run_max_mm} mm (${side.join(', ')}): fed along the wall from the side by the electrician, through the studs beside the opening (holes in the middle of the stud).`, 'electrical.side');
  const inService = boxes.filter((x) => x.layer === 'service').length, fedSide = boxes.filter((x) => x.run).length, levelsUsed = new Set(boxes.map((x) => x.storey)).size;
  b.infoLine('Electrical', `${boxes.length} wall boxes from the electrical plan (${inService} in the service cavity${levelsUsed > 1 ? `, on ${levelsUsed} storeys` : ''}${fedSide ? `, ${fedSide} fed sideways under an opening` : ''}), ${holes.filter((x) => x.kind === 'hole').length} holes Ø ${E.conduit_hole_mm} and ${holes.filter((x) => x.kind === 'notch').length} notches for the conduits; ${ceiling.length} ceiling boxes; see the wall drawings`);
  const bridges = ceiling.filter((x) => x.fix === 'bridge').length;
  h.electricalStep = (`Electrical rough-in (by the authorised electrician, before the plasterboard): ${boxes.length} wall boxes at the marked places, the conduits from above through the holes and notches of the wall drawings (Ø ${E.conduit_hole_mm})${fedSide ? ', under an opening sideways at the height of the box' : ''}; ${ceiling.length ? `${ceiling.length} ceiling boxes between the ceiling battens${bridges ? ` (${bridges} on a bridge of batten)` : ''}; ` : ''}${airtight.length ? 'airtight boxes and sealed conduits where they pass the vapour barrier; ' : ''}inspection before the walls and ceilings are closed.`);   // in the build sequence before the finishing (index.js buildSteps)
  b.electrical = { boxes, holes, ceiling, conduits: conduits(h, { boxes, ceiling }, axesOf) };
}

/**
 * Where a box sits in a wall: the innermost framed layer on its side, its depth from that face, and the member it hits
 * at u, z (null: clear). @param {any} w @param {any} A its axes @param {any[]} parts of the wall @param {boolean} toHigh facing +v
 */
function placeIn(w, A, parts, toHigh, E) {
  const frames = w.layers.filter((l) => l.kind === 'frame'), r = E.box_mm / 2;
  const l = toHigh ? frames.reduce((a, c) => (c.q > a.q ? c : a)) : frames.reduce((a, c) => (c.p < a.p ? c : a));
  const v0 = toHigh ? Math.max(l.p, l.q - E.box_depth_mm) : l.p, v1 = toHigh ? l.q : Math.min(l.q, l.p + E.box_depth_mm);
  const hits = (u, z) => {
    for (const d of parts) for (const du of [-r - E.clearance_mm, 0, r + E.clearance_mm]) for (const dz of [-r - E.clearance_mm, 0, r + E.clearance_mm]) for (const v of [v0 + 2, v1 - 2]) {
      if (inside(d, A.p(u + du, v, z + dz), 0.1)) return d;
    }
    return null;
  };
  return { l, v0, v1, hits };
}

/** The same for a wall by its id and storey; null when the wall is not there. */
export function boxPlace(h, axesOf, id, storey, toHigh) {
  const w = h.levels[storey]?.walls.find((x) => x.id === id), A = axesOf[id];
  return w && A ? placeIn(w, A, h.b.parts.filter((d) => d.element?.startsWith(`wall/${id}/`)), toHigh, h.rules.framing.house.electrical) : null;
}

/**
 * The horizontal run of a box under an opening: at the height of the box (or a little above or below it, where that
 * height runs along a horizontal member) to the first place beside the opening where the conduit can drop from the
 * top of the wall – a stud bay clear of every opening above – on the side with the shorter run. Null when there is
 * none within E.side_run_max_mm. @returns {{ u: number, z: number, crossings: { u: number, d: any }[] }|null}
 */
function sideways({ p, w, A, parts, openings, v, r, E }) {
  const at = (u, z) => parts.find((d) => inside(d, A.p(u, v, z), 0.1));
  const above = (u, z) => openings.some((o) => u > o.u0 - r && u < o.u1 + r && o.z1 > z);
  // the members crossed between u0 and u1 at height z; null when the run would go along a member
  const cross = (u0, u1, z) => {
    const out = [];
    let cur = null;
    for (let u = Math.min(u0, u1); u <= Math.max(u0, u1); u += 3) {
      const d = at(u, z);
      if (d && d === cur?.d) { cur.u1 = u; continue; }
      if (cur) out.push(cur);
      cur = d ? { d, u0: u, u1: u } : null;
    }
    if (cur) out.push(cur);
    return out.some((x) => x.u1 - x.u0 > E.side_member_max_mm) ? null : out.map((x) => ({ d: x.d, u: Math.round((x.u0 + x.u1) / 2) }));
  };
  const top = Math.max(...parts.map((d) => partBounds(d)[2][1])) - A.p(0, 0, 0)[2];
  const upClear = (u, z) => {
    let prev = null;
    for (let zz = z; zz <= top; zz += E.side_member_max_mm / 2) { const d = at(u, zz); if (d && d === prev) return false; prev = d; }
    return true;
  };
  let best = null;
  for (const z of [p.z, p.z + r / 2, p.z - r / 2]) {
    for (const s of [-1, 1]) {
      for (let k = 5; k <= E.side_run_max_mm; k += 5) {
        const u = p.u + s * k;
        if (u < r || u > w.len - r) break;
        // a stud bay clear of every opening above: the drop from there to the top does not run along a member
        if (above(u, z) || !upClear(u, z)) continue;
        const crossings = cross(p.u, u, z);
        if (crossings && (!best || k < best.k)) best = { k, u, z, crossings };
        break;
      }
    }
    if (best) break;
  }
  return best && { u: best.u, z: Math.round(best.z), crossings: best.crossings };
}

/**
 * Ceiling boxes (takdosor) of the ceiling points: each storey's ceiling – under the floor above, under the trusses
 * of the top storey – is battened (glespanel) across the joists or the bottom chords, the first batten against the
 * inside of the exterior wall and then c/c of the rules. A box goes between two battens, screwed to the side of one
 * (within E.ceiling_fix_mm of it) or to a bridge of batten between them; a box that hits a batten is a warning with the
 * nearest free place (not moved). Under a sloping ceiling the battens lie across the rafters, spaced up the slope from
 * the inside of the eaves wall (sloped()); under the ceiling of a dormer: not checked (info).
 */
function ceilingBoxes(h, pts) {
  const { b, project, rules } = h, E = rules.framing.house.electrical, out = [], levels = h.levels ?? [h], R = E.ceiling_box_mm / 2;
  const roof = project.building.roof, vault = ['ridge_beam', 'rafter_tie', 'attic_truss'].includes(roof.structure), heated = !!h.walls.find((x) => x.exterior)?.bu?.heated;
  const sloping = [], outside = [], inStairs = [], airtight = [], hits = [], noStorey = [];
  const name = (k) => (k ? 'upper storey' : 'ground storey');
  for (const p of pts) {
    const k = p.storey ?? 0, lv = levels[k];
    if (!lv) { noStorey.push(p.id); continue; }
    const top = k === levels.length - 1, P = [p.x, p.y];
    if (!inPoly(P, h.outline)) { outside.push(p.id); continue; }
    const st = !top ? h.floor?.stairs?.rect : null;
    if (st && P[0] > st[0] && P[0] < st[2] && P[1] > st[1] && P[1] < st[3]) { inStairs.push(p.id); continue; }
    const box = { id: p.id, type: p.type, storey: k, x: p.x, y: p.y, ok: true };
    out.push(box);
    // the battens: across the joists of the floor above, across the bottom chords of the trusses, or under a sloping
    // ceiling across the rafters (along the ridge), spaced up the slope from the inside of the eaves wall
    const C = top ? rules.framing.house_roof.ceiling : storeyCeiling(rules, h.project);
    const [bt, bw] = C.batten.split('x').map(Number), sp = C.batten_spacing_mm;
    const F = top ? frameOf(roof.ridge ?? 'x') : h.floor.F;          // battens along a, spaced in c
    const cs = h.outline.map((q) => F.ac(q)[1]), D = innerDepth(h), c0 = Math.min(...cs) + D, c1 = Math.max(...cs) - D, [a, c] = F.ac(P);
    const slope = top && vault ? sloped(h, F, a, c, c0, c1) : null;
    if (slope?.dormer) { box.fix = 'sloping'; sloping.push(p.id); if (heated) airtight.push(p.id); continue; }
    // in the frame of the battens: g along their spacing, from g0 to g1 (up the slope, or across a flat ceiling)
    const { g0, g1, g } = slope ?? { g0: c0, g1: c1, g: c };
    const centres = [];
    for (let x = g0 + bw / 2; x < g1 - bw / 2; x += sp) centres.push(x);
    if (!slope || slope.flat) centres.push(g1 - bw / 2);            // the last one against the far wall (or the edge of the flat strip)
    const near = centres.reduce((x, y) => (Math.abs(y - g) < Math.abs(x - g) ? y : x));
    const gap = Math.abs(g - near) - bw / 2 - R;                     // from the edge of the box to the side of the batten
    box.z = Math.round((lv.z ?? 0) + (top ? lv.H + (slope ? slope.rise : 0) : h.floor.z0 - (lv.z ?? 0)) - bt);
    const back = (x) => (slope ? slope.c(x) : x);                    // a place in the batten frame back to c of the plan
    box.c = Math.round(c); box.batten = Math.round(back(near));     // across the battens (the c of the batten frame)
    if (slope) box.slope = true;
    if (top && heated && E.ceiling_box_depth_mm > bt) airtight.push(p.id);   // through the vapour barrier over the battens
    if (gap < 0) {
      const dir = g < near ? -1 : 1, to = F.xy(a, back(near + dir * (bw / 2 + R + E.clearance_mm)), 0).slice(0, 2).map(Math.round);
      box.ok = false; box.fix = null; box.free = to;
      hits.push(`${p.id} (${p.type}, ${name(k)}) ${Math.round(-gap + E.clearance_mm)} mm to (${to.join(', ')})`);
      continue;
    }
    box.fix = gap <= E.ceiling_fix_mm ? 'batten' : 'bridge';
  }
  const bridges = out.filter((x) => x.fix === 'bridge').length;
  if (hits.length) b.message('warning', `${hits.length} ceiling boxes hit a ceiling batten (glespanel, the first against the inside of the exterior wall, then c/c of the rules) – the nearest free place against the side of the batten: ${hits.join('; ')}. Move the points in the electrical plan.`, 'electrical.ceilingBox');
  if (bridges) b.quantity('batten_28x70', (bridges * storeyCeiling(rules, h.project).batten_spacing_mm) / 1000, `${bridges} bridges between the ceiling battens for ceiling boxes`);
  if (noStorey.length) b.message('warning', `Ceiling points of a storey this house does not have: ${noStorey.join(', ')} – add the storey, or remove them in the electrical plan.`, 'electrical.ceilingStorey');
  if (outside.length) b.message('warning', `Ceiling points outside the plan of their storey: ${outside.join(', ')} – move them in the electrical plan.`, 'electrical.ceilingOutside');
  if (inStairs.length) b.message('warning', `Ceiling points in the stairs opening: ${inStairs.join(', ')} – there is no ceiling there; move them in the electrical plan (a pendant over the stairs hangs from the ceiling of the upper storey).`, 'electrical.ceilingStairs');
  if (sloping.length) b.message('info', `${sloping.length} ceiling points under the ceiling of a dormer (${sloping.join(', ')}): not checked against its battens – the ceiling box on a batten under the dormer rafters, or on a bridge between them.`, 'electrical.ceilingSloping');
  if (out.length) b.message('info', `${out.length} ceiling boxes (takdosor, Ø ${E.ceiling_box_mm}, ${E.ceiling_box_depth_mm} deep) between the ceiling battens: ${out.filter((x) => x.fix === 'batten').length} screwed to the side of a batten, ${bridges} on a bridge of batten between two${airtight.length ? `; ${airtight.length} pass the vapour barrier of the ceiling (${airtight.join(', ')}): airtight ceiling boxes (lufttäta takdosor), conduits sealed` : ''}.`, 'electrical.ceiling');
  return out;
}

/**
 * A ceiling point under the sloping ceiling of the top storey: the ceiling rises from the inside of the nearer eaves
 * wall (c0 or c1, at the wall height) at the pitch of the roof, the battens across the rafters spaced along the slope
 * from there; under collar ties a flat strip in the middle, its battens from its edge. Over a dormer its own ceiling:
 * not checked ({ dormer }). Returns the batten frame { g0, g1, g, c(g) → c, flat, rise }.
 */
function sloped(h, F, a, c, c0, c1) {
  const { ca, dormers, flats } = h.slope ?? { ca: 1, dormers: [] }, flat = (flats?.length > 1 && flats.find((x) => a > x.a0 && a < x.a1)?.flat) || (flats?.length > 1 ? null : h.slope?.flat ?? null), tan = Math.sqrt(1 / (ca * ca) - 1), mid = (c0 + c1) / 2, side = c < mid ? -1 : 1;
  if (dormers.some((d) => d.sd === side && a > d.a0 && a < d.a1)) return { dormer: true };
  const half = flat ? flat.width / 2 : 0;
  if (flat && Math.abs(c - mid) < half) return { g0: mid - half, g1: mid + half, g: c, c: (x) => x, flat: true, rise: (mid - half - c0) * tan };
  const e = side < 0 ? c0 : c1, run = Math.abs(c - e), top = (mid - half - c0) / ca;    // along the slope from the eaves wall
  return { g0: 0, g1: top, g: run / ca, c: (x) => e - side * x * ca, flat: false, rise: run * tan };
}

/** The depth of the exterior walls inside their line, to the inside of the innermost frame (where the battens start). */
function innerDepth(h) {
  const w = h.walls.find((x) => x.exterior);
  return w ? Math.max(...w.layers.filter((l) => l.kind === 'frame').map((l) => l.q)) : 0;
}

/** Is P inside the polygon (ray casting)? */
function inPoly(P, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > P[1]) !== (yj > P[1]) && P[0] < ((xj - xi) * (P[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The holes of one drop: every member of the wall the conduit crosses from the box up to the top of the wall. */
function drop(h, { p, u, A, parts, l, v, from, holes, E }) {
  const top = Math.max(...parts.map((d) => partBounds(d)[2][1])) - (A.p(0, 0, 0)[2]);
  let cur = null;
  for (let z = from + 1; z <= top + 1; z += 4) {
    const d = parts.find((x) => inside(x, A.p(u, v, z), 0.1));
    if (d && d === cur?.d) { cur.z1 = z; continue; }
    if (cur) holes.push(hole(cur, p, l, E, { u }));
    cur = d ? { d, z0: z, z1: z } : null;
  }
  if (cur) holes.push(hole(cur, p, l, E, { u }));
}

/**
 * A hole through a member, in the middle of the depth of its layer, or a notch where a hole would take more than its
 * share of that depth (rules framing.house.electrical max_hole_ratio).
 */
function hole({ d, z0, z1 }, p, l, E, { u, run = 'vertical' }) {
  const width = l.q - l.p, kind = E.conduit_hole_mm <= E.max_hole_ratio * width ? 'hole' : 'notch';
  return { wall: p.wall, point: p.id, storey: p.storey ?? 0, u: Math.round(u), v: Math.round((l.p + l.q) / 2), z0: Math.round(z0), z1: Math.round(z1), d: E.conduit_hole_mm, member: d.name, kind, run };
}
