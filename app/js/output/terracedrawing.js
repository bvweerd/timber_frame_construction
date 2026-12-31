// The timber terrace (generate/house/terrace.js): its piers, double beams and joists from above, the first boards on them,
// and the section square to the house with the heights.
import { esc, template } from './svgkit.js';

/** A chain of dimensions along x at height y: the places in mm from x0. */
export function chainH(out, at, x0, y, s) {
  const X = (u) => (x0 + u * s).toFixed(1);
  out.push(`<line x1="${X(at[0])}" y1="${y}" x2="${X(at.at(-1))}" y2="${y}" stroke="#333" stroke-width="0.6"/>`);
  at.forEach((u, i) => { out.push(`<circle cx="${X(u)}" cy="${y}" r="1.6"/>`); if (i) out.push(`<text x="${X((u + at[i - 1]) / 2)}" y="${y - 4}" text-anchor="middle" font-size="9">${Math.round(u - at[i - 1])}</text>`); });
}
/** The same along y, at x. */
export function chainV(out, at, x, y0, s) {
  const Y = (d) => y0 + d * s;
  out.push(`<line x1="${x}" y1="${Y(at[0]).toFixed(1)}" x2="${x}" y2="${Y(at.at(-1)).toFixed(1)}" stroke="#333" stroke-width="0.6"/>`);
  at.forEach((d, i) => { out.push(`<circle cx="${x}" cy="${Y(d).toFixed(1)}" r="1.6"/>`); if (i) { const m = Y((d + at[i - 1]) / 2), xt = (d - at[i - 1]) * s < 14 ? x + 11 : x - 4;      // a short one on the other side
    out.push(`<text x="${xt}" y="${m.toFixed(1)}" text-anchor="middle" font-size="9" transform="rotate(-90 ${xt} ${m.toFixed(1)})">${Math.round(d - at[i - 1])}</text>`); } });
}

/** @param {any} T one of layout.terraces @param {(s: string) => string} [t] */
export function terraceDrawing(T, t = (x) => x) {
  const s = Math.min(0.09, 1000 / (T.len + 600)), x0 = 70, y0 = 60, xs = x0, out = [], R = (x, y, w, h, fill, extra = '') => out.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="#4a3b22" stroke-width="0.6"${extra}/>`);
  const X = (u) => x0 + u * s, Y = (d) => y0 + d * s, last = T.beams.at(-1), W = Math.max(760, X(T.len) + 30);
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(template(t, 'Terrace (altan) at wall {w}: piers, beams and joists', { w: T.wall }))}</text>`);
  out.push(`<line x1="${X(0) - 20}" y1="${Y(0)}" x2="${X(T.len) + 20}" y2="${Y(0)}" stroke="#000" stroke-width="2.2"/><text x="${X(T.len / 2)}" y="${Y(0) - 22}" text-anchor="middle" font-size="9">${esc(t('facade'))}</text>`);
  for (const c of T.beams) for (const u of T.piers) R(X(u - T.pad[0] / 2), Y(c - T.pad[0] / 2), T.pad[0] * s, T.pad[0] * s, 'none', ' stroke-dasharray="3 2"');
  for (const u of T.us) R(X(u), Y(T.beams[0]), 45 * s, (last - T.beams[0]) * s, '#efdcb0');
  for (const c of T.beams) for (const k of [-45, 0]) R(X(0), Y(c + k), T.len * s, 45 * s, '#e2c78a');
  for (const c of T.beams) for (const u of T.piers) R(X(u - 100), Y(c - 100), 200 * s, 200 * s, 'none');
  // the boards over the first two bays only: the frame stays in sight
  const cover = T.us[Math.min(2, T.us.length - 1)] + 22.5, step = (T.depth - T.start + 5) / T.boards;
  for (let i = 0; i < T.boards; i++) R(X(0), Y(T.start + i * step), cover * s, 120 * s, '#d9c08a', ' fill-opacity="0.75"');
  chainV(out, [0, ...T.beams, T.depth], x0 - 34, y0, s);
  const yd = Y(T.depth) + 26; chainH(out, [0, ...T.piers, T.len], x0, yd, s); chainH(out, [0, T.len], x0, yd + 20, s);
  // the section
  const s2 = Math.min(0.12, 620 / (T.depth + 600)), yTop = yd + 60, Z = (z) => yTop + z * s2, D = (d) => xs + d * s2, ground = T.height, foot = T.height + T.deep;
  out.push(`<text x="12" y="${yTop - 14}" font-size="11" font-weight="bold">${esc(t('Section square to the house'))}</text>`);
  R(D(-300), Z(-T.below), 300 * s2, (T.height + T.below + 100) * s2, '#ddd'); R(D(T.beams[0] - 45), Z(28), (last - T.beams[0] + 90) * s2, T.joist * s2, '#efdcb0');
  for (let i = 0; i < T.boards; i++) R(D(T.start + i * step), Z(0), 120 * s2, 28 * s2, '#d9c08a');
  for (const c of T.beams) { for (const k of [-45, 0]) R(D(c + k), Z(28), 45 * s2, T.joist * s2, '#e2c78a'); R(D(c - 100), Z(28 + T.joist), 200 * s2, (foot - T.pad[1] - 28 - T.joist) * s2, '#cfcfcf'); R(D(c - T.pad[0] / 2), Z(foot - T.pad[1]), T.pad[0] * s2, T.pad[1] * s2, '#c4c4c4'); }
  out.push(`<line x1="${D(0)}" y1="${Z(ground).toFixed(1)}" x2="${D(T.depth + 300)}" y2="${Z(ground).toFixed(1)}" stroke="#4c7a34" stroke-width="1.6"/>`);
  chainV(out, [-T.below, 0, ground, foot], D(T.depth + 300) + 26, yTop, s2);
  const xt = D(T.depth + 300) + 50, lines = [
    template(t, 'Decking 28 × 120 with 5 mm between the boards, two deck screws at every joist', {}), template(t, 'Joists 45 × {d} treated, c/c {c}, in joist hangers', { d: T.joist, c: Math.round(T.us[1] - T.us[0]) }),
    template(t, 'Beams 2 × 45 × {d} treated, joined over the piers, the joints of the two planks over different piers where the stock lengths allow it', { d: T.joist }), template(t, 'Piers ø200 on pads {b} × {b} × {h}, {f} mm under the ground', { b: T.pad[0], h: T.pad[1], f: Math.round(T.deep - T.pad[1]) }),
    t('The ground under it falls away from the house: geotextile and gravel'), t('Heights: the floor inside, the decking, the ground, under the pads')];
  const small = xt + 420 > W, H = Math.max(Z(foot) + 20, yTop) + (small ? lines.length * 14 + 10 : 0);
  lines.forEach((l, i) => out.push(`<text x="${small ? 12 : xt}" y="${(small ? Z(foot) + 34 + i * 14 : yTop + 12 + i * 14).toFixed(1)}" font-size="9.5">${esc(l)}</text>`));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="terrace" data-s="${s}" font-family="sans-serif" font-size="9.5">${out.join('')}</svg>`;
}
