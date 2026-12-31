// Cut stringers (*sågade vangstycken*) of a stair built on site, on a stud wall (*trappvägg*) each (stairs.js).
// A cut stringer is one board; as parts it is the throat (the strip under the notches, convex) plus a tooth per tread
// (`of` the throat: drawn and fixed, not cut or weighed again). The tread lies on the seat cut i·rise − tread, the
// riser cut is plumb at the going; the throat is the board under the line through the inner corners. Each stringer
// stands on a stud wall: a bottom plate on the floor, studs c/c `wall_spacing_mm` and a sloping top plate under the
// stringer, screwed up into it – the stringer is carried along its length (rules framing.house.storey.stairs).
import { clip } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { along } from './stairflight.js';

/**
 * @param {any} b builder @param {any} A axes of the flight (a up the stair, c across, z up from the floor)
 * @param {{ T: any, n: number, rise: number, going: number, run: number, k: number, cosA: number, vD: number, tt: number,
 *   W: number, ts: number, section: string, angle: number, slab: boolean, z0?: number, foot?: number | null, pre?: string }} o
 *   z0: the level the flight starts from (a landing); foot: where a flight from a landing starts (the face of its rim,
 *   −nosing), its stringers plumb cut against the rim and their stud walls down to the floor; pre: element prefix
 */
export function cutStringers(b, A, o) {
  const { T, n, rise, going, run, k, cosA, vD, tt, W, ts, section, z0 = 0, foot = null, pre = 'stairs' } = o;
  const [wt, ww] = String(T.wall).split('x').map(Number), tp = wt / cosA, rim = foot != null, aS = rim ? foot : 0;
  const inner = (a) => z0 + a * k - tt, bot = (a) => inner(a) + rise - vD, zs = (i) => z0 + i * rise - tt;
  // a short flight from the floor (a few risers to a landing) has no room for a stud wall under it: its stringers stand on
  // the floor, level cut, and span to the landing rim on their own
  const bare = !rim && bot(run) - tp - wt < T.wall_min_mm, zf = bare ? 0 : wt;
  const throat = (vD - rise) * cosA;
  // the throat strip and the teeth, the level cut on the bottom plate (or the plumb cut against the landing rim), the
  // plumb cut against the header or the rim at the top
  const strip = clip(clip(clip([[aS, inner(aS)], [run, inner(run)], [run, bot(run)], [aS, bot(aS)]], [0, -1], -zf), [-1, 0], -aS), [1, 0], run);
  const teeth = [...Array.from({ length: n - 1 }, (_, j) => clip([[j * going, zs(j)], [j * going, zs(j + 1)], [(j + 1) * going, zs(j + 1)]], [0, -1], -zf)),
    // from a landing: the stringer runs on under the nosing of its deck to the rim, its top level with the rim
    ...(rim ? [[[aS, inner(aS)], [aS, z0 - tt], [0, z0 - tt]]] : [])];
  const aF = (zf - z0 - rise + vD + tt) / k, chain = teeth.slice(0, n - 1).flatMap((t, j) => [[j * going, Math.max(zf, zs(j))], [j * going, zs(j + 1)], [(j + 1) * going, zs(j + 1)]]);
  const outline = rim ? [[aS, bot(aS)], [aS, z0 - tt], ...chain, [run, bot(run)]] : [[0, zf], ...chain.slice(1), [run, bot(run)], [aF, zf]];
  const axis = [going, 0, rise], len = Math.hypot(going, rise), ux = going / len, uz = rise / len;
  const pr = outline.map(([a, z]) => a * ux + z * uz), length = Math.max(...pr) - Math.min(...pr);
  const opt = { groups: ['structural'], origin: 'rule:storey.stairs' };
  const ends = rim ? 'plumb cut at the foot against the landing rim and at the top' : 'level cut on the bottom plate, plumb cut at the top';
  const stringers = [0, W - ts].map((c, i) => {
    const s = A.part('Stair stringer (vangstycke)', section, strip.map(([a, z]) => [a, c, z]), [0, 1, 0], axis, { ...opt, role: ROLE.stringer, length, element: `${pre}/stringer/${i}`, note: `konstruktionsvirke ${b.cat.calcClass(section)}, cut: seats and risers sawn out, ${ends} (${o.angle.toFixed(1)}°)` });
    teeth.forEach((t, j) => t.length > 2 && A.part('Stair stringer (vangstycke)', section, t.map(([a, z]) => [a, c, z]), [0, 1, 0], axis, { ...opt, role: ROLE.stringer, of: s, element: `${pre}/stringer/${i}/tooth/${j + 1}` }));
    return s;
  });
  if (bare) return { stringers, outline, throat, tp, ww, wall: null, anchors: 0, length, bare: true, span: (run - Math.max(0, aF)) / cosA };
  // the stud walls: bottom plate, sloping top plate under the stringer (clipped where it meets the bottom plate), studs
  const top = clip([[aS, bot(aS)], [run, bot(run)], [run, bot(run) - tp], [aS, bot(aS) - tp]], [0, -1], -zf);
  const studs = [];
  for (let a = Math.max((2 * zf + tp + 150 - z0 - rise + vD + tt) / k, aS + wt / 2); a < run - wt; a += T.wall_spacing_mm) studs.push(a);
  studs.push(run - wt / 2);
  const studPoly = (a) => [[a - wt / 2, zf], [a + wt / 2, zf], [a + wt / 2, bot(a + wt / 2) - tp], [a - wt / 2, bot(a - wt / 2) - tp]];
  const wsec = T.wall, wo = { groups: ['structural'], origin: 'rule:storey.stairs', across: true };
  let anchors = 0;
  for (const [i, c0] of [[0, 0], [1, W - ww]]) {
    A.box('Stair wall bottom plate', wsec, [aS, c0, 0], [run, c0 + ww, zf], { groups: ['structural'], role: ROLE.stairWallBottomPlate, origin: 'rule:storey.stairs', element: `${pre}/wall/${i}/bottom`, note: `on the floor${o.slab ? ', expansion anchors c/c 1000' : ', screwed into the floor joists'}` });
    A.part('Stair wall top plate', wsec, top.map(([a, z]) => [a, c0, z]), [0, 1, 0], axis, { ...wo, role: ROLE.stairWallTopPlate, element: `${pre}/wall/${i}/top`, note: `sloping, under the stringer (${o.angle.toFixed(1)}°)` });
    studs.forEach((a, j) => A.part('Stair wall stud', wsec, studPoly(a).map(([x, z]) => [x, c0, z]), [0, 1, 0], [0, 0, 1], { ...wo, role: ROLE.stairWallStud, element: `${pre}/wall/${i}/stud/${j}`, note: `top cut at ${o.angle.toFixed(1)}°` }));
    const cs = c0 + (i ? ww - ts / 2 : ts / 2);
    for (const a of studs) for (const dc of [ww / 3, (2 * ww) / 3]) {
      A.screw([a, c0 + dc, 0], [0, 0, 1], { through: zf, receive: 60, penetration: 45, type: 'structural_screw_5', label: 'stair wall: bottom plate – stud' });
      A.screw([a, c0 + dc, bot(a) - 1], [0, 0, -1], { through: tp - 1, receive: 60, penetration: 45, type: 'structural_screw_5', label: 'stair wall: top plate – stud' });
    }
    for (let j = 0; j + 1 < studs.length; j++) {
      const a = (studs[j] + studs[j + 1]) / 2;
      A.screw([a, cs, bot(a) - tp + 1], [0, 0, 1], { through: tp - 1, receive: (vD - rise), penetration: 50, type: 'structural_screw_5', label: 'stair wall: top plate – stringer, from below' });
    }
    anchors += Math.ceil((run - aS) / 1000) + 1;
  }
  const wall = { plates: [[aS, 0], [run, zf]], top, studs: studs.map(studPoly), count: studs.length, topLength: Math.max(...top.map(([a, z]) => a * ux + z * uz)) - Math.min(...top.map(([a, z]) => a * ux + z * uz)), studLengths: studs.map((a) => Math.round(bot(a) - tp - zf)) };
  return { stringers, outline, throat, tp, ww, wall, anchors, length };
}

