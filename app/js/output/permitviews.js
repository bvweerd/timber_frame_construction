// The elevations (*fasadritningar*), the section (*sektionsritning*) and the roof plan (*takplan*) for the building
// permit: line drawings without grey, projected from the model. The elevations name the material and the colour and
// show the existing ground dashed and the new ground solid; the section has the ground line, the levels, the room
// heights, the roof pitch, the ridge height and the building height. SVG strings with data-s for the sheets. Pure.
import { viewFrame, project, cut, bbox, seams } from './project2d.js';
import { esc, wrapText } from './svgkit.js';
import { ROLE } from '../core/roles.js';
import { depthOf, openingQuads, sectionPlace } from './elevation.js';
import { footprintOf, northArrow } from './permitplan.js';
import { insidePoly, wallsOf } from '../core/furnishplan.js';
import { plotOf, roadSide, toSide } from '../core/plot.js';
import { existingAt, groundAt, levelsOf, meanBy } from '../core/ground.js';

const NAMES = { N: 'north', E: 'east', S: 'south', W: 'west' };
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
/** Millimetres as metres with two decimals and a comma. */
export const metres = (mm, n = 2) => (mm / 1000).toFixed(n).replace('.', ',');
/** The finished ground: of the house, else 0 (a shed on piers stands on z = 0). */
export const groundZ = (L) => L.groundZ ?? 0;
/** The levels as text: relative to the floor, and the height above the sea when the floor level is known. */
const levelText = (z, L, site) => `${Math.round(z - L.zF) === 0 ? '±0,00' : `${z > L.zF ? '+' : '−'}${metres(Math.abs(z - L.zF))}`}${site?.floorLevel == null ? '' : ` (+${metres(site.floorLevel * 1000 + z - L.zF)})`}`;

/**
 * The existing ground from the heights at the corners of the plot (site.plot.levels sw, se, ne, nw in m above the sea, or those of the boundary points)
 * and the level of the finished floor (site.floorLevel): z in the model at a point of the plan, or null when unknown.
 * @returns {((p: number[]) => number) | null}
 */
export function existingGround(model, prj) {
  const L = model.layout, D = levelsOf(L?.outline, prj);
  return D ? (p) => L.zF + existingAt(D, p) : null;
}

/**
 * The finished ground of a house on a slope along a line in the view (at the depth `near`) between x0 and x1: [x, z]
 * points; null on a level plot (a level line at groundZ). @param {any} L layout
 */
export const slopeLine = (L, F, near, x0, x1, n = 48) => (L.ground ? Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return [x, groundAt(L, [x * F.r[0] + near * F.n[0], x * F.r[1] + near * F.n[1]])]; }) : null);

/**
 * The finished ground in front of the walls that face the view: before every wall its own ground, also before one that stands
 * back (an L-shape); beside the house the ground beside its nearest wall. null on a level plot. @param {any} L layout
 */
export function facingLine(L, F, x0, x1, n = 96) {
  if (!L.ground || !L.outline?.length) return null;
  const on = (p, a) => p[0] * a[0] + p[1] * a[1], E = L.outline.map((a, i) => { const b = L.outline[(i + 1) % L.outline.length]; return [on(a, F.r), on(a, F.n), on(b, F.r), on(b, F.n)]; }).filter((e) => Math.abs(e[0] - e[2]) > 1);
  const lo = Math.min(...E.map((e) => Math.min(e[0], e[2]))), hi = Math.max(...E.map((e) => Math.max(e[0], e[2])));
  const near = (/** @type {number} */ x) => { const u = Math.max(lo + 1, Math.min(hi - 1, x)); return Math.max(...E.filter((e) => (e[0] - u) * (e[2] - u) <= 0).map((e) => e[1] + ((e[3] - e[1]) * (u - e[0])) / (e[2] - e[0]))) + 1; };
  return Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n, d = near(x); return [x, groundAt(L, [x * F.r[0] + d * F.n[0], x * F.r[1] + d * F.n[1]])]; });
}

const BARRIERS = new Set([ROLE.vapourBarrier, ROLE.windBarrier, ROLE.windBarrierBoard]);
/** Hatched as concrete in the section. */
const CONCRETE = new Set([ROLE.slab, ROLE.foundationWall, ROLE.footing, ROLE.pier, ROLE.thickenedStrip, ROLE.postPad]);

/** The parts of a building that are seen from outside; of a shed every board. */
const outer = (model) => (model.layout.outline ? (model.shapes ?? []).filter((d) => ['floor', 'cladding', 'roof', 'existing'].includes(d.layer) && ![ROLE.groundInsulation, ROLE.roofBoarding, ROLE.postPad, ROLE.coverBatten, ROLE.cavityBatten].includes(d.role)) : [...model.parts, ...(model.shapes ?? []).filter((d) => !d.hardware && d.role !== ROLE.hardware)]);
/** What hangs on the house: not part of its width or height. */
const ROOF_GEAR = new Set([ROLE.gutter, ROLE.downpipe, ROLE.roofLadder, ROLE.snowGuard, ROLE.hipCap, ROLE.ridgeCap, ROLE.ridgeBatten, ROLE.chimney, ROLE.roofHood]);
const family = (d) => (d.role === ROLE.cladding ? 'clad' : [ROLE.roofCovering, ROLE.dormerCovering].includes(d.role) ? 'roof' : d.role === ROLE.foundationWall ? 'base' : null);

/**
 * The outlines of the panels of one family without the joints between them: an edge that lies on the edge or inside
 * another panel (the wall and the gable over it) is not drawn. @param {number[][]} poly @param {number[][][]} others
 */
function openEdges(poly, others) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) return;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let free = [[0, L]];
    for (const o of others) {
      // the part of the edge inside the other polygon, grown by 25 mm (panels meet with a small gap)
      let lo = 0, hi = L;
      const sg = Math.sign(o.reduce((t, p, k) => { const q = o[(k + 1) % o.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
      for (let k = 0; k < o.length && lo < hi; k++) {
        const p = o[k], q = o[(k + 1) % o.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.5) continue;
        const n = [(-(q[1] - p[1]) / l) * sg, ((q[0] - p[0]) / l) * sg], d0 = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1] + 25, k1 = u[0] * n[0] + u[1] * n[1];
        if (Math.abs(k1) < 1e-9) { if (d0 < 0) hi = lo; } else if (k1 > 0) lo = Math.max(lo, -d0 / k1); else hi = Math.min(hi, -d0 / k1);
      }
      if (hi - lo > 1) free = free.flatMap(([x, y]) => [[x, Math.min(y, lo)], [Math.max(x, hi), y]].filter(([p, q]) => q - p > 1));
    }
    for (const [x, y] of free) out.push([[a[0] + u[0] * x, a[1] + u[1] * x], [a[0] + u[0] * y, a[1] + u[1] * y]]);
  });
  return out;
}

