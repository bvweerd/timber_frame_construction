// The posts of the railings (stairs opening, loft hatch, open flights): the horizontal line load on the handrail
// (rules/structure.yaml railing), the spacing at which a post 45 × 95 on the flat carries it, its two bolts through the
// joist, and noggins that keep the joist from twisting. A post stands on the floor side of the joist at the edge: when
// someone leans outwards it bears on the top of the joist and pulls at the lower bolt, inwards at the upper one.
import { ROLE } from '../../core/roles.js';
import { shearOf } from '../../structure/screws.js';
import { result } from './bracing.js';
import { wallPoly } from './stairflight.js';
import { clsOf, weakest } from '../common.js';
import { LOWEST_CLASS } from '../../core/catalog.js';

/** The choice of the user (building.railing): the height, and the infill bought or built on site. @param {any} h */
export function railOf(h) {
  const P = h.rules.framing.railing, o = h.project.building.railing ?? {}, H = Number(o.height ?? P.height_mm);
  if (!P.heights_mm.includes(H) && !h.b.messages.some((m) => m.code === 'railing.height')) h.b.message('error', `Railing: a height of ${o.height} mm is not one of ${P.heights_mm.join(', ')} mm.`, 'railing.height');
  return { height: P.heights_mm.includes(H) ? H : P.height_mm, built: o.infill === 'built' };
}

/** The railing itself on the list: per metre bought, or its handrail, bottom rail and balusters. @param {any} h @param {number} m metres @param {string} note where */
export function railFill(h, m, note) {
  const { b } = h, P = h.rules.framing.railing, { height, built } = railOf(h), I = P.infill;
  if (!built) { b.item('railing_indoor', Math.ceil(m), note); return; }
  b.quantity('railing_rail_45x70', m, `handrail ${note}`);
  b.quantity('railing_timber_45x45', m * (1 + ((height - 45 - 45 - I.under_mm) / (45 + I.gap_mm))), `bottom rail and balusters ${note}, at most ${I.gap_mm} mm between them`);
}

/** The handrail between the posts, and a baluster of a railing built on site. @returns {any[]} rows for result() */
function fillRows(h, s) {
  const S = h.rules.structure, P = h.rules.framing.railing, m = (/** @type {number} */ d) => S.timber[clsOf(h, d)], sc = h.loads.serviceClass, dur = S.railing.duration, k = S.timber.kmod[sc][dur], { height, built } = railOf(h);
  const q = S.railing.line * S.combination.q * S.safety.gamma_d[h.loads.safetyClass], fm = (d) => { const x = m(d); return (k * Math.min(x.kh_max, (x.kh_ref / d) ** x.kh_exp) * x.f_m_k) / x.gamma_M; };
  const row = (check, ref, value, limit, unit) => ({ check, ref, value: r2(value), limit: r2(limit), u: value / limit, unit }), d = built ? 70 : 45, f = S.fasteners.structural_screw_6;
  return [
    row(`bending of the handrail between the posts (45 × ${d}${built ? '' : ' at least'})`, 'EN 1995-1-1 6.1.6', (((q * s * s) / 8) / 1000) * 1000 / ((45 * d * d) / 6), fm(d), 'N/mm²'),
    row('two screws 6 mm from the handrail into each post', 'EN 1995-1-1 8.7.1', (q * s) / 1000, 2 * shearOf(S, { cls: weakest(S, [clsOf(h, d), h.b.cat.calcClass(P.post)]), d: f.d, fu: f.fu, t1: 45, t2: f.L - 45, serviceClass: sc, duration: dur, end: true }), 'kN'),
    // no value for one baluster in the rules: the load of 1 m of handrail in its middle (an assumption)
    ...(built ? [row('bending of a baluster 45 × 45, the load of 1 m in its middle (assumption)', 'EN 1995-1-1 6.1.6', (q * 1000 * (height - 90 - P.infill.under_mm)) / 4 / (45 ** 3 / 6), fm(45), 'N/mm²')] : []),
  ];
}

export const TIMBER = '#d9b36c';
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * A post on the side of a joist or stringer. Moments about where the post bears on the joist, `rest` from its edge.
 * @param {any} S rules.structure @param {any} P rules.framing.railing
 * @param {{ cls: { post: string, joist: string }, s: number, depth: number, over: number, gd: number, serviceClass: number, sheet?: any }} o
 *   s the spacing of the posts · depth of the joist · over: the handrail above the top of the joist · sheet: the
 *   screws (P.sheet_screw) of a floor sheet that holds the top of the joist
 */
