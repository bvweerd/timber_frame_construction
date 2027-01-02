// The project: the design the user edits, as a JSON document (save, load, share). The generators derive the framing
// from it; nothing in here is generated. See docs/plan.md §6.
//
// Two kinds:
// - shed: one rectangular building with four walls (front, back, left, right), a gable roof and piers – the
//   reference building of the port from Buildplans (phase 1);
// - house: a floor plan in the floor format of home_electrical_plans (docs/plan.md §4) – walls as lines, openings on
//   a wall, rooms – with build-ups per wall, a slab on ground and the roof settings (phase 2).
// Openings have the same form in both: a wall id and an offset of the centre from the middle of the wall.

import { sanitize } from './sanitize.js';
import { boundedBuilding, boundedSite } from './numbers.js';

export const VERSION = 2;

/** Walls of a rectangular building. u runs along the wall (front/back: +x, left/right: +y), seen from outside for the front. */
export const WALLS = ['front', 'back', 'left', 'right'];

/**
 * The types of the project are in types.d.ts. An opening: centre = offset of the centre from the middle of the wall (mm,
 * along u); width/height = rough opening (mm); height null: the highest standard height that fits (door); sill null:
 * aligned with the door head (window). A wall of a house plan: exterior walls are the outside face of the outermost
 * framed layer and form a closed loop (in either direction); interior walls are the centre line, ending on another wall.
 * @typedef {import('../types').Opening} Opening
 * @typedef {import('../types').Wall} Wall
 * @typedef {import('../types').Room} Room
 * @typedef {import('../types').Project} Project
 * @typedef {import('../types').Project} HouseProject
 */

/** Limits of the settings in phase 1 (the UI uses them for its inputs; the generators warn outside them). */
export const LIMITS = {
  length: { min: 2400, max: 5000, step: 100 },   // longer needs joints in plates and boards (phase 2)
  depth: { min: 1800, max: 3600, step: 100 },     // deeper needs a mid support under the floor (phase 2)
  wallHeight: { min: 2150, max: 2500, step: 10 },
  pitch: { min: 14, max: 35, step: 1 },
  overhang: { min: 150, max: 500, step: 10 },
};

/** Limits of the settings of a carport: the outside of its posts, the height under the low beam (docs/carport.md). */
export const CARPORT_LIMITS = {
  length: { min: 2700, max: 8000, step: 100 },
  depth: { min: 2400, max: 9000, step: 100 },
  clearHeight: { min: 2000, max: 3500, step: 10 },
  pitch: { min: 6, max: 20, step: 1 },
  overhang: { min: 200, max: 600, step: 10 },
  pierDepth: { min: 600, max: 2500, step: 100 },
  cars: { min: 1, max: 3, step: 1 },
};
/** Limits of the loads of the site: what the form lets in, and what a carport is calculated for. */
export const SITE_LIMITS = { snowLoad: { min: 0.5, max: 6, step: 0.5 }, windSpeed: { min: 20, max: 30, step: 1 } };

/**
 * The garden shed that is also the reference building: the default settings of Buildplans' `tuinhuis`
 * (3600 × 2500, door M9 in the middle of the front, a window M7 × M8 on both sides of it).
 * @returns {Project}
 */
export function gardenShed() {
  const p = {
    version: VERSION,
    kind: /** @type {'shed'} */ ('shed'),
    name: 'Garden shed',
    settings: { buildingType: 'complement', fastenerMaterial: 'hot_dip_galvanised', safetyClass: 2 },
    site: { snowLoad: 2.0 },   // sk, kN/m² (BFS 2024:6 figur 4:2, rules/climate.yaml)
    heated: false,
    building: {
      length: 3600, depth: 2500, wallHeight: 2150,
      foundation: /** @type {{kind: 'piers'}} */ ({ kind: 'piers' }),
      roof: /** @type {{shape: 'gable', pitch: number, overhang: number, covering: 'shingles'}} */ ({ shape: 'gable', pitch: 16, overhang: 300, covering: 'shingles' }),
      openings: /** @type {Opening[]} */ ([{ id: 'd1', wall: 'front', kind: 'door', centre: 0, width: 900, height: null, hinge: 'left', header: 'auto' }]),
    },
    pins: [],
  };
  p.building.openings.push(...windowsBesideDoor(p, 700, 800));
  return p;
}

/**
 * Windows on both sides of the front door, each centred in the free wall between the corner and the door
 * (as Buildplans' `tuinhuis` places them). Used by templates; the user can move them afterwards.
 * @param {Project} p @param {number} width @param {number} height
 * @returns {Opening[]}
 */
export function windowsBesideDoor(p, width, height) {
  const X = p.building.length / 2, cladding = 22, stud = 45, free = 150;
  const door = p.building.openings.find((o) => o.wall === 'front' && o.kind === 'door');
  if (!door) return [];
  const left = [-X + cladding + 2 * stud + free, door.centre - door.width / 2 - 2 * stud - free];
  const right = [door.centre + door.width / 2 + 2 * stud + free, X - cladding - 2 * stud - free];
  return [left, right]
    .filter(([a, b]) => b - a >= width + 2 * stud)
    .map(([a, b], i) => ({ id: `w${i + 1}`, wall: 'front', kind: /** @type {'window'} */ ('window'), centre: (a + b) / 2, width, height, sill: null, header: /** @type {'auto'} */ ('auto') }));
}

/**
 * The reference house (docs/reference-house.md): one storey, 12 × 10 m outside the framing, slab on ground, gable
 * roof 27° with trusses, ridge along the long side, heated; two bedrooms, hall, bathroom, open living and kitchen.
 * @returns {HouseProject}
 */
export function referenceHouse() {
  const X = 6000, Y = 5000;
  const ext = (id, a, b) => ({ id, a, b, exterior: true });
  const int = (id, a, b) => ({ id, a, b, exterior: false });
  const o = (id, wall, kind, centre, width, height, extra = {}) => ({ id, wall, kind, centre, width, height, sill: null, header: 'auto', ...(kind === 'door' ? { hinge: 'left' } : {}), ...extra });
  return {
    version: VERSION,
    kind: 'house',
    name: 'Reference house (1 storey, 120 m²)',
    settings: { buildingType: 'house', fastenerMaterial: 'zinc_plated', safetyClass: 2 },
    site: { snowLoad: 2.0, windSpeed: 24, terrain: 'III', heating: 'exhaust_air_heat_pump', ventilation: 'exhaust', q50: 0.6, north: 0 },
    heated: true,
    building: {
      wallHeight: 2500,
      buildUps: { exterior: 'wall_standard_195', interior: 'interior_70' },
      foundation: { kind: 'slab' },
      roof: { shape: 'gable', pitch: 27, overhang: 500, covering: 'concrete_tiles', ridge: 'x', structure: 'trusses' },
      // exterior loop counter-clockwise: south (front), east, north (back), west
      walls: [
        ext('south', [-X, -Y], [X, -Y]), ext('east', [X, -Y], [X, Y]), ext('north', [X, Y], [-X, Y]), ext('west', [-X, Y], [-X, -Y]),
        int('i1', [-X, 0], [X, 0]),            // between the bedrooms/hall and the living area
        int('i2', [-2000, -Y], [-2000, 0]),    // bedroom 1 | hall
        int('i3', [0, -Y], [0, -1350]),        // hall | bathroom
        int('i4', [2000, -Y], [2000, 0]),      // bathroom, corridor | bedroom 2
        int('i5', [0, -1350], [2000, -1350]),  // bathroom | corridor
        int('i6', [1200, 0], [1200, Y]),       // living | kitchen, with a wide open passage
      ],
      openings: [
        o('d1', 'south', 'door', -1000, 1000, 2100),                 // front door into the hall
        o('w1', 'south', 'window', -4000, 1200, 1300),               // bedroom 1
        o('w2', 'south', 'window', 1000, 600, 600, { sill: 1500 }),  // bathroom
        o('w3', 'south', 'window', 4000, 1200, 1300),                // bedroom 2
        o('d2', 'north', 'door', 2000, 2400, 2100),                  // patio door from the living room (x = −2000)
        o('w4', 'north', 'window', -3500, 1600, 1100),               // kitchen (x = 3500)
        o('w5', 'east', 'window', -2500, 1000, 1300),                // bedroom 2
        o('w6', 'east', 'window', 2500, 1600, 1300),                 // living
        o('w7', 'west', 'window', -2500, 1600, 1300),                // living
        o('w8', 'west', 'window', 2500, 1000, 1300),                 // bedroom 1
        o('d3', 'i1', 'door', -1000, 1000, 2100),                    // hall → living
        o('d4', 'i4', 'door', 1810, 1000, 2100),                     // bedroom 2 (y = −690), from the corridor
        o('p1', 'i6', 'door', -1000, 1800, 2100, { product: 'passage' }),   // living | kitchen (y = 1500), no door
        o('d5', 'i2', 'door', 1500, 1000, 2100),                     // bedroom 1 (y = −1000)
        o('d6', 'i3', 'door', 0, 1000, 2100),                        // bathroom (y = −3175), from the hall
      ],
      rooms: [
        { id: 'r1', name: 'Bedroom 1', type: 'bedroom', poly: [[-X, -Y], [-2000, -Y], [-2000, 0], [-X, 0]] },
        { id: 'r2', name: 'Hall', type: 'hall', poly: [[-2000, -Y], [0, -Y], [0, -1350], [2000, -1350], [2000, 0], [-2000, 0]] },
        { id: 'r3', name: 'Bathroom and laundry', type: 'bathroom_laundry', poly: [[0, -Y], [2000, -Y], [2000, -1350], [0, -1350]] },
        { id: 'r4', name: 'Bedroom 2', type: 'bedroom', poly: [[2000, -Y], [X, -Y], [X, 0], [2000, 0]] },
        { id: 'r5', name: 'Living room', type: 'living', poly: [[-X, 0], [1200, 0], [1200, Y], [-X, Y]] },
        { id: 'r6', name: 'Kitchen', type: 'kitchen', poly: [[1200, 0], [X, 0], [X, Y], [1200, Y]] },
      ],
    },
    pins: [],
  };
}

