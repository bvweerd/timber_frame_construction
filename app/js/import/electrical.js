// The floor format of home_electrical_plans (docs/plan.md §4) ⇄ the house project. There a floor has walls as
// centre lines with a drawn thickness, in metres with y down (as in the image); here a house has exterior walls on
// the outside of the framing and interior walls on their centre line, in mm with y up. The conversion keeps the
// rooms: the inside face of a drawn exterior wall stays where it is, and the wall line moves out by the depth of
// the chosen build-up (its framing, service cavity and plasterboard). Pure functions, no DOM.
import { projectBuildUps, span, wallBuildUp } from '../core/buildups.js';
import { referenceHouse } from '../core/project.js';
import { addStorey } from '../core/planedit.js';
import { sub, dot, len, unit, signedArea } from '../core/geom2d.js';

const MM = 1000;
const toMM = (p) => [Math.round(p.x * MM), Math.round(-p.y * MM)];
const toM = (p) => ({ x: Math.round(p[0]) / MM, y: Math.round(-p[1]) / MM });
const near = (a, b, tol = 2) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

/**
 * Move an orthogonal loop outwards, edge i by off[i] (negative: inwards). Each corner moves along the outward
 * normals of both its edges. @param {number[][]} P @param {number[]} off
 */
export function offsetLoop(P, off) {
  const s = signedArea(P) > 0 ? 1 : -1, n = P.length;
  const normal = (i) => { const d = unit(sub(P[(i + 1) % n], P[i])); return [s * d[1], -s * d[0]]; };
  return P.map((p, i) => {
    const j = (i + n - 1) % n, a = normal(j), b = normal(i);
    return [Math.round(p[0] + off[j] * a[0] + off[i] * b[0]), Math.round(p[1] + off[j] * a[1] + off[i] * b[1])];
  });
}

/** Exterior centre lines → corners at the crossings of their lines, joined collinear pieces, one closed loop. */
function exteriorLoop(E) {
  // ends near a perpendicular wall move to the crossing of the two lines (imported corners overlap)
  for (const s of E) for (const k of ['a', 'b']) {
    const P = s[k], hor = Math.abs(s.a[1] - s.b[1]) < 1;
    let best = null;
    for (const v of E) {
      if (v === s || (Math.abs(v.a[1] - v.b[1]) < 1) === hor) continue;
      const X = hor ? [v.a[0], s.a[1]] : [s.a[0], v.a[1]], tol = Math.max(s.t, v.t) + 20;
      const lo = hor ? Math.min(v.a[1], v.b[1]) : Math.min(v.a[0], v.b[0]), hi = hor ? Math.max(v.a[1], v.b[1]) : Math.max(v.a[0], v.b[0]);
      const along = hor ? X[1] : X[0], d = len(sub(X, P));
      if (d <= tol && along >= lo - tol && along <= hi + tol && (!best || d < best.d)) best = { d, X };
    }
    if (best) s[k] = best.X;
  }
  // chain the pieces by their ends; a run of collinear pieces becomes one edge
  const used = new Set(), pts = [], src = [];
  let cur = E[0], at = cur?.a;
  while (cur && !used.has(cur)) {
    used.add(cur);
    const far = near(cur.a, at) ? cur.b : cur.a;
    pts.push(at); src.push(cur);
    at = far;
    cur = E.find((w) => !used.has(w) && (near(w.a, at) || near(w.b, at)));
  }
  if (!E.length || used.size !== E.length || !near(at, pts[0])) return null;
  const N = pts.length, straight = (i) => {
    const p = pts[(i + N - 1) % N], q = pts[i], r = pts[(i + 1) % N];
    return Math.abs((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])) < 1;
  };
  const i0 = [...pts.keys()].find((i) => !straight(i));
  if (i0 == null) return null;
  const loop = [], edges = [];
  for (let k = 0; k < N; k++) {
    const i = (i0 + k) % N;
    if (straight(i)) { edges[edges.length - 1].push(src[i]); continue; }
    loop.push(pts[i]); edges.push([src[i]]);
  }
  return { loop, edges };
}

