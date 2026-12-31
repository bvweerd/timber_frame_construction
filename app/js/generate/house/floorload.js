// What the members of the floor between two storeys bring to the walls and beams under them, joist by joist: the tail joists,
// the headers and the trimmers of the stairs opening with the stringers on them, and the tiles where they lie
// (docs/structural-review.md). landings.js puts them on the walls.
import { finishOf } from '../../core/finishes.js';
import { atticMembers, eavesMembers, positions, tails } from './floorgeom.js';
import { floorDead, widths } from './loadpath.js';

/** The rooms of the upper storey with tiles on the whole floor, in the frame of the joists. */
export function tiledRooms(h, F) {
  const W = h.rules.services?.wet_rooms; if (!W || !h.project.heated) return [];
  return (h.project.building.storeys?.[0]?.rooms ?? []).filter((r) => r.poly?.length > 2 && finishOf(r, W).floor === 'tiles').map((r) => r.poly.map(F.ac));
}

/** The pieces of the line at a that lie inside a polygon [[a, c], …]. */
function cross(poly, a) {
  const cs = poly.flatMap((p, i) => { const q = poly[(i + 1) % poly.length]; return (p[0] > a) !== (q[0] > a) ? [p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0])] : []; }).sort((x, y) => x - y);
  return Array.from({ length: Math.floor(cs.length / 2) }, (_, i) => [cs[2 * i], cs[2 * i + 1]]);
}

/**
 * What the members of one bay of the floor bring to the support at its start (side 0) or its end (side 1), over the width of
 * the band: the joists with their strip; at the stairs opening the tail joists with half their length, and the trimmers with
 * their own strip, half of each header (the tail joists on it) by the lever of its place, and the stringers of the stairs –
 * on every edge where the stairs can arrive, as storey.js sizes them.
 * @returns {{ a: number, G: number, Q: number, what: string, stair?: { G: number, Q: number } }[]} a: the middle of the member, kN
 */
function bayReactions(h, fl, g, k, side, tiles) {
  const S = h.rules.structure, I = S.imposed.floor, gD = floorDead(h, fl), qF = I.q + I.partitions, gT = S.dead_loads.tiles_on_timber ?? 0;
  const c0 = g.sup[k], c1 = g.sup[k + 1], L = c1 - c0, st = fl.stairs?.g === g && fl.stairs.k === k ? fl.stairs : null, all = fl.attic ? atticMembers(fl, g) : positions(fl, g), out = [];
  const lever = (c) => (side ? c - c0 : c1 - c) / L;
  // the floor on a strip w wide at a, from p to q: its share on this support, with the tiles that lie on it
  const strip = (a, w, p, q, f = lever) => { let G = gD * (q - p) * f((p + q) / 2); for (const T of tiles) for (const [x, y] of cross(T, a)) { const s = Math.max(p, x), e = Math.min(q, y); if (e > s) G += gT * (e - s) * f((s + e) / 2); } return { G: (G * w) / 1e6, Q: (qF * w * (q - p) * f((p + q) / 2)) / 1e6 }; };
  if (!st) { const ws = widths(all); return all.map((a, i) => ({ a: a + 22.5, ...strip(a + 22.5, ws[i], c0, c1), what: 'floor joist' })); }
  const t = st.nt * 45, zone = [st.sa0 - t - 5, st.sa1 + t + 5], own = all.filter((a) => a + 45 <= zone[0] + 5.5 || a >= zone[1] - 5.5), inside = st.onWall[side] ? [] : tails(fl, g, st), m = [st.sa0 - t / 2, st.sa1 + t / 2];
  const left = own.filter((a) => a < st.sa0), right = own.filter((a) => a > st.sa1), join = [...left.map((a) => a + 22.5), ...m, ...right.map((a) => a + 22.5)];
  // the joists beside the opening, up to the middle of the gap to the trimmer
  join.forEach((a, i) => { if (m.includes(a)) return; const w = ((join[i + 1] ?? a) - (join[i - 1] ?? a)) / 2; out.push({ a, ...strip(a, w, c0, c1), what: 'floor joist' }); });
  const parts = [[c0, st.sc0], [st.sc1, c1]], half = (st.sa1 - st.sa0) / 2;
  // the tail joists: half their length on the wall, half on the header
  const xs = [st.sa0 - 45, ...inside, st.sa1], ws = widths(xs), on = parts[side], one = () => 0.5;
  inside.forEach((a, i) => { if (on[1] - on[0] > 45) out.push({ a: a + 22.5, ...strip(a + 22.5, ws[i + 1], on[0], on[1], one), what: 'tail joist' }); });
  const edge = inside.length ? ws[0] : half;             // what the tail joists leave beside a trimmer lies on it
  for (const [e, am] of m.entries()) {
    const near = e ? right[0] : left.at(-1), gap = near == null ? t / 2 : Math.abs(am - near - 22.5) / 2;
    const sum = strip(am, gap + t / 2, c0, c1), add = (x) => { sum.G += x.G; sum.Q += x.Q; }, ain = e ? st.sa1 - 50 : st.sa0 + 50;
    if (on[1] - on[0] > 1) add(strip(ain, edge, on[0], on[1], one));
    for (const [i, [p, q]] of parts.entries()) if (q - p > 1) { const x = strip((st.sa0 + st.sa1) / 2, half, p, q, one), f = lever(i ? p : q); add({ G: x.G * f, Q: x.Q * f }); }
    // the stringers: along the joists through the header nearest this support, across them on the trimmer itself
    const s = st.stringers, near2 = side ? st.sc1 : st.sc0, f = s.across ? s.at.reduce((r, u) => r + lever(side ? st.sc1 - u : st.sc0 + u), 0) : lever(near2) * Math.max(1, s.at.reduce((r, u) => r + 1 - u / s.span, 0)), stair = { G: s.G * f, Q: s.Q * f };
    // every ply of the trimmer stands on the wall by itself
    for (let j = 0; j < st.nt; j++) out.push({ a: am - t / 2 + 22.5 + j * 45, G: (sum.G + stair.G) / st.nt, Q: (sum.Q + stair.Q) / st.nt, what: 'stairs trimmer', stair: { G: stair.G / st.nt, Q: stair.Q / st.nt } });
  }
  return out;
}

/**
 * What the floor brings to the line c (a wall or a beam across the joists): every member of the bays on both sides of it.
 * more: floor (mm along the joists) that hangs out past the support, with its lever (an overhang).
 * @param {any} h ground storey @param {any} fl its floor above (storey.js) @param {number} c @param {number} [more]
 */
export function floorReactions(h, fl, c, more = 0) {
  const tiles = tiledRooms(h, fl.F), S = h.rules.structure, I = S.imposed.floor, out = [];
  for (const g of fl.groups) {
    const i = g.sup.findIndex((x) => Math.abs(x - c) < 1); if (i < 0) continue;
    if (i > 0) out.push(...bayReactions(h, fl, g, i - 1, 1, tiles));
    if (i < g.sup.length - 1) out.push(...bayReactions(h, fl, g, i, 0, tiles));
    if (more > 0) { const xs = eavesMembers(fl, g, i ? 1 : 0); widths(xs).forEach((w, j) => out.push({ a: xs[j] + 22.5, G: (floorDead(h, fl) * w * more) / 1e6, Q: ((I.q + I.partitions) * w * more) / 1e6, what: 'floor joist' })); }
  }
  return out;
}