/** A rectangle of four exterior walls, counter-clockwise from the south-west corner: south, east, north, west. */
function box(X, Y) {
  const ext = (id, a, b) => ({ id, a, b, exterior: true });
  return [ext('south', [-X, -Y], [X, -Y]), ext('east', [X, -Y], [X, Y]), ext('north', [X, Y], [-X, Y]), ext('west', [-X, Y], [-X, -Y])];
}
const opening = (id, wall, kind, centre, width, height, extra = {}) => ({ id, wall, kind, centre, width, height, sill: null, header: 'auto', ...(kind === 'door' ? { hinge: 'left' } : {}), ...extra });

/**
 * An annex to live in (*komplementbostadshus*, docs/variants.md): 5.9 × 4.8 m outside the framing, 29.6 m² outside the walls
 * (byggnadsarea ≤ 30 m²), ridge ≤ 4.0 m above the ground; living and kitchen, a bedroom of 7 m² inside the walls
 * and a shower room; heated with direct electric heating (no room for a heat pump in 30 m²).
 * @returns {HouseProject}
 */
export function annex() {
  const p = referenceHouse(), X = 2950, Y = 2400, int = (id, a, b) => ({ id, a, b, exterior: false });
  p.name = 'Annex to live in (komplementbostadshus, 30 m²)';
  p.settings.buildingType = 'complement';
  p.site.heating = 'direct_electric';
  Object.assign(p.building, {
    buildUps: { exterior: 'wall_standard_170', interior: 'interior_70' },
    sheathing: 'osb',                                                          // the racking across the house: wall west has the window
    roof: { ...p.building.roof, pitch: 20, overhang: 400 },
    walls: [...box(X, Y), int('i1', [-300, -Y], [-300, Y]), int('i2', [-300, -350], [X, -350])],   // i2: the shower room 1.95 m deep, accessible (BFS 2024:12)
    openings: [
      opening('d1', 'south', 'door', -2150, 1000, 2100),
      opening('w1', 'south', 'window', -1000, 900, 1300),
      opening('w2', 'south', 'window', 1600, 600, 600, { sill: 1500 }),       // shower room
      opening('w3', 'west', 'window', -600, 1400, 1300),                    // out of the middle: a longer closed wall braces better
      opening('w4', 'north', 'window', 1500, 1200, 1100),                    // kitchen (x = −1500)
      opening('w5', 'north', 'window', -1600, 1000, 1300),                   // bedroom (x = 1600)
      opening('w6', 'east', 'window', 800, 1000, 1300),                      // bedroom (y = 800)
      opening('d2', 'i1', 'door', -1375, 900, 2100),                         // shower room (y = −1375), a 9M door
      opening('d3', 'i1', 'door', 600, 900, 2100),                           // bedroom
    ],
    rooms: [
      { id: 'r1', name: 'Living and kitchen', type: 'living', poly: [[-X, -Y], [-300, -Y], [-300, Y], [-X, Y]] },
      { id: 'r2', name: 'Shower room', type: 'bathroom', poly: [[-300, -Y], [X, -Y], [X, -350], [-300, -350]] },
      { id: 'r3', name: 'Bedroom', type: 'bedroom', poly: [[-300, -350], [X, -350], [X, Y], [-300, Y]] },
    ],
  });
  return p;
}

/**
 * A garage as an outbuilding (*komplementbyggnad*): 5.8 × 4.9 m outside the framing, 29.7 m² outside the walls,
 * unheated (service class 2), one-layer walls 45 × 95, sheet-metal roof; a sectional door 2500 wide under a header by
 * calculation in the eaves wall, a side door and a window.
 * @returns {HouseProject}
 */
export function garage() {
  const p = referenceHouse(), X = 2900, Y = 2450;
  p.name = 'Garage (30 m², unheated)';
  p.settings.buildingType = 'complement';
  p.settings.fastenerMaterial = 'hot_dip_galvanised';
  p.heated = false;
  Object.assign(p.building, {
    wallHeight: 2400,
    buildUps: { exterior: 'wall_unheated_95', interior: 'interior_70' },
    roof: { ...p.building.roof, pitch: 18, overhang: 400, covering: 'sheet_metal' },
    walls: box(X, Y),
    openings: [
      opening('g1', 'south', 'door', 0, 2500, 2100, { product: 'garage_door' }),
      opening('d1', 'east', 'door', 1000, 900, 2000),
      opening('w1', 'west', 'window', 0, 1000, 600, { sill: 1200 }),
    ],
    rooms: [{ id: 'r1', name: 'Garage', type: 'garage', poly: [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] }],
  });
  return p;
}

/**
 * A free-standing carport for two cars (docs/carport.md): 5.5 m between the outsides of the posts, the roof 5.94 × 5.04 m outside
 * its boards (29.98 m², within the 30 m² of a permit-free outbuilding), mono-pitch with sheet metal. building.cars says for how
 * many cars the room is checked; building.posts (in each row) is left to the calculation.
 * @returns {Project}
 */
export function carport() {
  return {
    version: VERSION,
    kind: /** @type {'carport'} */ ('carport'),
    name: 'Carport for two cars (30 m²)',
    settings: { buildingType: 'complement', fastenerMaterial: 'hot_dip_galvanised', safetyClass: 2 },
    site: { snowLoad: 2.0, windSpeed: 24, terrain: 'III' },
    heated: false,
    building: {
      length: 5500, depth: 4600, clearHeight: 2400, cars: 2,
      foundation: /** @type {{kind: 'piers'}} */ ({ kind: 'piers' }),
      roof: /** @type {any} */ ({ shape: 'mono', pitch: 6, overhang: 200, covering: 'sheet_metal' }),
      openings: [],
    },
    pins: [],
  };
}

/**
 * An extension against an existing house (*tillbyggnad*, permit-free up to 30 m²): 4.2 × 3.2 m outside the framing; the north
 * wall is the existing house wall (`existing: true`), not built – the new walls and the roof end on its face, the
 * ridge runs across it (the roof ends against the wall with a flashing). Heated; energy by the element U-values of
 * the energy rules instead of the primary energy number.
 * @returns {HouseProject}
 */
export function extension() {
  const p = referenceHouse(), X = 2100, Y = 1600;
  p.name = 'Extension against an existing house (15 m²)';
  p.settings.buildingType = 'extension';
  const walls = box(X, Y);
  walls[2].existing = true;
  Object.assign(p.building, {
    buildUps: { exterior: 'wall_double_crossed', interior: 'interior_70' },     // with timber behind every sheet edge the 195 wall has U 0.19
    sheathing: 'osb',                                                          // little closed wall beside the openings
    roof: { ...p.building.roof, pitch: 27, overhang: 400, ridge: 'y' },
    walls,
    openings: [
      opening('d1', 'south', 'door', 0, 1800, 2100),                           // patio door to the garden
      // beside each window a piece of wall wide enough to brace the house, and U ≤ 0.18 (BFS 2026:9 tabell 6)
      opening('w1', 'east', 'window', -300, 1000, 1300),
      opening('w2', 'west', 'window', 300, 1000, 1300),
      opening('d2', 'north', 'door', 0, 1000, 2100),                           // through the existing wall (engineer)
    ],
    rooms: [{ id: 'r1', name: 'Garden room', type: 'living', poly: [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] }],
  });
  // a raised heel (förhöjd takfot, variants.md): the loose-fill keeps its depth over the eaves wall; the OSB carries the racking
  p.building.roof.heel = 300;
  return p;
}

