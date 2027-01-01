// The geometry of an intermediate floor (storey.js sizes it, floorparts.js draws it): the positions and ends of its joists,
// the wall lines and the cuts for the stairs opening and the dormers. The tie roof stands its rafters on these joists.
import { spacedPositions } from '../common.js';
import { wallAlong } from './crawl.js';
import { endClear } from './roofplan.js';

/** A floor member passes when its calculation does and no check exceeds 100 %. */
export const FLOOR = { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 };

const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;

/** Do two outlines have the same corners? */
export function sameOutline(p, q) {
  const a = new Set(p.map(key)), c = new Set(q.map(key));
  return a.size === c.size && [...a].every((x) => c.has(x));
}

/**
 * Width of floor (mm) a wall of the lower storey carries: half the spans on each side where it is a support of the
 * joists, half a spacing for a wall along the joists (the edge joist), nothing otherwise.
 */
export function floorWidth(fl, w) {
  if (!fl) return 0;
  const A = fl.F.ac(w.a), B = fl.F.ac(w.b);
  if (Math.abs(A[1] - B[1]) > 1) return w.exterior ? fl.spacing / 2 : 0;
  let width = 0;
  for (const g of fl.groups) {
    if (Math.max(A[0], B[0]) <= g.a0 + 1 || Math.min(A[0], B[0]) >= g.a1 - 1) continue;
    const i = g.sup.findIndex((c) => Math.abs(c - A[1]) < 1);
    if (i < 0) continue;
    width = Math.max(width, ((i > 0 ? g.sup[i] - g.sup[i - 1] : 0) + (i < g.sup.length - 1 ? g.sup[i + 1] - g.sup[i] : 0)) / 2);
  }
  return width;
}

/** A wall of the upper storey on the same line as w (overlapping it), or null. */
export function wallAbove(hU, w) {
  const on = (x, p) => Math.abs((p[0] - x.a[0]) * x.u[1] - (p[1] - x.a[1]) * x.u[0]) < 1;
  return hU.walls.find((x) => Math.abs(Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) - 1) < 1e-6 && on(x, w.a) && on(x, w.b)
    && Math.min(...[x.a, x.b].map((p) => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1])) < w.len - 1
    && Math.max(...[x.a, x.b].map((p) => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1])) > 1) ?? null;
}

/** Pieces of [c0, c1] at a..a+w outside the cut-outs. */
export function around(cuts, a, w, c0, c1) {
  let out = [[c0, c1]];
  for (const k of cuts.filter((x) => !x.inner)) if (a + w > k.a0 + 0.5 && a < k.a1 - 0.5) out = out.flatMap(([x, y]) => (k.c1 <= x || k.c0 >= y ? [[x, y]] : [[x, k.c0], [k.c1, y]].filter(([p, q]) => q - p > 1)));
  return out;
}

/** Pieces of [a0, a1] at c..c+w outside the cut-outs (a rim across c). */
export function aroundA(cuts, c, w, a0, a1) {
  let out = [[a0, a1]];
  for (const k of cuts.filter((x) => !x.inner)) if (c + w > k.c0 + 0.5 && c < k.c1 - 0.5) out = out.flatMap(([x, y]) => (k.a1 <= x || k.a0 >= y ? [[x, y]] : [[x, k.a0], [k.a1, y]].filter(([p, q]) => q - p > 1)));
  return out;
}

/**
 * Where a joist of band g ends at the eaves: against the rim joist (under an overhang, overhang.js, the rim joist on the
 * cantilevered ends), or – under a tie roof (tieroof.js) – past the wall line, cut along the underside of the rafter
 * foot. [start, end] in c.
 */
export const ends = (fl, g) => (fl.tie ? [g.c0 - fl.tie.e - ((g.over ?? fl.over)?.[0] ?? 0), g.c1 + fl.tie.e + ((g.over ?? fl.over)?.[1] ?? 0)] : [g.c0 - ((g.over ?? fl.over)?.[0] ?? 0) + 45, g.c1 + ((g.over ?? fl.over)?.[1] ?? 0) - 45]);

/**
 * The members of band g that reach the eaves on side 0 (c0) or 1 (c1): the regular joists, where the stairs bay
 * touches that side the trimmers instead of the joists they replace. Under a tie roof each carries a rafter foot.
 */
