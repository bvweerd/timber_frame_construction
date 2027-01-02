// Setting out (*utsättning*): where the interior walls, the pads and strips under the slab and the inner corners of the
// outline stand, as running dimensions from one corner of the framing – the left and the front one, the corner the table
// of the drains counts from too. One tape per direction, so no error adds up. Used by the framing plan and the slab plan.
import { ROLE } from '../core/roles.js';
import { bbox } from './project2d.js';
import { esc } from './svgkit.js';

/** The height of a label line on paper, px: labels closer than this move apart. */
const ROW = 10.5;

/**
 * Places for labels: as near to `at` (sorted) as `gap` allows. Labels that would touch share the room around their middle.
 * @param {number[]} at @param {number} [gap]
 */
export function spread(at, gap = ROW) {
  /** @type {{ c: number, n: number }[]} */
  const blocks = [];
  for (const x of at) {
    blocks.push({ c: x, n: 1 });
    for (let k = blocks.length - 1; k && blocks[k].c - blocks[k - 1].c < ((blocks[k].n + blocks[k - 1].n) * gap) / 2; k--) {
      const b = /** @type {{ c: number, n: number }} */ (blocks.pop()), a = blocks[k - 1];
      // each label of the joined block wants its own place: the middle of the wishes, corrected for the row it is in
      a.c = (a.c * a.n + b.c * b.n) / (a.n + b.n); a.n += b.n;
    }
  }
  return blocks.flatMap((b) => Array.from({ length: b.n }, (_, i) => b.c + (i - (b.n - 1) / 2) * gap));
}

/** The bottom plate of an interior wall across its line, [from, to] in mm from the line (two plates in a double wall). */
function plateOf(model, id) {
  const A = model.layout.wallAxes[id], list = model.parts.filter((d) => d.role === ROLE.bottomPlate && String(d.element ?? '').startsWith(`wall/${id}/`));
  const across = list.map((d) => { const v = (d.mid[0] - A.o[0]) * A.v[0] + (d.mid[1] - A.o[1]) * A.v[1], w = Number(String(d.section).split('x')[1]) / 2; return [v - w, v + w]; });
  return across.length ? [Math.min(...across.map((x) => x[0])), Math.max(...across.map((x) => x[1]))] : null;
}

/** The corners of the framing of a storey: an upper storey that stands out or back has its own (overhang.js, setback.js). @returns {number[][]} */
function cornersOf(L, storey) {
  const ends = !storey ? [] : (L.storeys?.[storey]?.walls ?? []).filter((id) => L.exterior?.[id]).flatMap((id) => { const A = L.wallAxes[id]; return [A.o, [0, 1].map((k) => A.o[k] + A.u[k] * L.lengths[id])]; });
  return ends.length ? ends : L.outline ?? [];
}

/**
 * The places along x and along y, from the front left corner of the framing of the storey. @param {any} model
 * @param {{ storey?: number, walls?: boolean, marks?: { at: number[], label: string }[], strips?: any[], runs?: any[], spans?: { a: number[], b: number[], label: string }[] }} o walls: the
 * interior walls of the storey; marks: points (pads) by their centre; strips: by their near face; runs: of the edge
 * into the slab, by their near face and their end; spans: stretches along the outline, by both ends
 * @returns {{ x: { v: number, label: string }[], y: { v: number, label: string }[], x0: number, y0: number, some: boolean }}
 */
