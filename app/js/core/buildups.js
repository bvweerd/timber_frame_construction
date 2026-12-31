// Build-ups across a wall: the depth of each layer and where it lies relative to the line of the wall. Exterior
// walls: the line is the outside of the outermost framed layer (depth positive inwards); interior walls: the line is
// the centre. Used by the generators (house/plan.js) and by the floor plan import (where a drawn wall of a given
// thickness becomes a wall line). docs/plan.md §6.

/** Depth of a layer across the wall (mm). @param {any} l */
export function layerDepth(l) {
  if (l.kind === 'cladding') return Number(String(l.board).split('x')[0]);
  if (l.kind === 'cavity') return Number(String(l.battens).split('x')[0]);
  if (l.kind === 'frame') return Number(String(l.stud).split('x')[1]);
  if (l.wind) return 1;
  if (l.kind === 'membrane') return 0.2;
  return Number(l.thickness ?? 0);
}

/** Layers of a build-up with their depths p..q and thickness t. @param {any} bu */
export function resolveLayers(bu) {
  const L = bu.layers.map((l) => ({ ...l, t: layerDepth(l) }));
  const out = [];
  if (bu.interior) {
    let v = -L.reduce((s, l) => s + (l.bracing ? 0 : l.t), 0) / 2;     // OSB on one side does not move the studs off the line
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

/** OSB 11 (sold 1200 × 2500 and 2700, as high as a wall; 12 mm only 1220 × 2440) on the inside of the load-bearing studs, against the vapour barrier side: it braces the wall (stability.js). */
const OSB = { kind: 'sheet', material: 'osb', thickness: 11, bracing: true };

/** The build-ups with the vapour-open foil (*vindduk*) instead of the wind barrier board (`building.windBarrier: foil`). */
function withFoil(project, buildUps) {
  if (project?.building?.windBarrier !== 'foil' || !buildUps) return buildUps;
  const foil = { kind: 'membrane', material: 'wind_barrier_foil', wind: true };
  return Object.fromEntries(Object.entries(buildUps).map(([id, bu]) => [id, bu?.layers ? { ...bu, layers: bu.layers.map((l) => (l.material === 'wind_barrier_gypsum' ? foil : l)) } : bu]));
}

/**
 * The wall build-ups of a project: with `building.sheathing: osb` every heated exterior one gets OSB on the inside of
 * its load-bearing frame, outside the vapour barrier. @param {any} project @param {any} given rules/buildups.yaml
 */
export function projectBuildUps(project, given) {
  const buildUps = withFoil(project, given);
  if (project?.building?.sheathing !== 'osb' || !buildUps) return buildUps;
  return Object.fromEntries(Object.entries(buildUps).map(([id, bu]) => {
    const i = bu?.layers && !bu.interior && bu.heated ? bu.layers.findIndex((l) => l.role === 'loadbearing') : -1;
    return [id, i < 0 ? bu : { ...bu, layers: [...bu.layers.slice(0, i + 1), OSB, ...bu.layers.slice(i + 1)] }];
  }));
}

/**
 * The build-up of one wall: its own (`buildUp`) or that of the building; an exterior wall may choose the OSB on its
 * load-bearing studs for itself (`sheathing: osb | none`) instead of the choice for the whole house, an interior wall may
 * get it on one side of its studs, under the plasterboard.
 * @param {any} B project.building @param {any} buildUps those of projectBuildUps @param {any} w wall @returns {{ id: string, bu: any }}
 */
export function wallBuildUp(B, buildUps, w) {
  const id = w.buildUp ?? (w.exterior ? B.buildUps.exterior : B.buildUps.interior), bu = buildUps[id];
  if (!w.sheathing || !bu?.layers || !bu.heated) return { id, bu };
  const has = bu.layers.some((l) => l.bracing), want = w.sheathing === 'osb';
  if (has === want) return { id, bu };
  const i = bu.layers.findIndex((l) => l.role === 'loadbearing' || l.role === 'partition');
  if (want && i < 0) return { id, bu };
  return { id: `${id} ${want ? 'osb' : 'no osb'}`, bu: { ...bu, layers: want ? [...bu.layers.slice(0, i + 1), OSB, ...bu.layers.slice(i + 1)] : bu.layers.filter((l) => !l.bracing) } };
}

/** Whether bought trusses c/c 1200 bring too much on the plates of the walls (rules/framing.yaml truss_spacing_close). */
function trussesClose(project, buildUps, C) {
  const B = project?.building ?? {}, r = B.roof ?? {}, k = (r.ridge ?? 'x') === 'x' ? 1 : 0;
  if ((r.structure ?? 'trusses') !== 'trusses' || !B.walls?.length) return false;
  if (r.trussSupport === 'interior') return true;
  const at = B.walls.filter((w) => w.exterior).flatMap((w) => [w.a[k], w.b[k]]), stud = buildUps?.[B.buildUps?.exterior]?.layers?.find((l) => l.role === 'loadbearing')?.stud;
  return (Number(project.site?.snowLoad ?? 0) * (Math.max(...at) - Math.min(...at))) / 1000 >= (C.sk_span * Number(stud?.split('x')[1] ?? C.frame_mm)) / C.frame_mm;
}

/**
 * The rules with the horizontal build-ups the project chose: the EPS under the slab (`building.foundation.eps`, mm)
 * and the loose-fill on the ceiling of a cold attic (`building.roof.insulation`, mm), instead of the defaults of
 * rules/framing.yaml, OSB on the load-bearing studs of the exterior walls (`building.sheathing: osb`), and the
 * closer trusses where c/c 1200 is too much for the plates (`truss_spacing_close`). The same
 * object when the project chose none, so every default stays as it was.
 * @param {any} project @param {any} rules0
 */
export function projectRules(project, rules0) {
  const B = project?.building ?? {}, eps = B.foundation?.eps, ins = B.roof?.insulation;
  const buildUps = projectBuildUps(project, rules0.buildUps), rules = buildUps === rules0.buildUps ? rules0 : { ...rules0, buildUps }, F = rules.framing;
  const C = F.roof?.truss_spacing_close, close = !!C && trussesClose(project, buildUps, C);
  if (eps == null && ins == null && !close) return rules;
  const house = eps == null ? F.house : { ...F.house, slab: { ...F.house.slab, eps_mm: Number(eps) } };
  const roof = ins == null ? F.house_roof : { ...F.house_roof, ceiling: { ...F.house_roof.ceiling, insulation_mm: Number(ins) } };
  return { ...rules, framing: { ...F, house, house_roof: roof, ...(close ? { roof: { ...F.roof, truss_spacing_mm: C.mm, trussesClose: true } } : {}) } };
}
