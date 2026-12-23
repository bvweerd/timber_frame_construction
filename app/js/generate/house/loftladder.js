// The loft ladder (*vindstrappa*) folded out, as it hangs in the room under its hatch: the lid open, two stringers and
// the treads down to the floor. One bought unit (rules house_roof.loft.hatch); drawn so that the views and the plans show
// where it comes down.
import { ROLE } from '../../core/roles.js';
import { norm } from '../../core/geometry.js';

const TIMBER = '#d9b36c';

/**
 * @param {any} h top storey (z its floor) @param {any} R @param {{ ga: number, W: number, c0h: number, c1h: number, H: number }} o
 *   the hatch: along ga–ga + W, across c0h–c1h, H the underside of the joists @param {any} out the roof result: out.hatch
 */
export function loftLadder(h, R, { ga, W, c0h, c1h, H }, out) {
  const { b } = h, A = R.A, hatch = R.HR.loft.hatch, z0 = h.z ?? 0, zL = H - 41, tan = Math.tan((hatch.angle * Math.PI) / 180), cos = Math.cos(Math.atan(tan));
  const run = (zL - z0) / tan, reach = 60 + run + 80 * cos / tan;
  // folded out towards the side with the most room to stand in front of the foot
  const room = [1, -1].map((k) => clearance(h, R, ga, W, k > 0 ? c0h + 60 : c1h - 60, k) - (reach - 60)), sd = room[1] > room[0] + 50 ? -1 : 1, free = Math.max(...room);
  const c0 = sd > 0 ? c0h + 60 : c1h - 60, P = (d, z) => [c0 + sd * d, z], down = norm(A.d(0, sd, -tan)), on = (d) => zL - d * tan;
  // the lid, hinged at the end the ladder starts from, against the back of the ladder
  const lid = Math.min(c1h - c0h, run / cos) * cos;
  b.shape({ name: 'Loft ladder hatch', role: ROLE.loftHatch, poly: [P(0, on(0) - 60), P(lid, on(lid) - 60), P(lid, on(lid) - 24), P(0, on(0) - 24)].map(([c, z]) => A.p(ga, c, z)), n: R.F.along, axis: down, t: W, colour: '#8a6d4a', layer: 'other', hardware: { id: hatch.id, label: 'loft ladder' } });
  const side = (W - hatch.ladder_mm) / 2, depth = 80 / cos;
  for (const a of [ga + side, ga + W - side - 22]) b.shape({ name: 'Loft ladder (vindstrappa): stringer', role: ROLE.loftLadder, poly: [P(0, on(0)), P(run, z0), P(run + 80 * cos / tan, z0), P(0, on(0) + depth)].map(([c, z]) => A.p(a, c, z)), n: R.F.along, axis: down, t: 22, colour: TIMBER, layer: 'other' });
  const n = Math.max(2, Math.round((zL - z0) / hatch.tread_mm));
  for (let k = 1; k < n; k++) {
    const z = z0 + ((zL - z0) * k) / n, c = run * (1 - k / n);
    b.shape({ name: 'Loft ladder (vindstrappa): tread', role: ROLE.loftLadder, poly: [P(c, z), P(c + 78, z), P(c + 78, z + 20), P(c, z + 20)].map(([x, y]) => A.p(ga + side + 22, x, y)), n: R.F.along, axis: R.F.across, t: hatch.ladder_mm - 44, colour: TIMBER, layer: 'other' });
  }
  const rect = (a0, a1, p, q) => [[a0, p], [a1, p], [a1, q], [a0, q]].map(([a, c]) => R.F.xy(a, c));
  out.hatch = { a0: ga, a1: ga + W, c0: c0h, c1: c1h, hatch: rect(ga, ga + W, c0h, c1h), ladder: rect(ga + side, ga + W - side, c0, c0 + sd * (reach - 60)), free, sd };
  if (free < hatch.free_at_foot_mm) b.message('warning', `Loft ladder: folded out it leaves ${Math.max(0, Math.round(free))} mm in front of its foot, ${hatch.free_at_foot_mm} mm is needed to step on it (practice) – move the hatch to a place with more room across the ridge.`, 'roof.loft');
}

/**
 * The railing in the loft at the edges of the hatch that a floor touches, open where one steps off the ladder: at its
 * top end (the hinge) when the floor runs on there, else over step_off_mm beside it. The user can leave it out
 * (roof.loft.railing: false). Adds hatch.rails for the plan. @param {any} h @param {any} R @param {any} out the roof result (hatch, loftFloor) @param {number} zF top of the loft floor
 */
