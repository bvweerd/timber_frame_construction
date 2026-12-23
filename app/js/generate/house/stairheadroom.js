// The headroom over the stairs where the roof is above them (a storey and a half: the stairs come up under the
// sloping ceiling). For every tread the lowest member of the roof or of the ceiling of the upper storey over it,
// less the battens and plasterboard under it, against the free height of the rules (BFS 2024:9 2 kap. 25 §). The
// headroom under the floor edge at the bottom of the opening is checked where the flight is made (stairs.js).
import { ROLE } from '../../core/roles.js';
import { add, mul } from '../../core/geometry.js';

const corners = (d) => [...d.bottom, ...d.bottom.map((p) => add(p, mul(d.n, d.t)))];
const LINING = 28 + 13;   // ceiling battens and plasterboard under the members
const STAIR = new Set([ROLE.stringer, ROLE.tread, ROLE.childSafetyStrip, ROLE.riserBoard, ROLE.landingRim, ROLE.landingJoist, ROLE.landingPost, ROLE.landingDeck, ROLE.stairWallStud, ROLE.stairWallTopPlate, ROLE.stairWallBottomPlate, ROLE.railing]);

/** The least headroom over the treads under the roof: { hr, at } or null when nothing of the roof is over them. @param {any} h */
export function headroomUnderRoof(h) {
  const fl = h.floor, T = h.rules.framing.house.storey.stairs;
  if (!fl || !T) return null;
  const { b } = h, zFloor = fl.z0 + fl.depth + (fl.board ?? 0), treads = b.parts.filter((d) => d.role === ROLE.tread);
  if (!treads.length) return null;
  const above = [...b.parts, ...b.shapes.filter((x) => !x.hardware && x.role !== ROLE.ceiling)].filter((d) => !STAIR.has(d.role)).map((d) => { const c = corners(d); return { d, c, z: Math.min(...c.map((q) => q[2])), x0: Math.min(...c.map((q) => q[0])), x1: Math.max(...c.map((q) => q[0])), y0: Math.min(...c.map((q) => q[1])), y1: Math.max(...c.map((q) => q[1])) }; }).filter((x) => x.z > zFloor + 300);
  let worst = null;
  for (const t of treads) {
    const c = corners(t), top = Math.max(...c.map((q) => q[2])), pts = [...c.map((q) => [q[0], q[1]]), [c.reduce((s, q) => s + q[0], 0) / c.length, c.reduce((s, q) => s + q[1], 0) / c.length]];
    for (const p of pts) for (const x of above) {
      if (p[0] < x.x0 || p[0] > x.x1 || p[1] < x.y0 || p[1] > x.y1) continue;
      const hr = underside(x, p) - LINING - top;
      if (!worst || hr < worst.hr) worst = { hr, at: p, what: x.d.name };
    }
  }
  if (worst && worst.hr < T.headroom_mm) b.message('warning', `Stairs: ${Math.round(worst.hr)} mm headroom over a tread under ${/insulation|ceiling/i.test(worst.what) ? 'the sloping ceiling' : worst.what.toLowerCase()} (its plasterboard on battens); BFS 2024:9 2 kap. 25 § asks ${T.headroom_mm} mm. Turn the stairs to come up where the roof is higher, or move the opening towards the ridge.`, 'stairs.headroom');
  return worst;
}

/** The underside of a member over a point: where the vertical through p first meets one of its faces (it is convex). */
function underside(x, p) {
  let z = Infinity;
  for (const f of x.d.faces ?? []) {
    const q = f.pts, a = q[0], u = [q[1][0] - a[0], q[1][1] - a[1], q[1][2] - a[2]], v = [q[2][0] - a[0], q[2][1] - a[1], q[2][2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.abs(n[2]) < 1e-6 * Math.hypot(...n)) continue;
    const zp = a[2] - (n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1])) / n[2];
    if (zp < z && inPlan(p, q)) z = zp;
  }
  return Number.isFinite(z) ? z : x.z;
}

/** A point inside the plan of a face (ray casting, the face seen from above). */
function inPlan(p, q) {
  let r = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) r = !r;
  return r;
}
