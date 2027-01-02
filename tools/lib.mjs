// Shared helpers of the tools: load catalogue and rules, run the pipeline in Node, reproducible random numbers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as yaml from 'js-yaml';
import { addStorey } from '../app/js/core/planedit.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const read = (p) => yaml.load(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export const { Catalog } = await imp('app/js/core/catalog.js');
export const project = await imp('app/js/core/project.js');
export const { run } = await imp('app/js/analysis/index.js');

export const cat = new Catalog(read('catalog/timber_se.yaml'), read('catalog/fasteners_se.yaml'), read('catalog/materials_se.yaml'));
export const rules = { framing: read('rules/framing.yaml'), buildingTypes: read('rules/building_types.yaml'), structure: read('rules/structure.yaml'), buildUps: read('rules/buildups.yaml'), climate: read('rules/climate.yaml'), physics: read('rules/physics.yaml'), permit: read('rules/permit.yaml'), budget: read('rules/budget.yaml'), services: read('rules/services.yaml'), deliveries: read('rules/deliveries.yaml'), carbon: read('rules/carbon.yaml') };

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
  // the interior walls end free under the sloping ceiling: they do not brace (walltops.js freeTops)
  B.sheathing = 'osb';
  B.openings.find((o) => o.id === 'd2').centre = 1600;
  return p;
}

/**
 * The bungalow with a raised foot on stub posts (kortlingar, roof.footKind post): sheet metal, an overhang of 200 (too
 * small for the heel block the loose-fill needs), snow 2.0 kN/m² on the ground.
 */
export function footPostBungalow() {
  const p = project.bungalowTorsby();
  p.name = 'Bungalow, raised foot on stub posts';
  Object.assign(p.building.roof, { footKind: 'post', covering: 'sheet_metal', overhang: 200 });
  delete p.building.roof.raisedFoot; delete p.building.roof.ceilingJoist;   // chosen for the heel blocks of the template
  delete p.site.municipality; p.site.snowLoad = 2;
  return p;
}

/**
 * The storey and a half on rafters with its front dormer (k2) set back 500 mm from the facade (dormer.setback): the
 * roof runs on in front of it, the window higher (sill 1000, 800 high) to clear the roof and the apron flashing.
 */
export function setbackDormerHouse() {
  const p = project.storeyAndHalfTie(), d = p.building.storeys[0].dormers.find((x) => x.id === 'k2');
  p.name = 'Storey and a half on rafters, a dormer set back from the facade';
  Object.assign(d, { setback: 500, window: { ...d.window, sill: 1000, height: 800 } });
  return p;
}

/**
 * The storey and a half on rafters with its front dormer k2 as a gable dormer (sadelkupa, dormer.roof 'gable') in the
 * concrete tiles of the roof at 30°: the window 800 high so its ridge meets the roof clear of the ridge.
 */
export function gableDormerHouse() {
  const p = project.storeyAndHalfTie(), d = p.building.storeys[0].dormers.find((x) => x.id === 'k2');
  p.name = 'Storey and a half on rafters, a gable dormer';
  Object.assign(d, { roof: 'gable', window: { ...d.window, height: 800 } });
  return p;
}

/**
 * Purlins on a plan of two stepped roof strips (an L with its wing shortened to 12 m deep): the ridge beam and the
 * purlins of each strip end at the step with no wall across under them (roof.lRoof stepped, one purlin a side).
 */
export function steppedPurlinHouse() {
  const p = project.lGableHouse(), B = p.building, W = (id) => B.walls.find((w) => w.id === id);
  p.name = 'L-shaped house, stepped roof strips on purlins';
  B.sheathing = 'osb';   // the sheets of wall west are cut at its windows: the wind barrier alone reaches 108 %
  Object.assign(B.roof, { lRoof: 'stepped', structure: 'ridge_beam', purlins: 1 });
  B.sheathing = 'osb';                                                         // as purlinHouse
  W('east').b = [6000, 7000]; W('north2').a = [6000, 7000]; W('north2').b = [-1000, 7000]; W('wing').a = [-1000, 7000];
  B.openings = B.openings.filter((o) => o.wall !== 'wing' && o.id !== 'w9');
  B.openings.find((o) => o.id === 'd3').centre = -100;   // clear of the free-standing post at the step, 1 m in front of the wall
  for (const r of B.rooms ?? []) r.poly = r.poly.map(([x, y]) => [x, Math.min(y, 7000)]);
  return p;
}

/**
 * Two stepped roof strips under rafter pairs on the ceiling joists (sparrtak, ceilingtie.js): the plan above narrowed
 * to 7.2 m with a wing 1 m deeper (8.2 m), collar ties; the wing opens into the kitchen, wall i7 left out.
 */