/**
 * An extension with a lean-to roof (*tillbyggnad med pulpettak*): 4.2 × 3.2 m outside the framing along the existing
 * house wall (north, `existing: true`); the roof is high against it and falls to the south (monoroof.js): mono trusses
 * on a ledger screwed into the existing wall, an abutment flashing over the top. Sheet metal at 14°; the existing house
 * stands 1.5 m above the high edge (snow drifts against it).
 * @returns {HouseProject}
 */
export function leanTo() {
  const p = extension(), X = 2100, Y = 1600;
  p.name = 'Extension with a lean-to roof (15 m²)';
  const walls = box(X, Y);
  walls[2].existing = true;
  Object.assign(p.building, {
    roof: { ...p.building.roof, shape: 'mono', pitch: 14, covering: 'sheet_metal', overhang: 400, ridge: 'x', existingAbove: 1500, heel: 0, insulation: 550 },   // no raised heel under a mono-pitch roof; 550 loose-fill over the trusses c/c 600 (the drifted snow)
    buildUps: { ...p.building.buildUps, exterior: 'wall_double_crossed' },   // the low wall carries the roof: more studs, a warmer build-up
    walls,
    openings: [
      opening('d1', 'south', 'door', 0, 1800, 2100),
      opening('w2', 'west', 'window', 300, 1000, 1300),
      opening('d2', 'north', 'door', 0, 1000, 2100),
    ],
    rooms: [{ id: 'r1', name: 'Garden room', type: 'living', poly: [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] }],
  });
  return p;
}

/**
 * A two-storey house (2-plan) of 11.4 × 7.2 m. Ground storey: the hall with the stair, an office, a bathroom (WC and
 * shower) and a laundry with the heat pump (tvätt/teknik) at the front; the living room and kitchen across the back,
 * without the stair. Upstairs four bedrooms of 11–12 m², a bathroom over the bathroom and laundry below, and a
 * landing with a window over the stair. Columns of 3.3 + 4.8 + 3.3 m: the core holds a quarter-landing stair with a low landing (± 4 m)
 * and the room to step off at the top (700 mm), the bedrooms on both sides stay 3.3 m wide. The intermediate floor
 * spans from the front and back walls to the load-bearing interior wall i1 (interior 95) in the middle; the stairs
 * opening lies in the hall along i1 (docs/variants.md).
 * @returns {HouseProject}
 */
export function twoStorey() {
  const p = referenceHouse(), X = 5700, Y = 3600, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  const up = (id) => `${id}2`, W = -2450, E = 2935, K = 500;   // the hall and the landing between x = W and x = E
  p.name = 'Two-storey house (2 × 82 m²)';
  Object.assign(p.building, {
    sheathing: 'osb',                                                          // the racking across the house (stability.js)
    wallHeight: 2500,
    walls: [...box(X, Y), int('i1', [-X, 0], [X, 0], { buildUp: 'interior_95', loadBearing: true }), int('i2', [W, -Y], [W, 0]), int('i3', [E, -Y], [E, 0]), int('i4', [E, -1555], [X, -1555]), int('i5', [K, Y], [K, 0])],   // i5: living | kitchen with an open passage, the rest a closed wall along y for the racking
    openings: [
      opening('d1', 'south', 'door', 300, 1000, 2100),                         // front door into the hall
      opening('w1', 'south', 'window', -4050, 1200, 1300),                     // office
      opening('w2', 'south', 'window', 4050, 600, 600, { sill: 1500 }),        // bathroom
      opening('p1', 'i5', 'door', 1050, 1000, 2100, { product: 'passage' }),    // living | kitchen (y = 750), no door
      opening('d2', 'north', 'door', 2700, 2400, 2100),                        // patio door from the living room (x = −2700)
      opening('w4', 'north', 'window', -4050, 1600, 1100),                     // kitchen (x = 4050)
      opening('w5', 'west', 'window', -1800, 1000, 1300),                      // living (y = 1800)
      opening('d3', 'i1', 'door', 2180, 900, 2100),                            // hall → kitchen, east of the top of the flight
      opening('d4', 'i2', 'door', -950, 900, 2100),                            // office (y = −2750)
      opening('d5', 'i3', 'door', -800, 900, 2100),                            // bathroom (y = −2600)
      opening('d6', 'i3', 'door', 1050, 900, 2100, { hinge: 'right' }),                            // laundry (y = −750)
    ],
    rooms: [
      { id: 'r1', name: 'Office', type: 'office', poly: [[-X, -Y], [W, -Y], [W, 0], [-X, 0]] },
      { id: 'r2', name: 'Hall', type: 'hall', poly: [[W, -Y], [E, -Y], [E, 0], [W, 0]] },
      { id: 'r3', name: 'Bathroom', type: 'bathroom', poly: [[E, -Y], [X, -Y], [X, -1555], [E, -1555]] },
      { id: 'r5', name: 'Laundry and heat pump', type: 'laundry', poly: [[E, -1555], [X, -1555], [X, 0], [E, 0]] },
      { id: 'r4', name: 'Living room', type: 'living', poly: [[-X, 0], [K, 0], [K, Y], [-X, Y]] },
      { id: 'r6', name: 'Kitchen', type: 'kitchen', poly: [[K, 0], [X, 0], [X, Y], [K, Y]] },
    ],
    storeys: [{
      id: 'upper', wallHeight: 2400,
      walls: [...box(X, Y).map((w) => ({ ...w, id: up(w.id) })), int('j1', [W, -Y], [W, Y]), int('j2', [-X, -500], [W, -500]), int('j3', [E, -Y], [E, Y]), int('j4', [E, -500], [X, -500]), int('j5', [W, 800], [E, 800]), int('j6', [1600, 800], [1600, Y])],
      openings: [
        opening('w11', 'south2', 'window', -4050, 1200, 1300),                 // bedroom 2
        opening('w12', 'south2', 'window', 0, 1200, 1300),                    // landing
        opening('w13', 'south2', 'window', 4050, 600, 600, { sill: 1500 }),    // bathroom
        opening('w14', 'north2', 'window', 4050, 1200, 1300),                  // bedroom 3 (x = −3700)
        opening('w15', 'north2', 'window', 0, 1200, 1300),                     // bedroom 4
        opening('w16', 'north2', 'window', -4050, 1200, 1300),                 // bedroom 5 (x = 3750)
        opening('w17', 'west2', 'window', -1800, 1000, 1300),                  // bedroom 3 (y = 1800)
        opening('w18', 'west2', 'window', 1800, 1000, 1300),                   // bedroom 2 (y = −1800)
        opening('w19', 'east2', 'window', 1800, 1000, 1300),                   // bedroom 5
        opening('d11', 'j1', 'door', -2300, 900, 2100),                        // bedroom 2, from the landing
        opening('d12', 'j1', 'door', 150, 900, 2100),                          // bedroom 3, beside the opening
        opening('d13', 'j3', 'door', -2300, 900, 2100),                        // bathroom
        opening('d14', 'j3', 'door', 150, 900, 2100),                          // bedroom 5, where the stair arrives
        opening('d15', 'j5', 'door', -50, 900, 2100),                          // bedroom 4 (x = 200)
        opening('d16', 'j5', 'door', 2050, 800, 2100),                         // storage (x = 2300)
      ],
      rooms: [
        { id: 'r11', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [W, -Y], [W, -500], [-X, -500]] },
        { id: 'r12', name: 'Bedroom 3', type: 'bedroom', poly: [[-X, -500], [W, -500], [W, Y], [-X, Y]] },
        { id: 'r13', name: 'Landing', type: 'hall', poly: [[W, -Y], [E, -Y], [E, 800], [W, 800]] },
        { id: 'r16', name: 'Bedroom 4', type: 'bedroom', poly: [[W, 800], [1600, 800], [1600, Y], [W, Y]] },
        { id: 'r17', name: 'Storage', type: 'storage', poly: [[1600, 800], [E, 800], [E, Y], [1600, Y]] },
        { id: 'r14', name: 'Bathroom', type: 'bathroom', poly: [[E, -Y], [X, -Y], [X, -500], [E, -500]] },
        { id: 'r15', name: 'Bedroom 5', type: 'bedroom', poly: [[E, -500], [X, -500], [X, Y], [E, Y]] },
      ],
      // a quarter-landing stair in the hall along the middle wall: it arrives upstairs at the east end of the opening,
      // 1240 mm before wall j3 on the landing, where the doors of the bathroom and bedroom 5 are; the landing and the
      // short lower flight at the west end of the hall, turning towards the front door; the opening's north edge at
      // the face of the middle wall i1 (no tail joists there), the stringer screwed to its studs – stairs.js,
      // stairquarter.js
      stairs: { x0: -1350, y0: -1110, x1: 1710, y1: -60, shape: 'quarter', top: 'x1' },
    }],
  });
  return p;
}