/**
 * Exterior pieces on one line with a gap of at most 3.6 m between them are one wall with a door in the gap (the
 * detection leaves a wide patio door as a gap between two walls). Adds the door to `ops`.
 */
function joinCollinear(E, ops) {
  const pair = () => {
    for (const s of E) for (const v of E) {
      if (s === v) continue;
      const hor = Math.abs(s.a[1] - s.b[1]) < 1;
      if (hor !== (Math.abs(v.a[1] - v.b[1]) < 1)) continue;
      const c = hor ? 1 : 0, o = 1 - c;
      if (Math.abs(s.a[c] - v.a[c]) > Math.max(s.t, v.t) / 2) continue;
      const s0 = Math.min(s.a[o], s.b[o]), s1 = Math.max(s.a[o], s.b[o]), v0 = Math.min(v.a[o], v.b[o]), v1 = Math.max(v.a[o], v.b[o]);
      if (v0 >= s1 && v0 - s1 <= 3600) return { s, v, hor, s0, s1, v0, v1 };
    }
    return null;
  };
  for (let m = pair(); m; m = pair()) {
    const { s, v, hor, s0, s1, v0, v1 } = m, at = (x) => (hor ? [x, s.a[1]] : [s.a[0], x]);
    if (v0 - s1 >= 500) ops.push({ o: { id: `${s.id}+`, kind: 'door', width: (v0 - s1) / MM }, from: s, C: at((s1 + v0) / 2) });
    for (const op of ops) if (op.from === v) op.from = s;
    s.a = at(s0); s.b = at(v1); s.t = Math.max(s.t, v.t);
    E.splice(E.indexOf(v), 1);
  }
  return E;
}

/** Snap an end of an interior wall onto the line of a perpendicular wall it reaches. */
function snapEnd(P, hor, targets, tol) {
  let best = null;
  for (const t of targets) {
    const tHor = Math.abs(t.a[1] - t.b[1]) < 1;
    if (tHor === hor) continue;
    const X = hor ? [t.a[0], P[1]] : [P[0], t.a[1]];
    const lo = tHor ? Math.min(t.a[0], t.b[0]) : Math.min(t.a[1], t.b[1]), hi = tHor ? Math.max(t.a[0], t.b[0]) : Math.max(t.a[1], t.b[1]);
    const along = tHor ? X[0] : X[1], d = len(sub(X, P));
    if (d <= tol && along >= lo - 5 && along <= hi + 5 && (!best || d < best.d)) best = { d, X };
  }
  return best?.X ?? P;
}

/**
 * A floor of home_electrical_plans → a house project. Openings keep their place in the world; rooms keep their
 * polygon. Walls that are not horizontal or vertical are left out with a message.
 * @param {any} floor { walls: [{ id, a, b, thickness, exterior }], openings: [{ wallId, kind, t, width, height?, sill? }], rooms }
 * @param {{ buildUps: any, exterior?: string, interior?: string, name?: string }} o
 * @returns {{ project: any|null, messages: string[] }}
 */
export function fromFloor(floor, { buildUps, exterior = 'wall_standard_195', interior = 'interior_70', name = 'Imported house' }) {
  const messages = [], S = planOf(floor, { buildUps, exterior }, messages);
  if (!S) return { project: null, messages };
  return { project: houseOf(S, { exterior, interior, name }), messages };
}

/** A house project around the plan of its ground storey (planOf). */
function houseOf(S, { exterior, interior, name }) {
  const project = referenceHouse();
  Object.assign(project, { name });
  Object.assign(project.building, {
    buildUps: { exterior, interior },
    walls: S.walls, openings: S.openings, rooms: S.rooms,
    ...(S.points.length ? { electrical: { points: S.points } } : {}),
  });
  return project;
}

