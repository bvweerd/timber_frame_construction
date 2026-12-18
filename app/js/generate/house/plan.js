// House plan: every wall with its layers across the wall (depth p..q from the line, positive inwards), the exterior
// loop and its orientation, and the junctions at the wall ends: exterior corners (convex or concave), T-junctions of
// a wall ending on another wall, and corners of two interior walls. From the junctions follows, per layer, how far
// the layer runs at each end (`ext`), so double framing and the service cavity close at the corners without overlap.
// docs/plan.md §6 (build-ups) and §7.1 (junctions).

const EPS = 1;
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const len2 = (a) => Math.hypot(a[0], a[1]);
const same = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** Depth of a layer across the wall (mm). @param {any} l */
function layerDepth(l) {
  if (l.kind === 'cladding') return Number(String(l.board).split('x')[0]);
  if (l.kind === 'cavity') return Number(String(l.battens).split('x')[0]);
  if (l.kind === 'frame') return Number(String(l.stud).split('x')[1]);
  if (l.kind === 'membrane') return 0.2;
  return Number(l.thickness ?? 0);
}

/** Material id in the catalogue for a sheet, insulation or membrane layer. */
export function materialId(cat, l, depth = layerDepth(l)) {
  if (l.kind === 'cladding') return `cladding_panel_${l.board}`;
  if (l.kind === 'membrane') return l.material;
  const m = l.kind === 'frame' ? l.insulation : l.material;
  if (!m) return null;
  return cat.material(`${m}_${Math.round(depth)}`) ? `${m}_${Math.round(depth)}` : cat.material(m) ? m : `${m}_${Math.round(depth)}`;
}

/** Layers of a build-up with their depths: exterior walls from the outside of the outermost frame, interior walls centred. */
function resolveLayers(bu) {
  const L = bu.layers.map((l) => ({ ...l, t: layerDepth(l) }));
  const out = [];
  if (bu.interior) {
    let v = -L.reduce((s, l) => s + l.t, 0) / 2;
    for (const l of L) { out.push({ ...l, p: v, q: v + l.t }); v += l.t; }
    return out;
  }
  const f = L.findIndex((l) => l.kind === 'frame');
  let v = 0;
  for (let i = f - 1; i >= 0; i--) { out.unshift({ ...L[i], p: v - L[i].t, q: v }); v -= L[i].t; }
  v = 0;
  for (let i = f; i < L.length; i++) { out.push({ ...L[i], p: v, q: v + L[i].t }); v += L[i].t; }
  return out;
}

/**
 * @param {any} project house project @param {any} rules @param {any} b builder
 * @returns {{ walls: any[], outline: number[][], ccw: boolean }}
 */
export function resolvePlan(project, rules, b) {
  const B = project.building;
  const walls = B.walls.map((w) => {
    const buId = w.buildUp ?? (w.exterior ? B.buildUps.exterior : B.buildUps.interior), bu = rules.buildUps[buId];
    if (!bu) throw new Error(`Build-up ${buId} of wall ${w.id} is not in rules/buildups.yaml`);
    const d = sub2(w.b, w.a), L = len2(d), u = [d[0] / L, d[1] / L];
    const layers = resolveLayers(bu);
    return { ...w, buId, bu, len: L, u, layers, ends: [null, null], backing: [] };
  });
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
  if (ext.length && (used.size !== ext.length || !same(at, outline[0]))) b.message('error', 'The exterior walls do not form one closed loop.', 'plan.loop');
  const area = outline.reduce((s, p, i) => { const q = outline[(i + 1) % outline.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const ccw = area > 0;
  for (const w of walls) {
    const left = [-w.u[1], w.u[0]];
    // inward normal: exterior walls towards the inside of the loop; interior walls their left side
    let inward = left;
    if (w.exterior) {
      const forward = outline.some((p, i) => same(p, w.a) && same(outline[(i + 1) % outline.length], w.b));
      inward = (forward === ccw) ? left : [-left[0], -left[1]];
    }
    w.v = inward;
  }
  junctions(walls, B.roof.ridge ?? 'x', b);
  return { walls, outline, ccw, area: Math.abs(area) };
}

/** Is point p on wall w (between its ends, on its line)? Returns the u along the wall or null. */
function onWall(w, p) {
  const r = sub2(p, w.a), u = dot2(r, w.u), off = Math.abs(r[0] * w.u[1] - r[1] * w.u[0]);
  return off < EPS && u > -EPS && u < w.len + EPS ? u : null;
}

/** Junctions at every wall end and the extension of each layer there. */
function junctions(walls, ridge, b) {
  const alongRidge = (w) => Math.abs(ridge === 'x' ? w.u[0] : w.u[1]) > 0.5;
  const depthOf = (w) => ({ lo: Math.min(...w.layers.map((l) => l.p)), hi: Math.max(...w.layers.map((l) => l.q)) });
  for (const w of walls) {
    for (const e of [0, 1]) {
      const P = e === 0 ? w.a : w.b, away = e === 0 ? w.u : [-w.u[0], -w.u[1]];   // into the wall from this end
      const other = walls.find((o) => o !== w && (same(o.a, P) || same(o.b, P)) && Math.abs(dot2(o.u, w.u)) < 0.01);
      if (other && w.exterior && other.exterior) {
        // the other wall leaves P in direction d; convex when it goes to the inside of this wall
        const d = same(other.a, P) ? other.u : [-other.u[0], -other.u[1]];
        const convex = dot2(d, w.v) > 0, through = alongRidge(w);
        w.ends[e] = { type: 'corner', other: other.id, convex, through, ext: (l) => (through ? (convex ? -l.p : l.q) : (convex ? -l.q : l.p)) };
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
        const face = target.exterior ? t.hi : side > 0 ? t.hi : -t.lo;            // finished face of the target
        w.ends[e] = { type: 'T', other: target.id, ext: () => -face };
        target.backing.push({ u: onWall(target, P), half: depthOf(w).hi, side, wall: w.id });
        continue;
      }
      w.ends[e] = { type: 'free', ext: () => 0 };
      if (w.exterior) b.message('error', `Wall ${w.id}: its ${e ? 'end' : 'start'} is not connected to another exterior wall.`, 'plan.open');
    }
  }
}

/** Extent of a layer along its wall: [u0, u1]. */
export function extent(w, l) {
  return [-w.ends[0].ext(l), w.len + w.ends[1].ext(l)];
}
