// The floor of a storage loft (loft.js): risers on the joists or bottom chords, joists along the ridge on them and the
// floor chipboard. Beside the hatch it is one field, its joists in one stock length. Over the whole attic
// (`roof.loft.side: 'all'`) it runs from gable to gable around the hatch: the joists in pieces that lap side by side over a
// riser, those in the way of the hatch well stop at the risers beside it, and one on each side of the well carries the
// edge of the floor there.
import { spacedPositions } from '../common.js';
import { ROLE } from '../../core/roles.js';
import { aroundHatch } from './loftladder.js';
import { HOLD, placePlate } from './nailplates.js';

/** How far a joist runs on past the riser it laps on (mm, practice). */
const LAP = 100;

/**
 * The joists as pieces { c, a0, a1, j } and the fields of the floor [a0, a1, c0, c1]. well: the hatch with its well, or
 * null beside the hatch. @param {any} o xs the members, k0–k1 those under the floor, g the one before the hatch, lo–hi its width, jt the thickness of a joist
 * @returns {{ pieces: { c: number, a0: number, a1: number, id: string }[], fields: number[][], header?: { a: number, c0: number, c1: number } | null, error?: string }}
 */
export function loftLayout({ xs, k0, k1, g, lo, hi, jt, spacing, maxL, well }) {
  const cs = spacedPositions(lo, hi, jt, spacing), a0 = xs[k0], a1 = xs[k1] + 45;
  if (!well) return { pieces: cs.map((c, j) => ({ c, a0, a1, id: `${j}` })), fields: [[a0, a1, lo, hi]] };
  const pieces = [], inside = g >= k0 && g + 1 <= k1, hit = (c0, c1) => inside && c1 > well.c0 && c0 < well.c1;
  // a run of joist from member p to member q, in stock lengths, every other piece beside the line
  const run = (c, p, q, id, side, first = 0) => {
    for (let k = p, i = 0; k < q; i++) {
      const from = i ? xs[k] - LAP : xs[k];
      let n = q; while (n > k && xs[n] + 45 + (n < q ? LAP : 0) - from > maxL) n--;
      if (n === k) return false;
      pieces.push({ c: c + ((i + first) % 2 ? side * jt : 0), a0: from, a1: xs[n] + 45 + (n < q ? LAP : 0), id: `${id}/${i}` });
      k = n;
    }
    return true;
  };
  let ok = true;
  // a line that would stand half in the well moves just outside it (45 mm at most) and is the joist beside it
  const clear = (c) => (inside && c > well.c0 - jt && c < well.c0 && well.c0 - jt >= lo ? well.c0 - jt : inside && c > well.c1 - jt && c < well.c1 && well.c1 + jt <= hi ? well.c1 : c);
  cs.map(clear).forEach((c, j) => {
    const side = c + 2 * jt > hi || (hit(c, c + jt) && c + 2 * jt > well.c1) ? -1 : 1, wide = [Math.min(c, c + side * jt), Math.max(c, c + side * jt) + jt];
    if (hit(...wide) && !hit(c, c + jt)) {
      // beside the well, but its laps would stand in it: a joint on the last member before the hatch, the piece over the
      // bay of the hatch on the line itself and the one before it beside it
      const n = pieces.length;
      ok = run(c, k0, g, `${j}w`, side) && ok;
      if ((pieces.length - n) % 2) { pieces.length = n; ok = run(c, k0, g, `${j}w`, side, 1) && ok; }
      ok = run(c, g, k1, `${j}e`, side) && ok;
      return;
    }
    if (hit(c, c + jt)) { ok = run(c, k0, g, `${j}w`, side) && run(c, g + 1, k1, `${j}e`, side) && ok; return; }
    ok = run(c, k0, k1, `${j}`, side) && ok;
  });
  // beside the well: a joist over the bay of the hatch where the next line is not already there
  if (inside) for (const [n, c] of [['s', well.c0 - jt], ['n', well.c1]]) if (c > lo - 1 && c + jt < hi + 1 && !pieces.some((p) => p.a0 <= xs[g] && p.a1 >= xs[g + 1] && p.c < c + jt && p.c + jt > c)) pieces.push({ c, a0: xs[g], a1: xs[g + 1] + 45, id: `hatch-${n}` });
  // a wide bay (factory trusses): a header between the joists beside the well carries the edge of the floor in the bay
  const wide = inside && xs[g + 1] - well.a1 > 45;
  const side = (f) => pieces.filter((p) => p.a0 <= xs[g] && p.a1 >= xs[g + 1]).filter(f).map((p) => p.c).sort((p, q) => p - q);
  const s = wide ? side((p) => p.c < well.c0).at(-1) : null, n = wide ? side((p) => p.c + jt > well.c1)[0] : null;
  const header = s != null && n != null ? { a: well.a1, c0: s + jt, c1: n } : null;
  return { pieces, header, fields: aroundHatch([a0, a1, lo, hi], well), ...(ok ? {} : { error: 'a joist does not fit' }) };
}

