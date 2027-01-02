// Drawings of the basement (generate/house/basement.js): its plan with walls, footings, columns and openings, the plan of the
// bars, a section of the wall with footing, drain and floor, and a column under a floor beam. From layout.slab.basement and
// the parts of the model; for the structural engineer, who decides the sizes and the bars.
import { rowDepth, settingRow } from './settingout.js';
import { BLUE, GREEN, RED, area, clearCut, dim, dot as dot3, frameAcross, mapped, pl, rect } from './detailkit.js';
import { bbox, cut } from './project2d.js';
import { dot, line, patch, planDim, planFrame } from './planframe.js';
import { groundBy } from '../core/ground.js';
import { ROLE } from '../core/roles.js';
import { esc, template } from './svgkit.js';
import { grow } from '../core/geometry.js';

const poly = (g, q, attrs) => `<polygon points="${g.pts(q)}" ${attrs}/>`, m = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${(Math.abs(v) / 1000).toFixed(2)}`;
const label = (g, p, text, colour = '#222') => { const [x, y] = g.P(p); return `<text x="${x}" y="${y}" text-anchor="middle" font-size="10" fill="${colour}" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(text)}</text>`; };
const pct = (x) => Math.round(x * 100);

/** Walls, footings, columns and openings from above. @param {any} model @param {(s: string) => string} [t] */
export function basementPlan(model, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, K = L?.slab?.basement; if (!K) return '';
  const tv = (k, v) => template(t, k, v), O = L.outline, [x0, y0, x1, y1] = bbox([O]), T = L.ground, doors = K.openings.filter((o) => o.kind === 'door');
  const mid = [(x0 + x1) / 2, (y0 + y1) / 2], at = (o, u, v) => { const len = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), d = [(o.b[0] - o.a[0]) / len, (o.b[1] - o.a[1]) / len], n = [-d[1], d[0]], sd = (mid[0] - o.a[0]) * n[0] + (mid[1] - o.a[1]) * n[1] > 0 ? 1 : -1; return [o.a[0] + d[0] * u + n[0] * v * sd, o.a[1] + d[1] * u + n[1] * v * sd]; };
  const legend = [
    [patch('#a9a7a2'), tv('walls of reinforced concrete {t} mm, C25/30, up to the sill at {z} m', { t: K.t, z: m(L.slab.zSill) })],
    [line('#555', 1, '6 4'), tv('strip footing {b} × {h}, {o} outside the wall, its top at {z} m or lower in steps', { b: K.B, h: K.footing, o: K.heel, z: m(K.zF) })],
    [patch('#dfe6d4'), tv(L.slab.ground.full ? 'drained insulation boards {n} mm, outside them washed stone over the whole width of the pit' : 'drained insulation boards {n} mm, geotextile and washed stone outside them', { n: K.boards })],
    [patch('#eeeeea'), tv('floor {n} mm of concrete, its top at {z} m, on a radon membrane and {e} mm EPS; {a} m² inside, {h} mm high', { n: K.slab, z: m(K.zFloor), e: K.eps, a: K.area.toFixed(1), h: K.clear })],
    ...(K.columns.length ? [[patch('#8d8b86'), tv('{n} columns {w} × {w} under the floor beams, on pads {b} × {b} × {h}', { n: K.columns.length, w: K.column, b: K.columns[0].pad, h: K.columns[0].t })]] : []),
    ...K.openings.map((o) => [line(o.kind === 'door' ? '#7a4b1c' : BLUE, 4), tv(o.kind === 'door' ? '{id}: door {w} × {h} (opening), its foot at {z} m' : '{id}: window {w} × {h} (opening), its underside at {z} m', { id: o.id, w: Math.round(o.u1 - o.u0), h: Math.round(o.z1 - o.z0), z: m(o.z0) })]),
    ...(T ? [[dot('#2f6b3a'), t('level of the finished ground at the corners (green)')]] : []),
  ];
  // setting out from the corner the other plans count from: the middle of a column, the near side of an opening
  const near = (o) => { const [p, q] = [at(o, o.u0, 0), at(o, o.u1, 0)], k = Math.abs(p[0] - q[0]) > 1 ? 0 : 1; return { k, v: Math.min(p[k], q[k]) }; };
  const rows = [x0, y0].map((z, k) => { const l = [...K.columns.map((c) => ({ v: c.at[k], label: '' })), ...K.openings.map((o) => ({ ...near(o), label: o.id })).filter((q) => q.k === k), ...O.map((p) => ({ v: p[k], label: '' }))].map((q) => ({ v: Math.round(q.v - z), label: q.label })); return [...new Set(l.map((q) => q.v))].map((v) => ({ v, label: [...new Set(l.filter((q) => q.v === v && q.label).map((q) => q.label))].join(', ') })); });
  const row = K.heel + 500, margin = Math.max(1600, row + (Math.max(...rows.map(rowDepth)) + 10) / s);
  return planFrame({ title: t('Basement plan (källarplan)'), cls: 'basement-plan', around: O, margin, s, legend,
    foot: t('Green: setting out, running dimensions from the front left corner of the framing: the middle of a column, the near side of an opening.') + ' ' + t(doors.length ? 'Levels in metres, 0.00 = top of the ground floor. Unheated basement. A proposal: the structural engineer and the geotechnical engineer decide the walls, the footings and the bars.' : 'Levels in metres, 0.00 = top of the ground floor. Unheated basement; no way in is drawn: plan a stair in the house or an outside stairwell with the engineer. The structural engineer and the geotechnical engineer decide the walls, the footings and the bars.'),
    draw: (g) => {
      const out = [poly(g, grow(O, K.boards), 'fill="#dfe6d4" stroke="#8a9a76" stroke-width="0.6"'), poly(g, O, 'fill="#a9a7a2" stroke="#222" stroke-width="1.4"'), poly(g, grow(O, -K.t), 'fill="#eeeeea" stroke="#222" stroke-width="1.2"'), poly(g, grow(O, K.heel), 'fill="none" stroke="#555" stroke-width="1" stroke-dasharray="6 4"'), poly(g, grow(O, K.heel - K.B), 'fill="none" stroke="#555" stroke-width="1" stroke-dasharray="6 4"')];
      for (const c of K.columns) for (const [k, attrs] of /** @type {[number, string][]} */ ([[c.pad / 2, 'fill="none" stroke="#555" stroke-width="1" stroke-dasharray="6 4"'], [K.column / 2, 'fill="#8d8b86" stroke="#222" stroke-width="1"']])) out.push(poly(g, [[-k, -k], [k, -k], [k, k], [-k, k]].map(([a, b]) => [c.at[0] + a, c.at[1] + b]), attrs));
      for (const o of K.openings) out.push(poly(g, [at(o, o.u0, 0), at(o, o.u1, 0), at(o, o.u1, K.t), at(o, o.u0, K.t)], `fill="#fff" stroke="${o.kind === 'door' ? '#7a4b1c' : BLUE}" stroke-width="1.6"`), label(g, at(o, (o.u0 + o.u1) / 2, -420), o.id));
      out.push(...settingRow(rows[0], { to: (v) => g.P([x0 + v, y0])[0], at: g.P([x0, y1 + row])[1], upright: false }), ...settingRow(rows[1], { to: (v) => g.P([x0, y0 + v])[1], at: g.P([x0 - row, y0])[0], upright: true }));
      if (T) O.forEach((p) => out.push(label(g, [p[0] + Math.sign(p[0] - mid[0]) * 900, p[1] + Math.sign(p[1] - mid[1]) * 500], m(groundBy(T, p)), '#2f6b3a')));
      out.push(planDim(g.P, [x0, y0 - 1300], [x1, y0 - 1300]), planDim(g.P, [x1 + 1300, y0], [x1 + 1300, y1]), planDim(g.P, [x0 + K.t, mid[1] + 300], [x1 - K.t, mid[1] + 300]));
      return out;
    } });
}

/** The bars of the walls and the footing in plan, with the bar list of groundplan.js. */
export function basementBars(model, t, table, s) {
  const L = model.layout, S = L.slab, K = S.basement, B = S.ground.bars, O = L.outline, tv = (k, v) => template(t, k, v), c = B.cover_mm + 6;
  const legend = [
    [line(RED, 1.6), tv('bars ø{d} K500C-T, {c} mm cover, in stock lengths of {l} m, laps {lap} mm that do not lie beside each other', { d: B.d, c: B.cover_mm, l: B.stock_mm / 1000, lap: B.lap })],
    [dot(RED), tv('upright bars: c/c {a} on the ground side, c/c {b} inside', { a: K.cc, b: B.across_mm })],
    [line('#222', 2.6), tv('corner bars at every corner, legs 750 × 750', {})],
    [patch('#eeeeea'), t('mesh ø6 c/c 150 in the middle of the floor')],
    ...(K.openings.length ? [[line('#222', 1.2), t('two bars above, under and beside every opening, 600 past it')]] : []),
  ];
  return planFrame({ title: t('Reinforcement of the basement walls and their footing'), cls: 'bar-plan', around: grow(O, K.heel), margin: 900, s, legend, extra: table,
    foot: tv('By calculation against {h} m of earth at rest and the push of the plate that compacts it, {M} kNm per m at the foot of the wall (design), as a cantilever from the footing: a proposal, the structural engineer decides the bars.', { h: (Math.max(0, K.hr) / 1000).toFixed(2), M: K.moment.toFixed(1) }),
    draw: (g) => {
      const out = [poly(g, grow(O, K.heel), 'fill="#e4e4df" stroke="#888" stroke-width="0.8" stroke-dasharray="5 3"'), poly(g, O, 'fill="#c9c9c4" stroke="#222" stroke-width="1.2"'), poly(g, grow(O, -K.t), 'fill="#e4e4df" stroke="#222" stroke-width="1"'), poly(g, grow(O, K.heel - K.B), 'fill="#eeeeea" stroke="#888" stroke-width="0.8" stroke-dasharray="5 3"')];
      const [x0, y0, x1, y1] = bbox([O]);
      for (const [off, cc] of [[c, K.cc], [K.t - c, B.across_mm]]) {
        const q = grow(O, -off); out.push(poly(g, q, `fill="none" stroke="${RED}" stroke-width="1"`));
        for (const [i, p] of q.entries()) { const r = q[(i + 1) % q.length], len = Math.hypot(r[0] - p[0], r[1] - p[1]), n = Math.ceil(len / cc); for (let k = 0; k <= n; k++) { const [x, y] = g.P([p[0] + ((r[0] - p[0]) * k) / n, p[1] + ((r[1] - p[1]) * k) / n]); out.push(`<circle cx="${x}" cy="${y}" r="1.5" fill="${RED}"/>`); } }
      }
      // the bars across the footing, on one side of each kind
      for (let x = x0 + 200; x < x1 - 200; x += K.ccFoot) for (const [a, b] of [[y0 - K.heel + c, y0 + K.B - K.heel - c], [y1 + K.heel - c, y1 - K.B + K.heel + c]]) { const [p, q] = [g.P([x, a]), g.P([x, b])]; out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${RED}" stroke-width="0.6"/>`); }
      for (let y = y0 + K.B; y < y1 - K.B; y += K.ccFoot) for (const [a, b] of [[x0 - K.heel + c, x0 + K.B - K.heel - c], [x1 + K.heel - c, x1 - K.B + K.heel + c]]) { const [p, q] = [g.P([a, y]), g.P([b, y])]; out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${RED}" stroke-width="0.6"/>`); }
      grow(O, -c - 25).forEach((p, i, Q) => { const leg = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * 750) / l, p[1] + ((q[1] - p[1]) * 750) / l]; }; out.push(`<polyline points="${g.pts([leg(Q[(i + 3) % 4]), p, leg(Q[(i + 1) % 4])])}" fill="none" stroke="#222" stroke-width="2.4"/>`); });
      return out;
    } });
}

