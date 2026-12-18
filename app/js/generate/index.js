// The generators in order: project → layout → foundation → walls → rafters → roofing → cladding → units → summary.
// Each step adds its parts to the builder and returns what the next steps need; the context `c` is not changed
// afterwards. docs/architecture.md.
import { Builder } from '../core/builder.js';
import { layout } from './layout.js';
import { foundation } from './foundation.js';
import { walls } from './walls.js';
import { rafters, roofing } from './roof.js';
import { cladding } from './cladding.js';
import { units, summary } from './summary.js';

/**
 * @param {import('../core/project.js').Project} project
 * @param {import('../core/catalog.js').Catalog} cat
 * @param {{ framing: any, buildingTypes: any, structure: any }} rules
 * @returns {Builder}
 */
export function generate(project, cat, rules) {
  const b = new Builder(cat, { groups: ['structural', 'treated', 'decking', 'boards', 'battens', 'glulam'], fastenerMaterial: project.settings.fastenerMaterial });
  try {
    const c = layout(project, rules, b);
    Object.assign(c, foundation(c));
    Object.assign(c, walls(c));
    Object.assign(c, rafters(c));
    Object.assign(c, roofing(c));
    cladding(c);
    units(c);
    summary(c);
    b.members = c.members;              // per wall: members in local coordinates (wall drawing)
    b.gableMembers = c.gableMembers;
    b.loads = c.loads;                  // snow, dead load, service and safety class (structure tab)
    b.layout = { length: c.L, depth: c.D, zF: c.zF, zTop: c.zTop, zRidge: c.zRidge, frames: c.frames, openings: c.openings };
  } catch (e) {
    b.message('error', `The building could not be generated: ${e.message}`, 'generate.exception');
    b.exception = e;
  }
  return b;
}
