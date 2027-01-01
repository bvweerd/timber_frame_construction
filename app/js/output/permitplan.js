// The floor plan for the building permit (*planritning, bygglovshandling*) at 1:100: walls filled black, rooms with
// their function, furnishing and net area, doors and windows with their module size, the entrance, the outside
// dimensions, the place of section A–A and north – what the check lists of the municipalities ask (rules/permit.yaml).
// The framing plan (plandrawing.js) is the construction drawing next to it. SVG string with data-s. Pure.
import { saunaNotes, saunaSymbols } from './saunadrawing.js';
import { esc } from './svgkit.js';
import { grow } from '../core/geometry.js';
import { flightPlan } from './plandrawing.js';
import { sectionPlace } from './elevation.js';
import { hatchSymbol, stoveSymbol } from './hatchsymbol.js';
import { fallSymbols, sideScreens } from './fallsymbol.js';
import { furnished, insidePoly, wallsOf } from '../core/furnishplan.js';

/** The outline of a storey (the ground storey) outside the cladding. @param {any} L @param {number} [k] */
export const footprintOf = (L, k = 0) => grow(L.storeys?.[k]?.outline ?? L.outline, Math.max(0, ...wallsOf(L, k).filter((w) => w.exterior).map((w) => -w.lo)));

/** Net area as text: one decimal. */
const m2 = (x) => `${x.toFixed(1).replace('.', ',')} m²`;

/** A north arrow at (x, y) px. @param {number} north degrees from up, clockwise */
export const northArrow = (x, y, north, t, r = 18) => `<g transform="translate(${x},${y}) rotate(${north ?? 0})"><circle r="${r}" fill="#fff" stroke="#000"/><polygon points="0,${-r + 2} 6,8 0,3 -6,8" fill="#000"/><text y="${-r - 4}" text-anchor="middle" font-size="11" font-weight="bold">N</text></g>`;

