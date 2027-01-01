// The window and door schedule (*fönster- och dörrförteckning*): what the window maker needs to give a price and what the
// builder checks at delivery. Every opening of layout.windows (generate/house/windowrules.js) in a table, and above it
// each size once, seen from outside, on the floor line. In pages of at most PER_PAGE rows.
import { esc, template, wrapText } from './svgkit.js';

const PER_PAGE = 16, W = 960;
/** @type {[number, string][]} */
const COLS = [[0, 'Mark'], [52, 'What'], [160, 'Room'], [330, 'Hole in the wall'], [430, 'Unit (frame outside)'], [548, 'Sill'], [592, 'Hinges'], [644, 'U-value'], [694, 'Order with']];

/** What the row needs beside its size. */
function extras(r, t) {
  return [
    r.glass === 'safety' && t('safety glass'), r.glass === 'laminated' && t('laminated safety glass'),
    r.child === 'lock' && t('child safety catch **'), r.child === 'catch' && t('child safety catch'),
    r.tilt && t('tilt and turn (kipp-dreh)'), r.screen && t('external screen'),
    r.escape && t('way out in a fire *'), r.fire && t('fire class EI 30, fixed'),
  ].filter(Boolean).join('; ');
}

const what = (r, t) => (r.kind === 'roofWindow' ? t('roof window') : r.kind === 'window' ? t('window') : r.product === 'garage_door' ? t('garage door') : !r.outer ? t('interior door') : r.width >= 1500 ? t('patio door') : t('outer door'));

/** The frame outside: 20 mm smaller than the hole; a roof window is named by its frame. */
const unit = (r) => (r.kind === 'roofWindow' ? [r.width, r.height] : [r.width - 20, r.height - 20]);

/** One size from outside: frame, glass, hinge side, its height above the floor. */
function sketch(r, x, base, s, t) {
  const [uw, uh] = unit(r), w = uw * s, h = uh * s, y = base - ((r.sill ?? 1300) + 10) * s - h, out = [`<rect x="${x}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#fff" stroke="#222" stroke-width="1"/>`];
  const f = 90 * s, glazed = r.kind !== 'door' || (r.outer && r.width >= 1200 && r.product !== 'garage_door');
  if (glazed) out.push(`<rect x="${(x + f).toFixed(1)}" y="${(y + f).toFixed(1)}" width="${(w - 2 * f).toFixed(1)}" height="${(h - 2 * f).toFixed(1)}" fill="${r.glass ? '#bcd9ea' : '#e4f0f6'}" stroke="#555" stroke-width="0.6"/>`);
  const dash = (p) => out.push(`<polyline points="${p.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#555" stroke-width="0.6" stroke-dasharray="4 2"/>`);
  if (r.tilt) dash([[x, y], [x + w / 2, y + h], [x + w, y]]);          // tilts on its lower edge too
  if (r.screen) out.push(`<rect x="${(x - 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" width="${(w + 4).toFixed(1)}" height="5" fill="#3f4548"/>`);
  if (r.hinge && r.product !== 'garage_door') { const [a, b] = r.hinge === 'right' ? [x + w, x] : [x, x + w]; out.push(`<polyline points="${b.toFixed(1)},${y.toFixed(1)} ${a.toFixed(1)},${(y + h / 2).toFixed(1)} ${b.toFixed(1)},${(y + h).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.6" stroke-dasharray="4 2"/>`); }
  out.push(`<text x="${(x + w / 2).toFixed(1)}" y="${(base + 12).toFixed(1)}" text-anchor="middle" font-size="8.5">${uw} × ${uh}</text>`, `<text x="${(x + w / 2).toFixed(1)}" y="${(base + 23).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="#555">${esc(template(t, '{n} pcs', { n: r.n }))}</text>`);
  return out.join('');
}

