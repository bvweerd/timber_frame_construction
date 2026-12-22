// The insulation at the eaves and the junction details (docs/variants.md, Site-built trusses).
import { cat, rules, project, run } from './shared.mjs';
import { detailDrawings } from '../../app/js/output/details.js';
import { bbox, cut } from '../../app/js/output/project2d.js';

const ALL = ['referenceHouse', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'annex', 'extension', 'bungalowTorsby'];

export const checks = [
  ['the insulation runs out over the wall plates', (fail) => {
    for (const k of ALL) {
      const m = run(project[k](), cat, rules).model, E = m.layout.eavesDetail;
      if (!E) { fail(`${k}: no eaves geometry`); continue; }
      const F = { r: E.across, up: [0, 0, 1], n: E.along }, wool = m.shapes.filter((d) => /^Loose-fill|between the rafters$/.test(d.name)).map((d) => cut(d, F, E.a0 + 900)).filter((p) => p.length);
      if (!wool.length || Math.abs(Math.min(...wool.map((p) => bbox([p])[0])) - E.c0) > 1) fail(`${k}: the insulation does not reach the outside of the framing at the eaves`);
      // nothing of it in the ventilation gap (50 mm under the roof boarding)
      const zMax = (x) => E.H + E.lift + (x - E.c0) * E.tan + (E.hT - E.gap) / E.ca;
      for (const p of wool) for (const [x, z] of p) if (x < E.c0 + 1500 && z > zMax(x) + 2) fail(`${k}: insulation ${Math.round(z - zMax(x))} mm into the ventilation gap`);
      if (!E.sloping && !m.quantities.some?.((q) => q.id === 'wind_deflector') && !m.quantities.wind_deflector && !m.quantities.get?.('wind_deflector')) fail(`${k}: no wind deflectors on the shopping list`);
    }
  }],
  ['construction details of what the house has', (fail) => {
    const need = { twoStorey: ['header', 'landing', 'stairsOpening', 'innerStrip', 'holdDown'], storeyAndHalf: ['header', 'rafterSeat', 'ridgePost', 'stairsOpening'], storeyAndHalfPurlins: ['rafterSeat', 'ridgePost'], crawlHouse: ['header', 'crawlFoot', 'pier'], garage: ['header', 'holdDown'] };
    for (const [k, ids] of Object.entries(need)) {
      const list = detailDrawings(run(project[k](), cat, rules).model);
      for (const id of ids) if (!list.some((d) => d.id === id)) fail(`${k}: no ${id} drawing`);
      for (const d of list) if (/NaN|Infinity|undefined|\{\w+\}/.test(d.svg)) fail(`${k}, ${d.id}: a number or a text that is not filled in`);
    }
    // a garage without a vapour barrier: none drawn
    if (detailDrawings(run(project.garage(), cat, rules).model).some((d) => !d.structure && /vapour barrier/.test(d.svg))) fail('garage: a vapour barrier in the details of a wall that has none');
  }],
  ['the skin of the house is closed at the floor zone and the sill', (fail) => {
    const tie = run(project.storeyAndHalfTie(), cat, rules).model, E = tie.layout.eavesDetail, F = { r: E.across, up: [0, 0, 1], n: E.along };
    const at = tie.shapes.filter((d) => d.role === 'cladding').map((d) => cut(d, F, E.a0 + 900)).filter((p) => p.length).map((p) => bbox([p])).filter((q) => q[0] < E.c0);
    if (Math.max(...at.filter((q) => q[1] < 2600).map((q) => q[3])) < E.H - 60) fail('rafters on the floor: the cladding stops under the floor zone at the eaves');
    const c = run(project.crawlHouse(), cat, rules).model, low = Math.min(...c.shapes.filter((d) => d.role === 'cladding').flatMap((d) => d.bottom.map((p) => p[2])));
    if (low > c.layout.slab.zSill) fail(`crawl space: the cladding ends at ${low}, over the sill at ${c.layout.slab.zSill}`);
  }],
  ['junction details of every heated house', (fail) => {
    for (const k of ALL) {
      const res = run(project[k](), cat, rules), ids = detailDrawings(res.model).map((d) => d.id);
      const need = ['eaves', 'window', ...(res.model.layout.slab?.kind === 'crawl' ? [] : ['foot'])];
      for (const id of need) if (!ids.includes(id)) fail(`${k}: no ${id} detail`);
    }
  }],
];
