// A continuous beam on rigid supports under a uniform load q = 1 (any unit): the support moments by the
// three-moment equation (Clapeyron), the support reactions, the largest shear and the largest moment. Used for
// rafters over purlins (*åsar*), which run from the eaves wall over the purlins to the ridge beam.

/**
 * @param {number[]} spans the spans between the supports, from the first support (simply supported ends)
 * @returns {{ M: number[], R: number[], Vmax: number, Mmax: number }} M the moments over the supports (hogging
 *   negative; 0 at the ends), R the reactions, Vmax the largest shear, Mmax the largest moment (absolute), all for q = 1
 */
export function continuousBeam(spans) {
  const m = spans.length, M = new Array(m + 1).fill(0);
  // L_i M_{i-1} + 2 (L_i + L_{i+1}) M_i + L_{i+1} M_{i+1} = −(L_i³ + L_{i+1}³) / 4, i = 1 … m − 1 (tridiagonal)
  const n = m - 1;
  if (n > 0) {
    const a = [], b = [], c = [], d = [];
    for (let i = 1; i <= n; i++) {
      const L1 = spans[i - 1], L2 = spans[i];
      a.push(L1); b.push(2 * (L1 + L2)); c.push(L2); d.push(-(L1 ** 3 + L2 ** 3) / 4);
    }
    for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
    const x = new Array(n);
    x[n - 1] = d[n - 1] / b[n - 1];
    for (let i = n - 2; i >= 0; i--) x[i] = (d[i] - c[i] * x[i + 1]) / b[i];
    x.forEach((v, i) => { M[i + 1] = v; });
  }
  const R = new Array(m + 1).fill(0);
  let Vmax = 0, Mmax = Math.max(...M.map(Math.abs));
  spans.forEach((L, i) => {
    const dM = (M[i + 1] - M[i]) / L, VL = L / 2 + dM, VR = L / 2 - dM;   // shear at the left and the right end
    R[i] += VL; R[i + 1] += VR;
    Vmax = Math.max(Vmax, Math.abs(VL), Math.abs(VR));
    if (VL > 0 && VL < L) Mmax = Math.max(Mmax, Math.abs(M[i] + VL ** 2 / 2));   // in the span, where the shear is zero
  });
  return { M, R, Vmax, Mmax };
}