/**
 * The two-storey house with the upper storey overhanging the front by 300 mm (*utkragning*, docs/variants.md): the floor
 * joists cantilever over the south wall of the ground storey, a rim joist on their ends carries the south wall upstairs
 * and the roof on it; the overhang shelters the front door. The bedrooms on the south side are 300 mm deeper.
 * @returns {HouseProject}
 */
export function overhangHouse() {
  const p = twoStorey(), U = p.building.storeys[0], Y = 3600, D = 300, y0 = -Y - D;
  p.name = 'Two-storey house with an overhang (utkragning)';
  // the cantilevers carry the south wall and half the roof: 45 × 220 c/c 300, which leaves no room for the duct of a
  // cooker hood up through the floor – a hood with a carbon filter
  p.building.services = { ...(p.building.services ?? {}), cooker: 'recirculate' };
  const move = (pt) => (pt[1] === -Y ? [pt[0], y0] : pt), len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  for (const w of U.walls) {
    // the openings keep their place: the centre is measured from the middle of the wall, which moves with its ends
    const L0 = len(w), a0 = w.a;
    w.a = move(w.a); w.b = move(w.b);
    const L1 = len(w), back = ((a0[0] - w.a[0]) * (w.b[0] - w.a[0]) + (a0[1] - w.a[1]) * (w.b[1] - w.a[1])) / L1;   // how far its start moved back
    for (const o of U.openings.filter((x) => x.wall === w.id)) o.centre += L0 / 2 + back - L1 / 2;
  }
  for (const r of U.rooms) r.poly = r.poly.map(move);
  return p;
}

/**
 * The two-storey house with a smaller upper storey (*indragen övervåning*, docs/variants.md): the ground storey 3.0 m deeper
 * at the front (11.4 × 10.2 m) under a lean-to roof against the upper south wall (*pulpettak mot vägg*); the upper storey
 * is the one of the two-storey house, its south wall on the load-bearing interior wall i0 below. In the strip: the entrance,
 * a bedroom and an office; the windows of the upper south wall sit above the lean-to roof.
 * @returns {HouseProject}
 */
export function setbackHouse() {
  const p = twoStorey(), X = 5700, Y = 3600, D = 3000, ys = -Y - D, yi = -Y + 100, W = -2450, E = 2935;
  const ext = (id, a, b) => ({ id, a, b, exterior: true }), int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  p.name = 'Two-storey house with a smaller upper storey (lean-to roof at the front)';
  const B = p.building, U = B.storeys[0];
  // i0 under the south wall of the upper storey (in its load-bearing frame 45 × 195): it carries that wall, half the
  // main roof, the floor and the high side of the lean-to roof – 45 × 120 studs for the bearing on its bottom plate
  B.walls = [ext('south', [-X, ys], [X, ys]), ext('east', [X, ys], [X, Y]), ext('north', [X, Y], [-X, Y]), ext('west', [-X, Y], [-X, ys]),
    int('i0', [-X, yi], [X, yi], { buildUp: 'interior_120', loadBearing: true }), int('i1', [-X, 0], [X, 0], { buildUp: 'interior_95', loadBearing: true }),
    int('i2', [W, yi], [W, 0]), int('i3', [E, yi], [E, 0]), int('i4', [E, -1555], [X, -1555]), int('i5', [500, Y], [500, 0]),
    int('i6', [W, ys], [W, yi]), int('i7', [E, ys], [E, yi])];
  const along = (wall, at) => { const w = B.walls.find((x) => x.id === wall), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); return Math.hypot(at[0] - w.a[0], at[1] - w.a[1]) - L / 2; };
  B.openings = [
    opening('d1', 'south', 'door', 300, 1000, 2100),                                // front door into the entrance
    opening('w1', 'south', 'window', -4075, 1200, 1300),                            // bedroom 1
    opening('w2', 'south', 'window', 4320, 1200, 1300),                             // office
    opening('w3', 'west', 'window', along('west', [-X, -5000]), 1000, 1300),        // bedroom 1
    opening('w5', 'west', 'window', along('west', [-X, 1800]), 1000, 1300),         // living
    opening('w6', 'west', 'window', along('west', [-X, -1800]), 1000, 1300),        // dining room
    opening('w7', 'east', 'window', along('east', [X, -2600]), 600, 600, { sill: 1500 }),   // bathroom
    opening('d2', 'north', 'door', 2700, 2400, 2100),                               // patio door from the living room
    opening('w4', 'north', 'window', -4050, 1600, 1100),                            // kitchen
    opening('p1', 'i5', 'door', 1050, 1000, 2100, { product: 'passage' }),           // living | kitchen, no door
    opening('d3', 'i1', 'door', 2180, 900, 2100),                                   // hall → kitchen
    opening('d7', 'i0', 'door', 300, 1000, 2100),                                   // entrance → hall
    opening('d4', 'i2', 'door', along('i2', [W, -2750]), 900, 2100),                // dining room, from the hall
    opening('d5', 'i3', 'door', along('i3', [E, -2600]), 900, 2100),                // bathroom
    opening('d6', 'i3', 'door', along('i3', [E, -750]), 900, 2100, { hinge: 'right' }),   // laundry
    opening('d8', 'i6', 'door', along('i6', [W, -4300]), 900, 2100),                // bedroom 1, from the entrance
    opening('d9', 'i7', 'door', along('i7', [E, -4300]), 900, 2100, { hinge: 'right' }),   // office, from the entrance
  ];
  B.rooms = [
    { id: 'r7', name: 'Bedroom 1', type: 'bedroom', poly: [[-X, ys], [W, ys], [W, yi], [-X, yi]] },
    { id: 'r8', name: 'Entrance', type: 'hall', poly: [[W, ys], [E, ys], [E, yi], [W, yi]] },
    { id: 'r9', name: 'Office', type: 'office', poly: [[E, ys], [X, ys], [X, yi], [E, yi]] },
    { id: 'r1', name: 'Dining room', type: 'dining', poly: [[-X, yi], [W, yi], [W, 0], [-X, 0]] },
    { id: 'r2', name: 'Hall', type: 'hall', poly: [[W, yi], [E, yi], [E, 0], [W, 0]] },
    { id: 'r3', name: 'Bathroom', type: 'bathroom', poly: [[E, yi], [X, yi], [X, -1555], [E, -1555]] },
    { id: 'r5', name: 'Laundry and heat pump', type: 'laundry', poly: [[E, -1555], [X, -1555], [X, 0], [E, 0]] },
    { id: 'r4', name: 'Living room', type: 'living', poly: [[-X, 0], [500, 0], [500, Y], [-X, Y]] },
    { id: 'r6', name: 'Kitchen', type: 'kitchen', poly: [[500, 0], [X, 0], [X, Y], [500, Y]] },
  ];
  // upstairs the south windows sit above the lean-to roof and its abutment flashing: bedroom 2 has its window in the west
  // gable, the landing a high window
  U.openings = U.openings.filter((o) => o.id !== 'w11').map((o) => (o.id === 'w12' ? { ...o, sill: 1500, height: 600 } : o));
  return p;
}

/**
 * A storey and a half (1½-plan) of 11.4 × 7.2 m: the ground storey of the two-storey house, upstairs knee walls of
 * 1200 mm under a 38° roof of rafters on a glulam ridge beam (a sloping ceiling); two bedrooms of 3.3 m at the
 * gables with windows in the gables, a bathroom behind the landing and the landing over the stair. The interior walls
 * upstairs run up to the sloping ceiling.
 * @returns {HouseProject}
 */
