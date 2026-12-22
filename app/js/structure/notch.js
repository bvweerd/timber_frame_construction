// Weakened and split timber (SS-EN 1995-1-1): a notch at a support (6.5.2) and the splitting of a member at bolts that
// pull it across the grain (8.1.4). Units: N, mm, kN where it says so.

/**
 * The factor kv on the shear strength at a notch on the side of the support (EN 1995-1-1 (6.62)).
 * @param {{ h: number, hef: number, x: number, i?: number, kn?: number }} o h depth, hef depth left over the notch,
 *   x from the line of the reaction to the corner of the notch, i the slope of the notch (i : 1), kn 5 for solid
 *   timber, 6.5 for glulam
 */
export function notchFactor({ h, hef, x, i = 0, kn = 5 }) {
  const a = hef / h;
  if (a >= 1) return 1;
  return Math.min(1, (kn * (1 + (1.1 * i ** 1.5) / Math.sqrt(h))) / (Math.sqrt(h) * (Math.sqrt(a * (1 - a)) + ((0.8 * x) / h) * Math.sqrt(1 / a - a * a))));
}

/**
 * Compression at an angle to the grain (EN 1995-1-1 (6.16)): the design strength for a force at alpha degrees to the
 * grain, kc90 on the strength across it.
 */
export const compressionAt = (fc0, fc90, kc90, alpha) => { const s = Math.sin((alpha * Math.PI) / 180) ** 2; return fc0 / ((fc0 / (kc90 * fc90)) * s + 1 - s); };

/**
 * Splitting of a softwood member of thickness b by a force across its grain (EN 1995-1-1 8.1.4 (8.4)), design (kN).
 * @param {any} S rules.structure @param {{ b: number, h: number, he: number, serviceClass: number, duration: string }} o
 *   he: from the loaded edge to the centre of the furthest bolt
 */
export function splitting(S, { b, h, he, serviceClass, duration }) {
  return (S.timber.kmod[serviceClass][duration] * 14 * b * Math.sqrt(he / (1 - he / h))) / S.connections.bolt_gamma_M / 1000;
}

/** The factor kcrit for lateral buckling of a beam held sideways every `held` mm on its loaded edge (EN 1995-1-1 6.3.3). */
export function lateral(m, { b, h, held }) {
  const crit = (0.78 * b * b * m.E_0_05) / (h * (0.9 * held + 2 * h)), rel = Math.sqrt(m.f_m_k / crit);
  return rel <= 0.75 ? 1 : rel <= 1.4 ? 1.56 - 0.75 * rel : 1 / (rel * rel);
}