export function eavesMembers(fl, g, side = 0) {
  if (fl.attic) return atticMembers(fl, g);
  const st = fl.stairs?.g === g ? fl.stairs : null, bay = side ? g.sup.length - 2 : 0, extra = g.extra?.[bay] ?? [];
  // the joists laid closer under a tiled wet room in this bay (wetfloor.js) are members too
  if (!st || st.k !== bay) return [...positions(fl, g), ...extra].sort((x, y) => x - y);
  const zone = [st.sa0 - st.nt * 45 - 5, st.sa1 + st.nt * 45 + 5];
  return [...[...positions(fl, g), ...extra].filter((a) => !(a + 45 > zone[0] && a < zone[1]) || (a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5)), st.sa0 - st.nt * 45, st.sa1].sort((x, y) => x - y);
}

/** The roof strip over band g of a tie roof with several, else null: at a step the last joist, with its rafter pair, stands clear of it (roofplan.js endClear). */
const stripOf = (fl, g) => (fl.tie && fl.strips?.length > 1 ? fl.strips.find((x) => Math.abs(x.a0 - g.a0) < 1 && Math.abs(x.c0 - g.c0 + (g.over?.[0] ?? 0)) < 1) : null);

/**
 * Regular joist positions of a band (clear of the rim joists along the edges of the plan); a joist that would run
 * into a squash block over an interior wall is replaced by one each side of it.
 */
export function positions(fl, g) {
  if (fl.attic) return atticMembers(fl, g);
  const e0 = wallAlong(fl.P, g.a0, g.c0, g.c1), e1 = wallAlong(fl.P, g.a1, g.c0, g.c1);
  const s = stripOf(fl, g);
  let out = spacedPositions(g.a0 + (s?.ends[0] ? endClear(s, 0) : e0 ? 45 : 0), g.a1 - (s?.ends[1] ? endClear(s, 1) : e1 ? 45 : 0), 45, fl.spacing);
  for (const k of (fl.cuts ?? []).filter((x) => x.inner && x.c0 > g.c0 && x.c1 < g.c1 && x.a1 > g.a0 && x.a0 < g.a1)) {
    if (!out.some((a) => a + 45 > k.a0 - 1 && a < k.a1 + 1)) continue;
    out = out.filter((a) => !(a + 45 > k.a0 - 1 && a < k.a1 + 1));
    for (const a of [k.a0 - 45, k.a1]) if (a > g.a0 - 1 && a < g.a1 - 44 && out.every((x) => Math.abs(x - a) >= 45)) out.push(a);
    out.sort((x, y) => x - y);
  }
  // under a tie roof a rafter stands on every joist end: a joist that would run into the trimmers of the stairs opening
  // moves onto the nearest ply of the trimmer, so its rafter has a joist end (or the trimmer) under it at both eaves
  const st = fl.tie && fl.stairs?.g === g ? fl.stairs : null;
  if (st) {
    const plies = [...Array.from({ length: st.nt }, (_, j) => st.sa0 - (st.nt - j) * 45), ...Array.from({ length: st.nt }, (_, j) => st.sa1 + j * 45)];
    out = out.map((a) => (a + 45 > st.sa0 - st.nt * 45 - 5 && a < st.sa1 + st.nt * 45 + 5 && !(a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5) ? plies.reduce((p, q) => (Math.abs(q - a) < Math.abs(p - a) ? q : p)) : a));
    out = [...new Set(out)].sort((x, y) => x - y);
  }
  // a dormer (dormer.js): a doubled joist under each trimmer rafter, the two plies centred on the cheek line
  const fixed = st ? [st.sa0 - st.nt * 45, st.sa1 + (st.nt - 1) * 45] : [];
  for (const d of fl.tie ? fl.dormers ?? [] : []) for (const ac of [d.aL, d.aR]) {
    if (ac < g.a0 || ac > g.a1) continue;
    out = out.filter((a) => !(a + 45 > ac - 45 - 0.5 && a < ac + 45 + 0.5));
    out = [...new Set([...out, ac - 45, ac])].sort((x, y) => x - y);
    fixed.push(ac - 45, ac);
  }
  out = windowBays(fl, out, fixed);
  // a set-back wall along the joists (setback.js): a doubled joist on the wall below, under the wall's frame
  for (const S of (fl.setback ?? []).filter((x) => x.along && x.cw != null)) {
    const ac = S.cw;
    if (ac < g.a0 + 45 || ac > g.a1 - 45 || g.c1 < S.a0 + 1 || g.c0 > S.a1 - 1) continue;
    out = out.filter((a) => !(a + 45 > ac - 45 - 0.5 && a < ac + 45 + 0.5));
    out = [...new Set([...out, ac - 45, ac])].sort((x, y) => x - y);
  }
  out = onPlates(fl, g, out, fixed);
  if (fl.look) out = lookoutPositions(fl, g, out);
  return fl.plies > 1 ? doubled(out, g.a0 + (e0 ? 45 : 0), g.a1 - (e1 ? 45 : 0), fl.plies, (a) => offPlate(g, a, 0) || offPlate(g, a, 1)) : out;
}

