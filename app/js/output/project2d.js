// Orthographic views of the model for the drawings: a view is a frame (right r, up, towards the viewer n), each part
// or shape (a convex prism: bottom and top polygons) is projected to its convex outline or cut by a plane. Shared by
// the floor plan, the elevations, the section and the DXF export. Pure; units mm.

/** Convex hull (monotone chain) of 2D points. @param {number[][]} pts */
export function hull(pts) {
  if (pts.length < 3) return [];
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const h = [...lo.slice(0, -1), ...up.slice(0, -1)];
  return h.length >= 3 ? h : [];
}

/**
 * A view frame. 'top': x right, y up the sheet, depth z. A compass direction (N, E, S, W): looking at the building from
 * that side, the right hand along the facade, z up, depth towards the viewer. north: degrees from +y to north.
 * @param {string} dir @param {number} [north]
 */
export function viewFrame(dir, north = 0) {
  if (dir === 'top') return { r: [1, 0, 0], up: [0, 1, 0], n: [0, 0, 1] };
  const a = ({ N: 0, E: 90, S: 180, W: 270 }[dir] + north) * Math.PI / 180;
  const n = [Math.sin(a), Math.cos(a), 0];                     // from the building towards the viewer
  return { r: [-n[1], n[0], 0], up: [0, 0, 1], n };
}

const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];

/** The 2D outline of a part in a view and its depth range (towards the viewer). @param {any} d @param {any} F */
export function project(d, F) {
  const pts = [...d.bottom, ...d.top];
  const ds = pts.map((p) => dot(p, F.n));
  return { poly: hull(pts.map((p) => [dot(p, F.r), dot(p, F.up)])), near: Math.max(...ds), far: Math.min(...ds), mid: (Math.max(...ds) + Math.min(...ds)) / 2 };
}

/** Where the edges of a part cross the plane depth = c, as 2D view points (convex). @param {any} d @param {any} F @param {number} c */
export function cut(d, F, c) {
  const B = d.bottom, T = d.top, n = B.length, pts = [];
  const v = (p) => [dot(p, F.r), dot(p, F.up), dot(p, F.n)];
  const edge = (P, Q) => {
    const p = v(P), q = v(Q);
    if ((p[2] - c) * (q[2] - c) > 0 || p[2] === q[2]) return;
    const k = (c - p[2]) / (q[2] - p[2]);
    pts.push([p[0] + k * (q[0] - p[0]), p[1] + k * (q[1] - p[1])]);
  };
  for (let i = 0; i < n; i++) { edge(B[i], B[(i + 1) % n]); edge(T[i], T[(i + 1) % n]); edge(B[i], T[i]); }
  return hull(pts);
}

/** Bounding box of 2D polygons. @param {number[][][]} polys */
export function bbox(polys) {
  const xs = polys.flatMap((p) => p.map((q) => q[0])), ys = polys.flatMap((p) => p.map((q) => q[1]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