/**
 * The plan of one floor: walls, openings, rooms and points in mm. Openings are numbered on from `count` (shared by
 * the storeys, so their ids stay unique); a room keeps its id, which its points refer to, unless it is `taken`. Null when the exterior walls do not close.
 * @param {any} floor @param {{ buildUps: any, exterior: string }} o @param {string[]} messages
 * @param {{ count?: { door: number, window: number }, taken?: Set<string> }} [ids]
 */
function planOf(floor, { buildUps, exterior }, messages, { count = { door: 0, window: 0 }, taken = new Set() } = {}) {
  const [, hi] = span(buildUps[exterior]);
  const all = (floor.walls ?? []).map((w) => ({ id: String(w.id), a: toMM(w.a), b: toMM(w.b), t: Math.round((w.thickness ?? 0.12) * MM), exterior: !!w.exterior, ...(!w.exterior && Object.hasOwn(buildUps, w.buildUp ?? '') ? { buildUp: w.buildUp } : {}) }));
  const walls = all.filter((w) => {
    const d = sub(w.b, w.a);
    if (len(d) < 100) return false;
    if (Math.abs(d[0]) > 10 && Math.abs(d[1]) > 10) { messages.push(`Wall ${w.id} is not horizontal or vertical and was left out (orthogonal plans only for now).`); return false; }
    if (Math.abs(d[0]) <= 10) w.b[0] = w.a[0]; else w.b[1] = w.a[1];
    return true;
  });
  // openings in the world before any wall end moves
  const centreOf = (o) => {
    const w = all.find((x) => x.id === String(o.wallId));
    if (!w) return null;
    const u = unit(sub(w.b, w.a));
    return { o, from: w, C: [w.a[0] + u[0] * o.t * MM, w.a[1] + u[1] * o.t * MM] };
  };
  const ops = (floor.openings ?? []).map(centreOf).filter(Boolean);
  const E = joinCollinear(walls.filter((w) => w.exterior), ops), I = walls.filter((w) => !w.exterior);
  const res = exteriorLoop(E);
  if (!res) { messages.push('The exterior walls do not form one closed loop: draw or correct them, then import again.'); return null; }
  // the wall line: the inside face of the drawn wall moved out by the inner depth of the build-up
  const off = res.edges.map((g) => hi - Math.max(...g.map((w) => w.t)) / 2);
  const line = offsetLoop(res.loop, off);
  const ext = line.map((p, i) => ({ id: res.edges[i][0].id, a: p, b: line[(i + 1) % line.length], exterior: true, from: res.edges[i] }));
  // interior walls: ends onto the exterior lines or the centre line of another interior wall
  for (const w of I) {
    const hor = Math.abs(w.a[1] - w.b[1]) < 1;
    for (const k of ['a', 'b']) w[k] = snapEnd(w[k], hor, [...ext, ...I.filter((x) => x !== w)], 2 * hi + w.t);
  }
  const int = I.filter((w) => len(sub(w.b, w.a)) >= 300).map((w) => ({ id: w.id, a: w.a, b: w.b, exterior: false, from: [w], ...(w.buildUp ? { buildUp: w.buildUp } : {}) }));
  const ids = new Set();
  for (const w of [...ext, ...int]) { let id = w.id, k = 1; while (ids.has(id)) id = `${w.id}_${++k}`; ids.add(id); w.id = id; }
  // openings onto the wall made from their drawn wall, at the same place
  const n = count, openings = [];
  for (const { o, from, C } of ops) {
    const w = [...ext, ...int].find((x) => x.from.some((f) => f.id === from.id || f === from));
    if (!w) { messages.push(`Opening ${o.id ?? ''} lies on a wall that was left out.`); continue; }
    const d = sub(w.b, w.a), L = len(d), u = [d[0] / L, d[1] / L], along = dot(sub(C, w.a), u);
    // widths to the Swedish module of 100 mm (M10 = 1000): a detected width is a few pixels off
    const kind = o.kind === 'window' ? 'window' : 'door', width = Math.round((o.width * MM) / 100) * 100;
    const height = o.height != null ? Math.round(o.height * MM) : kind === 'door' ? 2100 : 1200;
    openings.push({ id: `${kind === 'door' ? 'd' : 'w'}${++n[kind]}`, wall: w.id, kind, centre: Math.round(along - L / 2), width, height, sill: kind === 'window' && o.height != null && o.sill != null ? Math.round(o.sill * MM) : null, header: 'auto', ...(kind === 'door' ? { hinge: 'left' } : {}) });
  }
  const roomId = (id) => { let x = /^[\w-]+$/.test(String(id ?? '')) ? String(id) : ''; for (let k = 1; !x || taken.has(x); k++) x = `r${k}`; taken.add(x); return x; };
  const rooms = (floor.rooms ?? []).filter((r) => r.poly?.length >= 3).map((r, i) => ({ id: roomId(r.id), name: r.name ?? r.type ?? `Room ${i + 1}`, ...(r.type ? { type: r.type } : {}), poly: r.poly.map(toMM) }));
  const { points } = pointsOf(floor, [...ext, ...int], (id) => [...ext, ...int].find((x) => x.from.some((f) => f.id === String(id))), messages);
  return { walls: [...ext, ...int].map(({ from, ...w }) => w), openings, rooms, points };
}

