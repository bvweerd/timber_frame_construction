// Gutters and downpipes of a house (*hängrännor, stuprör*; rules house_roof.drainage): a gutter along every eaves line,
// the size from the largest roof part that drains into one, brackets, joints and end caps, and the downpipes at the ends
// of the gutter, clear of the windows and doors below. Bought pieces: the stock lengths that cover each gutter cheapest.
// The brackets are drawn where they are counted; a leaf guard in every outlet if chosen; at its foot a downpipe ends on
// a shoe (*utkastare*) or goes into a stormwater pipe in the ground (*dagvattenanslutning*).
import { ROLE } from '../../core/roles.js';
import { norm, cross } from '../../core/geometry.js';
import { soakawayOf } from '../../core/plot.js';
import { axes } from '../../core/builder.js';
import { frameOf } from './roofplan.js';
import { groundNear } from './slope.js';

const STEEL = '#3a3d40', SIDES = 8;

/** Runs that meet end to end on the same line (two roof strips in one plane) are one gutter. */
function joined(runs) {
  const out = [];
  for (const r of [...runs].sort((p, q) => p.u - q.u)) {
    const l = out.find((x) => !x.dormer && !r.dormer && !x.corner && !r.corner && !x.frame && !r.frame && x.sd === r.sd && Math.abs(x.c - r.c) < 1 && Math.abs(x.z - r.z) < 1 && Math.abs(x.v - r.u) < 1);
    if (l) { l.m2 += r.m2; l.v = r.v; } else out.push({ ...r });
  }
  return out;
}

/** The stock lengths that cover `need` mm at the lowest price, longest first. @returns {number[]} */
export function cover(need, lengths, price) {
  let best = null;
  const max = Math.max(...lengths);
  const go = (rest, from, list, cost) => {
    if (best && cost >= best.cost) return;
    if (rest <= 0) { best = { list, cost }; return; }
    for (let i = from; i < lengths.length; i++) go(rest - lengths[i], i, [...list, lengths[i]], cost + price(lengths[i]));
  };
  // more than a few pieces: full lengths first, the choice is in the last ones
  const full = Math.max(0, Math.floor(need / max) - 3);
  go(need - full * max, 0, [], 0);
  return [...Array(full).fill(max), ...(best?.list ?? [])].sort((p, q) => q - p);
}

/** The openings under an eaves line as [from, to] along it, on every storey: the exterior walls near that facade. */
export function openingsAlong(h, R, facade) {
  const out = [];
  for (const lv of h.levels ?? [h]) for (const w of lv.walls.filter((x) => x.exterior)) {
    const [a0, c0] = R.F.ac(w.a), [a1, c1] = R.F.ac(w.b);
    if (Math.abs(c0 - c1) > 1 || Math.abs(c0 - facade) > 400) continue;
    const k = Math.sign(a1 - a0);
    for (const o of lv.openings.get(w.id) ?? []) out.push({ a: [a0 + k * o.u0, a0 + k * o.u1].sort((p, q) => p - q), o, ground: lv === h });
  }
  return out;
}

/** The line of the framing of the eaves wall nearest to a run. */
export const facadeOf = (top, r) => { if (r.facade != null) return r.facade; const cs = top.strips.map((s) => (r.sd < 0 ? s.c0 : s.c1)); return cs.reduce((x, c) => (Math.abs(c - r.c) < Math.abs(x - r.c) ? c : x)); };

/** Where the downpipes of a run go: at an end, inside the facade, moved in until no opening is behind the pipe. */
function pipePlaces(run, n, wall, opens, d, end = 150) {
  const lo = Math.max(run.u, wall[0]) + end, hi = Math.min(run.v, wall[1]) - end, clear = d / 2 + 100;
  const free = (a) => !opens.some(({ a: [p, q] }) => a > p - clear && a < q + clear);
  const scan = (from, dir) => { for (let a = from; a >= lo - 1 && a <= hi + 1; a += dir * 50) if (free(a)) return a; return null; };
  const ends = [scan(lo, 1), scan(hi, -1)];
  if (n === 1) {
    // the end nearest to its corner of the house; beside a dormer the end away from it
    const cost = (a, e) => (a == null ? Infinity : Math.abs(a - (e ? hi : lo)) + (e ? Math.max(0, wall[1] - run.v) : Math.max(0, run.u - wall[0])));
    const e = cost(ends[1], 1) < cost(ends[0], 0) ? 1 : 0;
    return [{ a: ends[e] ?? (lo + hi) / 2, ok: ends[e] != null }];
  }
  return Array.from({ length: n }, (_, i) => {
    if (i === 0 || i === n - 1) { const a = ends[i ? 1 : 0]; return { a: a ?? (i ? hi : lo), ok: a != null }; }
    const at = lo + ((hi - lo) * i) / (n - 1), p = scan(at, 1) ?? scan(at, -1);
    return { a: p ?? at, ok: p != null };
  });
}

