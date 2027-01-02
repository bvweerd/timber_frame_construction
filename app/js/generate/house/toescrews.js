// A rafter on a plate: the screw from above through the whole rafter where one of a length on sale holds in the plate,
// otherwise toe screws ø6 × 80 through its faces into the plate.
import { norm } from '../../core/geometry.js';

const SIDE = 0.25, DOWN = 0.97, UP = 34;      // the slope of a toe screw; how far over the underside of the rafter it starts

/**
 * @param {any} b builder
 * @param {{ foot: number[], top: number[], receive: number, type: string, penetration: number, label: string }} o
 *   foot: where the middle of the rafter stands on the plate; top: the point over it on the back of the rafter
 * @param {{ side: number[], half?: number, n?: number[], along: number[], sides?: number[], gap?: number, on?: number, step?: number, offs?: number[] }} t
 *   side: across the rafter; n: square to the plate; along: on the plate, along the rafter; sides: the faces one can get at;
 *   gap: of the rafter over the plate there; on: a seat block between them, foot on its top; step: each screw that far from the foot, off the anchor on the face (offs: the two distances)
 */
export function rafterScrew(b, { foot, top, receive, type, penetration, label }, { side, half = 22.5, n = [0, 0, 1], along, sides = [1, -1], gap = 0, on = 0, step = 30, offs = [-step, step] }) {
  const through = Math.hypot(...top.map((v, i) => v - foot[i])), dir = norm(foot.map((v, i) => v - top[i])), types = [type, 'structural_screw_6'];
  if (b.cat.fitScrew(through, receive, [type])) { b.screw({ pos: top, dir, through, receive, penetration, type, label }); return; }
  if (b.cat.fitScrew(through, receive, types)) { b.screw({ pos: top, dir, through, receive, type: types, label }); return; }
  const name = label.replace(/ \(from above.*\)$/, '');
  // started where a length on sale goes at least 6 d into the plate and stays in it
  const up = [UP, 30, 38, 42, 46, 50, 54].find((x) => b.cat.fitScrew((gap + on + x) / DOWN, 45 / DOWN, ['structural_screw_6'])) ?? UP, T = (gap + on + up) / DOWN, toe = b.cat.fitScrew(T, 45 / DOWN, ['structural_screw_6'], 38);
  for (const [i, s] of sides.entries()) {
    const pos = foot.map((v, k) => v + side[k] * s * half + n[k] * (gap + up) + along[k] * (sides.length > 1 ? offs[i] : 0));
    b.screw({ pos, dir: norm(side.map((v, k) => -v * s * SIDE - n[k] * DOWN)), through: T, receive: 45 / DOWN, penetration: toe?.penetration ?? 35, type: 'structural_screw_6', label: `${name} (toe screws)` });
  }
}

/** Where the screw from above through the rafter goes into its seat: 60 from the face of the wall, or further in to where a length on sale holds in seat and plate. @param {any} b @param {number} through @param {(x: number) => number} seatDepth */
export function seatAt(b, through, seatDepth) {
  for (let x = 60; x <= 120; x += 5) if (b.cat.fitScrew(through, Math.max(0, seatDepth(x)) + 45, ['structural_screw_8'])) return x;
  return 60;
}