/**
 * A whole home_electrical_plans project → a house project: the floors of its main building by level, the lowest the
 * ground storey, the next the upper storey (building.storeys[0]) with the points of that floor (storey: 1). Walls of
 * the upper floor whose id is used downstairs get a new id (as addStorey does: south → south2); openings and rooms are
 * numbered on. An upper floor without walls of its own gets the exterior walls of the ground storey. More floors
 * than two: the others are left out with a message (two storeys are generated).
 * @param {any} doc a home_electrical_plans project, or a single floor
 * @param {{ buildUps: any, sheathing?: 'osb', exterior?: string, interior?: string, name?: string }} o
 * @returns {{ project: any|null, messages: string[] }}
 */
export function fromProject(doc, { buildUps, sheathing, exterior = 'wall_standard_195', interior = 'interior_70', name = doc?.name ?? 'Imported house' }) {
  const floors = floorsOf(doc), messages = [];
  sheathing ??= floors.length > 1 ? 'osb' : undefined;   // two storeys: braced as in the templates
  buildUps = projectBuildUps({ building: { sheathing } }, buildUps);
  if (!floors.length) return { project: null, messages: ['The project has no floor.'] };
  const count = { door: 0, window: 0 }, taken = new Set(), G = planOf(floors[0], { buildUps, exterior }, messages, { count, taken });
  if (!G) return { project: null, messages };
  const project = houseOf(G, { exterior, interior, name }), B = project.building;
  if (sheathing) B.sheathing = sheathing;
  keepElectrical(B, doc, floors);
  if (floors.length > 2) messages.push(`${floors.length} floors in the electrical project: the ground floor and the one above are read (two storeys are generated); ${floors.slice(2).map((f) => f.name ?? f.id).join(', ')} left out.`);
  const F = floors[1];
  if (!F) return { project, messages };
  const own = (F.walls ?? []).some((w) => w.exterior), U = own ? planOf(F, { buildUps, exterior }, messages, { count, taken }) : null;
  if (own && !U) return { project, messages: [...messages, `The upper floor (${F.name ?? F.id}) is left out.`] };
  const S = addStorey(B);
  if (U) {
    // wall ids of the upper storey: their own, as addStorey gives them
    const used = new Set(B.walls.map((w) => w.id)), rename = new Map();
    for (const w of U.walls) { let id = w.id; while (used.has(id)) id += '2'; used.add(id); rename.set(w.id, id); }
    const to = (id) => rename.get(id) ?? id;
    Object.assign(S, { walls: U.walls.map((w) => ({ ...w, id: to(w.id) })), openings: U.openings.map((o) => ({ ...o, wall: to(o.wall) })), rooms: U.rooms });
    for (const p of U.points) if (p.wall) p.wall = to(p.wall);
    if (U.points.length) B.electrical = { points: [...(B.electrical?.points ?? []), ...U.points.map((p) => ({ ...p, storey: 1 }))] };
  } else {
    const walls = S.walls.map((w) => ({ ...w })), { points } = pointsOf(F, walls, () => null, messages);
    if (points.length) B.electrical = { points: [...(B.electrical?.points ?? []), ...points.map((p) => ({ ...p, storey: 1 }))] };
    messages.push(`The upper floor (${F.name ?? F.id}) has no exterior walls: the upper storey gets the exterior walls of the ground storey; draw its interior walls and the stairs opening.`);
  }
  const st = F.timberStairs;   // written by toFloor: the opening as this app keeps it, in mm
  if (st && ['x0', 'y0', 'x1', 'y1'].every((k) => Number.isFinite(st[k])) && st.x1 > st.x0 && st.y1 > st.y0) S.stairs = { ...st };
  if (!S.stairs) messages.push('The electrical project has no stairs opening: add it to the upper storey in the plan.');
  return { project, messages };
}

