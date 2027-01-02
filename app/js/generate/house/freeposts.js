// Free-standing posts (*fristående stolpar*) under a ridge beam or purlin where no wall across the ridge is there to
// carry it (ridgebeam.js lineBeam): a glulam post standing in the room on a post base on the slab, a pad under the slab
// (slab.js); under an upper storey the post of a wall above goes on down through the floor (squash blocks,
// floorparts.js) as a post of the ground storey. A proposal of the generator, said with an info line: a wall across
// there carries the beam as well.
import { onTimberFloor } from '../../core/ground.js';
import { insidePoly } from '../../core/furnishplan.js';
import { stud, studPack } from '../../structure/timber.js';
import { refOf } from './plan.js';
import { ROLE } from '../../core/roles.js';
import { result } from './bracing.js';

/** Free posts are possible: on a slab (over a crawl space the floor cannot carry a post). */
export const canFree = (h) => !onTimberFloor((h.levels?.[0] ?? h).project);

/** The roof stands on the ground storey (a free post in its rooms stands on the slab, not on a floor). */
export const onGround = (h) => (h.z ?? 0) < 1;

/** The name of the room at a point of the plan, or ''. */
export function roomAt(h, P) {
  const r = (h.levels?.[0] ?? h).project.building.rooms?.find((x) => x.poly && insidePoly(P, x.poly));
  return r?.name ?? '';
}

/**
 * The door whose way through a post at P (half: half its size, mm) stands in: in front of or behind the opening, less than 900 mm
 * (or the leaf) from the wall – or null. Doors of the ground storey, where the free posts stand.
 */
export function doorAt(h, P, half = 120) {
  const g = h.levels?.[0] ?? h;
  return (g.project.building.openings ?? []).find((o) => {
    const w = o.kind === 'door' && g.walls.find((x) => x.id === o.wall); if (!w) return false;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), d = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], u = (P[0] - w.a[0]) * d[0] + (P[1] - w.a[1]) * d[1], off = Math.abs((P[0] - w.a[0]) * d[1] - (P[1] - w.a[1]) * d[0]);
    return Math.abs(u - L / 2 - o.centre) < o.width / 2 + half + 50 && off < Math.max(900, Math.min(o.width, 1000)) + half;
  }) ?? null;
}

/**
 * Up to two free posts that split the longest spans of a beam along the strip at c (sup: its supports along a), each in
 * the middle of its span or as near as is 200 mm clear of the line of every wall; pick(sup) sizes the beam. The first set of posts
 * with which it passes: { sup, beam, free: [a…] }, or null.
 */
export function addFree(h, R, s, c, sup, pick) {
  const walls = (h.levels?.[0] ?? h).walls, clear = (a) => {
    const P = R.F.xy(a, c);
    return walls.every((w) => { const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d), u = ((P[0] - w.a[0]) * d[0] + (P[1] - w.a[1]) * d[1]) / L, off = Math.abs((P[0] - w.a[0]) * d[1] - (P[1] - w.a[1]) * d[0]) / L; return off > 200 || u < -200 || u > L + 200; });
  };
  let at = [...sup], free = [];
  for (let k = 0; k < 2; k++) {
    const i = at.slice(1).reduce((m, a, j) => (a - at[j] > at[m + 1] - at[m] ? j : m), 0), mid = Math.round((at[i] + at[i + 1]) / 100) * 50;
    const can = [0, 300, -300, 600, -600].map((d) => mid + d).filter((x) => x > at[i] + 900 && x < at[i + 1] - 900 && clear(x)), a = can.find((x) => !doorAt(h, R.F.xy(x, c))) ?? can[0];   // out of the way of a door where it can
    if (a == null) return null;
    at = [...at, a].sort((p, q) => p - q); free = [...free, a];
    const beam = pick(at);
    if (beam?.ok) return { sup: at, beam, free };
  }
  return null;
}

