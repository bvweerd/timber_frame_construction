// What the walls of the ground storey bring to the floor over a crawl space and to what carries it (crawl.js): every load at
// its place (loadpath.js), the glulam beams as beams over their piers with those loads, the strip footing around the
// house where a post or a header comes down, with the cast block and the wider footing under it.
import { overSupports } from '../../structure/elastic.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { GROUND, groundChecks } from './piers.js';
import { wallFoot } from './slabbeams.js';

/** The design value (kN or kN/m) of G and Q. @param {any} h */
export const design = (h, x) => { const S = h.rules.structure; return S.safety.gamma_d[h.loads.safetyClass] * Math.max(1.35 * x.G, 1.2 * x.G + 1.5 * x.Q); };

/** The foot of wall w (slabbeams.js wallFoot) in the frame of the crawl space: along k (0: a, across the joists; 1: c, along them). */
export function footIn(h, F, w, k = 0) {
  const f = wallFoot(h, w), at = (u) => F.ac([w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u])[k];
  return { points: f.points.map((p) => ({ ...p, u: at(p.u) })), segs: f.segs.map((s) => ({ ...s, u0: Math.min(at(s.u0), at(s.u1)), u1: Math.max(at(s.u0), at(s.u1)) })) };
}

/**
 * The groups of studs that bring a load down on one spot, along wall w: the pack under a post, the king and jack studs on
 * each side of an opening; what lands on one stud between them as a group of one.
 * @returns {{ u0: number, u1: number, G: number, Q: number, N: number, what: string, single?: boolean }[]}
 */
export function studGroups(h, w) {
  const f = wallFoot(h, w), ts = Number((refOf(w)?.stud ?? '45x95').split('x')[0]), out = [];
  const add = (x) => { const o = out.find((y) => x.u0 < y.u1 - 1 && x.u1 > y.u0 + 1); if (!o) out.push(x); else Object.assign(o, { u0: Math.min(o.u0, x.u0), u1: Math.max(o.u1, x.u1), what: `${o.what}, ${x.what}` }); };
  for (const o of (h.openings?.get(w.id) ?? []).filter((x) => x.header?.result)) for (const [a, c, side] of [[o.u0 - o.k, o.u0, 'start'], [o.u1, o.u1 + o.k, 'end']]) add({ u0: a, u1: c, G: 0, Q: 0, what: `the studs beside opening ${o.id} (${side})` });
  for (const p of (w.posts ?? []).filter((x) => !x.header)) add({ u0: p.u - p.half, u1: p.u + p.half, G: 0, Q: 0, what: p.wall.replace(/ on wall \S+/, '') });
  for (const p of f.points) {
    let o = out.find((x) => p.u > x.u0 - 1 && p.u < x.u1 + 1);
    if (!o) out.push(o = { u0: p.u - ts / 2, u1: p.u + ts / 2, G: 0, Q: 0, what: 'a stud', single: true });
    o.G += p.G; o.Q += p.Q;
  }
  return out.map((x) => ({ ...x, N: design(h, x) })).sort((p, q) => p.u0 - q.u0);
}

/** The feet of several walls on one line, together. */
export const together = (list) => ({ points: list.flatMap((f) => f.points), segs: list.flatMap((f) => f.segs) });

/**
 * A floor beam over its piers with the floor on it (q, kN/m, design) and the foot of the walls on it.
 * @param {any} h @param {{ a0: number, a1: number, at: number[], q: number, foot: any, near?: number }} o at: the piers between its ends;
 *   near: a load this close to the middle of a pier goes straight into it and counts for no shear (EN 1995-1-1 6.1.7 (3))
 * @returns {{ M: number, V: number, R: number[], ends: number[] }} kNm, kN; R of the piers, ends: of its two ends (0: on a pier)
 */
export function beamOverPiers(h, { a0, a1, at, q, foot, near = 0 }) {
  const L = a1 - a0, on = (u) => Math.max(0, Math.min(L, u - a0)), first = at[0] - a0 > 200, last = a1 - (at.at(-1) ?? a0) > 200 || !at.length;
  const all = [...(first || !at.length ? [0] : []), ...at.map(on), ...(last ? [L] : [])];
  const points = (foot?.points ?? []).filter((p) => p.u > a0 - 60 && p.u < a1 + 60).map((p) => ({ u: on(p.u), P: design(h, p) })), segs = [{ u0: 0, u1: L, q }, ...(foot?.segs ?? []).filter((s) => s.u1 > a0 && s.u0 < a1).map((s) => ({ u0: on(s.u0), u1: on(s.u1), q: design(h, s) }))];
  const r = overSupports({ L, at: all, points, segs }), far = points.filter((p) => all.every((x) => Math.abs(x - p.u) >= near));
  return { M: r.M, V: far.length < points.length ? overSupports({ L, at: all, points: far, segs }).V : r.V, R: at.map((u) => r.R[all.indexOf(on(u))]), ends: [first || !at.length ? r.R[0] : 0, last ? r.R.at(-1) : 0] };
}

