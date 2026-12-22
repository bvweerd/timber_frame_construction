// Build-ups across a wall: the depth of each layer and where it lies relative to the line of the wall. Exterior
// walls: the line is the outside of the outermost framed layer (depth positive inwards); interior walls: the line is
// the centre. Used by the generators (house/plan.js) and by the floor plan import (where a drawn wall of a given
// thickness becomes a wall line). docs/plan.md §6.

/** Depth of a layer across the wall (mm). @param {any} l */
export function layerDepth(l) {
  if (l.kind === 'cladding') return Number(String(l.board).split('x')[0]);
  if (l.kind === 'cavity') return Number(String(l.battens).split('x')[0]);
  if (l.kind === 'frame') return Number(String(l.stud).split('x')[1]);
  if (l.kind === 'membrane') return 0.2;
  return Number(l.thickness ?? 0);
}

/** Layers of a build-up with their depths p..q and thickness t. @param {any} bu */
export function resolveLayers(bu) {
  const L = bu.layers.map((l) => ({ ...l, t: layerDepth(l) }));
  const out = [];
  if (bu.interior) {
    let v = -L.reduce((s, l) => s + l.t, 0) / 2;
    for (const l of L) { out.push({ ...l, p: v, q: v + l.t }); v += l.t; }
    return out;
  }
  const f = L.findIndex((l) => l.kind === 'frame');
  let v = 0;
  for (let i = f - 1; i >= 0; i--) { out.unshift({ ...L[i], p: v - L[i].t, q: v }); v -= L[i].t; }
  v = 0;
  for (let i = f; i < L.length; i++) { out.push({ ...L[i], p: v, q: v + L[i].t }); v += L[i].t; }
  return out;
}

/** [lo, hi]: the outer and inner face of the finished wall relative to its line (mm). @param {any} bu */
export function span(bu) {
  const L = resolveLayers(bu);
  return [Math.min(...L.map((l) => l.p)), Math.max(...L.map((l) => l.q))];
}

/**
 * The rules with the horizontal build-ups the project chose: the EPS under the slab (`building.foundation.eps`, mm)
 * and the loose-fill on the ceiling of a cold attic (`building.roof.insulation`, mm), instead of the defaults of
 * rules/framing.yaml. The same object when the project chose neither, so every default stays as it was.
 * @param {any} project @param {any} rules
 */
export function projectRules(project, rules) {
  const B = project?.building ?? {}, eps = B.foundation?.eps, ins = B.roof?.insulation, F = rules.framing;
  if (eps == null && ins == null) return rules;
  const house = eps == null ? F.house : { ...F.house, slab: { ...F.house.slab, eps_mm: Number(eps) } };
  const roof = ins == null ? F.house_roof : { ...F.house_roof, ceiling: { ...F.house_roof.ceiling, insulation_mm: Number(ins) } };
  return { ...rules, framing: { ...F, house, house_roof: roof } };
}