export function settingOut(model, { storey = 0, walls = false, marks = [], strips = [], runs = [], spans = [] }) {
  const L = model.layout, outline = cornersOf(L, storey);
  if (!outline.length) return { x: [], y: [], x0: 0, y0: 0, some: false };
  const [x0, y0] = bbox([outline]), axis = /** @type {{ v: number, label: string }[][]} */ ([[], []]), zero = [x0, y0];
  const add = (k, c, label) => axis[k].push({ v: Math.round(c - zero[k]), label });
  if (walls) {
    const ids = (L.storeys?.[storey]?.walls ?? []).filter((id) => !L.exterior?.[id]), all = L.storeys?.[storey]?.walls ?? [];
    // a wall ends against another one, or free in the room: then its end has a place of its own
    const meets = (id, p) => all.some((w) => { if (w === id) return false; const A = L.wallAxes[w], d = [p[0] - A.o[0], p[1] - A.o[1]], u = d[0] * A.u[0] + d[1] * A.u[1], v = d[0] * A.v[0] + d[1] * A.v[1], [a, b] = L.spans[w]; return u > -150 && u < L.lengths[w] + 150 && v > a - 60 && v < b + 60; });
    for (const id of ids) {
      const A = L.wallAxes[id], q = plateOf(model, id), k = Math.abs(A.u[0]) > 0.5 ? 1 : 0; if (!q) continue;
      add(k, Math.min(...q.map((v) => A.o[k] + A.v[k] * v)), id);
      for (const u of L.frames[id]) { const p = [0, 1].map((i) => A.o[i] + A.u[i] * u); if (!meets(id, p)) add(1 - k, p[1 - k], `${id} |`); }
    }
  }
  for (const s of strips) { const k = Math.abs(s.b[0] - s.a[0]) > Math.abs(s.b[1] - s.a[1]) ? 1 : 0; add(k, (s.a[k] + s.b[k]) / 2 - s.width / 2, s.wall); }
  for (const r of runs) { const k = Math.abs(r.b[0] - r.a[0]) > Math.abs(r.b[1] - r.a[1]) ? 1 : 0; add(k, r.a[k] - r.width / 2, ''); add(1 - k, r.b[1 - k], ''); }
  for (const r of spans) { const k = Math.abs(r.b[0] - r.a[0]) > Math.abs(r.b[1] - r.a[1]) ? 0 : 1; for (const p of [r.a, r.b]) add(k, p[k], r.label); }
  for (const m of marks) { add(0, m.at[0], m.label); add(1, m.at[1], m.label); }
  const some = axis.some((l) => l.length) || new Set(outline.map((p) => p.map(Math.round).join())).size > 4;
  outline.forEach((p) => { add(0, p[0], ''); add(1, p[1], ''); });
  // what lies in one line shares its label
  const [x, y] = axis.map((l) => [...new Set(l.map((q) => q.v))].sort((a, b) => a - b).map((v) => ({ v, label: [...new Set(l.filter((q) => q.v === v && q.label).map((q) => q.label))].join(', ') })));
  return { x, y, x0, y0, some };
}

const text = (q) => `${q.v}${q.label ? `  ${q.label}` : ''}`;
/** The room a row of labels takes beside the drawing, px. */
export const rowDepth = (list) => 22 + Math.max(0, ...list.map((q) => text(q).length)) * 5.6;

/**
 * One row of running dimensions: a line with ticks at the places and the distances turned upright to it.
 * @param {{ v: number, label: string }[]} list @param {{ to: (v: number) => number, at: number, upright: boolean }} o to: mm →
 * px along the row; at: px of the line; upright: the row runs up the sheet (its labels to the left), else along it (above)
 */
export function settingRow(list, { to, at, upright }) {
  const px = list.map((q) => ({ p: to(q.v), q })).sort((a, b) => a.p - b.p), place = spread(px.map((x) => x.p)), n = (v) => v.toFixed(1);
  const line = (a, b, c, d, w) => (upright ? `<line x1="${n(b)}" y1="${n(a)}" x2="${n(d)}" y2="${n(c)}" stroke="#1d5c3a" stroke-width="${w}"/>` : `<line x1="${n(a)}" y1="${n(b)}" x2="${n(c)}" y2="${n(d)}" stroke="#1d5c3a" stroke-width="${w}"/>`);
  return [`<g class="setting-out">`, line(px[0].p, at, px[px.length - 1].p, at, 0.6), ...px.flatMap(({ p, q }, i) => [
    line(p, at + 5, p, at - 3, 0.9), line(p, at - 3, place[i], at - 11, 0.4),
    `<text transform="translate(${upright ? `${n(at - 13)},${n(place[i] + 3.3)}` : `${n(place[i] + 3.3)},${n(at - 13)}) rotate(-90`})" text-anchor="${upright ? 'end' : 'start'}" font-size="10" fill="#1d5c3a">${esc(text(q))}</text>`]), '</g>'];
}