/**
 * What only the electrical plan knows (its settings, panels, removed suggestions, own fixtures, circuit choices, test
 * protocol, other buildings) kept with the project under building.electrical.data, so an export gives it back
 * (toElectricalProject). Data: not read here.
 */
function keepElectrical(B, doc, floors) {
  if (!doc?.buildings) return;
  const main = doc.buildings.find((x) => (x.kind ?? 'main') === 'main') ?? doc.buildings[0];
  const floor = (f) => ({ id: f.id, name: f.name, ceiling: f.ceiling ?? null, panels: f.panels ?? [], removed: f.removed ?? [], fixtures: (f.fixtures ?? []).filter((x) => x.origin !== 'label:timber'), ...Object.fromEntries(Object.entries(f).filter(([k]) => !FLOOR.has(k))) });
  const data = { settings: doc.settings ?? {}, overrides: doc.overrides ?? {}, building: { id: main.id, name: main.name, offset: main.offset }, floors: floors.slice(0, 2).map(floor), others: doc.buildings.filter((x) => x !== main), ...Object.fromEntries(Object.entries(doc).filter(([k]) => !DOC.has(k))) };
  B.electrical = { ...B.electrical, data };
}
/** Fields this app makes itself (the rest is carried as it is). */
const FLOOR = new Set('id name level ceiling background walls openings rooms fixtures points panels removed timberStairs'.split(' ')), DOC = new Set('version name settings buildings overrides'.split(' '));

/** The floors of the main building of a home_electrical_plans project by level (a single floor: itself). */
export function floorsOf(doc) {
  if (doc?.walls) return [doc];
  const b = doc?.buildings?.find((x) => (x.kind ?? 'main') === 'main') ?? doc?.buildings?.[0];
  return [...(b?.floors ?? [])].sort((x, y) => (x.level ?? 0) - (y.level ?? 0));
}

/** Point types of home_electrical_plans that hang from the ceiling (app/js/core/types.js, mount: ceiling). */
const CEILING = new Set(['ceiling', 'ap', 'smoke']);
const KEEP = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => !['x', 'y', 'h', 'angle', 'wallId', 'edge', 's'].includes(k)));

/**
 * The points of an electrical floor (outlets, switches, ceiling points, …) on the walls of a house plan: a wall
 * point gets its wall, its place along it (u, mm from a), the height of the centre of its box (z, mm above the
 * floor), its distance from the wall line (n, + to the left of a → b, as drawn) and the side it faces (face +1:
 * the left of a → b, −1: the right); a ceiling point keeps x, y (mm). The
 * other fields of the point are kept as they are (data), so it goes back unchanged. Pure.
 * @param {any} floor @param {{ id: string, a: number[], b: number[] }[]} walls the house walls
 * @param {(id: string) => any} wallOf the house wall made from an electrical wall id
 * @param {string[]} [messages]
 */
