// The plans a self-builder digs and ties by: setting out, excavation, drain and frost insulation; and the bars of the
// slab edge, the strips and pads or the strip footing, with the bar list. From layout.slab.ground (groundwork.js).
import { esc, template } from './svgkit.js';
import { grow } from '../core/geometry.js';
import { existingAt } from '../core/ground.js';
import { basementBars } from './basementdrawing.js';
import { bbox } from './project2d.js';
import { dot, line, patch, planDim, planFrame } from './planframe.js';

const poly = (g, q, attrs) => `<polygon points="${g.pts(q)}" ${attrs}/>`;

/** Frost insulation around the outline: the strips along the sides and the wider corners. */
function frostAreas(outline, f) {
  const boxes = f.corners.map((p) => { const L = f.cornerLength, w = f.corner, out = (d) => !inside([p[0] + d[0] * 50, p[1] + d[1] * 50], outline); const sx = [1, -1].find((x) => [1, -1].every((y) => out([x, y]))) ?? 1, sy = [1, -1].find((y) => [1, -1].every((x) => out([x, y]))) ?? 1; return [[p[0] + sx * w, p[1] + sy * w], [p[0] - sx * L, p[1] + sy * w], [p[0] - sx * L, p[1] - sy * L], [p[0] + sx * w, p[1] - sy * L]]; });
  return { ring: f.ring, boxes };
}
function inside([x, y], poly2) { let c = false; for (let i = 0, j = poly2.length - 1; i < poly2.length; j = i++) { const [a, b] = poly2[i], [p, q] = poly2[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; }

/** Setting out and excavation. @param {any} model @param {(s: string) => string} [t] */
export function excavationPlan(model, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, g0 = L?.slab?.ground; if (!g0) return '';
  const tv = (k, v) => template(t, k, v), O = L.outline, [x0, y0, x1, y1] = bbox([O]), D = g0.drain, f = g0.frost, F = f && frostAreas(O, f);
  const far = Math.max(g0.over, f ? f.corner : 0), line2 = far + 700, { high, low } = D;
  const T = L.ground, S = L.slab;
  const m = (v) => (v / 1000).toFixed(2), legend = [
    ...(T ? [[line('#8a5a00', 1.4, '8 4'), tv(S.steps ? 'edge of the excavation at the bottom, {o} outside the framing (a trench, its inner edge too): dig to {z} m where the ground is highest, deeper with the steps of the footing' : 'edge of the excavation at the bottom, {o} outside the framing: dig to {z} m where the ground lies higher, fill with compacted crushed rock where it lies lower', { o: Math.round(g0.over), z: m(g0.zDig) })],
      [dot('#2f6b3a'), t('level of the existing ground (green)')], ...(S.steps ? [[line('#222', 2.4), t('step of the footing; the levels along the walls: the underside of the foundation wall (top of the footing)')]] : [])] : [
      [line('#8a5a00', 1.4, '8 4'), tv('edge of the excavation at the bottom, {o} outside the framing{tr}: dig to {z} m, that is {d} m below the ground outside', { o: Math.round(g0.over), tr: g0.trench ? t(' (a trench, its inner edge too)') : '', z: m(g0.zDig), d: m(g0.ground - g0.zDig) })]]),
    [patch('#e9e4d8'), tv(S.steps && T ? 'crushed stone (makadam) {n} mm on geotextile, compacted, right under the footing and stepping down with it: its top at {z} m where the ground is highest' : 'crushed stone (makadam) {n} mm on geotextile, compacted, its top at {z} m', { n: g0.stone, z: m(g0.bottom) })],
    ...(g0.heavy ? [[patch('#cfc6b4'), tv('{m} mm deeper under the edge at the heavy posts: {n} mm crushed stone there, {w} wide', { m: g0.heavy.more, n: g0.heavy.stone, w: g0.heavy.wide })]] : []),
    ...(g0.down ? [[line('#222', 1, '6 4'), tv('under the strip footing a trench {d} mm deeper, so that it lies under the frost', { d: g0.down })]] : []),
    [line('#1f5fbf', 2.2), tv(D.down > 0 ? 'drain 110 mm, {o} outside the framing, going down with the footing, never less than {f} mm per m, from H to U ({d} mm lower)' : 'drain 110 mm, {o} outside the framing, falling at least {f} mm per m from H to U ({d} mm lower)', { o: Math.round(D.off), f: D.fall * 1000, d: D.drop })],
    ...(f ? [[patch('#cfe3f5'), tv('frost insulation (markisolering) {t} mm: {a} wide, {b} at the outward corners over {c}, on a shallow ledge; only on ground that heaves', { t: f.t, a: f.side, b: f.corner, c: f.cornerLength })]] : []),
    [line('#c0392b', 0.9, '10 3 2 3'), t('strings on the batter boards (profiler): the outside of the framing')],
    [line('#c0392b', 0.6), tv('diagonals of the rectangle around it, both {d}: equal means square', { d: Math.round(Math.hypot(x1 - x0, y1 - y0)) })],
    [dot('#1f5fbf'), t('H highest point of the drain, U outlet: an inspection shaft at both')],
  ];
  return planFrame({ title: t('Setting out, excavation and drain'), cls: 'ground-plan', around: O, margin: line2 + 900, s, legend,
    foot: T ? tv('Levels in metres, 0.00 = top of the floor. About {v} m³ to dig, {f} m³ of load-bearing fill under the foundation, {c} m³ cut and {b} m³ filled round the house. Seen from above; the geotechnical survey decides how deep, whether the ground heaves and whether it needs a drain to a soakaway.', { v: Math.round(g0.volume), f: Math.round(g0.earth.fill), c: Math.round(g0.earth.cut), b: Math.round(g0.earth.bank) }) : tv('Levels in metres, 0.00 = top of the floor; the ground outside at {g}. About {v} m³ to dig out of {a} m². Seen from above; the geotechnical survey decides how deep, whether the ground heaves and whether it needs a drain to a soakaway.', { g: m(g0.ground), v: Math.round(g0.volume), a: Math.round(g0.area) }),
    draw: (g) => {
      const out = [`<polygon points="${g.pts(g0.edge)}" fill="#e9e4d8" stroke="none"/>`];
      if (g0.trench) out.push(poly(g, g0.trench, 'fill="#fff" stroke="#8a5a00" stroke-width="1" stroke-dasharray="8 4"'));
      if (F) out.push(...F.boxes.map((q) => poly(g, q, 'fill="#cfe3f5" stroke="#6b8fb0" stroke-width="0.7"')), poly(g, F.ring, 'fill="#cfe3f5" stroke="#6b8fb0" stroke-width="0.7"'), ...F.boxes.map((q) => poly(g, q, 'fill="#cfe3f5" stroke="none"')));
      out.push(poly(g, O, 'fill="#f4f3ef" stroke="#222" stroke-width="1.4"'));
      for (const q of g0.more ?? []) out.push(poly(g, q, 'fill="#e9e4d8" stroke="#8a5a00" stroke-width="1" stroke-dasharray="8 4"'));
      out.push(poly(g, g0.edge, 'fill="none" stroke="#8a5a00" stroke-width="1.4" stroke-dasharray="8 4"'), D.open ? `<polyline points="${g.pts(D.line)}" fill="none" stroke="#1f5fbf" stroke-width="2.2"/>` : poly(g, D.line, 'fill="none" stroke="#1f5fbf" stroke-width="2.2"'));
      for (const q of g0.heavy?.at ?? []) out.push(poly(g, q, 'fill="#cfc6b4" stroke="#8a5a00" stroke-width="0.8"'));
      // the sides against an existing building: no batter boards there, the strings end at its wall
      const old = g0.existing.flatMap((x, i) => (x ? [[O[i], O[(i + 1) % O.length]]] : [])), hit = (k, c) => old.some((q) => q.every((p) => Math.abs(p[k] - c) < 1)), end = (k, c, d) => (hit(k, c) ? c : c + d);
      for (const q of old) { const [p, r] = q.map(g.P); out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${r[0]}" y2="${r[1]}" stroke="#555" stroke-width="6"/><text x="${(p[0] + r[0]) / 2}" y="${(p[1] + r[1]) / 2 - 8}" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(t('existing building'))}</text>`); }
      const seg = (a, b, w, dash = '') => { const [p, q] = [g.P(a), g.P(b)]; return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#c0392b" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`; };
      // the strings of the four outer lines run on to the batter boards
      for (const x of [x0, x1]) out.push(seg([x, end(1, y0, -line2)], [x, end(1, y1, line2)], 0.9, '10 3 2 3'));
      for (const y of [y0, y1]) out.push(seg([end(0, x0, -line2), y], [end(0, x1, line2), y], 0.9, '10 3 2 3'));
      for (const [cx, sx] of [[x0, -1], [x1, 1]]) for (const [cy, sy] of [[y0, -1], [y1, 1]]) { if (hit(0, cx) || hit(1, cy)) continue; const X = cx + sx * line2, Y = cy + sy * line2, q = [[cx - sx * 450, Y], [X, Y], [X, cy - sy * 450]].map((p) => g.P(p).join(',')).join(' '); out.push(`<polyline points="${q}" fill="none" stroke="#7a4b1c" stroke-width="3"/>`); }
      out.push(seg([x0, y0], [x1, y1], 0.6), seg([x0, y1], [x1, y0], 0.6));
      for (const [p, k] of [[high, 'H'], [low, 'U']]) { const [x, y] = g.P(p); out.push(`<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="#1f5fbf" stroke-width="1.6"/><text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="bold">${k}</text>`); }
      out.push(planDim(g.P, [x0, y0 - line2 - 500], [x1, y0 - line2 - 500]), planDim(g.P, [x1 + line2 + 500, y0], [x1 + line2 + 500, y1]));
      if (T) out.push(...slopeMarks(g, T, S, O, m, far));
      const mid = (x0 + x1) / 2, top = !hit(1, y1); out.push(planDim(g.P, [mid + 900, top ? y1 : y0], [mid + 900, top ? y1 + g0.over : y0 - g0.over], `${Math.round(g0.over)}`));
      return out;
    } });
}

/** On a slope: the existing ground at the corners and the middles of the sides, the steps of the footing with their levels. */
function slopeMarks(g, T, S, O, m, far) {
  const out = [], text = (p, s, colour) => { const [x, y] = g.P(p); return `<text x="${x}" y="${y}" text-anchor="middle" font-size="10" fill="${colour}" paint-order="stroke" stroke="#fff" stroke-width="3">${s}</text>`; };
  const c = O.reduce((a, p) => [a[0] + p[0] / O.length, a[1] + p[1] / O.length], [0, 0]), sign = (z) => `${z > 0 ? '+' : z < 0 ? '−' : ''}${m(Math.abs(z))}`;
  O.forEach((p) => { const q = [p[0] + Math.sign(p[0] - c[0]) * (far + 250), p[1] + Math.sign(p[1] - c[1]) * (far + 150)], [x, y] = g.P(p); out.push(`<circle cx="${x}" cy="${y}" r="3" fill="#2f6b3a"/>`, text(q, sign(existingAt(T, p)), '#2f6b3a')); });
  for (const e of S.steps ?? []) {
    const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), u = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L], n = [-u[1], u[0]], sd = (c[0] - e.a[0]) * n[0] + (c[1] - e.a[1]) * n[1] > 0 ? 1 : -1, at = (a, v) => [e.a[0] + u[0] * a + n[0] * v * sd, e.a[1] + u[1] * a + n[1] * v * sd];
    e.pieces.forEach((q, i) => {
      if (i) { const [a, b] = [g.P(at(q.u0, -110)), g.P(at(q.u0, 400))]; out.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#222" stroke-width="2.4"/>`); }
      out.push(text(at((q.u0 + q.u1) / 2, 650), sign(q.zF), '#222'));
    });
  }
  return out;
}

/** What a row of the bar list is, in the language of the drawing. */
function barText(tv, r) {
  const W = { wall_out: ['basement wall, upright on the ground side c/c {cc}', r], wall_in: ['basement wall, upright on the inside c/c {cc}', r], wall_level: ['basement wall, level, both faces c/c {cc}', r], starter: ['starters from the footing into the wall, both faces, as the uprights', r], foot_across: ['footing, across it at the bottom c/c {cc}', r], foot_along: ['footing, along it at the bottom c/c {cc}', r] }[r.kind];
  if (W) return tv(/** @type {string} */ (W[0]), r);
  const T = { edge: ['edge all round: {low} at the bottom, {high} at the top', r], corner: ['corner bars, legs 750 × 750, one for every bar at every corner', r], strip: ['strip under wall {wall}, at the bottom, tied to the edge bars it meets', r], strip_high: ['strip under wall {wall}, {low} at the bottom and {top} at the top, tied to the edge bars it meets', r], run: ['edge run on into the slab at the inward corner, {low} at the bottom and {high} at the top, lapped with the edge bars', r], strip_across: ['across the strip under wall {wall}, c/c {cc}, under the bars along it', r], edge_top: ['across the edge at the heavy posts, at the top, c/c {cc}', r], pad: ['pad {size} × {size}, at the bottom, half of them each way', r], footing: ['strip footing all round, at the bottom', r] };
  const [k, v] = T[r.kind === 'strip' && r.low ? 'strip_high' : r.kind]; return tv(k, v);
}

/** The bar list as a table beside the plan. */
function barTable(rows, B, t) {
  const tv = (k, v = {}) => template(t, k, v);
  return (x, y) => {
    const cols = [0, 34, 68, 116], wide = Math.max(440, cols[3] + 20 + 5.4 * Math.max(...rows.map((r) => barText(tv, r).length))), out = [`<text x="${x}" y="${y}" font-size="11" font-weight="bold">${esc(t('Bar list (armeringsförteckning)'))}</text>`];
    const head = [t('mark'), t('number'), t('length'), t('where')];
    head.forEach((h, i) => out.push(`<text x="${x + cols[i]}" y="${y + 16}" font-size="9" font-style="italic">${esc(h)}</text>`));
    rows.forEach((r, i) => {
      const yy = y + 32 + i * 15, len = r.length ? `${(r.length / 1000).toFixed(2)} m` : t('all round');
      [r.mark, String(r.n), len, barText(tv, r)].forEach((v, k) => out.push(`<text x="${x + cols[k]}" y="${yy}" font-size="10"${k ? '' : ' font-weight="bold"'}>${esc(v)}</text>`));
      out.push(`<line x1="${x}" y1="${yy + 4}" x2="${x + wide - 10}" y2="${yy + 4}" stroke="#bbb" stroke-width="0.4"/>`);
    });
    const total = rows.reduce((a, r) => a + (r.total ?? 0), 0);
    out.push(`<text x="${x}" y="${y + 38 + rows.length * 15}" font-size="10">${esc(tv('ø{d} together {m} m with the laps, {kg} kg, and {n} corner bars', { d: B.d, m: Math.round(total), kg: Math.round(total * 0.888), n: rows.find((r) => r.kind === 'corner')?.n ?? 0 }))}</text>`);
    return { svg: out.join(''), h: 60 + rows.length * 15, w: wide };
  };
}

/** The bars of the foundation and their list. @param {any} model @param {(s: string) => string} [t] */
export function reinforcementPlan(model, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, S = L?.slab, B = S?.ground?.bars; if (!B) return '';
  const tv = (k, v = {}) => template(t, k, v), O = L.outline, crawl = S.kind === 'crawl', w = crawl ? 290 : S.edge[0], c = B.cover_mm + 60;
  const rows = B.rows.map((r) => ({ ...r, lap: B.lap }));
  const legend = [
    [line('#b3261e', 1.6), tv('bars ø{d} K500C-T, {c} mm cover, in stock lengths of {l} m, laps {lap} mm that do not lie beside each other', { d: B.d, c: B.cover_mm, l: B.stock_mm / 1000, lap: B.lap })],
    [line('#222', 2.6), tv('corner bars at every corner, legs 750 × 750', {})],
    ...(S.wider?.length ? [[patch('#d9d9d3'), tv('the strip footing is wider under a post: {list}', { list: [...new Set(S.wider.map((x) => `${x.width} × ${x.t}`))].join(', ') })]] : []),
    ...(S.across ? [[line('#1f5fbf', 1.2), tv('bars at the top across the edge at the heavy posts, ø{d} c/c {c}', { d: B.d, c: S.across.cc })]] : []),
    ...(crawl ? [] : [[patch('#eeeeea'), t('mesh ø6 c/c 150 over the whole slab, in the middle of the concrete on spacers, laps 250')], [patch('#d9d9d3'), tv('thickened edge {w} × {d}', { w: S.edge[0], d: S.edge[1] })]]),
  ];
  const table = barTable(rows, B, t);
  if (S.basement) return basementBars(model, t, table, s);
  return planFrame({ title: t(crawl ? 'Reinforcement of the strip footing' : 'Reinforcement of the slab'), cls: 'bar-plan', around: crawl ? S.ground.edge : O, margin: 900, s, legend, extra: table,
    foot: t(S.across ? 'Customary bars for a small house on ground that carries well; along the wall the edge and the strips are calculated with their bars, across it the edge at the heavy posts with the bars at the top and the rest as unreinforced concrete. The engineer decides the reinforcement.' : rows.some((r) => r.kind === 'strip_across') ? 'Customary bars for a small house on ground that carries well; across the wall the edge passes as unreinforced concrete in the calculation, a strip with bars across it needs them; along the wall the edge and the strips are calculated with their bars. The engineer decides the reinforcement.' : 'Customary bars for a small house on ground that carries well; across the wall the strips and the edge pass as unreinforced concrete in the calculation, along the wall they are calculated with their bars. The engineer decides the reinforcement.'),
    draw: (g) => {
      const out = [poly(g, crawl ? grow(O, 105) : O, `fill="${crawl ? '#d9d9d3' : '#d9d9d3'}" stroke="#222" stroke-width="1.2"`), poly(g, grow(O, crawl ? -395 : -w), `fill="${crawl ? '#fff' : '#eeeeea'}" stroke="#888" stroke-width="0.7" stroke-dasharray="5 3"`)];
      for (const x of S.strips ? [...S.strips, ...(S.runs ?? [])] : S.inner ?? []) {
        const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), u = [(x.b[0] - x.a[0]) / l, (x.b[1] - x.a[1]) / l], at = (a, v) => [x.a[0] + u[0] * a - u[1] * v, x.a[1] + u[1] * a + u[0] * v], h = x.width / 2, r = rows.find((q) => (x.run ? q.kind === 'run' : q.kind === 'strip' && q.wall === (x.wall ?? x.name))), n = r?.low ?? r?.n ?? 2;
        out.push(poly(g, [at(0, -h), at(l, -h), at(l, h), at(0, h)], 'fill="#d9d9d3" stroke="#888" stroke-width="0.7" stroke-dasharray="5 3"'));
        for (let i = 0; i < n; i++) { const v = -h + 60 + ((x.width - 120) * i) / (n - 1), [p, q] = [g.P(at(40, v)), g.P(at(l - 40, v))]; out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#b3261e" stroke-width="1"/>`); }
        const X = rows.find((q) => q.kind === 'strip_across' && q.wall === x.wall);
        if (X) { for (let i = 0; i < X.n; i++) { const a = 40 + ((l - 80) * i) / (X.n - 1), [p, q] = [g.P(at(a, 40 - h)), g.P(at(a, h - 40))]; out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#b3261e" stroke-width="0.7"/>`); } out.push(tag(g, at(l * 0.65, 0), X.mark)); }
        out.push(tag(g, at(l * 0.35, 0), r?.mark));
      }
      // the bars at the top across the edge where the heavy posts stand
      const Y = rows.find((q) => q.kind === 'edge_top');
      if (Y) for (const x of S.across.at.filter((q) => q.bars)) {
        const [p, q] = x.bars, l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.ceil(l / Y.cc)), at = (i, d) => [p[0] + ((q[0] - p[0]) * i) / k + x.v[0] * d, p[1] + ((q[1] - p[1]) * i) / k + x.v[1] * d];
        for (let i = 0; i <= k; i++) { const [m, n] = [g.P(at(i, B.cover_mm)), g.P(at(i, S.across.length))]; out.push(`<line x1="${m[0]}" y1="${m[1]}" x2="${n[0]}" y2="${n[1]}" stroke="#1f5fbf" stroke-width="0.8"/>`); }
        out.push(tag(g, at(k / 2, S.across.length * 0.7), Y.mark));
      }
      const padRows = rows.filter((r) => r.kind === 'pad');
      (S.pads ?? []).forEach((x, i) => {
        const k = x.size / 2, [X, Y] = x.at, n = (padRows[i]?.n ?? 4) / 2;
        out.push(poly(g, [[X - k, Y - k], [X + k, Y - k], [X + k, Y + k], [X - k, Y + k]], `fill="${x.holdDown ? 'none' : '#d9d9d3'}" stroke="#888" stroke-width="0.7" stroke-dasharray="5 3"`));
        if (x.holdDown) return;                       // only the anchor and the mesh over it, no bars of its own
        for (let j = 0; j < n; j++) { const v = -k + 60 + ((x.size - 120) * j) / (n - 1); for (const [a, b] of [[[X - k + 40, Y + v], [X + k - 40, Y + v]], [[X + v, Y - k + 40], [X + v, Y + k - 40]]]) { const [p, q] = [g.P(a), g.P(b)]; out.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#b3261e" stroke-width="0.8"/>`); } }
        out.push(tag(g, [X, Y], padRows[i]?.mark));
      });
      for (const x of S.wider ?? []) out.push(poly(g, x.poly, 'fill="#d9d9d3" stroke="#222" stroke-width="1.2"'));
      const shift = crawl ? 105 : 0, inner = crawl ? 395 : w;
      for (const d of crawl ? [shift - c, (105 - 395) / 2, -(inner - c)] : [-c, -(inner - c)]) out.push(poly(g, grow(O, d), 'fill="none" stroke="#b3261e" stroke-width="1.4"'));
      // the corner bars on the outer and the inner line
      const n = O.length;
      for (const d of [shift - c - 25, -(inner - c) + 25]) grow(O, d).forEach((p, i, Q) => { const leg = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * 750) / l, p[1] + ((q[1] - p[1]) * 750) / l]; }; out.push(`<polyline points="${[leg(Q[(i + n - 1) % n]), p, leg(Q[(i + 1) % n])].map((q) => g.P(q).join(',')).join(' ')}" fill="none" stroke="#222" stroke-width="2.4"/>`); });
      const e = [(O[0][0] + O[1][0]) / 2, (O[0][1] + O[1][1]) / 2]; out.push(tag(g, e, 'A'), tag(g, O[2 % n], 'B'));
      return out;
    } });
}
const tag = (g, p, text) => { const [x, y] = g.P(p); return text ? `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="#b3261e"/><text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="bold">${text}</text>` : ''; };
