// 2D vectors and polygons in plan coordinates: points are arrays [x, y] (mm, y up), as in the project and the
// generators. One kit for the plan editor, the floor format of home_electrical_plans, the generators and the drawings;
// the area of a polygon is core/geometry.js polygonArea.
// (The image import keeps its own { x, y } helpers in import/geom2d.js, ported with the detector.)

export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const mul = (a, s) => [a[0] * s, a[1] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const len = (a) => Math.hypot(a[0], a[1]);
/** The unit vector of a (a zero vector stays zero). */
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

/** Signed area of a polygon (positive = counter-clockwise with y up). @param {number[][]} P */
export const signedArea = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Convex hull of 2D points (monotone chain), counter-clockwise; fewer than 3 points come back as they are. @param {number[][]} pts */
export function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
