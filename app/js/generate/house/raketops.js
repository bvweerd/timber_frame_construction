// The tops of the interior walls right under a roof (walltops.js does the flat ones): up to the rafters, the collar ties
// or the chords over the sloping ceiling, with the battens and the boards of the ceiling between. A member over the plate
// takes screws straight up through it; between two that run along the wall come noggins, flush with their underside.
import { ROLE } from '../../core/roles.js';
import { plateAnchors } from './connections.js';
import { screw } from './planks.js';
import { farthest, inWall, plateClass, wallForce } from './wallfix.js';
import { inside, norm } from '../../core/geometry.js';
import { minTip } from '../../core/catalog.js';

const T = 45, HALF = 47.5, REACH = 140, E = 17.5;

/** Every timber over the plates by a ray square to the plate: which part it meets and how far off. */
function rays(h, w, A, all, s) {
  const u0 = s.top[0].u0 - 100, u1 = s.top.at(-1).u1 + 100, z0 = Math.min(...s.top.map((x) => x.z0)) - 20, z1 = Math.max(...s.top.map((x) => x.z1)) + 300;
  const near = all.filter((x) => (x.kind === 'timber' || x.kind === 'thing') && !x.d.element?.startsWith(`wall/${w.id}/`)).map((x) => ({ x, q: inWall(w, h.z ?? 0, x) })).filter(({ q }) => q.u1 > u0 && q.u0 < u1 && q.v1 > s.p - 800 && q.v0 < s.q + 800 && q.z1 > z0 && q.z0 < z1);
  const at = (p) => near.find(({ x, q }) => p[0] > q.u0 - 1 && p[0] < q.u1 + 1 && p[1] > q.v0 - 1 && p[1] < q.v1 + 1 && p[2] > q.z0 - 1 && p[2] < q.z1 + 1 && inside(x.d, A.p(...p), 0.3))?.x;
  const hit = (P, u, v) => { for (let d = 1; d < REACH; d += 4) { const x = at(P.up(u, v, d)); if (x) { let e = d; while (e > 0 && at(P.up(u, v, e - 0.5)) === x) e -= 0.5; return { x, d: Math.max(0, e) }; } } return null; };
  return { at, hit };
}

/** The top plates of the wall: [u0, u1], and the point over (u, v) at a distance square to the plate. */
function tops(h, w, s) {
  return s.top.map((x) => {
    const seg = (w.top ?? []).findIndex(([a], i) => i + 1 < w.top.length && w.top[i + 1][0] - a > 1 && (x.u0 + x.u1) / 2 > a && (x.u0 + x.u1) / 2 < w.top[i + 1][0]);
    const [a, za, c, zc] = seg < 0 ? [x.u0, x.z1, x.u1, x.z1] : [...w.top[seg], ...w.top[seg + 1]], L = Math.hypot(c - a, zc - za), t = [(c - a) / L, (zc - za) / L], n = [-t[1], t[0]], z = (u) => za + ((u - a) * t[1]) / t[0];
    return { u0: x.u0, u1: x.u1, t, n, up: (u, v, d) => [u + n[0] * d, v, z(u) + n[1] * d] };
  });
}

/** Screws up into the member that lies over the plate, clear of the studs (slanting past a stud right under it). */
function direct(s, P, R) {
  const m = (s.p + s.q) / 2, out = [], stud = (u) => s.studs.find((y) => y.u1 - y.u0 < 60 && u > y.u0 - 14 && u < y.u1 + 14);
  let run = null;
  for (let u = P.u0 + 40; u <= P.u1 - 40; u += 10) {
    const x = R.hit(P, u, m), good = x && x.x.kind === 'timber' && [[-E, 0], [E, 0], [0, -E], [0, E]].every(([a, b]) => [18, 45].every((d) => R.at(P.up(u + a, m + b, x.d + d)) === x.x));
    if (!good) { run = null; continue; }
    if (run?.x === x.x) { run.us.push(u); continue; }
    run = { x: x.x, d: x.d, us: [u] }; out.push(run);
  }
  return out.flatMap((r) => {
    const cross = r.us.length < 12, mid = (r.us[0] + r.us.at(-1)) / 2, rows = s.q - s.p >= 70 ? [-17, 17] : [0], one = (u, dir, off = 0) => rows.map((dv, row) => ({ u, v: m + dv, row, x: r.x, d: r.d, dir, off }));
    if (!cross) return r.us.filter((u) => !stud(u)).flatMap((u) => one(u, null).slice(0, 1));
    const y = stud(mid);
    if (!y) return one(mid, null);
    // past the stud, slanting into the middle of the member
    const g = T + r.d + 20, k = mid - y.u0 < y.u1 - mid ? -1 : 1, from = k > 0 ? y.u1 + 16 : y.u0 - 16, off = from - mid;
    return Math.abs(off) / g > 0.7 || from < P.u0 + 20 || from > P.u1 - 20 ? [] : one(from, [-off / g, 1], off);
  });
}