/**
 * Does a joist at a lie in the strip at the start (0) or the end (1) of band g with too little of a plate under it for its
 * toe screw? @param {any} g @param {number} a @param {number} e
 */
export function offPlate(g, a, e) {
  const z = g.offPlate?.[e];
  return !!z && a > z[0] - 23 && a < z[1] - 15;   // the screw goes in on the right, its tip 17 from the left edge
}

/**
 * A joist in the strip beside a thick exterior wall where neither its frame nor the plate of the interior wall lies under
 * it (g.offPlate, storey.js) moves to the end of that plate, or onto the inside edge of the frame, or both get one: the
 * fewest that keep the spacing, else those with the smallest gap (floorparts.js says so). Not into a post, the stairs or a
 * dormer; under a tie roof there is room for the rafter on each joist and the collar tie beside it.
 */
function onPlates(fl, g, xs, fixed) {
  let out = xs;
  for (const [e, z] of (g.offPlate ?? []).entries()) {
    const off = out.filter((a) => offPlate(g, a, e));
    if (!off.length || off.some((a) => fixed.includes(a))) continue;
    const plate = e ? z[0] - 45 : z[1], frame = e ? z[1] : z[0] - 45, rest = out.filter((x) => !off.includes(x)), apart = fl.tie ? 90 : 45 * (fl.plies ?? 1);
    const free = (a, on) => on.every((x) => x === a || Math.abs(x - a) >= apart - 1) && !(fl.cuts ?? []).some((k) => k.inner && a + 45 > k.a0 - 1 && a < k.a1 + 1 && k.c1 > g.c0 && k.c0 < g.c1);
    const sets = [[plate], [frame], [frame, plate]].flatMap((add) => { const on = [...rest, ...add].sort((x, y) => x - y); return add.every((a) => free(a, on)) ? [{ on, gap: gapAt(on, z) }] : []; });
    out = (sets.find((x) => x.gap <= fl.spacing + 1) ?? sets.sort((x, y) => x.gap - y.gap)[0])?.on ?? out;
  }
  return out;
}

/** The distance between the two joists on either side of the strip z. @param {number[]} xs sorted @param {[number, number]} z */
export const gapAt = (xs, z) => Math.max(0, ...xs.slice(1).map((x, i) => (x >= z[1] - 46 && xs[i] <= z[0] + 1 ? x - xs[i] : 0)));

/**
 * A roof window (roofwindow.js): a bay of its own – a joist (and so a rafter, or an attic truss) each side of it, those within
 * one spacing of it spaced anew, evenly, so no other strip is wider than the spacing; not through the trimmers of a dormer or
 * the stairs (fixed), nor up to the ends of the band. @param {any} fl @param {number[]} xs @param {number[]} fixed
 */
function windowBays(fl, xs, fixed) {
  let out = xs;
  for (const w of fl.tie ? fl.roofWindows ?? [] : []) {
    const [lo, hi] = w.bay, sp = fl.spacing, gone = (a) => a + 45 > lo - 45 - sp && a < hi + 45 + sp;
    const keep = out.filter((a) => !gone(a)), pL = Math.max(...keep.filter((a) => a < lo)), pR = Math.min(...keep.filter((a) => a > hi));
    if (!Number.isFinite(pL) || !Number.isFinite(pR) || fixed.some(gone)) continue;
    out = [...new Set([...keep, ...spacedPositions(pL, lo, 45, sp), ...spacedPositions(hi, pR + 45, 45, sp)])].sort((x, y) => x - y);
  }
  return out;
}

/**
 * Doubled or tripled joists (an overhang whose tip a single joist does not carry, storey.js): n - 1 plies beside each
 * joist, on its right where there is room, else on its left. @param {number[]} xs @param {number} lo @param {number} hi
 * the free band @param {number} n plies @param {(a: number) => boolean} off a ply there lies on no plate: the other side first
 */
