// House plan: every wall with its layers across the wall (depth p..q from the line, positive inwards), the exterior
// loop and its orientation, and the junctions at the wall ends: exterior corners (convex or concave), T-junctions of
// a wall ending on another wall, and corners of two interior walls. From the junctions follows, per layer, how far
// the layer runs at each end (`ext`), so double framing and the service cavity close at the corners without overlap.
// docs/plan.md §6 (build-ups) and §7.1 (junctions).

import { layerDepth, resolveLayers, wallBuildUp } from '../../core/buildups.js';

/** The reference frame of a wall: its load-bearing (or partition) frame, else its first frame. @param {any} w */
export const refOf = (w) => w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame');

const EPS = 1;
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const len2 = (a) => Math.hypot(a[0], a[1]);
const same = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** Material id in the catalogue for a sheet, insulation or membrane layer. */
export function materialId(cat, l, depth = layerDepth(l)) {
  if (l.kind === 'cladding') return `cladding_panel_${l.board}`;
  if (l.kind === 'membrane') return l.material;
  const m = l.kind === 'frame' ? l.insulation : l.material;
  if (!m) return null;
  return cat.material(`${m}_${Math.round(depth)}`) ? `${m}_${Math.round(depth)}` : cat.material(m) ? m : `${m}_${Math.round(depth)}`;
}

/**
 * @param {any} project house project @param {any} rules @param {any} b builder
 * @returns {any} { walls, outline, ccw, existing, area }: walls are types.d.ts ResolvedWall
 */
