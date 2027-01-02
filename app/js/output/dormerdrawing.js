// The dormer (takkupa) on its own sheet: a view of its front from outside and a section through its middle, both
// cropped to the dormer with a margin, the members named in a column beside the drawing (name, section, count).
// Generic: it finds the dormers from their parts (origin rule:roof.dormer) and cuts and projects the model.
import { viewFrame, project, cut, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { clipBox } from '../core/geometry.js';
import { esc, sec, wrapText } from './svgkit.js';

const IS = (d) => d.origin === 'rule:roof.dormer';
/** Left off the view so the framing shows: the boards and sheets on the outside and the inside. */
const LINING = new Set([ROLE.batten, ROLE.cavityBatten, ROLE.lining, ROLE.plasterboard, ROLE.ceiling]);
const COVER = new Set([...LINING, ROLE.cladding, ROLE.claddingBoard, ROLE.cornerBoard, ROLE.fascia, ROLE.roofBoarding,
  ROLE.roofCovering, ROLE.dormerCovering]);
/** Named beside the drawing besides the dormer's own members: the floor header under it and the stair trimmers. */
const NAMED = new Set([ROLE.dormerFloorHeader, ROLE.headerJoist]);

/** The dormers of a model: per group of dormer parts its extent in plan and the side of the ridge it stands on. */
export function dormersOf(model) {
  const parts = model.parts.filter(IS);
  const L = model.layout, ridgeX = !L?.roofRects?.[0] || Math.abs(L.roofRects[0].ridge[1][0] - L.roofRects[0].ridge[0][0]) > 1;
  const along = ridgeX ? 0 : 1, groups = [];
  for (const d of parts.sort((a, b) => a.mid[along] - b.mid[along])) {
    const g = groups.find((x) => d.mid[along] < x.hi + 600);
    if (g) { g.parts.push(d); g.hi = Math.max(g.hi, d.mid[along]); } else groups.push({ parts: [d], hi: d.mid[along] });
  }
  return groups.map((g) => {
    const pts = g.parts.flatMap((d) => [...d.bottom, ...d.top]);
    const lo = Math.min(...pts.map((p) => p[along])), hi = Math.max(...pts.map((p) => p[along]));
    const across = g.parts.reduce((a, d) => a + d.mid[1 - along], 0) / g.parts.length, ridge = L.roofRects?.[0]?.ridge?.[0]?.[1 - along] ?? 0;
    // the side it looks out to: a ridge along x, south (y < ridge) or north; along y, west or east
    const dir = ridgeX ? (across < ridge ? 'S' : 'N') : (across < ridge ? 'W' : 'E');
    return { lo, hi, mid: (lo + hi) / 2, dir, cutDir: ridgeX ? 'E' : 'N', parts: g.parts };
  });
}

/** The letters on a line of that column. */
const NAME = 35;

/** The members named in a column right of the drawing, each with a leader to one of its pieces. */
function callouts(out, items, X, Z, xr, ztop, t) {
  const kinds = [];
  for (const x of items) {
    if (x.d.hardware || !x.d.section) continue;
    const key = `${x.d.name}|${x.d.section ?? ''}`;
    const k = kinds.find((y) => y.key === key);
    if (k) k.n++; else kinds.push({ key, x, n: 1 });
  }
  kinds.sort((a, b) => bbox([b.x.poly])[3] - bbox([a.x.poly])[3]);
  const tx = X(xr) + 40;
  let row = 0;
  for (const k of kinds) {
    const [a, b, c, d] = bbox([k.x.poly]), px = X((a + c) / 2), pz = Z((b + d) / 2), ty = Z(ztop) + 14 * row + 6;
    // a long name on two lines: the column keeps its width, so the two drawings stay beside each other
    const lines = wrapText(`${t(k.x.d.name)} ${sec(k.x.d.section).replace(/ /g, '\u00a0')}`, NAME);
    out.push(`<line x1="${px.toFixed(1)}" y1="${pz.toFixed(1)}" x2="${(tx - 4).toFixed(1)}" y2="${(ty - 3).toFixed(1)}" stroke="#333" stroke-width="0.4"/><circle cx="${px.toFixed(1)}" cy="${pz.toFixed(1)}" r="1.5" fill="#333"/>`);
    lines.forEach((l, i) => out.push(`<text x="${tx.toFixed(1)}" y="${(ty + 11 * i).toFixed(1)}" font-size="10">${esc(l)}</text>`));
    row += 1 + (lines.length - 1) * 0.85;
  }
  return kinds.length;
}

/**
 * A view of the dormer from outside, or (cut: true) a section through its middle, cropped to the dormer.
 * @param {any} model @param {any} D one of dormersOf(model) @param {(s: string) => string} [t]
 * @param {{ s?: number, cut?: boolean }} [o]
 */
export function dormerDrawing(model, D, t = (x) => x, { s = 0.06, cut: section = false } = {}) {
  const L = model.layout, F = viewFrame(section ? D.cutDir : D.dir);
  const things = [...model.parts, ...(model.shapes ?? [])].filter((d) => !(d.hardware && !section) && d.layer !== 'insulation' && d.role !== ROLE.vapourBarrier);
  // the cut: through the dormer rafter nearest the middle (E and N look along +x and +y)
  const dr = D.parts.filter((d) => d.role === ROLE.dormerRafter).map((d) => d.mid[0] * F.n[0] + d.mid[1] * F.n[1]);
  // (a gable dormer: through its ridge beam)
  const rb = D.parts.find((d) => d.name === 'Ridge beam (dormer)');
  const c = rb ? rb.mid[0] * F.n[0] + rb.mid[1] * F.n[1] : dr.length ? dr.reduce((a, r) => (Math.abs(r - D.mid) < Math.abs(a - D.mid) ? r : a)) : D.mid;
  // the extent of the dormer in this view, with a margin of roof around it
  const own = D.parts.map((d) => project(d, F)).filter((x) => x.poly.length);
  const [fx0, , fx1, fz1] = bbox(own.map((x) => x.poly));
  const zFloor = L.zF + (L.storeys?.[1]?.z ?? 0);
  const box = section ? [fx0 - 600, zFloor - 400, fx1 + 400, fz1 + 300] : [fx0 - 700, zFloor - 400, fx1 + 700, fz1 + 300];
  const raw = section
    ? things.map((d) => ({ d, poly: d.hardware ? [] : cut(d, F, c) })).filter((x) => x.poly.length)
    : things.map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length).sort((a, b) => a.mid - b.mid);
  const items = raw.map((x) => ({ ...x, poly: clipBox(x.poly, box) })).filter((x) => x.poly.length);
  if (!items.length) return '';
  const [x0, z0, x1, z1] = section ? box : bbox(items.map((x) => x.poly));
  const pad = 40, lw = 175, W = (x1 - x0) * s + 2 * pad + lw, H = (z1 - z0) * s + 2 * pad + 56;
  const X = (x) => pad + (x - x0) * s, Z = (z) => pad + 20 + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="dormer" data-s="${s}" font-family="sans-serif" font-size="11">`];
  const names = { N: 'north', E: 'east', S: 'south', W: 'west' };
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(section ? t(rb ? 'Dormer: section through the ridge beam' : 'Dormer: section through a dormer rafter') : t('Dormer: framing seen from outside'))} (${esc(t(`seen from the ${names[section ? D.cutDir : D.dir]}`))})</text>`);
  // the view: the framing only (the cladding and the roof covering left off, so the members show)
  const shown = section ? items : items.filter((x) => !COVER.has(x.d.role));
  // the section: what lies beyond the cut in grey, for the context (the trimmers, the cheek, the window)
  if (section) for (const x of things.filter((d) => !d.hardware && !LINING.has(d.role)).map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length && x.near < c - 1 && x.near > D.lo - 700).sort((a, b) => a.mid - b.mid)) {
    const poly = clipBox(x.poly, box);
    if (poly.length) out.push(`<polygon points="${poly.map(P).join(' ')}" fill="#f1f1f1" stroke="#b5b5b5" stroke-width="0.3"/>`);
  }
  for (const x of shown) out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="${colourOf(model, x.d)}" stroke="${section ? '#222' : '#4d4d4d'}" stroke-width="${section ? 0.6 : 0.35}"/>`);
  // the break lines where the drawing is cropped
  out.push(`<rect x="${X(x0).toFixed(1)}" y="${Z(z1).toFixed(1)}" width="${((x1 - x0) * s).toFixed(1)}" height="${((z1 - z0) * s).toFixed(1)}" fill="none" stroke="#888" stroke-width="0.5" stroke-dasharray="10 3 2 3"/>`);
  callouts(out, shown.filter((x) => IS(x.d) || NAMED.has(x.d.role) || (section && (x.d.role === ROLE.rafter || x.d.role === ROLE.joist))), X, Z, x1, z1, t);
  // the width of the dormer and its floor level
  if (!section) {
    const yd = Z(z0) + 22;
    out.push(`<line x1="${X(fx0)}" y1="${yd}" x2="${X(fx1)}" y2="${yd}" stroke="#333" stroke-width="0.6"/>${[fx0, fx1].map((x) => `<line x1="${X(x)}" y1="${yd - 5}" x2="${X(x)}" y2="${yd + 5}" stroke="#333"/>`).join('')}<text x="${(X(fx0) + X(fx1)) / 2}" y="${yd - 4}" text-anchor="middle" font-size="10">${Math.round(fx1 - fx0)}</text>`);
  }
  out.push(`<line x1="${X(x0) - 8}" y1="${Z(zFloor)}" x2="${X(x0)}" y2="${Z(zFloor)}" stroke="#333"/><text x="${X(x0) + 4}" y="${Z(zFloor) - 4}" font-size="9">${esc(t('floor'))} +${Math.round(zFloor - L.zF)}</text>`);
  const low = D.parts.some((d) => d.name === 'Lower header (växel)');
  const note = t(section ? 'Parts in the cut in colour, beyond the cut in grey. The rafters beside the dormer are doubled (trimmers); the upper header carries the short rafters above it.' : 'Cladding, roof boarding and covering left off so the framing shows; cropped at the dash-dot line.') + (section && low ? ` ${t('Set back from the facade: the lower header carries the rafters below the dormer, the front wall stands on the floor joists behind it.')}` : '') + (section && rb ? ` ${t('Gable dormer: the ridge beam on the posts in the front gable and in a hanger on the upper header; the valley rafters run from the trimmers to its end.')}` : '');
  const wrap = Math.floor((W - 24) / 5.2), lines = note.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > wrap) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, ['']);
  lines.forEach((l, i) => out.push(`<text x="12" y="${H - 8 - 13 * (lines.length - 1 - i)}" font-size="10">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}
