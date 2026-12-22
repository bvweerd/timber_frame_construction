// Loads per SS-EN 1991-1-3 (snow) and the load combinations of SS-EN 1990 with the Swedish choices of BFS 2024:6.
// Pure functions: values in kN/m², kN/m and mm; the rules come from rules/structure.yaml.

/** Shape coefficient mu1 of a pitched roof (EN 1991-1-3 table 5.2). @param {number} pitch degrees */
export function mu1(pitch) {
  if (pitch <= 30) return 0.8;
  if (pitch < 60) return (0.8 * (60 - pitch)) / 30;
  return 0;
}

/**
 * Snow on the roof, kN/m² of plan: s = mu1 · Ce · Ct · sk. held: something keeps the snow from sliding off (snow guards,
 * a dormer), so mu1 is not reduced for a steep roof.
 * @param {any} S rules.structure @param {number} sk @param {number} pitch @param {boolean} [held]
 */
export function snow(S, sk, pitch, held = false) {
  const m = held ? Math.max(S.snow.mu1_held, mu1(pitch)) : mu1(pitch), s = m * S.snow.Ce * S.snow.Ct * sk;
  const psi = S.snow.psi.find((p) => sk >= p.min_sk);
  return { sk, mu1: m, s, psi0: psi.psi0, psi1: psi.psi1, psi2: psi.psi2 };
}

/**
 * Line load on a member from a load per m² of plan over a tributary width.
 * ULS: max(6.10a, 6.10b) × gamma_d; SLS: characteristic G and Q separately (for creep).
 * @param {any} S rules.structure @param {{ g: number, q: number, width: number, gSelf?: number, gLine?: number, qLine?: number, safetyClass?: number }} o
 *   g, q: kN/m² of plan · width: mm · gSelf: kN/m (self weight of the member) · gLine, qLine: kN/m from above (a floor
 *   and the walls of the storey above); every variable load counts with γQ, without ψ0 (on the safe side)
 */
export function lineLoad(S, { g, q, width, gSelf = 0, gLine = 0, qLine = 0, safetyClass }) {
  const gd = S.safety.gamma_d[safetyClass ?? S.safety.default_class], C = S.combination, w = width / 1000;
  const G = g * w + gSelf + gLine, Q = q * w + qLine;
  const a = gd * C.g_610a * G, bq = gd * (C.g_610b * G + C.q * Q);
  return { G, Q, uls: Math.max(a, bq), ulsPermanent: a, governs: bq >= a ? '6.10b' : '6.10a', gammaD: gd };
}

/**
 * Peak velocity pressure qp(z) in kN/m² (BFS 2024:6 4 kap. 38 §; EN 1991-1-4 4.3–4.5 with 2 kp for 7, co = 1).
 * @param {any} S rules.structure @param {number} vb m/s @param {string} terrain 0, I, II, III, IV @param {number} z m
 */
export function peakPressure(S, vb, terrain, z) {
  const T = S.wind.terrain[terrain] ?? S.wind.terrain[S.wind.default_terrain];
  const ze = Math.max(z, T.zmin), kr = 0.19 * (T.z0 / 0.05) ** 0.07, ln = Math.log(ze / T.z0);
  const vm = kr * ln * vb, Iv = 1 / ln;
  const qp = ((1 + 2 * S.wind.peak_factor * Iv) * 0.5 * S.wind.rho * vm * vm) / 1000;
  return { qp, vm, Iv, kr, z0: T.z0, zmin: T.zmin, z: ze, vb, terrain };
}
