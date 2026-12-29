// The details that belong to a building (docs/roofs.md, docs/open-work.md): each junction the house has is drawn, by the ids
// of output/details.js, in every template and the variants of tools/lib.mjs; nothing in them is left unfilled.
import { cat, rules, project, run } from './shared.mjs';
import { monoRafterHouse } from '../lib.mjs';
import { detailDrawings } from '../../app/js/output/details.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { project as view, bbox } from '../../app/js/output/project2d.js';

const windowHouse = () => { const p = project.storeyAndHalfTie(); p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700 }); return p; };
const sheetHip = () => { const p = project.hipHouse(); p.building.roof.covering = 'sheet_metal'; return p; };
const leanWarm = () => { const p = project.setbackHouse(); p.building.roof.leanWarm = true; return p; };
const warmLoft = () => { const p = project.bungalowTorsby(); p.building.roof.loft = { ...p.building.roof.loft, kind: 'warm' }; return p; };
/** What each building must have besides the foot, the eaves, the window and the outer corner. */
const NEED = [
  ['reference house', project.referenceHouse, ['gable', 'wallTee', 'holdDown']], ['L with hips', project.lHouse, ['valley', 'hip', 'wallTee']], ['L with gables', project.lGableHouse, ['valley', 'verge']],
  ['hip roof', project.hipHouse, ['hip']], ['hip roof in sheet metal', sheetHip, ['hip']], ['mono-pitch roof', project.monoHouse, ['verge']], ['mono-pitch roof on rafters', monoRafterHouse, ['verge', 'knee']],
  ['smaller upper storey', project.setbackHouse, ['leanUpper', 'gable', 'storeyJunction']], ['smaller upper storey, warm lean-to', leanWarm, ['leanUpper']], ['overhang', project.overhangHouse, ['overhang', 'storeyJunction']],
  ['storey and a half', project.storeyAndHalf, ['verge']], ['storey and a half, purlins', project.storeyAndHalfPurlins, ['verge']], ['storey and a half, tie roof with a roof window', windowHouse, ['verge', 'roofWindow']],
  ['insulated storage attic', warmLoft, ['verge']], ['attic trusses', project.storeyAndHalfAttic, ['verge']], ['garage', project.garage, ['verge', 'ridge', 'holdDown']], ['crawl space', project.crawlHouse, ['holdDownCrawl', 'crawlFoot']],
];

