// Heat and moisture through a build-up: the U-value by the combined method of SS-EN ISO 6946 (upper and lower limit
// with the timber fraction of each framed layer), a slab on ground by SS-EN ISO 13370, and the steady-state vapour
// check (Glaser, SS-EN ISO 13788) for a design month. Pure functions; units W, m², K, mm, Pa.

/**
 * A layer for the calculation: d (mm), lambda; a framed layer also frac (timber fraction 0..1) and lambdaFrame;
 * R instead of d/lambda for an air layer; mu or sd for the vapour check.
 * @typedef {{ name: string, d: number, lambda?: number, R?: number, frac?: number, lambdaFrame?: number, mu?: number, sd?: number, muFrame?: number }} Layer
 */

/** Thermal resistance of a homogeneous layer or of one path through a framed layer. */
const rOf = (l, timber) => (l.R != null && !timber ? l.R : (l.d / 1000) / (timber ? l.lambdaFrame : l.lambda));

/**
 * U-value by the combined method (EN ISO 6946 6.7.2): R = (R' + R'') / 2. R' (upper limit) over every combination of
 * the paths through the framed layers (independent, area fraction the product); R'' (lower limit) with an equivalent
 * conductivity per framed layer.
 * @param {Layer[]} layers outside → inside @param {{ Rsi: number, Rse: number }} rs
 */
export function uValue(layers, { Rsi, Rse }) {
  const framed = layers.filter((l) => l.frac > 0);
  let inv = 0;
  for (let mask = 0; mask < 2 ** framed.length; mask++) {
    let f = 1, R = Rsi + Rse;
    for (const l of layers) {
      const k = framed.indexOf(l);
      if (k < 0) { R += rOf(l, false); continue; }
      const timber = (mask >> k) & 1;
      f *= timber ? l.frac : 1 - l.frac;
      R += rOf(l, !!timber);
    }
    inv += f / R;
  }
  const Rupper = 1 / inv;
  const Rlower = Rsi + Rse + layers.reduce((s, l) => s + (l.frac > 0 ? (l.d / 1000) / (l.frac * l.lambdaFrame + (1 - l.frac) * l.lambda) : rOf(l, false)), 0);
  const R = (Rupper + Rlower) / 2;
  const rows = layers.map((l) => ({ name: l.name, d: l.d, lambda: l.R != null ? null : l.lambda, frac: l.frac ?? 0, R: l.frac > 0 ? (l.d / 1000) / (l.frac * l.lambdaFrame + (1 - l.frac) * l.lambda) : rOf(l, false) }));
  return { U: 1 / R, R, Rupper, Rlower, error: (Rupper - Rlower) / (2 * R), rows, Rsi, Rse };
}

/**
 * Slab on ground (EN ISO 13370 9.1): characteristic dimension B' = A / (0.5 P), equivalent thickness
 * dt = w + λ (Rsi + Rf + Rse). @param {{ A: number, P: number, w: number, Rf: number, lambda: number, Rsi: number, Rse: number }} o
 *   A m², P m (exposed perimeter), w wall thickness m, Rf thermal resistance of the floor build-up
 */
export function uSlab({ A, P, w, Rf, lambda, Rsi, Rse }) {
  const B = A / (0.5 * P), dt = w + lambda * (Rsi + Rf + Rse);
  const U = dt < B ? (2 * lambda) / (Math.PI * B + dt) * Math.log((Math.PI * B) / dt + 1) : lambda / (0.457 * B + dt);
  return { U, B, dt };
}

/**
 * Floor over a ventilated crawl space (EN ISO 13370 9.3): 1/U = 1/Uf + 1/(Ug + Ux), Ug of the ground with its
 * insulation (as a slab, eq. 9.1/9.2), Ux = 2·h·Uw/B' + 1450·ε·v·fw/B' (walls above the ground and the ventilation).
 * @param {{ A: number, P: number, w: number, Uf: number, Rg: number, lambda: number, Rsi: number, Rse: number,
 *   h: number, Uw: number, eps: number, v: number, fw: number }} o m, m², W/m²K; eps: vent area per m of wall (m²/m)
 */
export function uCrawl({ A, P, w, Uf, Rg, lambda, Rsi, Rse, h, Uw, eps, v, fw }) {
  const g = uSlab({ A, P, w, Rf: Rg, lambda, Rsi, Rse });
  const Ux = (2 * h * Uw) / g.B + (1450 * eps * v * fw) / g.B;
  return { U: 1 / (1 / Uf + 1 / (g.U + Ux)), Ug: g.U, Ux, B: g.B };
}

