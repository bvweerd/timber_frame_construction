// The site plan (*situationsplan*) and the ground section (*marksektion*) for the building permit: the plot, the house
// with its outside dimensions, the distances to the boundaries (two of them from one corner, enough to set the house
// out), the finished floor and ground levels, the entrance, the drive with the parking, the bins and the stormwater.
// The parking, path and bins are a proposal. SVG strings with data-s for the sheets. Pure.
import { bbox } from './project2d.js';
import { inPlot, plotCorners, plotOf as plotOfOutline, roadSide, soakawayOf, toBoundary, toSide } from '../core/plot.js';
import { esc, wrapText } from './svgkit.js';
import { areaOf } from '../core/furnish.js';
import { footprintOf, northArrow } from './permitplan.js';
import { finishedAt, groundAt } from '../core/ground.js';
import { entranceOf, existingGround, groundZ, heights, metres, roadOf, sectionCut } from './permitviews.js';

export { entranceOf };
import { sectionPlace } from './elevation.js';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);

/** The plot in plan coordinates (core/plot.js). */
export const plotOf = (L, prj) => plotOfOutline(L.outline, prj);

/**
 * The distances of the house to the boundary, square to it. A plot by its points: to each side where the square falls on it,
 * at most the four nearest, and in every case the nearest of all (negative where the house stands over the boundary).
 */
export function boundaryDistances(L, prj) {
  const F = footprintOf(L), Q = plotOf(L, prj);
  if (Q.poly) {
    const over = F.some((p) => !inPlot(Q, p)), all = Q.poly.map((a, i) => ({ side: `side ${i + 1}`, ...toSide(F, [a, Q.poly[(i + 1) % Q.poly.length]]) })).sort((x, y) => x.d - y.d);
    return all.filter((x, i) => i === 0 || x.square).slice(0, 4).map(({ side, from, to, d }, i) => ({ side, from, to, d: over && i === 0 ? -d : d }));
  }
  const by = (f) => F.reduce((m, p) => (f(p) < f(m) ? p : m));
  // left and bottom from one corner, right and top from the opposite one when they reach that far
  const lb = by((p) => p[0] + p[1]), rt = by((p) => -p[0] - p[1]), W = by((p) => p[0]), S = by((p) => p[1]), E = by((p) => -p[0]), N = by((p) => -p[1]);
  const pick = (p, q, k) => (Math.abs(p[k] - q[k]) < 1 ? p : q), out = [];
  const w = pick(lb, W, 0), s = pick(lb, S, 1), e = pick(rt, E, 0), n = pick(rt, N, 1);
  out.push({ side: 'left', from: w, to: [Q.x0, w[1]], d: w[0] - Q.x0 }, { side: 'bottom', from: s, to: [s[0], Q.y0], d: s[1] - Q.y0 }, { side: 'right', from: e, to: [Q.x1, e[1]], d: Q.x1 - e[0] }, { side: 'top', from: n, to: [n[0], Q.y1], d: Q.y1 - n[1] });
  return out;
}


/** Parking beside the entrance on the road side, clear of the house: [x0, y0, x1, y1], or null when there is no room. */
function parkingOf(F, Q, en, road, P) {
  const [a, b, c, d] = bbox([F]), k = road === 'left' || road === 'right' ? 0 : 1, hi = road === 'right' || road === 'top', len = P.length_mm, wid = P.width_mm * P.cars;
  let best = null;
  const lo = k ? Q.x0 : Q.y0, up = k ? Q.x1 : Q.y1, edge = k ? (hi ? Q.y1 : Q.y0) : (hi ? Q.x1 : Q.x0);
  // on a plot by its points: the boundary straight out from the middle of the place, all of the place on the plot
  const out = k ? [0, hi ? 1 : -1] : [hi ? 1 : -1, 0], edgeAt = (s) => { if (!Q.poly) return edge; const m = s + wid / 2, p = k ? [m, (b + d) / 2] : [(a + c) / 2, m]; return inPlot(Q, p) ? p[k] + (hi ? 1 : -1) * toBoundary(Q, p, out) : null; };
  // at the road, or (on a large plot) at the end of a drive, 6 m short of the house: a path of 1:20 up to the door
  const gap = Math.abs(edge - (k ? (hi ? d : b) : (hi ? c : a))) - len - 6000, backs = [1000, 2500, 5000, ...(gap > 5000 ? [gap] : [])];
  for (let s = lo + 600; s + wid <= up - 600; s += 250) for (const back of backs) {
    const edge = edgeAt(s); if (edge == null) continue;
    const e0 = hi ? edge - back - len : edge + back, box = k ? [s, e0, s + wid, e0 + len] : [e0, s, e0 + len, s + wid];
    if (box[0] < c + 1000 && box[2] > a - 1000 && box[1] < d + 1000 && box[3] > b - 1000) continue;
    if (Q.poly && ![[0, 1], [2, 1], [2, 3], [0, 3]].every(([i, j]) => inPlot(Q, [box[i], box[j]]))) continue;
    const m = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], q = [en.p[0] + en.n[0] * 2500, en.p[1] + en.n[1] * 2500], score = Math.hypot(m[0] - q[0], m[1] - q[1]) + (Math.abs(m[k ? 0 : 1] - en.p[k ? 0 : 1]) < wid / 2 + 900 ? 4000 : 0) + back / 10;
    if (!best || score < best.score) best = { score, box, k, hi, edge };
  }
  return best;
}

