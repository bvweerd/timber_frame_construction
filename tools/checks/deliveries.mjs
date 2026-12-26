// The shopping list per building stage (analysis/deliveries.js): nothing lost, nothing double, everything with a stage.
import { cat, rules, project, run } from './shared.mjs';
import { deliveries } from '../../app/js/analysis/deliveries.js';

export const checks = [
  ['the deliveries per stage are the whole shopping list', (fail) => {
    for (const key of ['twoStorey', 'crawlHouse', 'storeyAndHalfAttic', 'hipHouse', 'garage']) {
      const res = run(project[key](), cat, rules), D = deliveries(res, rules.deliveries, cat), sum = D.stages.reduce((a, s) => a + s.price, 0);
      if (Math.abs(sum - res.costs.total) > 0.001 * res.costs.total + 5) fail(`${key}: ${Math.round(sum)} kr in the stages, ${res.costs.total} kr in the list`);
      const boards = D.stages.flatMap((s) => s.timber).reduce((a, x) => a + x.count, 0), all = res.cutting.sections.reduce((a, s) => a + s.boards.length, 0);
      if (boards !== all) fail(`${key}: ${boards} of ${all} boards`);
      for (const s of D.stages) for (const l of s.goods) if (l.unplaced) fail(`${key}: no stage for ${l.id} (rules/deliveries.yaml)`);
      if (!D.walls.length || D.walls.some((w) => w.kg > 1500)) fail(`${key}: weights ${JSON.stringify(D.walls)}`);
    }
  }],
  ['every material, item and unit of the catalogue has a stage', (fail) => {
    const M = cat.materials, F = cat.fasteners, ids = [...Object.keys(M.materials ?? {}), ...Object.keys(M.units ?? {}), ...Object.keys(F.items ?? {}), ...Object.keys(F.units ?? {})];
    if (ids.length < 100) fail(`only ${ids.length} ids found`);
    const goods = rules.deliveries.stages.filter((s) => s.goods).map((s) => new RegExp(s.goods)), none = ids.filter((id) => !goods.some((g) => g.test(id)));
    if (none.length) fail(none.join(' '));
  }],
];
