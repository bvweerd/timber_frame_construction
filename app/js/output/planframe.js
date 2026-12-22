// The frame of the simple plans of the foundation and the floor heating: outline, scale, a legend beside it, dimensions.
import { bbox } from './project2d.js';
import { esc } from './svgkit.js';

/** A dimension line between two plan points, offset to the left of a→b. */
export function planDim(P, a, b, label = `${Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))}`) {
  const [x1, y1] = P(a), [x2, y2] = P(b), ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, up = ang > 90 || ang <= -90 ? ang + 180 : ang;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="0.6"/>${[[x1, y1], [x2, y2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#333"/>`).join('')}`
    + `<text transform="translate(${((x1 + x2) / 2).toFixed(1)},${((y1 + y2) / 2).toFixed(1)}) rotate(${up.toFixed(1)})" y="-3" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(label)}</text>`;
}

const wrap = (text, n) => text.split(' ').reduce((o, w) => { if (`${o.at(-1)} ${w}`.length > n && o.at(-1)) o.push(w); else o[o.length - 1] = `${o.at(-1)} ${w}`.trim(); return o; }, ['']);

/**
 * A plan with a legend on its right. `legend`: rows [symbol, text], the symbol an SVG string drawn at (0, 0) to 26 px wide.
 * @param {{ title: string, cls: string, around: number[][], margin: number, s: number, legend: string[][], foot: string, draw: (g: { P: (p: number[]) => number[], pts: (q: number[][]) => string, s: number }) => string[], extra?: (x: number, y: number) => { svg: string, h: number, w: number } }} D
 */
export function planFrame({ title, cls, around, margin, s, legend, foot, draw, extra }) {
  const [x0, y0, x1, y1] = bbox([around]), pad = margin * s + 26, chars = 62;
  const rows = legend.flatMap(([sym, text]) => wrap(text, chars).map((l, i) => [i ? '' : sym, l]));
  const lx = (x1 - x0) * s + 2 * pad + 6, top = 34, probe = extra ? extra(0, 0) : { svg: '', h: 0, w: 0 };
  const W = lx + Math.max(chars * 5.2 + 40, probe.w + 10), H = Math.max((y1 - y0) * s + 2 * pad, rows.length * 13 + 24 + probe.h) + top + 18 + 13 * wrap(foot, Math.floor(W / 5.3)).length;
  const P = (p) => [Number((pad + (p[0] - x0) * s).toFixed(1)), Number((top + pad + (y1 - p[1]) * s).toFixed(1))], pts = (q) => q.map((p) => P(p).join(',')).join(' ');
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="${cls}" data-s="${s}" font-family="sans-serif" font-size="11">`,
    `<text x="12" y="18" font-size="14" font-weight="bold">${esc(title)}</text>`, ...draw({ P, pts, s })];
  rows.forEach(([sym, l], i) => { const y = top + 14 + i * 13; out.push(sym ? `<g transform="translate(${lx.toFixed(1)},${y - 4})">${sym}</g>` : '', `<text x="${(lx + 32).toFixed(1)}" y="${y}" font-size="10">${esc(l)}</text>`); });
  if (extra) out.push(extra(lx, top + 24 + rows.length * 13).svg);
  wrap(foot, Math.floor(W / 5.3)).forEach((l, i, a) => out.push(`<text x="12" y="${(H - 8 - 13 * (a.length - 1 - i)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** Symbols of a legend. */
export const line = (colour, w = 1.6, dash = '') => `<line x1="0" y1="0" x2="26" y2="0" stroke="${colour}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
export const patch = (fill, stroke = '#555') => `<rect x="0" y="-5" width="26" height="9" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>`;
export const dot = (colour, r = 3.2) => `<circle cx="13" cy="0" r="${r}" fill="${colour}"/>`;
