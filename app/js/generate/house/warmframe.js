// The timber of an insulated storage attic (warmattic.js): the cross battens on edge under the rafters and inside the
// gable studs, with the second layer of wool between them, and where its floor and its low lining at the eaves stand:
// at the inner ends of the heel blocks, which stand on the joists.
import { ROLE } from '../../core/roles.js';
import { underside } from './roofplan.js';

/**
 * How far in from the outside of the framing the floor starts (x), and the height of the low lining (fotskiva) between
 * the floor and the sloping plasterboard there (knee). @param {any} R @param {number} D2 depth of the cross battens
 */
export function atticEdge(R, D2) {
  const f = R.HR.loft.floor_mm, inner = (D2 + 13) / R.ca, x = Math.max(R.tieInfo.fl.insideFace, R.lift ? R.HR.ceiling_tie.block_inside_mm : 0, (f + inner - R.lift) / R.tan);
  return { x, knee: Math.max(0, R.lift + x * R.tan - inner - f) };
}

/** Pieces between p and q within the stock length, joints on one of `at`. @returns {number[][]} */
function pieces(p, q, at, max) {
  const cuts = [p];
  while (q - cuts[cuts.length - 1] > max) {
    const from = cuts[cuts.length - 1], next = at.filter((x) => x > from + 300 && x - from <= max && x < q - 100).at(-1);
    if (next == null) break;
    cuts.push(next);
  }
  return [...cuts, q].slice(1).map((x, i) => [cuts[i], x]);
}

/** @param {any} h top storey, H the top of the joists @param {any} R @param {any} s strip @param {number} D2 @param {number} zc underside of the collar ceiling */
export function crossBattens(h, R, s, D2, zc) {
  const { b } = h, A = R.A, sec = `45x${D2}`, max = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf, gs = 95;
  const { ca, tan } = R, sa = ca * tan, zU = (c) => underside(s, h.H, tan)(c) + R.lift, E = atticEdge(R, D2), on = R.tieInfo.fl.joists.map((j) => j.a), mid = on.map((a) => a + 22.5);
  const o = { groups: ['structural'], role: ROLE.batten }, screw = { through: D2, receive: 95, penetration: 60, type: 'structural_screw_8' };
  b.begin('Cross battens of the storage attic', `45 × ${D2} on edge c/c 600 under the rafters and inside the gable studs, mineral wool between them`);
  // the slope: rows along the ridge from the lining at the eaves up to the collars; m mirrors to the other eaves
  const a0 = s.a0 + gs, a1 = s.a1 - gs, first = E.x + 45, last = (zc - zU(s.c0)) / tan - 45, rows = [];
  for (let x = first; x < last - 200; x += 600 * ca) rows.push(x);
  rows.push(last);
  for (const [side, m] of /** @type {[number, (x: number) => number][]} */ ([[1, (x) => s.c0 + x], [-1, (x) => s.c1 - x]])) for (const [k, x] of rows.entries()) {
    // square to the slope: the outer face against the underside of the rafters
    const z = zU(s.c0 + x), inn = [side * sa, -ca], up = [side * ca, sa];
    for (const [i, [p, q]] of pieces(a0, a1, mid, max).entries()) {
      const P = (a, d) => [a, m(x) + inn[0] * d, z + inn[1] * d];
      A.part('Cross batten of the sloping ceiling', sec, [P(p, 0), P(q, 0), P(q, D2), P(p, D2)], [0, up[0], up[1]], [1, 0, 0], { ...o, origin: 'rule:roof.crossBatten', element: `attic/slope/${side}/${k}/${i}`, length: q - p, note: 'on edge under the rafters, along the ridge, joints under a rafter' });
      const c = [m(x) + up[0] * 22.5 + inn[0] * D2, z + up[1] * 22.5 + inn[1] * D2];
      for (const a of on) for (const u of a + 45 <= q && a >= p ? [a + 22.5] : a + 22.5 === p ? [p + 10] : a + 22.5 === q ? [q - 10] : []) A.screw([u, c[0], c[1]], [0, -inn[0], -inn[1]], { ...screw, label: 'cross batten – rafter' });
    }
  }
  // the gables: level rows inside the studs, under the cross battens of the slope
  const studs = []; for (let c = s.c0 + 300; c < (s.c0 + s.c1) / 2 - 100; c += 600) studs.push(c, s.c0 + s.c1 - c);
  studs.sort((x, y) => x - y);
  for (const e of [0, 1]) if (!s.ends[e]) {
    const g = e ? s.a1 - gs : s.a0 + gs, dir = e ? -1 : 1, zs = [];
    for (let z = h.H + R.HR.loft.floor_mm; z < zc - 200; z += 600) zs.push(z);
    zs.push(zc - 45);
    for (const [k, z] of zs.entries()) {
      const x = Math.max(E.x, (z + 45 + D2 / ca - zU(s.c0)) / tan), c0 = s.c0 + x, c1 = s.c1 - x;
      if (c1 - c0 < 300) continue;
      for (const [i, [p, q]] of pieces(c0, c1, studs, max).entries()) {
        const [lo, hi] = [Math.min(g, g + dir * D2), Math.max(g, g + dir * D2)];
        A.box('Cross batten of the gable', sec, [lo, p, z], [hi, q, z + 45], { ...o, origin: 'rule:roof.crossBatten', element: `attic/gable/${e}/${k}/${i}`, note: 'level, on edge inside the gable studs, joints on a stud' });
        for (const c of studs) for (const u of c - 22.5 >= p && c + 22.5 <= q ? [c] : c === p ? [p + 10] : c === q ? [q - 10] : []) if (zU(Math.min(u, s.c0 + s.c1 - u)) > z + 60) A.screw([g + dir * D2, u, z + 22.5], [-dir, 0, 0], { ...screw, label: 'cross batten – gable stud' });
      }
    }
  }
  b.end();
  return E;
}
