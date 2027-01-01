// The horizontal load path as pure statics: how a stiff plate (a ceiling, a floor, braced trusses) shares the wind over the
// walls under it, what goes through the plate itself, and the wind on a mono-pitch roof. kN and m; no rules of the
// house in here (generate/house/stability.js, diaphragm.js), so tools/calc-check.mjs can put hand numbers beside it.

/** One line of bracing in plan. @typedef {{ dir: 'x'|'y', at: number, r: number }} Line dir: the way the wall runs; at: its place across that way (m); r: its racking capacity (kN), taken as its stiffness */

/** The centre of the capacity of the lines that run along d (m), and their sum. @param {Line[]} lines @param {'x'|'y'} d */
export function centreOf(lines, d) {
  const on = lines.filter((l) => l.dir === d), R = on.reduce((a, l) => a + l.r, 0);
  return { R, at: R > 0 ? on.reduce((a, l) => a + l.r * l.at, 0) / R : 0 };
}

/**
 * The wind F along dir, with its resultant at `centre` (m, across dir), on walls under a stiff plate: along the wind
 * F r / R, and on every wall, also those across the wind, F e r d / Σ r d² (d from the centre of the capacity of the walls
 * that run the same way). `force` adds both without taking off where the twist relieves a wall (the wind does not blow evenly,
 * EN 1991-1-4 7.1.2); `signed` is the equilibrium, along +dir for walls along the wind.
 * @template {Line} L @param {L[]} lines @param {{ dir: 'x'|'y', F: number, centre: number }} o
 * @returns {{ e: number, J: number, stable: boolean, shares: { line: L, direct: number, twist: number, force: number, signed: number }[] }}
 *   stable: walls both ways, and not all lines through one point (nothing would hold the twist)
 */
export function wallShares(lines, { dir, F, centre }) {
  const c = { x: centreOf(lines, 'x'), y: centreOf(lines, 'y') }, J = lines.reduce((a, l) => a + l.r * (l.at - c[l.dir].at) ** 2, 0);
  const R = c[dir].R, e = centre - c[dir].at;
  const shares = lines.map((line) => {
    const direct = line.dir === dir && R > 0 ? (F * line.r) / R : 0;
    // (the couple F e turns the same way as the forces F r d / J on the walls along the wind; those across turn it back)
    const twist = R > 0 && J > 1e-9 ? ((line.dir === dir ? 1 : -1) * F * e * line.r * (line.at - c[line.dir].at)) / J : 0;
    return { line, direct, twist, force: Math.abs(direct) + Math.abs(twist), signed: direct + twist };
  });
  return { e, J, stable: c.x.R > 0 && c.y.R > 0 && J > 1e-9, shares };
}

/**
 * The plate as a beam across the wind: the shear in it on both sides of a place s (m).
 * @param {{ lo: number, hi: number, w: number, loads?: { at: number, F: number }[], walls: { at: number, F: number }[] }} o
 *   w: kN/m between lo and hi · loads: walls of the storey above · walls: what the walls under it hold (signed)
 */
export function plateShear({ lo, hi, w, loads = [], walls }) {
  const sum = (list, s, upTo) => list.filter((x) => (upTo ? x.at < s + 1e-6 : x.at < s - 1e-6)).reduce((a, x) => a + x.F, 0);
  const at = (s, upTo) => w * (Math.min(hi, Math.max(lo, s)) - lo) + sum(loads, s, upTo) - sum(walls, s, upTo);
  const places = [...new Set([lo, hi, ...walls.map((x) => x.at), ...loads.map((x) => x.at)].map((s) => Math.min(hi, Math.max(lo, s))))].sort((a, b) => a - b);
  return places.flatMap((s) => [{ s, V: Math.abs(at(s, false)) }, { s, V: Math.abs(at(s, true)) }]);
}

/** A row of a table by pitch, [[pitch, …values], …], linear between its rows. @param {number[][]} T @param {number} pitch */
const rowAt = (T, pitch) => {
  if (pitch <= T[0][0]) return T[0].slice(1);
  for (let i = 1; i < T.length; i++) if (pitch <= T[i][0]) { const [p, q] = [T[i - 1], T[i]], f = (pitch - p[0]) / (q[0] - p[0]); return q.slice(1).map((v, k) => p[k + 1] + (v - p[k + 1]) * f); }
  return (T.at(-1) ?? []).slice(1);
};

/**
 * Wind from the high side of a mono-pitch roof (EN 1991-1-4 figure 7.7, table 7.3a, 180°): the strip e/10 along the high
 * edge with zones F (e/4 at both ends) and G, the rest zone H; e = min(b, 2h).
 * @param {number[][]} table [pitch, F, G, H] @param {number} pitch degrees @param {{ b: number, d: number, h: number }} o m: along the high edge, down the slope (plan), height
 * @returns {{ mean: number, edge: number, high: number }} cpe: over the whole roof, over the strip, and the even load that
 *   gives the same reaction at the high wall as the zones do
 */
export function monoWind(table, pitch, { b, d, h }) {
  const [F, G, H] = rowAt(table, pitch), e = Math.min(b, 2 * h), a = Math.min(d, e / 10), f = Math.min(1, e / 2 / b);
  const edge = f * F + (1 - f) * G;
  return { mean: (edge * a + H * (d - a)) / d, edge, high: H + ((edge - H) * a * (1 - a / (2 * d))) / (d / 2) };
}
