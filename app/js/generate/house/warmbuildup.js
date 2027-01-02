// The build-ups of an insulated storage attic (warmattic.js): its sloping ceiling, its gables and the ceiling under its collar ties.
import { digitsOver } from '../../core/rounding.js';
import { uValue } from '../../physics/thermal.js';

/**
 * The build-ups of the warm attic (cached on R.warmBU): the wool between the rafters (th), the depth of the
 * cross-battened layer (D2, the shallowest that reaches target_u), the layers for physics.js and their U.
 * @param {any} h @param {any} R
 */
export function warmBuildUp(h, R) {
  if (R.warmBU) return R.warmBU;
  const { rules, b } = h, PH = rules.physics, M = PH.materials, S = PH.surface, WA = R.HR.warm_attic, C = R.HR.ceiling;
  const hr = R.tieInfo.rafter.depth, sp = rules.framing.house_roof.ceiling_tie.joist_spacing_mm;
  const th = b.cat.batts().filter((t) => t >= 70).find((t) => t <= hr - 50) ?? 70;
  const framed = (name, d) => ({ name, d, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / sp, lambdaFrame: M.timber.lambda });
  const inner = [{ name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true }, { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu }];
  const slope = (D2) => [framed(`rafters + mineral wool ${th}`, th), framed(`cross battens 45x${D2} + mineral wool ${D2}`, D2), ...inner];
  const u = (layers, Rsi) => uValue(layers, { Rsi, Rse: Rsi });   // ventilated outside: Rse = Rsi (EN ISO 6946 6.9.4)
  const D2 = WA.cross_batten_depths.find((d) => u(slope(d), S.Rsi.up).U <= WA.target_u) ?? WA.cross_batten_depths.at(-1);
  const layers = slope(D2), us = u(layers, S.Rsi.up);
  // the gables: wool between the gable studs (95), the same cross-battened layer inside
  const gst = 95, gable = [framed(`gable studs 45x${gst} + mineral wool ${gst}`, gst), framed(`cross battens 45x${D2} + mineral wool ${D2}`, D2), ...inner];
  const ug = u(gable, S.Rsi.wall);
  // the flat ceiling under the collars: loose-fill on it, battens, vapour barrier, plasterboard
  const batten = Number(C.batten.split('x')[0]), fill = WA.collar_fill_mm;
  const collar = [{ name: 'loose-fill on the collar ceiling', d: fill, lambda: M.loose_fill_wool.lambda, mu: 1 }, inner[0], { name: `ceiling battens ${C.batten} (air)`, d: batten, R: Math.min(M.air_unventilated.R_max, batten * M.air_unventilated.R_per_mm), lambda: M.timber.lambda, mu: 1 }, inner[1]];
  const uc = u(collar, S.Rsi.up);
  if (us.U > WA.target_u) b.message('warning', `Storage attic: the sloping ceiling reaches U ${us.U.toFixed(digitsOver(us.U, WA.target_u, 3))} W/m²K with the deepest cross-battened layer (45 × ${D2}) – more than the ${WA.target_u} aimed at (rules warm_attic.target_u).`, 'roof.warmAttic');
  R.warmBU = { th, D2, layers, U: us.U, gable, Ug: ug.U, collar, Uc: uc.U, fill };
  return R.warmBU;
}
