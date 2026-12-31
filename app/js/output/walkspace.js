// Where one can walk in and around the building (ui/walk.js, the walk through the house in 3D): the floors, the stair and
// the ground as surfaces with a height, the walls and what stands free as solids, the door openings as gaps in the walls, the
// place to start and a place to stand in every room. Everything comes from the layout and the parts of the model, so a building
// without walls, rooms or a flat floor plan still works. Pure: no DOM and no three.js; lengths in mm, angles in radians.
import { furnished, insidePoly, wallsOf } from '../core/furnishplan.js';
import { ROLE, layerOf } from '../core/roles.js';

/** The walker: half the width, the highest step taken (a riser, a door sill), the height that must be free, the least one ducks to. */
export const BODY = { radius: 200, step: 260, height: 1700, duck: 1500 };
/** A person keeps this much from the treads of a stair that are too high to step on. */
const TREAD_GAP = 110;
const ROUND = 14000;   // how far one can walk away from the building
const ON_WALL = 90;    // battens and boards on a wall belong to it

/**
 * @typedef {{ x: number, y: number, z: number }} Spot
 * @typedef {{ poly: number[][], z0: number, z1: number, r: number, box: number[], kind: string }} Solid convex, counterclockwise
 * @typedef {{ k: number, z: number, H: number, outline: number[][], rooms: any[], hole: number[] | null, slope: any }} Level
 * @typedef {{ levels: Level[], solids: Solid[], treads: { poly: number[][], z: number, kind: string }[], doors: any[], steps: any[], leaves: any[], furniture: any[], bounds: number[], ground: (x: number, y: number) => number }} Space
 */

const boxOf = (/** @type {number[][]} */ P) => [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))];
const rect = (/** @type {number[]} */ [x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const inBox = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number[]} */ b, m = 0) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m;
const finite = (/** @type {number[][] | null | undefined} */ P) => !!P && P.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
const signed = (/** @type {number[][]} */ P) => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** The convex hull of points in the plan, counterclockwise. @param {number[][]} pts */
function hull(pts) {
  const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  return P.length < 3 ? P : [...half(P), ...half(P.reverse())];
}

/** @param {number[][]} poly convex @param {number} z0 @param {number} z1 @param {string} kind @param {number} [r] @returns {Solid} */
const solid = (poly, z0, z1, kind, r = BODY.radius) => ({ poly: signed(poly) < 0 ? [...poly].reverse() : poly, z0, z1, r, box: boxOf(poly), kind });

/** The distance from a point to a solid (negative inside) and the direction away from it. @param {Solid} s @param {number} x @param {number} y */
function gap(s, x, y) {
  let deep = -Infinity, n = [1, 0], near = Infinity, c = [0, 0];
  for (let i = 0; i < s.poly.length; i++) {
    const a = s.poly[i], b = s.poly[(i + 1) % s.poly.length], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey); if (L < 1e-6) continue;
    const d = ((x - a[0]) * ey - (y - a[1]) * ex) / L;   // outside: positive
    if (d > deep) { deep = d; n = [ey / L, -ex / L]; }
    const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (L * L))), q = [a[0] + f * ex, a[1] + f * ey], far = Math.hypot(x - q[0], y - q[1]);
    if (far < near) { near = far; c = q; }
  }
  return deep <= 0 || near < 1e-6 ? { d: deep, n } : { d: near, n: [(x - c[0]) / near, (y - c[1]) / near] };
}

/**
 * The height of the ground at a place, outside the building. Flat at the ground level of the layout; the one place to change when the
 * model gets a ground that slopes: everything here asks it for the height at a place, and walkSpace takes another one for a test. @param {any} L model.layout
 */
export const groundOf = (L) => (/** @type {number} */ _x, /** @type {number} */ _y) => L.groundZ ?? 0;

// ---------- from the model to the space ----------

/** The outline of a storey from its exterior walls, end to end; null when they do not close. @param {any[]} walls */
function chain(walls) {
  const ends = walls.map((w) => [[w.o[0], w.o[1]], [w.o[0] + w.u[0] * w.len, w.o[1] + w.u[1] * w.len]]), same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 60, out = [], left = [...ends];
  if (!left.length) return null;
  let [a, b] = /** @type {number[][]} */ (left.shift()); out.push(a);
  while (left.length) { const i = left.findIndex((e) => same(e[0], b) || same(e[1], b)); if (i < 0) return null; const [e] = left.splice(i, 1); out.push(b); b = same(e[0], b) ? e[1] : e[0]; }
  return same(b, out[0]) && out.length > 2 ? out : null;
}