/** The pieces of the stepped footing under wall w from u0 to u1, with their level. @param {any[]} steps slope.js allSteps @returns {{ u0: number, u1: number, zF: number }[]} */
export function piecesOn(steps, w, u0, u1) {
  const at = (/** @type {number[]} */ p) => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1], off = (/** @type {number[]} */ p) => Math.abs((p[0] - w.a[0]) * w.u[1] - (p[1] - w.a[1]) * w.u[0]);
  return steps.filter((e) => off(e.a) < 60 && off(e.b) < 60).flatMap((e) => { const a = at(e.a), k = at(e.b) > a ? 1 : -1; return e.pieces.map((/** @type {any} */ p) => ({ u0: Math.max(u0, Math.min(a + k * p.u0, a + k * p.u1)), u1: Math.min(u1, Math.max(a + k * p.u0, a + k * p.u1)), zF: p.zF })); }).filter((p) => p.u1 - p.u0 > 1);
}

/** The largest load (kN/m) of a foot on a stretch m wide along the wall, and its middle. */
export function heaviestStretch(h, w, m) {
  const f = wallFoot(h, w), at = [w.len / 2, ...f.points.map((p) => p.u), ...f.points.flatMap((p) => [p.u - m / 2, p.u + m / 2])].map((u) => Math.max(m / 2, Math.min(w.len - m / 2, u))), out = [];
  for (const u of new Set(at)) {
    const p0 = u - m / 2, p1 = u + m / 2, x = { u, G: 0, Q: 0 };
    for (const p of f.points) if (p.u >= Math.min(p0, u) - 1 && p.u <= p1 + 1) { x.G += (p.G * 1000) / m; x.Q += (p.Q * 1000) / m; }
    for (const s of f.segs) { const l = Math.max(0, Math.min(p1, s.u1) - Math.max(p0, s.u0)); x.G += (s.G * l) / m; x.Q += (s.Q * l) / m; }
    out.push(x);
  }
  return out;
}

/**
 * The strip footing under the foundation wall and the wall itself under what comes down on them: a load spreads at 45° through the
 * wall. Where a post or a header is too much for the blocks a cast block lies in the top course; where it is too much for the
 * strip it is wider and thicker there (the pads of the piers).
 * @param {any} h @param {{ half: number, wallHeight: number, tallest?: number, reactions: any[], F: any, zS: number, steps: any[], floorG: number }} o
 *   wallHeight: the lowest of a wall that steps down with the ground (it spreads the least), tallest: its highest (it weighs the most),
 *   steps: the pieces of the footing with their level (slope.js allSteps), half: the floor on the wall (m), reactions: of packs of joists on it (crawlwalls.js), floorG: dead load of the floor with its joists
 */
