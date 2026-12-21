// The pipeline: project → generators → checks → lists → costs. Runs without the DOM (Node tools, the app).
import { generate } from '../generate/index.js';
import { check } from './checks.js';
import { partsList, cuttingPlan, shoppingList, costs } from './lists.js';
import { bounds } from '../core/geometry.js';

/**
 * @param {import('../core/project.js').Project} project
 * @param {import('../core/catalog.js').Catalog} cat
 * @param {{ framing: any, buildingTypes: any }} rules
 */
export function run(project, cat, rules) {
  const model = generate(project, cat, rules);
  for (const m of check(model)) model.message(/** @type {any} */ (m.type), m.text, m.code);
  const parts = partsList(model.parts);
  const cutting = cuttingPlan(parts, cat);
  for (const s of cutting.sections) for (const p of s.boards) if (p.tooLong) model.message('error', `A ${s.section} piece does not fit in any stock length.`, 'material.cutLength');
  const shopping = shoppingList(model.fixings, model.items, cat, model.quantities);
  const cost = costs({ cutting, shopping });
  const weight = model.parts.filter((d) => !d.of).reduce((s, d) => s + (d.t * d.w * d.length * 1e-9) * cat.density(d.group), 0) + model.shapes.reduce((s, d) => s + (d.kg ?? 0), 0);
  return { project, model, parts, cutting, shopping, costs: cost, weight, bounds: bounds([...model.parts, ...model.shapes]) };
}
