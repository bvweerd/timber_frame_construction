// The horizontal plates that bring the wind to the walls: the plasterboard ceiling of a heated top storey, the chipboard of
// an intermediate floor, and where there is no such plate the steel straps under the trusses (windbracing.js). stability.js
// shares the wind over the walls as if the plate were stiff; here the plate has to be there and carry its shear.
import { clsOf } from '../common.js';
import { plateShear } from '../../structure/racking.js';
import { shearOf } from '../../structure/screws.js';
import { edgeFastener, result } from './bracing.js';
import { clsOf } from '../common.js';
import { windBracing } from './windbracing.js';

const r2 = (x) => Math.round(x * 100) / 100;

/** The depth of a plan (m) at a place s (m) along dir: how much of the line across it lies inside the outline. */
export function depthAt(outline, along, s) {
  const k = along === 'x' ? 0 : 1, at = [], S = s * 1000;
  outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; if ((p[k] - S) * (q[k] - S) < 0) at.push(p[1 - k] + ((S - p[k]) * (q[1 - k] - p[1 - k])) / (q[k] - p[k])); });
  at.sort((a, b) => a - b);
  let d = 0;
  for (let i = 0; i + 1 < at.length; i += 2) d += at[i + 1] - at[i];
  return d / 1000;
}

/** The area of a plan (m²). @param {number[][]} o */
const areaOf = (o) => Math.abs(o.reduce((a, q, k) => { const t = o[(k + 1) % o.length]; return a + q[0] * t[1] - t[0] * q[1]; }, 0)) / 2e6;

/**
 * The largest shear per metre (kN/m, design) in the plate on top of a storey, per wind direction: the plate as a beam
 * between the walls along the wind, over the depth of the plan there, and the twist that the walls across the wind hold.
 * @param {any} lv storey with lv.plate (stability.js) @param {any} [over] the storey above it
 */
export function shearFlow(lv, over) {
  const out = {};
  for (const dir of /** @type {const} */ (['x', 'y'])) {
    const p = lv.plate?.[dir];
    if (!p) continue;
    const across = dir === 'x' ? 'y' : 'x', up = over?.plate?.[dir], f = p.Ftop / p.F, loads = up ? up.walls.map((w) => ({ at: w.at, F: w.F })) : [];
    const w = (p.Ftop - loads.reduce((a, x) => a + x.F, 0)) / (p.hi - p.lo);
    const list = plateShear({ lo: p.lo, hi: p.hi, w, loads, walls: p.walls.map((x) => ({ at: x.at, F: x.F * f })) });
    // before and after every place, each with the depth of the plan on its own side
    const v = list.map(({ s, V }, i) => { const t = s + (i % 2 ? 0.02 : -0.02), d = t > p.lo && t < p.hi ? depthAt(lv.outline, across, t) : 0; return { s, V, d }; }).filter((x) => x.d > 0.1)
      .reduce((a, x) => (x.V / x.d > a.V / a.d ? x : a), { s: p.lo, V: 0, d: 1 });
    const twist = Math.max(0, ...p.across.map((x) => (Math.abs(x.F) * f) / x.len));
    out[dir] = { ...v, twist, v: v.V / v.d + twist, w, M: (p.Ftop * (p.hi - p.lo)) / 8, D: v.d, Ftop: p.Ftop };
  }
  return out;
}