/** The walls of the building by storey: { id, o, u, v, from, len, lo, hi, exterior, storey }. A shed measures from the middle of a wall. @param {any} L */
function walls(L) {
  const n = L.storeys?.length ?? 1;
  return Array.from({ length: n }, (_, k) => wallsOf(L, k).map((w) => ({ ...w, storey: k, from: L.lengths ? 0 : L.frames?.[w.id]?.[0] ?? 0 })).filter((w) => finite([w.o, w.u, w.v, [w.from, w.len], [w.lo, w.hi]]))).flat();
}

/** @param {any} L @param {any[]} W @param {any} roof the roof of the project @returns {Level[]} */
function levelsOf(L, W, roof) {
  const S = L.storeys ?? [{ z: L.zF ?? 0, H: (L.zTop ?? 2400) - (L.zF ?? 0), rooms: [] }], tan = Math.tan(((roof?.pitch ?? 40) * Math.PI) / 180);
  return S.map((s, k) => {
    const mine = W.filter((w) => w.storey === k), ext = mine.filter((w) => w.exterior && !/-(front|cheek)/.test(w.id)), pts = mine.flatMap((w) => [w.from, w.len].map((u) => [w.o[0] + w.u[0] * u, w.o[1] + w.u[1] * u]));
    const outline = (k === 0 && L.outline?.length > 2 ? L.outline : chain(ext)) ?? (pts.length ? rect(boxOf(pts)) : L.outline ?? (L.roofOutline ? rect(L.roofOutline) : []));
    const st = s.stairs, B = s.band, known = finite(outline) && Number.isFinite(s.z ?? 0);   // a storey of a half drawn plan has no floor yet
    return { k, z: known ? s.z ?? 0 : 0, H: s.H ?? 2400, outline: known ? outline : [], rooms: known ? (s.rooms ?? []).filter((r) => finite(r.poly)) : [], hole: st ? [Math.min(st.x0, st.x1), Math.min(st.y0, st.y1), Math.max(st.x0, st.x1), Math.max(st.y0, st.y1)] : null,
      slope: B ? { i: B.axis === 'y' ? 1 : 0, lo: B.lo, hi: B.hi, tan, free: s.dormers ?? [] } : null };
  });
}

/** Can one go through this opening: a door or a passage down to the floor. @param {any} o */
const passable = (o) => o.kind === 'door' && !o.gable && (o.z0 ?? 0) < 300 && o.z1 - (o.z0 ?? 0) > 1600;

/** The walls as solids with the door openings left out, and those openings. @param {any} L @param {any[]} W @param {Level[]} levels */
function wallSolids(L, W, levels) {
  const solids = [], doors = [];
  for (const w of W) {
    const z = levels[w.storey].z, at = (u, v) => [w.o[0] + w.u[0] * u + w.v[0] * v, w.o[1] + w.u[1] * u + w.v[1] * v], block = (u0, u1) => { if (u1 - u0 > 1) solids.push(solid([at(u0, w.lo), at(u1, w.lo), at(u1, w.hi), at(u0, w.hi)], z, z + levels[w.storey].H, 'wall')); };
    let u = w.from;
    for (const o of (L.openings?.[w.id] ?? []).filter(passable).sort((a, b) => a.u0 - b.u0)) {
      block(u, o.u0); u = Math.max(u, o.u1);
      const mid = (o.u0 + o.u1) / 2;
      doors.push({ id: o.id, wall: w.id, storey: w.storey, z, w, o, exterior: w.exterior, width: o.u1 - o.u0, at: (/** @type {number} */ v) => at(mid, v), sill: (/** @type {number} */ v, /** @type {number} */ end) => at(end ? o.u1 : o.u0, v), poly: [at(o.u0, w.lo), at(o.u1, w.lo), at(o.u1, w.hi), at(o.u0, w.hi)], top: z + o.z1 });
    }
    block(u, w.len);
  }
  return { solids, doors };
}

