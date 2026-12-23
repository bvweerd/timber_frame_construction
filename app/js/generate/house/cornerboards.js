// Corner boards (*knutbrädor*): two boards at every outer corner of the house, over the ends of the cladding, one
// lapping the edge of the other, from the bottom of the cladding up to the eaves. Rules: framing.yaml corner_boards.
import { ROLE } from '../../core/roles.js';
import { cornersOf, growSides } from './groundwork.js';
import { outsideDepth } from './eavescladding.js';

/** @param {any} h the ground storey, with the cladding of the whole house drawn */
export function cornerBoards(h) {
  const { b } = h, C = h.rules.framing.corner_boards, lo = outsideDepth(h), P = h.outline, n = P.length;
  if (!h.walls.some((w) => w.exterior && w.layers.some((l) => l.kind === 'cladding'))) return;
  const Q = growSides(P, P.map(() => lo)), clad = b.shapes.filter((s) => s.role === ROLE.cladding);
  let m = 0;
  b.begin('Corner boards', `${C.t} × ${C.width}`);
  for (const c of cornersOf(P).filter((x) => x.out)) {
    const i = P.indexOf(c.p), q = Q[i], dir = (to) => { const v = [to[0] - q[0], to[1] - q[1]], l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
    const e = dir(Q[(i + 1) % n]), f = dir(Q[(i + n - 1) % n]);
    // the height of the cladding that ends at this corner, on both sides: none on a side against another building
    const ends = (d) => clad.flatMap((s) => [...s.bottom, ...s.top]).filter((v) => { const r = [v[0] - q[0], v[1] - q[1]], a = r[0] * d[0] + r[1] * d[1]; return a > -1 && a < C.width && Math.hypot(r[0] - a * d[0], r[1] - a * d[1]) < C.t + 1; }).map((v) => v[2]);
    const A = ends(e), B = ends(f);
    if (!A.length || !B.length) continue;
    const z0 = Math.min(...A, ...B), z1 = Math.max(...A, ...B);
    // along e, on the face that looks away from f – and round it the board along f
    for (const [d, o, from] of [[e, f, -C.t], [f, e, 0]]) {
      const at = (x, z) => [q[0] + d[0] * x, q[1] + d[1] * x, z];
      b.shape({ name: 'Corner board', role: ROLE.cornerBoard, poly: [at(from, z0), at(from + C.width, z0), at(from + C.width, z1), at(from, z1)], n: [-o[0], -o[1], 0], axis: [0, 0, 1], t: C.t, colour: '#f1ede4', layer: 'cladding' });
      m += (z1 - z0) / 1000;
    }
  }
  if (m) b.quantity('corner_board', m, 'two at every outer corner of the house, over the ends of the cladding, nailed through it into the cavity battens');
  b.end();
}
