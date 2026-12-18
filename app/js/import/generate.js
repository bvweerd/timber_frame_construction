// Generated house plans for the checks (npm run check, snapshot) and as variety for templates: a rectangle or an
// L-shape, an interior wall along the ridge with walls across it to the front, windows centred in the free stretches
// of the exterior walls, a front door, sometimes a patio door, and a door in every interior wall. Pure: a seeded
// random generator in, a house project out. Same idea as home_electrical_plans import/generate.js.
import { referenceHouse } from '../core/project.js';

/** Crossings of the line {axis = c} with the edges of an orthogonal polygon: the other coordinate, sorted. */
function crossings(poly, axis, c) {
  const o = 1 - axis, out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if (p[axis] === q[axis]) continue;                         // parallel to the line
    const lo = Math.min(p[axis], q[axis]), hi = Math.max(p[axis], q[axis]);
    if (c > lo && c < hi) out.push(p[o]);
  }
  return out.sort((a, b) => a - b);
}

/**
 * @param {() => number} r random in [0, 1)
 * @param {{ buildUps?: string[] }} [o]
 */
export function randomHouse(r, { buildUps = ['wall_standard_195', 'wall_standard_170', 'wall_double_crossed', 'wall_double_parallel'] } = {}) {
  const p = referenceHouse(), B = p.building;
  const step = (a, b) => Math.round((a + r() * (b - a)) / 300) * 300;
  const W = step(8400, 15000), D = step(7200, 10800), X = W / 2, Y = D / 2;
  // outline counter-clockwise; an L-shape cuts a corner off at the back right
  let outline = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]];
  if (r() < 0.4) {
    const cx = step(-X + 3600, X - 2400), cy = step(-Y + 3600, Y - 2400);
    outline = [[-X, -Y], [X, -Y], [X, cy], [cx, cy], [cx, Y], [-X, Y]];
  }
  // names by the side they face; an L-shape has a step at the back right
  const names = outline.length === 4 ? ['south', 'east', 'north', 'west'] : ['south', 'east', 'step_north', 'step_east', 'north', 'west'];
  const walls = outline.map((a, i) => ({ id: names[i] ?? `x${i}`, a, b: outline[(i + 1) % outline.length], exterior: true }));
  // interior: one wall along x near the middle, from exterior wall to exterior wall, and walls across to the front
  const yi = step(-Y + 3000, Math.max(...outline.filter((q) => q[0] === X).map((q) => q[1])) - 2400);
  const xs = crossings(outline, 1, yi);
  const interior = [];
  if (xs.length >= 2) {
    interior.push({ id: 'i1', a: [xs[0], yi], b: [xs[1], yi], exterior: false });
    const n = 1 + Math.floor(r() * 3), span = xs[1] - xs[0];
    for (let k = 1; k <= n; k++) {
      const x = Math.round((xs[0] + (k * span) / (n + 1)) / 300) * 300;
      interior.push({ id: `i${k + 1}`, a: [x, -Y], b: [x, yi], exterior: false });
    }
  }
  B.walls = [...walls, ...interior];
  B.buildUps.exterior = buildUps[Math.floor(r() * buildUps.length)];
  B.roof.ridge = 'x';
  B.roof.pitch = [14, 18, 22, 27, 30, 35, 38][Math.floor(r() * 7)];
  B.roof.covering = r() < 0.6 ? 'concrete_tiles' : 'sheet_metal';
  B.roof.overhang = step(300, 700);
  p.site.snowLoad = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.5][Math.floor(r() * 7)];
  // openings: in the free stretches between junctions, centred, as many as fit
  const openings = [];
  const junctionsOn = (w) => interior.flatMap((i) => [i.a, i.b]).filter((q) => onLine(w, q)).map((q) => along(w, q));
  let nWin = 0, door = false, patio = false;
  for (const w of walls) {
    const L = len(w), cuts = [0, ...junctionsOn(w).sort((a, b) => a - b), L];
    for (let i = 0; i < cuts.length - 1; i++) {
      const free = cuts[i + 1] - cuts[i] - 2 * 400;
      if (free < 900) continue;
      const mid = (cuts[i] + cuts[i + 1]) / 2 - L / 2;
      if (!door && w.id === 'south') { openings.push({ id: 'd1', wall: w.id, kind: 'door', centre: mid, width: 1000, height: 2100, sill: null, header: 'auto', hinge: 'left' }); door = true; continue; }
      if (!patio && w.id === 'north' && free >= 2600 && r() < 0.6) { openings.push({ id: 'd2', wall: w.id, kind: 'door', centre: mid, width: [1800, 2400][Math.floor(r() * 2)], height: 2100, sill: null, header: r() < 0.7 ? 'auto' : 'glulam', hinge: 'left' }); patio = true; continue; }
      if (r() < 0.2) continue;
      const width = Math.min(Math.floor((free - 200) / 100) * 100, [600, 1000, 1200, 1600, 1800][Math.floor(r() * 5)]);
      if (width >= 500) openings.push({ id: `w${++nWin}`, wall: w.id, kind: 'window', centre: mid, width, height: [600, 1000, 1200, 1300][Math.floor(r() * 4)], sill: null, header: r() < 0.85 ? 'auto' : 'solid' });
    }
  }
  for (const i of interior) {
    const L = len(i), cuts = [0, ...interior.filter((j) => j !== i).flatMap((j) => [j.a, j.b]).filter((q) => onLine(i, q)).map((q) => along(i, q)).sort((a, b) => a - b), L];
    let k = 0;
    for (let s = 0; s < cuts.length - 1; s++) if (cuts[s + 1] - cuts[s] >= 1900) openings.push({ id: `${i.id}d${++k}`, wall: i.id, kind: 'door', centre: (cuts[s] + cuts[s + 1]) / 2 - L / 2, width: 1000, height: 2100, sill: null, header: 'auto', hinge: 'left' });
  }
  B.openings = openings;
  B.rooms = [];
  p.name = `Generated house ${W / 1000} × ${D / 1000} m`;
  return p;
}

const len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const along = (w, q) => Math.hypot(q[0] - w.a[0], q[1] - w.a[1]);
function onLine(w, q) {
  const L = len(w), u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], r = [q[0] - w.a[0], q[1] - w.a[1]];
  const t = r[0] * u[0] + r[1] * u[1], off = Math.abs(r[0] * u[1] - r[1] * u[0]);
  return off < 1 && t > 1 && t < L - 1;
}