export function pointsOf(floor, walls, wallOf = (id) => walls.find((w) => w.id === String(id)), messages = []) {
  const points = [];
  for (const p of floor.points ?? []) {
    const P = toMM(p), data = KEEP(p);
    if (CEILING.has(p.type) || p.h == null) { points.push({ id: String(p.id), type: p.type, wall: null, x: P[0], y: P[1], data }); continue; }
    // the wall it was drawn on, or the nearest one (within 400 mm of the wall line)
    const dist = (w) => { const d = sub(w.b, w.a), L = len(d), r = sub(P, w.a), u = dot(r, d) / L; return u < -50 || u > L + 50 ? Infinity : Math.abs(r[0] * d[1] - r[1] * d[0]) / L; };
    const w = (p.wallId != null && wallOf(p.wallId)) || [...walls].sort((x, y) => dist(x) - dist(y)).find((x) => dist(x) < 400);
    if (!w) { messages.push(`Point ${p.id} (${p.type}) is not on a wall of the plan and was left out.`); continue; }
    const d = unit(sub(w.b, w.a)), left = [-d[1], d[0]], a = ((p.angle ?? 0) * Math.PI) / 180, f = [Math.cos(a), -Math.sin(a)];
    points.push({ id: String(p.id), type: p.type, wall: w.id, u: Math.round(dot(sub(P, w.a), d)), n: Math.round(dot(sub(P, w.a), left)), z: Math.round(p.h * MM), face: dot(f, left) >= 0 ? 1 : -1, ...(p.wallId == null ? { loose: true } : {}), data });
  }
  return { points };
}

/** The electrical points of one storey back where they were drawn (metres, y down), for home_electrical_plans. */
function pointsBack(B, k, S) {
  return (B.electrical?.points ?? []).filter((p) => (p.storey ?? 0) === k).map((p) => {
    if (!p.wall) return { ...p.data, id: p.id, type: p.type, x: p.x / MM, y: -p.y / MM, h: p.data?.h ?? null };
    const w = S.walls.find((x) => x.id === p.wall);
    if (!w) return null;
    const d = unit(sub(w.b, w.a)), n = p.n ?? 0, Q = [w.a[0] + d[0] * p.u - d[1] * n, w.a[1] + d[1] * p.u + d[0] * n], f = [-d[1] * p.face, d[0] * p.face];
    return { ...p.data, id: p.id, type: p.type, x: Math.round(Q[0]) / MM, y: -Math.round(Q[1]) / MM, h: p.z / MM, angle: Math.round((Math.atan2(-f[1], f[0]) * 180) / Math.PI), ...(p.loose ? {} : { wallId: p.wall }) };
  }).filter(Boolean);
}

/**
 * A house project → a floor of home_electrical_plans (walls as centre lines with the thickness of their build-up):
 * the ground storey, or with `storey` k the storey above it (building.storeys[k − 1]).
 * @param {any} project house project @param {any} buildUps rules/buildups.yaml @param {{ doorHead?: number, storey?: number }} [o]
 */
