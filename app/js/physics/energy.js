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

/**
 * What a heat pump on the exhaust air gives at most (kW) at a flow (l/s): between the points of the maker [[l/s, kW], …]
 * on a line, under the first in proportion to the flow (the heat comes out of that air), over the last not more.
 * @param {number[][]} points @param {number} flow
 */
export function outputAtFlow(points, flow) {
  const i = points.findIndex(([q]) => q >= flow);
  if (i < 0) return points.at(-1)[1];
  if (!i) return (points[0][1] * flow) / points[0][0];
  const [[q0, p0], [q1, p1]] = [points[i - 1], points[i]];
  return p0 + ((p1 - p0) * (flow - q0)) / (q1 - q0);
}

/** The mean of what lies over c of a normal distribution: E[max(0, X − c)]. @param {number} mu @param {number} sigma @param {number} c */
function over(mu, sigma, c) {
  if (sigma < 1e-9) return Math.max(0, mu - c);
  const n = 400, dz = 10 / n; let s = 0;
  for (let i = 0; i < n; i++) { const z = -5 + (i + 0.5) * dz; s += Math.max(0, mu + sigma * z - c) * Math.exp(-z * z / 2); }
  return (s * dz) / Math.sqrt(2 * Math.PI);
}

/**
 * The heat a heat pump of `cap` W cannot give over a year: the days of a month spread normally round its mean (spread K);
 * the house needs H · (Ti − T) less the gains it uses (free, W per month), and hot water all year (dhw, W).
 * @param {{ H: number, Ti: number, Te: number[], days: number[], free: number[], dhw: number, cap: number, spread: number }} o
 * @returns {{ heat: number, top: number }} kWh: all the heat, and what is left for the electric heater
 */
export function topUp({ H, Ti, Te, days, free, dhw, cap, spread }) {
  let heat = 0, top = 0;
  Te.forEach((T, m) => {
    const mu = H * (Ti - T) - free[m], kh = (days[m] * 24) / 1000, s = H * spread;
    heat += (over(mu, s, 0) + dhw) * kh;
    top += (cap > dhw ? over(mu, s, cap - dhw) : over(mu, s, 0) + dhw - cap) * kh;
  });
  return { heat, top };
}
