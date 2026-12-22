// Energy use by the quasi-steady monthly method of SS-EN ISO 13790 (heating need with the gain utilisation factor)
// and the primary energy number (EP_pet of BBR 9:2, Etal of BFS 2026:9). Pure functions; energies in kWh, powers in W.

/**
 * Monthly heating need. Heat transfer H (W/K) = transmission + ventilation; gains: internal (W, constant) and solar
 * (kWh per month). Utilisation η = (1 − γ^a) / (1 − γ^(a+1)), a = 1 + τ / 15 h, τ = C / H (EN ISO 13790 12.2.1).
 * @param {{ H: number, Ti: number, Te: number[], days: number[], internal: number, solar: number[], C: number }} o
 *   C heat capacity J/K
 */
export function heatingNeed({ H, Ti, Te, days, internal, solar, C }) {
  const tau = C / H / 3600, a = 1 + tau / 15;
  const months = Te.map((T, m) => {
    const hours = days[m] * 24;
    const loss = (H * Math.max(0, Ti - T) * hours) / 1000;
    const gain = (internal * hours) / 1000 + solar[m];
    const g = loss > 0 ? gain / loss : Infinity;
    const eta = !Number.isFinite(g) ? 0 : Math.abs(g - 1) < 1e-6 ? a / (a + 1) : (1 - g ** a) / (1 - g ** (a + 1));
    return { loss, gain, eta, need: Math.max(0, loss - eta * gain) };
  });
  return { months, total: months.reduce((s, x) => s + x.need, 0), tau, a };
}

/**
 * Primary energy number: Σ (E_heat + E_dhw + E_fan) × VF / Atemp. BBR 9:2 divides the heating by Fgeo, so it takes the
 * need in the reference climate; BFS 2026:9 takes the need at the site and puts Fgeo in the limit.
 * @param {{ heat: number, dhw: number, fan: number, scop: number, carrier: string, weights: Record<string, number>, Atemp: number }} o
 */
export function primaryEnergy({ heat, dhw, fan, scop, carrier, weights, Atemp }) {
  const eHeat = heat / scop, eDhw = dhw / scop;
  const vf = weights[carrier], vfEl = weights.el;
  const EP = ((eHeat + eDhw) * vf + fan * vfEl) / Atemp;
  return { EP, eHeat, eDhw, fan, bought: eHeat + eDhw + fan };
}

/** Limit of the primary energy number of a småhus by Atemp: BBR `max_atemp`, `ep`; BFS 2026:9 `below_atemp`, `base` + `geo` · Fgeo. @param {any[]} limits @param {number} Atemp @param {number} [fgeo] */
export function epLimit(limits, Atemp, fgeo = 1) {
  const l = limits.find((x) => ('ep' in x ? x.max_atemp == null || Atemp <= x.max_atemp : x.below_atemp == null || Atemp < x.below_atemp));
  return l.ep ?? l.base + l.geo * fgeo;
}
