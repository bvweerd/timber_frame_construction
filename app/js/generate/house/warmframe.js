// The timber of an insulated storage attic (warmattic.js): the cross battens on edge under the rafters and inside the
// gable studs, with the second layer of wool between them, and where its floor and its low lining at the eaves stand:
// at the inner ends of the heel blocks, which stand on the joists.
import { ROLE } from '../../core/roles.js';
import { underside } from './roofplan.js';
import { inWindow, ridgeStud } from './gableframe.js';

/** Past the middle of the support at a lap (mm): 150 for an 8 mm screw, more than 10 d of end distance. */
const LAP = 150;
/** The supports a piece reaches with at least 80 mm (10 d) past the screw. */
const held = (at, p, q) => at.filter((x) => x >= p + 80 && x <= q - 80);

/**
 * How far in from the outside of the framing the floor starts (x), and the height of the low lining (fotskiva) between
 * the floor and the sloping plasterboard there (knee). @param {any} R @param {number} D2 depth of the cross battens
 */
export function atticEdge(R, D2) {
  const f = R.HR.loft.floor_mm, inner = (D2 + 13) / R.ca, x = Math.max(R.tieInfo.fl.insideFace, R.lift ? R.HR.ceiling_tie.block_inside_mm : 0, (f + inner - R.lift) / R.tan);
  return { x, knee: Math.max(0, R.lift + x * R.tan - inner - f) };
}

/** Pieces between p and q within the stock length, lapped side by side over one of `at` (a butt joint on 45 mm leaves the screws no end distance). @returns {number[][]} */
export function pieces(p, q, at, max) {
  const cuts = [p];
  while (q - cuts[cuts.length - 1] + LAP > max) {
    const from = cuts[cuts.length - 1], next = at.filter((x) => x > from + 300 && x - from + 2 * LAP <= max && x < q - 300).at(-1);
    if (next == null) break;
    cuts.push(next);
  }
  return [...cuts, q].slice(1).map((x, i, all) => [cuts[i] - (i ? LAP : 0), x + (i < all.length - 1 ? LAP : 0)]);
}

/** Battens as deep as the cross-battened layer round a gable window: on the trimmers, the sill and the header; el: their place in the model; foot: the top of the wall plate, where a window stands on it. */
export function windowBattens(A, w, g, dir, D2, { o, sec, screw, e, el = `attic/gable/${e}`, foot = -Infinity, head = screw }) {
  const [name, label, note] = w.door ? ['Batten round the doorway of the attic partition', 'batten round the doorway – framing', 'on edge inside the trimmers and the header: carries the lining of the doorway and the edge of the plasterboard']
    : ['Batten round a gable window', 'batten round a gable window – framing', 'on edge inside the framing of the window: carries the lining and the edge of the plasterboard'];
  const lo = Math.min(g, g + dir * D2), hi = Math.max(g, g + dir * D2), x = { ...o, origin: 'rule:roof.crossBatten' };
  const put = (c0, c1, z0, z1, key, at, scr = screw) => {
    A.box(name, sec, [lo, c0, z0], [hi, c1, z1], { ...x, element: `${el}/${w.o.id}/${key}`, note });
    for (const [c, z] of at) A.screw([g + dir * D2, c, z], [-dir, 0, 0], { ...scr, label });
  };
  const zb = Math.max(foot, w.z0 - 45), zs = [w.z0 + 40, (w.z0 + w.z1) / 2, w.z1 - 40], cs = [w.c0 + 100, w.c1 - 100];
  put(w.c0 - 45, w.c0, zb, w.z1 + 45, 'left', zs.map((z) => [w.c0 - 22.5, z]));
  put(w.c1, w.c1 + 45, zb, w.z1 + 45, 'right', zs.map((z) => [w.c1 + 22.5, z]));
  if (w.z0 - 45 >= foot - 1) put(w.c0, w.c1, w.z0 - 45, w.z0, 'sill', cs.map((c) => [c, w.z0 - 22.5]));
  // the header stands on the outside of the framing: where no screw is long enough for it, the head hangs between the side battens
  const reach = !head.receive || A.b.cat.fitScrew(head.through, head.receive, [head.type].flat());
  put(w.c0, w.c1, w.z1, w.z1 + 45, 'head', reach ? cs.map((c) => [c, w.z1 + 22.5]) : [], head);
  if (!reach) for (const [c, d] of [[w.c0 - 45, 1], [w.c1 + 45, -1]]) A.screw([(lo + hi) / 2, c, w.z1 + 22.5], [0, d, 0], { through: 45, receive: 200, penetration: 60, type: 'structural_screw_6', label: w.door ? 'batten round the doorway – head batten (into its end)' : 'batten round a gable window – head batten (into its end)' });
}

