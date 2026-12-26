// The winding part of a quarter-turn stair (*kvartsvarvstrappa med vridna steg*, stairs.shape 'winder'): in place of the
// landing (stairquarter.js) two or three treads turn round the inner corner. Built on site the simple way, as stacked
// boxes: the lowest tread is the landing frame itself, each next one a frame of rims one rise high on the deck below,
// covering only what lies beyond its riser. No wreathed stringers, every cut from a template on the deck. The risers meet
// in the inner corner, so the treads have no depth there; the going counts on the walking line in the middle of the
// stair (practice, former BBR 8:232: at least 250 mm).
import { clip } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';

const rad = (d) => (d * Math.PI) / 180;

/** The number of winding treads in a square of W: three where the walking line has room for the least going, else two. */
export const winders = (W, going) => (walkGoing(W, 3) >= going ? 3 : 2);
/** The going of m winding treads on the walking line, along the quarter circle in the middle of the stair. */
export const walkGoing = (W, m) => (Math.PI * W) / 4 / m;

/**
 * The square in its own axes: x from the inner corner back along the foot of the upper flight, y in from the lower
 * flight. The part beyond riser j of m, set back by `off` (negative: over the riser, for the nosing).
 */
export function beyond(W, m, j, off = 0) {
  const t = rad((j * 90) / m), sq = [[0, 0], [W, 0], [W, W], [0, W]];
  return j ? clip(sq, [Math.sin(t), -Math.cos(t)], -off) : sq;
}

/** Tread j of m as it is seen from above: beyond its riser, before the next. */
export function wedge(W, m, j) {
  const t = rad(((j + 1) * 90) / m), q = beyond(W, m, j);
  return j === m - 1 ? q : clip(q, [-Math.sin(t), Math.cos(t)], 0);
}

/**
 * The square's own axes (x, y) mapped into the axes of the upper flight (a, c): `M` turns a direction, `at` a point.
 * A quarter turn: x back from the landing edge at the upper flight, y in from the lower flight (side −1: the lower flight
 * comes in at c = 0, +1: at c = W). The first corner of a half turn (`first`): the lower flight comes in over the landing
 * edge (y back from it) and the stair leaves towards the trappöga (x away from it); `c0` is the edge at the trappöga.
 * @param {{ W: number, side: number, a1: number, first?: boolean, c0?: number }} o
 */
export function squareMap({ W, side, a1, first = false, c0 = 0 }) {
  if (first) { const d = side < 0 ? -1 : 1; return { M: [[0, -1], [d, 0]], at: (x, y) => [a1 - y, c0 + d * x] }; }
  return side < 0 ? { M: [[-1, 0], [0, 1]], at: (x, y) => [a1 - x, y] } : { M: [[-1, 0], [0, -1]], at: (x, y) => [a1 - x, W - y] };
}

/**
 * The boxes on the landing frame, in the axes of the upper flight.
 * @param {any} b @param {any} A axes of the upper flight @param {{ T: any, W: number, m: number, side: number, a1: number, zL: number, rise: number, tt: number, nos: number, map?: { M: number[][], at: (x: number, y: number) => number[] }, tag?: string }} o
 *   a1 the edge of the square at the upper flight · side −1: the lower flight comes in at c = 0, +1: at c = W · zL the deck the first box stands on
 */
