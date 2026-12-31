// The pipes in the ground outside the house kept frost-free (rules/services.yaml frost): the water service from the
// municipal connection point (förbindelsepunkt, just outside the plot) or from the own well, and the sewer to the
// connection point or the septic tank. The frost depth of the place comes from Fgeo (structure foundation.frost, the
// same table as the frost insulation of the foundation). Water: in a trench below the frost depth ('deep', the default),
// or shallower under horizontal insulation boards with a self-regulating heat cable along it ('insulated', where rock or
// the ground water stops the digging). Sewer: it falls from under the floor, so near the house it lies shallower than the
// frost depth: a board over it wherever its cover is less. With the depth of the connection point known (its invert,
// *vattengång*, from the VA company; building.services.sewerDepth) the sewer falls evenly to it: steeper, sooner deep. The municipality and the VA company decide the depth.
import { plotOf, toBoundary as boundaryAt } from '../../core/plot.js';
import { municipalityOf } from '../common.js';
import { frostInsulation } from './groundwork.js';
import { SIDES } from './pipes.js';
import { groundNear } from './slope.js';
import { finishedAt } from '../../core/ground.js';

const m1 = (x) => (x / 1000).toFixed(1);

/**
 * The sewer from the wall to its end `E` on a slope: its fall, its cover along the way and its depth at the end, under the
 * finished ground at every place. Where the depth of the connection is not known it falls with the ground, never less than usual.
 * @param {any} h @param {{ from: number[], E: number[], L: number, z: number, H0: number, given: number | null }} o z: its underside at the wall
 */
function sewerOnSlope(h, { from, E, L, z, H0, given }) {
  const { b, rules } = h, W = rules.services.sewer, V = rules.services.frost, n = 40, D = W.main_mm, g = Array.from({ length: n + 1 }, (_, i) => finishedAt(h.terrain, [0, 1].map((k) => from[k] + ((E[k] - from[k]) * i) / n))), at = (i) => (L * i) / n;
  const cover0 = g[0] - z - D, least = Math.min(cover0, rules.framing.house.slope.pipe_cover_mm) - h.terrain.fall[1] / h.terrain.fall[0], asked = given != null && L > 0 ? (z - (g[n] - given)) / L : null;
  const follow = Math.max(W.fall, ...g.slice(1).map((x, i) => (z + D + least - x) / at(i + 1))), fall = asked != null && asked >= W.fall_range[0] ? asked : asked != null ? W.fall : follow;
  const cover = g.map((x, i) => x - (z - fall * at(i)) - D), end = cover[n] + D, step = g[n] - g[0], m = (x) => (Math.abs(x) / 1000).toFixed(2);
  if (asked != null && fall !== asked) b.message('warning', `Sewer: the connection point lies ${given} mm deep in ground that is ${m(step)} m ${step > 0 ? 'higher' : 'lower'} than at the house; that leaves no fall of ${W.fall_range[0] * 1000} ‰ over ${m1(L)} m, with ${W.fall * 1000} ‰ the pipe would arrive ${Math.round(end)} mm deep. A sewage pump, another side of the house, or a higher floor.`, 'services.sewer');
  else if (Math.min(...cover) < 0) b.message('warning', `Sewer: with an even fall to the connection point the pipe would come ${Math.round(-Math.min(...cover))} mm out of the ground on the way down the slope. Let it go down in a shaft (nedstigningsbrunn) near the house, by the pipe layer.`, 'services.sewer');
  else if (asked == null && end > V.deep_mm) b.message('warning', `Sewer: the ground rises ${m(step)} m from the house to the end of the sewer, where the pipe would arrive ${m1(end)} m deep with a fall of ${Math.round(fall * 1000)} ‰. A connection seldom lies that deep: a sewage pump, or let it leave on the low side of the house.`, 'services.sewer');
  else b.message('info', `Sewer on the slope: from the house to its end the ground ${step > 0 ? 'rises' : 'falls'} ${m(step)} m; the pipe falls ${Math.round(fall * 1000)} ‰ and arrives ${m1(end)} m deep.${fall > V.steep ? ' That is steep: the pipe layer may lay it flatter and step it down in a shaft.' : ''} Ask the VA company for the level of the connection.`, 'services.sewer');
  return { cover0, fall, asked, end, insulated: (cover.slice(0, n).filter((x) => x < H0).length * L) / n, mean: cover.reduce((s, x) => s + Math.max(0, x), 0) / (n + 1) + D };
}