/** The steps of the stair with their heights: treads, landing and winding treads. @param {any} L @param {number} z the floor it starts on */
function stairTreads(L, z) {
  const S = L.stairs; if (!S?.treads) return [];
  const flat = S.winders ?? (S.landing?.poly ? [{ poly: S.landing.poly, z: S.zL }] : []);
  return [...S.treads.map((poly, i) => ({ poly, z: S.treadZ?.[i] ?? (i + 1) * S.rise })), ...flat].map((x) => ({ poly: x.poly.map((p) => [p[0], p[1]]), z: z + x.z, kind: 'stair' }));
}

/** Steps up to an outer door that is too high to step into: a landing before the door and treads down to the ground. They are not in the design. */
function doorSteps(d, ground, terraces) {
  const w = d.w, out = d.at(w.lo - 700), drop = d.z - ground(out[0], out[1]);
  if (!d.exterior || drop <= BODY.step || drop > 1500 || terraces.some((t) => insidePoly(out, t.poly))) return [];
  const n = Math.ceil(drop / 185), rise = drop / n, half = Math.max(d.width, 900) / 2 + 100, mid = (d.o.u0 + d.o.u1) / 2, at = (u, v) => [w.o[0] + w.u[0] * u + w.v[0] * v, w.o[1] + w.u[1] * u + w.v[1] * v];
  return Array.from({ length: n - 1 }, (_, i) => { const v1 = i ? w.lo - 900 - (i - 1) * 290 : 0, v0 = w.lo - 900 - i * 290; return { poly: [at(mid - half, v0), at(mid + half, v0), at(mid + half, v1), at(mid - half, v1)], z: d.z - (i + 1) * rise, kind: 'step', foot: d.z - drop }; });
}

/**
 * The leaves of the doors, turned open against the side of their opening: seen, but not in the way. A passage and a garage door have none, and
 * a leaf that would stand in a wall is left out. @param {any[]} doors @param {Solid[]} inWalls
 */
function openLeaves(doors, inWalls) {
  return doors.filter((d) => d.o.product !== 'passage' && d.o.product !== 'garage_door').flatMap(({ w, o, z, exterior }) => {
    const outward = exterior !== (o.opens === 'other'), face = outward ? w.lo : w.hi, dir = outward ? -1 : 1, wide = o.u1 - o.u0 >= 1500, mid = (o.u0 + o.u1) / 2;
    return (wide ? [[o.u0, mid], [o.u1, mid]] : [o.hinge === 'right' ? [o.u1, o.u0] : [o.u0, o.u1]]).flatMap(([hinge, free]) => {
      const r = Math.abs(free - hinge) - 30, s = Math.sign(free - hinge), a = hinge - 15 * s, b = a - 40 * s, u0 = Math.min(a, b), u1 = Math.max(a, b);
      const at = (/** @type {number} */ u, /** @type {number} */ v) => [w.o[0] + w.u[0] * u + w.v[0] * (face + dir * v), w.o[1] + w.u[1] * u + w.v[1] * (face + dir * v)], poly = [at(u0, 10), at(u1, 10), at(u1, r), at(u0, r)];
      if (inWalls.some((q) => q.z0 < z + 1000 && q.z1 > z + 1000 && [r * 0.5, r].some((v) => { const [x, y] = at((a + b) / 2, v); return inBox(x, y, q.box) && gap(q, x, y).d < 0; }))) return [];
      return [{ at, u0, u1, r, z0: z + 15, z1: z + o.z1 - 25, wide, exterior, seen: solid(poly, z, z + o.z1, 'leaf', 0) }];
    });
  });
}

const STANDS = new Set([ROLE.stove, ROLE.chimney, ROLE.serviceUnit, ROLE.pipeShaft, ROLE.existing, ROLE.saunaBench, ROLE.saunaHeater]), LOOSE = new Set([ROLE.downpipe, ROLE.sewer, ROLE.waterPipe, ROLE.heatingPipe, ROLE.airDuct, ROLE.railing, ROLE.screen, ROLE.saunaPanel]);
/** What stands free of the walls: stove, shafts, units, an existing building, and every post (upright and slender), whatever it carries. @param {any} model @param {Solid[]} inWalls */
function standing(model, inWalls) {
  const out = [];
  for (const d of [...model.parts, ...model.shapes, ...(model.layout?.services?.shapes ?? [])]) {
    const stands = STANDS.has(d.role); if (!stands && (LOOSE.has(d.role) || /^(services|cladding)$/.test(layerOf(d)) || !d.bottom)) continue;
    const P = [...d.bottom, ...d.top], z0 = Math.min(...P.map((p) => p[2])), z1 = Math.max(...P.map((p) => p[2])), b = boxOf(P);
    if (!stands && (z1 - z0 < 1400 || b[2] - b[0] > 450 || b[3] - b[1] > 450)) continue;
    const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
    if (!stands && inWalls.some((s) => z0 < s.z1 && z1 > s.z0 && inBox(x, y, s.box, ON_WALL) && gap(s, x, y).d < ON_WALL)) continue;
    const poly = hull(P); if (poly.length > 2) out.push(solid(poly, z0, z1, d.role));
  }
  return out;
}