/**
 * Gutters and downpipes: shapes, items and roof.drainage for the drawings.
 * @param {any} h the ground storey @param {any} top the context the roof stands on @param {any} R @param {any} roof the result of buildRoof (eavesRuns)
 */
export function drainage(h, top, R, roof) {
  const { b } = h, G = R.HR.drainage, choice = R.roof.gutters ?? 'auto';
  if (!G || choice === 'none') { if (G) b.infoLine('Gutters', 'none chosen: no gutters or downpipes in the shopping list'); return; }
  const slope = (r) => r.reach * Math.hypot(1, r.tan), area = (r) => (slope(r) * (r.v - r.u)) / 1e6;
  // the lean-to roof in front of a set-back upper storey (leanto.js) has its own gutter; the main roof's gutter on that
  // side empties onto it, so its area drains there too
  // a lean-to in front of a gable (setback.js) runs across the ridge: its own frame, as a hip end's eaves
  const leanRuns = (roof.leanRuns ?? []).map((r) => (r.frame ? { ...r, hip: { R: turnedTo(b, R, r.frame.ridge), top: { strips: [r.frame.strip] } } } : r));
  const runs = joined([...roof.eavesRuns, ...(R.dormerOut ?? []).filter((d) => !d.eaves.onRoof).map((d) => d.eaves), ...leanRuns].map((r) => ({ ...r, m2: r.area ?? area(r) })));
  const roofM2 = runs.reduce((x, r) => x + r.m2, 0);       // the whole roof once, before the lean-to takes the area of the main roof above it
  for (const lean of runs.filter((r) => r.lean && !r.across)) lean.m2 += runs.filter((r) => !r.lean && !r.dormer && r.sd === lean.sd).reduce((s, r) => s + r.m2, 0);
  if (!runs.length) return;
  // a dormer drains into the smaller of the gutters beside it (no pipe over the windows below)
  for (const r of runs.filter((x) => x.dormer)) {
    r.into = runs.filter((x) => !x.dormer && x.sd === r.sd && (Math.abs(x.v - r.u) < 300 || Math.abs(x.u - r.v) < 300)).sort((p, q) => p.m2 - q.m2)[0];
    if (r.into) r.into.m2 += r.m2;
  }
  const worst = Math.max(...runs.map((r) => r.m2)), need = G.sizes.find((x) => x.max_m2 == null || worst <= x.max_m2);
  const size = G.sizes.find((x) => x.gutter === Number(choice)) ?? need, D = size.gutter, P = size.pipe;
  if (size.gutter < need.gutter) b.message('warning', `Gutters: ${D} mm chosen; ${worst.toFixed(0)} m² of roof drains into one gutter, which asks for ${need.gutter} mm with ${need.pipe} mm downpipes (Lindab's table).`, 'roof.gutters');
  const lo = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => -Math.min(...w.layers.map((l) => l.p))));
  const zGround = h.foundation?.zGround ?? -h.rules.framing.house.floor_above_ground_mm;
  const c = { h, top, R, G, D, P, lo, zGround, item: (id, n, note) => { if (n > 0) b.item(id, n, note); }, price: (id) => b.cat.item(id)?.price_each ?? Infinity, ground: R.roof.downpipeOutlet === 'ground' ? { mm: 0, n: 0 } : null, leaf: R.roof.leafGuards === true };
  let m = 0, pipesN = 0;
  roof.drainage = { gutter: D, pipe: P, runs: [] };
  const ends = meeting(runs, R, D);
  c.item(`gutter_corner_${D}`, new Set([...ends.values()].flat().filter(Boolean).map((x) => x.key)).size, 'where two gutters meet round a corner of the roof');
  for (const r of runs) {
    // the eaves of a hip end run across the ridge: their own frame; gutters round a corner meet in a corner piece
    const { centre, rim } = placeOf(r, D), Q = r.hip?.R ?? R, on = r.hip ? { ...c, R: Q, top: r.hip.top } : c, [pu, pv] = ends.get(r).map((x) => x?.past ?? 0), len = r.v - r.u + pu + pv;
    gutter(b, Q, { ...r, u: r.u - pu, v: r.v + pv }, centre, rim, D);
    const hooks = brackets(b, Q, r, r.u - pu, len, centre, rim, D, G);
    const at = r.into ? [dormerPipe(on, r)] : wallPipes(on, r);
    const pieces = cover(len, G.lengths[D], (x) => c.price(`gutter_${D}_${x}`));
    for (const l of pieces) c.item(`gutter_${D}_${l}`, 1, `falls ≥ ${G.fall_mm_per_m} mm/m to the downpipe`);
    c.item(`gutter_joint_${D}`, pieces.length - 1 + ends.get(r).filter(Boolean).length);   // a joint on each side of a corner piece
    c.item(`gutter_end_${D}`, ends.get(r).filter((x) => !x).length);
    c.item(`gutter_hook_${D}`, hooks, `c/c ${G.bracket_spacing_mm}, ${G.bracket_end_mm} mm from the ends`);
    m += len / 1000; pipesN += at.length;
    roof.drainage.runs.push({ line: [Q.F.xy(r.u - pu, centre), Q.F.xy(r.v + pv, centre)], pipes: at.map((a) => Q.F.xy(a, centre)), at, sd: r.sd, m2: r.m2, dormer: r.dormer ?? null, ...(r.hip ? { hip: true } : {}) });
  }
  if (c.ground && P < G.ground.sleeve_mm[0]) b.message('warning', `Downpipes into the ground: the sleeve of the cleaning funnel takes ${G.ground.sleeve_mm.join('–')} mm downpipes, these are ${P} mm. Choose the ${G.sizes.find((x) => x.pipe >= G.ground.sleeve_mm[0]).gutter} mm gutter under Gutters, or a shoe on the ground.`, 'roof.downpipe');
  if (c.ground) { groundPipes(c, roofM2); roof.drainage.ground = c.ground.routes ?? []; roof.drainage.collector = c.ground.collector ?? []; roof.drainage.soakaway = c.ground.soakaway ?? null; }
  h.drained = true;
  b.infoLine('Gutters', `${D} mm, ${m.toFixed(1)} m, ${pipesN} downpipes ${P} mm (largest roof part ${worst.toFixed(0)} m²)`);
}

