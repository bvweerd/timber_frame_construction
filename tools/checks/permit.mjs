// The building permit set: the A sheets of every house template, the furnishing they show, what is still to fill in,
// the document with the checklists, and the building types of old projects.
import { cat, rules, project, run } from './shared.mjs';
import { drawingSet } from '../../app/js/output/sheets.js';
import { permitMissing } from '../../app/js/output/permitset.js';
import { permitAreas, permitDocument } from '../../app/js/output/permitdoc.js';
import { plotOf } from '../../app/js/core/plot.js';
import { boundaryDistances } from '../../app/js/output/permitsite.js';
import { heights } from '../../app/js/output/permitviews.js';

const HOUSES = ['referenceHouse', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'bungalowTorsby'];
const count = (svg, name) => svg.split(`<title>${name}`).length - 1;
const filled = (p) => {
  Object.assign(p.site, { property: 'Exempel 1:23', builder: 'N.N.', floorLevel: 131.2, colours: { facade: 'röd', roof: 'svart', trim: 'vit' },
    plot: { width: 30000, depth: 40000, x: 0, y: -2000, levels: { sw: 130.6, se: 130.9, ne: 131.4, nw: 131.1 } } });
  return p;
};

export const checks = HOUSES.map((name) => [`the permit set of ${name}`, (fail) => {
  const p = project[name](), res = run(p, cat, rules), L = res.model.layout, set = drawingSet(res, rules, (x) => x, { date: '2026-01-01', only: 'A' });
  for (const id of ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', ...(L.storeys?.length > 1 ? ['A-01-2'] : [])]) if (!set.some((s) => s.id === id)) fail(`permit: ${name} has no sheet ${id}`);
  if (set.some((s) => !/^A-/.test(s.id))) fail(`permit: ${name}: a sheet that is not for the permit`);
  if (set.some((s) => !s.svg.includes('Draft building permit document') || /undefined|NaN/.test(s.svg))) fail(`permit: ${name}: not marked as a draft, or an empty value on a sheet`);
  // the furnishing shown: every bedroom a bed and a wardrobe, every bathroom complete, one double bed in the house
  const plans = set.filter((s) => /^A-01/.test(s.id)).map((s) => s.svg).join(''), rooms = (L.storeys ?? []).flatMap((st) => st.rooms ?? []);
  const beds = rooms.filter((r) => r.type === 'bedroom').length, baths = rooms.filter((r) => r.type === 'bathroom').length, two = plans.split('data-mark="bed2"').length - 1;
  if (count(plans, 'bed') < beds || count(plans, 'wardrobe') < beds) fail(`permit: ${name}: ${beds} bedrooms, ${count(plans, 'bed')} beds and ${count(plans, 'wardrobe')} wardrobes on the plan`);
  if (!/data-mark="table"/.test(plans)) fail(`permit: ${name}: no dining table on the plan`);
  for (const k of ['shower', 'wc', 'basin']) if (count(plans, k) < baths) fail(`permit: ${name}: ${baths} bathrooms, ${count(plans, k)} × ${k}`);
  if (!two) fail(`permit: ${name}: no room with a double bed that is free on both sides`);
  const A = permitAreas(L);
  for (const st of A.storeys) { const net = st.rooms.reduce((s, r) => s + r.m2, 0); if (!(net > 0.4 * st.bta && net < st.bta)) fail(`permit: ${name}: ${net.toFixed(1)} m² of rooms in ${st.bta.toFixed(1)} m² of storey ${st.k + 1}`); }
}]).concat([
  ['the data only the user knows', (fail) => {
    const p = filled(project.bungalowTorsby()), res = run(p, cat, rules);
    if (permitMissing(project.bungalowTorsby()).length !== 6 || permitMissing(p).length) fail('permit: the list of missing data is wrong');
    if (!drawingSet(res, rules, (x) => x, { only: 'A' }).every((s) => s.svg.includes('Building permit document (bygglovshandling)') && s.svg.includes('Exempel 1:23'))) fail('permit: a filled-in project is not a permit document');
    const d = Object.fromEntries(boundaryDistances(res.model.layout, res.project).map((x) => [x.side, x.d]));
    if (Math.abs(d.top - d.bottom + 4000) > 1 || Math.abs(d.left - d.right) > 1) fail(`permit: the distances do not follow the place on the plot (${JSON.stringify(d)})`);
    const doc = permitDocument(res, rules);
    if (/undefined|NaN|\[object/.test(doc) || !/kontrollplan/i.test(doc) || !doc.includes('Exempel 1:23')) fail('permit: the permit document lacks a part');
    p.name = '<b>x</b>'; p.site.builder = '<img src=x>';
    const r2 = run(p, cat, rules), all = permitDocument(r2, rules) + drawingSet(r2, rules, (x) => x, { only: 'A' }).map((s) => s.svg).join('');
    if (/<img|<b>x/.test(all)) fail('permit: a text of the user goes into the page unescaped');
  }],
  ['the building height from the mean ground level (PBF 1 kap. 3 §)', (fail) => {
    // far from the road: the new ground, graded level against the house
    const p = filled(project.referenceHouse()), H0 = heights(run(p, cat, rules).model, p, rules.permit.heights);
    if (H0.ground.from !== 'house' || Math.abs(H0.ground.z - run(p, cat, rules).model.layout.groundZ) > 1) fail(`permit: far from the road the heights count from ${JSON.stringify(H0.ground)}`);
    // nearer than 6 m to the road: the mean level of the road along the plot; the plot slopes 0.6 m up from south to north
    p.site.plot = { ...p.site.plot, width: 16000, depth: 20000, y: 0 };
    for (const [road, sign] of [['bottom', 1], ['top', -1]]) {
      p.site.road = road;
      const res = run(p, cat, rules), H = heights(res.model, p, rules.permit.heights), svg = drawingSet(res, rules, (x) => x, { only: 'A' }).find((x) => x.id === 'A-03').svg;
      if (H.ground.from !== 'road' || sign * (H.building - H0.building) < 100) fail(`permit: ${road} road at ${H.ground.d} mm: building height ${H.building.toFixed(0)} against ${H0.building.toFixed(0)} (${JSON.stringify(H.ground)})`);
      if (!svg.includes('mean level of the road')) fail(`permit: the section does not say the heights count from the road (${road})`);
      if (!permitDocument(res, rules).includes('the mean level of the road beside the plot')) fail('permit: the document does not say where the heights count from');
    }
    delete p.site.plot.levels;
    const G = heights(run(p, cat, rules).model, p, rules.permit.heights).ground;
    if (!G.unknown || G.from !== 'house') fail(`permit: near the road without the plot levels: ${JSON.stringify(G)}`);
  }],
  ['the plot by its boundary points: turned with north, the Swedish order, levels, distances', (fail) => {
    // the rectangle of filled() as points on a map, the house 2 m under its middle: the same distances and heights
    const rect = filled(project.referenceHouse()), byPoints = filled(project.referenceHouse()), E = 674000, N = 6580000;
    byPoints.site.plot = { points: `${N - 20},0 ${E - 15} 130.6\n${N - 20} ${E + 15} 130.9\n${N + 20} ${E + 15} 131.4\n${N + 20} ${E - 15} 131.1`, house: `${N - 2} ${E}` };
    const D = (p) => boundaryDistances(run(p, cat, rules).model.layout, p).map((x) => Math.round(x.d)).sort((x, y) => x - y).join(), at = (p) => heights(run(p, cat, rules).model, p, rules.permit.heights).building;
    if (D(rect) !== D(byPoints).replace(/-/g, '')) fail(`the distances by points ${D(byPoints)}, of the rectangle ${D(rect)}`);
    for (const p of [rect, byPoints]) p.site.road = 'bottom';
    if (Math.abs(at(rect) - at(byPoints)) > 1) fail(`the building height by points ${at(byPoints)}, of the rectangle ${at(rect)}`);
    // north to the right of the plan: the plot turns a quarter, east lies at the bottom
    const Q = plotOf([[-1, -1], [1, 1]], { site: { north: 90, plot: { points: '0 0\n30 0\n30 40\n0 40', house: '10 5' } }, building: {} });
    if ([Q.x0 + 5000, Q.x1 - 35000, Q.y0 + 20000, Q.y1 - 10000].some((x) => Math.abs(x) > 1)) fail(`north to the right: ${[Q.x0, Q.y0, Q.x1, Q.y1].map(Math.round)}`);
    // drawn, and what is wrong said
    const say = (points) => { const p = filled(project.referenceHouse()); p.site.plot = { points }; return run(p, cat, rules); };
    const skew = say('0 0 10\n40 5 11\n35 45 12\n5 38 11'), svg = drawingSet(skew, rules, (x) => x, { only: 'A' }).map((x) => x.svg).join('');
    if (/NaN|undefined/.test(svg) || !svg.includes('Plot from its boundary points') || permitMissing(skew.project).length) fail('a plot by its points is not drawn, or still asked for');
    for (const [points, re] of [['0 0\n30 0', /fewer than three/], ['0 0\n30 40\n30 0\n0 40', /cross each other/], ['0 0\n8 0\n8 8\n0 8', /does not stand on the plot/]]) if (!say(points).model.messages.some((m) => m.code === 'site.plot' && re.test(m.text))) fail(`not reported: ${re}`);
  }],
  ['the building types that no longer exist', (fail) => {
    for (const [old, type] of [['friggebod', 'complement'], ['attefall', 'complement'], ['attefall_extension', 'extension']]) {
      const p = project.annex(); p.settings.buildingType = old;
      const got = project.normalise(p).settings.buildingType;
      if (!rules.buildingTypes[got]) fail(`permit: the old type ${old} becomes ${got}, which does not exist (${type} expected)`);
    }
  }],
]);
