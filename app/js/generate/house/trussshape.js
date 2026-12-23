// The members of a factory truss as shapes in the plane of the truss (roof.js, hiproof.js): drawn, not cut; the truss is
// bought as a unit.
import { norm } from '../../core/geometry.js';

/** @param {any} h @param {any} R @returns {{ shape: (what: string[], a: number, pts: number[][]) => any, bar: (what: string[], a: number, p: number[], q: number[]) => any }} */
export function trussShapes(h, R) {
  const { b } = h, A = R.A, tw = Number(R.HR.truss.web.split('x')[1]);
  const shape = ([name, role], a, pts) => b.shape({ name, role, poly: pts.map(([c, z]) => A.p(a, c, z)), n: R.F.along, axis: norm(A.d(0, pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])), t: 45, colour: '#d8b878', layer: 'framing', kg: 0 });
  const bar = (what, a, p, q) => {
    const d = norm([0, q[0] - p[0], q[1] - p[1]]), n = [-d[2] * tw / 2, d[1] * tw / 2];
    return shape(what, a, [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]);
  };
  return { shape, bar };
}