/**
 * Where the gutters meet: for both ends of a run the corner piece it ends in (past: how far its middle line runs on past
 * the eaves to that of the other gutter, less than zero in an inner corner), or null for an end cap.
 * @param {any[]} runs @param {any} R @param {number} D @returns {Map<any, ({ past: number, key: string } | null)[]>}
 */
function meeting(runs, R, D) {
  const reach = D + 120, lines = runs.map((r) => { const F = (r.hip?.R ?? R).F, c = placeOf(r, D).centre; return { r, z: r.z, p: F.xy(r.u, c), q: F.xy(r.v, c) }; });
  const end = (me, p, q) => {   // the end p of the run from q
    const k = Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]) ? 0 : 1, d = Math.sign(p[k] - q[k]);
    for (const o of lines) {
      if (o === me || o.r.dormer || me.r.dormer || Math.abs(o.z - me.z) > 40 || Math.abs(o.p[k] - o.q[k]) > 1) continue;
      const past = (o.p[k] - p[k]) * d, side = Math.min(...[o.p, o.q].map((x) => Math.abs(x[1 - k] - p[1 - k])));
      if (Math.abs(past) < reach && side < reach) return { past, key: [0, 1].map((i) => Math.round((i === k ? o.p[k] : p[1 - k]) / 10)).join() };
    }
    return null;
  };
  return new Map(lines.map((x) => [x.r, [end(x, x.p, x.q), end(x, x.q, x.p)]]));
}