/** Two roof panels in one plane (a slope in pieces beside a dormer). */
const normal = (d) => { const [a, b, c] = d.bottom, u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, s = Math.sign(n[2]) || 1; return n.map((x) => (s * x) / l); };
const coplanar = (p, q) => { const n = normal(p), m = normal(q); return n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0.999 && Math.abs([0, 1, 2].reduce((t, i) => t + n[i] * (p.bottom[0][i] - q.bottom[0][i]), 0)) < 30; };

/** The outside in line work, far to near. @param {string} id prefix of the patterns */
function lineWork(model, F, P, id, { opens = [], from = -Infinity } = {}) {
  const items = outer(model).map((d) => ({ d, fam: family(d), ...project(d, F) })).filter((x) => x.poly.length && Math.max(...x.poly.map((p) => p[1])) > from);
  // panels beside each other share a joint; one behind the other (a slope seen from the gable) does not hide an edge
  const mid = (p) => p.reduce((t, q) => [t[0] + q[0] / p.length, t[1] + q[1] / p.length], [0, 0]), beside = (p, q) => !insidePoly(mid(p), q) && !insidePoly(mid(q), p);
  const same = (x) => items.filter((y) => y !== x && y.fam === x.fam && beside(x.poly, y.poly) && (x.fam === 'roof' ? coplanar(x.d, y.d) : Math.abs(y.near - x.near) < 60)).map((y) => y.poly);
  const draw = items.map((x) => ({ mid: depthOf(x, F), svg: x.fam
    ? `<polygon points="${x.poly.map(P).join(' ')}" fill="${x.fam === 'base' ? '#fff' : x.fam === 'clad' ? `url(#${id}-clad)` : `url(#${id}-roof)`}"/>${openEdges(x.poly, same(x)).map(([a, b]) => { const [p, q] = [P(a).split(','), P(b).split(',')]; return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#000" stroke-width="0.8"/>`; }).join('')}`
    : `<polygon points="${x.poly.map(P).join(' ')}" fill="#fff" stroke="#000" stroke-width="0.6"/>` }));
  return { items, svg: [...draw, ...opens].sort((a, b) => a.mid - b.mid).map((x) => x.svg).join('') };
}

/** Board lines on the facade and rows on the roof. */
const patterns = (id, s, vertical, F) => {
  const b = (vertical ? 125 : 145) * s, r = 340 * s;
  return `<defs><pattern id="${id}-clad" patternUnits="userSpaceOnUse" width="${vertical ? b.toFixed(2) : 10}" height="${vertical ? 10 : b.toFixed(2)}"><rect width="20" height="20" fill="#fff"/><line x1="0" y1="0" x2="${vertical ? 0 : 10}" y2="${vertical ? 10 : 0}" stroke="#000" stroke-width="0.25"/></pattern>`
    + `<pattern id="${id}-roof" patternUnits="userSpaceOnUse" width="${F ? 10 : r.toFixed(2)}" height="${r.toFixed(2)}"><rect width="40" height="40" fill="#fff"/><line x1="0" y1="0" x2="${F ? 10 : 0}" y2="${F ? 0 : r.toFixed(2)}" stroke="#000" stroke-width="0.25"/></pattern></defs>`;
};

/** One opening: frame, casement with the hinge side, or a door leaf with its panels. */
function openingLines(q, F, P) {
  const v = q.corners.map((p) => [p[0] * F.r[0] + p[1] * F.r[1], p[2]]), x0 = Math.min(...v.map((p) => p[0])), x1 = Math.max(...v.map((p) => p[0])), z0 = v[0][1], z1 = v[2][1];
  const rect = (a, b, c, d, w = 0.6) => `<polygon points="${[[a, b], [c, b], [c, d], [a, d]].map(P).join(' ')}" fill="#fff" stroke="#000" stroke-width="${w}"/>`, line = (...p) => `<polyline points="${p.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.4"/>`;
  const trim = 95, out = [rect(x0 - trim, z0 - (q.o.kind === 'window' ? trim : 0), x1 + trim, z1 + trim), rect(x0, z0, x1, z1, 0.8)], wide = x1 - x0 >= 1500 && q.o.kind === 'door';
  if (q.o.product === 'garage_door') { for (let k = 1; k < 5; k++) out.push(line([x0, z0 + (k * (z1 - z0)) / 5], [x1, z0 + (k * (z1 - z0)) / 5])); return out.join(''); }
  const n = wide || (q.o.kind === 'window' && q.o.product !== 'window_tilt_turn' && x1 - x0 >= 1200) ? 2 : 1, w = (x1 - x0) / n;
  for (let k = 0; k < n; k++) {
    const a = x0 + k * w + 70, b = x0 + (k + 1) * w - 70, solid = q.o.kind === 'door' && !wide;
    out.push(rect(a, z0 + 70, b, z1 - 70, 0.5));
    if (solid) out.push(rect(a + 110, z0 + (z1 - z0) * 0.55, b - 110, z1 - 230, 0.4), line([b - 60, z0 + 1000], [b - 170, z0 + 1000]));
  }
  return out.join('');
}

/** Level marks right of the drawing, moved apart when they are close. @param {[number, string][]} marks */
function levelMarks(marks, Z, x) {
  const list = marks.map(([z, l]) => ({ y: Z(z), l, ty: Z(z) })).sort((a, b) => a.y - b.y), out = [];
  list.forEach((m, i) => { if (i) m.ty = Math.max(m.ty, list[i - 1].ty + 13); });
  for (const m of list) out.push(`<path d="M ${x} ${m.y.toFixed(1)} h 10 L ${x + 20} ${m.ty.toFixed(1)} h 14" fill="none" stroke="#000" stroke-width="0.5"/><polygon points="${x + 5},${m.y.toFixed(1)} ${x + 1},${(m.y - 6).toFixed(1)} ${x + 9},${(m.y - 6).toFixed(1)}" fill="#000"/><text x="${x + 37}" y="${(m.ty + 3.5).toFixed(1)}" font-size="10">${esc(m.l)}</text>`);
  return out;
}

/** @param {any} model @param {any} prj @param {string} dir N, E, S or W @param {(s: string, v?: any) => string} t @param {{ s?: number, finishes?: any }} [o] */
export function permitElevation(model, prj, dir, t = (x) => x, { s = 0.05, finishes = {} } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const F = viewFrame(dir, prj.site?.north ?? 0), zg = groundZ(L), id = `pe-${dir}`;
  const all = outer(model).map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length && Math.max(...x.poly.map((p) => p[1])) > zg);
  if (!all.length) return '';
  const [x0, , x1, z1] = bbox(all.map((x) => x.poly)), own = all.filter((x) => x.d.layer !== 'existing' && !ROOF_GEAR.has(x.d.role));
  const quads = openingQuads(model, F), near = Math.max(...quads.map((q) => q.corners[0][0] * F.n[0] + q.corners[0][1] * F.n[1]), ...own.map((x) => x.mid));
  // the existing ground in front of the facade
  const old = existingGround(model, prj), xs = Array.from({ length: 9 }, (_, i) => x0 - 1200 + (i * (x1 - x0 + 1400)) / 8), line = old ? xs.map((x) => [x, old([x * F.r[0] + near * F.n[0], x * F.r[1] + near * F.n[1]])]) : [];
  const fin = facingLine(L, F, x0 - 1200, x1 + 240), low = fin ? Math.min(...fin.map((p) => p[1])) : zg;
  const zb = Math.min(zg, low, ...line.map((p) => p[1])), notes = [`${t('Facade')}: ${finishes.facade ?? ''}`, `${t('Roof')}: ${finishes.roof ?? ''}`, `${t('Windows, doors and trim')}: ${finishes.trim ?? ''}`];
  const pad = 75, W = Math.max((x1 - x0) * s + 2 * pad + 105, 430), top = 40, Hh = (z1 - zb) * s + top + 34 + notes.length * 13 + 8;
  const X = (x) => pad + (x - x0) * s, Z = (z) => top + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="permit-elevation" data-s="${s}" font-family="sans-serif" font-size="11">`, patterns(id, s, finishes.vertical, false)];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(fill(t('Elevation {side}'), { side: t(NAMES[dir]) }))}</text>`);
  out.push(lineWork(model, F, P, id, { from: low, opens: quads.map((q) => ({ mid: Math.max(...q.corners.map((p) => p[0] * F.n[0] + p[1] * F.n[1])) + 40, svg: openingLines(q, F, P) })) }).svg);
  if (fin) out.push(`<polygon points="0,${Z(fin[0][1]).toFixed(1)} ${fin.map(P).join(' ')} ${W.toFixed(0)},${Z(fin.at(-1)[1]).toFixed(1)} ${W.toFixed(0)},${Hh.toFixed(0)} 0,${Hh.toFixed(0)}" fill="#fff"/><polyline points="${fin.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="1.8"/>`);
  else out.push(`<rect x="0" y="${Z(zg).toFixed(1)}" width="${W.toFixed(0)}" height="${(Hh - Z(zg)).toFixed(1)}" fill="#fff"/><line x1="${(X(x0) - 55).toFixed(1)}" y1="${Z(zg).toFixed(1)}" x2="${(X(x1) + 12).toFixed(1)}" y2="${Z(zg).toFixed(1)}" stroke="#000" stroke-width="1.8"/>`);
  if (line.length) out.push(`<polyline points="${line.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.9" stroke-dasharray="7 4"/>`);
  const zr = Math.max(L.zRidge ?? 0, ...own.flatMap((x) => x.poly.map((p) => p[1])));
  const own2 = fin ? fin.filter(([x]) => x > x0 && x < x1).map((p) => p[1]) : [zg], gs = [...new Set([Math.max(...own2), Math.min(...own2)].map(Math.round))].filter((z, i, a) => !i || a[0] - z > 60);
  out.push(...levelMarks([.../** @type {[number, string][]} */ ((fin ? gs : [zg]).map((z) => [z, `${t('new ground')} ${levelText(z, L, prj.site)}`])), [L.zF, `${t('floor (FG)')} ${levelText(L.zF, L, prj.site)}`], [zr, `${t('ridge')} ${levelText(zr, L, prj.site)}`]], Z, X(x1) + 14).map((x) => x.replace(/font-size="10"/, 'font-size="9"')));
  const yd = Z(zb) + 20, [w0, , w1] = L.outline ? across(L, F) : bbox(own.map((x) => x.poly));
  out.push(dimH(X(w0), X(w1), yd, Math.round(w1 - w0)));
  notes.forEach((n, i) => out.push(`<text x="12" y="${(yd + 18 + i * 13).toFixed(1)}" font-size="10">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** The house from side to side in a view: [x0, , x1] outside the cladding (without dormers). */
const across = (L, F) => { const v = footprintOf(L).map((p) => p[0] * F.r[0] + p[1] * F.r[1]); return [Math.min(...v), 0, Math.max(...v)]; };

const tick = (x, y) => `<line x1="${(x - 3).toFixed(1)}" y1="${(y + 3).toFixed(1)}" x2="${(x + 3).toFixed(1)}" y2="${(y - 3).toFixed(1)}" stroke="#000" stroke-width="1"/>`;
const dimH = (a, b, y, label) => `<line x1="${a.toFixed(1)}" y1="${y.toFixed(1)}" x2="${b.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#000" stroke-width="0.5"/>${tick(a, y)}${tick(b, y)}<text x="${((a + b) / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-size="10">${esc(label)}</text>`;
const dimV = (x, a, b, label, halo = false) => `<line x1="${x.toFixed(1)}" y1="${a.toFixed(1)}" x2="${x.toFixed(1)}" y2="${b.toFixed(1)}" stroke="#000" stroke-width="0.5"/>${tick(x, a)}${tick(x, b)}<text transform="translate(${x.toFixed(1)},${((a + b) / 2).toFixed(1)}) rotate(-90)" y="-3" text-anchor="middle" font-size="10"${halo ? ' stroke="#fff" stroke-width="3" paint-order="stroke"' : ''}>${esc(label)}</text>`;

/** The entrance: the middle of the outside of the first single exterior door, its outward direction. */
export function entranceOf(L) {
  const list = wallsOf(L, 0).filter((w) => w.exterior).flatMap((w) => (L.openings[w.id] ?? []).filter((o) => o.kind === 'door').map((o) => ({ wide: o.u1 - o.u0 >= 1500, p: [w.o[0] + w.u[0] * ((o.u0 + o.u1) / 2) + w.v[0] * w.lo, w.o[1] + w.u[1] * ((o.u0 + o.u1) / 2) + w.v[1] * w.lo], n: [-w.v[0], -w.v[1]] })));
  return list.find((x) => !x.wide) ?? list[0] ?? null;
}

/** The side of the plot the road is on: the setting, else the side the entrance faces; null without an entrance. */
export function roadOf(L, site, en = entranceOf(L)) {
  if (site?.road) return site.road;
  return en ? (Math.abs(en.n[0]) > 0.5 ? (en.n[0] > 0 ? 'right' : 'left') : en.n[1] > 0 ? 'top' : 'bottom') : null;
}

/** The heights of the permit (rules/permit.yaml heights) where the rules are not at hand. */
export const HEIGHT_RULE = { public_place_mm: 6000 };

/**
 * The level the building height is reckoned from (PBF 1 kap. 3 § second paragraph): the mean level of the ground beside
 * the building, or – when the house is nearer than 6 m to a public place (the road) – the mean level of the public
 * place beside the plot. The new ground is graded level against the house (A-06: 1:20 away from it), so its mean by the
 * area method is that level. The road's level is the existing ground along the plot boundary on the road side
 * (site.plot.levels); without them the new ground is taken and `unknown` says so.
 * @returns {{ z: number, from: 'house' | 'road', unknown?: boolean, road?: string | null, d?: number }}
 */
export function meanGround(model, prj, R = HEIGHT_RULE) {
  const L = model.layout, zg = L.ground ? meanBy(L.ground) : groundZ(L), site = prj.site ?? {}, road = L.outline ? roadOf(L, site) : null;
  if (!road) return { z: zg, from: 'house', road };
  const Q = plotOf(L.outline, prj), F = footprintOf(L), xs = F.map((p) => p[0]), ys = F.map((p) => p[1]);
  const edge = roadSide(Q, road), d = Q.poly ? toSide(F, edge).d : { left: Math.min(...xs) - Q.x0, right: Q.x1 - Math.max(...xs), bottom: Math.min(...ys) - Q.y0, top: Q.y1 - Math.max(...ys) }[road];
  if (!(d < R.public_place_mm)) return { z: zg, from: 'house', road, d };
  const old = existingGround(model, prj);
  if (!old) return { z: zg, from: 'house', road, d, unknown: true };
  const n = 20, z = Array.from({ length: n + 1 }, (_, i) => old([0, 1].map((k) => edge[0][k] + ((edge[1][k] - edge[0][k]) * i) / n))).reduce((a, b) => a + b, 0) / (n + 1);
  return { z, from: 'road', road, d };
}

/**
 * The building height (*byggnadshöjd*): from the mean ground level (meanGround) to where the facade meets a plane at 45°
 * that leans inwards and touches the roof (PBF 1 kap. 3 §, rules/permit.yaml heights), and the height of the ridge from
 * the same level. @param {any} model @param {any} prj @param {{ public_place_mm: number }} [R]
 */
export function heights(model, prj, R = HEIGHT_RULE) {
  const L = model.layout, ridge = prj.building.roof?.ridge ?? 'x', F = viewFrame(ridge === 'x' ? 'E' : 'N'), G = meanGround(model, prj, R), zg = G.z;
  const roof = (model.shapes ?? []).filter((d) => d.role === ROLE.roofCovering).flatMap((d) => project(d, F).poly), clad = (model.shapes ?? []).filter((d) => d.role === ROLE.cladding).map((d) => project(d, F).poly);
  if (!roof.length || !clad.length) return null;
  const [a, , b] = across(L, F), left = Math.max(...roof.map((p) => p[1] - (p[0] - a))), right = Math.max(...roof.map((p) => p[1] - (b - p[0])));
  return { building: Math.max(left, right) - zg, ridge: Math.max(...roof.map((p) => p[1])) - zg, F, a, b, at: Math.max(left, right), left: left >= right, ground: G, setbacks: setbackHeights(model, F, a, b, left, right, zg) };
}

/**
 * A set-back upper storey (layout.leans): the building height on each set-back eaves side both ways – from the facade of the ground storey
 * (the facade or its extension, SOU 1945:15 on the 45° rule of today's PBF 1 kap. 3 §) and from the facade of the upper
 * storey (the plane of the wall that some municipalities and courts take as the facade, MMD Vänersborg P 3094-11): the
 * 45° plane from that facade touching the main roof (the lean-to lies below it). [] without one; a lean-to across the
 * ridge (in front of a gable) leaves the building height as it is.
 */
function setbackHeights(model, F, a, b, left, right, zg) {
  const L = model.layout, main = (model.shapes ?? []).filter((d) => d.role === ROLE.roofCovering && !/lean-to/.test(d.name)).flatMap((d) => project(d, F).poly);
  if (!main.length) return [];
  return (L.leans ?? []).filter((x) => !x.across).flatMap((lean) => {
    const w = wallsOf(L, 1).find((q) => q.id === lean.wall);
    if (!w) return [];
    const u = (w.o[0] + w.v[0] * w.lo) * F.r[0] + (w.o[1] + w.v[1] * w.lo) * F.r[1], low = Math.abs(u - a) < Math.abs(u - b), sg = low ? 1 : -1;
    const upper = Math.max(...main.map((p) => p[1] - sg * (p[0] - u)));
    return [{ ground: (low ? left : right) - zg, upper: upper - zg, u, side: low ? a : b, sg, at: upper, wall: lean.eavesWall }];
  });
}

/** What the section cuts, as line work: concrete dense, insulation light, timber and boards white. */
export function sectionCut(model, F, c, P, id) {
  const out = [], cuts = [];
  for (const d of [...(model.shapes ?? []).filter((x) => !x.hardware && x.layer !== 'existing'), ...model.parts]) {
    if (BARRIERS.has(d.role)) continue;
    const poly = cut(d, F, c); if (!poly.length) continue;
    cuts.push({ d, poly });
    const kind = CONCRETE.has(d.role) ? 'c' : d.layer === 'insulation' || d.role === ROLE.groundInsulation ? 'i' : null;
    out.push(`<polygon points="${poly.map(P).join(' ')}" fill="${kind ? `url(#${id}-${kind})` : '#fff'}" stroke="#000" stroke-width="${kind === 'i' ? 0.25 : 0.6}"/>`);
  }
  out.push(seams(cuts, P, () => '#fff'));
  return `<defs><pattern id="${id}-c" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><line x1="0" y1="0" x2="0" y2="4" stroke="#000" stroke-width="1.4"/></pattern><pattern id="${id}-i" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="7" height="7" fill="#fff"/><line x1="0" y1="0" x2="0" y2="7" stroke="#000" stroke-width="0.3"/></pattern></defs>${out.join('')}`;
}

/** The part of a cut polygon between x0 and x1: its box, or null. */
function over(p, x0, x1) {
  const z = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[0] >= x0 && a[0] <= x1) z.push(a[1]); for (const x of [x0, x1]) if ((a[0] - x) * (b[0] - x) < 0) z.push(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])); });
  return z.length ? [x0, Math.min(...z), x1, Math.max(...z)] : null;
}

