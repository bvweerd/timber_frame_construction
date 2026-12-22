// The nail patterns of the rafter pair (*spikningsritning*): every nailed joint with its nailing plates (*hålplåt*)
// and the holes that get an anchor nail (*ankarspik*) – filled from the face in view, open from the other face, so the
// nails of the two faces pass each other in the 45 mm member. From layout.roofFrame[].plates (nailplates.js).
import { esc, template } from './svgkit.js';
import { bbox } from './project2d.js';
import { clipBox } from '../core/geometry.js';

/** @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o] */
export function nailingDrawing(model, t = (x) => x, { s = 0.2 } = {}) {
  const joints = (model.layout?.roofFrame ?? []).flatMap((f) => f.plates ?? []);
  if (!joints.length) return '';
  const tv = (k, v) => template(t, k, v), gap = 40, cols = 3, head = 50;
  const cells = joints.map((j) => { const [x0, y0, x1, y1] = bbox(j.drawing.plates); return { j, box: [x0 - 110, y0 - 70, x1 + 110, y1 + 70] }; });
  const cw = Math.max(300, ...cells.map(({ box }) => (box[2] - box[0]) * s)) + gap, rowsH = [];
  cells.forEach(({ box }, i) => { const r = Math.floor(i / cols); rowsH[r] = Math.max(rowsH[r] ?? 0, (box[3] - box[1]) * s + head + gap); });
  const W = Math.min(cols, cells.length) * cw + 20, H = 40 + rowsH.reduce((a, b) => a + b, 0) + 70;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="nailing" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="12" y="18" font-size="13" font-weight="bold">${esc(t('Nailing plates (hålplåt) 100 × 300 × 2 with anchor nails (ankarspik) 4.0 × 40'))}</text>`);
  cells.forEach(({ j, box }, i) => {
    const r = Math.floor(i / cols), ox = 12 + (i % cols) * cw, oy = 40 + rowsH.slice(0, r).reduce((a, b) => a + b, 0) + head;
    const X = (x) => (ox + (x - box[0]) * s).toFixed(1), Y = (y) => (oy + (box[3] - y) * s).toFixed(1), P = (q) => `${X(q[0])},${Y(q[1])}`;
    const n = [0, 1].map((f) => j.drawing.nails.filter((q) => q[2] === f).length);
    out.push(`<text x="${ox}" y="${oy - 34}" font-weight="bold">${esc(t(j.title))}</text>`);
    out.push(`<text x="${ox}" y="${oy - 21}">${esc(j.faces === 2 ? tv('{n} on each face; {a} nails from this face, {b} from the other', { n: j.n, a: n[0], b: n[1] }) : tv('{n} on this face, {a} nails', { n: j.n, a: n[0] }))}</text>`);
    out.push(`<text x="${ox}" y="${oy - 9}" fill="#555">${esc(tv('force {f} kN, the nails carry {r} kN (design)', { f: j.F, r: j.Rd }))}</text>`);
    for (const m of j.drawing.members) { const q = clipBox(m, box); if (q.length) out.push(`<polygon points="${q.map(P).join(' ')}" fill="#ecd3a2" stroke="#5b4a2e" stroke-width="0.6"/>`); }
    for (const p of j.drawing.plates) out.push(`<polygon points="${p.map(P).join(' ')}" fill="#c3cad1" fill-opacity="0.55" stroke="#4a545e" stroke-width="0.7"/>`);
    for (const [x, y, f] of j.drawing.nails) out.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="1.5" fill="${f ? '#fff' : '#b3261e'}" stroke="#b3261e" stroke-width="0.7"/>`);
  });
  const notes = [
    t('Filled: nailed from this face; open: from the other face (its lines of holes lie in between, so the nails do not meet in the 45 mm member).'),
    t('Every second hole in a line; at least 60 mm from a loaded end, 40 mm from another end and 20 mm from an edge (EN 1995-1-1 table 8.2).'),
    t('Only anchor nails with an ETA or CE mark: a wire nail or a screw does not fill the hole. The structural engineer checks the joints.'),
  ];
  notes.forEach((x, i) => out.push(`<text x="12" y="${(H - 44 + i * 14).toFixed(0)}">${esc(x)}</text>`));
  out.push('</svg>');
  return out.join('');
}
