// Blocks that give the plate of an interior wall timber to hold in where the members over or under it leave none for a
// screw: on the flat between the members that cross the wall, and upright in the gap of a pair along it.
import { ROLE } from '../../core/roles.js';
import { screw } from './planks.js';
import { EDGE, farthest, nogginRule } from './wallfix.js';

const T = 45;

/**
 * Blocks 45 × 95 on the flat between the joists that cross under a wall, flush with their top, where the joists meet end to
 * end under it and leave no room for a screw: the wall pushes them against the next joist. up: on the top plate, between the
 * trusses that cross it. Returns those placed.
 */
export function blocking(h, w, A, s, { z, on, clear, need, count, R, up = false, plates = s.bottom }) {
  const m = (s.p + s.q) / 2, [zA, zB] = up ? [z, z + T] : [z - T, z], cross = on.filter((x) => x.u1 - x.u0 <= 200 && x.v1 > m - 47 && x.v0 < m + 47).sort((a, c) => a.u0 - c.u0), free = [], out = [];
  for (let i = 0, end = -Infinity; i < cross.length; i++) {
    const u0 = end, u1 = cross[i].u0; end = Math.max(end, cross[i].u1);
    if (u1 - u0 < 200 || u1 - u0 > 1300) continue;
    if (s.near.some((x) => x.kind !== 'hardware' && x.u1 > u0 + 1 && x.u0 < u1 - 1 && x.v1 > m - 46 && x.v0 < m + 46 && x.z1 > zA + 1 && x.z0 < zB - 1)) continue;
    const at = []; for (let u = u0 + 60; u <= u1 - 60 && at.length < 4; u += 10) if (clear(u) && (!at.length || u - at.at(-1) >= 90)) at.push(u);
    if (at.length) free.push({ u: (u0 + u1) / 2, u0, u1, m, at });
  }
  while (free.length && (need > 1e-6 || count > 0)) {
    const f = farthest(free.filter((g) => !out.includes(g)), out, [plates[0].u0, plates.at(-1).u1]);
    if (!f) break;
    // two screws in each, more where the wind asks for them in all of them
    const g = f.x, k = Math.min(g.at.length, Math.max(2, Math.ceil(need / R / free.length)));
    g.at = k === g.at.length ? g.at : k === 1 ? [g.at[0]] : Array.from({ length: k }, (_, i) => g.at[Math.round((i * (g.at.length - 1)) / (k - 1))]);
    g.R = k * R; need -= g.R; count -= k; out.push(g);
  }
  for (const [i, g] of out.entries()) {
    A.box(up ? 'Block over an interior wall' : 'Block under an interior wall', '45x95', [g.u0, m - 47.5, zA], [g.u1, m + 47.5, zB], { role: ROLE.plateNoggin, groups: ['structural'], origin: nogginRule(h, up), element: `${up ? 'top' : 'foot'}block/${w.id}/${i}`, note: up ? `on the flat on the top plate of wall ${w.id}, between the trusses or joists that cross it, an angle bracket at each end` : `on the flat between the joists under the bottom plate of wall ${w.id}, over the joint of the joists, an angle bracket at each end` });
    for (const [u, d] of [[g.u0, 1], [g.u1, -1]]) h.b.angleBracket({ c: A.p(u, m, up ? zB : zA), nA: A.d(d, 0, 0), nB: A.d(0, 0, up ? 1 : -1), note: 'both ends of the noggins over and under interior walls' });
  }
  return out;
}

/**
 * A pair of joists along a wall with a joist's thickness between them (they stand clear of blocks on end, crawlblocks.js)
 * leaves the plate over the gap: pieces 45 × 95 upright in it, flush with the top of the joists, screwed through both.
 * Returns those placed.
 */
export function infill(h, w, A, s, { z, on, clear, need, count, R }) {
  const run = on.filter((x) => x.u1 - x.u0 > 400), D = 95, LEN = 400, free = [], out = [], cls = h.b.cat.calcClass('45x95');
  const one = Math.min(R, screw(h.rules.structure, 'structural_screw_6', cls, T, T, h, h.rules.structure.wind.duration));
  for (const l of run) for (const r of run) {
    const m = (l.v1 + r.v0) / 2; if (Math.abs(r.v0 - l.v1 - T) > 1 || m < s.p + EDGE || m > s.q - EDGE) continue;
    const lo = Math.max(l.u0, r.u0, s.bottom[0].u0), hi = Math.min(l.u1, r.u1, s.bottom.at(-1).u1);
    for (let u0 = lo; u0 <= hi - LEN; u0 += 20) {
      if (s.near.some((x) => x.kind !== 'hardware' && x.u1 > u0 + 1 && x.u0 < u0 + LEN - 1 && x.v1 > l.v1 + 1 && x.v0 < r.v0 - 1 && x.z1 > z - D + 1 && x.z0 < z - 1)) continue;
      const at = []; for (let u = u0 + 60; u <= u0 + LEN - 60 && at.length < 3; u += 10) if (clear(u) && (!at.length || u - at.at(-1) >= 90)) at.push(u);
      if (at.length > 1) free.push({ u: u0 + LEN / 2, u0, u1: u0 + LEN, m, at, l, r, R: at.length * one });
    }
  }
  while (need > 1e-6 || count > 0) {
    const f = farthest(free.filter((g) => out.every((x) => Math.abs(x.u - g.u) >= LEN)), out, [s.bottom[0].u0, s.bottom.at(-1).u1]);
    if (!f) break;
    out.push(f.x); need -= f.x.R; count -= f.x.at.length;
  }
  for (const [i, g] of out.entries()) {
    A.box('Infill between two joists', '45x95', [g.u0, g.l.v1, z - D], [g.u1, g.r.v0, z], { role: ROLE.plateNoggin, groups: ['structural'], origin: nogginRule(h, false), element: `footinfill/${w.id}/${i}`, note: `upright between the two joists under the bottom plate of wall ${w.id}, flush with their top` });
    // as many screws into the joists as the plate has in it, in turn from either joist
    for (const [j, u] of g.at.entries()) A.screw([u + 30, j % 2 ? g.r.v1 : g.l.v0, z - D + 30], [0, j % 2 ? -1 : 1, 0], { through: T, receive: T, penetration: 35, type: 'structural_screw_6', label: 'joist – infill under an interior wall' });
  }
  return out;
}