export function storeyAndHalf() {
  const p = twoStorey(), X = 5700, Y = 3600, W = -2450, E = 2935, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  p.name = 'Storey and a half (1½-plan, 82 + 82 m²)';
  p.building.roof = { ...p.building.roof, pitch: 38, overhang: 400, structure: 'ridge_beam' };
  const stairs = p.building.storeys[0].stairs;
  p.building.storeys = [{
    id: 'upper', wallHeight: 1200,
    walls: [...box(X, Y).map((w) => ({ ...w, id: `${w.id}2` })), int('j1', [W, -Y], [W, Y], { buildUp: 'interior_95' }), int('j3', [E, Y], [E, -Y], { buildUp: 'interior_95' }), int('j5', [W, 1800], [E, 1800]), int('j6', [-X, 450], [W, 450]), int('j7', [E, 550], [X, 550])],   // j3 from the back; j5: storage under the slope
    openings: [
      opening('w21', 'west2', 'window', -1400, 900, 1100, { gable: true }),    // office (y = 1400)
      opening('w22', 'west2', 'window', 1400, 900, 1100, { gable: true }),     // bedroom 2 (y = −1400)
      opening('w23', 'east2', 'window', 1300, 900, 1100, { gable: true }),     // bedroom 3
      opening('w24', 'east2', 'window', -1300, 900, 1100, { gable: true }),    // bedroom 3
      opening('d21', 'j1', 'door', -850, 800, 2000),                           // bedroom 2, from the landing beside the stair; clear of the ridge-beam post
      opening('d22', 'j3', 'door', 850, 900, 2000),                            // bedroom 3 (y = −850; j3 runs from the back), where the stair arrives
      opening('d23', 'j3', 'door', -1180, 800, 2000),                          // bathroom (y = 1180)
      opening('d24', 'j1', 'door', 1100, 900, 2000),                           // office (y = 1100)
      opening('d25', 'j5', 'door', -50, 800, 1700),                            // storage (x = 200), a low door under the slope
    ],
    rooms: [
      { id: 'r21', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [W, -Y], [W, 450], [-X, 450]] },
      { id: 'r25', name: 'Office', type: 'office', poly: [[-X, 450], [W, 450], [W, Y], [-X, Y]] },
      { id: 'r22', name: 'Landing', type: 'hall', poly: [[W, -Y], [E, -Y], [E, 1800], [W, 1800]] },
      { id: 'r26', name: 'Storage', type: 'storage', poly: [[W, 1800], [E, 1800], [E, Y], [W, Y]] },
      { id: 'r23', name: 'Bathroom', type: 'bathroom', poly: [[E, 550], [X, 550], [X, Y], [E, Y]] },
      { id: 'r24', name: 'Bedroom 3', type: 'bedroom', poly: [[E, -Y], [X, -Y], [X, 550], [E, 550]] },
    ],
    stairs,
  }];
  return p;
}

/**
 * The storey and a half with a purlin (*ås*) per roof side under the rafters (docs/roofs.md, Ridge beam and purlins): shallower
 * rafters (45 × 145) and a lighter ridge beam. The bedroom walls upstairs carry a post of each purlin, so the open
 * living and kitchen below gets a short wall under each of them, in line with the walls above (a pantry wall and the
 * end of the kitchen): stacked walls carry the posts down to the slab.
 * @returns {HouseProject}
 */
export function storeyAndHalfPurlins() {
  const p = storeyAndHalf();
  p.name = 'Storey and a half with purlins (åsar, 1½-plan)';
  p.building.roof = { ...p.building.roof, purlins: 1 };
  p.building.roof = { ...p.building.roof, pitch: 40, rafter: '45x170' };   // headroom under the purlins; 170 rafters keep the sloping ceiling insulated enough for 11.4 m
  // walls under j1 and j3 upstairs carry the purlin posts: three rooms along the back with open passages between them
  const X = 5700, Y = 3600, W = -2450, E = 2935;
  p.building.walls = [...p.building.walls.filter((w) => w.id !== 'i5'), { id: 'i5', a: [E, Y], b: [E, 0], exterior: false }, { id: 'i6', a: [W, Y], b: [W, 0], exterior: false }];
  p.building.openings.push(opening('p2', 'i6', 'door', 1000, 1100, 2100, { product: 'passage' }));
  p.building.rooms = [...p.building.rooms.filter((r) => !['r4', 'r6'].includes(r.id)),
    { id: 'r4', name: 'Dining and living', type: 'living', poly: [[W, 0], [E, 0], [E, Y], [W, Y]] },
    { id: 'r7', name: 'Family room', type: 'living', poly: [[-X, 0], [W, 0], [W, Y], [-X, Y]] },
    { id: 'r6', name: 'Kitchen', type: 'kitchen', poly: [[E, 0], [X, 0], [X, Y], [E, Y]] }];
  // the purlin posts stand on the hall walls: the office is entered from the family room, clear of them
  p.building.openings = p.building.openings.map((o) => (o.id === 'd4' ? { ...o, wall: 'i1', centre: -4050 } : o.id === 'd2' ? { ...o, centre: 0 } : o.id === 'd3' ? { ...o, hinge: 'right' } : o));   // d3: room beside its handle (rooms.handle)
  // the bathroom door 100 mm towards the hall: the heavier header for sk 3 then still fits beside the post
  p.building.openings = p.building.openings.map((o) => (o.id === 'd5' ? { ...o, centre: -700 } : o));
  return p;
}

/**
 * A storey and a half with rafters on the floor (*sparrtak med bjälklaget som dragband*, docs/variants.md): the
 * rafter feet stand on the floor joists of the upper storey, which take their thrust as ties – no ridge beam, no
 * posts. Knee walls 1200 inside the eaves, 40° (the rafters from the eaves to the ridge in one stock length), two
 * bedrooms in the gables, the bathroom behind the landing; the doors near the middle, where the ceiling is high
 * enough. A front dormer over bedroom 2 gives it a window to the south.
 * @returns {HouseProject}
 */
export function storeyAndHalfTie() {
  const p = storeyAndHalf(), U = p.building.storeys[0];
  p.name = 'Storey and a half, rafters on the floor (sparrtak, 1½-plan)';
  p.building.roof = { ...p.building.roof, pitch: 40, overhang: 350, structure: 'rafter_tie', collar: true };   // collar ties under a flat ceiling (hanbjälkar)
  // the bathroom beside bedroom 2 under a rear dormer: the only place in the middle of this roof where a shower and a
  // person fit is under the ridge or a dormer (1.9 m of headroom ends 1.25 m from the ridge); clear of the stairs opening
  const X = 5700, Y = 3600, W = -2160, E = 2935, BW = -4100, BE = -1030, int = (id, a, b) => ({ id, a, b, exterior: false });
  U.walls = [...U.walls.filter((w) => w.exterior), int('j1', [W, -Y], [W, 950]), int('j3', [E, Y], [E, -Y]), int('j5', [BW, 950], [E, 950]), int('j6', [BW, 950], [BW, Y]), int('j7', [BE, Y], [BE, 950])];
  U.openings = [
    opening('w21', 'west2', 'window', -800, 900, 1100),      // bedroom 2, gable windows
    opening('w22', 'west2', 'window', 800, 900, 1100),
    opening('w23', 'east2', 'window', -800, 900, 1100),      // bedroom 3
    opening('w24', 'east2', 'window', 800, 900, 1100),
    opening('d21', 'j1', 'door', 1730, 800, 2000),            // bedroom 2 (y = 405), clear of the double bed under the slope
    opening('d22', 'j3', 'door', -250, 900, 2000),            // bedroom 3
    opening('d23', 'j5', 'door', -1005, 800, 2000),           // bathroom (x = -1580), from the west end of the landing
    opening('d24', 'j5', 'door', 1175, 800, 2000),            // storage (x = 600)
  ];
  U.rooms = [
    { id: 'r21', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [W, -Y], [W, 950], [BW, 950], [BW, Y], [-X, Y]] },
    { id: 'r22', name: 'Landing', type: 'hall', poly: [[W, -Y], [E, -Y], [E, 950], [W, 950]] },
    { id: 'r23', name: 'Bathroom', type: 'bathroom', poly: [[BW, 950], [BE, 950], [BE, Y], [BW, Y]] },
    { id: 'r25', name: 'Storage', type: 'storage', poly: [[BE, 950], [E, 950], [E, Y], [BE, Y]] },
    { id: 'r24', name: 'Bedroom 3', type: 'bedroom', poly: [[E, -Y], [X, -Y], [X, Y], [E, Y]] },
  ];
  // dormers with a shed roof (takkupa): width centre to centre of the cheeks, the window in the front. The rear one over
  // the bathroom (its roof meets the roof at the bathroom wall), the front one over bedroom 3, the smaller bedroom;
  // both clear of the stairs opening and of each other along the ridge (the trimmers run over both sides of the roof)
  U.dormers = [{ id: 'k1', wall: 'north2', centre: 2780, width: 2280, window: { width: 600, height: 700, sill: 800 } },
    { id: 'k2', wall: 'south2', centre: 3890, width: 1560, window: { width: 900, height: 1000, sill: 800 } }];
  return p;
}

