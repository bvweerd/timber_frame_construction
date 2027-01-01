// A sauna and the way out in a fire: nobody should have to go through a hot room. windowrules.js counts every window and
// outer door of a storey (BFS 2024:7); here the ones in a sauna are left out, and the rooms behind one are named. What the
// rules say of a sauna itself was not read: planning basis.
import { insidePoly, wallsOf } from '../../core/furnishplan.js';

/** @param {any} L @param {number} k @param {any[]} hot the saunas. The rooms of a storey joined by doors, passages or an open side, without the saunas: [{ rooms, out: it has an outer door, by: the saunas it has a door to }]. */
function parts(L, k, hot) {
  const rooms = (L.storeys[k].rooms ?? []).filter((r) => r.poly?.length >= 3), walls = wallsOf(L, k), at = (p) => rooms.find((r) => insidePoly(p, r.poly)), links = [], out = new Set();
  for (const w of walls) for (const o of (L.openings[w.id] ?? []).filter((x) => x.kind !== 'window')) {
    const u = (o.u0 + o.u1) / 2, [a, b] = [w.hi + 300, w.lo - 300].map((v) => at([0, 1].map((i) => w.o[i] + w.u[i] * u + w.v[i] * v)));
    if (a && b && a !== b) links.push([a, b]); else if ((a || b) && w.exterior && o.product !== 'garage_door') out.add(a ?? b);
  }
  // an open side: a stretch of two outlines without a wall on it
  const inWall = (p) => walls.some((w) => { const d = [p[0] - w.o[0], p[1] - w.o[1]], u = d[0] * w.u[0] + d[1] * w.u[1], v = d[0] * w.v[0] + d[1] * w.v[1]; return u > -60 && u < w.len + 60 && v > w.lo - 60 && v < w.hi + 60; });
  for (const r of rooms) r.poly.forEach((a, i) => {
    const b = r.poly[(i + 1) % r.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    for (let s = 200; s < len - 150; s += 300) { const p = [a[0] + e[0] * s, a[1] + e[1] * s]; if (inWall(p)) continue; for (const f of [-150, 150]) { const q = at([p[0] - e[1] * f, p[1] + e[0] * f]); if (q && q !== r) links.push([r, q]); } }
  });
  const left = new Set(rooms.filter((r) => !hot.includes(r))), list = [];
  for (const r of left) {
    left.delete(r); const group = [r], by = new Set();
    for (const x of group) for (const l of links) if (l.includes(x)) { const y = l[0] === x ? l[1] : l[0]; if (hot.includes(y)) by.add(y); else if (left.delete(y)) group.push(y); }
    list.push({ rooms: group, out: group.some((x) => out.has(x)), by });
  }
  return list;
}

/** The warnings, after the rows of the windows and doors are made (layout.windows). @param {any} h house context @param {any} L layout with windows */
export function saunaEscape(h, L) {
  const area = (r) => Math.abs(r.poly.reduce((s, p, i) => { const q = r.poly[(i + 1) % r.poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)), R = h.rules.framing.house, used = R.rooms?.daylight_types ?? [];
  if (!h.project.heated || !L.windows) return;
  (L.storeys ?? []).forEach((st, k) => {
    // the saunas that can be built (not under the least height), in a building with other rooms
    const hot = (st.rooms ?? []).filter((r) => h.saunas?.some((s) => s.id === r.id && s.storey === k && s.inner.length)); if (!hot.length || hot.length === st.rooms.length) return;
    const ways = L.windows.filter((w) => w.outer && w.storey === k && (w.escape || (!k && w.kind === 'door' && w.product !== 'garage_door'))), cool = ways.filter((w) => !hot.some((r) => r.id === w.room?.id)), need = k ? 1 : 2;
    if (ways.length >= need && cool.length < need) h.b.message('warning', `Room ${hot.map((r) => r.name ?? r.id).join(', ')}: a way out in a fire that this storey needs is a window or door in the sauna – nobody should have to go through a hot room (BFS 2024:7 asks for two ways out; what it says of a sauna was not read). Plan a window to climb out of, or an outer door, in another room.`, 'sauna.escape');
    const groups = parts(L, k, hot), size = (g) => g.rooms.reduce((s, r) => s + area(r), 0), main = groups.reduce((a, g) => (!a || size(g) > size(a) ? g : a), /** @type {any} */ (null));
    for (const g of groups) {
      const people = g.rooms.filter((r) => used.includes(r.type)); if (!g.by.size || g.out || (g === main && k) || !people.length) continue;
      h.b.message('warning', `Room ${[...g.by].map((r) => r.name ?? r.id).join(', ')}: the only door from ${people.map((r) => r.name ?? r.id).join(', ')} goes through the sauna – a hot room is no way out to count on in a fire. Give that room a door to the hall.`, 'sauna.escape');
    }
  });
}
