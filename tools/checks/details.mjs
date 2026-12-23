// The insulation at the eaves and the junction details (docs/variants.md, Site-built trusses).
import { sizeHeader } from '../../app/js/structure/members.js';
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
    const need = { storeyAndHalfTie: ['heel'], twoStorey: ['storeyJunction', 'header', 'landing', 'stairsOpening', 'innerStrip', 'holdDown'], storeyAndHalf: ['storeyJunction', 'header', 'rafterSeat', 'ridgePost', 'stairsOpening'], storeyAndHalfPurlins: ['rafterSeat', 'ridgePost'], crawlHouse: ['header', 'crawlFoot', 'pier'], garage: ['header', 'holdDown'] };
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
      const need = ['eaves', 'window', 'ridge', ...(res.model.layout.slab?.kind === 'crawl' ? [] : ['foot']), 'doorSill'];
      for (const id of need) if (!ids.includes(id)) fail(`${k}: no ${id} detail`);
    }
  }],
  ['a header in an insulated outer wall is a sandwich', (fail) => {
    const p = project.referenceHouse(), m = run(p, cat, rules).model, x = m.layout.openings.south.find((o) => o.id === 'w1').header;
    const planks = m.members.get('south').filter((q) => q.role === 'header' && q.u0 < 2000 && q.u1 > 2000).map((q) => [q.v0, q.v1]).sort((a, b) => a[0] - b[0]);
    if (JSON.stringify(planks) !== '[[0,45],[150,195]]') fail(`planks at ${JSON.stringify(planks)}, not flush with both faces of the 195 frame`);
    // by hand: one plank carries 67 % of the load, M = 0.67 q L² / 8, W = 45 h² / 6
    // (an even load; the trusses that land on it one by one are in calc-check.mjs)
    const S = rules.structure, one = sizeHeader({ S, cat, choice: x.section, opening: 1200, wallDepth: 195, ts: 45, insulated: true, load: { g: 0.5, q: 1.5, width: 4000 }, snow: { psi2: 0.1 }, serviceClass: 1 });
    if (!one.sandwich || one.plies !== 2) fail('sizeHeader: no sandwich of 1 + 1');
    const c = one.result.checks.find((q) => q.check.startsWith('bending (medium')), hand = (0.67 * one.load.uls * one.L ** 2) / 8 / ((45 * one.depth ** 2) / 6);
    if (Math.abs(c.value - hand) > 1e-6) fail(`bending ${c.value}, by hand ${hand}`);
    if (!(m.quantities.get('mineral_wool_120')?.amount > 1)) fail('no wool for between the planks on the list');
    // planks together on request, and in an unheated or an interior wall
    p.building.headers = 'packed';
    if (Object.values(run(p, cat, rules).model.layout.openings).flat().some((o) => o.header?.sandwich)) fail('packed: still a sandwich');
    for (const k of ['garage', 'bungalowTorsby']) for (const o of Object.values(run(project[k](), cat, rules).model.layout.openings).flat()) if (o.header?.sandwich && (k === 'garage' || !o.exterior)) fail(`${k} ${o.id}: a sandwich in a wall without insulation`);
  }],
  ['a header stands tight under the top plate', (fail) => {
    // in every flat wall: no loose space between a calculated header and the top plate, jack studs up to the header,
    // and a head on the flat that closes the opening
    for (const k of [...ALL, 'garage']) {
      const m = run(project[k](), cat, rules).model;
      for (const [w, list] of m.members) {
        for (const x of list.filter((q) => q.role === 'header')) {
          const plates = list.filter((q) => q.role === 'topPlate' && q.u0 < x.u1 && q.u1 > x.u0);
          if (plates.some((q) => q.poly)) continue;                         // a sloping top plate: cripple studs up to it
          if (!plates.some((q) => Math.abs(q.z0 - x.z1) < 1)) fail(`${k}: wall ${w}: a header ends ${Math.round(Math.min(...plates.map((q) => q.z0)) - x.z1)} mm under the top plate`);
          if (list.filter((q) => q.role === 'jackStud' && Math.abs(q.z1 - x.z0) < 1 && q.u0 >= x.u0 - 1 && q.u1 <= x.u1 + 1).length < 2) fail(`${k}: wall ${w}: a header without a jack stud under each end`);
          const o = m.layout.openings[w]?.find((q) => !q.gable && q.u0 > x.u0 && q.u1 < x.u1);
          const base = Math.min(...list.map((q) => q.z0));
          if (o && !list.some((q) => ['head', 'headCloser', 'header'].includes(q.role) && Math.abs(q.z0 - base - o.z1) < 4 && q.u0 < o.u0 + 1 && q.u1 > o.u1 - 1)) fail(`${k}: wall ${w}: nothing closes the head of opening ${o.id}`);
        }
      }
    }
  }],
];
