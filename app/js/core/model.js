// The model as plain data: what run() hands to the outputs, the UI and the worker. The Builder with its methods, its
// catalogue and its working fields (open assemblies, the grid) stays inside the pipeline. Pure.

/** Fields of the builder that are tools, not results. */
const WORKING = new Set(['cat', 'groups', 'fastenerMaterial']);

/**
 * @param {any} b the builder after generating and checking
 * @returns {import('../types').Model} the results, with the colour, the name and the strength classes of every timber group resolved;
 *   the object is frozen (a result is read, never edited: an edit goes into the project)
 */
export function freezeModel(b) {
  const m = /** @type {any} */ ({});
  for (const [k, v] of Object.entries(b)) if (!k.startsWith('_') && !WORKING.has(k) && typeof v !== 'function') m[k] = v;
  const groups = [...new Set(b.parts.map((d) => d.group))];
  const classes = (g) => Object.fromEntries([...new Set(b.parts.filter((d) => d.group === g).map((d) => d.section))].map((s) => [s, b.cat.strengthClass(g, s)]).filter(([, c]) => c));
  m.groups = Object.fromEntries(groups.map((g) => [g, { name: b.cat.groupName(g), colour: b.cat.colour(g), classes: classes(g) }]));
  return Object.freeze(m);
}

/** Colour of a part or shape in the drawings and in 3D. @param {any} model @param {any} d */
export const colourOf = (model, d) => d.colour ?? model.groups[d.group]?.colour ?? '#e6c88f';
