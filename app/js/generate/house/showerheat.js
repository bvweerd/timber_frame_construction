// Drain water heat recovery of the showers (duschvärmeväxlare, room.shower.recovery; rules/services.yaml shower_heat):
// the energy for hot water less what the showers with one give back – the efficiency times the share of the hot water
// used in the shower, for the share of the showers that have one. An info with the kWh a year, the money and the payback.
import { hasShower, showerOf } from '../../core/finishes.js';

/**
 * The hot water energy (kWh a year) with the heat recovery of the showers. @param {any} h @param {number} dhw kWh a year
 * without it @param {number} scop delivered heat per bought kWh of the heat source @returns {number}
 */
export function showerHeat(h, dhw, scop) {
  const T = h.rules.services?.shower_heat, B = h.project.building; if (!T || !(dhw > 0)) return dhw;
  const rooms = [...(B.rooms ?? []).map((r) => [r, 0]), ...(B.storeys ?? []).flatMap((s, k) => (s.rooms ?? []).map((r) => [r, k + 1]))].filter(([r]) => hasShower(r));
  const on = rooms.filter(([r]) => showerOf(r).recovery); if (!on.length) return dhw;
  const saved = dhw * T.efficiency * T.shower_share * (on.length / rooms.length), bought = saved / (scop || 1), kr = bought * T.energy_price_kr_kwh;
  const price = on.reduce((s, [, k]) => s + (h.b.cat?.item(T.items[k ? 'vertical' : 'horizontal'])?.price_each ?? 0), 0);
  h.b.message('info', `Energy: drain water heat recovery in ${on.length} of ${rooms.length} showers saves about ${Math.round(saved)} kWh of hot water a year (${Math.round(T.efficiency * 100)} % of the ${Math.round(T.shower_share * 100)} % used in the shower; SBUF 13571 measured 20–28 %), ${Math.round(bought)} kWh bought, about ${Math.round(kr)} kr at ${T.energy_price_kr_kwh} kr/kWh – the heat exchangers (about ${Math.round(price)} kr, an assumed price) pay back in about ${kr > 0 ? Math.round(price / kr) : '–'} years. SBUF 13571 found them not profitable in apartment blocks at today's prices; counted in the energy number.`, 'energy.showerHeat');
  return dhw - saved;
}