export function postCheck(S, P, { cls, s, depth, over, gd, serviceClass, sheet }) {
  // the washers lie on the post and on the joist: the weaker of the two
  const m = S.timber[cls.post], on = S.timber[weakest(S, [cls.post, cls.joist])], k = S.timber.kmod[serviceClass][S.railing.duration], [t, w] = P.post.split('x').map(Number), B = P.bolt;
  const F = (S.railing.line * S.combination.q * gd * s) / 1000, a = depth - B.edge_mm - B.rest_mm;
  if (a < 40) return { ok: false, u: Infinity, a, rows: [] };
  const out = (F * (over + B.rest_mm)) / a, inn = (F * (over + depth - B.rest_mm)) / a, T = Math.max(out, inn);
  const washer = ((Math.PI / 4) * (B.washer_mm ** 2 - (B.d + 1) ** 2) * 3 * k * on.f_c_90_k) / on.gamma_M / 1000;
  const M = F * (over + B.edge_mm), W = ((w - B.d - 1) * t * t) / 6, kh = Math.min(m.kh_max, (m.kh_ref / t) ** m.kh_exp), fm = (k * kh * m.f_m_k) / m.gamma_M;
  const row = (check, ref, value, limit, unit) => ({ check, ref, value: r2(value), limit: r2(limit), u: value / limit, unit });
  const rows = [row('bending of the post at the upper bolt', 'EN 1995-1-1 6.1.6', (M * 1000) / W, fm, 'N/mm²'), row('pull on a bolt: the washer on the wood', 'EN 1995-1-1 8.5.2 (2)', T, washer, 'kN')];
  if (sheet) {
    const c = sheet, one = shearOf(S, { cls: cls.joist, d: c.d_ef, fu: c.fu, t1: c.t1, t2: c.L - c.t1, serviceClass, duration: S.railing.duration });
    rows.push(row(`${c.what ?? 'the floor sheet'} holds the top of the joist: screws c/c ${c.spacing_mm}`, 'EN 1995-1-1 8.3.1', out + F, (one * s) / c.spacing_mm, 'kN'));
  }
  const u = Math.max(...rows.map((x) => x.u));
  return { ok: u <= 1, u, a, rows, F, T };
}

/** The widest spacing of the rules that passes, else the closest one with its result. */
function spacingOf(h, o) {
  const S = h.rules.structure, P = h.rules.framing.railing, base = { ...o, cls: { post: h.b.cat.calcClass(P.post), joist: o.cls }, gd: S.safety.gamma_d[h.loads.safetyClass], serviceClass: h.loads.serviceClass };
  const all = P.spacings_mm.map((s) => {
    const c = postCheck(S, P, { s, ...base }), rows = c.rows.length ? [...c.rows, ...fillRows(h, s)] : [];
    return { ...c, s, rows, ok: c.ok && rows.every((x) => x.u <= 1) };
  });
  return all.find((x) => x.ok) ?? all.at(-1);
}

/** Bolts and posts on the list, and the check. */
function count(h, where, pick, n, { depth, plies, length }) {
  const { b } = h, P = h.rules.framing.railing, grip = Number(P.post.split('x')[0]) + plies + P.bolt.nut_mm, L = P.bolt.lengths_mm.find((x) => x >= grip);
  if (!L) b.message('error', `Railing, ${where}: no bolt M${P.bolt.d} on the list is long enough for ${Math.round(grip)} mm.`, 'material.bolt');
  else b.item(`railing_bolt_${L}`, 2 * n, `posts of the railings through the joist, trimmer or stringer, two in each`);
  b.quantity('railing_post_45x95', (n * length) / 1000, 'posts of the railings, bolted to the side of the joist or stringer');
  if (!pick.rows.length) { b.message('error', `Railing, ${where}: the ${Math.round(depth)} mm of the joist leaves no room for two bolts one above the other; the engineer decides on the fixing.`, 'strength.railing'); return; }
  result(b, 'joint', `Railing posts, ${where}`, `${P.post.replace('x', ' × ')} ${b.cat.calcClass(P.post)} c/c ${pick.s}, 2 bolts M${P.bolt.d} each, ${h.rules.structure.railing.line} kN/m on the handrail`, pick.rows, 'a deeper joist, or another fixing by the engineer.', 'strength.railing');
}

/** The spacing of the posts of a side of the stairs. @param {any} h @param {{ cls: string, depth: number, hold?: number, deck?: number, sheet?: any }} s hold: the depth of the rim that takes the bolts, where the post runs on over it */
export const postSpacing = (h, s) => spacingOf(h, { cls: s.cls, depth: s.hold ?? s.depth, over: railOf(h).height + (s.deck ?? 0), sheet: s.sheet }).s;