export function hatchRailing(h, R, out, zF) {
  const { b } = h, q = out.hatch, L = R.HR.loft.railing, loft = h.project.building.roof.loft;
  if (!q || !L || loft?.railing === false) return;
  const floors = (out.loftFloor ?? []).map((p) => { const k = p.map(R.F.ac), as = k.map((x) => x[0]), cs = k.map((x) => x[1]); return [Math.min(...as), Math.max(...as), Math.min(...cs), Math.max(...cs)]; });
  const floor = (a, c) => floors.some((f) => a > f[0] && a < f[1] && c > f[2] && c < f[3]);
  const mid = [(q.a0 + q.a1) / 2, (q.c0 + q.c1) / 2], top = q.sd > 0 ? q.c0 : q.c1, foot = q.sd > 0 ? q.c1 : q.c0, over = floor(mid[0], top - q.sd * 200);
  const sides = [q.a1, q.a0].map((a, i) => ({ a: a + (i ? -1 : 1) * L.off_mm, on: floor(a + (i ? -200 : 200), mid[1]) })).filter((x) => x.on);
  const runs = sides.map(({ a }, i) => [[a, over || i ? top : top + q.sd * L.step_off_mm], [a, foot]]);
  if (floor(mid[0], foot + q.sd * 200)) runs.push([[q.a0 - L.off_mm, foot + q.sd * L.off_mm], [q.a1 + L.off_mm, foot + q.sd * L.off_mm]]);
  if (!runs.length) return;
  q.rails = runs.map((r) => r.map(([a, c]) => R.F.xy(a, c).slice(0, 2)));
  const len = runs.reduce((x, [p, r]) => x + Math.hypot(p[0] - r[0], p[1] - r[1]), 0) / 1000;
  const bar = (a0, a1, c0, c1, z0, z1) => b.shape({ name: 'Railing beside the loft hatch', role: ROLE.railing, poly: [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => R.A.p(a, c, z0)), n: [0, 0, 1], axis: R.F.along, t: z1 - z0, colour: TIMBER, layer: 'other' });
  for (const [p, r] of runs) {
    const [a0, a1] = [Math.min(p[0], r[0]), Math.max(p[0], r[0])], [c0, c1] = [Math.min(p[1], r[1]), Math.max(p[1], r[1])], w = 22;
    for (const z of [0.5, 1]) bar(a0 - w, a1 + w, c0 - w, c1 + w, zF + L.height_mm * z - 45, zF + L.height_mm * z);
    for (const x of [p, r]) bar(x[0] - w, x[0] + w, x[1] - w, x[1] + w, zF, zF + L.height_mm - 45);
  }
  b.item('railing_indoor', Math.ceil(len), `m beside the loft hatch, ${L.height_mm} high, open where one steps off the ladder (practice); its posts into the trimmer or a joist, not only the floor sheet`);
}

/** The floor (mm) before the foot of a ladder under a hatch with its middle at (a, c), in a room of the usual height: to choose a place. */
export function floorBefore(h, F, hatch, a, c) {
  const W = hatch.width_mm, half = hatch.length_mm / 2 - 60, reach = 2600 / Math.tan((hatch.angle * Math.PI) / 180);
  return Math.max(...[1, -1].map((k) => clearance(h, { F }, a - W / 2, W, c - k * half, k))) - reach;
}

/** The free length (mm) from the hinge at c in direction sd to the first wall in the width of the hatch. */
function clearance(h, R, ga, W, c, sd) {
  let free = 1e5;
  for (const w of h.walls) {
    const v = w.layers.flatMap((l) => [l.p, l.q]), q = [0, w.len].flatMap((u) => [Math.min(...v), Math.max(...v)].map((x) => R.F.ac([w.a[0] + u * w.u[0] + x * w.v[0], w.a[1] + u * w.u[1] + x * w.v[1]])));
    const as = q.map((p) => p[0]), cs = q.map((p) => (p[1] - c) * sd);
    if (Math.max(...as) > ga && Math.min(...as) < ga + W && Math.max(...cs) > 0) free = Math.min(free, Math.max(0, Math.min(...cs)));
  }
  return free;
}

/** The ceiling a0–a1 × c0–c1 in pieces around the hatch. @returns {number[][]} [a0, a1, c0, c1][] */
export function aroundHatch([a0, a1, c0, c1], q) {
  if (!q || q.a0 >= a1 || q.a1 <= a0 || q.c0 >= c1 || q.c1 <= c0) return [[a0, a1, c0, c1]];
  return [[a0, q.a0, c0, c1], [q.a1, a1, c0, c1], [q.a0, q.a1, c0, q.c0], [q.a0, q.a1, q.c1, c1]].filter(([p, r, s, t]) => r - p > 5 && t - s > 5);
}

/** The flat ceiling as shapes (plasterboard on battens), open at the hatch of a loft ladder. */
export function flatCeiling(b, R, rect, z, hatch) {
  for (const [a0, a1, c0, c1] of aroundHatch(rect, hatch)) b.shape({ name: 'Ceiling: plasterboard on battens', role: ROLE.ceiling, poly: [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => R.A.p(a, c, z)), n: [0, 0, 1], axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
}