/** The roof context R in the frame whose ridge runs along x or y (roofplan.js frameOf). @param {any} b @param {any} R @param {'x'|'y'} ridge */
function turnedTo(b, R, ridge) {
  const F = frameOf(ridge);
  return { ...R, F, A: axes(b, { u: F.along, v: F.across }) };
}

/** The middle of the gutter across the eaves, and its rim just under the line of the roof surface. */
const placeOf = (r, D) => ({ centre: r.c + r.sd * (22 + 8 + D / 2), rim: r.z + Math.min(0, r.build * Math.hypot(1, r.tan) - r.tan * (D + 30) - 10) });

/** The downpipes of a gutter along the wall to the ground: outlet, two bends back to the wall, clips, shoe. @returns {number[]} */
function wallPipes(c, r) {
  const { h, top, R, G, D, P, lo, zGround, item, price } = c;
  const { b } = h, { centre, rim } = placeOf(r, D), len = r.v - r.u, facade = facadeOf(top, r), face = facade + r.sd * (lo + 30 + P / 2);
  const wall = [Math.min(...top.strips.map((x) => x.a0)), Math.max(...top.strips.map((x) => x.a1))];
  // over an overhang past a gable (lookout.js) the pipe comes down the wall below: within the ground storey
  if (h.floor?.look && !r.hip) { const ga = h.outline.map((p) => R.F.ac(p)[0]); wall[0] = Math.max(wall[0], Math.min(...ga)); wall[1] = Math.min(wall[1], Math.max(...ga)); }
  // clear of the corner board at the end of the wall (its width past the frame, half the pipe and a brush between, practice)
  const C = h.rules.framing.corner_boards, end = Math.max(150, (C?.width ?? 0) + P / 2 + 10);
  // under an overhang the pipe runs on down the wall below, back under the soffit: clear of its openings as well
  const back0 = underOverhang(h, R, r), opens = [...openingsAlong(h, R, facade), ...(back0 > 400 ? openingsAlong(h, R, facade - r.sd * back0) : [])];
  const places = pipePlaces(r, Math.max(1, Math.ceil(len / G.max_per_pipe_mm)), wall, opens, P, end);
  for (const p of places) {
    if (!p.ok) b.message('warning', `Downpipe at the ${r.dormer ? `dormer ${r.dormer}` : 'eaves'}: no free wall beside the windows and doors below it; the pipe is drawn in front of one – move the opening or lead the pipe round it.`, 'roof.downpipe');
    // over a lean-to roof (leanto.js) the downpipe of the main roof ends on its covering, on a shoe, 100 mm above it
    const onLean = leanUnder(h, r, face), toGround = c.ground && onLean == null;
    const off = Math.abs(centre - face), zDrop = rim - D / 2 - 60, zBend = zDrop - off * Math.tan((20 * Math.PI) / 180), zEnd = onLean ?? (h.terrain ? groundNear(h, R.F.xy(p.a, face, 0)) : zGround) + (toGround ? 0 : G.shoe_above_ground_mm);
    // under an overhang of the upper storey (overhang.js) two more bends under the soffit take the pipe back to the wall below
    const back = back0, zS = h.floor ? h.floor.z0 - 300 : 0, under = back ? [[p.a, face, zS], [p.a, face - r.sd * back, zS - back * Math.tan((20 * Math.PI) / 180)]] : [];
    const down = zBend - zEnd - (back ? back * Math.tan((20 * Math.PI) / 180) : 0);
    pipe(b, R, [[p.a, centre, rim - D / 2 + 5], [p.a, centre, zDrop], [p.a, face, zBend], ...under, [p.a, face - r.sd * back, zEnd]], P);
    if (back) { item(`downpipe_bend_${P}`, 2, 'under the overhang, back to the wall below'); item(`downpipe_offset_${P}`, Math.ceil(back / 950), 'cut to the overhang of the upper storey'); }
    for (const l of cover(down, G.pipe_lengths[P], (x) => price(`downpipe_${P}_${x}`))) item(`downpipe_${P}_${l}`, 1, `one per ${G.max_per_pipe_mm / 1000} m of gutter`);
    item(`gutter_outlet_${D}`, 1); item(`downpipe_bend_${P}`, 2, 'from the outlet back to the wall'); item(`downpipe_offset_${P}`, Math.ceil(off / 950), 'cut to the overhang');
    item(`downpipe_clip_${P}`, Math.max(2, Math.ceil(down / G.clip_spacing_mm) + 1), `at most ${G.clip_spacing_mm} mm apart`);
    if (c.leaf) item('gutter_leaf_guard', 1, 'in the outlet');
    // into the ground: along the facade to the nearer corner of the house, then out from the house (estimate)
    if (toGround) {
      const k = p.a - wall[0] < wall[1] - p.a ? 0 : 1, ca = wall[k], cf = face + r.sd * 300;    // 300 out from the facade, past the frost insulation's edge stone
      c.ground.n++; c.ground.mm += Math.abs(p.a - ca) + G.ground.out_mm;
      // the route on the site plan: along the facade to the nearer corner, then out from the house (an estimate)
      (c.ground.routes ??= []).push([R.F.xy(p.a, cf), R.F.xy(ca + (k ? 300 : -300), cf), R.F.xy(ca + (k ? 300 : -300), cf + r.sd * (G.ground.out_mm - 300))]);
    } else item(`downpipe_shoe_${P}`, 1, onLean != null ? 'on the lean-to roof: the water runs on into its gutter' : '');
  }
  return places.map((p) => p.a);
}

