// The finish of a room (room.finish: { floor, wall }) and its shower (room.shower: { drain, screen, recovery }): what the
// user chose, else the default of rules/services.yaml wet_rooms. Pure; the generator (generate/house/wetrooms.js), the
// furnishing, the plan and the panel read the same choice from here.

/** tiles: the whole floor (klinker); entry: a tiled zone in front of the exterior door; vinyl: wet room vinyl
 * (våtrumsmatta, membrane and finish in one); other: counted in the budget. */
export const FLOORS = ['tiles', 'entry', 'vinyl', 'other'];
/** tiles: every wall to the ceiling (kakel); shower: tiles in the shower to the ceiling, painted elsewhere; vinyl: wet room
 * vinyl on every wall (väggmatta); paint. */
export const WALLS = ['tiles', 'shower', 'vinyl', 'paint'];
export const DRAINS = ['round', 'linear'];
export const SCREENS = ['none', 'fixed', 'door'];
/** The wall of the plan the shower stands against (room.shower.wall), as the kitchen (room.kitchen). */
export const SIDES = ['front', 'back', 'left', 'right'];

/** Rooms with a shower: a bathroom unless the user chose only a bathtub. @param {any} room */
export const hasShower = (room) => /^bathroom/.test(room?.type ?? '') && room.bath !== 'tub';

/**
 * The floor and wall finish of a room. @param {any} room @param {any} W rules.services.wet_rooms
 * @param {boolean} [door] the room has an exterior door (a hall gets a tiled zone in front of it)
 * @returns {{ floor: string, wall: string | null, own: { floor: any, wall: any } }} own: what the user wrote, also a value the app does not know
 */
export function finishOf(room, W, door = false) {
  const f = room?.finish ?? {}, type = room?.type ?? '';
  const floor = FLOORS.includes(f.floor) ? f.floor : (W?.floor_tiles ?? []).includes(type) ? 'tiles' : door && type === 'hall' ? 'entry' : 'other';
  const wall = WALLS.includes(f.wall) ? f.wall : W?.walls?.[type] ?? null;
  return { floor, wall, own: { floor: f.floor, wall: f.wall } };
}

/** A toilet on a frame in front of the wall (room.wc 'wall'), not on the floor. @param {any} room */
export const hungWc = (room) => room?.wc === 'wall' && /^(bathroom|wc)/.test(room?.type ?? '');

/** The shower of a room: its head (rain: a rain shower, takdusch), drain, screen, drain water heat recovery and the wall it stands against (null: the furnishing chooses). @param {any} room */
export function showerOf(room) {
  const s = room?.shower ?? {};
  return { head: s.head === 'rain' ? 'rain' : 'hand', drain: DRAINS.includes(s.drain) ? s.drain : 'round', screen: SCREENS.includes(s.screen) ? s.screen : 'none', recovery: s.recovery === true, wall: SIDES.includes(s.wall) ? s.wall : null };
}
