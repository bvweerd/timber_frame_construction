// The doors beside a stair: an open leaf may not hit the flight, nor swing out over the opening of the stair upstairs
// (someone who steps through the door steps into the stair). The leaves as the floor plan draws them: exterior doors open
// outwards, interior doors to the inner side of their wall (the other side with `opens: 'other'`), on the hinge side of the project.
import { overlap } from './stairflight.js';

const HEAD = 2100;     // mm: the height of a door leaf; a flight whose underside is higher runs over the open door

/** The floor the leaves of one door sweep, as convex polygons in plan. @param {any} w wall @param {any} o opening */
export function sweep(w, o) {
  // to the inner side of the wall (its +v face), or the other side with `opens: 'other'`
  const k = o.opens === 'other' ? -1 : 1, face = k > 0 ? Math.max(...w.layers.map((l) => l.q)) : Math.min(...w.layers.map((l) => l.p)), at = (u, v) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v], mid = (o.u0 + o.u1) / 2;
  const leaves = o.u1 - o.u0 >= 1500 ? [[o.u0, mid], [o.u1, mid]] : [o.hinge === 'right' ? [o.u1, o.u0] : [o.u0, o.u1]];
  return leaves.map(([h, e]) => { const r = Math.abs(e - h), d = Math.sign(e - h); return [at(h, face), ...[0, 0.25, 0.5, 0.75, 1].map((f) => at(h + d * r * Math.cos((f * Math.PI) / 2), face + k * r * Math.sin((f * Math.PI) / 2)))]; });
}

/** Warns for the doors that hit the flight S (the layout of buildStairs) or open over the stairs opening `rect`. */
export function doorsAtStairs(h, hU, S, rect) {
  if (!S) return;
  const swinging = (lv) => lv.walls.filter((w) => !w.exterior).flatMap((w) => (lv.openings.get(w.id) ?? []).filter((o) => o.kind === 'door' && o.product !== 'passage').map((o) => ({ o, polys: sweep(w, o) })));
  const low = S.treads.filter((_, i) => (S.treadZ?.[i] ?? (i + 1) * S.rise) - S.stringer.depth < HEAD), land = S.landing ? [S.landing.poly] : [];
  const hit = swinging(h).filter(({ polys }) => polys.some((p) => [...low, ...land].some((q) => overlap(p, q, 10)))).map(({ o }) => o.id);
  const hole = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]], over = swinging(hU).filter(({ polys }) => polys.some((p) => overlap(p, hole, 10))).map(({ o }) => o.id);
  if (hit.length) h.b.message('warning', `Stairs: door ${hit.join(', ')} hits the stair when it opens (as the floor plan draws it): hang it on the other side, let it open the other way, move it, or take a sliding door.`, 'storey.stairs');
  if (over.length) h.b.message('warning', `Stairs: door ${over.join(', ')} of the upper storey swings out over the stairs opening (as the floor plan draws it): hang it on the other side, let it open into the room, or move it.`, 'storey.stairs');
}
