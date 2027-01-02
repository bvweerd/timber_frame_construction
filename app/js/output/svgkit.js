// Small helpers shared by the drawings, tables and the UI that write SVG or HTML as strings: escaping, section labels,
// translated templates and the leader of a callout. Pure; no DOM.

/** Escape text for SVG or HTML (undefined and null as empty). @param {any} s */
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** For the head of a page that is exported or printed: it runs nothing and fetches nothing, whatever a text in it holds. */
export const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'; base-uri 'none'">`;

/** A section as people write it: '45x195' → '45 × 195'. @param {any} x */
export const sec = (x) => String(x ?? '').replace('x', ' × ');

/**
 * A translated template with its {placeholders} filled (also when the translation function leaves them, as the
 * default `(x) => x` of the Node tools does). @param {(k: string, v?: any) => string} t @param {string} k @param {Record<string, any>} v
 */
export const template = (t, k, v) => t(k, v).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));

/** The smallest text on a sheet, mm (practice: 1.8 to 2.5 mm to read on site). */
export const LEAST = 1.8;

/** About the width of a text in a plain sans-serif, in the units of its size. @param {string} text @param {number} size @param {boolean} [bold] */
function textWidth(text, size, bold = false) {
  let w = 0;
  for (const c of text) w += /[iljI.,:;'|!]/.test(c) ? 0.26 : /[ftr \-()/·]/.test(c) ? 0.32 : /[mwMW→]/.test(c) ? 0.87 : /[A-ZÅÄÖ]/.test(c) ? 0.7 : 0.56;
  return Math.max(w, text.length * 0.48) * size * (bold ? 1.07 : 1);
}

/** Two SVG transforms [a, b, c, d, e, f] after each other. */
const chain = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];

/** A transform attribute (translate, rotate, scale) as [a, b, c, d, e, f]. @param {string} [text] */
function transform(text = '') {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, k, v] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const n = v.trim().split(/[\s,]+/).map(Number), r = ((n[0] ?? 0) * Math.PI) / 180, [x, y] = [n[1] ?? 0, n[2] ?? 0];
    if (k === 'translate') m = chain(m, [1, 0, 0, 1, n[0], x]);
    if (k === 'scale') m = chain(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    if (k === 'rotate') m = chain(chain(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), x, y]), [1, 0, 0, 1, -x, -y]);
  }
  return m;
}

/**
 * A view with room for all its texts: where a name or a level runs over an edge, the edge moves out and nothing in the
 * view moves. A longer word of another language is so never cut off. It reads what the drawings here write: double
 * quotes, the words straight in the <text> (no <tspan>, no dx), its size on the text or on the <svg>. @param {string} svg with viewBox "0 0 w h"
 * @param {number} [d] the scale it is printed at: a small text is printed at LEAST
 */
export function roomForTexts(svg, d = 0) {
  const head = /^<svg[^>]*>/.exec(svg)?.[0] ?? '', vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(head);
  if (!vb) return svg;
  const at = (s, k) => new RegExp(`\\b${k}="([^"]*)"`).exec(s)?.[1], [W, H] = [Number(vb[1]), Number(vb[2])], least = LEAST * Number(at(head, 'data-s') ?? 0) * d, own = Number(at(head, 'font-size') ?? 11);
  const stack = [[1, 0, 0, 1, 0, 0]], box = [0, 0, W, H], gap = 3;
  for (const [, close, tag, attrs, self, words] of svg.slice(head.length).matchAll(/<(\/?)(g|text)\b([^>]*?)(\/?)>([^<]*)/g)) {
    if (close) { if (tag === 'g' && stack.length > 1) stack.pop(); continue; }
    const turn = at(attrs, 'transform'), M = turn ? chain(stack[stack.length - 1], transform(turn)) : stack[stack.length - 1];
    if (tag === 'g') { if (!self) stack.push(M); continue; }
    if (!words.trim()) continue;
    const size = Math.max(least, Number(at(attrs, 'font-size') ?? own)), w = textWidth(words.replace(/&\w+;/g, '&'), size, attrs.includes('bold')), a = at(attrs, 'text-anchor'), y = Number(at(attrs, 'y') ?? 0);
    const x = Number(at(attrs, 'x') ?? 0) - (a === 'end' ? w : a === 'middle' ? w / 2 : 0);
    for (const [p, q] of [[x, y], [x + w, y], [x, y - size * 0.72], [x + w, y - size * 0.72]]) {
      const u = M[0] * p + M[2] * q + M[4], v = M[1] * p + M[3] * q + M[5];
      if (u < 0) box[0] = Math.min(box[0], u - gap);
      if (v < 0) box[1] = Math.min(box[1], v - gap);
      if (u > W) box[2] = Math.max(box[2], u + gap);
      if (v > H) box[3] = Math.max(box[3], v + gap);
    }
  }
  const [x0, y0, x1, y1] = box;
  if (!x0 && !y0 && x1 === W && y1 === H) return svg;
  const wide = head.replace(vb[0], `viewBox="0 0 ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}"`);
  return `${wide}<g transform="translate(${(-x0).toFixed(1)} ${(-y0).toFixed(1)})">${svg.slice(head.length).replace(/<\/svg>\s*$/, '')}</g></svg>`;
}

/**
 * A view drawn for its scale, so its texts keep their size on paper: the first scale that fits the cell, else the last.
 * @param {(d: number) => string} draw the SVG for scale 1:d @param {number[]} scales @param {{ w: number, h: number }} cell mm of paper
 * @returns {[string, number[], any]} a view of a sheet: SVG, its scale, its cell
 */
export function toScale(draw, scales, cell) {
  for (const d of scales) {
    const svg = roomForTexts(draw(d), d), [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [], k = Number(/data-s="([\d.e-]+)"/.exec(svg)?.[1]) * d;
    if (!svg || d === scales[scales.length - 1] || (Number(w) / k <= cell.w && Number(h) / k <= cell.h)) return [svg, [d], cell];
  }
  return ['', scales, cell];
}

/** Text in lines of at most n characters. @param {string} text @param {number} n */
export function wrapText(text, n) {
  const out = [''];
  for (const w of String(text).split(' ')) if (out.at(-1) && `${out.at(-1)} ${w}`.length > n) out.push(w); else out[out.length - 1] = `${out.at(-1)} ${w}`.trim();
  return out;
}

/**
 * A callout: a dot on the member at (px, pz), a line to (tx, tz) and the text there (anchor 'start' or 'end'), in
 * SVG coordinates. @param {string[]} out @param {number} px @param {number} pz @param {number} tx @param {number} tz
 * @param {string} text @param {string} anchor
 */
export function leader(out, px, pz, tx, tz, text, anchor) {
  out.push(`<line x1="${px.toFixed(1)}" y1="${pz.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(tz - 3).toFixed(1)}" stroke="#333" stroke-width="0.5"/><circle cx="${px.toFixed(1)}" cy="${pz.toFixed(1)}" r="1.5" fill="#333"/><text x="${(tx + (anchor === 'end' ? -2 : 2)).toFixed(1)}" y="${tz.toFixed(1)}" text-anchor="${anchor}" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(text)}</text>`);
}