/** The clear heights in the section, one per storey: [x, floor, ceiling] where the room is highest between walls. */
function roomHeights(model, F, c, a, b) {
  const L = model.layout, solid = [...(model.shapes ?? []), ...model.parts].filter((d) => !d.hardware && d.layer !== 'insulation' && !BARRIERS.has(d.role)).map((d) => cut(d, F, c)).filter((p) => p.length);
  const out = [];
  for (const st of L.storeys ?? [{ z: 0 }]) {
    const z = L.zF + st.z;
    let best = null;
    for (let i = 1; i < 24; i++) {
      const x = a + ((b - a) * i) / 24, hit = solid.map((p) => [p, over(p, x - 250, x + 250)]).filter(([, q]) => q && q[3] > z + 60);
      const under = hit.map(([, q]) => q[1]).filter((v) => v > z + 300), low = hit.some(([, q]) => q[1] <= z + 300 && q[3] > z + 300);
      if (low || !under.length) continue;
      const h = Math.min(...under) - z;
      if (h > 1800 && (!best || h > best[2] - best[1] + 5)) best = [x, z, z + h];
    }
    if (best) out.push(best);
  }
  return out;
}

/** Section A–A. @param {any} model @param {any} prj @param {(s: string, v?: any) => string} t @param {{ s?: number, rule?: { public_place_mm: number } }} [o] */
export function permitSection(model, prj, t = (x) => x, { s = 0.08, rule = HEIGHT_RULE } = {}) {
  const L = model.layout, H = L?.outline && heights(model, prj, rule);
  if (!H) return '';
  const { F, c } = sectionPlace(model, prj.building.roof.ridge ?? 'x'), zg = groundZ(L), id = 'ps';
  const polys = [...model.parts, ...(model.shapes ?? []).filter((d) => !d.hardware && d.layer !== 'existing')].map((d) => cut(d, F, c)).filter((p) => p.length);
  // the whole house fits, also where the cut runs through a lower or narrower part of it; at the top also the 45° planes
  // of the building heights, which reach 900 above the facade
  const [xa, z0, xb, zTop] = bbox(polys), x0 = Math.min(xa, H.a), x1 = Math.max(xb, H.b);
  const z1 = Math.max(zTop, H.ground.z + H.ridge, H.at + 900, ...H.setbacks.flatMap((q) => [zg + q.ground + 900, zg + q.upper + 900])), pad = 95, W = (x1 - x0) * s + 2 * pad + 90 + (H.setbacks.length ? 70 : 0), top = 45;
  const zLow = Math.min(z0, zg, H.ground.z), Hh = (z1 - zLow) * s + top + 60 + 13 * H.setbacks.length;
  const X = (x) => pad + (x - x0) * s, Z = (z) => top + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="permit-section" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Section A–A'))}</text>`, sectionCut(model, F, c, P, id));
  // openings of the wall behind the cut, seen from inside
  const back = { r: F.r, up: F.up, n: F.n.map((v) => -v) };
  for (const q of openingQuads(model, back)) if (q.corners[0][0] * F.n[0] + q.corners[0][1] * F.n[1] < c) { const v = q.corners.map((p) => [p[0] * F.r[0] + p[1] * F.r[1], p[2]]); out.push(`<polygon points="${v.map(P).join(' ')}" fill="none" stroke="#000" stroke-width="0.4"/>`); }
  for (const [x, a, b] of roomHeights(model, F, c, H.a, H.b)) out.push(dimV(X(x), Z(a), Z(b), `${t('room height')} ${Math.round((b - a) / 10) * 10}`, true));
  // the ground on both sides of the house, not through it
  for (const [a, b] of L.ground ? [[x0 - 750, H.a], [H.b, x1 + 175]] : []) out.push(`<polyline points="${slopeLine(L, F, c, a, b, 16).map(P).join(' ')}" fill="none" stroke="#000" stroke-width="1.8"/>`);
  for (const [a, b] of L.ground ? [] : [[X(x0) - 60, X(H.a)], [X(H.b), X(x1) + 14]]) out.push(`<line x1="${a.toFixed(1)}" y1="${Z(zg).toFixed(1)}" x2="${b.toFixed(1)}" y2="${Z(zg).toFixed(1)}" stroke="#000" stroke-width="1.8"/>`);
  const zm = H.ground.z, zr = zm + H.ridge, xl = X(x0) - 22;
  out.push(dimV(xl, Z(zm), Z(H.at), `${t('building height')} ${metres(H.building)} m`), dimV(xl - 34, Z(zm), Z(zr), `${t('ridge height')} ${metres(H.ridge)} m`));
  // the mean level of the public place, when the house is nearer than 6 m to the road and it is not the new ground
  if (L.ground || Math.abs(zm - zg) > 5) out.push(`<line x1="${(xl - 40).toFixed(1)}" y1="${Z(zm).toFixed(1)}" x2="${X(H.a).toFixed(1)}" y2="${Z(zm).toFixed(1)}" stroke="#000" stroke-width="0.6" stroke-dasharray="9 3 2 3"/>`);
  const xf = H.left ? H.a : H.b, dir = H.left ? 1 : -1;
  out.push(`<line x1="${X(xf - dir * 900).toFixed(1)}" y1="${Z(H.at - 900).toFixed(1)}" x2="${X(xf + dir * 900).toFixed(1)}" y2="${Z(H.at + 900).toFixed(1)}" stroke="#000" stroke-width="0.5" stroke-dasharray="5 3"/><line x1="${xl.toFixed(1)}" y1="${Z(H.at).toFixed(1)}" x2="${X(xf).toFixed(1)}" y2="${Z(H.at).toFixed(1)}" stroke="#000" stroke-width="0.4" stroke-dasharray="2 2"/>`);
  const pitch = prj.building.roof.pitch, mx = H.b - (H.b - H.a) / 5;
  const covers = (model.shapes ?? []).filter((d) => d.role === ROLE.roofCovering).map((d) => cut(d, F, c)).filter((p) => p.length), topAt = (x) => Math.max(...covers.flatMap((p) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return (a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0] ? [a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])] : []; })));
  const zt = topAt(mx); if (Number.isFinite(zt)) out.push(`<text transform="translate(${X(mx).toFixed(1)},${(Z(zt) - 6).toFixed(1)}) rotate(${pitch})" text-anchor="middle" font-size="11">${pitch}°</text>`);
  // a set-back upper storey: its side measured both ways, each that differs from the building height marked with its 45° plane
  const sbLines = H.setbacks.flatMap((SB) => [[SB.ground, SB.side, t('building height, lower facade'), SB.sg], [SB.upper, SB.u, t('building height, upper facade'), SB.sg]]).filter(([v]) => Math.abs(zg + v - H.at) > 10);
  const sbMark = sbLines.filter(([v], i) => sbLines.findIndex(([w]) => Math.abs(w - v) < 10) === i).map(([v, , text]) => [zg + v, `${text} ${levelText(zg + v, L, prj.site)}`]);
  for (const [v, x, , sg] of sbLines) out.push(`<line x1="${X(x - sg * 900).toFixed(1)}" y1="${Z(zg + v - 900).toFixed(1)}" x2="${X(x + sg * 900).toFixed(1)}" y2="${Z(zg + v + 900).toFixed(1)}" stroke="#000" stroke-width="0.5" stroke-dasharray="5 3"/>`);
  const st = (L.storeys ?? []).slice(1).map((q) => [L.zF + q.z, `${t('upper floor')} ${levelText(L.zF + q.z, L, prj.site)}`]);
  out.push(...levelMarks([...(L.ground && H.ground.from !== 'road' ? [[zm, `${t('mean ground')} ${levelText(zm, L, prj.site)}`]] : L.ground ? [] : [[zg, `${t('ground')} ${levelText(zg, L, prj.site)}`]]), ...(H.ground.from === 'road' && Math.abs(zm - zg) > 5 ? [[zm, `${t('mean level of the road')} ${levelText(zm, L, prj.site)}`]] : []), [L.zF, `${t('floor (FG)')} ${levelText(L.zF, L, prj.site)}`], ...st, [H.at, `${t('building height')} ${levelText(H.at, L, prj.site)}`], ...sbMark, [zr, `${t('ridge')} ${levelText(zr, L, prj.site)}`]], Z, X(x1) + 16).map((x) => x.replace('font-size="10"', 'font-size="9"')));
  out.push(dimH(X(H.a), X(H.b), Z(zLow) + 22, Math.round(H.b - H.a)));
  const G = H.ground, why = G.from === 'road' ? fill(t('Heights from the mean level of the road: the house is {d} m from it, under 6 m (PBF 1 kap. 3 §).'), { d: metres(G.d, 1) })
    : G.unknown ? fill(t('{d} m to the road, under 6 m: heights count from its mean level (PBF 1 kap. 3 §); enter the plot levels – drawn from the new ground.'), { d: metres(G.d, 1) })
      : L.ground ? t('Heights from the mean level of the finished ground beside the house, along its walls (PBF 1 kap. 3 §).') : t('Heights from the mean level of the new ground, level against the house (PBF 1 kap. 3 §).');
  const notes = [
    ...H.setbacks.map((SB) => `${fill(t('Set-back upper storey: on that side the building height is {g} m from the facade of the ground storey and {u} m from the facade of the upper storey; which facade plane counts is for the municipality to decide.'), { g: metres(SB.ground), u: metres(SB.upper) })}${H.setbacks.length > 1 ? ` (${SB.wall})` : ''}`),
    t('Levels in m above the finished floor (in brackets above the sea). Building height: where the facade meets a 45° plane on the roof (dashed).'), why,
  ].flatMap((x) => wrapText(x, Math.floor((W - 24) / 5.1)));
  const end = Hh - 8 - 13 * H.setbacks.length;
  notes.forEach((l, i) => out.push(`<text x="12" y="${(end + 13 * i).toFixed(0)}" font-size="10">${esc(l)}</text>`));
  out[0] = out[0].replace(/viewBox="0 0 (\S+) (\S+)"/, (m, w) => `viewBox="0 0 ${w} ${(end + 13 * notes.length).toFixed(0)}"`);
  out.push('</svg>');
  return out.join('');
}

