// Editing the floor plan of a house project (mm, y up): the operations of the editor, as pure functions on the
// building, so they run in Node (npm run check) as well as in the app. After the editor of home_electrical_plans
// (app/js/ui/edit.js: joints, moving a wall with its corners and T-junctions, openings that keep their place in the
// world); docs/provenance.md. Every edited object gets `pinned: true` (rule 2 in CLAUDE.md).
import { sub, dot, len } from './geom2d.js';

const JOIN = 2;                                    // wall ends closer than this (mm) are one joint
const near = (a, b, tol = JOIN) => len(sub(a, b)) <= tol;
const r1 = (v) => Math.round(v);

/** Snap a point to a grid (mm). */
export const snapGrid = (p, grid = 50) => [Math.round(p[0] / grid) * grid, Math.round(p[1] / grid) * grid];

/** Closest point on wall w to p: { u (along from a), d (distance), P }. */
export function onWallAt(w, p) {
  const d = sub(w.b, w.a), L = len(d) || 1, u = Math.max(0, Math.min(L, dot(sub(p, w.a), d) / L));
  const P = [w.a[0] + (d[0] * u) / L, w.a[1] + (d[1] * u) / L];
  return { u, d: len(sub(p, P)), P, L };
}

/** The wall nearest to p within maxD, or null. */
export function wallNear(B, p, maxD = 300) {
  let best = null;
  for (const w of B.walls) { const q = onWallAt(w, p); if (q.d <= maxD && (!best || q.d < best.d)) best = { w, ...q }; }
  return best;
}

/** Every wall end at p: [{ wall, key: 'a'|'b' }]. */
export function jointAt(B, p, tol = JOIN) {
  const out = [];
  for (const w of B.walls) for (const key of ['a', 'b']) if (near(w[key], p, tol)) out.push({ wall: w, key });
  return out;
}

/** Openings of wall w with their place in the world (to put them back after the wall changes). */
function worldOpenings(B, w) {
  const d = sub(w.b, w.a), L = len(d) || 1;
  return B.openings.filter((o) => o.wall === w.id).map((o) => ({ o, C: [w.a[0] + (d[0] * (L / 2 + o.centre)) / L, w.a[1] + (d[1] * (L / 2 + o.centre)) / L] }));
}
function restoreOpenings(w, list) {
  const d = sub(w.b, w.a), L = len(d) || 1;
  for (const { o, C } of list) o.centre = r1(dot(sub(C, w.a), d) / L - L / 2);
}

/** Move one wall end to q; its openings keep their place. */
function moveEnd(B, w, key, q) {
  const keep = worldOpenings(B, w);
  w[key] = [r1(q[0]), r1(q[1])];
  restoreOpenings(w, keep);
  w.pinned = true;
}

/**
 * Drag a joint from p to q. The plan stays orthogonal: each wall at the joint moves sideways by its part of the
 * move (moveWall), so the walls at the far ends and the walls that end against them follow.
 */
export function moveJoint(B, p, q) {
  const joint = jointAt(B, p), d = sub(q, p), done = new Set();
  for (const { wall } of joint) if (!done.has(wall)) { done.add(wall); moveWall(B, wall, d); }
  return joint.length;
}

/**
 * Move a wall sideways by the part of delta across it. Walls joined at its ends follow (their end moves with it),
 * walls that end against it (T-junctions) are lengthened or shortened to keep touching it.
 */
export function moveWall(B, w, delta) {
  const d = sub(w.b, w.a), L = len(d) || 1, n = [-d[1] / L, d[0] / L], k = dot(delta, n);
  if (Math.abs(k) < 0.5) return;
  const m = [n[0] * k, n[1] * k];
  // ends of other walls on this wall: at its ends (corners) or along it (T)
  const ends = [];
  for (const o of B.walls) {
    if (o === w) continue;
    for (const key of ['a', 'b']) if (onWallAt(w, o[key]).d <= JOIN) ends.push({ o, key });
  }
  const keep = worldOpenings(B, w);
  w.a = [r1(w.a[0] + m[0]), r1(w.a[1] + m[1])]; w.b = [r1(w.b[0] + m[0]), r1(w.b[1] + m[1])];
  restoreOpenings(w, keep);
  w.pinned = true;
  for (const { o, key } of ends) {
    const other = o[key === 'a' ? 'b' : 'a'], e = o[key], u = sub(e, other), den = dot(u, n);
    if (Math.abs(den) < 1e-6) { moveEnd(B, o, key, [e[0] + m[0], e[1] + m[1]]); continue; }   // in line: moves along
    const s = dot(sub(w.a, other), n) / den;
    moveEnd(B, o, key, [other[0] + u[0] * s, other[1] + u[1] * s]);
  }
}