/** Over the covering of a lean-to roof in front of the facade (leanto.js): the height the downpipe of run r ends at (100 mm above it), else null. */
function leanUnder(h, r, face) {
  const L = (h.leans ?? []).find((x) => !x.across && r.sd === -x.sg);
  if (!L || r.lean || r.dormer) return null;
  const x = (face - L.ce) * L.sg;
  return x > -L.ov && x < L.xh ? L.U(Math.min(x, L.xh)) + (L.hr + L.build) / L.ca + 100 : null;
}

/** How far the facade under the eaves run r stands out past the ground storey below it (an overhang, overhang.js), mm. */
function underOverhang(h, R, r) {
  if (!h.floor?.over) return 0;
  // the facade of the ground storey under the run: the wall across the slope it overlaps, nearest under the upper one (an L)
  const P = h.outline.map((p) => R.F.ac(p)), top = facadeOf(h.levels.at(-1), r);
  const cs = P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return Math.abs(p[1] - q[1]) < 1 && Math.min(p[0], q[0]) < Math.max(r.u, r.v) - 1 && Math.max(p[0], q[0]) > Math.min(r.u, r.v) + 1 && r.sd * (top - p[1]) > -1 ? [p[1]] : []; });
  if (!cs.length) return 0;
  const below = r.sd < 0 ? Math.min(...cs) : Math.max(...cs);
  return Math.max(0, Math.round(r.sd * (top - below)));
}

/** The downpipe of a dormer: back to the corner board of its front, down it, and with a bend into the end of the gutter of the eaves beside it. */
function dormerPipe({ h, top, R, G, D, P, lo, item, price, leaf }, r) {
  const { centre, rim } = placeOf(r, D), t = r.into, left = Math.abs(t.v - r.u) < Math.abs(t.u - r.v), k = left ? -1 : 1, edge = left ? t.v : t.u, a = edge - k * 40;
  const to = placeOf(t, D), face = facadeOf(top, r) + r.sd * (lo + 30 + P / 2), zDrop = rim - D / 2 - 60, off = Math.abs(centre - face), fall = Math.tan((20 * Math.PI) / 180);
  const zIn = to.rim + 30, zOut = zIn + Math.hypot(160, Math.abs(to.centre - face)) * fall, zBend = zDrop - off * fall;
  pipe(h.b, R, [[a, centre, rim - D / 2 + 5], [a, centre, zDrop], [a, face, zBend], [a, face, zOut], [edge + k * 120, to.centre, zIn], [edge + k * 120, to.centre, zIn - 60]], P);
  for (const l of cover(zBend - zOut, G.pipe_lengths[P], (x) => price(`downpipe_${P}_${x}`))) item(`downpipe_${P}_${l}`, 1, 'dormer: into the gutter beside it');
  item(`gutter_outlet_${D}`, 1); item(`downpipe_bend_${P}`, 4, 'dormer: to its front and out to the gutter'); item(`downpipe_offset_${P}`, 2, 'cut to the overhang'); item(`downpipe_clip_${P}`, 2, 'on the corner board of the dormer');
  if (leaf) item('gutter_leaf_guard', 1, 'in the outlet');
  return a;
}

