// The ceiling batten plan (*glespanel*) of a storey: every batten with its joists or chords above, the edges beside the interior walls,
// the openings in the ceiling and the ceiling boxes of the electrical plan with their places. From layout.ceilings (generate/house/ceilingbattens.js).
import { esc, sec, template } from './svgkit.js';
import { planFrame, planDim, patch, line } from './planframe.js';

/** @param {any} model @param {any} C an entry of layout.ceilings @param {(s: string) => string} [t] */
export function ceilingPlan(model, C, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, tv = (k, v) => template(t, k, v), w = Number(C.size.split('x')[1]), boxes = (model.electrical?.ceiling ?? []).filter((x) => (x.storey ?? 0) === C.storey && x.fix !== 'sloping');
  const K = model.electrical?.conduits, runs = (K?.runs ?? []).filter((r) => r.storey === C.storey);
  const quad = (p, q, k) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / l * k, d[0] / l * k]; return [[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]; };
  const walls = L.storeys[C.storey].walls.map((id) => { const A = L.wallAxes[id], [lo, hi] = L.spans[id], at = (u, v) => [A.o[0] + A.u[0] * u + A.v[0] * v, A.o[1] + A.u[1] * u + A.v[1] * v]; return { id, q: [at(0, lo), at(L.lengths[id], lo), at(L.lengths[id], hi), at(0, hi)], m: at(L.lengths[id] / 2, (lo + hi) / 2) }; });
  const metres = C.rows.reduce((a, r) => a + Math.hypot(r.q[0] - r.p[0], r.q[1] - r.p[1]), 0) / 1000, holes = C.hole ? [C.hole] : [];
  const first = C.rows.filter((r) => !r.edge).slice(0, 1)[0], across = first && Math.abs(first.q[0] - first.p[0]) > Math.abs(first.q[1] - first.p[1]) ? 1 : 0;
  const grid = [...new Set(C.rows.filter((r) => !r.edge).map((r) => Math.round(r.p[across])))].sort((a, b) => a - b), xs = L.outline.map((p) => p[1 - across]);
  return planFrame({
    title: `${t('Ceiling batten plan (glespanel)')}${L.storeys.length > 1 ? ` – ${t(C.storey ? 'Upper storey' : 'Ground storey')}` : ''}`, cls: 'ceiling-plan', around: L.outline, margin: 900, s,
    legend: [
      [patch('#e8cf98', '#8a6d3b'), tv('batten {b} c/c {s}, across the {j}, two screws or nails in each; the first against the inside of the exterior wall', { b: sec(C.size), s: C.spacing, j: t(C.under === 'floor' ? 'joists of the floor above' : 'joists or bottom chords above') })],
      [patch('#c9e0c4', '#5d8a52'), t('extra batten beside a wall that runs along the battens or an opening: the edge of the plasterboard needs support')],
      [patch('#eeeeea', '#777'), t('walls of this storey: the battens stop at them')],
      ...(holes.length ? [[line('#b03a2e', 1.2, '5 3'), t('opening in the ceiling (stairs or loft hatch): the battens stop at it')]] : []),
      ...(boxes.length ? [[`<circle cx="13" cy="0" r="4" fill="#fff" stroke="#c0392b"/>`, t('ceiling box (takdosa), with its distance from the left and from the front of the framing; red: it hits a batten, dashed the free place')]] : []),
      ...(runs.length ? [[line('#1f6fb2', 1, '4 2'), t('conduit from the consumer unit (■), room by room: along the joists in a joist bay, across them between the battens – a proposal, the electrician lays the circuits')]] : []),
      ['', tv('{m} m of battens drawn; joints under a joist or chord, not beside each other', { m: Math.round(metres) })],
    ],
    foot: t('Seen from above, as the floor plan. The vapour barrier goes up before the battens where the ceiling is the edge of the warm house; the plasterboard runs across the battens. Shift the grid, not the box, where a box and a batten meet.'),
    draw: ({ P, pts }) => {
      const out = [`<polygon points="${pts(L.outline)}" fill="#fff" stroke="#222" stroke-width="1"/>`, ...walls.map((x) => `<polygon points="${pts(x.q)}" fill="#eeeeea" stroke="#777" stroke-width="0.5"/>`)];
      for (const r of C.rows) out.push(`<polygon points="${pts(quad(r.p, r.q, w / 2))}" fill="${r.edge ? '#c9e0c4' : '#e8cf98'}" stroke="${r.edge ? '#5d8a52' : '#8a6d3b'}" stroke-width="0.4"/>`);
      for (const [x0, y0, x1, y1] of holes) out.push(`<polygon points="${pts([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])}" fill="#fff" stroke="#b03a2e" stroke-width="1.2" stroke-dasharray="5 3"/>`);
      const x0 = Math.min(...L.outline.map((p) => p[0])), y0 = Math.min(...L.outline.map((p) => p[1]));
      for (const r of runs) out.push(`<polyline points="${pts(r.pts)}" fill="none" stroke="#1f6fb2" stroke-width="1" stroke-dasharray="4 2"/>`);
      if (runs.length) { const [cx, cy] = P(K.cu.at); out.push(`<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" fill="#1f6fb2"/>`); }
      for (const x of boxes) {
        const [cx, cy] = P([x.x, x.y]);
        if (x.free) { const f = P(x.free); out.push(`<circle cx="${f[0]}" cy="${f[1]}" r="4" fill="none" stroke="#c0392b" stroke-dasharray="2 1.5"/>`); }
        out.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${x.ok ? '#fff' : '#e74c3c'}" stroke="#c0392b"/><text x="${cx + 6}" y="${cy + 3}" font-size="7.5" paint-order="stroke" stroke="#fff" stroke-width="2.5">${esc(`${Math.round(x.x - x0)} / ${Math.round(x.y - y0)}`)}</text>`);
      }
      for (const x of walls) { const [mx, my] = P(x.m); out.push(`<text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="8" fill="#444" paint-order="stroke" stroke="#fff" stroke-width="2.5">${esc(x.id)}</text>`); }
      // where the first battens lie, from the outside of the framing
      const lo = Math.min(...L.outline.map((p) => p[across])), side = Math.min(...xs) - 500, pt = (g) => (across ? [side, g] : [g, side]);
      if (grid.length > 2) out.push(planDim(P, pt(lo), pt(grid[1])), planDim(P, pt(grid[1]), pt(grid[2])));
      return out;
    },
  });
}
