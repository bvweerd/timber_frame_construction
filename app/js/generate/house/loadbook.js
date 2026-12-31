// The books of the load path: per load-bearing wall what comes in at its top and what goes out at its foot, and the groups of
// studs that bring a load down on one spot. The feature checks close the sums and look for the timber or concrete under every
// group (tools/checks/loadbooks.mjs); a view can show it. Read from the same members as the calculations, nothing new.
import { design, studGroups } from './crawlload.js';
import { footOf } from './loadpath.js';
import { edgeBeams, wallFoot } from './slabbeams.js';

const sum = (points, segs) => ({ G: points.reduce((s, x) => s + x.G, 0) + segs.reduce((s, x) => s + (x.G * (x.u1 - x.u0)) / 1000, 0), Q: points.reduce((s, x) => s + x.Q, 0) + segs.reduce((s, x) => s + (x.Q * (x.u1 - x.u0)) / 1000, 0) });

/**
 * @param {any} h ground storey context after the generation
 * @returns {{ walls: { id: string, storey: number, exterior: boolean, z: number, top: { G: number, Q: number } | null, above: { G: number, Q: number }, foot: { G: number, Q: number }, ground: { G: number, Q: number }, groups: { at: number[][][], N: number, what: string }[] }[], edge: { G: number, Q: number } | null }}
 *   top: all that lands, member by member (kN; null: only an even load), above: what of it comes down stud by stud from the storey above; foot: without own weight and posts; ground: with them; at: for every stud of a group its outer edge, middle and inner edge
 */
export function loadBook(h) {
  const walls = [];
  for (const [k, lv] of (h.levels ?? [h]).entries()) for (const w of lv.walls) {
    if (!(w.exterior || w.loadBearing) ) continue;
    const ref = w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame'), deep = [ref.p + 22, (ref.p + ref.q) / 2, ref.q - 22], f = footOf(lv, w), g = wallFoot(lv, w);
    const at = (u) => deep.map((v) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v]), from = (x) => /of the upper storey/.test(x.what);
    walls.push({
      id: w.id, storey: k, exterior: !!w.exterior, z: lv.z ?? 0, top: w.landings ? sum(w.landings, w.restSegs ?? []) : null, above: sum((w.landings ?? []).filter(from), []), foot: sum(f.points, f.segs), ground: sum(g.points, g.segs),
      groups: studGroups(lv, w).map((x) => { const n = Math.max(1, Math.round((x.u1 - x.u0) / 45)); return { N: x.N ?? design(lv, x), what: x.what, at: Array.from({ length: n }, (_, i) => at(x.u0 + ((i + 0.5) * (x.u1 - x.u0)) / n)) }; }),
    });
  }
  const ring = h.project.building.foundation?.kind === 'crawl' ? null : edgeBeams(h);
  return { walls, edge: ring ? sum(ring.flatMap((b) => b.points), ring.flatMap((b) => b.segs)) : null };
}
