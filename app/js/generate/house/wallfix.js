// What the fasteners of a wall's plates need to know (walltops.js, wallfeet.js): the force on the wall, the timber and the
// pipes over and under a plate in the coordinates of the wall, the screws that are there already and what they carry.
import { ROLE } from '../../core/roles.js';
import { bounds, inside } from '../../core/geometry.js';
import { refOf } from './plan.js';
import { windForce } from './bracing.js';
import { screw } from './planks.js';

/** A screw ø6 this far from the edge of a plate and of a member along it: 3 d, on the half millimetre of a plate of 70 on the edge of a joist. */
export const EDGE = 17.5;
/** The rule a noggin comes from, which is also the plan it is on: the floor over a crawl space, a floor between the storeys, or the roof. */
export const nogginRule = (h, up) => (up ? (h.levels?.[1] && !h.onFloor ? 'rule:storey.plateNoggin' : 'rule:wall.topNoggin') : h.onFloor ? 'rule:storey.plateNoggin' : 'rule:crawl.plateNoggin');

/** The horizontal force along a wall (kN design) at its top or its bottom plate: the wind forces per wall of stability.js. */
export const wallForce = (h, wall, at) => windForce(h, wall.id, at);

/**
 * The wind square to an outer wall at its top or its foot (kN design): half the height of the storey, pressure outside and suction
 * inside (EN 1991-1-4 7.2.2, 7.2.9); the same for the suction along the sides of the house, zones A to C together.
 */
export function squareForce(h, w) {
  const S = h.rules.structure, W = S.wind;
  return w.exterior && h.loads.wind ? S.safety.gamma_d[h.loads.safetyClass] * S.combination.q * h.loads.wind.qp * (W.cpe.D + Math.abs(W.cpi.suction)) * (h.H / 2000) * (w.len / 1000) : 0;
}
/** What the fasteners of a plate take: the force along the wall and the wind square to it together. */
export const plateForce = (h, w, at) => Math.hypot(wallForce(h, w, at), squareForce(h, w));

/** The strength class of the plates and studs of a wall: never denser than what they are joined to, so it decides what a screw carries. */
export const plateClass = (h, w) => h.b.cat.calcClass(refOf(w).stud);

/** The chords of bought trusses are timber one screws into, like the parts. */
const CHORDS = new Set([ROLE.trussBottomChord, ROLE.trussTopChord, ROLE.hipJack]);
const THINGS = new Set([ROLE.trussWeb, ROLE.trussHeelPost, ROLE.trussHeelDiagonal, ROLE.gusset, ROLE.sewer, ROLE.waterPipe, ROLE.heatingPipe, ROLE.airDuct, ROLE.chimney, ROLE.pipeShaft, ROLE.loftHatch, ROLE.hatchWell]);

/**
 * Everything solid in the model with its bounds: timber: a screw holds in it; hardware: an anchor in the way. With the
 * list of before: what was added since is appended to it.
 */
export function solids(b, all = Object.assign([], { parts: 0, shapes: 0, ends: null })) {
  const add = (d, kind) => all.push({ d, kind, b: bounds([d]) });
  for (; all.parts < b.parts.length; all.parts++) add(b.parts[all.parts], 'timber');
  for (; all.shapes < b.shapes.length; all.shapes++) { const d = b.shapes[all.shapes], k = CHORDS.has(d.role) ? 'timber' : THINGS.has(d.role) ? 'thing' : d.hardware ? 'hardware' : ''; if (k) add(d, k); }
  all.ends = null;
  return all;
}

/** The box of a solid along the wall (u), into the house (v) and over the storey's floor (z). */
export function inWall(w, z, x) {
  const { min, max } = x.b, x0 = min[0] - w.a[0], y0 = min[1] - w.a[1], x1 = max[0] - w.a[0], y1 = max[1] - w.a[1];
  const ua = x0 * w.u[0] + y0 * w.u[1], uc = x1 * w.u[0] + y1 * w.u[1], va = x0 * w.v[0] + y0 * w.v[1], vc = x1 * w.v[0] + y1 * w.v[1];
  return { d: x.d, kind: x.kind, u0: Math.min(ua, uc), u1: Math.max(ua, uc), v0: Math.min(va, vc), v1: Math.max(va, vc), z0: x.b.min[2] - z, z1: x.b.max[2] - z };
}

