// Own sewage and an own well, where the plot has no municipal water and sewage (building.services.sewage 'own',
// building.services.water 'well'; rules/services.yaml own): a septic tank (slamavskiljare) beyond the end of the
// sewer, an infiltration bed (infiltrationsbädd) beyond it, sized by the people the bedrooms sleep, and a drilled
// well in the corner of the plot farthest from the bed. A proposal for the site plan and the shopping list: the
// municipality gives the permit, and a percolation test and the groundwater decide the kind and the size.
import { inPlot as onPlot, inset, peopleOf, plotOf } from '../../core/plot.js';
import { SIDES } from './pipes.js';

const mm = (x) => (x / 1000).toFixed(1).replace(/\.0$/, '');

/** @param {any} h @param {any} sew the sewer of pipes.js ({ side, out }) @returns {any} */
export function ownSupply(h, sew) {
  const { b, project, rules } = h, S = project.building.services ?? {}, O = rules.services.own;
  const sewage = S.sewage === 'own', well = S.water === 'well';
  if (!O || (!sewage && !well)) return null;
  const Q = plotOf(h.outline, project), { people } = peopleOf(project), inPlot = (p) => onPlot(Q, p), out = { people, truck: O.truck_mm };
  if (sewage && sew?.out) {
    const n = SIDES[sew.side], v = [-n[1], n[0]], at = (p, a, c = 0) => [p[0] + n[0] * a + v[0] * c, p[1] + n[1] * a + v[1] * c];
    const m3 = (O.tank_m3.find(([k]) => people <= k) ?? O.tank_m3[O.tank_m3.length - 1])[1], tank = at(sew.out, O.tank_from_house_mm);
    // the treatment after the tank (building.services.treatment): an infiltration bed, a sand filter bed (markbädd) where
    // the ground does not take the water, or a package plant (minireningsverk) in place of tank and bed
    // or a closed tank (sluten tank) for the WC water, the rest (BDT: bath, dishes, washing) through a septic tank to a smaller bed
    const kind = ['sandfilter', 'package', 'closedtank'].includes(S.treatment) ? S.treatment : 'infiltration';
    const area = kind === 'package' ? 0 : people * ({ sandfilter: O.sandfilter_m2_per_person, closedtank: O.closed_tank.bdt_m2_per_person }[kind] ?? O.infiltration_m2_per_person), W = O.bed_width_mm, len = (area * 1e6) / W, a0 = O.tank_from_house_mm + 1000 + O.bed_from_tank_mm;
    const bed = area ? [at(sew.out, a0, -W / 2), at(sew.out, a0 + len, -W / 2), at(sew.out, a0 + len, W / 2), at(sew.out, a0, W / 2)] : null;
    Object.assign(out, { kind, tank: { at: tank.map(Math.round), m3, package: kind === 'package' }, bed: bed ? { poly: bed.map((p) => p.map(Math.round)), area, kind } : null });
    if (kind === 'closedtank') out.closed = { at: at(sew.out, O.tank_from_house_mm, O.closed_tank.beside_mm).map(Math.round), m3: O.closed_tank.m3 };
    if (kind !== 'infiltration') ownTreatment(h, { kind, m3, area, people, tank: out.closed?.at ?? tank, inPlot });
    else b.item('own_sewage_installed', 1, `a septic tank of ${m3} m³ and an infiltration bed of about ${area} m² for ${people} people`);
    b.item('own_sewage_permit', 1, 'the permit of the municipality for the own sewage');
    if (kind === 'infiltration') b.message('info', `Own sewage: a septic tank of ${m3} m³ (three chambers) ${mm(O.tank_from_house_mm)} m from the house and an infiltration bed of about ${area} m² for ${people} people beyond it, on the site plan. It needs a permit from the municipality (miljöbalken; HaV 2016:17): a percolation test and the groundwater decide the kind (infiltration, a sand filter bed or a package plant) and the size; the sludge truck must reach the tank within about ${mm(O.truck_mm)} m.`, 'services.ownSewage');
    if (bed && !bed.every(inPlot)) b.message('warning', `Own sewage: the ${kind === 'sandfilter' ? 'sand filter bed' : 'infiltration bed'} of ${area} m² does not fit on the plot at the ${({ n: 'back', e: 'right', s: 'front', w: 'left' })[sew.side]} of the plan, where the sewage leaves – choose another side for the sewage, or enter the real plot.`, 'services.ownSewage');
  }
  if (well) {
    const corners = Q.poly ? Q.poly.map((p) => inset(Q, p, O.inset_mm)) : [[Q.x0, Q.y0], [Q.x1, Q.y0], [Q.x1, Q.y1], [Q.x0, Q.y1]].map(([x, y]) => [x + Math.sign((Q.x0 + Q.x1) / 2 - x) * O.inset_mm, y + Math.sign((Q.y0 + Q.y1) / 2 - y) * O.inset_mm]);
    const from = out.bed?.poly ?? (out.tank ? [out.tank.at] : h.outline), dist = (p) => Math.min(...from.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
    const at = corners.reduce((x, y) => (dist(y) > dist(x) ? y : x)), d = dist(at);
    const src = out.bed ? (out.bed.kind === 'sandfilter' ? 'sand filter bed' : 'infiltration') : out.tank ? 'package plant' : null;
    out.well = { at: at.map(Math.round), toBed: src ? Math.round(d) : null };
    b.item('well_drilled_installed', 1, `a drilled well in the corner of the plot${src ? `, ${mm(d)} m from the ${src}` : ''}`);
    b.item('well_water_test', 1, 'the analysis of the water of the new well before it is used');
    b.message('info', `Own well: a drilled well in the corner of the plot farthest from ${src ? `the ${src} (${mm(d)} m)` : 'the house'}, on the site plan; the pump keeps ${O.pump_kpa} kPa or more at the house. The water is analysed before it is used (SGU Om brunnar); the depth and the yield are known only when it is drilled.`, 'services.well');
    if (out.bed && d < O.well_to_bed_mm) b.message('warning', `Own well: only ${mm(d)} m from the ${src}; the municipality usually asks ${mm(O.well_to_bed_mm)} m or more (the groundwater flows from the bed towards the well when it lies lower) – a package plant or a closed tank, a municipal connection, or a larger plot; ask the municipality.`, 'services.well');
  }
  return out;
}

/**
 * A sand filter bed (markbädd: the water through a bed of sand to a drain and on to a ditch, a phosphorus trap after it)
 * or a package plant (minireningsverk: a tank with its own sludge chamber and chemical phosphorus removal, serviced
 * every year), or a closed tank for the WC water with the rest to a smaller bed, all after HaV 2016:17. Items, the
 * message, and the plant on the plot.
 */
function ownTreatment(h, { kind, m3, area, people, tank, inPlot }) {
  const { b } = h;
  if (kind === 'closedtank') {
    const C = h.rules.services.own.closed_tank;
    b.item('own_sewage_closedtank_installed', 1, `a closed tank of ${C.m3} m³ for the WC water, a septic tank of ${m3} m³ and an infiltration bed of about ${area} m² for the rest, for ${people} people`);
    b.message('info', `Own sewage: a closed tank (sluten tank) of ${C.m3} m³ for the WC water – with a low-flush WC (${C.flush_l} l) it is emptied about ${Math.max(1, Math.round((people * C.flushes_per_day * C.flush_l * 365) / 1000 / C.m3))} times a year – and the BDT water (bath, dishes, washing) through a septic tank of ${m3} m³ to an infiltration bed of about ${area} m², on the site plan. The WC needs its own pipe to the tank; a permit from the municipality (HaV 2016:17), which may ask for this where the ground or the nearness of water allows no more.`, 'services.ownSewage');
  } else if (kind === 'sandfilter') {
    b.item('own_sewage_sandfilter_installed', 1, `a septic tank of ${m3} m³, a sand filter bed of about ${area} m² and a phosphorus trap for ${people} people`);
    b.message('info', `Own sewage: a sand filter bed (markbädd) of about ${area} m² for ${people} people after the septic tank of ${m3} m³, where the ground does not take the water (clay or rock); the treated water runs through a phosphorus trap to a ditch or another recipient the municipality accepts. On the site plan; a permit from the municipality (HaV 2016:17).`, 'services.ownSewage');
  } else {
    b.item('own_sewage_package_installed', 1, `a package plant for ${people} people, with its sludge chamber, dug in and connected`);
    b.message('info', `Own sewage: a package plant (minireningsverk) for ${people} people in place of the septic tank and the bed: it needs electricity, chemicals and a service contract every year, and an outlet to a ditch or a small infiltration the municipality decides. On the site plan; a permit from the municipality (HaV 2016:17).`, 'services.ownSewage');
  }
  if (!inPlot(tank)) b.message('warning', `Own sewage: the ${({ package: 'package plant', closedtank: 'closed tank' })[kind] ?? 'septic tank'} does not fit on the plot where the sewage leaves – choose another side for the sewage, or enter the real plot.`, 'services.ownSewage');
}
