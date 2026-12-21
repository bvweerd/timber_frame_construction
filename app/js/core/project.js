// The project: the design the user edits, as a JSON document (save, load, share). The generators derive the framing
// from it; nothing in here is generated. See docs/plan.md §6.
//
// Two kinds:
// - shed: one rectangular building with four walls (front, back, left, right), a gable roof and piers – the
//   reference building of the port from Buildplans (phase 1);
// - house: a floor plan in the floor format of home_electrical_plans (docs/plan.md §4) – walls as lines, openings on
//   a wall, rooms – with build-ups per wall, a slab on ground and the roof settings (phase 2).
// Openings have the same form in both: a wall id and an offset of the centre from the middle of the wall.

export const VERSION = 2;

/** Walls of a rectangular building. u runs along the wall (front/back: +x, left/right: +y), seen from outside for the front. */
export const WALLS = ['front', 'back', 'left', 'right'];

/**
 * Opening on a wall.
 * @typedef {{ id: string, wall: string, kind: 'door'|'window', centre: number, width: number, height?: number|null,
 *   sill?: number|null, hinge?: 'left'|'right', header?: 'auto'|'solid'|'glulam' }} Opening
 *   centre: offset of the centre from the middle of the wall (mm, along u); width/height: rough opening (mm);
 *   height null: the highest standard height that fits (door) · sill null: aligned with the door head (window).
 */

/**
 * A wall of a house plan (mm). Exterior walls: the line is the outside face of the outermost framed layer and the
 * walls form a closed loop (in either direction); interior walls: the line is the centre line, ending on another wall.
 * @typedef {{ id: string, a: number[], b: number[], exterior: boolean, buildUp?: string, loadBearing?: boolean }} Wall
 * @typedef {{ id: string, name: string, type?: string, poly: number[][] }} Room
 * @typedef {{ version: number, kind: 'house', name: string,
 *   settings: { buildingType: string, fastenerMaterial: string, safetyClass?: number },
 *   site: { snowLoad: number }, heated: boolean,
 *   building: { wallHeight: number, buildUps: { exterior: string, interior: string },
 *     foundation: { kind: 'slab' },
 *     roof: { shape: 'gable', pitch: number, overhang: number, covering: string, ridge: 'x'|'y', structure: 'trusses' },
 *     walls: Wall[], openings: Opening[], rooms: Room[] },
 *   pins: any[] }} HouseProject
 */

/**
 * @typedef {{ version: number, kind?: 'shed', name: string,
 *   settings: { buildingType: string, fastenerMaterial: string, safetyClass?: number },
 *   site: { snowLoad: number },
 *   heated?: boolean,
 *   building: { length: number, depth: number, wallHeight: number,
 *     foundation: { kind: 'piers' },
 *     roof: { shape: 'gable', pitch: number, overhang: number, covering: 'shingles' },
 *     openings: Opening[] },
 *   pins: any[] }} Project
 */

/** Limits of the settings in phase 1 (the UI uses them for its inputs; the generators warn outside them). */
export const LIMITS = {
  length: { min: 2400, max: 5000, step: 100 },   // longer needs joints in plates and boards (phase 2)
  depth: { min: 1800, max: 3600, step: 100 },     // deeper needs a mid support under the floor (phase 2)
  wallHeight: { min: 2150, max: 2500, step: 10 },
  pitch: { min: 14, max: 35, step: 1 },
  overhang: { min: 150, max: 500, step: 10 },
};

/**
 * The garden shed (*friggebod*) that is also the reference building: the default settings of Buildplans' `tuinhuis`
 * (3600 × 2500, door M9 in the middle of the front, a window M7 × M8 on both sides of it).
 * @returns {Project}
 */