/** @param {any} h @param {any} sew sewer() of pipes.js @param {any} wat water() of pipes.js @param {any} own ownSupply() */
export function serviceFrost(h, sew, wat, own) {
  const { b, project, rules } = h, V = rules.services.frost, S = project.building.services ?? {};
  if (!V || !sew?.out) return null;
  const H0 = frostInsulation(rules.structure.foundation.frost, municipalityOf(rules, project.site)?.fgeo ?? 1).H0 * 1000;
  const crawl = h.foundation?.kind === 'crawl', zG = h.terrain ? Math.round(groundNear(h, sew.out)) : -(crawl ? rules.framing.house.crawl.floor_above_ground_mm : rules.framing.house.floor_above_ground_mm);
  const Q = plotOf(h.outline, project), n = SIDES[sew.side], o = sew.out;
  // to the plot boundary on the side where the sewage leaves, and the connection point beyond it
  const toBoundary = boundaryAt(Q, o, n);
  const sewTo = own?.tank ? Math.hypot(own.tank.at[0] - o[0], own.tank.at[1] - o[1]) : Math.max(0, toBoundary) + V.connection_beyond_mm;
  let watTo = own?.well ? Math.abs(own.well.at[0] - o[0]) + Math.abs(own.well.at[1] - o[1]) : Math.max(0, toBoundary) + V.connection_beyond_mm;
  const deep = H0 + V.margin_mm, out = { H0: Math.round(H0), deep: Math.round(deep), sewer: null, water: null };
  // the routes on the site plan: the sewer straight out to the tank or the connection point, the water beside it (300 mm
  // apart in the trench) and on to the well along the plot; the trench volume from their depths (an estimate)
  const v = [-n[1], n[0]], at = (p, a, c = 0) => [p[0] + n[0] * a + v[0] * c, p[1] + n[1] * a + v[1] * c];
  const sewEnd = own?.tank ? own.tank.at : at(o, sewTo), wStart = at(o, 0, 300), wFar = own?.well ? own.well.at : at(o, watTo, 300);
  // from the well: out 1 m from the house, sideways past it on the side of the well (1 m clear), then along to the well
  const ax = n[0] ? 0 : 1, lx = 1 - ax, xs = h.outline.map((p) => p[lx]), w0 = own?.well?.at;
  const side = w0 ? (w0[lx] > (Math.min(...xs) + Math.max(...xs)) / 2 ? Math.max(...xs) + 1000 : Math.min(...xs) - 1000) : 0;
  const p1 = at(o, 1000, 300), p2 = [...p1]; p2[lx] = side; const p3 = [...p2]; if (w0) p3[ax] = w0[ax];
  const behind = w0 && (w0[ax] - o[ax]) * n[ax] < 1000;          // the well not out on the side the pipes leave
  const ahead = [...wStart]; if (w0) ahead[ax] = w0[ax];   // the well out on the side the pipes leave: straight out, then across
  const wMid = w0 ? (behind ? [p1, p2, p3] : [ahead]) : null;
  out.routes = { sewer: [o, sewEnd], water: wat ? [wStart, ...(wMid ?? []), wFar] : null, point: own?.tank && own?.well ? null : at(o, Math.max(0, toBoundary) + V.connection_beyond_mm) };
  if (out.routes.water && w0) watTo = out.routes.water.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - out.routes.water[i][0], q[1] - out.routes.water[i][1]), 0);
  // the sewer: its cover at the wall and where the frost depth is reached with the fall
  const slope = h.terrain && sewTo > 0 ? sewerOnSlope(h, { from: o, E: sewEnd, L: sewTo, z: sew.zEnd, H0, given: !own?.tank && Number(S.sewerDepth) > 0 ? Number(S.sewerDepth) : null }) : null;
  const cover0 = slope ? slope.cover0 : zG - ((h.terrain || h.cellar ? sew.zEnd : sew.zStart) ?? zG - 500) - rules.services.sewer.main_mm / 2, W = rules.services.sewer;
  const asked = slope ? slope.asked : !own?.tank && Number(S.sewerDepth) > 0 && sewTo > 0 ? (Number(S.sewerDepth) - cover0 - W.main_mm) / sewTo : null, fall = slope ? slope.fall : asked != null && asked >= W.fall_range[0] ? asked : W.fall;
  if (!slope && asked != null && fall !== asked) b.message('warning', `Sewer: the connection point ${Number(S.sewerDepth)} mm deep is too shallow for a fall of ${W.fall_range[0] * 1000} ‰ over ${m1(sewTo)} m; the pipe would arrive ${Math.round(cover0 + W.main_mm + W.fall * sewTo)} mm deep with ${W.fall * 1000} ‰. A sewage pump, another side of the house, or a higher floor.`, 'services.sewer');
  const end = Math.round(slope ? slope.end : cover0 + W.main_mm + fall * sewTo), shallow = slope ? slope.insulated : Math.max(0, Math.min(sewTo, (H0 - cover0) / fall));
  if (shallow > 0) {
    const A = (shallow / 1000) * (V.board_width_mm / 1000);
    b.quantity('ground_insulation_100', A, `over the sewer outside the house, ${m1(shallow)} m where it lies less than the frost depth deep`);
    out.sewer = { length: Math.round(sewTo), cover: Math.round(cover0), insulated: Math.round(shallow), fall, end };
  } else out.sewer = { length: Math.round(sewTo), cover: Math.round(cover0), insulated: 0, fall, end };
  // the water service (or the pipe from the well)
  if (wat) {
    const mode = S.pipesFrost === 'insulated' ? 'insulated' : 'deep', L = watTo;
    out.water = { length: Math.round(L), mode, depth: mode === 'deep' ? Math.round(deep) : V.shallow_cover_mm };
    if (mode === 'insulated') {
      b.quantity('ground_insulation_100', (L / 1000) * (V.board_width_mm / 1000) * (V.board_t_mm / 100), `over the ${own?.well ? 'pipe from the well' : 'water service'}, laid shallow`);
      const need = L / 1000 + V.cable.spare_m, kit = V.cable.kits.find(([m]) => m >= need) ?? V.cable.kits.at(-1), count = Math.ceil(need / kit[0]);
      b.item(kit[1], count, `self-regulating heat cable along the ${own?.well ? 'pipe from the well' : 'water service'}, ${Math.ceil(need)} m, on a 30 mA earth-fault breaker`);
    }
    b.item(wat.pressure?.serviceItem ?? 'water_service_32', Math.ceil(L / 1000), `${own?.well ? 'from the well to' : 'from the connection point to'} 1 m outside the house`);
  }
  // the trench: one for both pipes as far as they run together, to the depth of the deeper; the rest of the water on its own
  const together = wat ? Math.min(sewTo, own?.well ? 0 : watTo) : 0, wDepth = out.water ? out.water.depth : 0, sDepth = slope ? slope.mean : cover0 + (fall * sewTo) / 2 + rules.services.sewer.main_mm;   // its mean depth with the fall
  out.trench = { m3: Math.round((((together / 1000) * Math.max(wDepth, sDepth) + ((sewTo - together) / 1000) * sDepth + (wat ? ((watTo - together) / 1000) * wDepth : 0)) / 1000) * (V.trench_width_mm / 1000)), width: V.trench_width_mm, length: Math.round(sewTo + (wat ? watTo - together : 0)) };
  // the messages: what lies where, and what the municipality decides
  const w = out.water;
  b.message('info', `Frost: the ground freezes to about ${m1(H0)} m here (Fgeo of the municipality). ${w ? (w.mode === 'deep' ? `The ${own?.well ? 'pipe from the well' : 'water service'} lies ${m1(w.depth)} m deep over its ${m1(w.length)} m outside the house (frost depth + ${V.margin_mm} mm); it comes up into the house under the frost insulation of the foundation, in its protective pipe.` : `The ${own?.well ? 'pipe from the well' : 'water service'} lies only ${m1(w.depth)} m deep: under insulation boards ${V.board_width_mm} mm wide and ${V.board_t_mm} mm thick, with a self-regulating heat cable along it.`) : ''} The sewer leaves the house with ${m1(out.sewer.cover)} m of cover${out.sewer.insulated ? ` and falls ${Math.round(fall * 1000)} ‰: a board ${V.board_width_mm} mm wide over it for the first ${m1(out.sewer.insulated)} m` : ''}.${asked != null && fall === asked ? ` It falls evenly to the connection point, ${m1(out.sewer.end)} m deep at its underside.` : ''}${own?.tank || own?.well ? ' The installer of the own sewage and well decides the depths with the municipality.' : ' The VA company of the municipality decides the depth at the connection point.'}`, 'services.frost');
  if (h.cellar) b.message('info', 'Frost: the water service comes into the basement through a sealed sleeve in its wall under the frost depth and goes up insulated; an unheated basement with vents is not surely free of frost.', 'services.frost');
  else if (crawl) b.message('info', 'Frost: in a crawl space the water service comes up inside the foundation wall in its protective pipe, insulated with the sewer; the crawl space itself is not frost-free.', 'services.frost');
  b.infoLine('Pipes in the ground', `trench about ${out.trench.m3} m³ (${V.trench_width_mm} mm wide); frost depth about ${m1(H0)} m; ${w ? `water ${w.mode === 'deep' ? `${m1(w.depth)} m deep` : `${m1(w.depth)} m deep, insulated, heat cable`}, ` : ''}sewer${out.sewer.insulated ? `: board over ${m1(out.sewer.insulated)} m` : ' below the frost'}`);
  return out;
}
