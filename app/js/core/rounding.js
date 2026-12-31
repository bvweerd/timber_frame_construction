// Rounding for texts that hold a value against its limit.

/**
 * The decimals with which a value over its limit also reads as over it: `digits`, and more only where the rounding would
 * hide the difference (U 0.1803 above 0.18, not "0.18 above 0.18"). For a value within its limit: `digits`.
 * @param {number} value @param {number} limit @param {number} digits the usual decimals @param {number} [max] the most
 */
export function digitsOver(value, limit, digits, max = 6) {
  let d = digits;
  if (value > limit) while (d < max && !(Number(value.toFixed(d)) > Number(limit.toFixed(d)) && Number((value - limit).toFixed(d)) > 0)) d++;
  return d;
}

/** A utilisation in %: whole, with decimals only where a value just over 1 would read as 100. @param {number} u */
export const percentOf = (u) => (u > 1 ? Number((u * 100).toFixed(digitsOver(u * 100, 100, 0))) : Math.round(u * 100));