export function footing(h, { half, wallHeight, tallest = wallHeight, reactions, F, zS, steps, floorG }) {
  const { b, rules } = h, S = rules.structure, C = rules.framing.house.crawl, D = S.foundation, I = S.imposed.floor, [B, t] = C.footing, W = C.block.width, MM = D.block_masonry, fd = MM.f_k / MM.gamma_M, sill = Number(C.sill.split('x')[1]);
  const base = { G: floorG * half + D.block_wall_kn_m2 * tallest + (D.concrete_kn_m3 * B * t) / 1e6, Q: (I.q + I.partitions) * half }, spread = 2 * wallHeight * 1000, wide = [], casts = [];
  let worst = null, stone = null;
  for (const w of h.walls.filter((x) => x.exterior)) {
    // the masonry right under the sill, and one course lower where a cast block spreads it
    for (const g of studGroups(h, w)) {
      const L = Math.min(w.len, g.u1 - g.u0 + 2 * 45), line = design(h, base) / W, bare = (g.N * 1000) / (L * sill) + line; if (g.N < 0.5) continue;
      const cast = bare > fd, l = Math.ceil((g.u1 - g.u0) / C.block.length) * C.block.length, s = cast ? (g.N * 1000) / (l * W) + line : bare;
      if (cast) { const u = Math.max(l / 2, Math.min(w.len - l / 2, (g.u0 + g.u1) / 2)); casts.push({ w, u0: u - l / 2, u1: u + l / 2 }); }
      if (!stone || s > stone.s) stone = { s, cast, g, w };
    }
    // the end of a pack of joists under a wall comes down on the same strip
    const more = reactions.filter((r) => Math.abs(F.ac(w.a)[1] - r.c) < 60 && Math.abs(F.ac(w.b)[1] - r.c) < 60).map((r) => { const m = spread + r.width; return { G: (r.G * 1000) / m, Q: (r.Q * 1000) / m }; });
    const add = more.reduce((x, y) => (design(h, y) > design(h, x) ? y : x), { G: 0, Q: 0 });
    let local = null;
    for (const x of heaviestStretch(h, w, Math.min(w.len, spread))) {
      const G = x.G + base.G + add.G, Q = x.Q + base.Q + add.Q, q = design(h, { G, Q }), checks = groundChecks(h, q / (B / 1000), (B - W) / 2, t, B), u = Math.max(...checks.map((y) => y.u));
      if (u <= 1) { if (!worst || q > worst.q) worst = { w, G, Q, q, checks }; continue; }
      (local ??= []).push({ w, G, Q, q, u: x.u });
    }
    // stretches that meet are one, as wide as the heaviest of them asks
    const runs = (local ?? []).sort((p, q) => p.u - q.u).reduce((/** @type {any[]} */ o, x) => { const l = o.at(-1), m = Math.min(w.len, spread) / 2; if (l && x.u - m <= l.u1) { l.u1 = x.u + m; if (x.q > l.q) Object.assign(l, x); } else o.push({ ...x, u0: x.u - m, u1: x.u + m }); return o; }, []);
    for (const x of runs) {
      let r = null; for (const T of C.pier_pad_thickness_mm.filter((y) => y >= t)) for (const X of C.pier_pads_mm.filter((y) => y > B)) { if (r?.ok) break; const own = design(h, { G: (D.concrete_kn_m3 * (X * T - B * t)) / 1e6, Q: 0 }), checks = groundChecks(h, (x.q + own) / (X / 1000), (X - W) / 2, T, X); r = { B: X, t: T, checks, ok: checks.every((y) => y.u <= 1) }; }
      wide.push({ ...x, ...r, u: (x.u0 + x.u1) / 2, L: x.u1 - x.u0 });
    }
  }
  if (worst) b.strengthResult('foundation', 'Crawl space: strip footing under the foundation wall', { B, checks: worst.checks, ok: true }, `${B} × ${t} mm, wall ${worst.w.id} ${worst.G.toFixed(1)} + ${worst.Q.toFixed(1)} kN/m (G + Q)`, GROUND);
  if (stone) b.strengthResult('foundation', 'Crawl space: the foundation wall under the studs of the walls', { B: W, ok: stone.s <= fd, checks: [{ check: 'block wall in compression', ref: 'SS-EN 1996-1-1 6.1.2 (f_k of the block maker)', value: stone.s, limit: fd, u: stone.s / fd, unit: 'N/mm²' }] }, `blocks ${W}, wall ${stone.w.id}, ${stone.g.N.toFixed(1)} kN (design) of ${stone.g.what}${stone.cast ? ', a cast block in the top course' : ''}`, GROUND);
  const quad = (w, u0, u1, v0, v1, z) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [w.a[0] + w.u[0] * u + w.v[0] * v, w.a[1] + w.u[1] * u + w.v[1] * v, z]);
  for (const x of wide) {
    const u = x.u;
    b.strengthResult('foundation', `Crawl space: wider footing in wall ${x.w.id} at ${Math.round(u)}`, x, `${x.B} × ${x.t} mm over ${Math.round(x.L)} mm, ${x.G.toFixed(1)} + ${x.Q.toFixed(1)} kN/m (G + Q)`, GROUND);
    for (const p of piecesOn(steps, x.w, u - x.L / 2, u + x.L / 2)) b.shape({ name: 'Strip footing, wider under a post', role: ROLE.footing, poly: quad(x.w, p.u0, p.u1, (W - x.B) / 2, (W + x.B) / 2, p.zF - x.t), n: [0, 0, 1], axis: [x.w.u[0], x.w.u[1], 0], t: x.t, colour: '#bdbdbd', layer: 'floor' });
    b.quantity('concrete_c25', ((x.B * x.t - B * t) * x.L) / 1e9, `the strip footing ${x.B} × ${x.t} under a post in wall ${x.w.id}`);
  }
  // cast blocks that touch are one
  const joined = casts.sort((p, q) => p.w.id.localeCompare(q.w.id) || p.u0 - q.u0).reduce((/** @type {any[]} */ o, x) => { const l = o.at(-1); if (l && l.w === x.w && x.u0 <= l.u1) l.u1 = Math.max(l.u1, x.u1); else o.push({ ...x }); return o; }, []), course = C.block.height + 10;
  for (const x of joined) b.shape({ name: 'Cast block under a post', cast: true, role: ROLE.foundationWall, poly: quad(x.w, x.u0, x.u1, -1, W + 1, zS - course), n: [0, 0, 1], axis: [x.w.u[0], x.w.u[1], 0], t: course, colour: '#bdbdbd', layer: 'floor' });
  const run = joined.reduce((s, x) => s + x.u1 - x.u0, 0);
  if (run) { b.quantity('lightweight_block_290', -(run * course) / 1e6, 'less the cast blocks'); b.quantity('concrete_c25', (run * course * W) / 1e9, `cast blocks in the top course of the foundation wall under posts and headers, ${(run / 1000).toFixed(1)} m`); }
  return { load: Math.max(worst?.q ?? 0, ...wide.map((x) => x.q)), wide: wide.map((x) => { const u = x.u, p = quad(x.w, u - x.L / 2, u + x.L / 2, (W - x.B) / 2, (W + x.B) / 2, 0).map((y) => y.slice(0, 2)); return { wall: x.w.id, width: x.B, t: x.t, poly: p }; }) };
}