/** The posts of open flights, on the side of the stringer. @param {any} h @param {number} n the posts, as drawn (stairrail.js) @param {{ depth: number, width: number, cls: string, wall?: boolean }} str wall: cut stringers on a stud wall, the lower bolt in its studs */
export function flightPosts(h, n, str) {
  if (!n || !(str.depth > 0)) return;
  const over = railOf(h).height, pick = spacingOf(h, { cls: str.cls, depth: str.depth, over });
  count(h, str.wall ? 'flight of the stairs, down to the studs of its wall' : 'flight of the stairs', pick, n, { depth: str.depth, plies: str.width, length: over + str.depth });
}

/**
 * The posts of the open sides of a landing, outside its rims. @param {any} h @param {number} n the posts, as drawn (stairrail.js)
 * @param {{ depth: number, rim: number, cls: string, deck: number, screw: any }} o screw: of the deck in the rims
 */
export function landingPosts(h, n, { depth, rim, cls, deck, screw }) {
  if (!n) return;
  const over = railOf(h).height + deck, pick = spacingOf(h, { cls, depth, over, sheet: screw });
  count(h, 'landing of the stairs', pick, n, { depth, plies: rim, length: over + depth });
}

/**
 * Railings along edges of a floor: posts, rails, noggins and the check. The joists must be there already.
 * @param {any} h @param {string} where in words @param {number} zF top of the floor
 * @param {{ p: number[], q: number[], n: number[] }[]} runs p–q along the edge (x, y); n square to it, over the floor
 * @returns {{ lines: number[][][], detail: any }} the middle lines of the railings, and one post for the detail
 */