export const checks = [
  ['every junction a building has is drawn as a detail', (fail) => {
    for (const [name, make, ids] of NEED) {
      const m = run(make(), cat, rules).model, list = detailDrawings(m);
      for (const id of ['eaves', 'window', 'corner', ...ids]) if (!list.some((d) => d.id === id)) fail(`${name}: no ${id} detail`);
      if (list.some((d) => d.id === 'gable') && list.some((d) => d.id === 'verge')) fail(`${name}: the gable drawn twice`);
      for (const d of list) if (/NaN|Infinity|undefined|null|\{\w+\}/.test(d.svg)) fail(`${name}, ${d.id}: a number or a text that is not filled in`);
    }
  }],
  ['the exterior wall at the intermediate floor is one with a wall on it, not one under a lean-to roof', (fail) => {
    const m = run(project.setbackHouse(), cat, rules).model, all = detailDrawings(m).find((d) => d.id === 'storeyJunction')?.svg, bare = detailDrawings({ ...m, shapes: m.shapes.filter((d) => d.role !== 'roofCovering') }).find((d) => d.id === 'storeyJunction')?.svg;
    if (!all || all !== bare) fail('the roof runs through the junction');
  }],
  ['the shed has its detail sheets', (fail) => {
    const res = run(project.gardenShed(), cat, rules), ids = detailDrawings(res.model).map((d) => d.id);
    for (const id of ['shedEaves', 'shedFoot', 'shedVerge', 'shedCorner']) if (!ids.includes(id)) fail(`no ${id} detail`);
    if (!drawingSet(res, rules).some((s) => s.id === 'D-02')) fail('sheet D-02 missing');
    if (detailDrawings(res.model).some((d) => /NaN|Infinity|undefined/.test(d.svg))) fail('a number that is not filled in');
  }],
  ['the gable is clad over the end rafter up to the råspont', (fail) => {
    for (const make of [project.storeyAndHalf, project.storeyAndHalfTie, project.storeyAndHalfAttic, monoRafterHouse, project.referenceHouse]) {
      const p = make(), m = run(p, cat, rules).model, E = m.layout.eavesDetail, F = { r: E.across, up: [0, 0, 1], n: E.along }, c = E.c0 + 1500;
      // straight over a place 1.5 m in from the eaves wall: the highest cladding of the gable against the underside of the boarding
      const top = (list) => Math.max(...list.map((d) => view(d, F).poly).filter((q) => q.length && bbox([q])[0] < c && bbox([q])[2] > c).flatMap((q) => q.flatMap((a, i) => { const b = q[(i + 1) % q.length]; return (a[0] - c) * (b[0] - c) <= 0 && a[0] !== b[0] ? [a[1] + ((c - a[0]) / (b[0] - a[0])) * (b[1] - a[1])] : []; })));
      // the boarding of the main roof runs out over the gable; that of a dormer does not
      const over = (d) => [...d.bottom, ...d.top].some((q) => q[0] * E.along[0] + q[1] * E.along[1] < E.a0);
      const zR = top(m.shapes.filter((d) => d.role === 'roofBoarding' && over(d))) - 23 / E.ca, zC = top(m.shapes.filter((d) => d.role === 'cladding' && Math.abs(d.n[0] * E.along[0] + d.n[1] * E.along[1]) > 0.9 && Math.abs(view(d, F).mid - E.a0) < 80));
      if (Math.abs(zR - zC) > 6) fail(`${p.name}: the cladding of the gable ends ${Math.round(zR - zC)} mm under the råspont`);
    }
  }],
  ['the wool of an insulated storage attic runs out to the studs of its gables', (fail) => {
    const m = run(warmLoft(), cat, rules).model, E = m.layout.eavesDetail, F = { r: E.along, up: [0, 0, 1], n: E.across };
    const ext = (re) => { const v = m.shapes.filter((d) => re.test(d.name)).flatMap((d) => [...d.bottom, ...d.top].map((p) => p[0] * F.r[0] + p[1] * F.r[1])); return [Math.min(...v) - E.a0, E.a1 - Math.max(...v)]; };
    for (const [re, max] of [[/^Mineral wool \d+ between the rafters/, 95], [/^Cross battens .* with mineral wool/, 95], [/^Sloping ceiling of the storage attic/, 95 + E.attic.D2 + 13]]) for (const d of ext(re)) if (Math.abs(d - max) > 1) fail(`${re.source}: ${Math.round(d)} mm from the outside of the gable studs, not ${max}`);
  }],
  ['a roof window lies square over the opening between its headers', (fail) => {
    const m = run(windowHouse(), cat, rules).model, w = m.shapes.find((d) => d.name.startsWith('Roof window')), E = m.layout.eavesDetail, F = { r: E.across, up: [0, 0, 1], n: E.along }, heads = m.parts.filter((d) => d.element?.startsWith('roof/roofwindow/')).map((d) => bbox([view(d, F).poly])).sort((a, b) => a[0] - b[0]);
    // along the slope, where the plumb faces of the headers meet the upper side of the rafters: the same gap under and over the window
    const up = (c, z) => c * E.ca + z * E.tan * E.ca, zTop = (c) => heads[0][1] + (c - heads[0][2]) * E.tan + (heads[0][3] - heads[0][1]) / E.ca;
    const v = view(w, F).poly.map(([c, z]) => up(c, z)), gaps = [Math.min(...v) - up(heads[0][2], zTop(heads[0][2])), up(heads[1][0], zTop(heads[1][0])) - Math.max(...v)];
    for (const g of gaps) if (g < 20 || g > 60) fail(`gaps of ${gaps.map(Math.round).join(' and ')} mm between the frame and its headers`);
  }],
];
