// The kit of the detail drawings (details.js, structuredetails.js): a crop of the model cut at a plane, with numbered notes,
// hardware, fasteners, dimensions and extra lines. Pure; SVG strings with data-s for the sheets.
import { cut, project, bbox, seams } from './project2d.js';
import { esc, wrapText } from './svgkit.js';
import { ROLE, STUDS, TRUSS } from '../core/roles.js';
import { colourOf } from '../core/model.js';

export const WOOD = '#e6c88f', WARM = '#f8e6b0', BLUE = '#1f5fbf', RED = '#b3261e', GREEN = '#2e7d32';
const WOOL = (d) => d.layer === 'insulation' && d.role !== ROLE.windDeflector;
/** What a detail avoids: it cuts where the wall shows its whole insulation. */
const FRAMING = new Set([...STUDS, ...TRUSS, ROLE.rafter, ROLE.header, ROLE.loftJoist, ROLE.loftRiser, ROLE.loftHatch, ROLE.hatchNoggin, ROLE.hatchTrimmer, ROLE.hatchWell, ROLE.cornerBoard]);
/** Convex polygon cut to box [x0, z0, x1, z1]. */
function inBox(p, /** @type {number[]} */ [x0, z0, x1, z1]) {
  for (const [k, lim, sg] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const q = []; const d = (a) => sg * (a[k] - lim);
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = d(a), db = d(b); if (da >= 0) q.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); q.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); } });
    p = q;
  }
  return p;
}
/** Segment cut to the box, or null. */
function segIn(a, b, [x0, z0, x1, z1]) {
  let f0 = 0, f1 = 1; const dx = b[0] - a[0], dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dz, a[1] - z0], [dz, z1 - a[1]]]) {
    if (p === 0) { if (q < 0) return null; } else { const f = q / p; if (p < 0) f0 = Math.max(f0, f); else f1 = Math.min(f1, f); }
  }
  return f0 < f1 ? [[a[0] + f0 * dx, a[1] + f0 * dz], [a[0] + f1 * dx, a[1] + f1 * dz]] : null;
}
export const mapped = (t) => (k, v = {}) => t(k).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
export const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];

/**
 * Crop of the model (geometry cut to the box) in a view frame F at depth c, to box [x0, z0, x1, z1]; marks (extra lines) and numbered notes.
 * @param {any} model @param {{ title: string, F: any, c: number, box: number[], minW?: number, beyond?: (d: any) => boolean, beyondFill?: string, under?: (g: any) => string,
 *   front?: (d: any) => boolean, hide?: (d: any) => boolean, hard?: (d: any) => boolean, fix?: (f: any) => boolean, marks?: (g: any) => string, notes: { at: number[], to: number[], text: string }[] }} D
 */