/** The screw of a place: where it starts, its direction, where it goes into the member and its length, in the member to its tip; null where none holds. */
function reach(b, R, c) {
  const q = c.P.up(c.u, c.v, -T), way = norm(c.dir ? [c.dir[0], 0, c.dir[1]] : [c.P.n[0], 0, c.P.n[1]]), on = (k) => R.at(q.map((x, i) => x + way[i] * k)) === c.x, d = b.cat.fasteners.screws.structural_screw_6;
  let e = T; while (e < 260 && !on(e)) e++;
  let to = e; while (to < 320 && on(to + 1)) to++;
  const Ls = d.lengths.filter((l) => l >= e + minTip(d.diameter) && l <= to - 3), L = Ls.find((l) => l >= e + 45) ?? Ls.at(-1);
  return L ? { ...c, pos: q, way, e, L } : null;
}

/** Where a noggin fits between the two members beside the wall, flush with their underside. */
function between(s, P, R, u) {
  const m = (s.p + s.q) / 2, side = (d) => { for (let x = 0; x < 750; x += 10) { const y = R.hit(P, u, m + d * x); if (y) { let v = m + d * x; while (Math.abs(v - m) < 760 && R.at(P.up(u, v - d * 0.5, y.d + 20)) === y.x) v -= d * 0.5; return { ...y, v }; } } return null; };
  const a = side(-1), c = side(1);
  if (!a || !c || a.x === c.x || a.x.kind !== 'timber' || c.x.kind !== 'timber' || Math.abs(a.d - c.d) > 6 || c.v - a.v < 120 || c.v - a.v > 1400) return null;
  const d = Math.max(a.d, c.d), p = Math.max(s.p, a.v), q = Math.min(s.q, c.v);
  if (q - p < 2 * E) return null;
  // both members run on over the width of the noggin, and nothing is in its way
  for (const e of [-HALF, HALF]) for (const [y, v] of [[a, a.v - 3], [c, c.v + 3]]) for (const f of [3, 40]) if (R.at(P.up(u + e * P.t[0], v, d + f)) !== y.x) return null;
  for (const e of [-HALF + 2, 0, HALF - 2]) for (let v = a.v + 6; v < c.v - 5; v += 12) for (const f of [3, 22, 42]) if (R.at(P.up(u + e * P.t[0], v, d + f))) return null;
  const mid = (p + q) / 2;
  return { u, P, d, v0: a.v, v1: c.v, m: mid, at: q - p >= 70 ? [mid - 17, mid + 17] : [mid] };
}

