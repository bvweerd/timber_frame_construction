// The generators in order: project → layout → foundation → walls → rafters → eaves blocks → roofing → cladding → units → summary.
// Each step adds its parts to the builder and returns what the next steps need; the context `c` is not changed
// afterwards. docs/architecture.md.
import { addFixings } from './fixings.js';
import { Builder } from '../core/builder.js';
import { layout } from './layout.js';
import { foundation } from './foundation.js';
import { walls } from './walls.js';
import { rafters, eavesBlocks, roofing } from './roof.js';
import { cladding } from './cladding.js';
import { shedWind } from './shedwind.js';
import { units, summary } from './summary.js';
import { generateHouse } from './house/index.js';
import { generateCarport } from './carport/index.js';

/** Plan extent [x0, y0, x1, y1] of everything above the top of the walls (the roof with its overhangs). */
function roofOutline(b, zTop) {
  const pts = [...b.parts, ...b.shapes].filter((d) => Math.min(...d.bottom.map((p) => p[2]), ...d.top.map((p) => p[2])) > zTop - 5).flatMap((d) => [...d.bottom, ...d.top]);
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * @param {import('../core/project.js').Project} project
 * @param {import('../core/catalog.js').Catalog} cat
 * @param {{ framing: any, buildingTypes: any, structure: any }} rules
 * @returns {any} the builder with the results (types.d.ts Model once it is frozen)
 */
export function generate(project, cat, rules) {
  const b = /** @type {any} */ (new Builder(cat, { groups: ['structural', 'treated', 'decking', 'boards', 'battens', 'glulam'], fastenerMaterial: project.settings.fastenerMaterial }));
  if (project.kind === 'house' || project.kind === 'carport') {
    try {
      const r = /** @type {any} */ ((project.kind === 'house' ? generateHouse : generateCarport)(project, rules, b));
      b.members = r.members; b.loads = r.loads; b.layout = r.layout;
    } catch (e) {
      b.message('error', `The building could not be generated: ${e.message}`, 'generate.exception');
      b.exception = e;
    }
    return b;
  }
  try {
    const c = layout(project, rules, b);
    Object.assign(c, foundation(c));
    Object.assign(c, walls(c));
    Object.assign(c, rafters(c));
    eavesBlocks(c);
    Object.assign(c, roofing(c));
    cladding(c);
    shedWind(c);
    units(c);
    summary(c);
    addFixings(b, rules.framing);
    b.members = c.members;              // per wall: members in local coordinates (wall drawing)
    b.gableMembers = c.gableMembers;
    b.loads = c.loads;                  // snow, dead load, service and safety class (structure tab)
    b.layout = {
      length: c.L, depth: c.D, zF: c.zF, zTop: c.zTop, zRidge: c.zRidge, frames: c.frames, openings: c.openings,
      // per wall its plane: origin on the outside of the framing, u along the wall, v inwards (floor plan)
      wallAxes: Object.fromEntries(Object.entries(c.axes).map(([k, a]) => [k, { o: a.p(0, 0, c.zF), u: a.d(1, 0, 0), v: a.d(0, 1, 0) }])),
      groundZ: 0,                       // the piers stand on the ground at z = 0 (rules framing floor.height_above_ground_mm)
      wallDepth: c.ws, cladding: c.tP, roofOutline: roofOutline(b, c.zTop),
    };
  } catch (e) {
    b.message('error', `The building could not be generated: ${e.message}`, 'generate.exception');
    b.exception = e;
  }
  return b;
}