export function resolvePlan(project, rules, b, { outline: given } = /** @type {{ outline?: number[][] }} */ ({})) {
  const B = project.building;
  // an inner wall line with a beam under the floor instead of the wall (floorbeam.js) is no wall: kept apart
  const all = B.walls.map((w) => {
    const { id: buId, bu } = wallBuildUp(B, rules.buildUps, w);
    if (!bu) throw new Error(`Build-up ${buId} of wall ${w.id} is not in rules/buildups.yaml`);
    const d = sub2(w.b, w.a), L = len2(d), u = [d[0] / L, d[1] / L];
    const layers = resolveLayers(bu);
    return { ...w, buId, bu, len: L, u, layers, ends: [null, null], backing: [], userLoadBearing: w.loadBearing };   // the user's choice, kept apart from what the generators add
  });
  const beams = all.filter((w) => w.beam && !w.exterior), walls = all.filter((w) => !beams.includes(w));
  // exterior loop: chain the walls by their end points, orientation from the signed area
  const ext = walls.filter((w) => w.exterior);
  const outline = [], used = new Set();
  let cur = ext[0], at = cur?.a;
  while (cur && !used.has(cur)) {
    used.add(cur);
    const far = same(cur.a, at) ? cur.b : cur.a;
    outline.push(at);
    at = far;
    cur = ext.find((w) => !used.has(w) && (same(w.a, at) || same(w.b, at)));
  }
  if (given) outline.splice(0, outline.length, ...given);     // an open storey (gables only, under a tie roof): the outline below
  else if (ext.length && (used.size !== ext.length || !same(at, outline[0]))) b.message('error', 'The exterior walls do not form one closed loop.', 'plan.loop');
  const area = outline.reduce((s, p, i) => { const q = outline[(i + 1) % outline.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const ccw = area > 0;
  for (const w of walls) {
    const left = [-w.u[1], w.u[0]];
    // inward normal: exterior walls towards the inside of the loop; interior walls their left side
    let inward = left;
    if (w.exterior && w.inward) inward = w.inward;                // a wall that is not an edge of the outline (a dormer front)
    else if (w.exterior) {
      const forward = outline.some((p, i) => same(p, w.a) && same(outline[(i + 1) % outline.length], w.b));
      inward = (forward === ccw) ? left : [-left[0], -left[1]];
    }
    w.v = inward;
  }
  junctions(walls, B.roof.ridge ?? 'x', b, !!given);
  // an existing wall (an extension against a house) closes the loop but is not built: the new walls end on its face
  const existing = walls.filter((w) => w.exterior && w.existing);
  if (existing.length && existing.length === ext.length) b.message('error', 'Every exterior wall is marked existing: nothing to build.', 'plan.existing');
  return { walls: walls.filter((w) => !existing.includes(w)), beams, existing, outline, ccw, area: Math.abs(area) };
}

/** Is point p on wall w (between its ends, on its line)? Returns the u along the wall or null. */
function onWall(w, p) {
  const r = sub2(p, w.a), u = dot2(r, w.u), off = Math.abs(r[0] * w.u[1] - r[1] * w.u[0]);
  return off < EPS && u > -EPS && u < w.len + EPS ? u : null;
}

/**
 * The layer of the other wall that layer l meets at a corner: the same one, which lies deeper where only one of the
 * two walls has OSB on its studs; the OSB of one wall ends on the frame of the other. @returns {{ p: number, q: number }}
 */
function mate(w, l, other) {
  const own = w.layers.filter((x) => !x.bracing), its = other.layers.filter((x) => !x.bracing);
  if (own.length !== its.length || w.layers.length === other.layers.length) return l;
  if (l.bracing) { const f = other.layers.find((x) => x.role === 'loadbearing'); return { p: f.q, q: f.q }; }
  return its[own.indexOf(l)];
}

/** Junctions at every wall end and the extension of each layer there. */
function junctions(walls, ridge, b, open = false) {
  const alongRidge = (w) => Math.abs(ridge === 'x' ? w.u[0] : w.u[1]) > 0.5;
  const depthOf = (w) => ({ lo: Math.min(...w.layers.map((l) => l.p)), hi: Math.max(...w.layers.map((l) => l.q)) });
  for (const w of walls) {
    if (w.existing && w.exterior) { w.ends = [{ type: 'free', ext: () => 0 }, { type: 'free', ext: () => 0 }]; continue; }
    for (const e of [0, 1]) {
      const P = e === 0 ? w.a : w.b, away = e === 0 ? w.u : [-w.u[0], -w.u[1]];   // into the wall from this end
      const other = walls.find((o) => o !== w && (same(o.a, P) || same(o.b, P)) && Math.abs(dot2(o.u, w.u)) < 0.01);
      if (other && w.exterior && other.exterior && other.existing) {
        // against the existing building: every layer ends on its face (the line), sealed and flashed there
        w.ends[e] = { type: 'existing', other: other.id, ext: () => 0 };
        continue;
      }
      if (other && w.exterior && other.exterior) {
        // the other wall leaves P in direction d; convex when it goes to the inside of this wall
        const d = same(other.a, P) ? other.u : [-other.u[0], -other.u[1]];
        const convex = dot2(d, w.v) > 0, through = alongRidge(w);
        w.ends[e] = { type: 'corner', other: other.id, convex, through, ext: (l) => { const m = mate(w, l, other); return through ? (convex ? -m.p : m.q) : (convex ? -m.q : m.p); } };
        continue;
      }
      if (other && !w.exterior && !other.exterior) {
        // centre lines meet: the through wall runs to the far face of the other, the other stops at its near face
        const through = alongRidge(w), h = depthOf(other);
        w.ends[e] = { type: 'corner', other: other.id, through, ext: () => (through ? h.hi : -h.hi) };
        continue;
      }
      // T-junction: this end lies on another wall that runs on
      const target = walls.find((o) => o !== w && Math.abs(dot2(o.u, w.u)) < 0.01 && onWall(o, P) != null);
      if (target) {
        const t = depthOf(target), side = dot2(away, target.v) >= 0 ? 1 : -1;     // which side of the target this wall is on
        const face = target.existing ? 0 : target.exterior ? t.hi : side > 0 ? t.hi : -t.lo;   // finished face of the target
        w.ends[e] = { type: 'T', other: target.id, ext: () => -face };
        target.backing.push({ u: onWall(target, P), half: Math.max(...w.layers.map((l) => l.q)) - w.layers.reduce((s, l) => s + (l.bracing && !w.exterior ? l.t : 0), 0), side, wall: w.id });   // the screws go into these beside the line of the wall, with or without OSB on it
        continue;
      }
      // trim: the frame of a gable wall under a tie roof stops short of the eaves, its outer layers run on to the corner
      w.ends[e] = { type: 'free', ext: (l) => (w.trim?.[e] && l.q > 0.5 ? -w.trim[e] : 0) };
      if (w.exterior && !open) b.message('error', `Wall ${w.id}: its ${e ? 'end' : 'start'} is not connected to another exterior wall.`, 'plan.open');
    }
  }
}

/** Extent of a layer along its wall: [u0, u1]. */
export function extent(w, l) {
  return [-w.ends[0].ext(l), w.len + w.ends[1].ext(l)];
}

/** The top of a raked wall (w.top, a polyline [[u, z]]) at u: the lower side where it steps; null for a flat wall. */
export function topAt(w, u) {
  const T = w.top;
  if (!T) return null;
  let z = Infinity;
  for (let i = 0; i + 1 < T.length; i++) {
    const [a, za] = T[i], [c, zc] = T[i + 1];
    if (u >= a - 1e-6 && u <= c + 1e-6) z = Math.min(z, c - a < 1e-6 ? Math.min(za, zc) : za + ((zc - za) * (u - a)) / (c - a));
  }
  return z === Infinity ? (u < T[0][0] ? T[0][1] : T.at(-1)[1]) : z;
}

/** The highest top of a wall over [a, c] (mm over the floor): of a raked wall its own, else the height H of the storey. */
export function highest(w, a, c, H) {
  if (!w.top) return H;
  return Math.max(topAt(w, a + 0.5), topAt(w, c - 0.5), ...w.top.filter(([u]) => u > a + 0.5 && u < c - 0.5).map(([, z]) => z));
}

/** The mean height of a wall over [a, c]. */
export function meanHeight(w, a, c, H) {
  if (!w.top) return H;
  const xs = [a, ...w.top.map(([u]) => u).filter((u) => u > a && u < c), c];
  return xs.slice(1).reduce((t, x, i) => t + ((x - xs[i]) * (topAt(w, xs[i] + 1e-3) + topAt(w, x - 1e-3))) / 2, 0) / (c - a);
}
