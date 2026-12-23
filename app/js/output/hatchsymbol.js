// The loft ladder (*vindstrappa*) in a floor plan: the hatch in the ceiling dashed, the ladder folded out under it with
// its treads and the arrow up. SVG strings, used by the floor plan and the floor plan of the building permit.
import { esc } from './svgkit.js';

/** The wood stove on its hearth plate with the chimney; upstairs the chimney alone. */
export function stoveSymbol(L, storey, { P, X, Y, t }) {
  const q = L.stove;
  if (!q || storey < q.storey) return [];
  const [x, y] = [X(q.at[0]), Y(q.at[1])], s = Math.abs(X(1000) - X(0)) / 1000, r = q.r * s, pipe = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" stroke="#333" stroke-width="0.9"/><path d="M ${(x - r).toFixed(1)} ${y.toFixed(1)} h ${(2 * r).toFixed(1)} M ${x.toFixed(1)} ${(y - r).toFixed(1)} v ${(2 * r).toFixed(1)}" stroke="#333" stroke-width="0.5"/>`;
  if (storey > q.storey) return [`<g class="chimney"><title>${esc(t('chimney'))}</title>${pipe}</g>`];
  const ys = q.plate.map((p) => Y(p[1])), xs = q.plate.map((p) => X(p[0]));
  return [`<g class="stove"><title>${esc(t('wood stove (braskamin) on its hearth plate'))}</title><polygon points="${q.plate.map(P).join(' ')}" fill="#fff" stroke="#333" stroke-width="0.6" stroke-dasharray="4 2"/><polygon points="${q.body.map(P).join(' ')}" fill="#fff" stroke="#333" stroke-width="1.1"/>${pipe}<text x="${((Math.min(...xs) + Math.max(...xs)) / 2).toFixed(1)}" y="${(Math.max(...ys) + 9).toFixed(1)}" font-size="8" text-anchor="middle" stroke="#fff" stroke-width="2.5" paint-order="stroke">${esc(t('wood stove'))}</text></g>`];
}

/** @param {any} L layout @param {number} storey @param {{ P: (p: number[]) => string, X: (x: number) => number, Y: (y: number) => number, t: (s: string) => string }} o @returns {string[]} */
export function hatchSymbol(L, storey, { P, X, Y, t }) {
  const q = L.loftHatch;
  if (!q || q.storey !== storey) return [];
  const [a, b, c, d] = q.ladder, at = (p, r, f) => [p[0] + (r[0] - p[0]) * f, p[1] + (r[1] - p[1]) * f], n = 6, mid = (p, r) => at(p, r, 0.5);
  const line = (p, r, w = 0.6) => `<line x1="${X(p[0]).toFixed(1)}" y1="${Y(p[1]).toFixed(1)}" x2="${X(r[0]).toFixed(1)}" y2="${Y(r[1]).toFixed(1)}" stroke="#333" stroke-width="${w}"/>`;
  // the arrow runs from the foot on the floor to the hinge
  const foot = mid(c, d), top = mid(a, b), tip = at(foot, top, 0.96), u = at(foot, top, 0.8), k = [(b[0] - a[0]) * 0.25, (b[1] - a[1]) * 0.25];
  // the words beside the hatch, on the side where no wall is close
  const upright = Math.abs(foot[1] - top[1]) > Math.abs(foot[0] - top[0]), xs = q.hatch.map((p) => p[0]), ys = q.hatch.map((p) => p[1]), my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const wallAt = (x, y) => (L.storeys?.[storey]?.walls ?? []).some((id) => { const w = L.wallAxes[id], u = (x - w.o[0]) * w.u[0] + (y - w.o[1]) * w.u[1], v = Math.abs((x - w.o[0]) * w.u[1] - (y - w.o[1]) * w.u[0]); return v < 300 && u > -100 && u < L.lengths[id] + 100; });
  const left = upright && wallAt(Math.max(...xs) + 350, my), l = upright ? [left ? Math.min(...xs) : Math.max(...xs), my] : mid(q.hatch[1], q.hatch[2]);
  return [`<g class="loft-ladder"><title>${esc(t('loft ladder (vindstrappa) under the hatch in the ceiling'))}</title><polygon points="${q.hatch.map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.9" stroke-dasharray="5 3"/><polygon points="${q.ladder.map(P).join(' ')}" fill="#fff" fill-opacity="0.6" stroke="#333" stroke-width="0.6"/>`,
    ...Array.from({ length: n - 1 }, (_, i) => line(at(a, d, (i + 1) / n), at(b, c, (i + 1) / n))), line(foot, tip, 0.9), line(tip, [u[0] + k[0], u[1] + k[1]], 0.9), line(tip, [u[0] - k[0], u[1] - k[1]], 0.9),
    `<text x="${(X(l[0]) + (upright ? (left ? -5 : 5) : 0)).toFixed(1)}" y="${(Y(l[1]) + (upright ? 3 : 12)).toFixed(1)}" font-size="8" text-anchor="${upright ? (left ? 'end' : 'start') : 'middle'}" stroke="#fff" stroke-width="2.5" paint-order="stroke">${esc(t('loft ladder'))}</text></g>`];
}
