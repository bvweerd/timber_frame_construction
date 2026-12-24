// The pipes in the ground outside the house kept frost-free (rules/services.yaml frost): the water service from the
// municipal connection point (förbindelsepunkt, just outside the plot) or from the own well, and the sewer to the
// connection point or the septic tank. The frost depth of the place comes from Fgeo (structure foundation.frost, the
// same table as the frost insulation of the foundation). Water: in a trench below the frost depth ('deep', the default),
// or shallower under horizontal insulation boards with a self-regulating heat cable along it ('insulated', where rock or
// the ground water stops the digging). Sewer: it falls from under the floor, so near the house it lies shallower than the
// frost depth: a board over it wherever its cover is less. The municipality and the VA company decide the depth.
import { plotOf } from '../../core/plot.js';
import { municipalityOf } from '../common.js';
import { frostInsulation } from './groundwork.js';
import { SIDES } from './pipes.js';

const m1 = (x) => (x / 1000).toFixed(1);

/** @param {any} h @param {any} sew sewer() of pipes.js @param {any} wat water() of pipes.js @param {any} own ownSupply() */
export function serviceFrost(h, sew, wat, own) {
  const { b, project, rules } = h, V = rules.services.frost, S = project.building.services ?? {};
  if (!V || !sew?.out) return null;
  const H0 = frostInsulation(rules.structure.foundation.frost, municipalityOf(rules, project.site)?.fgeo ?? 1).H0 * 1000;
  const crawl = h.foundation?.kind === 'crawl', zG = -(crawl ? rules.framing.house.crawl.floor_above_ground_mm : rules.framing.house.floor_above_ground_mm);
  const Q = plotOf(h.outline, project), n = SIDES[sew.side], o = sew.out;
  // to the plot boundary on the side where the sewage leaves, and the connection point beyond it
  const toBoundary = n[0] ? (n[0] > 0 ? Q.x1 - o[0] : o[0] - Q.x0) : (n[1] > 0 ? Q.y1 - o[1] : o[1] - Q.y0);
  const sewTo = own?.tank ? Math.hypot(own.tank.at[0] - o[0], own.tank.at[1] - o[1]) : Math.max(0, toBoundary) + V.connection_beyond_mm;
  const watTo = own?.well ? Math.abs(own.well.at[0] - o[0]) + Math.abs(own.well.at[1] - o[1]) : Math.max(0, toBoundary) + V.connection_beyond_mm;
  const deep = H0 + V.margin_mm, out = { H0: Math.round(H0), deep: Math.round(deep), sewer: null, water: null };
  // the sewer: its cover at the wall and where the frost depth is reached with the fall
  const cover0 = zG - (sew.zStart ?? zG - 500) - rules.services.sewer.main_mm / 2, fall = rules.services.sewer.fall;
  const shallow = Math.max(0, Math.min(sewTo, (H0 - cover0) / fall));
  if (shallow > 0) {
    const A = (shallow / 1000) * (V.board_width_mm / 1000);
    b.quantity('ground_insulation_100', A, `over the sewer outside the house, ${m1(shallow)} m where it lies less than the frost depth deep`);
    out.sewer = { length: Math.round(sewTo), cover: Math.round(cover0), insulated: Math.round(shallow) };
  } else out.sewer = { length: Math.round(sewTo), cover: Math.round(cover0), insulated: 0 };
  // the water service (or the pipe from the well)
  if (wat) {
    const mode = S.pipesFrost === 'insulated' ? 'insulated' : 'deep', L = watTo;
    out.water = { length: Math.round(L), mode, depth: mode === 'deep' ? Math.round(deep) : V.shallow_cover_mm };
    if (mode === 'insulated') {
      b.quantity('ground_insulation_100', (L / 1000) * (V.board_width_mm / 1000) * (V.board_t_mm / 100), `over the ${own?.well ? 'pipe from the well' : 'water service'}, laid shallow`);
      const need = L / 1000 + V.cable.spare_m, kit = V.cable.kits.find(([m]) => m >= need) ?? V.cable.kits.at(-1), count = Math.ceil(need / kit[0]);
      b.item(kit[1], count, `self-regulating heat cable along the ${own?.well ? 'pipe from the well' : 'water service'}, ${Math.ceil(need)} m, on a 30 mA earth-fault breaker`);
    }
    b.item('water_service_32', Math.ceil(L / 1000), `${own?.well ? 'from the well to' : 'from the connection point to'} 1 m outside the house`);
  }
  // the messages: what lies where, and what the municipality decides
  const w = out.water;
  b.message('info', `Frost: the ground freezes to about ${m1(H0)} m here (Fgeo of the municipality). ${w ? (w.mode === 'deep' ? `The ${own?.well ? 'pipe from the well' : 'water service'} lies ${m1(w.depth)} m deep over its ${m1(w.length)} m outside the house (frost depth + ${V.margin_mm} mm); it comes up into the house under the frost insulation of the foundation, in its protective pipe.` : `The ${own?.well ? 'pipe from the well' : 'water service'} lies only ${m1(w.depth)} m deep: under insulation boards ${V.board_width_mm} mm wide and ${V.board_t_mm} mm thick, with a self-regulating heat cable along it.`) : ''} The sewer leaves the house with ${m1(out.sewer.cover)} m of cover${out.sewer.insulated ? ` and falls ${Math.round(fall * 1000)} ‰: a board ${V.board_width_mm} mm wide over it for the first ${m1(out.sewer.insulated)} m` : ''}.${own?.tank || own?.well ? ' The installer of the own sewage and well decides the depths with the municipality.' : ' The VA company of the municipality decides the depth at the connection point.'}`, 'services.frost');
  if (crawl) b.message('info', 'Frost: in a crawl space the water service comes up inside the foundation wall in its protective pipe, insulated with the sewer; the crawl space itself is not frost-free.', 'services.frost');
  b.infoLine('Pipes in the ground', `frost depth about ${m1(H0)} m; ${w ? `water ${w.mode === 'deep' ? `${m1(w.depth)} m deep` : `${m1(w.depth)} m deep, insulated, heat cable`}, ` : ''}sewer${out.sewer.insulated ? `: board over ${m1(out.sewer.insulated)} m` : ' below the frost'}`);
  return out;
}
