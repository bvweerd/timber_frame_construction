// The order of the build sequence. Every step a generator writes has a place in this list, so the order on paper does not
// depend on the order in which the program works a house out. A step is written once, by `b.step(id, text)`; steps with the
// same id stay in the order they were written.
//
// The title of a step (its text up to the first mark) is the key under which the building site keeps its tick
// (analysis/progress.js): the order here can change freely, a title only with a good reason.
export const STEP_ORDER = Object.freeze([
  // the ground
  'setting_out', 'existing', 'slope', 'excavation', 'basement_trench', 'basement_footing', 'pipes_slab', 'stove_air', 'edge', 'hold_down_pads', 'reinforcement', 'slab_heating', 'around_edge', 'pour',
  'basement_walls', 'basement_floor', 'basement_outside', 'cellar_noggins', 'basement_house_floor',
  'footing', 'crawl', 'pipes_crawl', 'crawl_noggins', 'crawl_floor', 'shed_pads', 'piers', 'floor',
  // the frame and the roof, until the house is closed
  'posts', 'beams', 'stud_ends', 'walls', 'floor_beam', 'upper_floor', 'joint_floor', 'ledger', 'wind_bracing', 'roof', 'knee_braces', 'dormers', 'joint_tops', 'lean_roof', 'close_eaves', 'chimney', 'weathertight', 'gutter', 'windows', 'cladding', 'wall_ladder', 'level_joint', 'garage_door', 'openings',
  // the envelope from the inside: closed and tested before anything stands in its way
  'loft', 'moisture', 'fire', 'insulation', 'ceiling', 'inside', 'airtight', 'service',
  // the rooms
  'interior_walls', 'pipes_inside', 'heating_pipes', 'noggins', 'ceiling_battens', 'electrical', 'ceiling_boards', 'finishing',
  'stairs', 'railing', 'floor_heating', 'sauna', 'floors', 'heat_source', 'stove', 'terrace', 'final',
]);

const RANK = new Map(STEP_ORDER.map((id, i) => [id, i]));
/** The place of a step in the build sequence. @param {string} id @returns {number} */
export function stepRank(id) {
  const r = RANK.get(id);
  if (r === undefined) throw new Error(`build step "${id}" has no place in core/steporder.js`);
  return r;
}