/**
 * Inner walls whose frame cannot carry the post of the beam (a partition of 45 × 70 under heavy snow: even the most
 * studs side by side crush the bottom plate or buckle, EN 1995-1-1 6.1.5, 6.3.2): the post moves 250 mm beside the
 * wall, free-standing on the slab, to the side of the longer span – to the other side or further on where it would stand in
 * the way through a door. Returns { sup, beam, free, moved } or null.
 */
export function besideWeak(h, R, s, c, sup, inner, beam, pick) {
  const S = h.rules.structure, at = (a) => sup.indexOf(a), share = (a) => { const i = at(a); return ((a - sup[i - 1]) + (sup[i + 1] - a)) / 2; };
  const weak = inner.filter(({ w, a }) => {
    if (at(a) < 1) return false;
    const [ts, depth] = refOf(w).stud.split('x').map(Number), N = (beam.load.uls * share(a)) / 1000;
    return !studPack(S, { cls: h.b.cat.calcClass(refOf(w).stud), ts, depth, L: h.H - (h.z ?? 0) - 2 * ts, N, serviceClass: h.loads.serviceClass, duration: S.snow.duration, nMin: 2, nMax: S.post.max_studs }).r.ok;
  });
  if (!weak.length) return null;
  const walls = (h.levels?.[0] ?? h).walls, clear = (a) => {
    const P = R.F.xy(a, c);
    return walls.every((w) => { const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d), u = ((P[0] - w.a[0]) * d[0] + (P[1] - w.a[1]) * d[1]) / L, off = Math.abs((P[0] - w.a[0]) * d[1] - (P[1] - w.a[1]) * d[0]) / L; return off > 200 || u < -200 || u > L + 200; });
  };
  // first out of the way of every door; where the beam does not reach that far, beside the wall all the same (freeSupport warns)
  for (const open of [true, false]) {
    const moved = weak.map(({ w, a }) => {
      const i = at(a), dir = sup[i + 1] - a > a - sup[i - 1] ? 1 : -1, to = (open ? [250, 500, 750, 1000, 1250, 1500] : [250]).flatMap((d) => [a + dir * d, a - dir * d]);
      return { w, a, to: to.find((x) => x > sup[i - 1] + 300 && x < sup[i + 1] - 300 && clear(x) && !(open && doorAt(h, R.F.xy(x, c)))) };
    });
    if (moved.some((x) => x.to == null)) continue;
    const next = sup.map((a) => moved.find((x) => x.a === a)?.to ?? a), b2 = pick(next);
    if (b2?.ok) return { sup: next, beam: b2, free: moved.map((x) => x.to), moved };
  }
  return null;
}

/**
 * The glulam post of a free support: the smallest section at least 90 wide and as deep as the beam is wide that passes
 * as a column free over its length L (mm) under N (kN, design; EN 1995-1-1 6.3.2 by stud()).
 */
export function freePost(h, glulam, beamWidth, L, N) {
  const S = h.rules.structure, ok = (g) => stud(S, { cls: h.b.cat.glulamClass(), b: Math.max(g.width, g.depth), h: Math.min(g.width, g.depth), L, serviceClass: h.loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }] }).ok;
  const cands = glulam.filter((g) => g.width >= 90 && g.depth >= beamWidth).sort((p, q) => p.width * p.depth - q.width * q.depth);
  return cands.find(ok) ?? cands.at(-1);
}

/** The wall of the ground storey in whose frame a post (width along w, depth across it) at P would stand, or undefined. */
function inFrame(h, w, P, post) {
  return h.walls.find((x) => {
    const r = [P[0] - x.a[0], P[1] - x.a[1]], u = r[0] * x.u[0] + r[1] * x.u[1], off = Math.abs(r[0] * x.u[1] - r[1] * x.u[0]), along = Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) > 0.99;
    const [du, dv] = along ? [post.width / 2, post.depth / 2] : [post.depth / 2, post.width / 2];
    return off < refOf(x).t / 2 + dv && u > -du && u < x.len + du;
  });
}