export function crop(model, D, s) {
  const [x0, z0, x1, z1] = D.box, pad = 34, W = Math.max((x1 - x0) * s + 2 * pad, D.minW ?? 0), Hd = (z1 - z0) * s;
  // the title clear of the scale at the right of the sheet; a balloon whole inside the drawing
  const title = wrapText(D.title, Math.floor((W - 60) / 7)), top = 29 + 15 * title.length, inX = (x) => Math.min(W - 10, Math.max(10, x));
  const lines = D.notes.flatMap((n, i) => wrapText(`${n.text}`, Math.floor((W - 2 * pad - 20) / 5)).map((l, k) => [k ? '' : String(i + 1), l]));
  const H = top + Hd + 34 + lines.length * 13;
  const X = (x) => pad + (x - x0) * s, Z = (z) => top + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="detail" data-s="${s}" font-family="sans-serif" font-size="10">`];
  title.forEach((l, i) => out.push(`<text x="12" y="${18 + 15 * i}" font-size="13" font-weight="bold">${esc(l)}</text>`));
  // the usual sign for mineral wool: a wavy line
  out.push('<defs><pattern id="wool" width="16" height="22" patternUnits="userSpaceOnUse"><path d="M 0 5 C 5 5 5 16 8 16 C 11 16 11 5 16 5" fill="none" stroke="#b08d2e" stroke-width="0.6"/></pattern></defs>');
  if (D.under) out.push(D.under({ X, Z, P, box: D.box }));
  const things = [...model.parts, ...model.shapes].filter((d) => !d.hardware && !D.hide?.(d));
  // the insulation first, the timber and the sheets over it
  const cuts = things.map((d) => ({ d, poly: cut(d, D.F, D.c) })).filter((q) => q.poly.length);
  for (const q of cuts.filter((x) => WOOL(x.d))) out.push(poly({ d: q.d, poly: inBox(q.poly, D.box) }, P, model));
  if (D.beyond) for (const d of things.filter(D.beyond)) { const q = project(d, D.F); out.push(`<polygon points="${inBox(q.poly, D.box).map(P).join(' ')}" fill="${D.beyondFill ?? '#fff'}" fill-opacity="${D.beyondFill ? 0.9 : 0.35}" stroke="#777" stroke-width="0.6" stroke-dasharray="5 3"/>`); }
  for (const q of cuts.filter((x) => !WOOL(x.d))) out.push(poly({ d: q.d, poly: inBox(q.poly, D.box) }, P, model));
  // what lies in front, over the sheets; no line where the drawn pieces of one board meet (a notched rafter)
  if (D.front) for (const q of cuts.filter((x) => D.front?.(x.d))) out.push(poly({ d: q.d, poly: inBox(q.poly, D.box) }, P, model));
  out.push(seams(cuts, P, (d) => colourOf(model, d), D.box));
  // the hardware and the fasteners near the cut, projected
  if (D.hard) for (const d of model.shapes.filter((x) => x.hardware && D.hard?.(x))) out.push(plate(project(d, D.F).poly.length ? project(d, D.F).poly : edgeOf(d, D.F), D.box, P));
  if (D.fix) for (const f of model.fixings.filter(D.fix)) { const e = f.pos.map((v, i) => v + f.dir[i] * f.L), q = segIn([dot(f.pos, D.F.r), dot(f.pos, D.F.up)], [dot(e, D.F.r), dot(e, D.F.up)], /** @type {any} */ (D.box)); if (q) out.push(`<polyline points="${q.map(P).join(' ')}" fill="none" stroke="${RED}" stroke-width="1"/><circle cx="${X(q[0][0]).toFixed(1)}" cy="${Z(q[0][1]).toFixed(1)}" r="1.6" fill="${RED}"/>`); }
  if (D.marks) out.push(D.marks({ X, Z, P, box: D.box }));
  out.push(`<rect x="${X(x0)}" y="${Z(z1)}" width="${(x1 - x0) * s}" height="${Hd}" fill="none" stroke="#999" stroke-width="0.4" stroke-dasharray="8 4"/>`);
  D.notes.forEach((n, i) => out.push(`<line x1="${X(n.at[0]).toFixed(1)}" y1="${Z(n.at[1]).toFixed(1)}" x2="${inX(X(n.to[0])).toFixed(1)}" y2="${Z(n.to[1]).toFixed(1)}" stroke="#222" stroke-width="0.6"/><circle cx="${X(n.at[0]).toFixed(1)}" cy="${Z(n.at[1]).toFixed(1)}" r="1.8" fill="#222"/><circle cx="${inX(X(n.to[0])).toFixed(1)}" cy="${Z(n.to[1]).toFixed(1)}" r="8" fill="#fff" stroke="#222" stroke-width="0.8"/><text x="${inX(X(n.to[0])).toFixed(1)}" y="${(Z(n.to[1]) + 3.5).toFixed(1)}" text-anchor="middle" font-size="10">${i + 1}</text>`));
  lines.forEach(([n, l], i) => out.push(`<text x="${pad}" y="${top + Hd + 24 + i * 13}" font-weight="bold">${n}</text><text x="${pad + 18}" y="${top + Hd + 24 + i * 13}">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** A thin plate seen on its edge: the segment it covers. */
function edgeOf(d, F) {
  const q = [...d.bottom, ...d.top].map((p) => [dot(p, F.r), dot(p, F.up)]), far = q.flatMap((a) => q.map((b) => [a, b]));
  return far.reduce((m, x) => (Math.hypot(x[0][0] - x[1][0], x[0][1] - x[1][1]) > Math.hypot(m[0][0] - m[1][0], m[0][1] - m[1][1]) ? x : m));
}
/** Hardware: its outline half transparent, on its edge a thick line. */
function plate(p, box, P) {
  if (p.length === 2) { const q = segIn(p[0], p[1], /** @type {[number, number, number, number]} */ (box)); return q ? `<polyline points="${q.map(P).join(' ')}" fill="none" stroke="#222" stroke-width="2.4"/>` : ''; }
  const q = inBox(p, box);
  return q.length < 3 ? '' : `<polygon points="${q.map(P).join(' ')}" fill="#444" fill-opacity="0.45" stroke="#222" stroke-width="1"/>`;
}
/** A dimension line from a to b with its length (or the text) in the middle. @param {any} g @param {number[]} a @param {number[]} b */
export function dim(g, a, b, text = `${Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))}`) {
  const up = Math.abs(b[0] - a[0]) < 1, x = (g.X(a[0]) + g.X(b[0])) / 2, y = (g.Z(a[1]) + g.Z(b[1])) / 2, t = up ? [3, 0] : [0, 3];
  return `<line x1="${g.X(a[0]).toFixed(1)}" y1="${g.Z(a[1]).toFixed(1)}" x2="${g.X(b[0]).toFixed(1)}" y2="${g.Z(b[1]).toFixed(1)}" stroke="#222" stroke-width="0.6"/>${[a, b].map((p) => `<line x1="${(g.X(p[0]) - t[0]).toFixed(1)}" y1="${(g.Z(p[1]) - t[1]).toFixed(1)}" x2="${(g.X(p[0]) + t[0]).toFixed(1)}" y2="${(g.Z(p[1]) + t[1]).toFixed(1)}" stroke="#222" stroke-width="1"/>`).join('')}<text x="${(up ? x + 4 : x).toFixed(1)}" y="${(up ? y + 3 : y - 3).toFixed(1)}" text-anchor="${up ? 'start' : 'middle'}" font-size="9" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(text)}</text>`;
}

function poly({ d, poly: p }, P, model) {
  const ins = d.layer === 'insulation', w = ins && WOOL(d);
  if (p.length < 3) return '';
  const pts = p.map(P).join(' ');
  return `<polygon points="${pts}" fill="${colourOf(model, d)}" fill-opacity="${w ? 0.55 : 1}" stroke="#222" stroke-width="${ins ? 0.4 : 0.8}"/>${w ? `<polygon points="${pts}" fill="url(#wool)"/>` : ''}`;
}

export const pl = (g, pts, colour, w = 1.6, dash = '') => pts.slice(1).map((q, i) => segIn(pts[i], q, g.box)).filter(Boolean)
  .map((q) => `<polyline points="${q.map(g.P).join(' ')}" fill="none" stroke="${colour}" stroke-width="${w}"${dash ? '' : ' stroke-linecap="square"'}${dash ? ` stroke-dasharray="${dash}"` : ''}/>`).join('');
export const area = (g, p, fill, stroke = '#222', w = 0.8) => { const q = inBox(p, g.box); return q.length < 3 ? '' : `<polygon points="${q.map(g.P).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`; };
export const rect = (g, x0, z0, x1, z1, fill, stroke = '#222') => area(g, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], fill, stroke);