export function friggebod() {
  const p = {
    version: VERSION,
    kind: /** @type {'shed'} */ ('shed'),
    name: 'Garden shed (friggebod)',
    settings: { buildingType: 'friggebod', fastenerMaterial: 'hot_dip_galvanised', safetyClass: 2 },
    site: { snowLoad: 2.0 },   // sk, kN/m² (EKS 13 tabell C-1 for the municipality)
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
        int('i3', [0, -Y], [0, 0]),            // hall | bathroom
        int('i4', [2000, -Y], [2000, 0]),      // bathroom | bedroom 2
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
        o('d4', 'i1', 'door', 4000, 1000, 2100),                     // bedroom 2
        o('d5', 'i2', 'door', 1500, 1000, 2100),                     // bedroom 1 (y = −1000)
        o('d6', 'i3', 'door', -1500, 1000, 2100),                    // bathroom (y = −4000 … from the hall)
      ],
      rooms: [
        { id: 'r1', name: 'Bedroom 1', type: 'bedroom', poly: [[-X, -Y], [-2000, -Y], [-2000, 0], [-X, 0]] },
        { id: 'r2', name: 'Hall', type: 'hall', poly: [[-2000, -Y], [0, -Y], [0, 0], [-2000, 0]] },
        { id: 'r3', name: 'Bathroom', type: 'bathroom', poly: [[0, -Y], [2000, -Y], [2000, 0], [0, 0]] },
        { id: 'r4', name: 'Bedroom 2', type: 'bedroom', poly: [[2000, -Y], [X, -Y], [X, 0], [2000, 0]] },
        { id: 'r5', name: 'Living and kitchen', type: 'living', poly: [[-X, 0], [X, 0], [X, Y], [-X, Y]] },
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
 * An attefallshus to live in (docs/variants.md): 5.9 × 4.8 m outside the framing, 29.6 m² outside the walls
 * (byggnadsarea ≤ 30 m²), ridge ≤ 4.0 m above the ground; living and kitchen, a bedroom and a bathroom; heated.
 * @returns {HouseProject}
 */
export function attefallshus() {
  const p = referenceHouse(), X = 2950, Y = 2400, int = (id, a, b) => ({ id, a, b, exterior: false });
  p.name = 'Attefallshus (30 m², to live in)';
  p.settings.buildingType = 'attefall';
  Object.assign(p.building, {
    buildUps: { exterior: 'wall_standard_170', interior: 'interior_70' },
    roof: { ...p.building.roof, pitch: 20, overhang: 400 },
    walls: [...box(X, Y), int('i1', [850, -Y], [850, Y]), int('i2', [850, 0], [X, 0])],
    openings: [
      opening('d1', 'south', 'door', -1500, 1000, 2100),
      opening('w1', 'south', 'window', -150, 1200, 1300),
      opening('w2', 'south', 'window', 1900, 600, 600, { sill: 1500 }),       // bathroom
      opening('w3', 'west', 'window', 0, 1600, 1300),
      opening('w4', 'north', 'window', 1500, 1200, 1100),                    // kitchen (x = −1500)
      opening('w5', 'north', 'window', -1900, 1000, 1300),                   // bedroom (x = 1900)
      opening('d2', 'i1', 'door', -1100, 1000, 2100),                        // bathroom
      opening('d3', 'i1', 'door', 1100, 1000, 2100),                         // bedroom
    ],
    rooms: [
      { id: 'r1', name: 'Living and kitchen', type: 'living', poly: [[-X, -Y], [850, -Y], [850, Y], [-X, Y]] },
      { id: 'r2', name: 'Bathroom', type: 'bathroom', poly: [[850, -Y], [X, -Y], [X, 0], [850, 0]] },
      { id: 'r3', name: 'Bedroom', type: 'bedroom', poly: [[850, 0], [X, 0], [X, Y], [850, Y]] },
    ],
  });
  return p;
}

/**
 * A garage as an attefall outbuilding (komplementbyggnad): 5.8 × 4.9 m outside the framing, 29.7 m² outside the walls,
 * unheated (service class 2), one-layer walls 45 × 95, sheet-metal roof; a sectional door 2500 wide under a header by
 * calculation in the eaves wall, a side door and a window.
 * @returns {HouseProject}
 */
export function garage() {
  const p = referenceHouse(), X = 2900, Y = 2450;
  p.name = 'Garage (attefall, 30 m², unheated)';
  p.settings.buildingType = 'attefall';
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
 * An extension against an existing house (attefallstillbyggnad ≤ 15 m²): 4.2 × 3.2 m outside the framing; the north
 * wall is the existing house wall (`existing: true`), not built – the new walls and the roof end on its face, the
 * ridge runs across it (the roof ends against the wall with a flashing). Heated; energy by the element U-values of
 * BBR 9:92 instead of the primary energy number.
 * @returns {HouseProject}
 */
export function extension() {
  const p = referenceHouse(), X = 2100, Y = 1600;
  p.name = 'Extension against an existing house (15 m²)';
  p.settings.buildingType = 'attefall_extension';
  const walls = box(X, Y);
  walls[2].existing = true;
  Object.assign(p.building, {
    roof: { ...p.building.roof, pitch: 27, overhang: 400, ridge: 'y' },
    walls,
    openings: [
      opening('d1', 'south', 'door', 0, 1800, 2100),                           // patio door to the garden
      opening('w1', 'east', 'window', -300, 1000, 1300),
      opening('w2', 'west', 'window', 300, 1000, 1300),
      opening('d2', 'north', 'door', 0, 1000, 2100),                           // through the existing wall (engineer)
    ],
    rooms: [{ id: 'r1', name: 'Garden room', type: 'living', poly: [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] }],
  });
  return p;
}

/**
 * A two-storey house (2-plan) of 9.6 × 7.2 m: on the ground storey the living room and kitchen across the back, a
 * bedroom, the hall with the stair and a bathroom at the front; upstairs three bedrooms, a bathroom and a landing. The
 * intermediate floor spans from the front and back walls to the load-bearing interior wall i1 (interior 95) in the
 * middle; the stairs opening lies in the front half of the floor (docs/variants.md).
 * @returns {HouseProject}
 */
export function twoStorey() {
  const p = referenceHouse(), X = 4800, Y = 3600, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  const up = (id) => `${id}2`;
  p.name = 'Two-storey house (2 × 69 m²)';
  Object.assign(p.building, {
    wallHeight: 2500,
    walls: [...box(X, Y), int('i1', [-X, 0], [X, 0], { buildUp: 'interior_95', loadBearing: true }), int('i2', [-1800, -Y], [-1800, 0]), int('i3', [2400, -Y], [2400, 0])],
    openings: [
      opening('d1', 'south', 'door', -500, 1000, 2100),                        // front door into the hall
      opening('w1', 'south', 'window', -3300, 1200, 1300),                     // bedroom 1
      opening('w2', 'south', 'window', 3600, 600, 600, { sill: 1500 }),        // bathroom
      opening('d2', 'north', 'door', 2400, 2400, 2100),                        // patio door (x = −2400)
      opening('w3', 'north', 'window', -3000, 1600, 1100),                     // kitchen (x = 3000)
      opening('w4', 'east', 'window', 1800, 1200, 1300),                       // kitchen
      opening('w5', 'west', 'window', -1800, 1200, 1300),                      // living (y = 1800)
      opening('d3', 'i1', 'door', -1100, 900, 2100),                           // hall → living
      opening('d4', 'i2', 'door', -800, 900, 2100),                            // bedroom 1
      opening('d5', 'i3', 'door', -800, 900, 2100),                            // bathroom
    ],
    rooms: [
      { id: 'r1', name: 'Bedroom 1', type: 'bedroom', poly: [[-X, -Y], [-1800, -Y], [-1800, 0], [-X, 0]] },
      { id: 'r2', name: 'Hall', type: 'hall', poly: [[-1800, -Y], [2400, -Y], [2400, 0], [-1800, 0]] },
      { id: 'r3', name: 'Bathroom', type: 'bathroom', poly: [[2400, -Y], [X, -Y], [X, 0], [2400, 0]] },
      { id: 'r4', name: 'Living and kitchen', type: 'living', poly: [[-X, 0], [X, 0], [X, Y], [-X, Y]] },
    ],
    storeys: [{
      id: 'upper', wallHeight: 2400,
      walls: [...box(X, Y).map((w) => ({ ...w, id: up(w.id) })), int('j1', [-1800, -Y], [-1800, Y]), int('j2', [-X, 0], [-1800, 0]), int('j3', [2400, -Y], [2400, Y]), int('j4', [2400, 0], [X, 0])],
      openings: [
        opening('w11', 'south2', 'window', -3300, 1200, 1300),                 // bedroom 2
        opening('w12', 'south2', 'window', 300, 1000, 1200),                   // landing
        opening('w13', 'south2', 'window', 3600, 600, 600, { sill: 1500 }),    // bathroom
        opening('w14', 'north2', 'window', 3300, 1200, 1300),                  // bedroom 3 (x = −3300)
        opening('w15', 'north2', 'window', -300, 1000, 1200),                  // landing
        opening('w16', 'north2', 'window', -3600, 1200, 1300),                 // bedroom 4 (x = 3600)
        opening('w17', 'east2', 'window', 1800, 1000, 1300),                   // bedroom 4
        opening('w18', 'west2', 'window', -1800, 1000, 1300),                  // bedroom 3 (y = 1800)
        opening('w19', 'west2', 'window', 1800, 1000, 1300),                   // bedroom 2 (y = −1800)
        opening('d11', 'j1', 'door', -2600, 900, 2100),                        // bedroom 2
        opening('d12', 'j1', 'door', 2600, 900, 2100),                         // bedroom 3
        opening('d13', 'j3', 'door', -2600, 900, 2100),                        // bathroom
        opening('d14', 'j3', 'door', 2600, 900, 2100),                         // bedroom 4
      ],
      rooms: [
        { id: 'r11', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [-1800, -Y], [-1800, 0], [-X, 0]] },
        { id: 'r12', name: 'Bedroom 3', type: 'bedroom', poly: [[-X, 0], [-1800, 0], [-1800, Y], [-X, Y]] },
        { id: 'r13', name: 'Landing', type: 'hall', poly: [[-1800, -Y], [2400, -Y], [2400, Y], [-1800, Y]] },
        { id: 'r14', name: 'Bathroom', type: 'bathroom', poly: [[2400, -Y], [X, -Y], [X, 0], [2400, 0]] },
        { id: 'r15', name: 'Bedroom 4', type: 'bedroom', poly: [[2400, 0], [X, 0], [X, Y], [2400, Y]] },
      ],
      // a straight stair along x in the living room, along the middle wall: it arrives upstairs at the west end of the
      // opening (x = −1030, 700 mm before wall j1) and runs down eastwards to x = 2470; the door d3 from the hall opens
      // under the top of the flight (about 2.4 m clear there) – stairs.js
      stairs: { x0: -1030, y0: 400, x1: 2140, y1: 1500 },
    }],
  });
  return p;
}

/**
 * A storey and a half (1½-plan) of 9.6 × 7.2 m: the ground storey of the two-storey house, upstairs knee walls of
 * 1200 mm under a 38° roof of rafters on a glulam ridge beam (a sloping ceiling); two bedrooms at the gables with
 * windows in the gables, a bathroom and the landing. The interior walls upstairs run up to the sloping ceiling.
 * @returns {HouseProject}
 */
export function storeyAndHalf() {
  const p = twoStorey(), X = 4800, Y = 3600, int = (id, a, b, extra = {}) => ({ id, a, b, exterior: false, ...extra });
  p.name = 'Storey and a half (1½-plan, 69 + 69 m²)';
  p.building.roof = { ...p.building.roof, pitch: 38, overhang: 400, structure: 'ridge_beam' };
  p.building.storeys = [{
    id: 'upper', wallHeight: 1200,
    walls: [...box(X, Y).map((w) => ({ ...w, id: `${w.id}2` })), int('j1', [-1800, -Y], [-1800, Y], { buildUp: 'interior_95' }), int('j3', [2400, Y], [2400, -Y], { buildUp: 'interior_95' }), int('j4', [2400, 0], [X, 0])],   // j3 from the back: its doors open into the rooms, clear of the stairs opening
    openings: [
      opening('w21', 'west2', 'window', -1400, 900, 1100, { gable: true }),    // bedroom 2 (y = 1400)
      opening('w22', 'west2', 'window', 1400, 900, 1100, { gable: true }),     // bedroom 2 (y = −1400)
      opening('w23', 'east2', 'window', 1300, 900, 1000, { gable: true }),     // bedroom 3 (y = 1300)
      opening('w24', 'east2', 'window', -1300, 600, 600, { gable: true }),     // bathroom (y = −1300)
      opening('d21', 'j1', 'door', 1500, 900, 2000),                           // bedroom 2
      opening('d22', 'j3', 'door', -1500, 900, 2000),                          // bedroom 3 (y = 1500; j3 runs from the back)
      opening('d23', 'j3', 'door', 1500, 900, 2000),                           // bathroom (y = −1500)
    ],
    rooms: [
      { id: 'r21', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [-1800, -Y], [-1800, Y], [-X, Y]] },
      { id: 'r22', name: 'Landing', type: 'hall', poly: [[-1800, -Y], [2400, -Y], [2400, Y], [-1800, Y]] },
      { id: 'r23', name: 'Bathroom', type: 'bathroom', poly: [[2400, -Y], [X, -Y], [X, 0], [2400, 0]] },
      { id: 'r24', name: 'Bedroom 3', type: 'bedroom', poly: [[2400, 0], [X, 0], [X, Y], [2400, Y]] },
    ],
    stairs: { x0: -1030, y0: 400, x1: 2140, y1: 1500 },
  }];
  return p;
}

/**
 * The storey and a half with a purlin (*ås*) per roof side under the rafters (docs/variants.md, Purlins): shallower
 * rafters (45 × 145) and a lighter ridge beam. The bedroom walls upstairs carry a post of each purlin, so the open
 * living and kitchen below gets a short wall under each of them, in line with the walls above (a pantry wall and the
 * end of the kitchen): stacked walls carry the posts down to the slab.
 * @returns {HouseProject}
 */
export function storeyAndHalfPurlins() {
  const p = storeyAndHalf();
  p.name = 'Storey and a half with purlins (åsar, 1½-plan)';
  p.building.roof = { ...p.building.roof, purlins: 1 };
  p.building.walls.push(
    { id: 'i4', a: [-1800, 3000], b: [-1800, 1700], exterior: false },     // under wall j1 upstairs
    { id: 'i5', a: [2400, 3000], b: [2400, 1700], exterior: false },       // under wall j3 upstairs
  );
  return p;
}

/**
 * A storey and a half with rafters on the floor (*sparrtak med bjälklaget som dragband*, docs/variants.md): the
 * rafter feet stand on the floor joists of the upper storey, which take their thrust as ties – no ridge beam, no
 * posts. Knee walls 1200 inside the eaves, 40° (the rafters from the eaves to the ridge in one stock length), two
 * bedrooms in the gables and the landing between them; the doors near the middle, where the ceiling is high enough.
 * @returns {HouseProject}
 */
export function storeyAndHalfTie() {
  const p = storeyAndHalf(), X = 4800, Y = 3600, U = p.building.storeys[0];
  p.name = 'Storey and a half, rafters on the floor (sparrtak, 1½-plan)';
  p.building.roof = { ...p.building.roof, pitch: 40, overhang: 350, structure: 'rafter_tie', collar: true };   // collar ties under a flat ceiling (hanbjälkar)
  U.walls = U.walls.filter((w) => w.id !== 'j4').map((w) => (w.buildUp === 'interior_95' ? (({ buildUp: _b, ...rest }) => rest)(w) : w));
  U.openings = [
    opening('w21', 'west2', 'window', -800, 900, 1100),      // bedroom 2, gable windows
    opening('w22', 'west2', 'window', 800, 900, 1100),
    opening('w23', 'east2', 'window', -800, 900, 1100),      // bedroom 3
    opening('w24', 'east2', 'window', 800, 900, 1100),
    opening('d21', 'j1', 'door', 300, 900, 2000),             // bedroom 2
    opening('d22', 'j3', 'door', 300, 900, 2000),             // bedroom 3
  ];
  // a front dormer with a shed roof over bedroom 2 (takkupa): width centre to centre of the cheeks, the window in its front
  U.dormers = [{ id: 'k1', wall: 'south2', centre: -2850, width: 1800, window: { width: 1200, height: 1000, sill: 800 } }];
  U.rooms = [
    { id: 'r21', name: 'Bedroom 2', type: 'bedroom', poly: [[-X, -Y], [-1800, -Y], [-1800, Y], [-X, Y]] },
    { id: 'r22', name: 'Landing', type: 'hall', poly: [[-1800, -Y], [2400, -Y], [2400, Y], [-1800, Y]] },
    { id: 'r24', name: 'Bedroom 3', type: 'bedroom', poly: [[2400, -Y], [X, -Y], [X, Y], [2400, Y]] },
  ];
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
  return p;
}

/**
 * Bring a loaded document to the current version and fill in what is missing. Never drops user data: unknown
 * fields stay where they are.
 * @param {any} doc @returns {Project}
 */
export function normalise(doc) {
  if (doc && typeof doc === 'object' && (doc.kind === 'house' || doc.building?.walls)) return normaliseHouse(doc);
  return normaliseShed(doc);
}

/** @param {any} doc @returns {HouseProject} */
function normaliseHouse(doc) {
  const base = referenceHouse();
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const B = doc.building ?? {}, b = { ...base.building, ...B };
  b.buildUps = { ...base.building.buildUps, ...(B.buildUps ?? {}) };
  b.foundation = { ...base.building.foundation, ...(B.foundation ?? {}) };
  b.roof = { ...base.building.roof, ...(B.roof ?? {}) };
  b.walls = (B.walls ?? base.building.walls).map((w, i) => ({ id: w.id ?? `wall${i + 1}`, ...w, exterior: !!w.exterior }));
  b.openings = (B.openings ?? base.building.openings).map((o, i) => ({ id: o.id ?? `o${i + 1}`, ...o, header: o.header ?? 'auto' }));
  b.rooms = (B.rooms ?? []).map((r, i) => ({ id: r.id ?? `r${i + 1}`, ...r }));
  if (Array.isArray(B.storeys)) b.storeys = B.storeys.map((S, k) => ({ ...S, id: S.id ?? `storey${k + 2}`, walls: (S.walls ?? []).map((w, i) => ({ id: w.id ?? `s${k + 2}wall${i + 1}`, ...w, exterior: !!w.exterior })), openings: (S.openings ?? []).map((o, i) => ({ id: o.id ?? `s${k + 2}o${i + 1}`, ...o, header: o.header ?? 'auto' })), rooms: (S.rooms ?? []).map((r, i) => ({ id: r.id ?? `s${k + 2}r${i + 1}`, ...r })) }));
  return { ...doc, version: VERSION, kind: 'house', name: doc.name ?? base.name, settings: { ...base.settings, ...(doc.settings ?? {}) }, site: { ...base.site, ...(doc.site ?? {}) }, heated: doc.heated ?? base.heated, building: b, pins: (doc.pins ?? []).map((p, i) => ({ id: p.id ?? `pin${i + 1}`, ...p })) };
}

/** @param {any} doc */
function normaliseShed(doc) {
  const base = friggebod();
  if (!doc || typeof doc !== 'object') return base;
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const b = { ...base.building, ...(doc.building ?? {}) };
  b.foundation = { ...base.building.foundation, ...(doc.building?.foundation ?? {}) };
  b.roof = { ...base.building.roof, ...(doc.building?.roof ?? {}) };
  b.openings = (doc.building?.openings ?? base.building.openings).map((o, i) => ({ id: o.id ?? `o${i + 1}`, ...o, header: o.header ?? 'auto' }));
  return { ...doc, version: VERSION, kind: 'shed', name: doc.name ?? base.name, settings: { ...base.settings, ...(doc.settings ?? {}) }, site: { ...base.site, ...(doc.site ?? {}) }, heated: doc.heated ?? base.heated, building: b, pins: doc.pins ?? [] };
}