/**
 * The stormwater connection of the downpipes on the wall: a cleaning funnel and a sleeve on a bend, the pipe in the ground
 * along the facade to the corner and out, then one collector to the soakaway (core/plot.js soakawayOf): the longest way
 * there as an L clear of the house, the other pipes joining it straight. The soakaway of cassettes for the roof area
 * (`m2`; 11 m² a cassette where the ground drains well, the seller's figure) in a geotextile wrap.
 */
function groundPipes({ h, G, item, ground }, m2) {
  if (!ground.n) return;
  item('downpipe_ground_funnel', ground.n, 'at the foot of each downpipe on the wall, on the pipe in the ground');
  item('downpipe_ground_sleeve', ground.n, 'the downpipe into the funnel');
  item('ground_bend_110', ground.n, 'from the pipe in the ground up to the funnel');
  const soak = soakawayOf(h.outline, h.project), col = collector(h.outline, (ground.routes ?? []).map((r) => r.at(-1)), soak), mm = ground.mm + col.mm;
  ground.collector = col.lines; ground.soakaway = soak;
  item('ground_bend_110', col.bends, 'where the collector turns and the pipes join it');
  item('stormwater_110_3000', Math.ceil(mm / 3000), `stormwater: ${(ground.mm / 1000).toFixed(1)} m along the facades to the corners and out, ${(col.mm / 1000).toFixed(1)} m to the soakaway, as on the site plan`);
  const S = G.ground.soakaway, n = Math.max(S.min, Math.ceil(m2 / S.m2_per_cassette));
  item('soakaway_cassette', n, `soakaway for ${m2.toFixed(0)} m² of roof (${S.m2_per_cassette} m² a cassette where the ground drains well: test it, or ask the municipality)`);
  item('soakaway_end', 2, 'the ends of the row of cassettes, one cut for the pipe');
  item('soakaway_clip', 2 * (n - 1), 'between the cassettes');
  h.b.quantity('geotextile', n * S.wrap_m2, 'round the soakaway');
}

/**
 * The collector from the ends of the pipes out from the house to the soakaway: the longest way as an L that keeps 0.5 m
 * clear of the house (the first of the two that does, else straight), each other end to the nearest point of what is
 * laid, straight or with one bend, clear of the house. @returns {{ lines: number[][][], mm: number, bends: number }}
 */
function collector(outline, ends, soak) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), box = [Math.min(...xs) - 500, Math.min(...ys) - 500, Math.max(...xs) + 500, Math.max(...ys) + 500];
  const hits = (a, b) => Math.max(a[0], b[0]) > box[0] && Math.min(a[0], b[0]) < box[2] && Math.max(a[1], b[1]) > box[1] && Math.min(a[1], b[1]) < box[3];
  const len = (w) => w.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - w[i][0], q[1] - w[i][1]), 0);
  const way = (e) => [[e, [soak[0], e[1]], soak], [e, [e[0], soak[1]], soak]].find((w) => !hits(w[0], w[1]) && !hits(w[1], w[2])) ?? [e, soak];
  const sorted = [...ends].sort((p, q) => len(way(q)) - len(way(p)));
  if (!sorted.length) return { lines: [], mm: 0, bends: 0 };
  const main = way(sorted[0]), lines = [main];
  // each other end to the nearest point of what is laid: straight, or with one bend where straight would cross the house
  const foot = (p, a, q) => { const d = [q[0] - a[0], q[1] - a[1]], l2 = d[0] ** 2 + d[1] ** 2, f = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0; return [a[0] + d[0] * f, a[1] + d[1] * f]; };
  for (const e of sorted.slice(1)) {
    const ways = lines.flatMap((w) => w.slice(1).flatMap((q, i) => { const f = foot(e, w[i], q); return [[e, f], [e, [f[0], e[1]], f], [e, [e[0], f[1]], f]]; }))
      .filter((w) => w.slice(1).every((q, i) => !hits(w[i], q))).map((w) => w.filter((q, i) => i === 0 || Math.hypot(q[0] - w[i - 1][0], q[1] - w[i - 1][1]) > 1));
    const best = ways.sort((p, q) => len(p) - len(q))[0] ?? way(e);
    if (best.length > 1) lines.push(best);
  }
  return { lines, mm: lines.reduce((s, w) => s + len(w), 0), bends: lines.reduce((n, w) => n + w.length - 2, 0) + sorted.length - 1 };
}