/** The frame of a wall seen in section: the right hand from outside to inside, the depth along the wall. */
export const frameAcross = (A) => ({ r: A.v, up: [0, 0, 1], n: A.u });

/** A place along wall w where the cut meets its whole insulation and no stud, header or truss, nearest to `want`. */
export function clearCut(model, w, F, want) {
  const L = model.layout, A = L.wallAxes[w], o = dot(A.o, F.n), out = dot(A.o, F.r), opens = L.openings[w] ?? [], len = L.lengths?.[w] ?? L.spans?.[w]?.[1] ?? 0;
  let best = null;
  const near = [...model.parts, ...model.shapes].filter((d) => FRAMING.has(d.role));
  for (let u = 500; u < len - 500; u += 25) {
    if (opens.some((x) => u > x.u0 - 250 && u < x.u1 + 250)) continue;
    if (best != null && Math.abs(u - want) >= Math.abs(best - want)) continue;
    if (near.some((d) => { const q = cut(d, F, o + u); return q.length && q.some((p) => p[0] > out - 200 && p[0] < out + 900); })) continue;
    best = u;
  }
  return best == null ? null : o + best;
}

/** Position [outer, inner] of a layer of the wall whose framing starts at `at`, from the model in the cut at level z. */
export function layerAt(model, F, c, z, role, at) {
  const b = [...model.parts, ...model.shapes].filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[1] <= z && q[3] >= z && q[2] > at - 250 && q[0] < at + 700);
  return b.length ? [Math.min(...b.map((q) => q[0])), Math.max(...b.map((q) => q[2]))] : null;
}

/** The exterior wall of the top storey on the line `at` of direction `r`. */
export function wallOn(L, r, at) {
  return Object.entries(L.wallAxes).filter(([w, A]) => L.exterior[w] && !/-(front|cheek\d*)$/.test(w) && Math.abs(dot(A.u, r)) < 0.01 && dot(A.v, r) > 0.9 && Math.abs(dot(A.o, r) - at) < 60).sort(([, a], [, b]) => b.o[2] - a.o[2])[0]?.[0];
}
