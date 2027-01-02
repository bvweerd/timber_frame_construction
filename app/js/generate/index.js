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
import { percentOf } from '../core/rounding.js';

const WIND_KIND = /^(racking|anchor|joint)$/;
/** The errors OSB on the outer walls can take away. */
const WIND = /^strength\.(racking|stud|holdDown|anchor|diaphragm)$/;

/** Plan extent [x0, y0, x1, y1] of everything above the top of the walls (the roof with its overhangs). */
function roofOutline(b, zTop) {
  const pts = [...b.parts, ...b.shapes].filter((d) => Math.min(...d.bottom.map((p) => p[2]), ...d.top.map((p) => p[2])) > zTop - 5).flatMap((d) => [...d.bottom, ...d.top]);
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A house or a carport in a builder; what cannot be generated is an error of the model. @param {any} make @param {any} project @param {any} rules @param {any} b */
function built(make, project, rules, b) {
  try {
    const r = make(project, rules, b);
    b.members = r.members; b.loads = r.loads; b.layout = r.layout;
  } catch (e) {
    b.message('error', `The building could not be generated: ${e.message}`, 'generate.exception');
    b.exception = e;
  }
  return b;
}

/**
 * The house as the project has it, and where the wind asks more than its walls hold while nobody chose their bracing
 * (`building.sheathing` empty: automatic), the same house with OSB on the studs of the outer walls, if that takes errors away.
 * The project is not changed; layout.sheathing says what was built. @param {any} project @param {any} rules @param {() => any} fresh a new builder
 */
function bracedHouse(project, rules, fresh) {
  const b = built(generateHouse, project, rules, fresh()), errors = (/** @type {any} */ m) => m.messages.filter((/** @type {any} */ x) => x.type === 'error');
  const wind = errors(b).filter((/** @type {any} */ x) => WIND.test(x.code));
  if (!wind.length || !project.heated || project.building.sheathing) return b;
  const o = built(generateHouse, { ...project, building: { ...project.building, sheathing: 'osb' } }, rules, fresh());
  if (o.exception || errors(o).length >= errors(b).length) return b;
  const worst = Math.max(...b.strength.filter((/** @type {any} */ x) => WIND_KIND.test(x.kind) && !x.ok).map((/** @type {any} */ x) => x.utilisation));
  o.layout.sheathing = 'osb';
  o.message('info', `Bracing of the exterior walls, chosen automatically: OSB 11 mm on the inside of the studs. With the wind barrier board alone the wind here reaches ${percentOf(worst)} % of what the walls hold. Choose the bracing in the settings of the house to decide it yourself.`, 'choice.sheathing');
  return o;
}

/**
 * @param {import('../core/project.js').Project} project
 * @param {import('../core/catalog.js').Catalog} cat
 * @param {{ framing: any, buildingTypes: any, structure: any }} rules
 * @returns {any} the builder with the results (types.d.ts Model once it is frozen)
 */
export function generate(project, cat, rules) {
  const fresh = () => /** @type {any} */ (new Builder(cat, { groups: ['structural', 'treated', 'decking', 'boards', 'battens', 'glulam'], fastenerMaterial: project.settings.fastenerMaterial }));
  if (project.kind === 'house') return bracedHouse(project, rules, fresh);
  if (project.kind === 'carport') return built(generateCarport, project, rules, fresh());
  const b = fresh();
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