/** Risers, joists and floor boards. @returns {number} the floor in m² */
export function loftFloor(h, R, out, { X, xs, k0, k1, lay, hb, ct, H }) {
  const { b } = h, L = R.HR.loft, A = R.A, { riser, zR, zJ, rLo, rHi } = X, [jt, jd] = L.joist.split('x').map(Number), fr = { groups: ['structural'], origin: 'rule:house_roof.loft' };
  for (let k = k0; k <= k1; k++) {
    const a = xs[k];
    A.box('Loft riser (påbyggnad)', `45x${riser}`, [a, rLo, H + hb], [a + 45, rHi, zR], { ...fr, role: ROLE.loftRiser, element: `loft/riser/${k}` });
    // a nailing plate on each face at each end and in the middle, over the joint of riser and chord (the riser stands on
    // the 45 mm chord, so no angle bracket finds a seat)
    for (const c of [rLo + 160, (rLo + rHi) / 2, rHi - 160]) for (const f of [a - 2, a + 45]) placePlate(b, { pos: A.p(f, c, H + hb), n: R.F.along, axis: R.F.across, nails: HOLD, note: `loft riser – ${ct ? 'ceiling joist' : 'truss bottom chord'}, each face` });
  }
  for (const p of lay.pieces) {
    A.box('Loft floor joist', L.joist, [p.a0, p.c, zR], [p.a1, p.c + jt, zJ], { ...fr, role: ROLE.loftJoist, element: `loft/joist/${p.id}` });
    for (let k = k0; k <= k1; k++) if (xs[k] > p.a0 - 1 && xs[k] + 45 < p.a1 + 1) A.screw([xs[k] + 22.5, p.c + jt / 2, zJ - 1], [0, 0, -1], { through: jd, receive: riser, penetration: 60, type: 'structural_screw_8', label: 'loft joist – riser' });
  }
  if (lay.header) {
    const { a, c0, c1 } = lay.header;
    A.box('Loft hatch header', L.joist, [a, c0, zR], [a + 45, c1, zJ], { ...fr, role: ROLE.hatchNoggin, element: 'loft/header', note: 'carries the edge of the floor beside the hatch; the railing posts are bolted to it' });
    for (const z of [zR + 40, (zR + zJ) / 2, zJ - 40]) for (const [c, d] of [[c0 - jt, 1], [c1 + jt, -1]]) A.screw([a + 22.5, c, z], [0, d, 0], { through: jt, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'loft joist – hatch header' });
  }
  let m2 = 0;
  for (const [a0, a1, c0, c1] of lay.fields) {
    m2 += ((a1 - a0) * (c1 - c0)) / 1e6;
    b.shape({ name: 'Loft floor: floor chipboard 22', role: ROLE.floorSheet, poly: [[a0, c0, zJ], [a1, c0, zJ], [a1, c1, zJ], [a0, c1, zJ]].map((p) => A.p(...p)), n: [0, 0, 1], axis: R.F.along, t: L.floor_mm, colour: '#d8c29a', layer: 'sheets' });
  }
  out.loftFloor = lay.fields.map(([a0, a1, c0, c1]) => [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => A.p(a, c, 0).slice(0, 2)));
  b.quantity(L.floor, m2, `loft floor ${m2.toFixed(1)} m², glued tongue and groove, screwed to the joists`);
  return m2;
}

/** The edge of the floor beside the hatch: noggins between the joists there, on the riser, for the railing posts. x: the risers beside the hatch. */
export function edgeNoggins(R, { X, lay, at, c0h, c1h }) {
  const A = R.A, L = R.HR.loft, [jt, jd] = L.joist.split('x').map(Number), { zR, zJ } = X;
  for (const x of at) {
    const cs = lay.pieces.filter((p) => p.a0 < x + 1 && p.a1 > x + 44).map((p) => p.c).sort((p, q) => p - q);
    for (let j = 0; j + 1 < cs.length; j++) {
      const p = cs[j] + jt, q = cs[j + 1];
      if (q < c0h || p > c1h || q - p < 45) continue;
      A.box('Loft edge noggin', L.joist, [x, p, zR], [x + 45, q, zJ], { groups: ['structural'], origin: 'rule:house_roof.loft', role: ROLE.hatchNoggin, element: `loft/edge/${Math.round(x)}/${j}`, note: 'the railing posts are bolted to it' });
      // a short block has no room for screws through the joists: one down into the riser
      if (q - p < 130) A.screw([x + 22.5, (p + q) / 2, zJ - 1], [0, 0, -1], { through: jd, receive: X.riser, penetration: 60, type: 'structural_screw_8', label: 'loft edge noggin – riser' });
      else for (const z of [zR + 60, zJ - 60]) for (const [c, d] of [[cs[j], 1], [q + jt, -1]]) A.screw([x + 22.5, c, z], [0, d, 0], { through: jt, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'loft joist – edge noggin' });
    }
  }
}