/**
 * A storey and a half on attic trusses (*vindsstolar*, docs/variants.md): 12.0 × 8.4 m, 42°. The trusses span free from
 * eaves to eaves, so no wall of the ground storey carries the floor; the stair runs up between two trusses, parallel
 * to them. The bathroom upstairs lies under the ridge, where there is headroom.
 * @returns {HouseProject}
 */
export function storeyAndHalfAttic() {
  const p = storeyAndHalfTie(), X = 6000, Y = 4200, W = -1500, E = 1300, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  p.name = 'Storey and a half on attic trusses (vindsstolar, 1½-plan)';
  p.building.roof = { ...p.building.roof, pitch: 42, overhang: 400, structure: 'attic_truss' };
  delete p.building.roof.collar;
  p.building.walls = [...box(X, Y), int('i1', [W, -Y], [W, 600]), int('i2', [E, -Y], [E, 600]), int('i3', [-X, 600], [E, 600]), int('i4', [E, -1900], [X, -1900]), int('i5', [E, -200], [3700, -200]), int('i6', [3700, -200], [3700, -1900])];
  p.building.openings = [
    opening('d1', 'south', 'door', 500, 1000, 2100),                          // front door into the hall
    opening('w1', 'south', 'window', -3750, 1600, 1300),                     // bedroom 1
    opening('w2', 'south', 'window', 3650, 600, 600, { sill: 1500 }),        // bathroom
    opening('d2', 'north', 'door', 2600, 2400, 2100),                        // patio door from the living room (x = -2600)
    opening('w3', 'north', 'window', -3400, 1600, 1100),                     // kitchen (x = 3400)
    opening('w4', 'west', 'window', -2500, 1400, 1300),                      // living (y = 2500)
    opening('w5', 'east', 'window', 200, 1200, 1100),                          // kitchen
    opening('d3', 'i3', 'door', 2600, 900, 2100, { hinge: 'right' }),                             // hall → living (x = 250)
    opening('w7', 'west', 'window', 1800, 1200, 1300),                       // bedroom 1 (y = -1800)
    opening('d4', 'i1', 'door', 1750, 900, 2100, { hinge: 'right' }),                             // bedroom 1 (y = -50), behind the top of the flight
    opening('d5', 'i2', 'door', -900, 900, 2100),                             // bathroom (y = -2700)
    opening('d7', 'i2', 'door', 750, 900, 2100),                              // laundry (y = -1050)
  ];
  p.building.rooms = [
    { id: 'r1', name: 'Bedroom 1', type: 'bedroom', poly: [[-X, -Y], [W, -Y], [W, 600], [-X, 600]] },
    { id: 'r2', name: 'Hall', type: 'hall', poly: [[W, -Y], [E, -Y], [E, 600], [W, 600]] },
    { id: 'r3', name: 'Bathroom', type: 'bathroom', poly: [[E, -Y], [X, -Y], [X, -1900], [E, -1900]] },
    { id: 'r5', name: 'Laundry and heat pump', type: 'laundry', poly: [[E, -1900], [3700, -1900], [3700, -200], [E, -200]] },
    { id: 'r4', name: 'Living room', type: 'living', poly: [[-X, 600], [800, 600], [800, Y], [-X, Y]] },
    { id: 'r6', name: 'Kitchen', type: 'kitchen', poly: [[3700, -1900], [X, -1900], [X, Y], [800, Y], [800, 600], [E, 600], [E, -200], [3700, -200]] },
  ];
  p.building.storeys = [{
    id: 'upper', wallHeight: 1200,
    walls: [...box(X, Y).map((w) => ({ ...w, id: `${w.id}2` })), int('j1', [W, -Y], [W, Y]), int('j2', [E, -Y], [E, Y]), int('j3', [E, 700], [3500, 700]), int('j4', [3500, 700], [3500, -Y])],
    openings: [
      opening('w21', 'west2', 'window', -900, 1000, 1100),     // bedroom 2, gable windows
      opening('w22', 'west2', 'window', 900, 1000, 1100),
      opening('w23', 'east2', 'window', -900, 1000, 1100),     // bedroom 3
      opening('w24', 'east2', 'window', 900, 1000, 1100),
      opening('d21', 'j1', 'door', 900, 900, 2000),            // bedroom 2 (y = 900), beside the top of the stair
      opening('d22', 'j2', 'door', 1240, 800, 2000),           // bedroom 3 (y = 1240)
      opening('d23', 'j2', 'door', -100, 800, 2000),           // bathroom (y = -100)
    ],
    rooms: [
      { id: 'r21', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [W, -Y], [W, Y], [-X, Y]] },
      { id: 'r22', name: 'Landing', type: 'hall', poly: [[W, -Y], [E, -Y], [E, Y], [W, Y]] },
      { id: 'r23', name: 'Bathroom', type: 'bathroom', poly: [[E, -Y], [3500, -Y], [3500, 700], [E, 700]] },
      { id: 'r24', name: 'Bedroom 3', type: 'bedroom', poly: [[3500, -Y], [X, -Y], [X, Y], [E, Y], [E, 700], [3500, 700]] },
    ],
    stairs: { x0: -1452, y0: -2830, x1: -412, y1: 340, top: 'y1' },
  }];
  return p;
}

/**
 * The reference house on a crawl space (krypgrund) instead of a slab: a timber floor 800 mm above the ground.
 * @returns {HouseProject}
 */
export function crawlHouse() {
  const p = referenceHouse();
  p.name = 'House on a crawl space (krypgrund)';
  p.building.foundation = { kind: 'crawl' };
  // a raised heel (förhöjd takfot, variants.md): the loose-fill keeps its depth over the eaves wall; OSB on the studs for
  // the racking of the higher roof
  Object.assign(p.building, { sheathing: 'osb' }); p.building.roof.heel = 300;
  return p;
}

/**
 * The house of crawlHouse() on an unheated basement (källare) in a slope: the plot falls 6 m over its 30 m from west to
 * east, so on the east side the basement has a door and windows at the level of the ground (suterräng). @returns {HouseProject}
 */
export function basementHouse() {
  const p = crawlHouse();
  p.name = 'House on a basement in a slope (källare, suterräng)';
  p.building.foundation = /** @type {any} */ ({ kind: 'basement', clear: 2400, groundwater: false });
  p.site = /** @type {any} */ ({ ...p.site, floorLevel: 132.5, plot: { width: 30000, depth: 36000, levels: { sw: 134, se: 128, ne: 128, nw: 134 } } });
  return p;
}

/** The reference house under a hip roof (valmat tak). @returns {HouseProject} */
export function hipHouse() {
  const p = referenceHouse();
  p.name = 'House with a hip roof (valmat tak)';
  p.building.roof.shape = 'hip'; p.building.roof.pitch = 22;
  return p;
}

/**
 * An L-shaped house (*vinkelhus*) under a hip roof: the reference house with a wing of 7 × 5 m on the north side, in
 * line with its east wall, a family room in the wing open to the kitchen. @returns {HouseProject}
 */
export function lHouse() {
  const p = referenceHouse(), B = p.building;
  p.name = 'L-shaped house with a hip roof (vinkelhus)';
  Object.assign(B.roof, { shape: 'hip', pitch: 22 });
  const ext = (id, a, b) => ({ id, a, b, exterior: true });
  B.walls = [ext('south', [-6000, -5000], [6000, -5000]), ext('east', [6000, -5000], [6000, 10000]), ext('north2', [6000, 10000], [-1000, 10000]), ext('wing', [-1000, 10000], [-1000, 5000]),
    ext('north', [-1000, 5000], [-6000, 5000]), ext('west', [-6000, 5000], [-6000, -5000]), ...B.walls.filter((w) => !w.exterior), { id: 'i7', a: [-1000, 5000], b: [6000, 5000], exterior: false }];
  const at = { d2: ['north', 0], w5: ['east', -5000], w6: ['east', 0] };
  B.openings = B.openings.filter((o) => o.id !== 'w4').map((o) => (at[o.id] ? { ...o, wall: at[o.id][0], centre: at[o.id][1] } : o));
  B.openings.push(opening('w9', 'east', 'window', 5000, 1600, 1300), opening('w10', 'north2', 'window', -1800, 1600, 1300), opening('w11', 'north2', 'window', 2000, 1600, 1300),
    opening('w12', 'wing', 'window', 0, 1000, 1300), opening('p2', 'i7', 'door', 1000, 1800, 2100, { product: 'passage' }));
  B.rooms.push({ id: 'r7', name: 'Family room', type: 'living', poly: [[-1000, 5000], [6000, 5000], [6000, 10000], [-1000, 10000]] });
  return p;
}

