// Shared helpers of the tools: load catalogue and rules, run the pipeline in Node, reproducible random numbers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as yaml from 'js-yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const read = (p) => yaml.load(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export const { Catalog } = await imp('app/js/core/catalog.js');
export const project = await imp('app/js/core/project.js');
export const { run } = await imp('app/js/analysis/index.js');

export const cat = new Catalog(read('catalog/timber_se.yaml'), read('catalog/fasteners_se.yaml'), read('catalog/materials_se.yaml'));
export const rules = { framing: read('rules/framing.yaml'), buildingTypes: read('rules/building_types.yaml'), structure: read('rules/structure.yaml'), buildUps: read('rules/buildups.yaml'), climate: read('rules/climate.yaml'), physics: read('rules/physics.yaml'), permit: read('rules/permit.yaml'), budget: read('rules/budget.yaml'), services: read('rules/services.yaml') };

/** Reproducible random generator (mulberry32). @param {number} seed */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * The reference house with rafters on a ridge beam and purlins (åsar): the ridge along y, so the wall between the
 * bedrooms and the living area runs across the ridge and carries the beams in the middle; the patio door moved clear
 * of a purlin post (a house planned for purlins). @param {number} [n] purlins per roof side
 */
export function purlinHouse(n = 1) {
  const p = project.referenceHouse(), B = p.building;
  Object.assign(B.roof, { structure: 'ridge_beam', purlins: n, ridge: 'y' });
  B.openings.find((o) => o.id === 'd2').centre = 1600;
  return p;
}

/**
 * The reference house under a mono-pitch roof on rafters (roof.structure ridge_beam, monorafters.js): the ridge along
 * y, so the wall between the bedrooms and the living area runs across the slope and carries every purlin in the middle
 * (along x the north half has no wall across the purlins: a 7 m free span no glulam beam of the catalogue carries).
 * @param {any} [roof] more of building.roof
 */
export function monoRafterHouse(roof = {}) {
  const p = project.referenceHouse();
  p.building.roof = { ...p.building.roof, shape: 'mono', structure: 'ridge_beam', pitch: 14, ridge: 'y', ...roof };
  return p;
}
