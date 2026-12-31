// One flight of a stair with housed treads (stairs.js, stairquarter.js): two limträ stringers with a routed housing
// for each tread, the treads glued in and screwed through the stringers into their ends, a child-safety strip under
// every nosing, screwed the same way. In the axes of the flight: a up the stair from its bottom riser, c across, z up.
import { clip } from '../../core/geometry.js';
import { ROLE, STUDS } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';

/** Points along c0..c1 to test, about every 300 mm (at least two), in the middles of equal steps. */
export const along = (c0, c1) => { const m = Math.max(2, Math.ceil((c1 - c0) / 300)); return Array.from({ length: m }, (_, j) => c0 + ((j + 0.5) * (c1 - c0)) / m); };

/**
 * @param {any} A axes of the flight
 * @param {{ T: any, n: number, rise: number, going: number, nos: number, W: number, ts: number, tt: number, gd: number,
 *   depth: number, inner: number, strip: number[], sh: number, riser?: number | null, k: number, vD: number, section: string, group: string,
 *   note: string, z0?: number, zBot?: number, zTop: number, pre?: string }} o
 *   n: risers of the flight (n − 1 treads) · z0: the level it starts from · zBot/zTop: level cuts of the stringers
 * @returns {{ stringers: any[], poly: number[][], run: number }}
 */
export function housedFlight(A, o) {
  const { T, n, rise, going, nos, W, ts, tt, gd, depth, inner, strip, sh, k, vD, section, group, riser = null, z0 = 0, zBot = 0, zTop, pre = 'stairs' } = o;
  const run = (n - 1) * going;
  const top = (a) => z0 + rise + T.stringer_above_nosing_mm + (a + nos) * k;
  let poly = [[-nos - 2000, top(-nos - 2000)], [run + 2000, top(run + 2000)], [run + 2000, top(run + 2000) - vD], [-nos - 2000, top(-nos - 2000) - vD]];
  poly = clip(clip(clip(clip(poly, [-1, 0], nos), [1, 0], run), [0, -1], -zBot), [0, 1], zTop);
  const stringers = [0, W - ts].map((c, i) => A.part('Stair stringer (vangstycke)', section, poly.map(([a, z]) => [a, c, z]), [0, 1, 0], [going, 0, rise], { groups: [group], role: ROLE.stringer, origin: 'rule:storey.stairs', element: `${pre}/stringer/${i}`, note: o.note }));
  const scr = (pos, dir, o2) => A.screw(pos, dir, o2);
  for (let i = 1; i < n; i++) {
    const zt = z0 + i * rise, a0 = (i - 1) * going;
    A.box('Stair tread (plansteg)', T.tread, [a0 - nos, ts, zt - tt], [i * going, W - ts, zt], { groups: ['panels'], role: ROLE.tread, rip: depth, length: inner + 2 * gd, origin: 'rule:storey.stairs', element: `${pre}/tread/${i}`, note: `limfog furu, ripped to ${Math.round(depth)}, nosing rounded, ${gd} mm into the housing at each end` });
    // glued in the housing, two screws through each stringer into the end of the tread (heads plugged)
    for (const [c, d] of [[0, 1], [W, -1]]) for (const a of [a0 + 40, i * going - 60]) scr([a, c, zt - tt / 2], [0, d, 0], { through: ts, receive: inner, penetration: 70, type: 'structural_screw_5', label: 'stair stringer – tread end, through the housing (+ glue), hole plugged' });
    if (riser) {
      // a riser behind the back edge of the tread below, up to the underside of this one: glued, two screws a side
      const zr = i > 1 ? zt - rise - tt : z0, hr = zt - tt - zr;
      A.box('Stair riser (sättsteg)', T.riser, [a0, ts, zr], [a0 + riser, W - ts, zt - tt], { groups: ['panels'], role: ROLE.riserBoard, rip: hr, origin: 'rule:storey.stairs', element: `${pre}/riser/${i}`, note: `limfog furu, ripped to ${Math.round(hr)}` });
      if (i > 1) for (const c of along(ts, W - ts)) scr([a0 + riser, c, zt - rise - tt / 2], [-1, 0, 0], { through: riser, receive: depth, penetration: 40, type: 'structural_screw_5', label: 'stair riser – back edge of the tread below (+ glue)' });
      for (const c of along(ts, W - ts)) scr([a0 + riser / 2, c, zt], [0, 0, -1], { through: tt, receive: hr, penetration: 30, type: 'structural_screw_5', label: 'stair tread – riser, from above, hole plugged (+ glue)' });
    }
    if (sh > 0) {
      A.box('Stair child-safety strip', T.strip, [a0, ts, zt - tt - sh], [a0 + strip[0], W - ts, zt - tt], { groups: ['structural'], role: ROLE.childSafetyStrip, rip: sh, origin: 'rule:storey.stairs', element: `${pre}/strip/${i}`, note: `under the nosing: the open rise ${Math.round(rise - tt - sh)} mm (≤ 100)` });
      for (const c of along(ts, W - ts)) scr([a0 + strip[0] / 2, c, zt - tt - sh], [0, 0, 1], { through: sh, receive: tt, penetration: 30, type: 'structural_screw_5', label: 'stair strip – tread, from below (+ glue)' });
      // the strip ties the stringers too, a screw through each stringer into its end (hole plugged)
      for (const [c, d] of [[0, 1], [W, -1]]) scr([a0 + strip[0] / 2, c, zt - tt - sh / 2], [0, d, 0], { through: ts, receive: inner, penetration: 70, type: 'structural_screw_5', label: 'stair stringer – strip end (+ glue), hole plugged' });
    }
  }
  return { stringers, poly, run };
}