/**
 * The L-shaped house under a gable roof with a valley (*vinkelhus med sadeltak*): gables at both ends of the main roof
 * and at the end of the wing, the roofs crossing in a valley (`roof.lRoof: 'valley'`, hipl.js), 27°.
 * @returns {HouseProject}
 */
export function lGableHouse() {
  const p = lHouse();
  p.name = 'L-shaped house with a gable roof and a valley';
  Object.assign(p.building.roof, { shape: 'gable', lRoof: 'valley', pitch: 27 });
  return p;
}

/** The reference house under a mono-pitch roof (pulpettak) of sheet metal, high at the back. @returns {HouseProject} */
export function monoHouse() {
  const p = referenceHouse();
  p.name = 'House with a mono-pitch roof (pulpettak)';
  Object.assign(p.building.roof, { shape: 'mono', high: 'c1', pitch: 14, covering: 'sheet_metal' });
  p.building.sheathing = 'osb';                                                // the wind on the high wall and the slope behind it (stability.js)
  return p;
}

/** The names of the templates: shown in the language of the app; a name the user gave stays as it is. */
const TEMPLATE_NAMES = new Set([
  'Garden shed',
  'Carport for two cars (30 m²)',
  'Reference house (1 storey, 120 m²)',
  'Annex to live in (komplementbostadshus, 30 m²)',
  'Garage (30 m², unheated)',
  'Extension against an existing house (15 m²)',
  'Extension with a lean-to roof (15 m²)',
  'Two-storey house (2 × 82 m²)',
  'Two-storey house with an overhang (utkragning)',
  'Storey and a half on attic trusses (vindsstolar, 1½-plan)',
  'Storey and a half (1½-plan, 82 + 82 m²)',
  'Storey and a half with purlins (åsar, 1½-plan)',
  'Storey and a half, rafters on the floor (sparrtak, 1½-plan)',
  'House on a crawl space (krypgrund)',
  'House on a basement in a slope (källare, suterräng)',
  'House with a hip roof (valmat tak)',
  'L-shaped house with a hip roof (vinkelhus)',
  'L-shaped house with a gable roof and a valley',
  'House with a mono-pitch roof (pulpettak)',
  'Bungalow with a storage loft, Torsby (passive-house level, 100 m²)',
]);
/** @param {string} name @param {(s: string) => string} t */
export const projectName = (name, t) => (TEMPLATE_NAMES.has(name) ? t(name) : name);

/**
 * Bring a loaded document to the current version and fill in what is missing. Never drops user data: unknown
 * fields stay where they are.
 * @param {any} doc @returns {Project}
 */
export function normalise(doc) {
  doc = sanitize(doc);
  if (doc?.purchase) doc.purchase = normalisePurchase(doc.purchase);
  if (doc && typeof doc === 'object' && (doc.kind === 'house' || doc.building?.walls)) return normaliseHouse(doc);
  if (doc && typeof doc === 'object' && doc.kind === 'carport') return normaliseCarport(doc);
  return normaliseShed(doc);
}

/** A carport: what is missing from the template, nothing dropped. @param {any} doc @returns {Project} */
function normaliseCarport(doc) {
  const base = carport();
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const B = { ...base.building, ...(doc.building ?? {}) };
  B.foundation = { ...base.building.foundation, ...(doc.building?.foundation ?? {}) };
  B.roof = { ...base.building.roof, ...(doc.building?.roof ?? {}) };
  B.openings = [];                 // no walls to put them in
  return { ...doc, version: VERSION, kind: 'carport', name: doc.name ?? base.name, settings: moved({ ...base.settings, ...(doc.settings ?? {}) }), site: boundedSite({ ...base.site, ...(doc.site ?? {}) }, base.site), heated: false, building: boundedBuilding(B, base.building), pins: pinsOf(doc) };
}

/** The prices and boards of the user (analysis/purchase.js): the shapes the page counts on, the values as they are. @param {any} p */
function normalisePurchase(p) {
  if (typeof p !== 'object' || Array.isArray(p)) return {};
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  return { ...p, prices: obj(p.prices) ? Object.fromEntries(Object.entries(p.prices).filter(([, x]) => obj(x))) : {},
    stock: (Array.isArray(p.stock) ? p.stock : []).filter(obj).map((s, i) => ({ ...s, id: String(s.id ?? `s${i + 1}`), group: String(s.group ?? ''), section: String(s.section ?? '') })) };
}

/** Building types and names of older projects: the friggebod and the attefall buildings are gone since 1 December 2025. */
const OLD_TYPES = { friggebod: 'complement', attefall: 'complement', attefall_extension: 'extension' };
const moved = (settings) => ({ ...settings, buildingType: OLD_TYPES[settings.buildingType] ?? settings.buildingType });

/** The objects of a list; what is no list is the template's. @param {any} x @param {any[]} [or] @returns {any[]} */
const listOf = (x, or = []) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : or);
/** @param {any} doc */
const pinsOf = (doc) => (Array.isArray(doc.pins) ? doc.pins.filter((p) => p && typeof p === 'object') : []);

/** @param {any} doc */
function normaliseHouse(doc) {
  const base = referenceHouse();
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const B = doc.building ?? {}, b = { ...base.building, ...B };
  b.buildUps = { ...base.building.buildUps, ...(B.buildUps ?? {}) };
  b.foundation = { ...base.building.foundation, ...(B.foundation ?? {}) };
  b.roof = { ...base.building.roof, ...(B.roof ?? {}) };
  b.walls = listOf(B.walls, base.building.walls).map((w, i) => ({ id: w.id ?? `wall${i + 1}`, ...w, exterior: !!w.exterior }));
  b.openings = listOf(B.openings, base.building.openings).map((o, i) => ({ id: o.id ?? `o${i + 1}`, ...o, header: o.header ?? 'auto' }));
  b.rooms = listOf(B.rooms).map((r, i) => ({ id: r.id ?? `r${i + 1}`, ...r }));
  if (Array.isArray(B.storeys)) b.storeys = listOf(B.storeys).map((S, k) => ({ ...S, id: S.id ?? `storey${k + 2}`, walls: listOf(S.walls).map((w, i) => ({ id: w.id ?? `s${k + 2}wall${i + 1}`, ...w, exterior: !!w.exterior })), openings: listOf(S.openings).map((o, i) => ({ id: o.id ?? `s${k + 2}o${i + 1}`, ...o, header: o.header ?? 'auto' })), rooms: listOf(S.rooms).map((r, i) => ({ id: r.id ?? `s${k + 2}r${i + 1}`, ...r })) }));
  return { ...doc, version: VERSION, kind: 'house', name: doc.name ?? base.name, settings: moved({ ...base.settings, ...(doc.settings ?? {}) }), site: boundedSite({ ...base.site, ...(doc.site ?? {}) }, base.site), heated: doc.heated ?? base.heated, building: boundedBuilding(b, base.building), pins: pinsOf(doc).map((p, i) => ({ id: p.id ?? `pin${i + 1}`, ...p })) };
}

/** @param {any} doc */
function normaliseShed(doc) {
  const base = gardenShed();
  if (!doc || typeof doc !== 'object') return base;
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const b = { ...base.building, ...(doc.building ?? {}) };
  b.foundation = { ...base.building.foundation, ...(doc.building?.foundation ?? {}) };
  b.roof = { ...base.building.roof, ...(doc.building?.roof ?? {}) };
  b.openings = listOf(doc.building?.openings, base.building.openings).map((o, i) => ({ id: o.id ?? `o${i + 1}`, ...o, header: o.header ?? 'auto' }));
  return { ...doc, version: VERSION, kind: 'shed', name: doc.name ?? base.name, settings: moved({ ...base.settings, ...(doc.settings ?? {}) }), site: boundedSite({ ...base.site, ...(doc.site ?? {}) }, base.site), heated: doc.heated ?? base.heated, building: boundedBuilding(b, base.building), pins: pinsOf(doc) };
}

