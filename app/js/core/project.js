// The project: the design the user edits, as a JSON document (save, load, share). The generators derive the framing
// from it; nothing in here is generated. See docs/plan.md §6.
//
// Phase 1: one rectangular building with four walls (front, back, left, right), openings on those walls, a gable
// roof and a pier foundation. Phase 2 replaces the rectangle with walls drawn in the editor; openings already
// reference a wall by id and sit at an offset along it, so they keep working.

export const VERSION = 1;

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
 * @typedef {{ version: number, name: string,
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
 * Bring a loaded document to the current version and fill in what is missing. Never drops user data: unknown
 * fields stay where they are.
 * @param {any} doc @returns {Project}
 */
export function normalise(doc) {
  const base = friggebod();
  if (!doc || typeof doc !== 'object') return base;
  if ((doc.version ?? 0) > VERSION) throw new Error(`Project version ${doc.version} is newer than this app (${VERSION}).`);
  const b = { ...base.building, ...(doc.building ?? {}) };
  b.foundation = { ...base.building.foundation, ...(doc.building?.foundation ?? {}) };
  b.roof = { ...base.building.roof, ...(doc.building?.roof ?? {}) };
  b.openings = (doc.building?.openings ?? base.building.openings).map((o, i) => ({ id: o.id ?? `o${i + 1}`, ...o, header: o.header ?? 'auto' }));
  return { ...doc, version: VERSION, name: doc.name ?? base.name, settings: { ...base.settings, ...(doc.settings ?? {}) }, site: { ...base.site, ...(doc.site ?? {}) }, heated: doc.heated ?? base.heated, building: b, pins: doc.pins ?? [] };
}
