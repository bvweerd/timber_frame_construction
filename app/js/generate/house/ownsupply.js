// Own sewage and an own well, where the plot has no municipal water and sewage (building.services.sewage 'own',
// building.services.water 'well'; rules/services.yaml own): a septic tank (slamavskiljare) beyond the end of the
// sewer, an infiltration bed (infiltrationsbädd) beyond it, sized by the people the bedrooms sleep, and a drilled
// well in the corner of the plot farthest from the bed. A proposal for the site plan and the shopping list: the
// municipality gives the permit, and a percolation test and the groundwater decide the kind and the size.
import { peopleOf, plotOf } from '../../core/plot.js';
import { SIDES } from './pipes.js';

const mm = (x) => (x / 1000).toFixed(1).replace(/\.0$/, '');

/** @param {any} h @param {any} sew the sewer of pipes.js ({ side, out }) @returns {any} */
export function ownSupply(h, sew) {
  const { b, project, rules } = h, S = project.building.services ?? {}, O = rules.services.own;
  const sewage = S.sewage === 'own', well = S.water === 'well';
  if (!O || (!sewage && !well)) return null;
  const Q = plotOf(h.outline, project), { people } = peopleOf(project), inPlot = (p) => p[0] >= Q.x0 && p[0] <= Q.x1 && p[1] >= Q.y0 && p[1] <= Q.y1, out = { people, truck: O.truck_mm };
  if (sewage && sew?.out) {
    const n = SIDES[sew.side], v = [-n[1], n[0]], at = (p, a, c = 0) => [p[0] + n[0] * a + v[0] * c, p[1] + n[1] * a + v[1] * c];
    const m3 = (O.tank_m3.find(([k]) => people <= k) ?? O.tank_m3[O.tank_m3.length - 1])[1], tank = at(sew.out, O.tank_from_house_mm);
    const area = people * O.infiltration_m2_per_person, W = O.bed_width_mm, len = (area * 1e6) / W, a0 = O.tank_from_house_mm + 1000 + O.bed_from_tank_mm;
    const bed = [at(sew.out, a0, -W / 2), at(sew.out, a0 + len, -W / 2), at(sew.out, a0 + len, W / 2), at(sew.out, a0, W / 2)];
    Object.assign(out, { tank: { at: tank.map(Math.round), m3 }, bed: { poly: bed.map((p) => p.map(Math.round)), area } });
    b.item('own_sewage_installed', 1, `a septic tank of ${m3} m³ and an infiltration bed of about ${area} m² for ${people} people`);
    b.item('own_sewage_permit', 1, 'the permit of the municipality for the own sewage');
    b.message('info', `Own sewage: a septic tank of ${m3} m³ (three chambers) ${mm(O.tank_from_house_mm)} m from the house and an infiltration bed of about ${area} m² for ${people} people beyond it, on the site plan. It needs a permit from the municipality (miljöbalken; HaV 2016:17): a percolation test and the groundwater decide the kind (infiltration, a sand filter bed or a package plant) and the size; the sludge truck must reach the tank within about ${mm(O.truck_mm)} m.`, 'services.ownSewage');
    if (!bed.every(inPlot) || !inPlot(tank)) b.message('warning', `Own sewage: the infiltration bed of ${area} m² does not fit on the plot at the ${({ n: 'back', e: 'right', s: 'front', w: 'left' })[sew.side]} of the plan, where the sewage leaves – choose another side for the sewage, or enter the real plot.`, 'services.ownSewage');
  }
  if (well) {
    const corners = [[Q.x0, Q.y0], [Q.x1, Q.y0], [Q.x1, Q.y1], [Q.x0, Q.y1]].map(([x, y]) => [x + Math.sign((Q.x0 + Q.x1) / 2 - x) * O.inset_mm, y + Math.sign((Q.y0 + Q.y1) / 2 - y) * O.inset_mm]);
    const from = out.bed?.poly ?? h.outline, dist = (p) => Math.min(...from.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
    const at = corners.reduce((x, y) => (dist(y) > dist(x) ? y : x)), d = dist(at);
    out.well = { at: at.map(Math.round), toBed: out.bed ? Math.round(d) : null };
    b.item('well_drilled_installed', 1, `a drilled well in the corner of the plot${out.bed ? `, ${mm(d)} m from the infiltration` : ''}`);
    b.item('well_water_test', 1, 'the analysis of the water of the new well before it is used');
    b.message('info', `Own well: a drilled well in the corner of the plot farthest from ${out.bed ? `the infiltration (${mm(d)} m)` : 'the house'}, on the site plan; the pump keeps ${O.pump_kpa} kPa or more at the house. The water is analysed before it is used (SGU Om brunnar); the depth and the yield are known only when it is drilled.`, 'services.well');
    if (out.bed && d < O.well_to_bed_mm) b.message('warning', `Own well: only ${mm(d)} m from the infiltration bed; the municipality usually asks ${mm(O.well_to_bed_mm)} m or more (the groundwater flows from the bed towards the well when it lies lower) – a package plant or a closed tank, a municipal connection, or a larger plot; ask the municipality.`, 'services.well');
  }
  return out;
}