/**
 * The post would stand in the frame of wall x below without standing on it (beside its line, or at the very end of a wall in line): refused,
 * with what to change. The corner of two walls takes no pack of studs of its own there, and the post cannot move: it stands under the load.
 */
function besideWall(h, w, p, P, x) {
  const r = [P[0] - x.a[0], P[1] - x.a[1]], off = Math.round(Math.abs(r[0] * x.u[1] - r[1] * x.u[0])), along = Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) > 0.99, purlin = /^purlin/.test(p.wall);
  const way = p.jack ? `make opening ${p.jack} in wall ${w.id} narrower or move it: the post of the beam then stands on the wall below, not beside the opening` : `${purlin ? 'choose another number of purlins (Roof → Purlins), or ' : ''}move the walls below so that one of them stands under the post, or so that it stands clear of them`;
  h.b.message('error', `${purlin ? 'Purlin' : 'Ridge beam'}: the post on wall ${w.id} of the upper storey comes down at (${P.map(Math.round).join(', ')}), ${along ? `at the very end of wall ${x.id}` : `${off} mm beside the line of wall ${x.id}`}: not on that wall and not free of it, so no post can stand there. Change it: ${way}, or choose trusses.`, 'storey.postWall');
}

/**
 * A post of an upper wall with no wall under it in the ground storey (index.js postsDown): it goes on down as a
 * free-standing glulam post from the slab to the underside of the floor, squash blocks over it in the floor zone under
 * the wall (the joists stand aside, floorgeom.js positions), a pad under it (slab.js). Recorded on the ground storey.
 */
export function postBelow(h, hU, w, p, P, N, G, Q) {
  const fl = h.floor, t = Number((w.layers?.find((l) => l.role === 'loadbearing' || l.kind === 'frame')?.stud ?? '45x95').split('x')[1]);
  const glulam = h.b.cat.sections(['glulam']).map((x) => x.split('x').map(Number)).map(([width, depth]) => ({ width, depth, section: `${width}x${depth}` }));
  const post = freePost(h, glulam, t, fl.z0, N), wall = inFrame(h, w, P, post);
  if (wall) return besideWall(h, w, p, P, wall);
  const name = `${p.wall.replace(/ on wall \S+$/, '')}, free-standing in the ground storey`;
  (h.freePosts ??= []).push({ at: P, name, N, G, Q, pw: post.width, pd: post.depth });
  (h.floorPosts ??= []).push({ at: P, u: w.u, v: w.v, half: p.half, t, post, name, upper: w.id, N });
  const room = roomAt(h, P);
  h.b.message('info', `${/^purlin/.test(p.wall) ? 'Purlin' : 'Ridge beam'}: the post on wall ${w.id} of the upper storey has no wall under it in the ground storey – it goes on down as a free-standing limträ post ${post.width} × ${post.depth} at (${P.map(Math.round).join(', ')})${room ? ` in ${room}` : ''}, on a post base on the slab, with squash blocks in the floor over it (a wall of at least ${h.rules.structure.purlin.min_wall_below_mm} mm there carries it as well).`, 'storey.freePost');
}

/**
 * The parts of the posts of postBelow: the squash blocks in the floor zone (grain vertical, between the joists that
 * stand aside) and the glulam post under them on its post base, the post checked as a column. Returns the cuts of
 * the floor for the joists (floorparts.js).
 */