/** @param {any} model @param {any} project @param {(s: string, v?: any) => string} [t] @param {{ s?: number, storey?: number }} [o] */
export function permitPlan(model, project, t = (x) => x, { s = 0.05, storey = 0 } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const walls = wallsOf(L, storey), opens = (id) => (L.openings[id] ?? []).filter((o) => !o.gable || L.storeys?.[storey]?.band);   // a gable window above a flat ceiling is not in this storey
  const at = (w, u, v) => [w.o[0] + u * w.u[0] + v * w.v[0], w.o[1] + u * w.u[1] + v * w.v[1]];
  const quad = (w, u0, u1, v0, v1) => [at(w, u0, v0), at(w, u1, v0), at(w, u1, v1), at(w, u0, v1)];
  const bodies = walls.flatMap((w) => { const e = w.exterior ? w.lo : 0; return quad(w, e, w.len - e, w.lo, w.hi); });
  const roof = (L.roofRects ?? []).flatMap((r) => [[r.x0, r.y0], [r.x1, r.y1]]), all = [...bodies, ...roof];
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  const u = 0.05 / s;            // signs and dimension lines keep their size on paper: mm at 1:100 × u
  const pad = u < 1 ? 175 : 140, W = (x1 - x0) * s + 2 * pad, notes = [
    t('Dimensions in mm to the outside of the cladding. Door 9M = opening 900 mm, window 12 × 13 = opening 1200 × 1300 mm. Areas inside the walls. Dashed: the roof.'),
    ...(project.heated === false ? [] : [t('Furnishing is a proposal. BV smoke alarm, TM washing machine, TT tumble dryer, VP heat pump, K/F fridge and freezer, G wardrobe, KPR coats. Dashed circle: 1.3 m to turn a wheelchair.')]),
    ...((L.fittings ?? []).some((x) => x.kind === 'cupboards' && x.storey === storey) ? [t('Dashed over the worktop: wall cupboards.')] : []), ...(((storey ? L.storeys?.[storey]?.rooms : L.rooms) ?? []).some((r) => r.type === 'meter') ? [t('EL: the consumer unit (elcentral).')] : []),
    ...saunaNotes(L, storey, t),
    ...((L.wetRooms ?? []).some((x) => x.storey === storey && x.falls) ? [t('Blue arrows in the wet rooms: the floor falls to the floor drain, in mm/m (GVK Säkra Våtrum 2026, 6.4.3).')] : []),
  ].flatMap((n) => wrapName(n, Math.floor((W - 24) / 4.9))), H = (y1 - y0) * s + 2 * pad + 20 + notes.length * 13;
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + 10 + (y1 - y) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const pg = (p, fill, o = '') => `<polygon points="${p.map(P).join(' ')}" fill="${fill}" ${o}/>`;
  const line = (a, b, w = 0.8, o = '') => `<line x1="${X(a[0]).toFixed(1)}" y1="${Y(a[1]).toFixed(1)}" x2="${X(b[0]).toFixed(1)}" y2="${Y(b[1]).toFixed(1)}" stroke="#000" stroke-width="${w}" ${o}/>`;
  const text = (p, tx, size = 11, o = '') => `<text x="${X(p[0]).toFixed(1)}" y="${Y(p[1]).toFixed(1)}" text-anchor="middle" font-size="${size}" ${o}>${esc(tx)}</text>`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="permit-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  const many = (L.storeys?.length ?? 1) > 1;
  out.push(`<text x="12" y="20" font-size="14" font-weight="bold">${esc(many ? t(storey ? 'Upper floor plan' : 'Ground floor plan') : t('Floor plan'))}</text>`);
  for (const r of L.roofRects ?? []) out.push(pg([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]], 'none', 'stroke="#000" stroke-width="0.6" stroke-dasharray="8 5"'));
  if (L.existing?.length) {
    out.push('<defs><pattern id="permit-old" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="0.7"/></pattern></defs>');
    for (const w of L.existing) { const q = [w.a, w.b, [w.b[0] - w.v[0] * 300, w.b[1] - w.v[1] * 300], [w.a[0] - w.v[0] * 300, w.a[1] - w.v[1] * 300]]; out.push(pg(q, 'url(#permit-old)', 'stroke="#000" stroke-width="0.8"'), text([(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], t('existing building'), 10, 'stroke="#fff" stroke-width="3" paint-order="stroke"')); }
  }
  // the walls filled; the openings cut out of them (all walls first: a corner covers no opening)
  for (const w of walls) { const e = w.exterior ? w.lo : 0; out.push(pg(quad(w, e, w.len - e, w.lo, w.hi), '#222', 'stroke="#222" stroke-width="0.4"')); }
  let entrance = null;
  for (const w of walls) for (const o of opens(w.id)) {
    out.push(pg(quad(w, o.u0, o.u1, w.lo - 5, w.hi + 5), '#fff'), line(at(w, o.u0, w.lo), at(w, o.u0, w.hi)), line(at(w, o.u1, w.lo), at(w, o.u1, w.hi)));
    const M = Math.round((o.u1 - o.u0) / 100), mid = (o.u0 + o.u1) / 2;
    if (o.kind === 'window') {
      for (const f of [0, 0.4, 0.6, 1]) { const v = w.lo + f * (w.hi - w.lo); out.push(line(at(w, o.u0, v), at(w, o.u1, v), 0.6)); }
      const p = at(w, mid, w.lo - 260 * u), v = Math.abs(w.u[1]) > 0.9;
      out.push(`<text transform="translate(${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)})${v ? ' rotate(-90)' : ''}" y="3" text-anchor="middle" font-size="9" stroke="#fff" stroke-width="3" paint-order="stroke">${M} × ${Math.round((o.z1 - o.z0) / 100)}</text>`);
      continue;
    }
    // an open passage without a door: only the opening
    if (o.product === 'passage') continue;
    const outward = w.exterior !== (o.opens === 'other'), face = outward ? w.lo : w.hi, d = outward ? -1 : 1;
    if (o.product === 'garage_door') { out.push(line(at(w, o.u0, 0), at(w, o.u1, 0), 1.6), pg(quad(w, o.u0, o.u1, w.hi, w.hi + 2400), 'none', 'stroke="#000" stroke-width="0.5" stroke-dasharray="6 3"')); }
    else for (const [h, e] of o.u1 - o.u0 >= 1500 ? [[o.u0, mid], [o.u1, mid]] : [o.hinge === 'right' ? [o.u1, o.u0] : [o.u0, o.u1]]) {
      const r = Math.abs(e - h), a = at(w, h, face), tip = at(w, h, face + d * r), end = at(w, e, face), c = (tip[0] - a[0]) * (end[1] - a[1]) - (tip[1] - a[1]) * (end[0] - a[0]);
      out.push(line(a, tip, 1.4), `<path d="M ${P(tip)} A ${r * s} ${r * s} 0 0 ${c > 0 ? 0 : 1} ${P(end)}" fill="none" stroke="#000" stroke-width="0.5"/>`);
    }
    // its label beside the opening
    if (o.product !== 'garage_door') { const p = at(w, mid, (w.lo + w.hi) / 2), v = Math.abs(w.u[1]) > 0.9; out.push(`<text transform="translate(${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)})${v ? ' rotate(-90)' : ''}" y="3" text-anchor="middle" font-size="9">${M}M</text>`); }
    if (w.exterior && !storey && o.product !== 'garage_door' && (!entrance || (o.u1 - o.u0 < 1500 && entrance.wide))) entrance = { w, mid, wide: o.u1 - o.u0 >= 1500 };
  }
  const stairs = L.storeys?.[1]?.stairs;
  if (stairs && storey < 2) {
    const [a, b] = [Math.min(stairs.x0, stairs.x1), Math.max(stairs.x0, stairs.x1)], [c, d] = [Math.min(stairs.y0, stairs.y1), Math.max(stairs.y0, stairs.y1)];
    out.push(pg([[a, c], [b, c], [b, d], [a, d]], 'none', `stroke="#000" stroke-width="0.8"${storey ? '' : ' stroke-dasharray="6 3"'}`));
    if (L.stairs) out.push(...flightPlan(L.stairs, { a, b, c, d, storey, P, X, Y }));
  }
  const plan = furnished(L, storey), keep = plan.keep;
  out.push(...hatchSymbol(L, storey, { P, X, Y, t }), ...stoveSymbol(L, storey, { P, X, Y, t }));
  for (const { room, net, m2: a, pieces } of plan.rooms) {
    for (const f of pieces) out.push(piece(f, { X, Y, s, t }));
    // name and area: at the freest place of the room
    const xs = net.map((p) => p[0]), ys = net.map((p) => p[1]), c = labelPlace(net, [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], [...pieces.filter((f) => f.kind !== 'turn' && f.mark !== 'bench').map((f) => f.box)], keep);
    const halo = 'stroke="#fff" stroke-width="4" paint-order="stroke"', words = wrapName(t(room.name), 15);
    words.forEach((n, i) => out.push(`<text x="${X(c[0]).toFixed(1)}" y="${(Y(c[1]) + (i - words.length / 2) * 13 + 6).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="bold" ${halo}>${esc(n)}</text>`));
    out.push(`<text x="${X(c[0]).toFixed(1)}" y="${(Y(c[1]) + (words.length / 2) * 13 + 5).toFixed(1)}" text-anchor="middle" font-size="11" ${halo}>${m2(a)}</text>`);
    if (project.heated !== false && ['hall', 'entrance'].includes(room.type)) out.push(`<circle cx="${(X(c[0]) + 46).toFixed(1)}" cy="${Y(c[1]).toFixed(1)}" r="8" fill="#fff" stroke="#000" stroke-width="0.8"/><text x="${(X(c[0]) + 46).toFixed(1)}" y="${(Y(c[1]) + 3).toFixed(1)}" text-anchor="middle" font-size="8">BV</text>`);
  }
  out.push(...saunaSymbols(L, storey, { P, X, Y }, t));
  out.push(...cupboardsOver(L, storey, { X, Y }, t), ...fallSymbols(L, storey, { X, Y }, t), ...sideScreens(L, storey, { X, Y }));
  if (entrance) { const { w, mid } = entrance, p = at(w, mid, w.lo - 1150), q = at(w, mid, w.lo - 1150 - 600 * u), n = [w.u[0] * 130 * u, w.u[1] * 130 * u]; out.push(pg([p, [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]]], '#000')); const l = at(w, mid, w.lo - 1150 - 1000 * u); out.push(text(l, t('Entrance'), 11, 'font-weight="bold"')); }
  dimensions(out, walls, { x0, x1, y0, y1, X, Y, line, opens, u });
  // section A–A: its line at both ends, arrows in the direction of view
  if (project.kind === 'house') {
    const { c, F } = sectionPlace(model, project.building.roof.ridge ?? 'x'), ridgeX = Math.abs(F.n[0]) > 0.5;
    for (const e of [0, 1]) {
      const a = ridgeX ? [c, e ? y1 + 1100 * u : y0 - 1100 * u] : [e ? x1 + 1100 * u : x0 - 1100 * u, c], b = ridgeX ? [c, a[1] + (e ? 700 : -700) * u] : [a[0] + (e ? 700 : -700) * u, c], g = ridgeX ? [c - 420 * u, b[1]] : [b[0], c - 420 * u];
      out.push(line(a, b, 1.8, 'stroke-dasharray="10 3 2 3"'), line(b, g, 1.4));
      const h = ridgeX ? [[g[0], g[1]], [g[0] + 190 * u, g[1] + 90 * u], [g[0] + 190 * u, g[1] - 90 * u]] : [[g[0], g[1]], [g[0] + 90 * u, g[1] + 190 * u], [g[0] - 90 * u, g[1] + 190 * u]];
      out.push(pg(h, '#000'), text(ridgeX ? [c + 260 * u, b[1] - 90 * u] : [b[0], c + 200 * u], 'A', 14, 'font-weight="bold"'));
    }
  }
  out.push(northArrow(W - 40, 60, project.site?.north, t));
  notes.forEach((n, i) => out.push(`<text x="12" y="${(H - 10 - (notes.length - 1 - i) * 13).toFixed(0)}" font-size="10">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** The wall cupboards over the worktop (generate/house/fittings.js), dashed: they hang above the height of the plan. */
const cupboardsOver = (L, storey, { X, Y }, t) => (L.fittings ?? []).filter((x) => x.kind === 'cupboards' && x.storey === storey).map(({ box: [x0, y0, x1, y1] }) => `<rect class="wall-cupboards" x="${X(x0).toFixed(1)}" y="${Y(y1).toFixed(1)}" width="${(X(x1) - X(x0)).toFixed(1)}" height="${(Y(y0) - Y(y1)).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.8" stroke-dasharray="5 3"><title>${esc(t('wall cupboards'))}</title></rect>`);

/** The overall outside size on two sides, and the openings of the walls on the outside of the plan. */
function dimensions(out, walls, { x0, x1, y0, y1, X, Y, line, opens, u }) {
  const ext = walls.filter((w) => w.exterior && !/cheek/.test(w.id)), face = (w) => [w.o[0] + w.v[0] * w.lo, w.o[1] + w.v[1] * w.lo];
  for (const k of [0, 1]) {
    const along = ext.filter((w) => Math.abs(w.u[k]) > 0.99); if (!along.length) continue;
    const ends = ext.filter((w) => Math.abs(w.u[1 - k]) > 0.99).map((w) => face(w)[k]);
    const own = along.flatMap((w) => [w.o[k], w.o[k] + w.u[k] * w.len]), lo = Math.min(...ends, ...own), hi = Math.max(...ends, ...own);
    for (const side of [0, 1]) {
      // the walls that face this side: outward normal −v
      const mine = along.filter((w) => (side ? -w.v[1 - k] > 0.9 : -w.v[1 - k] < -0.9)); if (!mine.length) continue;
      const stops = [...new Set([lo, hi, ...mine.flatMap((w) => opens(w.id).flatMap((o) => [w.o[k] + w.u[k] * o.u0, w.o[k] + w.u[k] * o.u1])), ...mine.flatMap((w) => [w.o[k], w.o[k] + w.u[k] * w.len]).filter((x) => x > lo + 400 && x < hi - 400)].map(Math.round))].sort((a, b) => a - b);
      const base = k === 0 ? (side ? y1 : y0) : (side ? x1 : x0), sg = side ? 1 : -1;
      const chain = (list, off) => list.slice(1).forEach((b, i) => {
        const a = list[i], c = base + sg * off, p = k === 0 ? [a, c] : [c, a], q = k === 0 ? [b, c] : [c, b];
        out.push(line(p, q, 0.5)); for (const e of [p, q]) out.push(`<line x1="${(X(e[0]) - 3).toFixed(1)}" y1="${(Y(e[1]) + 3).toFixed(1)}" x2="${(X(e[0]) + 3).toFixed(1)}" y2="${(Y(e[1]) - 3).toFixed(1)}" stroke="#000" stroke-width="1"/>`);
        const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        out.push(`<text transform="translate(${X(m[0]).toFixed(1)},${Y(m[1]).toFixed(1)})${k ? ' rotate(-90)' : ''}" y="-3" text-anchor="middle" font-size="${b - a < 700 * u ? 8 : 10}">${b - a}</text>`);
      });
      if (stops.length > 2) chain(stops, 500 * u);
      if (!side || k) chain([Math.round(lo), Math.round(hi)], 950 * u);
    }
  }
}

/** A room name on lines of at most n characters. */
function wrapName(name, n) { const o = ['']; for (const w of String(name).split(' ')) { if (o.at(-1) && (o.at(-1) + ' ' + w).length > n) o.push(w); else o[o.length - 1] = o.at(-1) ? `${o.at(-1)} ${w}` : w; } return o; }

/** The point of a room polygon farthest from its walls, near the middle of its box. */
function labelPlace(poly, mid, taken = [], doors = []) {
  const cover = ([x, y], list) => list.reduce((t, b) => t + Math.max(0, Math.min(x + 950, b[2]) - Math.max(x - 950, b[0])) * Math.max(0, Math.min(y + 420, b[3]) - Math.max(y - 420, b[1])), 0) / 600;
  const over = (p) => cover(p, taken) + cover(p, doors) / 5;      // rather in a door swing than on the furniture
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const inside = (p) => insidePoly(p, poly);
  const edge = (p) => Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy); }));
  let best = mid, score = inside(mid) ? Math.min(edge(mid), 1200) - over(mid) : -1e9;
  for (let x = Math.min(...xs) + 100; x < Math.max(...xs); x += 200) for (let y = Math.min(...ys) + 100; y < Math.max(...ys); y += 200) { const p = [x, y]; if (!inside(p)) continue; const v = Math.min(edge(p), 1200) - Math.hypot(x - mid[0], y - mid[1]) / 8 - over(p); if (v > score) { score = v; best = p; } }
  return best;
}

/** A shower in the frame of a piece (the wall at the top): the floor falls to a round drain in the middle or to a linear
 * drain along the wall; a glass screen or a door that swings out along its open side (core/finishes.js). */
function showerSymbol(f, l, u, w1) {
  const L = (x1, y1, x2, y2, w = 0.4, more = '') => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#555" stroke-width="${w}"${more}/>`;
  let g = f.drain === 'linear' ? L(0, -u - 4, 0, u + 7) + `<path d="M -3 ${(u + 11).toFixed(1)} L 0 ${(u + 6).toFixed(1)} L 3 ${(u + 11).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.6"/>` + `<rect x="${(l + 2).toFixed(1)}" y="${(u + 2.5).toFixed(1)}" width="${(-2 * l - 4).toFixed(1)}" height="2.5" fill="#fff" stroke="#555" stroke-width="0.6"/>`
    : L(l, u, -l, -u) + L(l, -u, -l, u) + '<circle r="2.5" fill="#fff" stroke="#555" stroke-width="0.6"/>';
  if (f.screen === 'fixed') g += L(l, -u, -l, -u, 2.2);
  if (f.screen === 'door') g += L(l, -u, l, -u + w1, 1.2) + `<path d="M ${(-l).toFixed(1)} ${(-u).toFixed(1)} A ${w1.toFixed(1)} ${w1.toFixed(1)} 0 0 1 ${l.toFixed(1)} ${(-u + w1).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.4" stroke-dasharray="2 1.5"/>`;
  return g;
}

/** One piece of furniture. */
function piece(f, { X, Y, s, t }) {
  const [a, b, c, d] = f.box, k5 = s / 0.05, w = (c - a) * 0.05, h = (d - b) * 0.05, cx = X((a + c) / 2), cy = Y((b + d) / 2);   // drawn at 1:100, then scaled
  const R = (px, py, pw, ph, r = 0) => `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="${r}" fill="#fff" stroke="#555" stroke-width="0.6"/>`;
  if (f.kind === 'turn') return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${((c - a) * s / 2).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.6" stroke-dasharray="4 3"/>`;
  // a piece drawn with the wall at its top, then turned: w1 along the wall, h1 into the room
  const ang = f.dir[0] > 0.5 ? -90 : f.dir[0] < -0.5 ? 90 : f.dir[1] > 0.5 ? 180 : 0, turned = Math.abs(ang) === 90, w1 = turned ? h : w, h1 = turned ? w : h, l = -w1 / 2, u = -h1 / 2;
  let g = R(l, u, w1, h1);
  if (/^bed/.test(f.mark ?? '')) { const n = f.mark === 'bed2' ? 2 : 1; for (let i = 0; i < n; i++) g += R(l + 3 + (i * w1) / n, u + 3, w1 / n - 6, 17, 2); g += `<line x1="${l}" y1="${u + 28}" x2="${-l}" y2="${u + 28}" stroke="#555" stroke-width="0.6"/>`; }
  else if (f.mark === 'wch') { const b = h1 * 0.215; g = R(l, u, w1, b) + `<ellipse cx="0" cy="${(u + b + (h1 - b) / 2).toFixed(1)}" rx="${(w1 * 0.3).toFixed(1)}" ry="${((h1 - b) / 2).toFixed(1)}" fill="#fff" stroke="#555" stroke-width="0.6"/>`; }
  else if (f.mark === 'wc') g = R(l, u, w1, 9) + `<ellipse cx="0" cy="${(u + 9 + (h1 - 9) / 2).toFixed(1)}" rx="${(w1 / 2 - 1).toFixed(1)}" ry="${((h1 - 9) / 2).toFixed(1)}" fill="#fff" stroke="#555" stroke-width="0.6"/>`;
  else if (f.mark === 'basin') g += `<ellipse cx="0" cy="1" rx="${(w1 / 3).toFixed(1)}" ry="${(h1 / 3).toFixed(1)}" fill="none" stroke="#555" stroke-width="0.6"/>`;
  else if (f.mark === 'shower') g += showerSymbol(f, l, u, w1);
  else if (f.mark === 'bench') { for (let y = u + 5; y < -u - 2; y += 5) g += `<line x1="${l}" y1="${y.toFixed(1)}" x2="${-l}" y2="${y.toFixed(1)}" stroke="#555" stroke-width="0.4"/>`; }
  else if (f.mark === 'tub') g += R(l + 4, u + 4, w1 - 8, h1 - 8, 9);
  else if (f.mark === 'sofa') g += R(l + 8, u + 10, w1 - 16, h1 - 10, 2);
  else if (f.mark === 'kitchen') { g += R(l + w1 * 0.18, u + 6, 26, h1 - 12, 3); for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g += `<circle cx="${(l + w1 * (0.48 + (f.hob ?? 0.2)) + i * 13).toFixed(1)}" cy="${(u + 9 + j * 12).toFixed(1)}" r="4.5" fill="none" stroke="#555" stroke-width="0.6"/>`; }
  else if (f.mark === 'table') { const k = w1 >= h1 ? Math.floor(w1 / 30) : 1, v = w1 >= h1 ? 1 : Math.floor(h1 / 30); g = ''; for (let i = 0; i < k; i++) for (const e of w1 >= h1 ? [-1, 1] : []) g += R(l + ((i + 0.5) * w1) / k - 10, e < 0 ? u - 14 : -u - 6, 20, 20, 3); for (let i = 0; i < v; i++) for (const e of w1 < h1 ? [-1, 1] : []) g += R(e < 0 ? l - 14 : -l - 6, u + ((i + 0.5) * h1) / v - 10, 20, 20, 3); g += R(l, u, w1, h1); }
  const label = /^(G|TM|TT|VP|K\/F|KPR|EL|BA)$/.test(f.mark ?? '') ? `<text x="${cx.toFixed(1)}" y="${(cy + 3).toFixed(1)}" text-anchor="middle" font-size="9">${f.mark}</text>` : '';
  return `<g data-mark="${esc(f.mark ?? f.kind)}"><title>${esc(t(f.name))}</title><g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${ang})${k5 === 1 ? '' : ` scale(${k5})`}">${g}</g>${label}</g>`;
}
