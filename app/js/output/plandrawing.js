// Floor plan (*planritning*): a horizontal section through the model at the cut height (1.1 m above the floor), as a
// builder reads it: every part that is cut (studs, plates of openings, cladding, corner boards) with its true shape,
// windows and doors with their symbol (doors swing outwards, as Swedish exterior doors do), the roof outline dashed,
// and dimension chains per wall: openings and the overall size. Generic: it cuts the parts, so it shows any wall
// build-up and any plan the generators make. Returns SVG as a string.

import { hatchSymbol, stoveSymbol } from './hatchsymbol.js';
import { cut, viewFrame, PLAN_CUT as CUT } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { esc, sec, wrapText } from './svgkit.js';
import { rowDepth, settingOut, settingRow } from './settingout.js';

/** Boards (cladding, corner, roof, barge and floor boards): drawn lighter than the framing in the cut. */
const BOARDS = new Set([ROLE.claddingBoard, ROLE.cornerBoard, ROLE.roofBoarding, ROLE.bargeBoard, ROLE.floorBoard]);

const TOP = viewFrame('top');
const section = (d, c) => cut(d, TOP, c);

/** The beams under the floor above instead of a wall (floorbeam.js): dashed, overhead, with their section. */
function beamsOver(L, { P, X, Y, t }) {
  return [...terraceMarks(L.terraces ?? [], { X, Y, t }), ...(L.floorBeams ?? []).map((q) => {
    const [a, c] = q.at, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, n = [(-(c[1] - a[1]) / l) * (q.width / 2), ((c[0] - a[0]) / l) * (q.width / 2)];
    const x = X((a[0] + c[0]) / 2).toFixed(1), y = Y((a[1] + c[1]) / 2).toFixed(1), corners = [[a, 1], [c, 1], [c, -1], [a, -1]].map(([p, sd]) => P([p[0] + sd * n[0], p[1] + sd * n[1]]));
    return `<polygon class="floor-beam" points="${corners.join(' ')}" fill="none" stroke="#333" stroke-width="0.6" stroke-dasharray="6 3"/>`
      + `<text x="${x}" y="${y}" text-anchor="middle" font-size="8" fill="#5b4a2e" transform="${Math.abs(n[1]) > Math.abs(n[0]) ? '' : `rotate(-90 ${x} ${y}) `}translate(0 -6)">${esc(t(q.hidden ? 'beam in the floor' : 'beam over'))} ${q.width}×${q.depth}</text>`;
  })];
}

/** Where a terrace stands in front of a wall: a line along its facade side with its size (its own sheet shows the rest). */
function terraceMarks(list, { X, Y, t }) {
  return list.map(({ outline: [a, b, c], len, depth }) => {
    const out = [c[0] - b[0], c[1] - b[1]].map((v) => (v / Math.hypot(c[0] - b[0], c[1] - b[1])) * 60), p = [a, b].map((q) => [X(q[0] + out[0]), Y(q[1] + out[1])]), up = Math.abs(p[1][1] - p[0][1]) > 1;
    const x = p[0][0] * 0.85 + p[1][0] * 0.15, y = p[0][1] * 0.85 + p[1][1] * 0.15, off = [out[0] < 0 ? -4 : 10, out[1] > 0 ? -3 : 9];
    return `<line x1="${p[0][0].toFixed(1)}" y1="${p[0][1].toFixed(1)}" x2="${p[1][0].toFixed(1)}" y2="${p[1][1].toFixed(1)}" stroke="#7a6a3a" stroke-width="2"/>`
      + `<text x="${(up ? x + off[0] : x).toFixed(1)}" y="${(up ? y : y + off[1]).toFixed(1)}" text-anchor="middle" font-size="8" fill="#7a6a3a" stroke="#fff" stroke-width="3" paint-order="stroke"${up ? ` transform="rotate(-90 ${(x + off[0]).toFixed(1)} ${y.toFixed(1)})"` : ''}>${esc(t('terrace (altan)'))} ${(len / 1000).toFixed(1)} × ${(depth / 1000).toFixed(1)} m</text>`;
  });
}

