// Which storeys have water floor heating, and what that means for their floor boards (floorheating.js does the rest).

import { onTimberFloor } from '../../core/ground.js';
/** Which floors get heating: 'slab' or 'timber' per storey (null: none). @param {any} h */
export function heatedFloors(h) {
  const F = h.project.building.floorHeating;
  if (!F || !h.project.heated) return [];
  return (h.levels ?? [h]).map((_, k) => (k ? F.upper : F.ground) ? (k || onTimberFloor(h.project) ? 'timber' : 'slab') : null);
}
/** The chipboard of a timber floor: grooved for the pipes where the storey has floor heating. */
export const floorBoardOf = (h, k) => (heatedFloors(h)[k] === 'timber' ? 'floor_chipboard_grooved_22' : 'floor_chipboard_22');