/** How high a piece of the furnishing proposal is (practice), mm. @type {Record<string, number>} */
const HIGH = { bed2: 500, bed1: 500, wardrobe: 2100, wc: 420, basin: 850, tub: 560, washer: 850, dryer: 850, pump: 1900, desk: 740, sofa: 780, kitchen: 900, fridge: 2050, coats: 2000, shelf: 1900, table: 740, panel: 2000 };
const BUILT = new Set(['benchTop', 'benchLow', 'heater']);   // of a sauna: in the model
/** The furnishing proposal of the permit plan (core/furnish.js) as boxes: not part of the model. @param {any} L @returns {{ kind: string, box: number[], dir: number[], z: number, h: number, storey: number }[]} */
export function furnitureOf(L) {
  if (!L?.storeys || !L.wallAxes) return [];
  return L.storeys.flatMap((s, k) => furnished(L, k).rooms.flatMap((r) => r.pieces.filter((p) => p.kind !== 'turn' && !BUILT.has(p.kind)).map((p) => ({ kind: p.kind, box: p.box, dir: p.dir, z: s.z ?? 0, h: p.kind === 'wardrobe' && !p.mark ? 1100 : HIGH[p.kind] ?? 30, storey: k }))));
}

/**
 * The space one can walk in, or null when there is nothing to walk in (an empty plan, or one of which so little is drawn that nobody can stand in it).
 * @param {any} res result of run() @param {{ furniture?: ReturnType<typeof furnitureOf>, ground?: (x: number, y: number) => number }} [o] pieces that stand in the way; another ground
 * @returns {Space | null}
 */
export function walkSpace(res, { furniture = [], ground = groundOf(res?.model?.layout ?? {}) } = {}) {
  const L = res?.model?.layout; if (!L) return null;
  const W = L.wallAxes ? walls(L) : [], levels = levelsOf(L, W, res.project?.building?.roof);
  if (!(levels[0]?.outline.length > 2)) return null;
  const { solids, doors } = wallSolids(L, W, levels);
  const terraces = (L.terraces ?? []).filter((t) => t.outline?.length > 2).map((t) => ({ poly: t.outline, z: levels[0].z - (t.below ?? 40), kind: 'terrace' }));
  // the door sill reaches the facade, so there is no gap between the floor and what lies before the door
  const sills = doors.filter((d) => d.exterior).map((d) => ({ poly: [d.sill(d.w.lo - 160, 0), d.sill(d.w.lo - 160, 1), d.sill(d.w.hi, 1), d.sill(d.w.hi, 0)], z: d.z, kind: 'sill' }));
  const steps = doors.flatMap((d) => doorSteps(d, ground, terraces)), stairs = stairTreads(L, levels[0].z), b = boxOf(levels.flatMap((l) => l.outline));
  const space = {
    levels, doors, steps, leaves: openLeaves(doors, solids), treads: [...sills, ...stairs, ...steps, ...terraces], ground, bounds: [b[0] - ROUND, b[1] - ROUND, b[2] + ROUND, b[3] + ROUND],
    solids: [...solids, ...standing(res.model, solids), ...stairs.map((t) => solid(t.poly, t.z - 60, t.z, 'tread', TREAD_GAP)), ...steps.map((t) => solid(t.poly, t.foot, t.z, 'step', TREAD_GAP)),
      ...furniture.filter((f) => f.h > 100).map((f) => solid(rect(f.box), f.z, f.z + f.h, f.kind, 120))],
    furniture,
  };
  return canStand(space, startOf(space)) ? space : null;
}

// ---------- standing and walking ----------