/**
 * A bungalow with a storage loft (*enplansvilla med förvaringsvind*) in Torsby (Värmland), built towards passive-house
 * level (docs/variants.md, Bungalow, Torsby): 13.2 × 8.8 m outside the framing, ± 100 m² inside the exterior walls,
 * one storey under factory trusses at 35° with a storage floor on raised joists over the bottom chords between the
 * web feet, reached by an insulated loft ladder (*vindstrappa*) from the hall. Living and kitchen open to the west and
 * south, three bedrooms, an accessible bathroom, a laundry with the heat pump off the hall, a storage room. Walls
 * 45 × 195 + 45 × 195 crossed + service cavity 45 × 70 (460 mm of mineral wool, U ≈ 0.10), 600 mm loose-fill on the ceiling,
 * 400 mm EPS under the slab, windows and doors U 0.8, q50 0.3, FTX and an air/water heat pump. Snow and wind of
 * Torsby (rules/climate.yaml, verify), the main windows to the south. Interior doors 10M (a free passage over
 * 0.8 m for accessibility, BFS 2024:12); the loft hatch in the ceiling of the hall (y 800 … 2000), its ladder down towards the corridor.
 * @returns {HouseProject}
 */
export function bungalowTorsby() {
  const p = referenceHouse(), X = 6600, Y = 4400, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  const W = { living: -700, beds: 3100, kitchen: -3100, hall: -1000, bath: 1250, bed3: 3650, store: 5000, cS: -700, cN: 700 };
  const passive = (kind, width) => (kind === 'window' ? 'window_passive' : width >= 1500 ? 'patio_door_passive' : 'door_passive');
  const ext = (id, wall, kind, centre, width, height, extra = {}) => opening(id, wall, kind, centre, width, height, { product: passive(kind, width), ...extra });
  p.name = 'Bungalow with a storage loft, Torsby (passive-house level, 100 m²)';
  p.site = { ...p.site, municipality: 'Torsby', snowLoad: 3.5, windSpeed: 24, terrain: 'III', heating: 'air_water_heat_pump', ventilation: 'ftx', q50: 0.3, north: 0 };
  Object.assign(p.building, {
    wallHeight: 2500,
    buildUps: { exterior: 'wall_passive_460', interior: 'interior_70' },   // U ≈ 0.10: the crossed layer as deep as the studs
    foundation: { kind: 'slab', eps: 400 },
    headers: 'solid',   // made on site: 2–4 plies of 45 on edge screwed together, no glulam (limträ)
    // built by the owner, no plywood and no factory trusses: rafter pairs on the ceiling joists (sparrtak, the joists are
    // the ties) with bolted collar ties, a cold attic with the loose-fill on the ceiling, a raised foot (heel blocks,
    // chosen by the generator) so it keeps its depth over the eaves walls; rafters of 6 m, so the eaves overhang 350
    roof: { shape: 'gable', pitch: 35, overhang: 350, covering: 'concrete_tiles', ridge: 'x', structure: 'rafter_tie', collar: true, insulation: 600, loft: { hatch: [850, 1400] },
      // the thick walls bring the inside face in, so the auto choice would take a lower heel block and 45 × 195 joists,
      // whose nailing plates at the heel and the butt joints do not hold the thrust: the deep ones are chosen
      ceilingJoist: '45x220', raisedFoot: 195 },   // the hatch in the hall: across the corridor there is no room to stand before the ladder
    walls: [
      // OSB on the two gables: the wind along them would use nearly all of the wind barrier board (stability.js)
      ...box(X, Y).map((w) => (['east', 'west'].includes(w.id) ? { ...w, sheathing: 'osb' } : w)),
      // the walls along the ridge carry the ceiling joists (45 × 95, load-bearing): i1 from the hall to the east gable,
      // i2 from the west gable to the hall (the kitchen opens to the living room through a passage), i3
      int('i1', [W.hall, W.cS], [X, W.cS], { buildUp: 'interior_95' }),      // living (a short piece) and bedrooms 1, 2 | corridor
      int('i2', [-X, W.cN], [W.hall, W.cN], { buildUp: 'interior_95' }),     // kitchen and laundry | living and hall
      int('i3', [W.bath - 130, W.cN], [X, W.cN], { buildUp: 'interior_95' }),   // bathroom, bedroom 3 | corridor; 130 mm past i6, so that it carries the joist beside the loft hatch
      int('i4', [W.kitchen, W.cN], [W.kitchen, Y]),            // kitchen | laundry
      int('i5', [W.hall, W.cN], [W.hall, Y]),                  // laundry | hall
      int('i6', [W.bath, W.cN], [W.bath, Y]),                  // hall | bathroom
      int('i7', [W.bed3, W.cN], [W.bed3, Y]),                  // bathroom | bedroom 3
      int('i8', [W.living, -Y], [W.living, W.cS]),             // living | bedroom 1
      int('i9', [W.beds, -Y], [W.beds, W.cS]),                 // bedroom 1 | bedroom 2
      int('i10', [W.store, W.cS], [W.store, W.cN]),            // corridor | storage
    ],
    openings: [
      ext('d1', 'north', 'door', -125, 1000, 2100),                         // front door into the hall (x = 125)
      ext('w1', 'south', 'window', -4900, 1600, 1300),                      // living
      ext('d2', 'south', 'door', -2200, 2400, 2100),                        // patio door from the living room
      ext('w2', 'south', 'window', 1200, 1400, 1300),                       // bedroom 1
      ext('w3', 'south', 'window', 4800, 1400, 1300),                       // bedroom 2
      ext('w4', 'west', 'window', 2600, 1600, 1300),                        // living (y = −2600)
      ext('w5', 'north', 'window', 4750, 1600, 1100),                       // kitchen (x = −4750)
      ext('w6', 'north', 'window', 2050, 600, 600, { sill: 1500 }),         // laundry (x = −2050)
      ext('w7', 'north', 'window', -2450, 600, 600, { sill: 1500 }),        // bathroom (x = 2450)
      ext('w8', 'east', 'window', 2550, 1200, 1300),                        // bedroom 3 (y = 2550)
      ext('w9', 'east', 'window', -2550, 1000, 1300),                       // bedroom 2 (y = −2550)
      opening('d3', 'i5', 'door', 0, 1000, 2100, { hinge: 'right' }),        // laundry, from the hall (y = 2550); hinged so the leaf passes a wheelchair
      opening('d4', 'i6', 'door', 0, 1000, 2100, { hinge: 'right' }),        // bathroom, from the hall; hinged so the leaf passes a wheelchair
      opening('d5', 'i3', 'door', 465, 900, 2100),                           // bedroom 3, from the corridor (x = 4325, between i7 and i10; 9M: the load-bearing wall needs room for the jack studs)
      opening('d6', 'i1', 'door', -2300, 1000, 2100),                        // bedroom 1, from the corridor (x = 500)
      opening('d7', 'i1', 'door', 1500, 1000, 2100, { hinge: 'right' }),                         // bedroom 2 (x = 4300)
      opening('d8', 'i10', 'door', 0, 800, 2100),                            // storage
      opening('p1', 'i2', 'door', -950, 2100, 2100, { product: 'passage' }),  // kitchen | living: an open passage (x = −4750), no door
    ],
    rooms: [
      { id: 'r1', name: 'Living room', type: 'living', poly: [[-X, -Y], [W.living, -Y], [W.living, W.cS], [W.hall, W.cS], [W.hall, W.cN], [-X, W.cN]] },
      { id: 'r9', name: 'Kitchen', type: 'kitchen', poly: [[-X, W.cN], [W.kitchen, W.cN], [W.kitchen, Y], [-X, Y]] },
      { id: 'r2', name: 'Hall', type: 'hall', poly: [[W.hall, W.cS], [W.store, W.cS], [W.store, W.cN], [W.bath, W.cN], [W.bath, Y], [W.hall, Y]] },
      { id: 'r3', name: 'Laundry and heat pump', type: 'laundry', poly: [[W.kitchen, W.cN], [W.hall, W.cN], [W.hall, Y], [W.kitchen, Y]] },
      { id: 'r4', name: 'Bathroom', type: 'bathroom', poly: [[W.bath, W.cN], [W.bed3, W.cN], [W.bed3, Y], [W.bath, Y]] },
      { id: 'r5', name: 'Bedroom 3', type: 'bedroom', poly: [[W.bed3, W.cN], [X, W.cN], [X, Y], [W.bed3, Y]] },
      { id: 'r6', name: 'Bedroom 1', type: 'bedroom', poly: [[W.living, -Y], [W.beds, -Y], [W.beds, W.cS], [W.living, W.cS]] },
      { id: 'r7', name: 'Bedroom 2', type: 'bedroom', poly: [[W.beds, -Y], [X, -Y], [X, W.cS], [W.beds, W.cS]] },
      { id: 'r8', name: 'Storage', type: 'storage', poly: [[W.store, W.cS], [X, W.cS], [X, W.cN], [W.store, W.cN]] },
    ],
  });
  return p;
}