function doubled(xs, lo, hi, n, off) {
  const out = [...xs], free = (a) => a >= lo - 0.5 && a + 45 <= hi + 0.5 && out.every((x) => Math.abs(x - a) >= 45 - 0.5);
  for (const a of xs) {
    // k plies on the left, the rest on the right: centred on the joist first (it stays where the spacing put it, over the
    // plates it was put over), the right before the left
    const ks = Array.from({ length: n }, (_, k) => k).sort((p, q) => Math.abs(p - (n - 1) / 2) - Math.abs(q - (n - 1) / 2) || p - q);
    const splits = ks.map((k) => [...Array.from({ length: k }, (_, i) => a - 45 * (i + 1)), ...Array.from({ length: n - 1 - k }, (_, i) => a + 45 * (i + 1))]);
    // beside a thick wall with no room on the frame for a second ply: a single joist close to the pack at the edge, which shares its load
    const close = !off(a) && out.some((x) => x !== a && Math.abs(x - a) < 45 * (n + 1));
    out.push(...(splits.find((ps) => ps.every((x) => free(x) && !off(x))) ?? (close ? null : splits.find((ps) => ps.every(free))) ?? []));
  }
  return out.sort((x, y) => x - y);
}

/** Touching members (the plies of a doubled joist, a trimmer pack) as packs [a, width]. @param {number[]} xs left edges, 45 wide */
export function packsOf(xs) {
  const out = [];
  for (const a of [...xs].sort((x, y) => x - y)) { const l = out.at(-1); if (l && Math.abs(l[0] + l[1] - a) < 1) l[1] += 45; else out.push([a, 45]); }
  return out;
}

/** Attic trusses (attictruss.js): the regular ones clear of the stairs opening, two on each side of it, none across it; one each side of a roof window. */
export function atticMembers(fl, g) {
  const e0 = wallAlong(fl.P, g.a0, g.c0, g.c1), e1 = wallAlong(fl.P, g.a1, g.c0, g.c1), st = fl.stairs?.g === g ? fl.stairs : null;
  const s = stripOf(fl, g), run = (p, q) => (q - p < 45 ? [] : spacedPositions(p, q, 45, fl.spacing)), a0 = g.a0 + (s?.ends[0] ? endClear(s, 0) : e0 ? 45 : 0), a1 = g.a1 - (s?.ends[1] ? endClear(s, 1) : e1 ? 45 : 0);
  return windowBays(fl, st ? [...run(a0, st.sa0 - 45), st.sa0 - 45, st.sa1, ...run(st.sa1 + 45, a1)].sort((x, y) => x - y) : run(a0, a1), st ? [st.sa0 - 90, st.sa0 - 45, st.sa1, st.sa1 + 45] : []);
}

/** The tail joists beside the stairs opening: the regular joists in its width, between attic trusses evenly spaced. */
export function tails(fl, g, st) {
  if (!fl.attic) return positions(fl, g).filter((a) => a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5);
  const w = st.sa1 - st.sa0, n = st.tails;
  return Array.from({ length: n }, (_, i) => st.sa0 + ((i + 1) * (w + 45)) / (n + 1) - 45);
}

/** The dormer in the facade whose opening joist a (between its trimmers) ends at its floor header on side 0 or 1 of band g, or null (under a set-back dormer the joists run on to the eaves). */
export function dormerAt(fl, g, a, side) {
  const bay = side ? g.sup.length - 2 : 0;
  return (fl.tie ? fl.dormers ?? [] : []).find((d) => !d.sb && (d.sd < 0 ? 0 : 1) === side && bay >= 0 && a >= d.aL + 45 - 0.5 && a + 45 <= d.aR - 45 + 0.5) ?? null;
}

/**
 * The joist positions of band g in a lookout zone (lookout.js) give way: the regular joists there go, the joist of several
 * plies the lookouts hang on comes in. @param {any} fl @param {any} g @param {number[]} xs
 */
function lookoutPositions(fl, g, xs) {
  let out = xs;
  for (const z of fl.look ?? []) {
    const lo = Math.min(z.aw, ...z.plies) - 1, hi = Math.max(z.aw, ...z.plies.map((a) => a + 45)) + 1;
    out = [...out.filter((a) => a + 45 <= lo + 1 || a >= hi - 1 || z.plies.includes(a)), ...z.plies.filter((a) => a >= g.a0 - 1 && a + 45 <= g.a1 + 1)];
  }
  return [...new Set(out)].sort((x, y) => x - y);
}