/** The plates of the carrying layer of a wall, along the wall; the solids near it that are not its own. */
export function surroundings(h, w, all) {
  const z = h.z ?? 0, l = refOf(w), own = `wall/${w.id}/`, mine = all.filter((x) => x.d.element?.startsWith(`${own}${l.role}/`));
  const plate = (role) => mine.filter((x) => x.d.role === role).map((x) => inWall(w, z, x)).sort((a, c) => a.u0 - c.u0);
  const top = plate(ROLE.topPlate), bottom = plate(ROLE.bottomPlate), every = [...top, ...bottom];
  if (!every.length) return null;
  const lo = Math.min(...every.map((x) => x.u0)) - 1300, hi = Math.max(...every.map((x) => x.u1)) + 1300;
  const near = all.filter((x) => !x.d.element?.startsWith(own)).map((x) => inWall(w, z, x)).filter((x) => x.u1 > lo && x.u0 < hi && x.v1 > l.p - 1300 && x.v0 < l.q + 1300);
  // the pipes and ducts that go up beside the wall (services.js), with the insulation of a duct around them
  const V = (h.levels?.[0] ?? h).services ?? h.services, risers = [...(V?.points ?? []).filter((x) => x.id === 'stack' || x.id === 'hood').map((x) => ({ at: x.at, d: x.d ?? 125 })), ...(V?.cooker?.up ? [V.cooker.up] : [])];
  for (const x of risers) { const [u, v] = [w.u, w.v].map((d) => (x.at[0] - w.a[0]) * d[0] + (x.at[1] - w.a[1]) * d[1]), r = x.d / 2 + 55; near.push({ d: {}, kind: 'thing', u0: u - r, u1: u + r, v0: v - r, v1: v + r, z0: -400, z1: 4000 }); }
  const world = (u, v, zz) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v, z + zz];
  return { p: l.p, q: l.q, world, top, bottom, near, studs: mine.filter((x) => ![ROLE.topPlate, ROLE.bottomPlate].includes(x.d.role)).map((x) => inWall(w, z, x)) };
}

const step = (f, k) => f.pos.map((v, i) => v + f.dir[i] * k);
const within = (x, p) => { const { min, max } = x.b; for (let i = 0; i < 3; i++) if (!(p[i] > min[i] - 1 && p[i] < max[i] + 1)) return false; return inside(x.d, p, 0.6); };

/**
 * The screws that already hold a plate to other timber, with what each carries across itself (kN). Of the ø8 screws of
 * the rafters no more is counted than of ø6 (the rules have no ø8 in shear).
 */
// (a squash block carries a post down and holds nothing sideways)
export function present(h, w, all, role) {
  const { b, rules } = h, z = h.z ?? 0, S = rules.structure, own = `wall/${w.id}/`, plates = all.filter((x) => x.d.role === role && x.d.element?.startsWith(own)), out = [];
  if (!plates.length) return out;
  const box = [0, 1, 2].map((i) => [Math.min(...plates.map((x) => x.b.min[i])) - 1, Math.max(...plates.map((x) => x.b.max[i])) + 1]), inBox = (p) => p[0] > box[0][0] && p[0] < box[0][1] && p[1] > box[1][0] && p[1] < box[1][1] && p[2] > box[2][0] && p[2] < box[2][1];
  all.ends ??= b.fixings.filter((x) => x.kind === 'screw').map((f) => ({ f, head: step(f, 1), tip: step(f, f.L - 2) }));
  for (const { f, head, tip } of all.ends) {
    const a = inBox(head) && plates.find((x) => within(x, head)), c = inBox(tip) && plates.find((x) => within(x, tip));
    if (!a === !c) continue;
    const far = a ? tip : head;
    if (!all.some((x) => x.kind === 'timber' && within(x, far) && x.d.role !== ROLE.squashBlock && !x.d.element?.startsWith(own))) continue;
    // how deep it is in the plate: up to the face where it goes over into the other timber
    let t = 0; while (t < f.L && within(a || c, step(f, a ? 1 + t : f.L - 2 - t))) t += 3;
    const [t1, t2] = a ? [t, f.L - t] : [f.L - t, t], at = step(f, f.L / 2);
    out.push({ u: (at[0] - w.a[0]) * w.u[0] + (at[1] - w.a[1]) * w.u[1], z: at[2] - z, R: screw(S, S.fasteners[f.type] && f.d < 6 ? f.type : 'structural_screw_6', plateClass(h, w), t1, Math.min(t2, 100), h, S.wind.duration) });
  }
  return out;
}

/** The place in `free` farthest from what is there: fasteners spread evenly. @param {any[]} free @param {any[]} placed @param {number[]} ends @returns {{ x: any, g: number } | null} */
export function farthest(free, placed, ends) {
  const gap = (u) => (placed.length ? Math.min(...placed.map((x) => Math.abs(x.u - u))) : Math.min(u - ends[0], ends[1] - u));
  return free.reduce((/** @type {any} */ a, x) => { const g = gap(x.u); return !a || g > a.g + 0.5 ? { x, g } : a; }, null);
}