/**
 * Floor over an unheated basement (EN ISO 13370 9.4 and 9.3): 1/U = 1/Uf + A / (A·Ubf + z·P·Ubw + h·P·Uw + 0.33·n·V), with the
 * basement floor Ubf (B′, dt, z) and its walls in the ground Ubw (dw). z: mean depth of the basement floor under the ground.
 * @param {{ A: number, P: number, w: number, Uf: number, Rf: number, Rw: number, lambda: number, Rsi: number, RsiW: number, Rse: number,
 *   z: number, h: number, Uw: number, n: number, V: number, bare?: { share: number, Rf: number } }} o m, m², m³, W/m²K; Rf, Rw: the floor and the wall in the ground; bare: the share of the floor
 *   without insulation (over the footings) and its Rf,
 *   h, Uw: the walls above the ground, n: air changes per hour
 */
export function uBasement({ A, P, w, Uf, Rf, Rw, lambda, Rsi, RsiW, Rse, z, h, Uw, n, V, bare }) {
  const B = A / (0.5 * P), dt = w + lambda * (Rsi + Rf + Rse), floor = (/** @type {number} */ R) => { const D = w + lambda * (Rsi + R + Rse) + 0.5 * z; return D < B ? ((2 * lambda) / (Math.PI * B + D)) * Math.log((Math.PI * B) / D + 1) : lambda / (0.457 * B + D); };
  const Ubf = floor(Rf) * (1 - (bare?.share ?? 0)) + (bare ? floor(bare.Rf) * bare.share : 0);
  const dw = Math.max(lambda * (RsiW + Rw + Rse), 1e-6), d = Math.min(dt, dw);
  const Ubw = z > 0 ? ((2 * lambda) / (Math.PI * z)) * (1 + (0.5 * d) / (d + z)) * Math.log(z / dw + 1) : 0;
  const loss = A * Ubf + z * P * Ubw + h * P * Uw + 0.33 * n * V;
  return { U: 1 / (1 / Uf + A / loss), Ubf, Ubw, B, loss };
}

/** Saturation vapour pressure (Pa) over water/ice (EN ISO 13788 annex E). @param {number} T °C */
export function psat(T) {
  return T >= 0 ? 610.5 * Math.exp((17.269 * T) / (237.3 + T)) : 610.5 * Math.exp((21.875 * T) / (265.5 + T));
}

/**
 * Steady state for one month (Glaser): temperature and vapour pressure at every interface, condensation where the
 * vapour pressure would exceed saturation. Moisture indoors: the outdoor vapour content plus a supplement.
 * @param {Layer[]} layers outside → inside (equivalent values: a framed layer uses its insulation path, the critical one)
 * @param {{ Ti: number, Te: number, RHe: number, supplement: number, Rsi: number, Rse: number }} o supplement g/m³
 */
export function glaser(layers, { Ti, Te, RHe, supplement, Rsi, Rse }) {
  const pe = RHe * psat(Te);
  const ve = (pe / (461.5 * (Te + 273.15))) * 1000;                // g/m³
  const vi = ve + supplement, pi = Math.min(psat(Ti), ((vi / 1000) * 461.5 * (Ti + 273.15)));
  const R = layers.map((l) => rOf(l, false)), sd = layers.map((l) => l.sd ?? ((l.mu ?? 1) * l.d) / 1000);
  const Rt = Rsi + Rse + R.reduce((a, x) => a + x, 0), sdT = sd.reduce((a, x) => a + x, 0);
  const points = [];
  let r = Rse, s = 0;
  points.push({ at: 'outside surface', T: Te + ((Ti - Te) * r) / Rt, p: pe });
  layers.forEach((l, k) => {
    r += R[k]; s += sd[k];
    const T = Te + ((Ti - Te) * r) / Rt, p = pe + ((pi - pe) * s) / sdT;
    points.push({ at: `inside of ${l.name}`, T, p, ps: psat(T) });
  });
  for (const q of points) { q.ps = psat(q.T); q.rh = q.p / q.ps; }
  const worst = points.reduce((a, q) => (q.rh > a.rh ? q : a), points[0]);
  return { points, worst, condensation: worst.rh > 1, pi, pe, rhi: pi / psat(Ti), sdTotal: sdT };
}

/** Share of the thermal resistance of the layers (without the surfaces) on the warm side of layer k. @param {Layer[]} layers @param {number} k */
export function warmSide(layers, k) {
  const R = layers.map((l) => rOf(l, false)), tot = R.reduce((a, x) => a + x, 0);
  return R.slice(k + 1).reduce((a, x) => a + x, 0) / tot;
}
