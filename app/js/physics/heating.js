// Water floor heating (golvvärme): the heat a floor gives per K between the water and the room, the temperature of its
// surface, and the extra heat it loses downwards. Pure functions on rules/physics.yaml floor_heating (EN 1264-2 and
// maker's tables).

/**
 * Heat output per K between the mean water temperature and the room (W/m²K). In the slab: the table of the maker by
 * pipe spacing without a covering, lowered by the covering as the factor aB of EN 1264-2; on a timber floor the value
 * of the maker's build-up with the covering of the room. @param {any} FH rules/physics.yaml floor_heating @param {'slab' | 'timber'} type
 */
export function outputPerK(FH, type, spacing, covering) {
  if (type === 'timber') { const T = FH.timber; return 1 / (1 / T.K - T.parquet_R + (FH.coverings[covering]?.R ?? 0) + (covering === 'tile' ? T.tile_board_R : 0)); }
  const T = FH.slab.K_by_spacing, base = 1 / FH.alpha + FH.slab.su_mm / 1000 / FH.slab.lambda_su, R = FH.coverings[covering]?.R ?? 0;
  const i = Math.max(1, T.findIndex(([s]) => s >= spacing)), [s0, k0] = T[i - 1], [s1, k1] = T[i];
  return (k0 + ((k1 - k0) * (spacing - s0)) / (s1 - s0)) * (base / (base + R));
}

/** Mean temperature of the floor surface that gives q W/m² to a room of Ti °C: q = 8.92 (θF − θi)^1.1 (EN 1264-2). */
export const surfaceTemperature = (q, Ti) => Ti + (Math.max(0, q) / 8.92) ** (1 / 1.1);

/**
 * Extra heat loss (W/K) of a heated floor to the ground or the crawl space: the water is q/K warmer than the room, and
 * q follows the heat need, so the extra loss is Uf · H_up / K for the part of the house this floor heats.
 */
export const extraLoss = (Uf, Hup, K) => (Uf * Hup) / K;

/** Water flow (l/min) that carries P watts with a drop of dT K. */
export const flow = (P, dT) => (P / (4186 * dT)) * 60;

/**
 * Pressure loss (kPa) of a loop: Darcy–Weisbach in a smooth pipe, the friction factor of Blasius (64/Re below it; the
 * larger of the two, the safe side in between), bends included. @param {any} P rules floor_heating.pipe @param {number} q l/min @param {number} L mm
 */
export function pressureLoss(P, q, L) {
  const d = P.inner_mm / 1000, v = q / 60000 / ((Math.PI * d * d) / 4), Re = (v * d) / P.nu_m2_s;
  if (!(Re > 0)) return 0;
  return (Math.max(64 / Re, 0.3164 / Re ** 0.25) * (L / 1000 / d) * ((P.rho * v * v) / 2) * P.bends) / 1000;
}

/** Output (W) of a radiator that gives w watts at `at` K over the room, at another excess temperature dT (EN 442). */
export const radiatorOutput = (w, at, exponent, dT) => (dT > 0 ? w * (dT / at) ** exponent : 0);