/** The footprint of a wall (its layers across the line) as a polygon in plan. */
export function wallPoly(w) {
  const lo = Math.min(...w.layers.map((l) => l.p)), hi = Math.max(...w.layers.map((l) => l.q));
  const P = (p, k) => [p[0] + w.v[0] * k, p[1] + w.v[1] * k];
  return [P(w.a, lo), P(w.b, lo), P(w.b, hi), P(w.a, hi)];
}

/** Do two convex polygons in plan overlap by more than `tol` (separating axes)? */
export function overlap(A, B, tol = 1) {
  for (const poly of [A, B]) for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], n = [q[1] - p[1], p[0] - q[0]], l = Math.hypot(...n);
    const pr = (X) => X.map((x) => (x[0] * n[0] + x[1] * n[1]) / l);
    const a = pr(A), b = pr(B);
    if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) <= tol) return false;
  }
  return true;
}

export const insidePoly = (poly, p) => poly.every((q, i) => { const r = poly[(i + 1) % poly.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) >= 0; }) || poly.every((q, i) => { const r = poly[(i + 1) % poly.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) <= 0; });

/** Free distance from p in direction e (plan) to the nearest wall, up to `max`. */
export function freeRun(walls, p, e, max = 3000) {
  const polys = walls.map(wallPoly);
  for (let k = 0; k <= max; k += 10) if (polys.some((q) => insidePoly(q, [p[0] + e[0] * k, p[1] + e[1] * k]))) return k;
  return max;
}

/** b.strength and a message for a member of the stair. */
export function report(b, member, r, name) {
  if (!r?.result) return;
  b.strength.push({ kind: 'beam', member, section: name, span: r.L, load: r.load, ok: r.ok, utilisation: r.result.utilisation, governs: r.result.governs, checks: r.result.checks ?? [] });
  b.message(r.ok ? 'info' : 'error', `${member}: ${name}, utilisation ${percentOf(r.result.utilisation)} % (${r.result.governs}).`, 'strength.stairs');
}

/**
 * A stringer along a wall is screwed to it: through the stringer into each stud it crosses (c/c 600 along the
 * flight, two screws a stud), so the flight leans on the wall and does not rack (practice). Returns the walls used.
 * @param {any} h @param {any} A the axes of the flight (u up the run, v across) @param {{ run: number, W: number, ts: number, z0?: number, zTop?: number, label?: string, poly?: any }} o
 */
export function stringerToWall(h, A, { run, W, ts, poly, label = 'stair stringer' }) {
  const used = [], o = A.p(0, 0, 0), u = A.d(1, 0, 0);
  for (const [c, s] of [[0, -1], [W, 1]]) {
    const p = A.p(0, c, 0), q = A.p(run, c, 0), off = A.d(0, s, 0);
    const band = [p, q, [q[0] + off[0] * 120, q[1] + off[1] * 120], [p[0] + off[0] * 120, p[1] + off[1] * 120]].map((x) => [x[0], x[1]]);
    // a wall along the flight only: one that ends against it has its studs behind each other
    const w = h.walls.find((x) => Math.abs(x.u[0] * u[0] + x.u[1] * u[1]) > 0.99 && overlap(band, wallPoly(x)));
    if (!w) continue;
    used.push(w.id);
    // the layers between the face of the wall and its frame (the plasterboard): the screw passes them
    const frameQ = Math.max(...w.layers.filter((l) => l.kind === 'frame').map((l) => Math.abs(l.q)), ...w.layers.filter((l) => l.kind === 'frame').map((l) => Math.abs(l.p)));
    const gap = Math.max(...w.layers.map((l) => Math.abs(l.q)), ...w.layers.map((l) => Math.abs(l.p))) - frameQ;
    const wp = wallPoly(w), inWall = (d) => overlap([[d.mid[0] - 5, d.mid[1] - 5], [d.mid[0] + 5, d.mid[1] - 5], [d.mid[0] + 5, d.mid[1] + 5], [d.mid[0] - 5, d.mid[1] + 5]], wp, 0);
    for (const d of h.b.parts.filter((x) => STUDS.has(x.role) && inWall(x))) {
      const a = (d.mid[0] - o[0]) * u[0] + (d.mid[1] - o[1]) * u[1], zs = [...d.bottom, ...d.top].map((x) => x[2]);
      if (a < 120 || a > run - 120) continue;
      // the stringer at a: the middle of its depth there (its outline in the plane of the flight, a and z)
      const hit = poly.flatMap((P, k) => { const Q = poly[(k + 1) % poly.length]; return (P[0] - a) * (Q[0] - a) <= 0 && P[0] !== Q[0] ? [P[1] + ((Q[1] - P[1]) * (a - P[0])) / (Q[0] - P[0])] : []; });
      if (hit.length < 2) continue;
      const lo = Math.min(...hit), hi = Math.max(...hit), z = (lo + hi) / 2;
      if (hi - lo < 120 || z < Math.min(...zs) + 60 || z > Math.max(...zs) - 60) continue;
      // through the stringer and the board to the face of this stud (measured: the stringer may stand off the board)
      const at = A.p(a, s < 0 ? ts : W - ts, 0), face = Math.min(...[...d.bottom, ...d.top].map((x) => (x[0] - at[0]) * off[0] + (x[1] - at[1]) * off[1]));
      for (const dz of [-40, 40]) A.screw([a, s < 0 ? ts : W - ts, z + dz], [0, s, 0], { through: Math.max(ts + gap, face), receive: 95, penetration: 50, type: 'structural_screw_6', label: `${label} – stud of wall ${w.id} (through the stringer and the board)` });
    }
  }
  return used;
}