/** The wall against the earth in section, from the footing to the timber floor. */
function wallSection(model, t) {
  const L = model.layout, S = L.slab, K = S?.basement, G = S?.ground, tv = mapped(t); if (!K) return null;
  // the wall that holds the most earth, cut clear of windows, doors and steps
  const T = L.ground, high = (A) => (T ? groundBy(T, [A.o[0] + A.u[0] * 2000, A.o[1] + A.u[1] * 2000]) : S.zGround), walls = Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === 0).sort((a, b) => high(L.wallAxes[b]) - high(L.wallAxes[a]));
  const w = walls.map((k) => ({ k, c: clearCut(model, k, frameAcross(L.wallAxes[k]), 2400) })).find((x) => x.c != null); if (!w) return null;
  const F = frameAcross(L.wallAxes[w.k]), c = w.c, o = dot3(L.wallAxes[w.k].o, F.r), at = (role) => model.shapes.concat(model.parts).filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[0] < o + 300 && q[2] > o - 300).sort((a, b) => b[3] - a[3])[0];
  const fw = at(ROLE.foundationWall), ft = at(ROLE.footing), sill = at(ROLE.sillPlate); if (!fw || !ft || !sill) return null;
  const B = G.bars, z = T ? high(L.wallAxes[w.k]) : S.zGround, x = fw[0], xi = fw[2], zD = ft[1] - G.stone, rx = Math.max(o + 1500, ft[2] + 250), fill = G.full ? o - 1600 : x - K.boards - G.drainFill, foot = ft[0] - 450, zt = Math.min(z - 300, ft[1] + (foot - fill) / (G.side || 1)), r = B.cover_mm + 6, strength = model.strength.find((q) => q.member === 'Basement: the walls against the earth'), bar = (a, b) => `<circle cx="${g0.X(a).toFixed(1)}" cy="${g0.Z(b).toFixed(1)}" r="2" fill="${RED}"/>`;
  let g0 = /** @type {any} */ (null);
  return { structure: true, s: 0.16, scales: [20, 25], title: t('Basement wall with its footing, drain and floor'), F, c, box: [o - 1500, zD - 130, rx, 260], hide: (d) => d.role === ROLE.groundInsulation || d.role === ROLE.pier,
    under: (g) => rect(g, o - 1600, zD - 140, x, z, '#e7dfd0', 'none') + rect(g, x, zD - 140, rx + 100, zD, '#e7dfd0', 'none') + area(g, [[fill, z - 300], [x, z - 300], [x, ft[3]], [ft[0], ft[3]], [ft[0], ft[1]], [foot, ft[1]], ...(G.full ? [[fill, zt]] : [[foot, ft[3] + 150], [fill, ft[3] + 300]])], '#d8d0c4', 'none') + rect(g, ft[0] - 450, zD, rx + 100, ft[1], '#d8d0c4', 'none') + rect(g, ft[2], ft[1], rx + 100, K.zF - K.eps, '#d8d0c4', 'none') + rect(g, ft[2], K.zF - K.eps, rx + 100, K.zF, '#dfe9f7') + (K.zF - ft[3] >= K.eps ? rect(g, xi, ft[3], ft[2], K.zF - K.eps, '#d8d0c4', 'none') + rect(g, xi, K.zF - K.eps, ft[2], K.zF, '#dfe9f7') : '') + rect(g, x - K.boards, ft[3], x, z, '#dfe6d4'),
    marks: (g) => { g0 = g; return [
      pl(g, [[o - 1600, z - 0.05 * 1500], [x, z]], '#222', 2), pl(g, G.full ? [[fill, zt], [foot, ft[1]], [foot, zD], [rx + 100, zD]] : [[fill, z - 300], [fill, ft[3] + 300], [foot, ft[3] + 150], [foot, zD], [rx + 100, zD]], '#2f6b3a', 1.5, '5 3'),
      `<circle cx="${g.X(ft[0] - 180).toFixed(1)}" cy="${g.Z(zD + 60).toFixed(1)}" r="${(55 * (g.X(1) - g.X(0))).toFixed(1)}" fill="#fff" stroke="${BLUE}" stroke-width="2"/>`,
      pl(g, [[xi, K.zF + 60], [xi, K.zF - K.eps * 0], [rx + 100, K.zF]], GREEN, 2), pl(g, [[xi + 20, K.zF + K.slab / 2], [rx + 100, K.zF + K.slab / 2]], '#222', 1.1, '7 3'),
      pl(g, [[x + r, fw[3] - 50], [x + r, ft[1] + r], [ft[2] - r, ft[1] + r]], RED, 1.8), pl(g, [[xi - r, fw[3] - 50], [xi - r, ft[1] + r + 20], [ft[0] + r, ft[1] + r + 20]], RED, 1.4), ...Array.from({ length: Math.floor((fw[3] - ft[3]) / B.across_mm) }, (_, i) => [x + r + 12, xi - r - 12].map((a) => bar(a, ft[3] + 150 + i * B.across_mm)).join('')), ...Array.from({ length: Math.ceil(K.B / B.across_mm) + 1 }, (_, i) => bar(ft[0] + r + ((K.B - 2 * r) * i) / Math.ceil(K.B / B.across_mm), ft[1] + r + 34)),
      pl(g, [[sill[0], sill[1]], [sill[2], sill[1]]], GREEN, 3), pl(g, [[(sill[0] + sill[2]) / 2, sill[3] + 12], [(sill[0] + sill[2]) / 2, sill[1] - 150]], '#222', 2.4),
      dim(g, [ft[0], ft[1] - 60], [ft[2], ft[1] - 60]), dim(g, [o + 900, K.zFloor], [o + 900, K.zFloor + K.clear]), G.full ? '' : dim(g, [fill, z - 420], [x - K.boards, z - 420]), dim(g, [x, fw[3] - 500], [xi, fw[3] - 500]),
    ].join(''); },
    notes: [
      { at: [xi - 60, (z + K.zF) / 2 + 200], to: [o + 620, (z + K.zF) / 2 + 380], text: `${tv('wall {t} mm C25/30, ø12 c/c {a} on the ground side, c/c {b} inside and level', { t: K.t, a: K.cc, b: B.across_mm })}${strength ? tv(' – {u} % against the earth and the plate, a proposal for the engineer', { u: pct(strength.utilisation) }) : ''}` },
      { at: [x - K.boards / 2, z - 700], to: [o - 1000, z + 330], text: tv(G.full ? 'drained insulation boards {n} mm from the footing to the ground, washed stone over the whole width of the pit, no clay or silt; its top sealed by the maker' : 'drained insulation boards {n} mm from the footing to the ground, geotextile (green) and washed stone; the sealing of the top edge by the maker', { n: K.boards }) },
      { at: [ft[2] - 200, (ft[1] + ft[3]) / 2], to: [o + 1000, ft[1] - 200], text: tv('strip footing {b} × {h} on {s} mm compacted washed stone and geotextile, ø12 c/c {c} across it', { b: K.B, h: K.footing, s: G.stone, c: K.ccFoot }) },
      { at: [ft[0] - 180, zD + 60], to: [o - 1150, zD + 420], text: tv('drain 110 mm in crushed stone, lower than the floor, falling at least {f} mm per m', { f: G.drain.fall * 1000 }) },
      { at: [o + 1200, K.zF + 60], to: [o + 1000, K.zFloor + 420], text: tv('floor {s} mm with mesh, cast tight against the wall: it keeps the foot in place; radon membrane (green) on the {e} mm EPS and the top of the footing, taped up against the wall', { s: K.slab, e: K.eps }) },
      { at: [sill[2] - 20, (sill[1] + sill[3]) / 2], to: [o + 700, sill[1] - 260], text: t('sill of preservative-treated timber on a sill seal (green), anchor bolts at most 1200 c/c; on it the rim joist, the joists with mineral wool and the wind barrier board under them') },
      { at: [o - 1200, z - 60], to: [o - 1100, z + 130], text: t('the ground falls 1:20 over 3 m away from the house') },
    ] };
}

