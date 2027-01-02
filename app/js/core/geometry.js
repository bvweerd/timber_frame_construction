// Geometry without dependencies: vectors, point-in-part, bounds, areas, clipping and interpenetration.
// Lowest layer (docs/architecture.md): this file imports nothing.
// Ported from Buildplans configurator/js/kern/geo.js (docs/provenance.md).
//
// World axes: X = length of the building (front wall), Y = depth (front at -Y), Z = up. Unit mm.

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {[number, number]} Vec2 */

// ---------- vectors ----------
/** @param {number[]} a @param {number[]} b @returns {Vec3} */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param {number[]} a @param {number[]} b @returns {Vec3} */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {number[]} a @param {number} s @returns {Vec3} */
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
/** @param {number[]} a @param {number[]} b */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {number[]} a @param {number[]} b @returns {Vec3} */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {number[]} a */
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
/** @param {number[]} a @returns {Vec3} */
export const norm = (a) => mul(a, 1 / len(a));
/** Centroid of a point cloud. @param {number[][]} pts @returns {Vec3} */
export const centroid = (pts) => mul(pts.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / pts.length);
/** Degrees → radians. @param {number} d */
export const rad = (d) => (d * Math.PI) / 180;

// ---------- point and part ----------
/** Bounds per part (cache: parts do not change shape after they are made). */
const BOUNDS = new WeakMap();

/** Axis-aligned bounds of one part: [[xmin, xmax], [ymin, ymax], [zmin, zmax]]. @param {any} part */
export function partBounds(part) {
  let bb = BOUNDS.get(part);
  if (!bb) {
    bb = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
    for (const pts of [part.bottom, part.top]) for (const p of pts) for (let i = 0; i < 3; i++) { if (p[i] < bb[i][0]) bb[i][0] = p[i]; if (p[i] > bb[i][1]) bb[i][1] = p[i]; }
    BOUNDS.set(part, bb);
  }
  return bb;
}

/**
 * Is p inside part? Per face the distance of p to that face (positive = outside) ≤ tol.
 * tol > 0 also counts points just outside the surface, tol < 0 requires p to be really inside the timber.
 * @param {any} part @param {number[]} p @param {number} [tol]
 */
export function inside(part, p, tol = 0.6) {
  const bb = partBounds(part), m = tol > 0 ? tol * 50 + 1 : tol;
  for (let i = 0; i < 3; i++) if (p[i] < bb[i][0] - m || p[i] > bb[i][1] + m) return false;
  // (called a few hundred thousand times for a house: no arrays made here)
  for (const { c, n } of part.faces) if ((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2] > tol) return false;
  return true;
}

/** Axis-aligned bounds of a list of parts. @param {any[]} parts */
export function bounds(parts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const d of parts) for (const p of [...d.bottom, ...d.top]) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]);
  }
  return { min, max, size: sub(max, min) };
}

// ---------- areas ----------
/** Area of a plane polygon (2D points) in mm², shoelace formula. @param {number[][]} q */
export function polygonArea(q) {
  let a = 0;
  for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}

/** Timber volume of a part in mm³ (profile × thickness). @param {any} part */
export const volume = (part) => polygonArea(part.profile) * part.t;

// ---------- clipping ----------
/** Clip a convex polygon (2D) with the half-plane n·p <= c (Sutherland–Hodgman). @param {number[][]} poly @param {number[]} n @param {number} c */
export function clip(poly, n, c) {
  const out = [], f = (p) => n[0] * p[0] + n[1] * p[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  return out;
}

/**
 * Clip a convex polygon (2D) to the box [x0, y0, x1, y1], side by side (x0, x1, y0, y1) with `clip`; a side may be
 * ±Infinity. Returns [] when less than a polygon is left. @param {number[][]} poly @param {number[]} box
 */
export function clipBox(poly, [x0, y0, x1, y1]) {
  let p = poly;
  for (const [n, c] of /** @type {[number[], number][]} */ ([[[-1, 0], -x0], [[1, 0], x1], [[0, -1], -y0], [[0, 1], y1]])) if (Number.isFinite(c) && p.length) p = clip(p, n, c);
  return p.length >= 3 ? p : [];
}

// ---------- interpenetration of convex parts ----------
function edgeAxes(d) {
  const r = d.faces.map((f) => f.n);
  const k = d.bottom.length;
  for (let i = 0; i < k; i++) r.push(norm(sub(d.bottom[(i + 1) % k], d.bottom[i])));
  r.push(d.n);
  return r;
}

/** Deepest interpenetration of two convex parts along the separating axes (0 = touching or apart; ≤ tol counts as touching). */
export function penetration(a, b, tol = 0.6) {
  const ba = partBounds(a), bb = partBounds(b);
  for (let i = 0; i < 3; i++) if (ba[i][1] <= bb[i][0] + tol || bb[i][1] <= ba[i][0] + tol) return 0;
  const pa = [...a.bottom, ...a.top], pb = [...b.bottom, ...b.top];
  const cand = [...a.faces.map((f) => f.n), ...b.faces.map((f) => f.n)];
  const ea = edgeAxes(a), eb = edgeAxes(b);
  for (const x of ea) for (const y of eb) { const c = cross(x, y); if (len(c) > 1e-3) cand.push(norm(c)); }
  let min = Infinity;
  for (const ax of cand) {
    const A = pa.map((p) => dot(p, ax)), B = pb.map((p) => dot(p, ax));
    const o = Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B));
    if (o < min) min = o;
    if (min <= tol) return Math.max(0, min);
  }
  return min;
}

/** A number for a grid cell, so a grid index needs no string keys (|x|, |y|, |z| < 65536 cells; exact below 2^53). */
export const cellKey = (x, y, z) => ((x + 65536) * 131072 + (y + 65536)) * 131072 + (z + 65536);

/** The corners of a polygon from its edges { p a point on it, u its direction }. */
export function corners(E) {
  return E.map((e, i) => {
    const f = E[(i + E.length - 1) % E.length], d = f.u[0] * e.u[1] - f.u[1] * e.u[0];
    if (Math.abs(d) < 1e-6) return e.p;
    const k = ((e.p[0] - f.p[0]) * e.u[1] - (e.p[1] - f.p[1]) * e.u[0]) / d;
    return [f.p[0] + k * f.u[0], f.p[1] + k * f.u[1]];
  });
}

/** A polygon grown by d on every side (d < 0: shrunk): the outline of the framing to the outside of the cladding or to the inner face of the walls. */
export function grow(poly, d) {
  const ccw = poly.reduce((t, p, i) => { const q = poly[(i + 1) % poly.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0, P = ccw ? poly : [...poly].reverse();
  return corners(P.map((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { p: [a[0] + u[1] * d, a[1] - u[0] * d], u }; }));
}
