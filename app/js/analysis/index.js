// The pipeline: project → generators → checks → lists → costs. Runs without the DOM (Node tools, the app).
import { generate } from '../generate/index.js';
import { check } from './checks.js';
import { carbon } from './carbon.js';
import { floorArea } from './brief.js';
import { partsList, cuttingPlan, shoppingList, costs } from './lists.js';
import { freezeModel } from '../core/model.js';
import { bounds } from '../core/geometry.js';

/**
 * @param {import('../core/project.js').Project} project
 * @param {import('../core/catalog.js').Catalog} cat
 * @param {import('../types').Rules} rules
 */
export function run(project, cat, rules) {
  const built = generate(project, cat, rules);
  for (const m of check(built)) built.message(/** @type {any} */ (m.type), m.text, m.code);
  const parts = partsList(built.parts);
  const cutting = cuttingPlan(parts, cat);
  for (const s of cutting.sections) for (const p of s.boards) if (p.tooLong) built.message('error', `A ${s.section} piece does not fit in any stock length.`, 'material.cutLength');
  const shopping = shoppingList(built.fixings, built.items, cat, built.quantities);
  const cost = costs({ cutting, shopping });
  const model = freezeModel(built);
  const weight = model.parts.filter((d) => !d.of).reduce((s, d) => s + (d.t * d.w * d.length * 1e-9) * cat.density(d.group), 0) + model.shapes.reduce((s, d) => s + (d.kg ?? 0), 0);
  const res = { project, model, parts, cutting, shopping };
  // the whole need, before anything the user has in stock is taken off the lists: that was made too
  const co2 = rules.carbon ? carbon(res, rules.carbon, cat, floorArea(res)) : null;
  return { ...res, costs: cost, carbon: co2, weight, bounds: bounds([...model.parts, ...model.shapes]) };
}