/** Where the gable studs stand: c/c 600 from both eaves, one under the ridge where that leaves more. @param {any} s strip */
export function studPlaces(s) {
  const out = []; for (let c = s.c0 + 300; c < (s.c0 + s.c1) / 2 - 100; c += 600) out.push(c, s.c0 + s.c1 - c);
  if (ridgeStud(s)) out.push((s.c0 + s.c1) / 2);
  return out.sort((x, y) => x - y);
}

/** The studs of a partition: as in a gable, with a trimmer on each side of its doorway. */
export const partitionPlaces = (s, d) => (d ? [...studPlaces(s).filter((c) => c < d.c0 - 95 || c > d.c1 + 95), d.c0 - 22.5, d.c1 + 22.5].sort((x, y) => x - y) : studPlaces(s));

/** @param {any} h top storey, H the top of the joists @param {any} R @param {any} s strip @param {number} D2 @param {number} zc underside of the collar ceiling @param {number[]} ins the inside of the studs of its gables, from the ends @param {any[]} [doors] the doorways in its partitions at a step (warmstep.js) */
export function crossBattens(h, R, s, D2, zc, ins, doors = [null, null]) {
  const { b } = h, A = R.A, sec = `45x${D2}`, max = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf;
  const { ca, tan } = R, sa = ca * tan, zU = (c) => underside(s, h.H, tan)(c) + R.lift, E = atticEdge(R, D2), on = R.tieInfo.fl.joists.map((j) => j.a), mid = on.map((a) => a + 22.5);
  const id = h.project.building.roof.loft?.allStrips && h.allStrips?.length > 1 ? `attic/${s.id}` : 'attic';
  const o = { groups: ['structural'], role: ROLE.batten }, screw = { through: D2, receive: 95, penetration: 60, type: 'structural_screw_8' };
  b.begin('Cross battens of the storage attic', `45 × ${D2} on edge c/c 600 under the rafters and inside the gable studs, mineral wool between them`);
  // the slope: rows along the ridge from the lining at the eaves up to the collars; m mirrors to the other eaves
  const a0 = s.a0 + ins[0], a1 = s.a1 - ins[1], first = E.x + 45, last = (zc - zU(s.c0)) / tan - 45, rows = [];
  for (let x = first; x < last - 200; x += 600 * ca) rows.push(x);
  rows.push(last);
  for (const [side, m] of /** @type {[number, (x: number) => number][]} */ ([[1, (x) => s.c0 + x], [-1, (x) => s.c1 - x]])) for (const [k, x] of rows.entries()) {
    // square to the slope: the outer face against the underside of the rafters
    const inn = [side * sa, -ca], up = [side * ca, sa];
    for (const [i, [p, q]] of pieces(a0, a1, mid, max).entries()) {
      // every second piece beside the first one: they lap over the rafter
      const xi = x + (i % 2 ? (k === rows.length - 1 ? -45 : 45) * ca : 0), z = zU(s.c0 + xi), P = (a, d) => [a, m(xi) + inn[0] * d, z + inn[1] * d];
      A.part('Cross batten of the sloping ceiling', sec, [P(p, 0), P(q, 0), P(q, D2), P(p, D2)], [0, up[0], up[1]], [1, 0, 0], { ...o, origin: 'rule:roof.crossBatten', element: `${id}/slope/${side}/${k}/${i}`, length: q - p, note: 'on edge under the rafters, along the ridge, the pieces lapped side by side under a rafter' });
      const c = [m(xi) + up[0] * 22.5 + inn[0] * D2, z + up[1] * 22.5 + inn[1] * D2];
      for (const u of held(mid, p, q)) A.screw([u, c[0], c[1]], [0, -inn[0], -inn[1]], { ...screw, label: 'cross batten – rafter' });
    }
  }
  // the gables: level rows inside the studs, under the cross battens of the slope
  const studs = studPlaces(s);
  for (const e of [0, 1]) {
    if (s.ends[e]?.bare) continue;                    // the attic runs on into that of the next strip
    const wins = doors[e] ? [doors[e]] : R.gableWins?.[e] ?? [], own = doors[e] ? partitionPlaces(s, doors[e]) : [...studs.filter((u) => !inWindow(wins, u - 22.5, u + 22.5)), ...wins.flatMap((w) => [w.c0 - 22.5, w.c1 + 22.5])].sort((x, y) => x - y);
    const g = e ? a1 : a0, dir = e ? -1 : 1, zs = [];
    for (let z = h.H + R.HR.loft.floor_mm; z < zc - 200; z += 600) zs.push(z);
    zs.push(zc - 45);
    for (const [k, z] of zs.entries()) {
      const x = Math.max(E.x, (z + 90 + D2 / ca - zU(s.c0)) / tan), c0 = s.c0 + x, c1 = s.c1 - x;
      if (c1 - c0 < 300) continue;
      for (const [i, [p, q]] of pieces(c0, c1, own, max).entries()) {
        const zi = z + (i % 2 ? (k === zs.length - 1 ? -45 : 45) : 0), [lo, hi] = [Math.min(g, g + dir * D2), Math.max(g, g + dir * D2)];
        // beside a window the row stops against the batten that frames it, screwed to that from the opening
        const over = wins.filter((w) => zi + 45 > w.z0 - 45 && zi < w.z1 + 45), at = (c) => over.find((w) => Math.abs(c - w.c0 + 45) < 1 || Math.abs(c - w.c1 - 45) < 1);
        const parts = over.reduce((rs, w) => rs.flatMap(([x0, x1]) => [[x0, Math.min(x1, w.c0 - 45)], [Math.max(x0, w.c1 + 45), x1]].filter(([y, z1]) => z1 - y > 150)), [[p, q]]);
        for (const [j, [x0, x1]] of parts.entries()) {
          A.box('Cross batten of the gable', sec, [lo, x0, zi], [hi, x1, zi + 45], { ...o, origin: 'rule:roof.crossBatten', element: `${id}/gable/${e}/${k}/${i}${j ? `/${j}` : ''}`, note: 'level, on edge inside the gable studs, the pieces lapped side by side on a stud' });
          for (const [c, d] of [[x0, 1], [x1, -1]]) if (at(c)) for (const f of [0.25, 0.75]) A.screw([lo + f * D2, c - d * 45, zi + 22.5], [0, d, 0], { through: 45, receive: 120, penetration: 90, type: 'structural_screw_6', label: doors[e] ? 'batten round the doorway – cross batten' : 'batten round a gable window – cross batten' });
        }
        for (const u of held(own, p, q).filter((u) => parts.some(([x0, x1]) => u > x0 + 79 && u < x1 - 79))) if (zU(Math.min(u, s.c0 + s.c1 - u)) > zi + 60) A.screw([g + dir * D2, u, zi + 22.5], [-dir, 0, 0], { ...screw, label: 'cross batten – gable stud' });
      }
    }
    for (const w of wins) windowBattens(A, w, g, dir, D2, { o, sec, screw, head: { through: D2 + 50, receive: 45, type: ['structural_screw_8', 'structural_screw_6'] }, e, el: `${id}/gable/${e}`, foot: w.door ? w.z0 : undefined });
  }
  b.end();
  return E;
}