/**
 * The gutter brackets (*rännkrokar*) where they are counted: from `u0` over `len` mm, the outer ones `bracket_end_mm`
 * from the ends, evenly at most `bracket_spacing_mm` apart. A strip under the half round and up the back to the fascia.
 * @returns {number} how many
 */
function brackets(b, R, r, u0, len, centre, rim, D, G) {
  const e = G.bracket_end_mm, n = Math.ceil((len - 2 * e) / G.bracket_spacing_mm) + 1, step = n > 1 ? (len - 2 * e) / (n - 1) : 0, A = R.A, W = 25, T = 4;
  const at = (k, rad) => { const w = Math.PI + (k * Math.PI) / 4; return [centre + Math.cos(w) * rad, rim + Math.sin(w) * rad]; };
  const back = centre - r.sd * (D / 2 + 2), legs = [[back, rim], [back - r.sd * T, rim], [back - r.sd * T, rim + 40], [back, rim + 40]];
  for (let i = 0; i < n; i++) {
    const a = u0 + e + i * step - W / 2, kg = 0.05;
    const piece = (pts, tan) => b.shape({ name: `Gutter bracket ${D} mm`, role: ROLE.gutter, poly: pts.map((p) => A.p(a, ...p)), n: norm(A.d(1, 0, 0)), axis: norm(A.d(0, ...tan)), t: W, colour: STEEL, layer: 'roof', kg });
    for (let k = 0; k < 4; k++) {
      const p = at(k, D / 2 + 2), q = at(k + 1, D / 2 + 2);
      piece([p, q, at(k + 1, D / 2 + 2 + T), at(k, D / 2 + 2 + T)], [q[0] - p[0], q[1] - p[1]]);
    }
    piece(legs, [0, 1]);
  }
  return n;
}

/** The gutter as the half round of four strips. */
function gutter(b, R, r, centre, rim, D) {
  const A = R.A, at = (k) => { const w = Math.PI + (k * Math.PI) / 4; return [centre + (Math.cos(w) * D) / 2, rim + (Math.sin(w) * D) / 2]; };
  for (let k = 0; k < 4; k++) {
    const p = at(k), q = at(k + 1), w = Math.PI + ((k + 0.5) * Math.PI) / 4;
    b.shape({ name: `Gutter ${D} mm`, role: ROLE.gutter, poly: [A.p(r.u, ...p), A.p(r.v, ...p), A.p(r.v, ...q), A.p(r.u, ...q)], n: norm(A.d(0, Math.cos(w), Math.sin(w))), axis: R.F.along, t: 2, colour: STEEL, layer: 'roof', kg: ((r.v - r.u) / 1000) * 0.45 });
  }
}

/** A downpipe through the points [along, across, z]. */
function pipe(b, R, pts, P) {
  const A = R.A;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], d = pts[i + 1].map((x, k) => x - p[k]), len = Math.hypot(...d), t = norm(d), q = norm(cross(t, [0, 1, 0])), w = cross(t, q);
    const poly = Array.from({ length: SIDES }, (_, k) => { const f = (2 * Math.PI * (k + 0.5)) / SIDES, x = (Math.cos(f) * P) / 2, y = (Math.sin(f) * P) / 2; return A.p(...p.map((v, j) => v + q[j] * x + w[j] * y)); });
    b.shape({ name: `Downpipe ${P} mm`, role: ROLE.downpipe, poly, n: norm(A.d(...t)), axis: norm(A.d(...q)), t: len, colour: STEEL, layer: 'roof', kg: (len / 1000) * 1.6 });
  }
}