/** The free height under a sloping ceiling (from the floor), Infinity where it is flat. @param {Level} l @param {number} x @param {number} y */
function under(l, x, y) {
  const s = l.slope; if (!s || s.free.some((d) => inBox(x, y, d))) return Infinity;
  const c = s.i ? y : x, out = Math.max(s.lo - c, c - s.hi);
  return 1900 - out * s.tan;
}
/** Is a place on the floor of a storey: inside its walls, not in the stairs opening. @param {Level} l @param {number} x @param {number} y */
const onFloor = (l, x, y) => !(l.hole && inBox(x, y, l.hole)) && insidePoly([x, y], l.outline);

/** The surface one stands on at a place, coming from the height z: the highest within a step; null when there is none. @param {Space} s @param {number} x @param {number} y @param {number} z @param {number} [step] */
export function surfaceAt(s, x, y, z, step = BODY.step) {
  if (!inBox(x, y, s.bounds)) return null;
  let best = null;
  const take = (/** @type {number} */ h) => { if (Math.abs(h - z) <= step && (best == null || h > best)) best = h; };
  for (const t of s.treads) if (Math.abs(t.z - z) <= step && insidePoly([x, y], t.poly)) take(t.z);
  for (const l of s.levels) if (Math.abs(l.z - z) <= step && onFloor(l, x, y) && under(l, x, y) >= BODY.duck) take(l.z);
  if (!insidePoly([x, y], s.levels[0].outline)) take(s.ground(x, y));
  return best;
}

const CELL = 700;
/** @type {WeakMap<Space, Map<number, Solid[]>>} the solids around every square of the plan, found when one first comes there */
const around = new WeakMap();
/** @param {Space} s @param {number} x @param {number} y */
function close(s, x, y) {
  let map = around.get(s); if (!map) around.set(s, map = new Map());
  const i = Math.floor(x / CELL), j = Math.floor(y / CELL), key = i * 100003 + j;
  let list = map.get(key);
  if (!list) map.set(key, list = s.solids.filter((q) => q.box[0] - q.r < (i + 1) * CELL && q.box[2] + q.r > i * CELL && q.box[1] - q.r < (j + 1) * CELL && q.box[3] + q.r > j * CELL));
  return list;
}
/** The solids a walker at height z touches or comes near. @param {Space} s @param {number} x @param {number} y @param {number} z */
const near = (s, x, y, z) => close(s, x, y).filter((q) => q.z1 > z + BODY.step && q.z0 < z + BODY.height && inBox(x, y, q.box, q.r));

/** Can one stand here: a surface at this height and clear of every solid. @param {Space} s @param {Spot} p */
export const canStand = (s, p) => surfaceAt(s, p.x, p.y, p.z) != null && near(s, p.x, p.y, p.z).every((q) => gap(q, p.x, p.y).d >= q.r - 1);

/** One small move, or null when it is blocked: a solid never gets nearer than its distance (one that is too near already may be left). */
function tryMove(s, p, dx, dy) {
  const x = p.x + dx, y = p.y + dy, z = surfaceAt(s, x, y, p.z);
  /** @type {number[][]} */ const hit = [];
  for (const q of near(s, x, y, p.z)) { const a = gap(q, x, y); if (a.d < q.r - 1e-6 && a.d < gap(q, p.x, p.y).d - 1e-6) hit.push(a.n); }
  return { to: z != null && !hit.length ? { x, y, z } : null, hit };
}

/** A small move that slides along what is in the way: walls first, then a railing or an edge. @param {Space} s @param {Spot} p @returns {Spot} */
function slide(s, p, dx, dy) {
  let x = dx, y = dy;
  for (let i = 0; i < 3; i++) {
    const { to, hit } = tryMove(s, p, x, y);
    if (to) return to;
    if (!hit.length) break;
    for (const n of hit) { const into = x * n[0] + y * n[1]; if (into < 0) { x -= into * n[0]; y -= into * n[1]; } }
    if (Math.hypot(x, y) < 0.02 * Math.hypot(dx, dy)) break;
  }
  for (const deg of [20, 40, 60, 80]) for (const side of [1, -1]) {
    const a = (side * deg * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a), { to } = tryMove(s, p, c * (dx * c - dy * k), c * (dx * k + dy * c));
    if (to) return to;
  }
  return p;
}

/** Walk from a place by (dx, dy), in small moves so nothing is jumped over. @param {Space} s @param {Spot} from @param {number} dx @param {number} dy @returns {Spot} */
export function walk(s, from, dx, dy) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 50));
  let p = from;
  for (let i = 0; i < n; i++) p = slide(s, p, dx / n, dy / n);
  return p;
}

