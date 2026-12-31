// Walls and columns in the ground, transparently by hand formulas: block walls and unreinforced concrete in compression
// (with their slenderness), earth pressure at rest, and a basement wall of reinforced concrete that spans from its floor
// to the slab. mm, N, kN; checks in the form of the other modules { check, ref, value, limit, u, unit }.

/**
 * The capacity reduction factor in the middle of a masonry wall, EN 1996-1-1 annex G for E = 1000 f_k:
 * A1 = 1 − 2 e/t, λ = hef/tef · √(f_k/E), u = (λ − 0.063) / (0.73 − 1.17 e/t), Φ = A1 · e^(−u²/2).
 * @param {number} hef @param {number} t @param {number} e eccentricity in the middle with the initial one (≥ 0.05 t)
 */
export function masonryPhi(hef, t, e) {
  const k = Math.max(e, 0.05 * t) / t, A1 = 1 - 2 * k, u = Math.max(0, (hef / t / Math.sqrt(1000) - 0.063) / (0.73 - 1.17 * k));
  return Math.max(0, A1 * Math.exp((-u * u) / 2));
}

/** A block wall under a line load N (kN/m, design) at its middle: compression with the slenderness. @returns {any[]} */
export function blockWall({ N, t, h, fd, e = 0 }) {
  const hef = h, phi = masonryPhi(hef, t, e + hef / 450), R = phi * t * fd;
  return [
    { check: 'block wall in compression, with its slenderness', ref: 'SS-EN 1996-1-1 6.1.2, annex G', value: N, limit: R, u: N / R, unit: 'kN/m' },
    { check: 'slenderness of the block wall', ref: 'SS-EN 1996-1-1 5.5.1.4: hef / tef ≤ 27', value: hef / t, limit: 27, u: hef / t / 27, unit: '' },
  ];
}

/** A pier of unreinforced concrete b × h under N kN (design): EN 1992-1-1 12.6.5.2. @param {any} C foundation.concrete with f_ck */
export function plainPier({ N, b, h, L, f_ck, alpha_cc_pl, gamma_c }) {
  const e = L / 400 + Math.max(20, h / 30), phi = Math.max(0, Math.min(1.14 * (1 - (2 * e) / h) - (0.02 * L) / h, 1 - (2 * e) / h)), R = (b * h * phi * alpha_cc_pl * f_ck) / gamma_c / 1000, lam = L / h;
  return [
    { check: 'concrete pier in compression, unreinforced', ref: 'SS-EN 1992-1-1 12.6.5.2', value: N, limit: R, u: R > 0 ? N / R : Infinity, unit: 'kN' },
    { check: 'slenderness of the pier', ref: 'SS-EN 1992-1-1 12.6.5.1: lw / hw ≤ 25', value: lam, limit: 25, u: lam / 25, unit: '' },
  ];
}