/** The notes under the schedule. */
const notes = (t, more) => [t('Seen from outside; the dashed lines meet at the hinges, the line is the finished floor. The unit is 20 mm smaller than the hole; sill: from the floor to the lower edge of the hole.'),
  t('* large enough to climb out of (BFS 2024:7 26 §): order it to open without a key and to stay open. ** locks shut, and holds an opening of at most 100 mm (BFS 2024:9 4 §).'),
  t('Darker glass: safety glass (BFS 2024:9). Measure the holes in the finished frame before you order.'),
  ...(more ? [t('Two sets of dashed lines: a window that tilts and turns inwards. A dark bar over it: an external screen.')] : [])];

const sizeKey = (r) => [r.kind, r.outer, r.width, r.height, r.sill, r.hinge, !!r.glass, !!r.tilt, !!r.screen].join();

/** The pages of the schedule as SVG strings. @param {any} model @param {(s: string) => string} [t] @returns {string[]} */
export function windowSchedule(model, t = (x) => x, { s = 0.05 } = {}) {
  const rows = [...(model.layout?.windows ?? [])].sort((a, b) => Number(b.outer) - Number(a.outer) || a.storey - b.storey || (a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : 0) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  const storeys = (model.layout?.storeys ?? []).length > 1, pages = [];
  for (let i = 0; i < rows.length; i += PER_PAGE) {
    const mine = rows.slice(i, i + PER_PAGE), sizes = new Map();
    for (const r of mine) { const k = sizeKey(r); if (!sizes.has(k)) sizes.set(k, { ...r, n: rows.filter((x) => sizeKey(x) === k).length }); }   // of the whole house
    // the sketches in lines as wide as the sheet
    const lines = [[]]; let x = 14;
    for (const r of sizes.values()) { const w = Math.max(56, (r.width - 20) * s) + 18; if (x + w > W) { lines.push([]); x = 14; } lines.at(-1).push([r, x + (w - 18 - (r.width - 20) * s) / 2]); x += w; }
    const tall = lines.map((l) => Math.max(...l.map(([r]) => ((r.sill ?? 1300) + r.height) * s)) + 40), top = 34 + tall.reduce((a, b) => a + b, 0) + 14, more = mine.some((r) => r.tilt || r.screen) ? 1 : 0, foot = notes(t, more).flatMap((l) => wrapText(l, Math.floor((W - 24) / 4.9))), H = top + 36 + mine.length * 14 + foot.length * 12;
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H.toFixed(0)}" class="window-schedule" data-s="${s}" font-family="sans-serif" font-size="9.5">`,
      `<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Window and door schedule (fönster- och dörrförteckning)'))}</text>`];
    let y = 34;
    for (const [k, l] of lines.entries()) { const base = y + tall[k] - 34; out.push(`<line x1="8" y1="${base.toFixed(1)}" x2="${W - 8}" y2="${base.toFixed(1)}" stroke="#999" stroke-width="0.7"/>`, ...l.map(([r, rx]) => sketch(r, rx, base, s, t))); y += tall[k]; }
    out.push(...COLS.map(([cx, name]) => `<text x="${12 + cx}" y="${top}" font-weight="bold">${esc(t(name))}</text>`), `<line x1="8" y1="${top + 4}" x2="${W - 8}" y2="${top + 4}" stroke="#222"/>`);
    mine.forEach((r, j) => {
      const cells = [r.id, what(r, t), `${r.room ? r.room.name ?? r.room.id : '–'}${storeys ? ` (${t(r.storey ? 'upper storey' : 'ground storey')})` : ''}`, r.kind === 'roofWindow' ? '–' : `${r.width} × ${r.height}`, unit(r).join(' × '), r.kind === 'door' || r.sill == null ? '–' : r.sill, r.hinge && r.product !== 'garage_door' ? t(r.hinge) : '–', r.u ?? '–', extras(r, t)];
      if (j % 2) out.push(`<rect x="8" y="${top + 6 + j * 14}" width="${W - 16}" height="14" fill="#f4f4f0"/>`);
      cells.forEach((v, c) => out.push(`<text x="${12 + COLS[c][0]}" y="${top + 16 + j * 14}">${esc(v)}</text>`));
    });
    foot.forEach((l, k) => out.push(`<text x="12" y="${top + 40 + mine.length * 14 + k * 12}" fill="#333">${esc(l)}</text>`));
    pages.push(`${out.join('')}</svg>`);
  }
  return pages;
}
