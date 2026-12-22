// Cut stringers (*sågade vangstycken*) of a stair built on site, on a stud wall (*trappvägg*) each (stairs.js).
// A cut stringer is one board; as parts it is the throat (the strip under the notches, convex) plus a tooth per tread
// (`of` the throat: drawn and fixed, not cut or weighed again). The tread lies on the seat cut i·rise − tread, the
// riser cut is plumb at the going; the throat is the board under the line through the inner corners. Each stringer
// stands on a stud wall: a bottom plate on the floor, studs c/c `wall_spacing_mm` and a sloping top plate under the
// stringer, screwed up into it – the stringer is carried along its length (rules framing.house.storey.stairs).
import { clip } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';

/**
 * @param {any} b builder @param {any} A axes of the flight (a up the stair, c across, z up)
 * @param {{ T: any, n: number, rise: number, going: number, run: number, k: number, cosA: number, vD: number, tt: number,
 *   W: number, ts: number, section: string, angle: number, slab: boolean }} o
 */
export function cutStringers(b, A, o) {
  const { T, n, rise, going, run, k, cosA, vD, tt, W, ts, section } = o;
  const [wt, ww] = String(T.wall).split('x').map(Number), zf = wt, tp = wt / cosA;
  const inner = (a) => a * k - tt, bot = (a) => inner(a) + rise - vD, zs = (i) => i * rise - tt;
  const throat = (vD - rise) * cosA;
  // the throat strip and the teeth, the level cut on the bottom plate, the plumb cut against the header
  const strip = clip(clip(clip([[0, inner(0)], [run, inner(run)], [run, bot(run)], [0, bot(0)]], [0, -1], -zf), [-1, 0], 0), [1, 0], run);
  const teeth = Array.from({ length: n - 1 }, (_, j) => clip([[j * going, zs(j)], [j * going, zs(j + 1)], [(j + 1) * going, zs(j + 1)]], [0, -1], -zf));
  const aF = (zf - rise + vD + tt) / k;
  const outline = [[0, zf], ...teeth.flatMap((t, j) => [[j * going, Math.max(zf, zs(j))], [j * going, zs(j + 1)], [(j + 1) * going, zs(j + 1)]]).slice(1), [run, bot(run)], [aF, zf]];
  const axis = [going, 0, rise], len = Math.hypot(going, rise), ux = going / len, uz = rise / len;
  const pr = outline.map(([a, z]) => a * ux + z * uz), length = Math.max(...pr) - Math.min(...pr);
  const opt = { groups: ['structural'], origin: 'rule:storey.stairs' };
  const stringers = [0, W - ts].map((c, i) => {
    const s = A.part('Stair stringer (vangstycke)', section, strip.map(([a, z]) => [a, c, z]), [0, 1, 0], axis, { ...opt, role: ROLE.stringer, length, element: `stairs/stringer/${i}`, note: `konstruktionsvirke C24, cut: seats and risers sawn out, level cut on the bottom plate, plumb cut at the top (${o.angle.toFixed(1)}°)` });
    teeth.forEach((t, j) => t.length > 2 && A.part('Stair stringer (vangstycke)', section, t.map(([a, z]) => [a, c, z]), [0, 1, 0], axis, { ...opt, role: ROLE.stringer, of: s, element: `stairs/stringer/${i}/tooth/${j + 1}` }));
    return s;
  });
  // the stud walls: bottom plate, sloping top plate under the stringer (clipped where it meets the bottom plate), studs
  const top = clip([[0, bot(0)], [run, bot(run)], [run, bot(run) - tp], [0, bot(0) - tp]], [0, -1], -zf);
  const studs = [];
  for (let a = (2 * zf + tp + 150 - rise + vD + tt) / k; a < run - wt; a += T.wall_spacing_mm) studs.push(a);
  studs.push(run - wt / 2);
  const studPoly = (a) => [[a - wt / 2, zf], [a + wt / 2, zf], [a + wt / 2, bot(a + wt / 2) - tp], [a - wt / 2, bot(a - wt / 2) - tp]];
  const wsec = T.wall, wo = { groups: ['structural'], origin: 'rule:storey.stairs', across: true };
  let anchors = 0;
  for (const [i, c0] of [[0, 0], [1, W - ww]]) {
    A.box('Stair wall bottom plate', wsec, [0, c0, 0], [run, c0 + ww, zf], { groups: ['structural'], role: ROLE.stairWallBottomPlate, origin: 'rule:storey.stairs', element: `stairs/wall/${i}/bottom`, note: `on the floor${o.slab ? ', expansion anchors c/c 1000' : ', screwed into the floor joists'}` });
    A.part('Stair wall top plate', wsec, top.map(([a, z]) => [a, c0, z]), [0, 1, 0], axis, { ...wo, role: ROLE.stairWallTopPlate, element: `stairs/wall/${i}/top`, note: `sloping, under the stringer (${o.angle.toFixed(1)}°)` });
    studs.forEach((a, j) => A.part('Stair wall stud', wsec, studPoly(a).map(([x, z]) => [x, c0, z]), [0, 1, 0], [0, 0, 1], { ...wo, role: ROLE.stairWallStud, element: `stairs/wall/${i}/stud/${j}`, note: `top cut at ${o.angle.toFixed(1)}°` }));
    const cs = c0 + (i ? ww - ts / 2 : ts / 2);
    for (const a of studs) for (const dc of [ww / 3, (2 * ww) / 3]) {
      A.screw([a, c0 + dc, 0], [0, 0, 1], { through: zf, receive: 60, penetration: 45, type: 'structural_screw_5', label: 'stair wall: bottom plate – stud' });
      A.screw([a, c0 + dc, bot(a) - 1], [0, 0, -1], { through: tp - 1, receive: 60, penetration: 45, type: 'structural_screw_5', label: 'stair wall: top plate – stud' });
    }
    for (let j = 0; j + 1 < studs.length; j++) {
      const a = (studs[j] + studs[j + 1]) / 2;
      A.screw([a, cs, bot(a) - tp + 1], [0, 0, 1], { through: tp - 1, receive: (vD - rise), penetration: 50, type: 'structural_screw_5', label: 'stair wall: top plate – stringer, from below' });
    }
    anchors += Math.ceil(run / 1000) + 1;
  }
  const wall = { plates: [[0, 0], [run, zf]], top, studs: studs.map(studPoly), count: studs.length, studLengths: studs.map((a) => Math.round(bot(a) - tp - zf)) };
  return { stringers, outline, throat, tp, ww, wall, anchors, length };
}
