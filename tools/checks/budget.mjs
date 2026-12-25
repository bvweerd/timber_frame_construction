// The budget of the whole project (analysis/budget.js, rules/budget.yaml).
import { cat, rules, project, run } from './shared.mjs';
import { brief } from '../../app/js/analysis/brief.js';
import { budget } from '../../app/js/analysis/budget.js';

const near = (a, b) => Math.abs(a - b) < 0.5;

export const checks = [
  ['every post has a group, and an amount only with a source', (fail) => {
    const R = rules.budget, ids = new Set();
    for (const p of [...R.posts, R.turnkey]) {
      if (p !== R.turnkey && (!R.groups[p.group] || ids.has(p.id))) fail(`post ${p.id}: group or id`);
      ids.add(p.id);
      if ((p.amount || p.per_m2 || p.rate || p.percent_of) && !p.source) fail(`post ${p.id}: an amount without a source`);
    }
  }],
  ['the total: shell, suggestions, own amounts, share for the unforeseen', (fail) => {
    const p = project.referenceHouse(), res = run(p, cat, rules), b = brief(res), first = budget(p, b, rules), row = (x, id) => x.rows.find((r) => r.id === id);
    if (first.shell !== res.costs.total) fail('the shell is not the total of the shopping list');
    if (!first.empty || row(first, 'kitchen').state !== 'empty' || row(first, 'groundwork').state !== 'suggested') fail('empty posts or suggestions are not reported');
    p.budget = { posts: { kitchen: { amount: 100000 }, labour: { hours: 10, rate: 500 }, groundwork: { off: true }, permit: { amount: 0 }, plot: { amount: 400000 } }, own: [{ id: 'p1', name: 'Bastu', amount: 50000 }, { id: 'p2', name: '', amount: null }], contingency: 10 };
    const x = budget(p, b, rules), design = row(x, 'design').amount, power = row(x, 'power_connection').amount, trench = row(x, 'trench').amount ?? 0, title = 400000 * 0.015 + 825;
    const base = first.shell + 100000 + 5000 + design + power + trench + 50000 + title;
    if (!near(row(x, 'title').amount, title)) fail(`lagfart ${row(x, 'title').amount}`);
    if (!near(x.total, base * 1.1 + 400000)) fail(`total ${x.total} instead of ${base * 1.1 + 400000}`);
    if (row(x, 'permit').state !== 'own' || row(x, 'groundwork').amount !== null) fail('an amount of 0 or "not needed" is replaced by the suggestion');
  }],
  ['the trench of the pipes in the ground: a suggestion per metre of the routes, none for a garage', (fail) => {
    const p = project.referenceHouse(), res = run(p, cat, rules), b = brief(res), r = budget(p, b, rules).rows.find((x) => x.id === 'trench'), T = res.model.layout.services.frost.trench;
    if (!(b.trench > 5000) || b.trench !== T.length) fail(`trench length ${b.trench}`);
    if (r.state !== 'suggested' || r.amount !== Math.round((1500 * b.trench) / 1e6) * 1000) fail(`trench post ${r.amount}`);
    const g = project.garage(), gb = brief(run(g, cat, rules));
    if (budget(g, gb, rules).rows.find((x) => x.id === 'trench').amount !== null) fail('a garage gets the trench of a villa');
  }],
  ['groundwork follows the ground storey, and a garage gets no suggestions of a villa', (fail) => {
    const sum = (p) => { const b = brief(run(p, cat, rules)); return { b, x: budget(p, b, rules) }; }, two = sum(project.twoStorey()), g = sum(project.garage());
    if (!near(two.b.ground * 2, two.b.area) || !(two.x.rows.find((r) => r.id === 'groundwork').amount < 8500 * two.b.area * 0.6)) fail('groundwork counts the upper storey');
    if (g.x.suggested || g.x.turnkey) fail('suggestions of a villa for a garage');
    for (const make of [project.gardenShed, project.garage, project.extension, project.twoStorey]) { const a = sum(make()).b.area; if (!(a > 5 && a < 300)) fail(`floor area ${a}`); }
  }],
  ['a broken budget from a file does not break the total', (fail) => {
    const p = project.normalise({ ...project.referenceHouse(), budget: { posts: { kitchen: { amount: 'abc' }, heating: { amount: -5 } }, own: 'x', contingency: 1e9 } }), b = budget(p, brief(run(p, cat, rules)), rules);
    if (!Number.isFinite(b.total) || b.percent !== 100) fail(`total ${b.total}, share ${b.percent}`);
  }],
];

checks.push(['the heat source chosen is priced, with the heat loss at the design winter temperature', (fail) => {
  for (const [heating, id] of [[undefined, 'heat_source_exhaust_air_heat_pump'], ['ground_source_heat_pump', 'heat_source_ground_source_heat_pump'], ['district_heating', 'heat_source_district_heating']]) {
    const p = project.referenceHouse(); if (heating) p.site = { ...p.site, heating };
    const m = run(p, cat, rules).model, item = m.items.find((x) => x.id === id), msg = m.messages.find((x) => x.code === 'energy.design');
    if (!item || item.count !== 1 || !(item.priceEach > 0)) fail(`${heating}: ${id} not on the list`);
    if (m.items.filter((x) => /^heat_source_/.test(x.id)).length !== 1) fail(`${heating}: more than one heat source`);
    const kw = Number(/about ([\d.]+) kW/.exec(msg?.text ?? '')?.[1]); if (!(kw > 2 && kw < 15)) fail(`${heating}: heat loss ${kw} kW`);
  }
}]);