export function edgeRailing(h, where, zF, runs) {
  const { b } = h, P = h.rules.framing.railing, height = railOf(h).height, [t, w] = P.post.split('x').map(Number), board = P.sheet_screw.t1, zT = zF - board, half = w / 2;
  const at = (r, u, d) => [0, 1].map((i) => r.p[i] + r.e[i] * u + r.n[i] * d), frames = runs.map((r) => { const l = Math.hypot(r.q[0] - r.p[0], r.q[1] - r.p[1]); return { ...r, l, e: [(r.q[0] - r.p[0]) / l, (r.q[1] - r.p[1]) / l] }; }).filter((r) => r.l > 150);
  // the joists as boxes, in the level of the floor frame, with their strength class (a chord of a factory truss: that of its depth)
  const chords = b.shapes.filter((d) => d.role === ROLE.trussBottomChord || d.role === ROLE.joist);
  const boxes = [...b.parts, ...chords].map((d) => { const V = [...d.bottom, ...d.top], k = [0, 1, 2].map((i) => V.map((q) => q[i])); return { lo: k.map((x) => Math.min(...x)), hi: k.map((x) => Math.max(...x)), wide: d.role === ROLE.floorBeam || d.role === ROLE.headerJoist, cls: b.cat.calcClass(d.section ?? `45x${Math.round(Math.max(...k[2]) - Math.min(...k[2]))}`, d.groups ?? undefined) }; }).filter((q) => q.lo[2] < zT - 40 && q.hi[2] > zT - 90);
  const hits = (r, u0, u1, d0, d1, z0 = zT - 90, z1 = zT) => { const [p, q] = [at(r, u0, d0), at(r, u1, d1)], lo = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), z0], hi = [Math.max(p[0], q[0]), Math.max(p[1], q[1]), z1]; return boxes.filter((x) => [0, 1, 2].every((i) => x.lo[i] < hi[i] - 1 && x.hi[i] > lo[i] + 1)); };
  // the joist along the edge: its plies from the edge on, narrower than they are long there; the next one behind it
  const span = (r, x) => { const k = [x.lo, x.hi].map((c) => [0, 1].reduce((s, i) => s + (c[i] - r.p[i]) * r.n[i], 0)), v = [x.lo, x.hi].map((c) => [0, 1].reduce((s, i) => s + (c[i] - r.p[i]) * r.e[i], 0)); return { d: [Math.min(...k), Math.max(...k)], u: [Math.min(...v), Math.max(...v)], x }; };
  const along = (r, u) => hits(r, u - 2, u + 2, -60, 1300).map((x) => span(r, x)).filter((x) => (x.x.wide || x.d[1] - x.d[0] < 60) && Math.abs(x.x.hi[2] - zT) < 5 && x.u[1] - x.u[0] > 200).sort((p, q) => p.d[0] - q.d[0]);
  const edge = (r, u) => { const l = along(r, u); if (!l.length || l[0].d[0] > 120) return null; let k = 1, d1 = l[0].d[1]; while (l[k] && l[k].d[0] < d1 + 2) d1 = Math.max(d1, l[k++].d[1]); return { d0: l[0].d[0], d1, depth: zT - l[0].x.lo[2], cls: l[0].x.cls, next: l[k]?.d[0] ?? null }; };
  const probe = frames.map((r) => [0.5, 0.3, 0.7, 0.1, 0.9].map((f) => edge(r, r.l * f)).find(Boolean) ?? null);
  const found = probe.filter((x) => x != null);
  if (!found.length) { b.message('error', `Railing, ${where}: no joist along the edge to bolt the posts to.`, 'strength.railing'); return { lines: [], detail: null }; }
  const depth = Math.min(...found.map((x) => x.depth)), plies = Math.max(...found.map((x) => x.d1 - x.d0)), pick = spacingOf(h, { cls: weakest(h.rules.structure, found.map((x) => x.cls)), depth, over: height + board, sheet: P.sheet_screw });
  const shape = (r, u0, u1, d0, d1, z0, z1, what = 'post') => { const q = [[u0, d0], [u1, d0], [u1, d1], [u0, d1]].map(([u, d]) => [...at(r, u, d), z0]); b.shape({ name: `Railing: ${what}`, role: ROLE.railing, poly: q, n: [0, 0, 1], axis: [r.e[0], r.e[1], 0], t: z1 - z0, colour: TIMBER, layer: 'other' }); };
  const lines = []; let posts = 0, detail = null;
  for (const [i, r] of frames.entries()) {
    const J = probe[i]; if (!J) { b.message('warning', `Railing, ${where}: no joist along ${Math.round(r.l)} mm of the edge to bolt its posts to; put one there.`, 'strength.railing'); continue; }
    const mid = J.d1 + t / 2, n = Math.max(1, Math.ceil((r.l - w) / pick.s - 0.01)), step = (r.l - w) / n;
    lines.push([at(r, 0, mid), at(r, r.l, mid)]);
    // nothing to climb on: a bottom rail, balusters and the handrail (BFS 2024:9 2 kap. 11 §)
    const lowest = zF + P.infill.under_mm, set = [];
    shape(r, 0, r.l, mid - 35, mid + 35, zF + height - 45, zF + height, 'handrail');
    for (let k = 0; k <= n; k++) {
      // clear of a tail joist or noggin that meets the joist there: beside it
      const u0 = half + k * step, u = [0, 30, -30, 60, -60, 90, -90, 120, -120].map((x) => u0 + x).find((x) => x >= half - 1 && x <= r.l - half + 1 && !hits(r, x - half, x + half, J.d1 + 1, J.d1 + t, zT - J.depth + 5).length) ?? u0;
      posts++;
      shape(r, u - half, u + half, J.d1, J.d1 + t, zT - J.depth, zF + height - 45);
      set.push([u - half, u + half]);
      // the noggin beside it to the next joist, where that runs along: it carries the twist away
      const E = edge(r, u);
      if (E && (!detail || r.l > detail.l)) detail = { l: r.l, at: at(r, u, 0), e: r.e, n: r.n, d0: E.d0, d1: E.d1, next: E.next, depth: J.depth, cls: b.cat.calcClass(P.post), zT, zF, height, s: pick.s, where, T: pick.T, F: pick.F };
      if (!E || E.next == null || E.next - E.d1 < 80 || E.depth < J.depth - 1) continue;
      const v = [u + half, u - half - 45].find((x) => x > 0 && x + 45 < r.l && !hits(r, x, x + 45, E.d1 + 1, E.next - 1, zT - J.depth + 1).length);
      if (v == null) continue;
      const [p, q] = [at(r, v, E.d1), at(r, v + 45, E.next)], xy = (g) => p.map((c, j) => g(c, q[j])), m = zT - J.depth / 2;
      b.box({ name: 'Noggin at a railing post', section: `45x${Math.round(J.depth)}`, role: ROLE.hatchNoggin, groups: ['structural'], min: [...xy(Math.min), zT - J.depth], max: [...xy(Math.max), zT], origin: 'rule:railing', element: `railing/${where.replace(/\W+/g, '-')}/${i}/${k}`, note: 'keeps the joist from twisting under the load on the railing' });
      boxes.push({ lo: [...xy(Math.min), zT - J.depth], hi: [...xy(Math.max), zT], wide: false, cls: LOWEST_CLASS });
      // from both ends, past each other in a short noggin
      const ply = E.d1 - E.d0, len = E.next - E.d1, grip = Math.min(300, len - 4), pen = Math.min(80, grip);
      for (const z of [m - J.depth / 4, m + J.depth / 4]) {
        b.screw({ pos: [...at(r, v + 22.5, E.d0), z], dir: [r.n[0], r.n[1], 0], through: ply, receive: grip, penetration: pen, type: ply + grip < 160 ? 'structural_screw_6' : 'structural_screw_8', label: 'joist – noggin at a railing post' });
        b.screw({ pos: [...at(r, v + 22.5, E.next + 45), z + 25], dir: [-r.n[0], -r.n[1], 0], through: 45, receive: grip, penetration: pen, type: 'structural_screw_6', label: 'joist – noggin at a railing post' });
      }
    }
    set.sort((p, q) => p[0] - q[0]);
    for (const [k, u1] of [...set.map((x) => x[0]), r.l].entries()) {
      const u0 = k ? set[k - 1][1] : 0, G = u1 - u0;
      if (G < 20) continue;
      shape(r, u0, u1, mid - 22, mid + 22, lowest, lowest + 45, 'bottom rail');
      const c = Math.max(0, Math.ceil((G - P.infill.gap_mm) / (45 + P.infill.gap_mm))), gap = (G - 45 * c) / (c + 1);
      for (let x = 0; x < c; x++) { const v = u0 + gap + x * (45 + gap); shape(r, v, v + 45, mid - 22, mid + 22, lowest + 45, zF + height - 45, 'baluster'); }
    }
  }
  count(h, where, pick, posts, { depth, plies, length: height + board + depth });
  const len = frames.filter((r, i) => probe[i]).reduce((x, r) => x + r.l, 0) / 1000;
  b.item('floor_screw', Math.ceil((len * 1000) / P.sheet_screw.spacing_mm), `the floor sheet along the railing posts, c/c ${P.sheet_screw.spacing_mm}`);
  railFill(h, len, `m ${where === 'stairs opening' ? 'around the stairs opening' : 'beside the loft hatch, open where one steps off the ladder (practice)'}, ${height} high, between the bolted posts (protection against falling, BFS 2024:9 2 kap. 10–11 §§, which name no height)`);
  return { lines, detail };
}