/** Give a wall a new length: the walls at its end b move along (or only b, when it is a free end). */
export function setWallLength(B, w, L) {
  const d = sub(w.b, w.a), L0 = len(d) || 1, delta = [(d[0] * (L - L0)) / L0, (d[1] * (L - L0)) / L0];
  const others = jointAt(B, w.b).filter((j) => j.wall !== w);
  if (!others.length) { moveEnd(B, w, 'b', [w.b[0] + delta[0], w.b[1] + delta[1]]); return; }
  for (const { wall } of others) moveWall(B, wall, delta);
}

/** Ids in use: this storey's and (in a storey view) the other storeys', so an id is unique in the whole house. */
const used = (B, k) => [...B[k], ...(B.others?.[k] ?? [])];
const nextId = (list, p) => `${p}${1 + Math.max(0, ...list.filter((x) => x.id.startsWith(p)).map((x) => Number(x.id.slice(p.length)) || 0))}`;

/** A new wall from a to b (snapped horizontal or vertical). Returns the wall. */
export function addWall(B, a, b, { exterior = false } = {}) {
  const q = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
  const w = { id: nextId(used(B, 'walls'), exterior ? 'e' : 'i'), a: [r1(a[0]), r1(a[1])], b: [r1(q[0]), r1(q[1])], exterior, pinned: true };
  B.walls.push(w);
  return w;
}

/** A rectangular outline of four exterior walls, counter-clockwise from the front left corner. */
export function addRectangle(B, x0, y0, x1, y1) {
  const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return ['south', 'east', 'north', 'west'].map((id, i) => {
    const w = { id: used(B, 'walls').some((x) => x.id === id) ? nextId(used(B, 'walls'), 'e') : id, a: P[i], b: P[(i + 1) % 4], exterior: true, pinned: true };
    B.walls.push(w);
    return w;
  });
}

/** A door or window on the wall nearest to p (centred where clicked). Returns the opening or null. */
export function addOpening(B, kind, p, { width = kind === 'door' ? 1000 : 1200, height = kind === 'door' ? 2100 : 1200 } = {}) {
  const hit = wallNear(B, p, 400);
  if (!hit) return null;
  const o = { id: nextId(used(B, 'openings'), kind === 'door' ? 'd' : 'w'), wall: hit.w.id, kind, centre: r1(hit.u - hit.L / 2), width, height, sill: null, header: 'auto', ...(kind === 'door' ? { hinge: 'left' } : {}), pinned: true };
  B.openings.push(o);
  return o;
}

/** Move an opening along its wall to the point nearest p. */
export function moveOpening(B, o, p) {
  const w = B.walls.find((x) => x.id === o.wall);
  if (!w) return;
  const q = onWallAt(w, p);
  o.centre = r1(q.u - q.L / 2); o.pinned = true;
}

/** A room from a polygon (mm). */
export function addRoom(B, poly, name = null) {
  const r = { id: nextId(used(B, 'rooms'), 'r'), name: name ?? `Room ${B.rooms.length + 1}`, poly: poly.map((p) => [r1(p[0]), r1(p[1])]), pinned: true };
  B.rooms.push(r);
  return r;
}

/** Remove walls (with their openings), openings and rooms by id. */
export function deleteIds(B, ids) {
  const set = new Set(ids);
  const walls = B.walls.filter((w) => set.has(w.id)).map((w) => w.id);
  B.walls = B.walls.filter((w) => !set.has(w.id));
  B.openings = B.openings.filter((o) => !set.has(o.id) && !walls.includes(o.wall));
  B.rooms = B.rooms.filter((r) => !set.has(r.id));
  if (B.dormers?.length) B.dormers = B.dormers.filter((d) => !set.has(d.id) && !walls.includes(d.wall));
}

/** The plan of a shed: its four walls from length and depth (they are not stored), its own openings, no rooms. */
export function shedView(building) {
  const X = building.length / 2, Y = building.depth / 2, w = (id, a, b) => ({ id, a, b, exterior: true });
  const view = { walls: [w('front', [-X, -Y], [X, -Y]), w('back', [-X, Y], [X, Y]), w('left', [-X, -Y], [-X, Y]), w('right', [X, -Y], [X, Y])], rooms: [], stairs: null, fixed: true };
  Object.defineProperty(view, 'openings', { get: () => building.openings, set: (v) => { building.openings = v; }, enumerable: true });
  return view;
}

/** Drag one side of an opening (end 'a' or 'b' along its wall) to the point nearest p; the other side stays. */
export function resizeOpening(B, o, end, p, { min = 400, step = 50 } = {}) {
  const w = B.walls.find((x) => x.id === o.wall);
  if (!w) return;
  const q = onWallAt(w, p), mid = q.L / 2 + o.centre, fixed = end === 'a' ? mid + o.width / 2 : mid - o.width / 2;
  const width = Math.max(min, Math.round((end === 'a' ? fixed - q.u : q.u - fixed) / step) * step);
  o.width = width; o.centre = r1((end === 'a' ? fixed - width / 2 : fixed + width / 2) - q.L / 2); o.pinned = true;
}