/** The highest the eye can be at a place: under the ceiling, the slope, a door head or the floor above. @param {Space} s @param {Spot} p */
export function eyeLimit(s, p) {
  let top = Infinity;
  for (const d of s.doors) if (Math.abs(d.z - p.z) < 300 && insidePoly([p.x, p.y], d.poly)) top = Math.min(top, d.top);
  for (const l of s.levels) {
    if (Math.abs(l.z - p.z) < 300 && onFloor(l, p.x, p.y)) top = Math.min(top, l.z + (l.slope ? under(l, p.x, p.y) : l.H - 40));
    if (l.z > p.z + 900 && onFloor(l, p.x, p.y)) top = Math.min(top, l.z - 290);   // the floor above with its ceiling
  }
  return top - 90;
}

/** The place nearest to p where one can stand, on the floors within `step` of its height; null when there is none within 4 m. @param {Space} s @param {Spot} p @param {number} [step] @returns {Spot | null} */
export function nearest(s, p, step = 600) {
  for (let r = 0; r <= 4000; r += 100) for (let i = 0, n = r ? Math.ceil((2 * Math.PI * r) / 150) : 1; i < n; i++) {
    const a = (2 * Math.PI * i) / n, x = p.x + r * Math.cos(a), y = p.y + r * Math.sin(a), z = surfaceAt(s, x, y, p.z, step);
    if (z != null && canStand(s, { x, y, z })) return { x, y, z };
  }
  return null;
}

/** The room a place is in, or null (outside, on the stair). @param {Space} s @param {Spot} p */
export function roomAt(s, p) {
  const l = [...s.levels].reverse().find((q) => q.z <= p.z + BODY.step && insidePoly([p.x, p.y], q.outline));
  return l && Math.abs(l.z - p.z) < 900 ? l.rooms.find((r) => r.poly?.length > 2 && insidePoly([p.x, p.y], r.poly)) ?? null : null;
}

/** Where the walk starts: just outside the entrance door looking in, else inside it, else before the building. @param {Space} s @returns {Spot & { yaw: number }} */
export function startOf(s) {
  const out = s.doors.filter((d) => d.exterior), zero = Math.max(0, s.levels.findIndex((l) => l.outline.length && l.z >= -10)), first = out.some((d) => d.storey === zero) ? zero : Math.min(...out.map((d) => d.storey)), type = (d) => { const [x, y] = d.at(d.w.hi + 400); return s.levels[d.storey].rooms.find((r) => r.poly?.length > 2 && insidePoly([x, y], r.poly))?.type ?? ''; };
  const score = (d) => (/entrance|hall/.test(type(d)) ? 0 : 4) + (d.o.product === 'garage_door' ? 3 : d.width >= 1500 ? 2 : 0);
  for (const d of out.filter((x) => x.storey === first).sort((a, b) => score(a) - score(b))) {
    const yaw = Math.atan2(d.w.v[1], d.w.v[0]);
    for (const v of [-1500, -1200, -900, -650]) { const [x, y] = d.at(d.w.lo + v), z = [...s.treads.filter((t) => t.kind !== 'stair' && insidePoly([x, y], t.poly)).map((t) => t.z), s.ground(x, y)][0]; if (d.z - z < 1500 && canStand(s, { x, y, z })) return { x, y, z, yaw }; }
    for (const v of [500, 800, 300]) { const [x, y] = d.at(d.w.hi + v), p = { x, y, z: d.z }; if (canStand(s, p)) return { ...p, yaw }; }
  }
  const b = boxOf(s.levels[0].outline), x = (b[0] + b[2]) / 2, y = b[1] - 4000, z = s.ground(x, y);
  return { ...(nearest(s, { x, y, z }) ?? { x, y, z }), yaw: Math.PI / 2 };
}

/** The places the user can choose: every room of every storey, or the inside of a building without rooms. @param {Space} s @returns {{ id: string, storey: number, name: string }[]} */
export function placesOf(s) {
  const rooms = s.levels.flatMap((l) => l.rooms.filter((r) => r.poly?.length > 2).map((r) => ({ id: `${l.k}:${r.id}`, storey: l.k, name: r.name ?? r.id })));
  return rooms.length ? rooms : [{ id: '0:', storey: 0, name: '' }];
}