/**
 * @param {any} model the builder after generation
 * @param {(s: string) => string} [t] translation
 * @param {{ width?: number, storey?: number, s?: number }} [o] width of the drawing in px; storey: 0 ground, 1 the upper
 * storey; s: px per mm in place of the width (a sheet, where the texts keep their size on paper)
 */
export function planDrawing(model, t = (s) => s, { width = 900, storey = 0, s: fixed = 0 } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const st = L.storeys?.[storey] ?? { z: 0 }, multi = (L.storeys?.length ?? 1) > 1;
  const z = L.zF + st.z + CUT;
  // the walls of this storey only
  const mine = (wall) => (L.storeyOf?.[wall] ?? 0) === storey;
  const wallAxes = Object.fromEntries(Object.entries(L.wallAxes).filter(([k]) => mine(k)));
  const openingsOf = Object.fromEntries(Object.entries(L.openings).filter(([k]) => mine(k)).map(([k, list]) => [k, list.filter((o) => !o.gable)]));  // gable windows lie above the cut
  const rooms = storey ? st.rooms : L.rooms;
  const cuts = model.parts.map((d) => ({ d, poly: section(d, z) })).filter((x) => x.poly.length);
  // sheets, insulation and membranes (shapes without hardware) are drawn under the timber
  const layers = (model.shapes ?? []).filter((d) => !d.hardware && d.layer !== 'existing').map((d) => ({ d, poly: section(d, z) })).filter((x) => x.poly.length);
  if (!cuts.length) return '';
  // extent: the roof outline or the cut parts
  // existing walls (an extension): a hatched band of 300 mm on their outside
  const old = (L.existing ?? []).map((w) => [w.a, w.b, [w.b[0] - w.v[0] * 300, w.b[1] - w.v[1] * 300], [w.a[0] - w.v[0] * 300, w.a[1] - w.v[1] * 300]]);
  const xs = [...cuts, ...old.map((poly) => ({ poly }))].flatMap((x) => x.poly.map((p) => p[0])), ys = [...cuts, ...old.map((poly) => ({ poly }))].flatMap((x) => x.poly.map((p) => p[1]));
  const roof = L.roofOutline;
  const x0 = Math.min(...xs, roof?.[0] ?? Infinity), x1 = Math.max(...xs, roof?.[2] ?? -Infinity);
  const y0 = Math.min(...ys, roof?.[1] ?? Infinity), y1 = Math.max(...ys, roof?.[3] ?? -Infinity);
  // the dimension lines outside the walls and the rows of the setting out, inside the drawing with their figures
  const chains = wallDims(L, wallAxes, openingsOf), dx = chains.flatMap((c) => [c.a[0], c.b[0]]), dy = chains.flatMap((c) => [c.a[1], c.b[1]]);
  for (const p of L.outline ?? []) { dx.push(p[0]); dy.push(p[1]); }
  const e = [Math.min(x0, ...dx), Math.min(y0, ...dy), Math.max(x1, ...dx), Math.max(y1, ...dy)];
  const G = settingOut(model, { storey, walls: true }), inner = G.some && (L.storeys?.[storey]?.walls ?? []).some((id) => !L.exterior?.[id]);
  const left = 20 + (inner ? rowDepth(G.y) : 0), top = 44 + (inner ? rowDepth(G.x) : 0);
  const s = fixed || (width - left - 20) / (e[2] - e[0]), W = left + (e[2] - e[0]) * s + 20;
  // plan seen from above: x to the right, y up (front wall at the bottom of the sheet)
  const X = (x) => left + (x - e[0]) * s, Y = (y) => top + (e[3] - y) * s;
  const P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const notes = [t('Dimensions in mm: outside of the wall frames and rough openings. Exterior doors open outwards. Dashed: roof outline.'), ...(rooms?.length ? [t('Room areas on this drawing are measured to the lines of the walls; the net areas stand on the floor plan of the permit (A-01).')] : []),
    ...(inner ? [t('Green: setting out, running dimensions from the front left corner of this storey to the near face of the bottom plate of each interior wall; | is a free end of a wall.')] : [])].flatMap((x) => wrapText(x, Math.floor((W - 24) / 5.2)));
  const H = Y(e[1]) + 24 + notes.length * 13;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" style="max-width:${W.toFixed(0)}px" class="plan-drawing" data-s="${s}" font-family="sans-serif" font-size="11">`];
  const title = multi ? `${t(storey ? 'Upper floor plan' : 'Ground floor plan')}` : t('Floor plan');
  out.push(`<text x="12" y="20" font-size="14" font-weight="bold">${esc(title)} – ${esc(t('section at'))} ${CUT} mm ${esc(t('above the floor'))}</text>`);
  // the stairs: drawn in both plans (the opening in the floor above, the flight below), treads at the going
  const stairs = L.storeys?.[1]?.stairs;
  if (stairs) {
    const [a, b] = [Math.min(stairs.x0, stairs.x1), Math.max(stairs.x0, stairs.x1)], [c, d] = [Math.min(stairs.y0, stairs.y1), Math.max(stairs.y0, stairs.y1)];
    const along = b - a >= d - c, n = Math.max(2, Math.round((along ? b - a : d - c) / 250));
    out.push(`<rect x="${X(a).toFixed(1)}" y="${Y(d).toFixed(1)}" width="${((b - a) * s).toFixed(1)}" height="${((d - c) * s).toFixed(1)}" fill="none" stroke="#333" stroke-width="0.8"${storey ? ' stroke-dasharray="6 3"' : ''}><title>${esc(t(storey ? 'opening in the floor for the stairs' : 'stairs'))}</title></rect>`);
    const F = L.stairs;
    if (F) out.push(...flightPlan(F, { a, b, c, d, storey, P, X, Y }));
    for (let k = 1; k < (F ? 0 : n); k++) {
      const f = k / n;
      out.push(along ? `<line x1="${X(a + f * (b - a)).toFixed(1)}" y1="${Y(c).toFixed(1)}" x2="${X(a + f * (b - a)).toFixed(1)}" y2="${Y(d).toFixed(1)}" stroke="#777" stroke-width="0.4"/>`
        : `<line x1="${X(a).toFixed(1)}" y1="${Y(c + f * (d - c)).toFixed(1)}" x2="${X(b).toFixed(1)}" y2="${Y(c + f * (d - c)).toFixed(1)}" stroke="#777" stroke-width="0.4"/>`);
    }
    const m = [(a + b) / 2, (c + d) / 2];
    out.push(`<text x="${X(m[0]).toFixed(1)}" y="${(Y(m[1]) + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#333" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(t(storey ? 'down' : 'up'))}</text>`);
  }
  if (L.roofRects?.length) {
    // roof strips: their outline dashed, the ridge dash-dotted
    for (const r of L.roofRects) {
      out.push(`<rect x="${X(r.x0).toFixed(1)}" y="${Y(r.y1).toFixed(1)}" width="${((r.x1 - r.x0) * s).toFixed(1)}" height="${((r.y1 - r.y0) * s).toFixed(1)}" fill="none" stroke="#777" stroke-dasharray="8 5"><title>${esc(t('roof outline'))}</title></rect>`);
      out.push(`<line x1="${X(r.ridge[0][0]).toFixed(1)}" y1="${Y(r.ridge[0][1]).toFixed(1)}" x2="${X(r.ridge[1][0]).toFixed(1)}" y2="${Y(r.ridge[1][1]).toFixed(1)}" stroke="#777" stroke-dasharray="14 4 2 4"><title>${esc(t('ridge'))}</title></line>`);
      for (const [p, q] of r.hips ?? []) out.push(`<line x1="${X(p[0]).toFixed(1)}" y1="${Y(p[1]).toFixed(1)}" x2="${X(q[0]).toFixed(1)}" y2="${Y(q[1]).toFixed(1)}" stroke="#777" stroke-dasharray="14 4 2 4"><title>${esc(t('hip'))}</title></line>`);
    }
  } else if (L.roofPolygon) out.push(`<polygon points="${L.roofPolygon.map(P).join(' ')}" fill="none" stroke="#777" stroke-dasharray="8 5"><title>${esc(t('roof outline'))}</title></polygon>`);
  else if (roof) out.push(`<rect x="${X(roof[0])}" y="${Y(roof[3])}" width="${(roof[2] - roof[0]) * s}" height="${(roof[3] - roof[1]) * s}" fill="none" stroke="#777" stroke-dasharray="8 5"><title>${esc(t('roof outline'))}</title></rect>`);
  if (old.length) out.push('<defs><pattern id="existing-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#888" stroke-width="1"/></pattern></defs>');
  for (const [i, poly] of old.entries()) {
    const c = poly.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
    out.push(`<polygon points="${poly.map(P).join(' ')}" fill="url(#existing-hatch)" stroke="#666" stroke-width="0.8"><title>${esc(t('existing wall'))} ${esc(L.existing[i].id)}</title></polygon><text x="${X(c[0]).toFixed(1)}" y="${(Y(c[1]) + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#444" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(t('existing building'))}</text>`);
  }
  for (const { d, poly } of layers) out.push(`<polygon points="${poly.map(P).join(' ')}" fill="${d.colour}" fill-opacity="${d.layer === 'insulation' ? 0.35 : 0.8}" stroke="#8a8a8a" stroke-width="0.3"><title>${esc(t(d.name))}</title></polygon>`);
  // the cut parts, cladding lighter than framing
  for (const { d, poly } of cuts) {
    const clad = d.group === 'boards' || BOARDS.has(d.role);
    out.push(`<polygon points="${poly.map(P).join(' ')}" fill="${clad ? '#f0dfbd' : colourOf(model, d)}" stroke="#4a3b22" stroke-width="${clad ? 0.4 : 0.7}"><title>${esc(t(d.name))} ${esc(d.section ?? '')}</title></polygon>`);
  }
  if (!storey) out.push(...beamsOver(L, { P, X, Y, t }));
  // rooms: name and area of the room polygon (to the wall lines), under the cut parts
  for (const r of rooms ?? []) {
    if (!r.poly?.length) continue;
    const a = r.poly.reduce((acc, p, i) => { const q = r.poly[(i + 1) % r.poly.length]; return acc + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    const c = r.poly.reduce((acc, p) => [acc[0] + p[0] / r.poly.length, acc[1] + p[1] / r.poly.length], [0, 0]);
    out.push(`<text x="${X(c[0])}" y="${Y(c[1])}" text-anchor="middle" font-size="12" fill="#555">${esc(t(r.name))}</text><text x="${X(c[0])}" y="${Y(c[1]) + 14}" text-anchor="middle" font-size="10" fill="#777">${(Math.abs(a) / 1e6).toFixed(1)} m²</text>`);
  }
  // openings: windows as three thin lines across the wall, doors with leaf and swing (exterior doors outwards, interior
  // doors to the left side of their wall; hinge side from the project)
  for (const [wall, list] of Object.entries(openingsOf)) {
    const A = wallAxes[wall];
    const w = (u, v) => [A.o[0] + u * A.u[0] + v * A.v[0], A.o[1] + u * A.u[1] + v * A.v[1]];
    const [lo, hi] = L.spans?.[wall] ?? [0, L.wallDepth], exterior = L.exterior?.[wall] ?? true;
    for (const o of list) {
      if (o.kind === 'window') {
        for (const f of [0.35, 0.5, 0.65]) { const v = lo + f * (hi - lo); out.push(`<line x1="${X(w(o.u0, v)[0])}" y1="${Y(w(o.u0, v)[1])}" x2="${X(w(o.u1, v)[0])}" y2="${Y(w(o.u1, v)[1])}" stroke="#3d6f8f" stroke-width="${f === 0.5 ? 1.2 : 0.6}"/>`); }
      } else if (o.product === 'passage') {
        // an open passage: the header over it, dashed (overhead)
        for (const v of [lo, hi]) out.push(`<line x1="${X(w(o.u0, v)[0])}" y1="${Y(w(o.u0, v)[1])}" x2="${X(w(o.u1, v)[0])}" y2="${Y(w(o.u1, v)[1])}" stroke="#333" stroke-width="0.6" stroke-dasharray="6 3"/>`);
      } else if (o.product === 'garage_door') {
        // sectional door: the door line and the tracks under the ceiling, dashed (overhead)
        const a = w(o.u0, hi), c = w(o.u1, hi), a2 = w(o.u0, hi + 2400), c2 = w(o.u1, hi + 2400);
        out.push(`<line x1="${X(w(o.u0, (lo + hi) / 2)[0])}" y1="${Y(w(o.u0, (lo + hi) / 2)[1])}" x2="${X(w(o.u1, (lo + hi) / 2)[0])}" y2="${Y(w(o.u1, (lo + hi) / 2)[1])}" stroke="#333" stroke-width="1.4"/>`);
        out.push(`<polyline points="${[a2, a, c, c2].map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.6" stroke-dasharray="6 3"><title>${esc(t('sectional door, tracks under the ceiling'))}</title></polyline>`);
      } else {
        // exterior doors open outwards, interior ones to the left of their wall; `opens: 'other'` the other way
        const outward = exterior !== (o.opens === 'other'), face = outward ? Math.min(0, lo) : hi, dir = outward ? -1 : 1;
        // a wide door (patio door) has two leaves, each hinged at its side
        const leaves = o.u1 - o.u0 >= 1500 ? [[o.u0, (o.u0 + o.u1) / 2], [o.u1, (o.u0 + o.u1) / 2]] : [o.hinge === 'right' ? [o.u1, o.u0] : [o.u0, o.u1]];
        for (const [hingeU, free] of leaves) {
          const r = Math.abs(free - hingeU), pivot = w(hingeU, face), tip = w(hingeU, face + dir * r), end = w(free, face);
          out.push(`<line x1="${X(pivot[0])}" y1="${Y(pivot[1])}" x2="${X(tip[0])}" y2="${Y(tip[1])}" stroke="#333" stroke-width="1.4"/>`);
          // SVG arc from the open leaf back to the closed position
          const sweep = (() => { const a = [tip[0] - pivot[0], tip[1] - pivot[1]], b = [end[0] - pivot[0], end[1] - pivot[1]]; return a[0] * b[1] - a[1] * b[0] > 0 ? 0 : 1; })();
          out.push(`<path d="M ${P(tip)} A ${r * s} ${r * s} 0 0 ${sweep} ${P(end)}" fill="none" stroke="#333" stroke-width="0.6" stroke-dasharray="3 2"/>`);
        }
      }
      const m = w((o.u0 + o.u1) / 2, exterior ? hi + 140 : lo - 140), H = o.product === 'passage' && o.header?.kind !== 'flat' ? o.header : null;
      // an open passage in a load-bearing wall: what carries the load over it
      if (H?.section) { const q = w((o.u0 + o.u1) / 2, hi + 140); out.push(`<text x="${X(q[0])}" y="${Y(q[1]) + 4}" text-anchor="middle" font-size="8" fill="#5b4a2e">${esc(t('header over'))} ${H.kind === 'solid' ? `${H.plies ?? 2} × ` : ''}${esc(sec(H.section))}</text>`); }
      out.push(`<text x="${X(m[0])}" y="${Y(m[1]) + 4}" text-anchor="middle" font-size="10" fill="#3d6f8f">${esc(o.id)}</text>`);
    }
  }
  // electrical boxes of this storey (home_electrical_plans): a small square on the face of the wall
  for (const x of (model.electrical?.boxes ?? []).filter((x) => (x.storey ?? 0) === storey && wallAxes[x.wall])) {
    const A = wallAxes[x.wall], vm = (x.v[0] + x.v[1]) / 2, c = [A.o[0] + x.u * A.u[0] + vm * A.v[0], A.o[1] + x.u * A.u[1] + vm * A.v[1]];
    out.push(`<rect x="${(X(c[0]) - 2.5).toFixed(1)}" y="${(Y(c[1]) - 2.5).toFixed(1)}" width="5" height="5" fill="${x.ok ? '#fff' : '#e74c3c'}" stroke="#c0392b" stroke-width="0.8"><title>${esc(x.id)} ${esc(t(x.type))} · ${Math.round(x.z)}</title></rect>`);
  }
  // ceiling boxes of this storey: a circle with a cross; red where it hits a ceiling batten (dashed: the free place)
  for (const x of (model.electrical?.ceiling ?? []).filter((x) => (x.storey ?? 0) === storey)) {
    const [cx, cy] = [X(x.x), Y(x.y)].map((v) => +v.toFixed(1)), k = 2.5;
    if (x.free) out.push(`<circle cx="${X(x.free[0]).toFixed(1)}" cy="${Y(x.free[1]).toFixed(1)}" r="4" fill="none" stroke="#c0392b" stroke-width="0.8" stroke-dasharray="2 1.5"/>`);
    out.push(`<g class="ceiling-box" stroke="#c0392b" stroke-width="0.8"><title>${esc(x.id)} ${esc(t(x.type))}</title><circle cx="${cx}" cy="${cy}" r="4" fill="${x.ok ? '#fff' : '#e74c3c'}"/><path d="M ${cx - k},${cy - k} l ${2 * k},${2 * k} M ${cx - k},${cy + k} l ${2 * k},${-2 * k}"/></g>`);
  }
  // dimension chains outside each wall: openings (first line) and the overall frame (second line)
  for (const { a, b, text } of chains) {
    out.push(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="#333" stroke-width="0.6"/>`, ...[a, b].map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="1.6" fill="#333"/>`));
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI, up = ang > 90 || ang < -90 ? ang + 180 : ang;
    out.push(`<text transform="translate(${X(m[0]).toFixed(1)},${Y(m[1]).toFixed(1)}) rotate(${up.toFixed(1)})" y="-3" text-anchor="middle" font-size="10">${text}</text>`);
  }
  if (inner) out.push(...settingRow(G.x, { to: (v) => X(G.x0 + v), at: Y(e[3]) - 14, upright: false }), ...settingRow(G.y, { to: (v) => Y(G.y0 + v), at: X(e[0]) - 14, upright: true }));
  notes.forEach((n, i) => out.push(`<text x="12" y="${(H - 10 - 13 * (notes.length - 1 - i)).toFixed(0)}" font-size="10">${esc(n)}</text>`));
  out.push(...hatchSymbol(L, storey, { P, X, Y, t }), ...stoveSymbol(L, storey, { P, X, Y, t }));
  out.push('</svg>');
  return out.join('');
}

/** The dimension lines outside the exterior walls: the openings on the first line, the whole wall on the second. */
function wallDims(L, wallAxes, openingsOf) {
  const out = [], dim = (a, b, off) => {
    const n = [-(b[1] - a[1]), b[0] - a[0]], l = Math.hypot(n[0], n[1]) || 1, k = [(n[0] / l) * off, (n[1] / l) * off];
    out.push({ a: [a[0] + k[0], a[1] + k[1]], b: [b[0] + k[0], b[1] + k[1]], text: Math.round(l) });
  };
  for (const [wall, A] of Object.entries(wallAxes)) {
    if (L.exterior && !L.exterior[wall]) continue;                    // interior walls: the rows of the setting out
    // a house: the wall line (outside of the framing) end to end; a shed: the frame of the wall
    const [f0, f1] = L.lengths ? [0, L.lengths[wall]] : L.frames[wall], w = (u) => [A.o[0] + u * A.u[0], A.o[1] + u * A.u[1]];
    // outside = −v; the normal of dim() points left of a→b, so order the ends so that left is outside
    const left = (u0, u1) => (A.u[0] * -A.v[1] - A.u[1] * -A.v[0] > 0 ? [w(u0), w(u1)] : [w(u1), w(u0)]);
    const stops = [f0, ...openingsOf[wall].flatMap((o) => [o.u0, o.u1]), f1];
    // outside the roof outline of a house (its overhang is wider than the space beside a shed)
    const clad = L.cladding ?? -(L.spans?.[wall]?.[0] ?? 0) + 400, off1 = clad + 380, off2 = clad + (L.lengths ? 700 : 560);
    if (stops.length > 2) for (let i = 0; i < stops.length - 1; i++) { const [a, b] = left(stops[i], stops[i + 1]); dim(a, b, off1); }
    const [a, b] = left(f0, f1); dim(a, b, off2);
  }
  return out;
}

/** The flight built on site in a plan: every tread (above the cut dashed in the ground plan), the walking line with an
 *  arrow up; upstairs only what is seen through the opening. A quarter landing adds the landing and the lower flight. */
export function flightPlan(F, { a, b, c, d, storey, P, X, Y }) {
  const o = [];
  if (['quarter', 'winder', 'half', 'halfwinder'].includes(F?.shape)) {
    // a quarter-landing stair: the treads of both flights and the landing; upstairs only what lies in the opening
    const inOpen = (q) => { const m = [q.reduce((t, p) => t + p[0], 0) / q.length, q.reduce((t, p) => t + p[1], 0) / q.length]; return m[0] > a && m[0] < b && m[1] > c && m[1] < d; };
    for (const [j, q, z0] of [...F.treads.map((q, j) => [j, q]), ...(F.winders ? F.winders.map((w) => [-1, w.poly, w.z]) : [[-1, F.landing.poly, F.zL]])]) {
      const z = j < 0 ? z0 : F.treadZ[j];
      if (storey && !inOpen(q)) continue;
      o.push(`<polygon points="${q.map(P).join(' ')}" fill="none" stroke="#555" stroke-width="${j < 0 ? 0.7 : 0.5}"${!storey && z > CUT ? ' stroke-dasharray="4 3"' : ''}/>`);
    }
    const w = F.walk, m1 = w[w.length - 1], m0 = w[w.length - 2], L0 = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]), u = [(m1[0] - m0[0]) / L0, (m1[1] - m0[1]) / L0];
    const ah = [m1[0] - u[0] * 180 - u[1] * 90, m1[1] - u[1] * 180 + u[0] * 90], ah2 = [m1[0] - u[0] * 180 + u[1] * 90, m1[1] - u[1] * 180 - u[0] * 90];
    o.push(`<polyline points="${w.map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.8"/><polyline points="${[ah, m1, ah2].map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.8"/><circle cx="${X(w[0][0]).toFixed(1)}" cy="${Y(w[0][1]).toFixed(1)}" r="3" fill="#333"/>`);
    o.push(`<text x="${X((m0[0] + m1[0]) / 2).toFixed(1)}" y="${(Y((m0[1] + m1[1]) / 2) - 6).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(`${F.n} × ${F.rise.toFixed(0)} / ${F.going}`)}</text>`);
  } else {
    // the flight built on site: every tread (above the cut dashed in the ground plan), the walking line with an arrow up
    // the upper plan shows the flight only where it is seen through the opening (below the floor it is hidden)
    const from = storey ? Math.max(0, F.aEdge) : 0;
    F.treads.forEach((q, j) => (storey && j * F.going - F.nosing < from - 1) || o.push(`<polygon points="${q.map(P).join(' ')}" fill="none" stroke="#555" stroke-width="0.5"${!storey && (j + 1) * F.rise > CUT ? ' stroke-dasharray="4 3"' : ''}/>`));
    const m0 = [F.o[0] + F.v[0] * F.width / 2 + F.e[0] * from, F.o[1] + F.v[1] * F.width / 2 + F.e[1] * from], m1 = [m0[0] + F.e[0] * (F.run - from), m0[1] + F.e[1] * (F.run - from)];
    const ah = [m1[0] - F.e[0] * 180 + F.v[0] * 90, m1[1] - F.e[1] * 180 + F.v[1] * 90], ah2 = [m1[0] - F.e[0] * 180 - F.v[0] * 90, m1[1] - F.e[1] * 180 - F.v[1] * 90];
    o.push(`<polyline points="${[m0, m1].map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.8"/><polyline points="${[ah, m1, ah2].map(P).join(' ')}" fill="none" stroke="#333" stroke-width="0.8"/><circle cx="${X(m0[0]).toFixed(1)}" cy="${Y(m0[1]).toFixed(1)}" r="3" fill="#333"/>`);
    o.push(`<text x="${X(m0[0] + F.e[0] * 400).toFixed(1)}" y="${(Y(m0[1] + F.e[1] * 400) - 6).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(`${F.n} × ${F.rise.toFixed(0)} / ${F.going}`)}</text>`);
  }
  return o;
}
