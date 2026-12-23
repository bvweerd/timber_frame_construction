// Places in the framing of a gable, shared by the roofs that have one (roofgable.js, tieroof.js, warmframe.js).

/** The start of a gable stud 95 deep, from the outside of the framing inwards; a: the end rafter, 45 thick. */
export const studFrom = (a, e) => (e ? a - 50 : a);

/** Does a member from x0 to x1 stand in the frame of one of the windows? */
export const inWindow = (wins, x0, x1) => wins.some((o) => x1 > o.c0 - 45 * o.jacks - 55 && x0 < o.c1 + 45 * o.jacks + 55);

/** Under a tie roof the studs count c/c 600 from both eaves: is one needed under the ridge? @param {any} s roof strip */
export function ridgeStud(s) {
  const half = (s.c1 - s.c0) / 2;
  let c = 300;
  while (c + 600 < half - 100) c += 600;
  return 2 * (half - c) > 645;
}
