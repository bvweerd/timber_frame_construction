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
 * Snow drifted into a valley between two slopes (EN 1991-1-3 5.3.4, multi-span roofs): μ2 for the mean of the two
 * pitches, 0.8 rising to 1.6 at 30°, on both slopes at the valley (it falls to μ1 at the ridges).
 * @param {any} S rules.structure @param {number} sk @param {number} a1 @param {number} a2 degrees @returns {{ mu: number, s: number }} kN/m² of plan
 */
export function valleySnow(S, sk, a1, a2) {
  const V = S.snow.valley, mu = Math.min(V.max, V.min + ((V.max - V.min) * (a1 + a2)) / 2 / V.full_pitch);
  return { mu, s: mu * S.snow.Ce * S.snow.Ct * sk };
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

/** A value from a table [[x, y], …], linear between its points. */
export const between = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (x - T[i - 1][0])) / (T[i][0] - T[i - 1][0]); return T.at(-1)[1]; };

/**
 * Wind pressing on a roof slope together with the snow, against the snow alone: the factor on the use of a rafter or top
 * chord under snow. Wind leading with ψ0 of the snow, or snow leading with ψ0 of the wind, both with the kmod of the wind
 * (EN 1990 6.10b, EN 1991-1-4 7.2.5 zone H, the suction inside with it). Both slopes are taken under it: on the safe side.
 * @param {any} S rules.structure @param {{ g: number, s: number, psi0: number, pitch: number, qp: number, serviceClass: number }} o kN/m² of plan
 */
export function roofWind(S, { g, s, psi0, pitch, qp, serviceClass }) {
  const C = S.combination, W = S.wind, c2 = Math.cos((pitch * Math.PI) / 180) ** 2, w = qp * (between(W.cpe_roof_pressure, pitch) + Math.abs(W.cpi.suction)), k = S.timber.kmod[serviceClass];
  const snow = Math.max(C.g_610a * g, C.g_610b * g + C.q * s) * c2, both = Math.max((C.g_610b * g + C.q * psi0 * s) * c2 + C.q * w, (C.g_610b * g + C.q * s) * c2 + C.q * W.psi0 * w);
  return { w, k: ((both / snow) * k[S.snow.duration]) / k[W.duration] };
}

/** The check of a member under snow with the wind on it (roofWind): its most used check under snow, times the factor. */
export function withWind(checks, k) {
  const on = checks.filter((c) => !/permanent|deflection|bearing|gusset|nails|bolts|fit|with wind/.test(c.check)), top = on.reduce((a, c) => (!a || c.u > a.u ? c : a), null);
  return top ? [{ check: `with wind pressing on the roof: ${top.check}`, ref: 'EN 1990 6.10b, EN 1991-1-4 7.2.5', value: top.u * k, limit: 1, u: top.u * k, unit: '' }] : [];
}

/**
 * Snow drifted against a higher wall or roof (EN 1991-1-3 5.3.6): μ2 = μs + μw, μw = (b1 + b2) / 2h ≤ γ h / sk, between
 * its limits, over ls = 2h (5 … 15 m). A step so low that γ h / sk is under the lower limit counts as no drift.
 * @param {any} S rules.structure @param {{ sk: number, h: number, b1: number, b2: number, slides?: boolean }} o m
 */
export function drift(S, { sk, h, b1, b2, slides = false }) {
  const D = S.snow.drift, cap = (D.gamma * h) / sk;
  if (h <= 0 || cap <= D.min) return null;
  const muW = Math.min(D.max, cap, Math.max(D.min, (b1 + b2) / (2 * h))), mu = muW + (slides ? D.slide : 0);
  return { mu, muW, s: mu * sk, ls: Math.min(D.ls[1], Math.max(D.ls[0], 2 * h)), h };
}
