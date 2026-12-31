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

/**
 * The earth at rest on 1 m of wall that holds back `h` mm over the level where it is held (EN 1997-1 9.5.2: K0 = 1 − sin φ):
 * a triangle from the earth and a rectangle from the load on the ground beside it. kN and kNm per m, characteristic.
 * @param {{ gamma_kn_m3: number, phi_deg: number, surcharge_kpa: number }} E rules foundation.earth @param {number} h
 */
export function earthAtRest(E, h) {
  const K = 1 - Math.sin((E.phi_deg * Math.PI) / 180), H = Math.max(0, h) / 1000, G = (K * E.gamma_kn_m3 * H * H) / 2, Q = K * E.surcharge_kpa * H;
  return { K, G, Q, MG: (G * H) / 3, MQ: (Q * H) / 2, base: K * (E.gamma_kn_m3 * H + E.surcharge_kpa) };
}

/**
 * What the plate that compacts the fill leaves in it (Ingold 1979): the pressure σ (kPa) and the depth (m) where it is reached,
 * for a wall that does not give way. @param {any} E rules foundation.earth with its compaction
 */
export function compaction(E) {
  const C = E.compaction; if (!C) return { s: 0, z: 0 };
  const L = C.width_mm / 1000, a = C.off_wall_mm / 1000, p = ((C.weight_kg * 9.81) / 1000 + C.force_kn) / L, s = (L / (a + L)) * Math.sqrt((2 * p * E.gamma_kn_m3) / Math.PI);
  return { s, z: ((1 - Math.sin((E.phi_deg * Math.PI) / 180)) * s) / E.gamma_kn_m3 };
}

/** Reinforced concrete in bending, 1 m wide: M_Rd = As · f_yd · 0.9 d (EN 1992-1-1 6.1, lightly reinforced), bars ø`dia` c/c `cc`. */
export function bendingRd({ d, dia, cc, f_yd }) { return ((((Math.PI * dia ** 2) / 4) * (1000 / cc)) * f_yd * 0.9 * d) / 1e6; }

/** Shear without links, `b` wide (EN 1992-1-1 6.2.2, γc 1.5; As mm² in the width): kN. */
export function shearRd({ b, d, As, f_ck }) {
  const k = Math.min(2, 1 + Math.sqrt(200 / d)), rho = Math.min(0.02, As / (b * d));
  return (Math.max(0.12 * k * (100 * rho * f_ck) ** (1 / 3), 0.035 * k ** 1.5 * Math.sqrt(f_ck)) * b * d) / 1000;
}

/**
 * The wall of a basement, per m: a cantilever from its footing under the earth, held level by the slab at its foot; the
 * floor on its top is not counted on, only its bending if it does hold the top (inner face). With E.compaction the push of the plate
 * that compacts the fill as well. Mk: the moment at its foot without load factors. mm, kN, kNm.
 * @param {{ h: number, H: number, t: number, cover: number, dia: number, cc: number, across: number, N: number, F: { f_ck: number, f_yd: number, f_yk?: number, f_ctm?: number }, E: any,
 *   g: number, q: number }} o h: the earth over the foot, H: the height of the wall, cc: the bars on the ground side, across: those
 *   on the inside, N: design load on its top with its own weight, g and q: the load factors with γd
 */
export function basementWall({ h, H, t, cover, dia, cc, across, N, F, E, g, q }) {
  const e = earthAtRest(E, h), d = t - cover - dia / 2, As = ((Math.PI * dia ** 2) / 4) * (1000 / cc), c = compaction(E), Hm = H / 1000, hm = Math.max(0, h) / 1000;
  // where the plate presses more than the earth and the load beside the house do: that much on top of them (a variable load)
  const more = (/** @type {number} */ z, a = g, b = q) => { const y = hm - z; return y > 0 ? Math.max(0, b * (y < c.z ? (c.s * y) / c.z : c.s) - e.K * (a * E.gamma_kn_m3 * y + b * E.surcharge_kpa)) : 0; }, add = [0, 0, 0];
  if (c.s) for (let z = 0; z < hm; z += 0.01) { const w = more(z + 0.005) * 0.01; add[0] += w; add[1] += w * (z + 0.005); add[2] += more(z + 0.005, 1, 1) * 0.01 * (z + 0.005); }
  const M = g * e.MG + q * e.MQ + add[1], V = g * e.G + q * e.Q + add[0];
  // the top held by the floor: the largest moment between, on the inside, by cutting the wall every 10 mm
  const top = Hm > 0 ? M / Hm : 0, p = (z) => (z < hm ? e.K * (g * E.gamma_kn_m3 * (hm - z) + q * E.surcharge_kpa) + more(z) : 0);
  let Mi = 0, m = 0, v = V - top;
  for (let z = 0; z < Hm; z += 0.01) { const w = p(z + 0.005) * 0.01; m += (v - w / 2) * 0.01; v -= w; Mi = Math.max(Mi, m); }
  const MR = bendingRd({ d, dia, cc, f_yd: F.f_yd }), MRi = bendingRd({ d, dia, cc: across, f_yd: F.f_yd }), VR = shearRd({ b: 1000, d, As, f_ck: F.f_ck });
  const AsMin = Math.max(0.26 * ((F.f_ctm ?? 2.6) / (F.f_yk ?? 500)) * 1000 * d, 0.0013 * 1000 * d), NR = plainPier({ N, b: 1000, h: t, L: H, f_ck: F.f_ck, alpha_cc_pl: 0.8, gamma_c: 1.5 });
  return { M, V, Mi, top, Mk: e.MG + e.MQ + add[2], checks: [
    { check: 'basement wall: bending at its foot from the earth, bars on the ground side', ref: 'SS-EN 1992-1-1 6.1, SS-EN 1997-1 9.5.2', value: M, limit: MR, u: M / MR, unit: 'kNm/m' },
    { check: 'basement wall: bending between slab and floor if the floor holds its top, bars on the inside', ref: 'SS-EN 1992-1-1 6.1', value: Mi, limit: MRi, u: Mi / MRi, unit: 'kNm/m' },
    { check: 'basement wall: shear at its foot, without links', ref: 'SS-EN 1992-1-1 6.2.2', value: V, limit: VR, u: V / VR, unit: 'kN/m' },
    { check: 'basement wall: least reinforcement on the ground side', ref: 'SS-EN 1992-1-1 9.2.1.1', value: As, limit: AsMin, u: AsMin / As, unit: 'mm²/m' },
    { check: 'basement wall in compression, counted as unreinforced', ref: 'SS-EN 1992-1-1 12.6.5.2', value: N, limit: NR[0].limit, u: NR[0].u, unit: 'kN/m' },
  ] };
}

/**
 * The footing of that wall, `B` wide with `heel` outside: per case the loads [N kN/m, x mm from its outer edge] and the moment
 * M (kNm/m) that tips it inwards; the pressure on the part of the width round the load, B′ = B − 2e (EN 1997-1 annex D).
 * @param {{ name: string, M: number, loads: number[][] }[]} cases @param {number} B
 */
export function footingCases(cases, B) {
  return cases.map(({ name, M, loads }) => { const N = loads.reduce((s, [n]) => s + n, 0), x = (loads.reduce((s, [n, a]) => s + n * a, 0) + M * 1000) / N, e = x - B / 2, eff = B - 2 * Math.abs(e); return { name, N, e, eff, su: eff > 0 ? N / (eff / 1000) : Infinity }; });
}

/** How high water could stand over the underside of a slab before `G` kN (reduced to 0.9) floats over `A` m². m */
export const floats = (G, A, water) => (0.9 * G) / (water * A);