/** A column under a floor beam with its pad under the floor of the basement. */
function columnSection(model, t) {
  const L = model.layout, K = L.slab?.basement, C = K?.columns?.[0], tv = mapped(t); if (!C) return null;
  const w = K.column / 2, p = C.pad / 2, zt = K.zFloor + 520, F0 = { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, top = L.slab.zSill, S = model.strength.find((x) => /^Basement: columns/.test(x.member));
  return { structure: true, s: 0.25, scales: [10, 20], title: t('Foot of a column in the basement'), F: F0, c: 0, box: [-900, K.zF - C.t - 330, 900, zt], hide: () => true,
    under: (g) => rect(g, -950, K.zF - C.t - 150, 950, K.zF - K.eps, '#d8d0c4', 'none') + rect(g, -950, K.zF - C.t - 340, 950, K.zF - C.t - 150, '#e7dfd0', 'none') + rect(g, -950, K.zF - K.eps, -p, K.zF, '#dfe9f7') + rect(g, p, K.zF - K.eps, 950, K.zF, '#dfe9f7') + rect(g, -950, K.zF, 950, K.zFloor, '#d4d4d0') + rect(g, -p, K.zF - C.t, p, K.zF, '#c9c9c9') + rect(g, -w, K.zF, w, zt + 10, '#b7b7b3'),
    marks: (g) => [pl(g, [[-950, K.zF], [-w, K.zF], [-w, K.zF + 60]], GREEN, 2), pl(g, [[950, K.zF], [w, K.zF], [w, K.zF + 60]], GREEN, 2), ...[-w + 46, w - 46].map((x) => pl(g, [[x, zt], [x, K.zF - C.t + 46], [x + Math.sign(x) * 200, K.zF - C.t + 46]], RED, 1.8)), dim(g, [-p, K.zF - C.t - 60], [p, K.zF - C.t - 60]), dim(g, [-w, K.zFloor + 300], [w, K.zFloor + 300]), dim(g, [p + 60, K.zF - C.t], [p + 60, K.zF])].join(''),
    notes: [
      { at: [w - 20, K.zFloor + 420], to: [420, K.zFloor + 470], text: `${tv('cast column {w} × {w}, 4 ø12 with starters from the pad, up to {z} mm under the ground floor', { w: K.column, z: Math.round(-top) })}${S ? tv(' – {u} %, counted without its bars', { u: pct(S.utilisation) }) : ''}` },
      { at: [-p + 80, K.zF - C.t / 2], to: [-620, K.zFloor + 250], text: tv('pad {b} × {b} × {h} under the floor, on washed stone, cast with the strip footing', { b: C.pad, h: C.t }) },
      { at: [w + 60, K.zF], to: [620, K.zFloor + 200], text: t('radon membrane cut round the column and taped to it') },
    ] };
}

/** id and builder of the details, for foundationdetails.js. @type {[string, (model: any, t: (s: string) => string) => any][]} */
export const basementDetails = [['basementWall', wallSection], ['basementColumn', columnSection]];