/** How far one sees from a place in a direction before a wall, an open door or tall furniture, within the room. @param {Space} s @param {number} x @param {number} y @param {number} z @param {number} a @param {number[][]} poly */
function sight(s, x, y, z, a, poly) {
  const c = Math.cos(a), k = Math.sin(a);
  for (let d = 200; d < 8000; d += 200) {
    const X = x + d * c, Y = y + d * k, meets = (/** @type {Solid} */ q) => q.z1 > z + 1300 && q.z0 < z + 1300 && inBox(X, Y, q.box, 40) && gap(q, X, Y).d < 40;
    if (!insidePoly([X, Y], poly) || close(s, X, Y).some(meets) || s.leaves.some((q) => meets(q.seen))) return d;
  }
  return 8000;
}

const SEEN = new Set([ROLE.saunaBench, ROLE.saunaHeater, ROLE.stove]);
/** What makes a view of a room worth looking at, by direction: furniture (up to three pieces) counts for it, an open door close by against it. @param {Space} s @param {Level} l @param {number[][]} poly */
function sights(s, l, poly) {
  const mid = (/** @type {number[]} */ b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], here = (/** @type {any} */ q) => insidePoly(mid(q.box), poly);
  const things = [...s.furniture.filter((f) => f.storey === l.k && f.h > 100 && here(f)), ...s.solids.filter((q) => SEEN.has(q.kind) && Math.abs(q.z0 - l.z) < 1500 && here(q))].map((q) => mid(q.box));
  const open = s.leaves.filter((q) => Math.abs(q.z0 - l.z) < 300).map((q) => mid(q.seen.box));
  const within = (/** @type {number[]} */ p, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ a, /** @type {number} */ wide) => Math.cos(Math.atan2(p[1] - y, p[0] - x) - a) > Math.cos(wide);
  return (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ a) => 4000 * Math.min(3, things.filter((p) => { const d = Math.hypot(p[0] - x, p[1] - y); return d > 900 && d < 7000 && within(p, x, y, a, 0.5); }).length)
    - open.reduce((t, p) => { const d = Math.hypot(p[0] - x, p[1] - y); return t + (d < 2600 && within(p, x, y, a, 0.85) ? 3 * (2600 - d) : 0); }, 0);
}

/** A place to stand in a room, with the widest view of it; null when there is no room for it. @param {Space} s @param {string} id of placesOf @returns {(Spot & { yaw: number }) | null} */
export function standIn(s, id) {
  const l = s.levels[Number(id.split(':')[0])], poly = l?.rooms.find((r) => `${l.k}:${r.id}` === id)?.poly ?? l?.outline; if (!poly) return null;
  const doors = s.doors.filter((d) => d.storey === l.k).map((d) => ({ box: boxOf(d.poly) })), inDoor = (/** @type {number} */ x, /** @type {number} */ y) => doors.some((d) => inBox(x, y, d.box, 350));   // not in the way of a door
  const b = boxOf(poly), z = l.z, worth = sights(s, l, poly), look = (/** @type {number} */ step, /** @type {number} */ wide) => {
    /** @type {any} */ let best = null;
    for (let x = b[0] + step / 2; x < b[2]; x += step) for (let y = b[1] + step / 2; y < b[3]; y += step) {
      if (!insidePoly([x, y], poly) || surfaceAt(s, x, y, z, 1) == null || !canStand(s, { x, y, z }) || inDoor(x, y)) continue;
      const free = Math.min(wide, ...near(s, x, y, z).map((q) => gap(q, x, y).d), ...s.solids.filter((q) => q.z1 > z + 300 && q.z0 < z + 1700 && inBox(x, y, q.box, wide)).map((q) => gap(q, x, y).d), ...s.leaves.map((q) => gap(q.seen, x, y).d)), far = Array.from({ length: 16 }, (_, i) => sight(s, x, y, z, (i * Math.PI) / 8, poly));
      for (let i = 0; i < 16; i++) {
        const [p, q, m, n, o] = [14, 15, 0, 1, 2].map((k) => far[(i + k) % 16]), v = m + q + n + (p + o) / 2 + 2 * free + worth(x, y, (i * Math.PI) / 8);
        if (!best || v > best.v) best = { v, x, y, z, yaw: (i * Math.PI) / 8 };
      }
    }
    return best;
  };
  const size = Math.min(b[2] - b[0], b[3] - b[1]), p = look(Math.max(200, Math.min(500, size / 5)), 600) ?? look(120, 200) ?? (doors.splice(0), look(120, 200));
  return p && { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
}