export function floorPostParts(h, fl) {
  const { b } = h, cuts = [], S = h.rules.structure;
  for (const q of h.floorPosts ?? []) {
    const n = Math.max(2, Math.round((2 * q.half) / 45)), u0 = -(n * 45) / 2, G = (u, v) => [q.at[0] + q.u[0] * u + q.v[0] * v, q.at[1] + q.u[1] * u + q.v[1] * v];
    const pts = [G(u0, -q.t / 2), G(-u0, q.t / 2)].map(fl.F.ac), pw = Math.min(q.post.width, q.post.depth), pd = Math.max(q.post.width, q.post.depth);
    cuts.push({ a0: Math.min(pts[0][0], pts[1][0]), a1: Math.max(pts[0][0], pts[1][0]), c0: Math.min(pts[0][1], pts[1][1]), c1: Math.max(pts[0][1], pts[1][1]), inner: true });
    const ext = (A0, A1, z0, z1) => [[Math.min(A0[0], A1[0]), Math.min(A0[1], A1[1]), z0], [Math.max(A0[0], A1[0]), Math.max(A0[1], A1[1]), z1]];
    for (let k = 0; k < n; k++) {
      const [lo, hi] = ext(G(u0 + k * 45, -q.t / 2), G(u0 + (k + 1) * 45, q.t / 2), fl.z0, fl.z0 + fl.depth);
      b.box({ name: 'Squash block', role: ROLE.squashBlock, section: `45x${q.t}`, min: lo, max: hi, groups: ['structural'], origin: 'rule:storey.squashBlock', element: `storey/squash/free/${q.upper}/${Math.round(q.at[0])}/${Math.round(q.at[1])}/${k}`, note: `over the free-standing post under wall ${q.upper}: grain vertical, the post load through the floor` });
      // over the post: screwed down into its head (before the floor board goes on); beside it: into the next block
      const uc = u0 + k * 45 + 22.5;
      if (Math.abs(uc) < pw / 2) for (const dv of [-q.t / 4, q.t / 4]) { const e = G(uc, dv); b.screw({ pos: [e[0], e[1], fl.z0 + fl.depth], dir: [0, 0, -1], through: fl.depth, receive: fl.z0, penetration: 80, type: 'structural_screw_8', label: 'squash block – free-standing post (from above, before the floor board)' }); }
      else { const s = -Math.sign(uc), e = G(uc - s * 22.5, 0); b.screw({ pos: [e[0], e[1], fl.z0 + fl.depth / 2], dir: [q.u[0] * s, q.u[1] * s, 0], through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'squash block – the next one' }); }
    }
    // the post: its width along the wall, from the slab to the underside of the floor; a post base at the foot
    const [lo, hi] = ext(G(-pw / 2, -pd / 2), G(pw / 2, pd / 2), 0, fl.z0);
    b.box({ name: 'Post (free-standing)', role: ROLE.purlinPost, section: q.post.section, min: lo, max: hi, groups: ['glulam'], origin: 'rule:storey.freePost', element: `storey/freePost/${q.upper}/${Math.round(q.at[0])}/${Math.round(q.at[1])}`, note: `under ${q.name.replace(/, free-standing in the ground storey$/, '')}: on a post base on the slab, squash blocks over it in the floor` });
    b.hardware({ id: 'pier_bracket', pos: [q.at[0], q.at[1], 0], n: [0, 0, 1], axis: [q.u[0], q.u[1], 0], size: [pw + 10, pd + 10, 3], label: 'post base, 2 expansion anchors', note: 'under a free-standing post of the ground storey, on the slab over its pad' });
    for (const sd of [-1, 1]) b.angleBracket({ c: [q.at[0] + q.v[0] * sd * pd / 2, q.at[1] + q.v[1] * sd * pd / 2, fl.z0], nA: [q.v[0] * sd, q.v[1] * sd, 0], nB: [0, 0, 1], note: 'free-standing post – squash blocks in the floor' });
    const r = stud(S, { cls: h.b.cat.glulamClass(), b: pd, h: pw, L: fl.z0, serviceClass: h.loads.serviceClass, combos: [{ name: 'snow', N: q.N, q: 0, duration: S.snow.duration }] });
result(b, 'stud', `Post under ${q.name.replace(/, free-standing in the ground storey$/, '')} (free-standing, ground storey)`, `limträ ${pw} × ${pd} ${h.b.cat.glulamClass()}, ${Math.round(fl.z0)} mm, N = ${q.N.toFixed(1)} kN`, r.checks, 'a wall under the post, or ask the engineer.', 'strength.stud');
  }
  return cuts;
}