/**
 * The ends of a floor beam in the pockets of the foundation wall, inside the sill: the beam across its grain and the blocks under
 * it; where the blocks are too soft a cast block under the pocket spreads it (as under a post, footing).
 * @param {any} h @param {any} F crawl frame @param {{ c: number, beam: any, ends: number[], at: any[], zU: number, wall?: any }} o ends: kN design, at: [a, 1 | -1 into the house] of each end in a pocket, else null
 */
export function pockets(h, F, { c, beam, ends, at, zU, wall }) {
  const { b, rules } = h, S = rules.structure, C = rules.framing.house.crawl, T = S.timber, W = C.block.width, l = W - Number(C.sill.split('x')[1]), MM = S.foundation.block_masonry, fd = MM.f_k / MM.gamma_M;
  const m = T[beam.cls], fc = (T.k_c_90.discrete.glulam * T.kmod[h.loads.serviceClass][S.imposed.floor.duration] * m.f_c_90_k) / m.gamma_M, i = ends.reduce((k, R, j) => (at[j] && R > (at[k] ? ends[k] : -1) ? j : k), 0), N = ends[i] * 1000;
  if (!at[i] || N < 1) return;
  const bare = N / (beam.width * l), wood = N / (beam.width * (l + T.bearing_extra_mm)), L = C.block.length, course = C.block.height + 10, cast = (R) => (R * 1000) / (beam.width * l) > fd, s = cast(ends[i]) ? N / (L * W) : bare;
  b.strengthResult('foundation', `Crawl space: ends of the floor beam${wall ? ` under wall ${wall.id}` : ''} at ${Math.round(c)} in the foundation wall`, { B: l, ok: wood <= fc && s <= fd, checks: [
    { check: 'glulam beam across its grain in the pocket', ref: 'EN 1995-1-1 6.1.5', value: wood, limit: fc, u: wood / fc, unit: 'N/mm²' },
    { check: 'block wall in compression', ref: 'SS-EN 1996-1-1 6.1.2 (f_k of the block maker)', value: s, limit: fd, u: s / fd, unit: 'N/mm²' }] },
    `${ends[i].toFixed(1)} kN (design) on ${beam.width} × ${l} mm${cast(ends[i]) ? ', a cast block under the pocket' : ''}`, GROUND);
  for (const [j, x] of at.entries()) if (x && cast(ends[j])) {
    const [a, d] = x, q = [[a, c - L / 2], [a + d * W, c - L / 2], [a + d * W, c + L / 2], [a, c + L / 2]].map(([p, r]) => F.xy(p, r, zU - beam.depth - course));
    b.shape({ name: 'Cast block under a beam end', role: ROLE.foundationWall, poly: q, n: [0, 0, 1], axis: F.xy(0, 1, 0), t: course, colour: '#bdbdbd', layer: 'floor' });
    b.quantity('lightweight_block_290', -(L * course) / 1e6, 'less the cast blocks'); b.quantity('concrete_c25', (L * course * W) / 1e9, 'cast blocks under the ends of the floor beams in the foundation wall');
  }
}