/**
 * The treads on the seats of cut stringers (and the risers or child-safety strips), from the level z0 of the flight.
 * @param {any} A axes of the flight
 * @param {{ T: any, n: number, rise: number, going: number, nos: number, W: number, ts: number, tt: number, depth: number,
 *   strip: number[], sh: number, riser?: number | null, z0?: number, pre?: string }} o
 */
export function cutTreads(A, o) {
  const { T, n, rise, going, nos, W, ts, tt, depth, strip, sh, riser = null, z0 = 0, pre = 'stairs' } = o;
  const scr = (pos, dir, o2) => A.screw(pos, dir, o2);
  for (let i = 1; i < n; i++) {
    const zt = z0 + i * rise, a0 = (i - 1) * going;
    A.box('Stair tread (plansteg)', T.tread, [a0 - nos, 0, zt - tt], [i * going, W, zt], { groups: ['panels'], role: ROLE.tread, rip: depth, origin: 'rule:storey.stairs', element: `${pre}/tread/${i}`, note: `limfog furu, ripped to ${Math.round(depth)}, nosing rounded` });
    // the tread on the seat, glued and screwed from above into the stringer (holes plugged)
    for (const c of [ts / 2, W - ts / 2]) for (const a of [a0 + 40, i * going - 40]) scr([a, c, zt - 10], [0, 0, -1], { through: tt - 10, receive: 60, penetration: 40, type: 'structural_screw_5', label: 'stair tread – stringer, from above, hole plugged (+ glue)' });
    if (riser) {
      // in front of the tooth of the stringers, on the tread below: the nosing covers it
      A.box('Stair riser (sättsteg)', T.riser, [a0 - riser, 0, zt - rise], [a0, W, zt - tt], { groups: ['panels'], role: ROLE.riserBoard, rip: rise - tt, origin: 'rule:storey.stairs', element: `${pre}/riser/${i}`, note: `limfog furu, ripped to ${Math.round(rise - tt)}` });
      for (const c of [ts / 2, W - ts / 2]) for (const z of [zt - tt - 35, zt - rise + 45]) scr([a0 - riser, c, z], [1, 0, 0], { through: riser, receive: 60, penetration: 40, type: 'structural_screw_5', label: 'stair riser – stringer (+ glue), hole plugged' });
    }
    if (sh > 0) {
      A.box('Stair child-safety strip', T.strip, [a0, ts, zt - tt - sh], [a0 + strip[0], W - ts, zt - tt], { groups: ['structural'], role: ROLE.childSafetyStrip, rip: sh, origin: 'rule:storey.stairs', element: `${pre}/strip/${i}`, note: `under the nosing: the open rise ${Math.round(rise - tt - sh)} mm (≤ 100)` });
      for (const c of along(ts, W - ts)) scr([a0 + strip[0] / 2, c, zt - tt - sh], [0, 0, 1], { through: sh, receive: tt, penetration: 30, type: 'structural_screw_5', label: 'stair strip – tread, from below (+ glue)' });
    }
  }
}