/** The checks of the plate on top of every storey; the straps under the trusses where nothing else is there. @param {any} h ground storey */
export function plates(h) {
  const { b, project, rules } = h, S = rules.structure, levels = h.levels ?? [h];
  for (const [i, lv] of levels.entries()) {
    const over = levels[i + 1], flow = shearFlow(lv, over), worst = Object.entries(flow).reduce((a, [dir, x]) => (!a || x.v > a.v ? { dir, ...x } : a), /** @type {any} */ (null));
    if (!worst) continue;
    lv.shearFlow = flow;
    const where = levels.length > 1 ? (over ? ', ground storey' : ', upper storey') : '', at = `${worst.V.toFixed(1)} kN over ${worst.d.toFixed(1)} m, wind along ${worst.dir}`;
    if (over) {
      const c = rules.framing.railing.sheet_screw, one = shearOf(S, { cls: clsOf(h, h.floor.depth), d: c.d_ef, fu: c.fu, t1: c.t1, t2: c.L - c.t1, serviceClass: lv.loads.serviceClass, duration: S.wind.duration });
      const at150 = S.plates.floor_edge_mm[0], edge = S.plates.floor_edge_mm.find((s) => worst.v <= (one * 1000) / s) ?? S.plates.floor_edge_mm.at(-1), cap = (one * 1000) / edge;
      if (edge < at150) {
        // sheets of 600 × 2400: 4.2 m of edge per m²
        const n = Math.ceil(areaOf(lv.outline) * S.plates.floor_edge_m_per_m2 * (1000 / edge - 1000 / at150));
        b.item('floor_screw', n, 'edges of the floor chipboard screwed closer, for the wind');
        b.message('info', `Floor${where}: the wind asks for screws c/c ${edge} along all edges of the floor chipboard instead of ${at150}; ${n} more screws are on the shopping list.`, 'strength.diaphragm');
      }
      result(b, 'diaphragm', `Floor as a stiff plate${where}`, `floor chipboard glued and screwed c/c ${edge} along its edges, shear ${at}`,
        [{ check: 'shear along the edge of a floor sheet', ref: 'EN 1995-1-1 9.2.3.2, 8.7.1', value: r2(worst.v), limit: r2(cap), u: worst.v / cap, unit: 'kN/m' }], 'bracing walls nearer to each other (an interior wall with OSB between them) – ask the engineer.', 'strength.diaphragm');
    } else if (project.heated) {
      // each board crosses a batten every 300 mm, and at its long joint one screw on each side goes into that batten: two beside
      // each other in its width where the shear asks for it, and then the ends of the boards (along a batten) at c/c 150 instead of 200
      const C = rules.framing.house_roof.ceiling, one = edgeFastener(lv, 'gypsum', b.cat.calcClass(C.batten)) ?? 0, per = worst.v > (one * 1000) / C.batten_spacing_mm ? 2 : 1;
      const cap = Math.min((per * one * 1000) / C.batten_spacing_mm, (one * 1000) / (per > 1 ? S.plates.ceiling_end_mm : S.racking.sheets.gypsum.s));
      if (per > 1) {
        const A = areaOf(lv.outline), W = rules.framing.house.sheet_width_mm / 1000, n = Math.ceil((2 * A * 1000) / (W * C.batten_spacing_mm) + A);
        b.item('gypsum_screw', n, 'a second screw beside the joints of the ceiling, for the wind');
        b.message('info', `Ceiling${where}: the wind asks for two screws beside each other in every batten on both sides of the joints of the plasterboard, instead of one, and screws c/c ${S.plates.ceiling_end_mm} along the ends of the boards; ${n} more screws are on the shopping list.`, 'strength.diaphragm');
      }
      result(b, 'diaphragm', `Ceiling as a stiff plate${where}`, `plasterboard on battens c/c ${C.batten_spacing_mm}, shear ${at}`,
        [{ check: `shear along a joint of the plasterboard, ${per > 1 ? 'two screws' : 'one screw'} in every batten on both sides of it`, ref: 'EN 1995-1-1 9.2.3, simplified', value: r2(worst.v), limit: r2(cap), u: worst.v / cap, unit: 'kN/m' }], 'bracing walls nearer to each other or better spread over the plan – ask the engineer.', 'strength.diaphragm');
      b.message('info', `The ceiling${where} carries the wind to the walls: screw the plasterboard to every batten on both sides of each joint and along all walls, every batten to every truss, joist or rafter, before you count on it. Until then the walls need temporary bracing. The connection of the ceiling round a stair, a hatch or an interior wall that cuts through it is not calculated.`, 'strength.diaphragm');
    } else windBracing(lv, flow);
  }
}
