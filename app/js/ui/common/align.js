// Where a plan comes to lie in the room (augmented reality). The plan runs from (0, 0) to (w, h) on the plan, x to the right and
// y down; the room has x and z level and y up, in metres. The answer { x, z, turn, scale } puts a point p of the plan at
// (x, z) + scale · turned(p), with turn in radians round the vertical as three.js counts it.
// This file is the same in every app that has it (npm run common).
/** @typedef {{ x: number, z: number, turn: number, scale: number }} Place */
const put = (turn, scale, at, p) => { const c = Math.cos(turn), s = Math.sin(turn); return { x: at[0] - scale * (p[0] * c + p[1] * s), z: at[1] - scale * (-p[0] * s + p[1] * c), turn, scale }; };

/** True size, two points p and q of the plan on the points a and b in the room. When the distance fits too the error is shared;
 *  with `edge` b is just somewhere along the line, and then the first one is exact. Null when they are too close to tell a direction. */
export function onPoints(p, q, a, b, edge = false) {
  const plan = Math.hypot(q[0] - p[0], q[1] - p[1]), room = Math.hypot(b[0] - a[0], b[1] - a[1]); if (room < 0.3 || plan < 0.05) return null;
  const turn = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]), mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
  return !edge && Math.abs(room - plan) < plan * 0.15 ? put(turn, 1, mid(a, b), mid(p, q)) : put(turn, 1, a, p);
}
/** True size, with this point of the plan where one aims and the bottom of the plan towards who looks. */
export const inFront = (point, at, eye) => put(Math.atan2(eye[0] - at[0], eye[1] - at[1]), 1, at, point);
/** A model of at most `size` metres with its middle at a point, the bottom edge of the plan towards who looks at it. */
export function onTable(garden, at, eye, size = 0.8) {
  return put(Math.atan2(eye[0] - at[0], eye[1] - at[1]), size / Math.max(garden.w, garden.h), at, [garden.w / 2, garden.h / 2]);
}
/** Turned and enlarged round a point of the room that is moved along: from [x, z] to [x, z]. */
export function moved({ x, z, turn, scale }, from, to, by = 0, size = 1) {
  const c = Math.cos(by) * size, s = Math.sin(by) * size, dx = x - from[0], dz = z - from[1];
  return { x: to[0] + dx * c + dz * s, z: to[1] - dx * s + dz * c, turn: turn + by, scale: scale * size };
}
/** What one or two fingers do that went from the points `from` to the points `to` on the ground; limits: the smallest and largest scale, when the size may change. */
export function dragged(place, from, to, limits = null) {
  if (from.length < 2) return moved(place, from[0], to[0]);
  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], way = ([a, b]) => [Math.atan2(b[1] - a[1], b[0] - a[0]), Math.hypot(b[0] - a[0], b[1] - a[1])], [a0, l0] = way(from), [a1, l1] = way(to);
  if (l0 < 1e-3 || l1 < 1e-3) return place;
  return moved(place, mid(from), mid(to), a0 - a1, limits ? Math.min(limits[1] / place.scale, Math.max(limits[0] / place.scale, l1 / l0)) : 1);
}
/** A point of the plan in the room, as [x, z]. */
export function inRoom({ x, z, turn, scale }, [px, py]) { const c = Math.cos(turn), s = Math.sin(turn); return [x + scale * (px * c + py * s), z + scale * (-px * s + py * c)]; }