export function winderBoxes(b, A, { T, W, m, side, a1, zL, rise, tt, nos, map, tag = 'winder' }) {
  const [jt] = String(T.landing_joist).split('x').map(Number), hr = rise - tt, board = Number(String(T.tread).split('x')[1]);
  const { M, at } = map ?? squareMap({ W, side, a1 }), dir = (x, y) => [M[0][0] * x + M[0][1] * y, M[1][0] * x + M[1][1] * y];
  const st = { groups: ['structural'], role: ROLE.landingRim, origin: 'rule:storey.stairs', rip: hr };
  for (let j = 1; j < m; j++) {
    const t = rad((j * 90) / m), s = Math.sin(t), c = Math.cos(t), z0 = zL + (j - 1) * rise, z1 = z0 + hr, el = (x) => `stairs/${tag}/${j}/${x}`, z = z0 + hr / 2;
    const box = (x0, x1, y0, y1, tag, note) => { const p = at(x0, y0), q = at(x1, y1); A.box('Stair winder rim', T.landing_joist, [Math.min(p[0], q[0]), Math.min(p[1], q[1]), z0], [Math.max(p[0], q[0]), Math.max(p[1], q[1]), z1], { ...st, element: el(tag), note }); };
    const steep = s * W > c * W - 1e-6;                          // the riser runs to the far edge (45° and up) or to the outer one
    const yR = (x) => x * (s / c) + jt / c, xB = steep ? (W - jt) / (s / c) : W;
    const t0 = (jt * (1 + s)) / c, t1 = steep ? (W - jt * (1 + c)) / s : W / c;
    box(0, jt, (jt * s) / c, W, 'inner', 'along the foot of the upper flight, on the deck below');
    box(jt, xB, W - jt, W, 'far', 'on the deck below');
    if (!steep) box(W - jt, W, yR(W), W - jt, 'outer', 'on the deck below; one end cut to the riser');
    const P = (u, w) => at(u * c - w * s, u * s + w * c), len = t1 - t0, n = dir(-s, c), ax = dir(c, s);
    A.part('Stair winder rim', T.landing_joist, [[t0, z0], [t1, z0], [t1, z1], [t0, z1]].map(([u, h]) => [...P(u, 0), h]), [n[0], n[1], 0], [ax[0], ax[1], 0], { ...st, length: len, element: el('riser'), note: `the riser, on a line of ${Math.round((j * 90) / m)}° through the inner corner; ends cut from a template` });
    // the deck: boards along the flight over the frame, with the nosing over the riser
    const deck = beyond(W, m, j, -nos), k = Math.ceil(W / board), wd = W / k;
    for (let i = 0; i < k; i++) {
      const q = clip(clip(deck, [0, -1], -i * wd), [0, 1], (i + 1) * wd);
      if (q.length < 3 || Math.max(...q.map((p) => p[0])) < jt) continue;
      A.part('Stair winder tread (vridet steg)', T.tread, q.map(([x, y]) => [...at(x, y), z1]), [0, 0, 1], [...dir(1, 0).map(Math.abs), 0], { groups: ['panels'], role: ROLE.landingDeck, rip: wd, origin: 'rule:storey.stairs', element: el(`deck/${i}`), note: 'limfog furu from a template, nosing rounded, glued and screwed from above (holes plugged)' });
      for (const f of [0.25, 0.75]) {
        const y = (i + f) * wd, xr = Math.min(W - jt / 2, y / (s / c) - jt / 2 / s);
        const scr = (x, yy) => A.screw([...at(x, yy), z1 + tt - 10], [0, 0, -1], { through: tt - 10, receive: hr, penetration: 40, type: 'structural_screw_5', label: 'stair winder tread – rim, from above, hole plugged (+ glue)' });
        if (y > (jt * s) / c + 25) scr(jt / 2, y);
        if (xr > t0 * c + 25 && y < W - jt) scr(xr, xr === W - jt / 2 ? Math.max(y, yR(W) + 30) : y);
      }
    }
    // the frame: rims into each other, brackets to the deck below
    for (const dz of [-hr / 5, hr / 5]) A.screw([...at(0, W - jt / 2), z + dz], [...dir(1, 0), 0], { through: jt, receive: xB - jt, penetration: 70, type: 'structural_screw_5', label: 'stair winder: rim – rim end' });
    if (!steep) for (const dz of [-hr / 5, hr / 5]) A.screw([...at(W - jt / 2, W), z + dz], [...dir(0, -1), 0], { through: jt, receive: W - jt - yR(W), penetration: 70, type: 'structural_screw_5', label: 'stair winder: rim – rim end' });
    const note = 'winder box to the deck below, inside';
    b.angleBracket({ c: A.p(...at(jt, W * 0.75), z0), nA: A.d(0, 0, 1), nB: A.d(...dir(1, 0), 0), note });
    b.angleBracket({ c: A.p(...at(jt + (xB - jt) * 0.6, W - jt), z0), nA: A.d(0, 0, 1), nB: A.d(...dir(0, -1), 0), note });
    for (const f of [0.35, 0.8]) b.angleBracket({ c: A.p(...P(t0 + len * f, jt), z0), nA: A.d(0, 0, 1), nB: A.d(...dir(s, c), 0), note });
  }
}