/** @param {any} model @param {any} prj @param {any} permit rules/permit.yaml @param {(s: string, v?: any) => string} t @param {{ s?: number }} [o] */
export function permitSitePlan(model, prj, permit, t = (x) => x, { s = 0.02 } = {}) {
  const L = model.layout;
  if (!L?.outline?.length) return '';
  const Q = plotOf(L, prj), F = footprintOf(L), site = prj.site ?? {}, D = boundaryDistances(L, prj), en = entranceOf(L);
  const pad = 52, W = Math.max((Q.x1 - Q.x0) * s + 2 * pad + 40, 620);
  const notes = [
    ...(Q.assumed ? [fill(t('Plot boundary ASSUMED ({w} × {d} m around the house): enter the real plot, and draw the house on the municipality\'s map (nybyggnadskarta).'), { w: metres(Q.x1 - Q.x0, 0), d: metres(Q.y1 - Q.y0, 0) })] : [Q.poly ? t('Plot from its boundary points. Draw the house on the municipality\'s map (nybyggnadskarta) with these dimensions.') : t('Plot from the site settings. Draw the house on the municipality\'s map (nybyggnadskarta) with these dimensions.')]),
    t('Distances square to the boundary from the outside of the cladding. Parking, path, bins and stormwater are a proposal.'),
    ...(D.some((x) => x.d < permit.boundary_mm) ? [t('Nearer than 4.5 m to the boundary: check the detailed plan and ask the neighbours\' consent in writing.')] : []),
  ];
  const lines = () => notes.flatMap((n) => wrapText(n, Math.floor((W - 24) / 5.1))), height = () => (Q.y1 - Q.y0) * s + 2 * pad + 10 + lines().length * 13;
  let H = height();
  const X = (x) => pad + (x - Q.x0) * s, Y = (y) => pad + 10 + (Q.y1 - y) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="permit-site" data-s="${s}" font-family="sans-serif" font-size="11">`, `<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Site plan'))}</text>`];
  const u = 0.02 / s;            // texts and dimension lines keep their distance on paper: mm at 1:200 × u
  const line = (a, b, w = 0.6, o = '') => `<line x1="${X(a[0]).toFixed(1)}" y1="${Y(a[1]).toFixed(1)}" x2="${X(b[0]).toFixed(1)}" y2="${Y(b[1]).toFixed(1)}" stroke="#000" stroke-width="${w}" ${o}/>`;
  const text = (p, tx, o = '', size = 10) => `<text x="${X(p[0]).toFixed(1)}" y="${Y(p[1]).toFixed(1)}" text-anchor="middle" font-size="${size}" stroke="#fff" stroke-width="3" paint-order="stroke" ${o}>${esc(tx)}</text>`;
  const dim = (a, b, label) => { const v = Math.abs(a[0] - b[0]) < 1, turn = v ? -90 : (Math.atan((a[1] - b[1]) / (b[0] - a[0])) * 180) / Math.PI, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return `${line(a, b, 0.5)}${[a, b].map((p) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="1.8" fill="#000"/>`).join('')}<text transform="translate(${X(m[0]).toFixed(1)},${Y(m[1]).toFixed(1)})${Math.abs(turn) < 0.1 ? '' : ` rotate(${v ? -90 : turn.toFixed(1)})`}" y="-3" text-anchor="middle" font-size="10" stroke="#fff" stroke-width="3" paint-order="stroke">${label}</text>`; };
  const rect = (q, o) => `<polygon points="${[[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]].map(P).join(' ')}" ${o}/>`;
  out.push(`<polygon points="${plotCorners(Q).map(P).join(' ')}" fill="none" stroke="#000" stroke-width="1.6" stroke-dasharray="16 4 3 4"/>`);
  const [f0, , f2, f3] = bbox([F]);
  if (site.property) out.push(text(Q.poly ? [(f0 + f2) / 2, f3 + Math.min(4000 * u, toBoundary(Q, [(f0 + f2) / 2, f3], [0, 1]) / 2)] : [(Q.x0 + Q.x1) / 2, Q.y1 - 1000 * u], site.property, 'font-weight="bold"', 12));
  if (Q.poly) for (const p of Q.poly) { if (p[2] != null) { const v = [p[0] - (Q.x0 + Q.x1) / 2, p[1] - (Q.y0 + Q.y1) / 2], r = (1700 * u) / (Math.hypot(...v) || 1); out.push(text([p[0] + v[0] * r, p[1] + v[1] * r - 150 * u], `+${metres(p[2] * 1000)}`, '', 9)); } }
  const g = Q.poly ? null : site.plot?.levels; if (g) for (const [k, p, a] of /** @type {[string, number[], number][]} */ ([['sw', [Q.x0, Q.y0], 1], ['se', [Q.x1, Q.y0], -1], ['ne', [Q.x1, Q.y1], -1], ['nw', [Q.x0, Q.y1], 1]])) if (g[k] != null) out.push(text([p[0] + a * 1500 * u, p[1] + (k[0] === 's' ? 300 : -800) * u], `+${metres(g[k] * 1000)}`, '', 9));
  // drive and parking, path, bins, stormwater
  let park = null;
  if (en) {
    const road = roadOf(L, site, en), pk = parkingOf(F, Q, en, road, permit.parking);
    const mid = { left: [Q.x0 - 1000 * u, (Q.y0 + Q.y1) / 2], right: [Q.x1 + 1700 * u, (Q.y0 + Q.y1) / 2], top: [(Q.x0 + Q.x1) / 2, Q.y1 + 900 * u], bottom: [(Q.x0 + Q.x1) / 2, Q.y0 - 1900 * u] }[road];
    if (Q.poly) { const [p, q] = roadSide(Q, road), L0 = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; mid[0] = (p[0] + q[0]) / 2 + ((q[1] - p[1]) / L0) * 1900 * u; mid[1] = (p[1] + q[1]) / 2 - ((q[0] - p[0]) / L0) * 1900 * u; }
    out.push(text(mid, t('road'), Math.abs(mid[1] - (Q.y0 + Q.y1) / 2) < 1 ? `transform="rotate(-90 ${X(mid[0]).toFixed(1)} ${Y(mid[1]).toFixed(1)})"` : ''));
    if (pk) {
      park = pk.box;
      const b = pk.box, far = pk.edge, n = permit.parking.cars, drive = pk.k ? [b[0], Math.min(far, b[1]), b[2], Math.max(far, b[3])] : [Math.min(far, b[0]), b[1], Math.max(far, b[2]), b[3]];
      out.push(rect(drive, 'fill="none" stroke="#000" stroke-width="0.6" stroke-dasharray="5 3"'), rect(b, 'fill="#fff" stroke="#000" stroke-width="0.8"'));
      for (let i = 1; i < n; i++) { const m = b[pk.k ? 0 : 1] + (i * (b[pk.k ? 2 : 3] - b[pk.k ? 0 : 1])) / n; out.push(line(pk.k ? [m, b[1]] : [b[0], m], pk.k ? [m, b[3]] : [b[2], m], 0.6)); }
      const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      out.push(text([c[0], c[1] + 250 * u], 'P'), text([c[0], b[1] + 200 * u], `${n} × ${metres(permit.parking.length_mm, 1)} × ${metres(permit.parking.width_mm, 1)} m`, '', 8));
      // the path: from the parking square to the door
      const q = [en.p[0] + en.n[0] * 1500, en.p[1] + en.n[1] * 1500], side = Math.abs(en.n[1]) > 0.5 ? [c[0] < q[0] ? b[2] : b[0], Math.max(b[1] + 600, Math.min(b[3] - 600, q[1]))] : [Math.max(b[0] + 600, Math.min(b[2] - 600, q[0])), c[1] < q[1] ? b[3] : b[1]];
      const corner = Math.abs(en.n[1]) > 0.5 ? [q[0], side[1]] : [side[0], q[1]], path = [en.p, corner, side], len = path.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0), rise = L.zF - (L.ground ? groundAt(L, [en.p[0] + en.n[0] * 600, en.p[1] + en.n[1] * 600]) : groundZ(L));
      out.push(`<polyline points="${path.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="${(1500 * s).toFixed(1)}" stroke-opacity="0.12"/>`);
      const inclin = Math.max(1, Math.floor(len / rise)), at = [(corner[0] + en.p[0]) / 2, (corner[1] + en.p[1]) / 2];
      out.push(text(at, fill(t('path 1:{n}'), { n: inclin }), '', 8));
      if (inclin < permit.path.max_slope) notes.push(fill(t('The path to the door is steeper than 1:{n}: make it longer or raise the ground at the entrance.'), { n: permit.path.max_slope }));
      const bin = pk.k ? [b[2] + 400, pk.hi ? far - 1400 : far + 400, b[2] + 1900, pk.hi ? far - 400 : far + 1400] : [pk.hi ? far - 1400 : far + 400, b[3] + 400, pk.hi ? far - 400 : far + 1400, b[3] + 1900];
      if (Q.poly ? [[0, 1], [2, 1], [2, 3], [0, 3]].every(([i, j]) => inPlot(Q, [bin[i], bin[j]])) : bin[2] < Q.x1 && bin[3] < Q.y1) out.push(rect(bin, 'fill="#fff" stroke="#000" stroke-width="0.8"'), text([(bin[0] + bin[2]) / 2, bin[3] + 200 * u], t('bins'), '', 8));
    }
  }
  for (const r of L.roofRects ?? []) out.push(rect([r.x0, r.y0, r.x1, r.y1], 'fill="none" stroke="#000" stroke-width="0.5" stroke-dasharray="5 3"'));
  if (L.existing?.length) out.push('<defs><pattern id="site-old" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="0.6"/></pattern></defs>', ...L.existing.map((w) => `<polygon points="${[w.a, w.b, [w.b[0] - w.v[0] * 3000, w.b[1] - w.v[1] * 3000], [w.a[0] - w.v[0] * 3000, w.a[1] - w.v[1] * 3000]].map(P).join(' ')}" fill="url(#site-old)" stroke="#000" stroke-width="0.6"/>`));
  out.push(`<polygon points="${F.map(P).join(' ')}" fill="#fff" stroke="#000" stroke-width="2"/>`);
  const [a, b, c, d] = bbox([F]), m = [(a + c) / 2, (b + d) / 2], fg = site.floorLevel == null ? t('FG +____ (fill in)') : `FG +${metres(site.floorLevel * 1000)}`;
  out.push(text([m[0], m[1] + 700 * u], t(L.existing?.length ? 'Extension' : prj.heated === false ? 'New outbuilding' : 'New house'), 'font-weight="bold"', 11), text([m[0], m[1] - 50 * u], fg), text([m[0], m[1] - 750 * u], `BYA ${metres(areaOf(F) / 1000, 1)} m²`));
  // its sides: outside the house, or inside where a distance line starts
  out.push(...((up, rt) => [dim([a, up], [c, up], metres(c - a)), dim([rt, b], [rt, d], metres(d - b))])(en && en.n[1] > 0.5 ? b - 700 * u : d + 700 * u, en && en.n[0] > 0.5 ? a - 700 * u : c + 700 * u));
  for (const x of D) if (x.d > 300) out.push(dim(x.from, x.to, `${metres(x.d)}`));
  if (en) { const q = [en.p[0] + en.n[0] * 300, en.p[1] + en.n[1] * 300], r = [q[0] + en.n[0] * 900, q[1] + en.n[1] * 900], w = [en.n[1] * 350, -en.n[0] * 350]; out.push(`<polygon points="${[q, [r[0] + w[0], r[1] + w[1]], [r[0] - w[0], r[1] - w[1]]].map(P).join(' ')}" fill="#000"/>`); }
  const own = model.layout.services?.own; if (own) out.push(...ownOnSite(own, { P, X, Y, text, s, u, t, park, notes, truck: own.truck ?? 10000, dim }));
  // stormwater: to a soakaway on the lowest side of the plot
  const [sx, sy] = soakawayOf(L.outline, prj);
  out.push(`<circle cx="${X(sx).toFixed(1)}" cy="${Y(sy).toFixed(1)}" r="${(700 * s).toFixed(1)}" fill="none" stroke="#000" stroke-dasharray="3 2"/>`, text([sx, sy - 700 - 500 * u], t('stormwater'), '', 8));
  out.push(...pipesOnSite(model.layout, { P, line, text, u, t, notes }));
  const by = Q.y0 - 700 * u, rx = Q.x1 + 700 * u;
  // a plot by its points: the length of each side along it, outside
  if (Q.poly) for (const [i, a] of Q.poly.entries()) {
    const b = Q.poly[(i + 1) % Q.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1000) continue;
    const n = [((b[1] - a[1]) / len) * 700 * u, (-(b[0] - a[0]) / len) * 700 * u]; out.push(dim([a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], metres(len)));
  } else out.push(dim([Q.x0, by], [Q.x1, by], metres(Q.x1 - Q.x0)), dim([rx, Q.y0], [rx, Q.y1], metres(Q.y1 - Q.y0)));
  out.push(northArrow(W - 40, 60, site.north, t));
  H = height(); out[0] = out[0].replace(/viewBox="0 0 (\S+) \S+"/, (m, w) => `viewBox="0 0 ${w} ${H.toFixed(0)}"`);   // notes added on the way
  lines().forEach((n, i, all) => out.push(`<text x="12" y="${(H - 8 - (all.length - 1 - i) * 13).toFixed(0)}" font-size="10">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** The ground from boundary to boundary through section A–A. @param {any} model @param {any} prj @param {(s: string, v?: any) => string} t @param {{ s?: number }} [o] */
export function groundSection(model, prj, t = (x) => x, { s = 0.03 } = {}) {
  const L = model.layout, H = L?.outline && heights(model, prj);
  if (!H) return '';
  const { F, c } = sectionPlace(model, prj.building.roof.ridge ?? 'x'), Q = plotOf(L, prj), zg = groundZ(L), old = existingGround(model, prj), site = prj.site ?? {};
  const at = (x) => [x * F.r[0] + c * F.n[0], x * F.r[1] + c * F.n[1]], mid = (H.a + H.b) / 2, on = Q.poly && inPlot(Q, at(mid));
  const ends = on ? [mid - toBoundary(Q, at(mid), F.r.map((x) => -x)), mid + toBoundary(Q, at(mid), F.r)] : [[Q.x0, Q.y0], [Q.x1, Q.y1]].map((p) => p[0] * F.r[0] + p[1] * F.r[1]).sort((a, b) => a - b), eg = (x) => (old ? old(at(x)) : zg);
  // the new ground: falling 1:20 for 3 m from the house, then on at 1:3 to the existing ground
  const side = (x0, dir, end) => { if (L.ground) { const n = Math.max(2, Math.round(Math.abs(end - x0) / 250)); return { pts: Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((end - x0) * i) / n; return [x, finishedAt(L.ground, at(x))]; }), x: end }; } const pts = [[x0, zg]]; let x = x0 + dir * 3000, z = zg - 150; if (dir * (end - x) < 0) x = end; pts.push([x, z]); while (dir * (end - x) > 0) { const e = eg(x); if (Math.abs(e - z) < 40) { pts.push([x, e]); break; } z += Math.sign(e - z) * Math.min(Math.abs(e - z), 250 / 3); x += dir * 250; pts.push([x, z]); } return { pts, x }; };
  const lft = side(H.a, -1, ends[0]), rgt = side(H.b, 1, ends[1]), exist = Array.from({ length: 41 }, (_, i) => { const x = ends[0] + (i * (ends[1] - ends[0])) / 40; return [x, eg(x)]; });
  const zs = [...exist, ...lft.pts, ...rgt.pts].map((p) => p[1]), zlo = Math.min(...zs, -700), zhi = H.ground.z + H.ridge + 300, pad = 60, top = 40;
  const notes = [t('Solid: the new ground; dashed: the existing ground.'), ...(old ? [] : [t('The existing ground is not known: enter the heights at the corners of the plot and the floor level (drawn level here).')])];
  const W = Math.max((ends[1] - ends[0]) * s + 2 * pad, 520), Hh = (zhi - zlo) * s + top + 50 + notes.length * 13;
  const X = (x) => pad + (x - ends[0]) * s, Z = (z) => top + (zhi - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="permit-ground" data-s="${s}" font-family="sans-serif" font-size="11">`, `<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Ground section A–A'))}</text>`, sectionCut(model, F, c, P, 'pg')];
  out.push(`<polyline points="${exist.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.9" stroke-dasharray="7 4"/>`);
  for (const q of [lft, rgt]) out.push(`<polyline points="${q.pts.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="1.8"/>`);
  for (const [i, e] of ends.entries()) out.push(`<line x1="${X(e).toFixed(1)}" y1="${(Z(zg) - 70).toFixed(1)}" x2="${X(e).toFixed(1)}" y2="${(Z(zlo) + 8).toFixed(1)}" stroke="#000" stroke-width="1" stroke-dasharray="12 3 3 3"/><text x="${X(e).toFixed(1)}" y="${(Z(zg) - 76).toFixed(1)}" text-anchor="middle" font-size="10">${esc(t('boundary'))}</text>${old ? `<text x="${(X(e) + (i ? -6 : 6)).toFixed(1)}" y="${(Z(eg(e)) - 8).toFixed(1)}" text-anchor="${i ? 'end' : 'start'}" font-size="9">+${metres(site.floorLevel * 1000 + eg(e) - L.zF)}</text>` : ''}`);
  const y = Z(zlo) + 26; for (const [a, b] of [[ends[0], H.a], [H.a, H.b], [H.b, ends[1]]]) out.push(`<line x1="${X(a).toFixed(1)}" y1="${y.toFixed(1)}" x2="${X(b).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#000" stroke-width="0.5"/>${[a, b].map((v) => `<circle cx="${X(v).toFixed(1)}" cy="${y.toFixed(1)}" r="1.8"/>`).join('')}<text x="${((X(a) + X(b)) / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-size="10">${metres(b - a)}</text>`);
  out.push(`<text x="${((X(H.a) + X(H.b)) / 2).toFixed(1)}" y="${(Z(L.zF) - 10).toFixed(1)}" text-anchor="middle" font-size="10" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(site.floorLevel == null ? 'FG ±0,00' : `FG +${metres(site.floorLevel * 1000)}`)}</text>`);
  notes.forEach((n, i) => out.push(`<text x="12" y="${(Hh - 8 - (notes.length - 1 - i) * 13).toFixed(0)}" font-size="10">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** The own sewage and the well on the site plan (generate/house/ownsupply.js): the tank, the infiltration bed, the well. */
function ownOnSite(own, { P, X, Y, text, s, u, t, park, notes, truck, dim }) {
  const out = [], near = (p, poly) => poly.reduce((m, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(m[0] - p[0], m[1] - p[1]) ? q : m));
  // the distance from the well to the infiltration, and from the tank to the drive of the sludge truck
  if (own.well && own.bed) { const q = near(own.well.at, own.bed.poly); out.push(dim(own.well.at, q, (Math.hypot(q[0] - own.well.at[0], q[1] - own.well.at[1]) / 1000).toFixed(1).replace('.', ','))); }
  if (own.tank && park) {
    const q = [Math.max(park[0], Math.min(park[2], own.tank.at[0])), Math.max(park[1], Math.min(park[3], own.tank.at[1]))], d = Math.hypot(q[0] - own.tank.at[0], q[1] - own.tank.at[1]);
    if (d > truck) notes.push(fill(t('The septic tank is {d} m from the drive: the sludge truck reaches about {m} m with its hose – a hard standing nearer the tank, or ask the municipality.'), { d: (d / 1000).toFixed(0), m: (truck / 1000).toFixed(0) }));
  }
  if (own.tank || own.well) notes.push(t('Own sewage and well: a proposal; the municipality gives the permit and the distances.'));
  if (own.bed) {
    const c = own.bed.poly.reduce((m, p) => [m[0] + p[0] / 4, m[1] + p[1] / 4], [0, 0]);
    out.push(`<polygon points="${own.bed.poly.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.8" stroke-dasharray="6 2 1 2"/>`, text([c[0], c[1] - 150 * u], fill(t(own.bed.kind === 'sandfilter' ? 'sand filter bed {a} m²' : 'infiltration {a} m²'), { a: own.bed.area }), '', 8));
  }
  if (own.tank) out.push(`<rect x="${(X(own.tank.at[0]) - 1000 * s).toFixed(1)}" y="${(Y(own.tank.at[1]) - 600 * s).toFixed(1)}" width="${(2000 * s).toFixed(1)}" height="${(1200 * s).toFixed(1)}" fill="#fff" stroke="#000" stroke-width="0.8"/>`, text([own.tank.at[0], own.tank.at[1] - 1100 - 400 * u], (own.tank.package ? t('package plant') : fill(t('septic tank {v} m³'), { v: own.tank.m3 })), '', 8));
  if (own.closed) out.push(`<rect x="${(X(own.closed.at[0]) - 1000 * s).toFixed(1)}" y="${(Y(own.closed.at[1]) - 600 * s).toFixed(1)}" width="${(2000 * s).toFixed(1)}" height="${(1200 * s).toFixed(1)}" fill="#fff" stroke="#000" stroke-width="0.8"/>`, text([own.closed.at[0], own.closed.at[1] - 1100 - 400 * u], fill(t('closed tank {v} m³ (WC)'), { v: own.closed.m3 }), '', 8));
  if (own.well) out.push(`<circle cx="${X(own.well.at[0]).toFixed(1)}" cy="${Y(own.well.at[1]).toFixed(1)}" r="${Math.max(2.5, 500 * s).toFixed(1)}" fill="#fff" stroke="#000" stroke-width="1.2"/>`, text([own.well.at[0], own.well.at[1] - 700 - 400 * u], t('drilled well'), '', 8));
  return out;
}

/**
 * The pipes in the ground on the site plan (servicefrost.js, drainage.js): V the water service or the pipe from the well,
 * S the sewer to the connection point or the septic tank, D the stormwater from the downpipes, FP the connection point.
 */
function pipesOnSite(L, { P, line, text, u, t, notes }) {
  const F = L.services?.frost, D = L.drainage?.ground ?? [], out = [];
  const run = (pts, tag, o, shift = 0) => {
    out.push(`<polyline points="${pts.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.8" ${o}/>`);
    // the letter on the longest leg
    const k = pts.slice(1).reduce((best, q, i) => (Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) > best.l ? { i, l: Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) } : best), { i: 0, l: -1 }).i;
    // the letter on the longest leg, shifted along it so that the letters of pipes side by side do not meet
    const [p0, p1] = [pts[k], pts[k + 1]], f = 0.5 + shift, at = [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f];
    out.push(text([at[0], at[1] - 120 * u], tag, 'font-weight="bold"', 8));
  };
  if (F?.routes?.sewer) run(F.routes.sewer, 'S', 'stroke-dasharray="8 2 2 2"');
  if (F?.routes?.water) run(F.routes.water, 'V', 'stroke-dasharray="8 2"', 0.15);
  // from each downpipe to the corner and out, then the collector on to the soakaway (drainage.js, counted)
  for (const r of D) run(r, 'D', 'stroke-dasharray="2 2"');
  for (const w of L.drainage?.collector ?? []) out.push(`<polyline points="${w.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.8" stroke-dasharray="2 2"/>`);
  if (F?.routes?.point) { const [px, py] = P(F.routes.point).split(',').map(Number); out.push(`<rect x="${(px - 3).toFixed(1)}" y="${(py - 3).toFixed(1)}" width="6" height="6" fill="#000"/>`, text([F.routes.point[0] + 900 * u, F.routes.point[1] + 300 * u], 'FP', '', 8)); }
  if (F || D.length) notes.push(t('Pipes in the ground: V water, S sewage, D stormwater to the soakaway, FP the connection point of the municipality.'));
  if (F?.water) { const d = (F.water.depth / 1000).toFixed(1).replace('.', ','); notes.push(fill(t(F.water.mode === 'deep' ? 'Water {d} m deep, below the frost.' : 'Water {d} m deep under insulation boards, with a heat cable.'), { d })); }
  return out;
}