export function steppedTieHouse() {
  const p = steppedPurlinHouse(), B = p.building;
  p.name = 'L-shaped house, stepped roof strips, the ceiling as tie';
  const y = (v) => (v === 7000 ? 4200 : v === 5000 ? 3200 : v === -5000 ? -4000 : v);
  B.walls = B.walls.filter((w) => w.id !== 'i7');
  for (const w of B.walls) { w.a = [w.a[0], y(w.a[1])]; w.b = [w.b[0], y(w.b[1])]; }
  B.openings = B.openings.filter((o) => !['p2', 'w11', 'd2'].includes(o.id));
  // (the walls are shorter: their openings moved)
  const at = { p1: 0, w5: -2100, w6: 1900, w7: -2000, w8: 1600, d4: 1310, d5: 1000 };
  for (const o of B.openings) if (o.id in at) o.centre = at[o.id];
  B.rooms = B.rooms.filter((r) => r.id !== 'r7');
  for (const r of B.rooms) r.poly = r.id === 'r5' ? [[-6000, 0], [1200, 0], [1200, 4200], [-1000, 4200], [-1000, 3200], [-6000, 3200]] : r.poly.map(([x, v]) => [x, v === 5000 ? 4200 : y(v)]);
  delete B.roof.purlins;
  for (const w of B.walls) if (w.id === 'west' || w.id === 'east') w.sheathing = 'osb';   // the wind on the long side
  Object.assign(B.roof, { structure: 'rafter_tie', collar: true });
  return p;
}

/**
 * The two-storey house under rafters with the ceiling joists of the upper storey as tie (ceilingtie.js): the upper walls
 * along the ridge moved over wall i1 (y = 0) so that they carry the joists, two doors moved and two added.
 */
export function tieTwoStorey() {
  const p = project.twoStorey(), B = p.building;
  B.roof.structure = 'rafter_tie';
  const U = B.storeys[0];
  for (const w of U.walls) for (const k of ['a', 'b']) if (['j2', 'j4', 'j5', 'j6'].includes(w.id) && (w[k][1] === -500 || w[k][1] === 800)) w[k] = [w[k][0], 0];
  for (const r of U.rooms) r.poly = r.poly.map(([x, y]) => [x, y === -500 || y === 800 ? 0 : y]);
  for (const o of U.openings) if (o.id === 'd12' || o.id === 'd14') o.centre = -600;
  U.openings.push({ id: 'd17', wall: 'j1', kind: 'door', centre: 1500, width: 900, height: 2100, header: 'auto', hinge: 'left' }, { id: 'd18', wall: 'j3', kind: 'door', centre: 1500, width: 900, height: 2100, header: 'auto', hinge: 'left' });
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
  p.building.sheathing = 'osb';   // the wind on its high wall (stability.js)
  if (p.building.roof.pitch > 20) p.site = { ...p.site, windSpeed: 21 };       // the higher the wall, the more wind; the interior walls end free under the slope
  return p;
}

/** A storey and a half with the floor as tie on an L: strips 5600 and 7400 deep, a wall on the step, a dormer over the wide strip, a roof window over the narrow one. */
export function halfTieL() {
  const p = project.referenceHouse(), B = p.building, P = [[-6000, 0], [6000, 0], [6000, 7400], [0, 7400], [0, 5600], [-6000, 5600]], wall = (id, a, b) => ({ id, a, b, exterior: false, buildUp: 'interior_95' });
  B.walls = [...P.map((a, i) => ({ id: `e${i}`, a, b: P[(i + 1) % P.length], exterior: true })), wall('i1', [0, 0], [0, 5600]), wall('i2', [0, 3700], [6000, 3700]), wall('i3', [-6000, 2800], [0, 2800])];
  Object.assign(B, { rooms: [], storeys: [], sheathing: 'osb', openings: [{ id: 'd', wall: 'e0', kind: 'door', centre: 2500, width: 1000, height: 2100 }], roof: { ...B.roof, ridge: 'x', pitch: 42, overhang: 350, structure: 'rafter_tie' } });
  delete B.roof.loft;
  addStorey(B, { knee: true, wallHeight: 1200 });
  B.storeys[0].walls.push(wall('j1', [0, 0], [0, 5600]));
  B.storeys[0].dormers = [{ id: 'dk', wall: 'e02', centre: 3000, width: 2280, window: { width: 600, height: 700, sill: 800 } }, { id: 'rw', type: 'roofWindow', wall: 'e02', centre: -3000 }];
  return p;
}

/** The reference house with a sauna of W × D mm (between the wall lines) in the front corner of bedroom 2, its door from the bathroom. */
export function withSauna(/** @type {any} */ set = null, W = 2200, D = 2300) {
  const p = project.referenceHouse(), B = p.building, bed = B.rooms.find((r) => r.id === 'r4'), x = 2000 + W, y = -5000 + D;
  bed.poly = [[x, -5000], [6000, -5000], [6000, 0], [2000, 0], [2000, y], [x, y]];
  B.walls.push({ id: 's1', a: [2000, y], b: [x, y], exterior: false }, { id: 's2', a: [x, -5000], b: [x, y], exterior: false });
  B.rooms.push({ id: 'rs', name: 'Sauna', type: 'sauna', poly: [[2000, -5000], [x, -5000], [x, y], [2000, y]], ...(set ? { sauna: set } : {}) });
  B.openings.find((o) => o.id === 'w3').centre = 5100;
  B.openings.push({ id: 'ds', wall: 'i4', kind: 'door', centre: -1700, width: 800, height: 2000, sill: null, header: 'auto', hinge: 'left' });
  return p;
}
