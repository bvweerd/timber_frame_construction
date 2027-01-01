// The heat pump on the exhaust air (frånluftsvärmepump): its heat comes out of the air the house exhausts, so the flow
// limits its power. What it cannot give, on cold days and for the hot water then, comes from its electric heater at one
// kWh for one kWh; that share is counted in the energy number. Values: rules/physics.yaml heating.systems and top_up.
import { designTemperature } from '../common.js';
import { heatingNeed, outputAtFlow, topUp } from '../../physics/energy.js';

/**
 * The monthly temperatures of the site: those of the reference climate, moved until the need is `want` times as large
 * (Fgeo); the coldest month `winter` times as far as the warmest, as a colder place differs most in winter.
 */
export function atSite(o, want, winter) {
  const goal = heatingNeed(o).total * want, cold = Math.min(...o.Te), range = Math.max(...o.Te) - cold;
  const moved = (d) => o.Te.map((T) => T - d * (winter - ((winter - 1) * (T - cold)) / range));
  let lo = -10, hi = 25;
  for (let i = 0; i < 40; i++) { const d = (lo + hi) / 2; if (heatingNeed({ ...o, Te: moved(d) }).total < goal) lo = d; else hi = d; }
  return moved((lo + hi) / 2);
}

/**
 * The pump at the flow of this house, or null for another heat source or without exhaust ventilation.
 * @param {any} h @param {any} hs the heating system @param {{ q: number, exhaust: boolean, fgeo: number, dhw: number, balance: any }} o
 *   balance: the arguments of heatingNeed in the reference climate; dhw kWh a year
 * @returns {{ flow: number, kw: number, share: number, scop: number } | null} share: of the heat of a year from the electric heater
 */
export function exhaustPump(h, hs, { q, exhaust, fgeo, dhw, balance }) {
  if (!hs.flow_kw || !exhaust || h.existing?.length) return null;
  const C = h.rules.physics.heating.top_up, kw = outputAtFlow(hs.flow_kw, q), Te = atSite(balance, fgeo, C.winter), n = heatingNeed({ ...balance, Te });
  const spread = Math.max(C.least_spread_k, (Math.min(...Te) - designTemperature(h.rules, h.project.site ?? {})) / C.design_day);
  const free = n.months.map((m, i) => (m.eta * m.gain * 1000) / (balance.days[i] * 24));
  const t = topUp({ H: balance.H, Ti: balance.Ti, Te, days: balance.days, free, dhw: (dhw * 1000) / 8760, cap: kw * 1000, spread });
  const share = t.heat > 0 ? t.top / t.heat : 0;
  return { flow: q, kw, share, scop: 1 / ((1 - share) / hs.cop + share) };
}

/** What the pump gives against the heat loss at DVUT, in plain words. @param {any} h @param {any} hs @param {any} pump @param {number} design kW @param {number} Te */
export function pumpMessages(h, hs, pump, design, Te) {
  const { b } = h, kw = pump.kw.toFixed(1), need = design.toFixed(1), least = hs.least_flow, pct = Math.round(pump.share * 100), C = pump.share > h.rules.physics.heating.top_up.ground_from_share;
  if (pump.flow < least) b.message('warning', `Energy: ${hs.name} needs an exhaust air flow of at least ${least} l/s (${hs.flow_source}); this house has ${pump.flow.toFixed(0)} l/s – choose another heat source.`, 'energy.flow');
  if (design > pump.kw) b.message('info', `Energy: ${hs.name} does not cover the coldest days: out of the ${pump.flow.toFixed(0)} l/s of air this house exhausts it gives at most about ${kw} kW (${hs.flow_source}), and at ${Te} °C the house needs ${need} kW. Its electric heater gives the rest, and part of the hot water: about ${pct} % of the heat of a year, counted in the energy number (seasonal factor ${pump.scop.toFixed(2)}).${C ? ' With this many cold days a ground source heat pump uses much less electricity.' : ''} The installer checks it against the curves of the maker.`, 'energy.power');
  else b.message('info', `Energy: ${hs.name} gives at most about ${kw} kW out of the ${pump.flow.toFixed(0)} l/s of air this house exhausts (${hs.flow_source}); at ${Te} °C the house needs ${need} kW. The installer checks it against the curves of the maker.`, 'energy.power');
}
