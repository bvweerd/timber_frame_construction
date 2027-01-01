// The settings of a carport as they come from a file or the form: every number finite and within its limits, whole where it counts
// something, every choice one that the rules know. A fault is an error that names the setting; it never becomes another value.
import { CARPORT_LIMITS as L, SITE_LIMITS } from '../../core/project.js';

const shown = (x) => (x === undefined ? 'missing' : JSON.stringify(x)?.slice(0, 40) ?? String(x));

/** What is wrong with the settings. @param {any} project @param {any} rules @returns {string[]} */
export function inputFaults(project, rules) {
  const B = project.building ?? {}, R = B.roof ?? {}, F = B.foundation ?? {}, site = project.site ?? {}, S = rules.structure, counts = rules.framing.carport.post_counts, out = [];
  /** @param {string} label @param {any} x @param {{ min: number, max: number }} o @param {{ whole?: boolean, empty?: boolean }} [how] */
  const number = (label, x, { min, max }, { whole = false, empty = false } = {}) => {
    if (empty && (x == null || x === '')) return;
    if (typeof x !== 'number' || !(x >= min && x <= max) || (whole && !Number.isInteger(x))) out.push(whole ? `Setting: ${label} is ${shown(x)}; it has to be a whole number from ${min} to ${max}. Nothing is built until then.` : `Setting: ${label} is ${shown(x)}; it has to be a number from ${min} to ${max}. Nothing is built until then.`);
  };
  const choice = (/** @type {string} */ label, /** @type {any} */ x, /** @type {string[]} */ list) => { if (x != null && !list.includes(String(x))) out.push(`Setting: ${label} is ${shown(x)}; it has to be one of the choices of the form. Nothing is built until then.`); };
  number('Width over the posts', B.length, L.length);
  number('Depth over the posts', B.depth, L.depth);
  number('Clear height under the low beam', B.clearHeight, L.clearHeight);
  number('Room for', B.cars, L.cars, { whole: true, empty: true });
  number('Posts in each row', B.posts, { min: counts[0], max: counts.at(-1) }, { whole: true, empty: true });
  number('Roof pitch (°)', R.pitch, L.pitch);
  number('Roof overhang', R.overhang, L.overhang);
  number('Depth of the piers (mm)', F.depth, L.pierDepth, { empty: true });
  number('Snow load sk (kN/m²)', site.snowLoad, SITE_LIMITS.snowLoad);
  number('Wind speed vb (m/s)', site.windSpeed, SITE_LIMITS.windSpeed);
  choice('Terrain', site.terrain, Object.keys(S.wind.terrain));
  choice('Covering', R.covering ?? '', Object.keys(rules.framing.house_roof.coverings));
  choice('Ground', F.ground || null, Object.keys(S.foundation.ground.kinds));
  if (F.groundwater != null && typeof F.groundwater !== 'boolean') out.push(`Setting: High groundwater is ${shown(F.groundwater)}; it has to be true or false. Nothing is built until then.`);
  const types = Object.keys(rules.buildingTypes).filter((k) => rules.buildingTypes[k]?.kinds?.includes('carport'));
  choice('Building type', project.settings?.buildingType ?? '', types);
  choice('Safety class', project.settings?.safetyClass, Object.keys(S.safety.gamma_d));
  return out;
}
