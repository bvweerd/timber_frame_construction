// The insulation at the eaves and the junction details (docs/variants.md, The eaves of every truss roof, Details).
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
  ['junction details of every heated house', (fail) => {
    for (const k of ALL) {
      const res = run(project[k](), cat, rules), ids = detailDrawings(res.model).map((d) => d.id);
      const need = ['eaves', 'window', ...(res.model.layout.slab?.kind === 'crawl' ? [] : ['foot'])];
      for (const id of need) if (!ids.includes(id)) fail(`${k}: no ${id} detail`);
    }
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