/** The top of one wall under the slope: what it is fixed with and what that carries. */
export function rakedTop(h, w, A, all, s) {
  const { b, rules } = h, S = rules.structure, I = rules.framing.fixings.interior_top, dur = S.wind.duration, F = plateAnchors(h, w).each > 0 ? wallForce(h, w, 'top') : 0, R = rays(h, w, A, all, s), Ps = tops(h, w, s), len = Ps.at(-1).u1 - Ps[0].u0, step = F || w.loadBearing ? I.bracing_mm : I.spacing_mm, ends = [Ps[0].u0, Ps.at(-1).u1];
  const Rs = screw(S, 'structural_screw_6', plateClass(h, w), T, 35, h, dur), Rn = screw(S, 'structural_screw_5', plateClass(h, w), T, 29, h, dur), free = Ps.flatMap((P) => direct(s, P, R).map((c) => reach(b, R, { ...c, P })).filter(Boolean)), mine = [], n0 = Math.max(2, Math.ceil(len / step) + 1);
  const fits = (c) => mine.every((x) => (x.x === c.x && x.row !== c.row && Math.abs(x.u - c.u) < 1) || Math.abs(x.u - c.u) >= 75);
  let cap = 0;
  while (mine.length < n0 || cap < F - 1e-6) { const open = free.filter(fits), row = Math.min(...open.map((c) => c.row)), f = farthest(open.filter((c) => c.row === row), mine, ends); if (!f) break; mine.push(f.x); cap += Rs; }
  for (const c of mine) {
    A.screw(c.pos, c.way, { through: c.e, receive: c.L - c.e + 5, penetration: c.L - c.e, type: 'structural_screw_6', label: 'top plate – member of the roof over it (through the ceiling)' });
  }
  // the stretches without a member over the plate: noggins, at the spacing or closer
  const nogg = [], cand = [], An = S.anchors;
  const bare = Ps.filter((P) => !mine.some((c) => c.P === P));
  if (bare.length) for (const P of bare) for (let u = P.u0 + 90; u <= P.u1 - 90; u += 30) { const g = between(s, P, R, u); if (g) cand.push(g); }
  const each = (g) => { const L = g.v1 - g.v0; return Math.min(g.at.length * Rn, An.angle_bracket_shear / (Math.max(g.m - g.v0, g.v1 - g.m) / L)); }, want = Math.max(1, Math.ceil(bare.reduce((a, P) => a + P.u1 - P.u0, 0) / step));
  while (nogg.length < want || cap < F - 1e-6) { const f = farthest(cand.filter((g) => nogg.every((x) => Math.abs(x.u - g.u) >= 170)), [...mine, ...nogg], ends); if (!f || (f.g < 250 && cap >= F)) break; nogg.push(f.x); cap += each(f.x); }
  for (const [i, g] of nogg.entries()) {
    const c = (e, v, d) => { const q = g.P.up(g.u, v, d); return [q[0] + g.P.t[0] * e, q[1], q[2] + g.P.t[1] * e]; };
    A.part('Noggin over an interior wall', '45x95', [c(-HALF, g.v0, g.d), c(HALF, g.v0, g.d), c(HALF, g.v1, g.d), c(-HALF, g.v1, g.d)], [g.P.n[0], 0, g.P.n[1]], [0, 1, 0], { role: ROLE.plateNoggin, length: g.v1 - g.v0, groups: ['structural'], origin: 'rule:wall.topNoggin', element: `topnoggin/${w.id}/${i}`, note: `on the flat between the rafters or collar ties over wall ${w.id}, flush with their underside, before the ceiling; an angle bracket at each end` });
    for (const [v, d] of [[g.v0, 1], [g.v1, -1]]) b.angleBracket({ c: A.p(...g.P.up(g.u, v, g.d + T)), nA: A.d(0, d, 0), nB: A.d(g.P.n[0], 0, g.P.n[1]), note: 'both ends of the noggins over and under interior walls' });
    // straight up, or slanting along the wall where no length on sale fits the boards between
    const f = b.cat.tiltScrew(T + g.d, T, ['structural_screw_5'], 35), { tilt, cos, ...fit } = f ?? { tilt: 0, cos: 1, through: T + g.d, receive: T, penetration: 30, type: 'structural_screw_5' }, run = (tilt * (fit.through + fit.penetration)) / 2;
    for (const v of g.at) { const q = g.P.up(g.u, v, -T); A.screw([q[0] - g.P.t[0] * run, q[1], q[2] - g.P.t[1] * run], [g.P.n[0] * cos + g.P.t[0] * tilt, 0, g.P.n[1] * cos + g.P.t[1] * tilt], { ...fit, label: 'top plate – noggin over it (through the ceiling)' }); }
  }
  const list = nogg.map((g) => ({ ...g, R: each(g), hold: An.angle_bracket_shear, short: false, L: g.v1 - g.v0, a: g.m - g.v0 }));
  return { cap, n: mine.length + nogg.reduce((a, g) => a + g.at.length, 0), F, nogg: list, u: mine.map((c) => c.u) };
}
