// The meter cupboard (room type meter): a cupboard of its own in the hall for the consumer unit (elcentral) and the fibre,
// as a Dutch house has it (meterkast). Checked: its size, its door, the free floor in front of it. The conduits start
// here (conduits.js). Rules: framing.house.meter_room.
import { insidePoly, roomAreas } from '../../core/furnishplan.js';
import { openingsAround } from './wetrooms.js';

/** @param {any} h house context @param {any} L layout */
export function meterRoom(h, L) {
  const { b } = h, R = h.rules.framing.house.meter_room, all = h.levels.flatMap((_, k) => roomAreas(L, k).filter((r) => r.room.type === 'meter').map((r) => ({ ...r, k })));
  if (!R || !all.length) return;
  if (all.length > 1) b.message('warning', `Meter cupboard: ${all.length} rooms have this use; the conduits start in the first one (${all[0].room.name ?? all[0].room.id}).`, 'rooms.meter');
  if (all[0].k) b.message('warning', 'Meter cupboard: it is upstairs. The supply cable and the fibre come in under the ground storey: put it there, near the entrance (practice).', 'rooms.meter');
  for (const { room, net, k } of all) {
    const name = room.name ?? room.id, xs = net.map((p) => p[0]), ys = net.map((p) => p[1]), size = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].sort((p, q) => q - p).map(Math.round);
    if (size[0] < R.width_mm || size[1] < R.depth_mm) b.message('warning', `Room ${name}: ${size[0]} × ${size[1]} mm inside the walls – a meter cupboard is at least ${R.width_mm} × ${R.depth_mm} mm (the size of a Dutch meterkast; Sweden sets none).`, 'rooms.meter');
    const doors = openingsAround(L, k, net).doors, rooms = (k ? L.storeys[k].rooms : L.rooms) ?? [];
    if (!doors.length) { b.message('warning', `Room ${name}: no door in its walls – the consumer unit has to be in reach at all times.`, 'rooms.meter'); continue; }
    // in front of the door, outside the cupboard: which room, and is there room to work
    const front = doors.map((d) => {
      const w = d.wall, u = (d.o.u0 + d.o.u1) / 2, at = (v) => [w.o[0] + w.u[0] * u + w.v[0] * v, w.o[1] + w.u[1] * u + w.v[1] * v], out = d.off > (w.lo + w.hi) / 2 ? (x) => at(w.lo - x) : (x) => at(w.hi + x);
      return { ext: d.exterior, room: rooms.find((r) => r !== room && r.poly?.length >= 3 && insidePoly(out(100), r.poly)), deep: (r) => insidePoly(out(R.free_mm + 40), r.poly) };
    });
    if (!front.some((f) => f.ext || R.from_types.includes(f.room?.type))) b.message('warning', `Room ${name}: its door opens into ${[...new Set(front.map((f) => f.room?.name ?? 'no room'))].join(' / ')} – practice reaches the consumer unit from the hall or the entrance.`, 'rooms.meter');
    if (front.every((f) => f.room && !f.deep(f.room))) b.message('warning', `Room ${name}: less than ${R.free_mm} mm of free floor in front of its door – that is what one needs to work at a meter or a consumer unit (Energiföretagen, for metering places).`, 'rooms.meter');
  }
  b.message('info', `Meter cupboard: the consumer unit (elcentral), the fibre and the router hang here, and the conduits start here. In Sweden the meter of the grid owner usually hangs outside, in a cabinet on the facade (fasadmätarskåp) with the meter 0.9–2.2 m above the ground and ${R.free_mm} mm free in front of it: ask the grid owner for the place, and lay a conduit from there to this cupboard before the slab is cast. A gap or a grille at the top and the bottom of the door keeps it cool. The electrician designs the installation.`, 'rooms.meterPlace');
}
