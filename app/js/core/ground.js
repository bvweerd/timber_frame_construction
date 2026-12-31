// The ground of a sloping plot in model coordinates (z = 0 is the finished floor, mm): the existing ground from the levels
// at the corners of the plot (site.plot.levels, or those of the boundary points) and the level of the floor
// (site.floorLevel), and the finished ground round the house: falling away from it over the first metres, then a bank
// to the existing ground. Plain data, so the layout of the frozen model can carry it (layout.ground) to the drawings and
// the 3D view. docs/foundation.md, Sloping plot.
import { plotOf } from './plot.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** A level someone typed or a link brought: a number, or null. @param {any} v */
export const levelOf = (v) => (v == null || typeof v === 'boolean' || typeof v === 'object' || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** The existing ground as data: the box of the plot and z at its corners sw, se, ne, nw; null when unknown. @param {number[][]} outline @param {any} prj */
export function levelsOf(outline, prj) {
  const F = levelOf(prj.site?.floorLevel), Q = outline?.length && F != null ? plotOf(outline, prj) : null, g = Q?.levels && Object.fromEntries(Object.entries(Q.levels).map(([k, v]) => [k, levelOf(v)]));
  return !g || Q.assumed || Object.values(g).some((v) => v == null) ? null : { box: [Q.x0, Q.y0, Q.x1, Q.y1], z: ['sw', 'se', 'ne', 'nw'].map((k) => (g[k] - F) * 1000) };
}

/** z of the existing ground at a point of the plan (level outside the plot). @param {{ box: number[], z: number[] }} D @param {number[]} p */
export function existingAt(D, p) {
  const [x0, y0, x1, y1] = D.box, [sw, se, ne, nw] = D.z, a = clamp((p[0] - x0) / (x1 - x0), 0, 1), b = clamp((p[1] - y0) / (y1 - y0), 0, 1);
  return (sw * (1 - a) + se * a) * (1 - b) + (nw * (1 - a) + ne * a) * b;
}

/** Points along a closed outline, at most `step` apart: [x, y, side]. */
export function alongOutline(P, step = 250) {
  return P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, i]); });
}

/** The point of a closed outline nearest to p and how far it is; p itself inside the outline. */
export function nearestOn(P, p) {
  let inside = false, d = Infinity, q = p;
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], u = [b[0] - a[0], b[1] - a[1]], k = clamp(((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] * u[0] + u[1] * u[1] || 1), 0, 1), c = [a[0] + k * u[0], a[1] + k * u[1]], e = Math.hypot(p[0] - c[0], p[1] - c[1]);
    if (e < d) { d = e; q = c; }
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) * u[0]) / u[1]) inside = !inside;
  });
  return inside ? { d: 0, q: p } : { d, q };
}

/**
 * The ground of a sloping plot, or null: the levels are not known, or the ground under the house is level within
 * `level_mm` – then nothing changes against a flat plot. `follow`: the ground against the house follows the existing
 * ground, never above zG (a crawl space, a basement); else it is a levelled pad at zG (a slab).
 * @param {number[][]} outline @param {any} prj @param {{ zG: number, follow: boolean, level_mm: number, fall: number[], bank: number }} o fall: [1:n, over mm]; bank: 1:n
 */
export function slopeOf(outline, prj, { zG, follow, level_mm, fall, bank }) {
  const D = levelsOf(outline, prj); if (!D) return null;
  const z = alongOutline(outline).map((p) => existingAt(D, p)), min = Math.min(...z), max = Math.max(...z);
  if (max - min < level_mm) return null;
  return { ...D, outline, zG, follow, fall, bank, min, max, mean: z.reduce((a, x) => a + x, 0) / z.length };
}

/** z of the finished ground at a point of the plan. @param {any} T slopeOf @param {number[]} p */
export function finishedAt(T, p) {
  const { d, q } = nearestOn(T.outline, p), e = existingAt(T, p), at = T.follow ? Math.min(T.zG, existingAt(T, q)) : T.zG, [n, run] = T.fall, z = at - Math.min(d, run) / n;
  if (d <= run) return T.follow ? Math.min(z, Math.max(e, z - d / T.bank)) : z;
  const k = (d - run) / T.bank;
  return clamp(e, T.follow ? Math.min(z, e) : z - k, z + k);
}

/** The level against the house at a point of its outline (or in it). */
export const groundBy = (T, p) => (T.follow ? Math.min(T.zG, existingAt(T, p)) : T.zG);
/** The mean level of the finished ground against the house, along its outline. */
export const meanBy = (T) => { const z = alongOutline(T.outline).map((p) => groundBy(T, p)); return z.reduce((a, x) => a + x, 0) / z.length; };
/** The finished ground of a layout at a point of the plan: its slope, else level. @param {any} L layout @param {number[]} p */
export const groundAt = (L, p) => (L.ground ? finishedAt(L.ground, p) : L.groundZ ?? 0);

/** Does the ground storey stand on a timber floor (over a crawl space or a basement) instead of a slab? @param {any} project */
export const onTimberFloor = (project) => ['crawl', 'basement'].includes(project?.building?.foundation?.kind);