/** The railing round the stairs opening: every edge except where the flight arrives and where a wall of the upper storey stands. */
export function stairsRailing(h, fl, hU) {
  const st = fl.stairs, f = fl.flight, [x0, y0, x1, y1] = st.rect, walls = hU.walls.map(wallPoly);
  const inside = (p, q) => q.every((a, i) => { const c = q[(i + 1) % q.length], s = (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]); return s * area(q) >= 0; });
  const top = f?.top ?? (x1 - x0 >= y1 - y0 ? 'x1' : 'y1'), w = f?.width ?? Infinity, runs = [];
  for (const [id, p, q, n] of /** @type {[string, number[], number[], number[]][]} */ ([['x0', [x0, y0], [x0, y1], [-1, 0]], ['x1', [x1, y0], [x1, y1], [1, 0]], ['y0', [x0, y0], [x1, y0], [0, -1]], ['y1', [x0, y1], [x1, y1], [0, 1]]])) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), e = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    // where the flight comes up: its width along the edge, from the corner of its top end
    const u = f?.o ? [0, w].map((c) => [0, 1].reduce((s, i) => s + (f.o[i] + f.e[i] * f.run + f.v[i] * c - p[i]) * e[i], 0)).sort((a, b) => a - b) : [0, l];
    const free = (x) => !(id === top && x > u[0] - 60 && x < u[1] + 60) && !walls.some((k) => [20, 70, 120].some((d) => inside([p[0] + e[0] * x + n[0] * d, p[1] + e[1] * x + n[1] * d], k)));
    let from = null;
    for (let x = 0; x <= l + 25; x += 25) {
      const ok = x <= l && free(Math.min(l - 1, Math.max(1, x)));
      if (ok && from == null) from = x;
      if (!ok && from != null) { const to = Math.min(l, x - 25); if (to - from > 250) runs.push({ p: p.map((v, i) => v + e[i] * from), q: p.map((v, i) => v + e[i] * to), n }); from = null; }
    }
  }
  if (!runs.length) return;
  h.b.begin('Railing round the stairs opening', 'posts bolted to the floor side of the joists, noggins behind them');
  fl.railing = edgeRailing(h, 'stairs opening', fl.zTop, runs);
  h.b.end();
}
/** Twice the signed area of a polygon. */
const area = (q) => q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0);
