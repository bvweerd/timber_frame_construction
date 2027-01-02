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

/**
 * A view drawn for its scale, so its texts keep their size on paper: the first scale that fits the cell, else the last.
 * @param {(d: number) => string} draw the SVG for scale 1:d @param {number[]} scales @param {{ w: number, h: number }} cell mm of paper
 * @returns {[string, number[], any]} a view of a sheet: SVG, its scale, its cell
 */
export function toScale(draw, scales, cell) {
  for (const d of scales) {
    const svg = draw(d), [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [], k = Number(/data-s="([\d.e-]+)"/.exec(svg)?.[1]) * d;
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