/** The gutters with their downpipes, the roof ladders, walkways and the sweep's platform with the hoods, and the snow guards, as in the shopping list. */
function roofGear(L, X, Y, line) {
  const out = [], dot = (p, r, fill) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="${r}" fill="${fill}" stroke="#000"/>`;
  for (const r of L.drainage?.runs ?? []) out.push(line(...r.line, 0.8), ...r.pipes.map((p) => dot(p, r.dormer ? 2.5 : 4, '#000')));
  for (const q of L.solar?.panels ?? []) out.push(`<polygon points="${q.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}" fill="#d5dbe3" stroke="#000" stroke-width="0.5"/>`);
  const S = L.roofSafety, l = S?.ladder, hoods = L.services?.hoods ?? [];
  for (const { rails: [p, q] } of [...(l ? [l] : []), ...(S?.ladders ?? [])]) {
    const n = Math.max(1, Math.round(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / 350)), at = ([a, b], i) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / n);
    out.push(line(...p, 0.6), line(...q, 0.6), ...Array.from({ length: n + 1 }, (_, i) => line(at(p, i), at(q, i), 0.4)));
  }
  // a walkway: its two edges with a tick at every bracket (c/c 1200 as in roofsafety.js)
  for (const w of S?.walkways ?? []) {
    const [p, q] = w.edges, n = Math.max(1, Math.round(w.length / 1200)), at = ([a, b], i) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / n);
    out.push(line(...p, 0.6), line(...q, 0.6), ...Array.from({ length: n + 1 }, (_, i) => line(at(p, i), at(q, i), 0.4)));
  }
  if (S?.platform) out.push(`<polygon points="${S.platform.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}" fill="#fff" stroke="#000" stroke-width="0.8"/>`);
  if (l && !hoods.length) out.push(dot(l.hood, 6, '#fff'), dot(l.hood, 2.5, '#000'));
  if (L.stove) out.push(dot(L.stove.at, Math.max(5, L.stove.r * Math.abs(X(1) - X(0))), '#fff'), dot(L.stove.at, 3, '#fff'));
  for (const x of hoods) out.push(dot(x.at, x.vent ? 4 : 6, '#fff'), dot(x.at, x.vent ? 1.5 : 2.5, '#000'));
  for (const g of S?.guards ?? []) out.push(line(...g.line, 2.2, 'stroke-dasharray="7 2"'));
  return out;
}

/** The lean-to of a set-back upper storey on the roof plan: the abutment line at the upper wall thick, an arrow down its slope with the pitch. */
function leanArrow(lean, X, Y, line, P) {
  const [a, b] = lean.abutment, d = lean.down, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len = Math.abs(d[0] * (lean.eaves[0][0] - a[0]) + d[1] * (lean.eaves[0][1] - a[1]));
  const off = (s, n = 0) => [m[0] + d[0] * s + d[1] * n + (b[0] - a[0]) * 0.18, m[1] + d[1] * s - d[0] * n + (b[1] - a[1]) * 0.18];
  const p = off(len * 0.25), q = off(len * 0.8);
  return [line(a, b, 2.2, 'stroke-dasharray="10 4"'), line(p, q, 0.7), `<polygon points="${[q, off(len * 0.8 - 260, 110), off(len * 0.8 - 260, -110)].map(P).join(' ')}" fill="#000"/>`, `<text x="${(X((p[0] + q[0]) / 2) + 8).toFixed(1)}" y="${(Y((p[1] + q[1]) / 2) + 4).toFixed(1)}" font-size="11">${lean.pitch}°</text>`];
}

/**
 * Where along its ridge the fall arrow of a roof goes: beside the middle on the main roof, clear of the wings on that side
 * (null where they leave no room). @param {any} L layout @param {any} r one of L.roofRects @param {number} k the axis of the ridge @param {number} sg the side @param {number} mid
 */
function arrowAt(L, r, k, sg, mid) {
  if (r !== L.roofRects[0]) return mid;
  const [lo, hi] = k ? [r.y0, r.y1] : [r.x0, r.x1], over = L.roofRects.filter((x) => x.wing === sg).map((x) => (k ? [x.y0, x.y1] : [x.x0, x.x1]));
  const free = (al) => al > lo + 300 && al < hi - 300 && !over.some(([p, q]) => al > p - 300 && al < q + 300);
  return [mid + 1500, mid - 1500, mid, ...over.flatMap(([p, q]) => [(q + hi) / 2, (p + lo) / 2])].find(free) ?? null;
}

/** The roof plan. @param {any} model @param {any} prj @param {(s: string, v?: any) => string} t @param {{ s?: number, finishes?: any }} [o] */
export function permitRoofPlan(model, prj, t = (x) => x, { s = 0.05, finishes = {} } = {}) {
  const L = model.layout;
  if (!L?.roofRects?.length) return '';
  // a lean-to in front of a set-back upper storey (layout.leans) lies outside the main roof: in the box too
  const lp = (L.leans ?? []).flatMap((x) => x.poly), ext = (k, f) => [...L.roofRects.map((r) => r[`${k}${f === Math.min ? 0 : 1}`]), ...lp.map((p) => p[k === 'x' ? 0 : 1])];
  const F = viewFrame('top'), x0 = Math.min(...ext('x', Math.min)), x1 = Math.max(...ext('x', Math.max)), y0 = Math.min(...ext('y', Math.min)), y1 = Math.max(...ext('y', Math.max));
  const pad = 75, W = Math.max((x1 - x0) * s + 2 * pad, 520), Hh = (y1 - y0) * s + 2 * pad + 60;
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + (y1 - y) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const line = (a, b, w, o = '') => `<line x1="${X(a[0]).toFixed(1)}" y1="${Y(a[1]).toFixed(1)}" x2="${X(b[0]).toFixed(1)}" y2="${Y(b[1]).toFixed(1)}" stroke="#000" stroke-width="${w}" ${o}/>`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="permit-roof" data-s="${s}" font-family="sans-serif" font-size="11">`, `<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Roof plan'))}</text>`];
  const cover = (model.shapes ?? []).filter((d) => family(d) === 'roof').map((d) => ({ d, ...project(d, F) })).sort((a, b) => a.mid - b.mid);
  for (const x of cover) out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="#fff"/>`, ...openEdges(x.poly, cover.filter((y) => y !== x && (Math.abs(y.mid - x.mid) < 50 || coplanar(x.d, y.d))).map((y) => y.poly)).map(([a, b]) => line(a, b, 1.1)));
  // a gable dormer: its ridge and its valleys – the second and third edge of each of its planes, front eaves first
  // (gabledormer.js gableShapes); the plane of a shed dormer is a rectangle, its third edge square to the plan
  for (const { d } of cover.filter((x) => x.d.role === ROLE.dormerCovering && x.d.bottom.length === 4)) {
    const [, a, b, c] = d.bottom;
    if (Math.min(Math.abs(b[0] - c[0]), Math.abs(b[1] - c[1])) > 50) out.push(line(a, b, 1.6), line(b, c, 1.1));
  }
  for (const w of wallsOf(L, 0).filter((q) => q.exterior)) out.push(line([w.o[0] + w.v[0] * w.lo, w.o[1] + w.v[1] * w.lo], [w.o[0] + w.v[0] * w.lo + w.u[0] * w.len, w.o[1] + w.v[1] * w.lo + w.u[1] * w.len], 0.5, 'stroke-dasharray="6 4"'));
  for (const r of L.roofRects) {
    const [a, b] = r.ridge, k = Math.abs(b[0] - a[0]) > 1 ? 0 : 1, m = 1 - k, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ends = k ? [r.x0, r.x1] : [r.y0, r.y1];
    out.push(line(a, b, 1.6), ...(r.hips ?? []).map(([p, q]) => line(p, q, 1.1)));
    // a mono-pitch roof falls one way only: from the high edge (its "ridge") to the far eaves
    for (const e of ends.filter((x) => !r.mono || Math.abs(x - mid[m]) > 1500)) {
      const at = (al, ac) => (k ? [ac, al] : [al, ac]), sg = Math.sign(e - mid[m]), al = arrowAt(L, r, k, sg, mid[k]);
      if (al == null) continue;
      // beside the end of a ridge between hips it starts below the hip
      const past = r.hips ? Math.max(0, Math.min(a[k], b[k]) - al, al - Math.max(a[k], b[k])) : 0, start = Math.max(900, past + 300);
      if (Math.abs(e - mid[m]) - 700 - start < 500) continue;
      const p = at(al, mid[m] + sg * start), q = at(al, e - sg * 700);
      out.push(line(p, q, 0.7), `<polygon points="${[q, at(al - 110, q[m] - sg * 260), at(al + 110, q[m] - sg * 260)].map(P).join(' ')}" fill="#000"/>`, `<text x="${(X(at(al, (p[m] + q[m]) / 2)[0]) + 8).toFixed(1)}" y="${(Y(at(al, (p[m] + q[m]) / 2)[1]) + (k ? -6 : 4)).toFixed(1)}" font-size="11">${prj.building.roof.pitch}°</text>`);
    }
  }
  // a hip roof falls to its ends as well: an arrow in each end, the other way round
  // (a wing: down its own hip end only)
  for (const r of L.roofRects.filter((x) => (x.hips || x.wing) && !x.gableEnds)) {
    const k = Math.abs(r.ridge[1][0] - r.ridge[0][0]) > 1 ? 0 : 1, at = (al, ac) => (k ? [ac, al] : [al, ac]), c = r.ridge[0][1 - k], pts = r.ridge.map((p) => p[k]).sort((p, q) => p - q), ends = k ? [r.y0, r.y1] : [r.x0, r.x1];
    for (const e of [0, 1].filter((x) => !r.wing || x === (r.wing > 0 ? 1 : 0))) {
      const sg = e ? 1 : -1, p = at(pts[e] + sg * 700, c), q = at(ends[e] - sg * 700, c), h = ends[e] - sg * 960;
      out.push(line(p, q, 0.7), `<polygon points="${[q, at(h, c - 110), at(h, c + 110)].map(P).join(' ')}" fill="#000"/>`, `<text x="${(X((p[0] + q[0]) / 2) + (k ? 8 : 0)).toFixed(1)}" y="${(Y((p[1] + q[1]) / 2) - (k ? 0 : 6)).toFixed(1)}" font-size="11">${prj.building.roof.pitch}°</text>`);
    }
  }
  for (const lean of L.leans ?? []) out.push(...leanArrow(lean, X, Y, line, P));
  out.push(...roofGear(L, X, Y, line));
  out.push(dimH(X(x0), X(x1), Y(y0) + 34, Math.round(x1 - x0)), dimV(X(x0) - 34, Y(y0), Y(y1), Math.round(y1 - y0)), northArrow(W - 40, 60, prj.site?.north, t));
  const D = L.drainage, S = L.roofSafety;
  const notes = [`${t('Roof')}: ${finishes.roof ?? ''}`, `${D ? `${fill(t('Line outside the eaves: gutter (hängränna) {g} mm, black dots: downpipes (stuprör) {p} mm.'), { g: D.gutter, p: D.pipe })} ` : ''}${t('Dashed: the walls below.')}`,
    ...(L.leans ?? []).map((lean) => fill(t('Lean-to roof {p}° in front of the upper storey: thick dashed line where it meets wall {wall} under the eaves of the main roof (abutment flashing, vägganslutning).'), { p: lean.pitch, wall: lean.wall })),
    ...(L.stove ? [fill(t('Double circle: the chimney of the wood stove, its mouth {h} m above the roof beside it.'), { h: metres(L.stove.mouth - L.stove.zRoof) })] : []),
    ...(L.services?.hoods.length ? [t('Circles with a dot: the exhaust hood of the ventilation and the roof hood of the cooker hood (large), the vent of the sewage pipe (small).')] : []),
    ...(L.solar ? [fill(t('Grey: {n} solar panels (solceller), {kw} kW.'), { n: L.solar.count, kw: L.solar.kw.toFixed(1) })] : []),
    ...(S?.guards.length ? [t('Thick dashed line above an entrance: snow guard (snörasskydd).')] : []),
    ...(S?.ladder ? [t('Proposal: roof ladder (takstege) to the ridge and the ventilation hood. Choose the roof safety (taksäkerhet) with the roofer.')] : []),
    ...(S?.walkways?.length || S?.ladders?.length || S?.platform ? [t("Double line with ticks: roof walkway (takbrygga) to a hood or the chimney; rectangle: sweep's platform (skorstensbrygga).")] : [])];
  const lines = notes.flatMap((n) => wrapText(n, Math.floor((W - 24) / 5.1))), first = Y(y0) + 68;
  lines.forEach((n, i) => out.push(`<text x="12" y="${(first + i * 13).toFixed(0)}" font-size="10">${esc(n)}</text>`));
  out[0] = out[0].replace(/viewBox="0 0 (\S+) \S+"/, (m, w) => `viewBox="0 0 ${w} ${(first + lines.length * 13).toFixed(0)}"`);
  out.push('</svg>');
  return out.join('');
}