/** A copy of an opening beside it, on the side of the wall with the most room. Returns the copy. */
export function duplicateOpening(B, o) {
  const w = B.walls.find((x) => x.id === o.wall), L = w ? len(sub(w.b, w.a)) : 0, step = (o.width + 300) * (o.centre > 0 ? -1 : 1);
  const c = { ...o, id: nextId(used(B, 'openings'), o.kind === 'door' ? 'd' : 'w'), centre: r1(Math.max(-L / 2 + o.width / 2, Math.min(L / 2 - o.width / 2, o.centre + step))), pinned: true };
  B.openings.push(c);
  return c;
}

/** Move the stairs opening, or one of its corners (index 0–3: x0y0, x1y0, x1y1, x0y1). */
export function moveStairs(view, delta, corner = null) {
  const s = view.stairs;
  if (!s) return;
  if (corner == null) { s.x0 += delta[0]; s.x1 += delta[0]; s.y0 += delta[1]; s.y1 += delta[1]; s.pinned = true; return; }
  const kx = corner === 0 || corner === 3 ? 'x0' : 'x1', ky = corner < 2 ? 'y0' : 'y1';
  s[kx] = kx === 'x0' ? Math.min(s.x0 + delta[0], s.x1 - 300) : Math.max(s.x1 + delta[0], s.x0 + 300);
  s[ky] = ky === 'y0' ? Math.min(s.y0 + delta[1], s.y1 - 300) : Math.max(s.y1 + delta[1], s.y0 + 300);
  s.pinned = true;
}

/** Snap a point while drawing: to a wall end or a wall within tol, else to the grid; ortho to prev if given. */
export function snapDraw(B, p, prev = null, { grid = 50, tol = 250 } = {}) {
  let q = snapGrid(p, grid);
  if (prev) q = Math.abs(q[0] - prev[0]) >= Math.abs(q[1] - prev[1]) ? [q[0], prev[1]] : [prev[0], q[1]];
  for (const w of B.walls) for (const e of [w.a, w.b]) if (len(sub(e, p)) <= tol) return prev ? (Math.abs(e[0] - prev[0]) >= Math.abs(e[1] - prev[1]) ? [e[0], prev[1]] : [prev[0], e[1]]) : [...e];
  const hit = wallNear(B, q, tol);
  if (hit) {
    // onto the wall line, keeping the ortho direction
    const hor = Math.abs(hit.w.a[1] - hit.w.b[1]) < 1;
    if (!prev) return hit.P.map(r1);
    if (hor && q[0] === prev[0]) return [q[0], hit.w.a[1]];
    if (!hor && q[1] === prev[1]) return [hit.w.a[0], q[1]];
  }
  return q;
}

/**
 * The plan of one storey as the editor edits it: storey 0 is the building itself; an upper storey a view whose walls,
 * openings, rooms and stairs are those of building.storeys[k − 1], with the ids of the other storeys in `others`.
 */
export function storeyView(building, k) {
  const S = building.storeys?.[k - 1];
  if (!k || !S) return building;
  const all = [building, ...building.storeys].filter((x) => x !== S);
  const others = Object.fromEntries(['walls', 'openings', 'rooms'].map((key) => [key, all.flatMap((x) => x[key] ?? [])]));
  const view = { buildUps: building.buildUps, others, below: building.walls };
  for (const key of ['walls', 'openings', 'rooms', 'stairs', 'dormers']) Object.defineProperty(view, key, { get: () => S[key] ?? (key === 'stairs' ? null : key === 'dormers' ? [] : (S[key] = [])), set: (v) => { S[key] = v; }, enumerable: true });
  return view;
}

/**
 * Add an upper storey on the exterior walls of the ground storey: full walls (2 storeys) or knee walls (1½). The
 * walls get their own ids; openings, interior walls, rooms and the stairs opening are the user's to draw. The default
 * wall heights are those of rules/framing.yaml house.storey.wall_heights_mm (core reads no rules; the UI passes them).
 */
export function addStorey(building, { knee = false, wallHeight = knee ? 1200 : 2400 } = {}) {
  const ids = new Set([...building.walls, ...(building.storeys ?? []).flatMap((x) => x.walls)].map((w) => w.id));
  const id = (w) => { let s = `${w.id}2`; while (ids.has(s)) s += '2'; ids.add(s); return s; };
  const S = { id: `storey${(building.storeys?.length ?? 0) + 2}`, wallHeight, walls: building.walls.filter((w) => w.exterior).map((w) => ({ id: id(w), a: [...w.a], b: [...w.b], exterior: true, ...(w.sheathing ? { sheathing: w.sheathing } : {}), pinned: true })), openings: [], rooms: [], stairs: null };
  building.storeys = [...(building.storeys ?? []), S];
  return S;
}

/** A stairs opening (rectangle, mm) in an upper storey. */
export function setStairs(view, a, b) {
  view.stairs = { x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]), pinned: true };
  return view.stairs;
}
