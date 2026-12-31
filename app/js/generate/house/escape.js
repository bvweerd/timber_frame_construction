// Where a window for escape leads to and from (BFS 2024:7 7 kap. 13 and 14 §§): the room behind it can be shut off from
// the stairs opening, so the smoke that comes up the stairs stays out, and no roof lies under it to land on. Read from
// the layout and the shapes; used by windowrules.js.
import { insidePoly, wallsOf } from '../../core/furnishplan.js';
import { add, mul } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';

const CELL = 50;   // mm: finer than the thinnest wall

/**
 * The floor of a storey that lies open to its stairs opening: spread from the opening over the floor, through open
 * passages and past the ends of walls, not through walls or doors. Without stairs nothing does.
 * @param {any} L the layout @param {number} k the storey @returns {(p: number[]) => boolean} is the point on that floor?
 */
export function openToStairs(L, k) {
  const S = L.storeys[k]?.stairs, walls = wallsOf(L, k); if (!S || !walls.length) return () => false;
  const ends = walls.flatMap((w) => [w.o, [w.o[0] + w.u[0] * w.len, w.o[1] + w.u[1] * w.len]]), lo = [0, 1].map((i) => Math.min(...ends.map((p) => p[i])) - 500), hi = [0, 1].map((i) => Math.max(...ends.map((p) => p[i])) + 500);
  const [nx, ny] = [0, 1].map((i) => Math.ceil((hi[i] - lo[i]) / CELL)), at = (p) => [0, 1].map((i) => Math.floor((p[i] - lo[i]) / CELL)), seen = new Uint8Array(nx * ny);   // 1: wall, 2: open to the stairs
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = [lo[0] + (i + 0.5) * CELL, lo[1] + (j + 0.5) * CELL];
    for (const w of walls) {
      const d = [p[0] - w.o[0], p[1] - w.o[1]], u = d[0] * w.u[0] + d[1] * w.u[1], v = d[0] * w.v[0] + d[1] * w.v[1];
      if (u < -CELL || u > w.len + CELL || v < w.lo - CELL / 2 || v > w.hi + CELL / 2) continue;
      if (!(L.openings[w.id] ?? []).some((o) => o.product === 'passage' && u > o.u0 && u < o.u1)) { seen[j * nx + i] = 1; break; }
    }
  }
  const todo = []; const go = (i, j) => { if (i >= 0 && j >= 0 && i < nx && j < ny && !seen[j * nx + i]) { seen[j * nx + i] = 2; todo.push([i, j]); } };
  const [a, b] = [at([Math.min(S.x0, S.x1), Math.min(S.y0, S.y1)]), at([Math.max(S.x0, S.x1), Math.max(S.y0, S.y1)])];
  for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) go(i, j);
  while (todo.length) { const [i, j] = /** @type {number[]} */ (todo.pop()); go(i + 1, j); go(i - 1, j); go(i, j + 1); go(i, j - 1); }
  return (p) => { const [i, j] = at(p); return i >= 0 && j >= 0 && i < nx && j < ny && seen[j * nx + i] === 2; };
}

const ROOFS = new Set([ROLE.roofCovering, ROLE.dormerCovering, ROLE.canopy]);

/** The heights of the roofs and canopies over a point of the plan. @param {any} b @param {number[]} p @returns {number[]} */
function roofsAt(b, p) {
  return b.shapes.filter((d) => ROOFS.has(d.role) && Math.abs(d.n[2]) > 0.1 && insidePoly(p, d.bottom)).map((d) => {
    const n = d.n[2] < 0 ? mul(d.n, -1) : d.n, q = d.n[2] < 0 ? d.bottom[0] : add(d.bottom[0], mul(d.n, d.t));
    return q[2] - (n[0] * (p[0] - q[0]) + n[1] * (p[1] - q[1])) / n[2];
  });
}

/** Does a lower roof or a canopy lie under an opening, within `reach` mm in front of its wall? @param {any} b @param {any} L @param {string} wid @param {any} o the opening @param {number} z its lower edge, absolute @param {number} reach */
export function roofUnder(b, L, wid, o, z, reach) {
  const A = L.wallAxes[wid], out = L.spans[wid][0];
  for (const u of [o.u0 + 50, (o.u0 + o.u1) / 2, o.u1 - 50]) for (let d = 100; d <= reach; d += 200) {
    if (roofsAt(b, [0, 1].map((i) => A.o[i] + A.u[i] * u + A.v[i] * (out - d))).some((r) => r < z + 100)) return true;
  }
  return false;
}