export function toFloor(project, buildUps, { doorHead = 2100, storey = 0 } = {}) {
  const B = project.building, S = storey ? B.storeys[storey - 1] : B, own = projectBuildUps(project, buildUps), depth = (w) => span(wallBuildUp(B, own, w).bu);
  const ext = S.walls.filter((w) => w.exterior), lines = new Map();
  // exterior: the loop moved inwards to the centre of the drawn wall
  const loop = [], order = [];
  let cur = ext[0], at = cur?.a;
  const used = new Set();
  while (cur && !used.has(cur)) { used.add(cur); loop.push(at); order.push(cur); at = near(cur.a, at) ? cur.b : cur.a; cur = ext.find((w) => !used.has(w) && (near(w.a, at) || near(w.b, at))); }
  if (order.length === ext.length && ext.length >= 4) {
    const c = offsetLoop(loop, order.map((w) => { const [lo, hi] = depth(w); return -(hi + lo) / 2; }));
    order.forEach((w, i) => {
      const fwd = near(w.a, loop[i]);
      const [p, q] = [c[i], c[(i + 1) % c.length]];
      lines.set(w.id, { a: fwd ? p : q, b: fwd ? q : p, t: depth(w)[1] - depth(w)[0] });
    });
  }
  // interior walls: an end on an exterior wall moves to the centre of the drawn exterior wall (walls meet there)
  const onExt = (P) => ext.find((e) => { const d = sub(e.b, e.a), L = len(d), r = sub(P, e.a), u = dot(r, d) / L; return Math.abs(r[0] * d[1] - r[1] * d[0]) / L < 2 && u > -2 && u < L + 2; });
  for (const w of S.walls) if (!lines.has(w.id)) {
    const ends = [w.a, w.b].map((P, k) => {
      const e = onExt(P);
      if (!e) return P;
      const [lo, hi] = depth(e), into = unit(sub(k ? w.a : w.b, P));
      return [P[0] + into[0] * (hi + lo) / 2, P[1] + into[1] * (hi + lo) / 2];
    });
    lines.set(w.id, { a: ends[0], b: ends[1], t: depth(w)[1] - depth(w)[0] });
  }
  const walls = S.walls.map((w) => { const l = lines.get(w.id); return { id: w.id, a: toM(l.a), b: toM(l.b), thickness: Math.round(l.t) / MM, exterior: !!w.exterior, ...(w.buildUp && !w.exterior ? { buildUp: w.buildUp } : {}) }; });
  const openings = (S.openings ?? []).filter((o) => lines.has(o.wall)).map((o) => {
    const w = S.walls.find((x) => x.id === o.wall), l = lines.get(o.wall);
    const d = sub(w.b, w.a), L = len(d), u = [d[0] / L, d[1] / L], C = [w.a[0] + u[0] * (L / 2 + o.centre), w.a[1] + u[1] * (L / 2 + o.centre)];
    const t = dot(sub(C, l.a), unit(sub(l.b, l.a)));
    const height = o.height ?? (o.kind === 'door' ? doorHead : 1200), sill = o.kind === 'door' ? 0 : o.sill ?? Math.max(0, doorHead - height);
    return { id: o.id, wallId: o.wall, kind: o.kind, t: Math.round(t) / MM, width: o.width / MM, height: height / MM, sill: sill / MM, exterior: !!w.exterior };
  });
  const rooms = (S.rooms ?? []).map((r) => ({ id: r.id, name: r.name ?? null, type: r.type ?? null, poly: r.poly.map(toM) }));
  return { id: `f${storey + 1}`, name: storey ? 'Upper floor' : 'Ground floor', level: storey, ceiling: null, background: null, walls, openings, rooms, fixtures: [], points: pointsBack(B, storey, S), panels: [], ...(storey && S.stairs ? { timberStairs: S.stairs } : {}) };
}

/** Points this app made from its installations (generate/house/consumers.js). */
const ORIGIN = 'timber:installation';

/**
 * The electrical points of a project with those of its installations. One that came back from the electrical plan stays
 * where it was put there, until its appliance moves here; one whose appliance is gone is left out. Pure.
 * @param {any[]} points building.electrical.points @param {any} power model.layout.services.power
 */
export function withInstallations(points, power) {
  const mine = (power?.points ?? []).map((c) => {
    const from = `${c.appliance ?? '-'} ${c.wall} ${c.at.join(',')}`, old = points.find((p) => p.id === c.id);
    if (old?.data?.from === from) return old;
    const { id, storey, wall, u, n, z, face } = c;
    return { id, type: 'fixed', wall, u, n, z, face, ...(storey ? { storey } : {}), data: {
      ...(c.circuit ? { circuit: c.circuit } : {}), ...old?.data, label: c.label, load: Math.round(c.w), ...(c.appliance ? { appliance: c.appliance } : {}), ...(c.fixture ? { fixtureId: c.fixture } : {}),
      roomId: c.room, origin: ORIGIN, from, pinned: true } };
  });
  return [...points.filter((p) => p.data?.origin !== ORIGIN), ...mine];
}

/** The pieces where the pipes go, in metres; `label`: the electrical app sets them against the nearest wall and keeps them. */
const fixturesBack = (list, k) => list.filter((f) => f.storey === k).map((f) => ({ id: f.id, type: f.type, ...toM(f.at), w: f.w / MM, d: f.d / MM, rot: Math.round((Math.atan2(-f.dir[1], f.dir[0]) * 180) / Math.PI), roomId: f.room, origin: 'label:timber' }));

/**
 * A whole home_electrical_plans project, one floor per storey (its own normalise fills in the settings). With the
 * layout of the model also the connections of the installations, the wet pieces, the outdoor unit of the heat pump, and
 * central ventilation when the house has it (no extract fan per wet room there).
 * @param {any} project @param {any} buildUps @param {any} [layout] model.layout
 */
export function toElectricalProject(project, buildUps, layout = null) {
  const n = (project.building.storeys ?? []).filter((s) => s && Array.isArray(s.walls)).length ? 1 : 0, power = layout?.services?.power;
  const B = power ? { ...project.building, electrical: { ...project.building.electrical, points: withInstallations(project.building.electrical?.points ?? [], power) } } : project.building;
  const kept = project.building.electrical?.data ?? {}, { settings = {}, overrides = {}, building = {}, floors: was = [], others = [], ...rest } = kept;
  const floors = [0, ...(n ? [1] : [])].map((k) => {
    const f = toFloor({ ...project, building: B }, buildUps, { storey: k }), { fixtures: own = [], ...old } = was[k] ?? {};
    return { ...old, ...f, id: old.id ?? f.id, name: old.name ?? f.name, ceiling: old.ceiling ?? f.ceiling, panels: old.panels ?? [], removed: old.removed ?? [], fixtures: [...own, ...(power ? fixturesBack(power.fixtures, k) : [])] };
  });
  const mine = power ? { heatPump: power.outdoorUnit, ventilation: layout.services.air ? 'central' : 'room' } : {};
  return { ...rest, version: 1, name: project.name, settings: { ...settings, construction: 'timber', ceilingHeight: settings.ceilingHeight ?? 2.4, ...mine }, buildings: [{ id: building.id ?? 'b1', name: building.name ?? 'House', kind: 'main', offset: building.offset ?? { x: 0, y: 0 }, floors }, ...others], overrides };
}

/** Scale a floor (walls, openings, rooms) by k about the origin: calibration of an imported image. */
export function scaleFloor(floor, k) {
  const P = (p) => ({ x: p.x * k, y: p.y * k });
  return {
    ...floor,
    walls: floor.walls.map((w) => ({ ...w, a: P(w.a), b: P(w.b), thickness: w.thickness * k })),
    openings: floor.openings.map((o) => ({ ...o, t: o.t * k, width: o.width * k })),
    rooms: floor.rooms.map((r) => ({ ...r, poly: r.poly.map(P) })),
  };
}

/**
 * Outside size of the exterior walls of a floor (metres): [width, depth]. A wall counts with its faces across it and
 * with its end points along it (detected walls run to the outer corner, drawn ones to the centre of the corner).
 */
export function outsideSize(floor) {
  const E = floor.walls.filter((w) => w.exterior), xs = [], ys = [];
  for (const w of E) {
    const h = w.thickness / 2, hor = Math.abs(w.a.y - w.b.y) < Math.abs(w.a.x - w.b.x);
    if (hor) { xs.push(w.a.x, w.b.x); ys.push(w.a.y - h, w.a.y + h); } else { ys.push(w.a.y, w.b.y); xs.push(w.a.x - h, w.a.x + h); }
  }
  return E.length ? [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] : [0, 0];
}
