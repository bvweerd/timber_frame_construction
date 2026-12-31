// A beam under the intermediate floor instead of a wall (*bärlina* on posts, `wall.beam`, docs/foundation.md): the line of an
// inner wall of the ground storey without the wall; in a house of one storey under the ceiling joists of rafters with the
// ceiling as tie (ceilingtie.js), with the storage floor of the attic on them. The joists lie on a glulam beam that hangs under the floor, on glulam
// posts from the slab: one at each end, and up to max_posts between where no section passes in one span. Where walls stand
// in the line or meet it, the beam ends at them with a post on each side; nothing is cut into a wall. The posts stand on
// post bases with a pad under the slab each (slab.js, freePosts). 
// With wall.beam 'hidden' the beam lies in the floor, its top flush with the joists, which hang against it in joist
// hangers (floorparts.js piece); it runs on over the light walls that cross it, its posts beside them.
// Checked: the beam under the line load of the floor and
// what stands on it above, its bearing on the posts, the posts as columns. The engineer confirms it.
import { sizeMember } from '../../structure/members.js';
import { lineLoad } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { ROLE } from '../../core/roles.js';
import { canFree, freePost } from './freeposts.js';
import { FLOOR } from './floorgeom.js';
import { beamOverPiers } from './crawlload.js';
import { result } from './bracing.js';
import { percentOf } from '../../core/rounding.js';

/** Half the width of the lane under the line that must be clear of walls (mm). */
const LANE = 60;

/** The beams of the ground storey as support lines of the joists (storey.js sizeFloor): { w, c, a0, a1, tw }. */
export function beamLines(h, F) {
  return (h.beams ?? []).flatMap((w) => {
    const A = F.ac(w.a), B = F.ac(w.b);
    if (Math.abs(A[1] - B[1]) < 1) { w.loadBearing = true; return [{ w, c: A[1], a0: Math.min(A[0], B[0]), a1: Math.max(A[0], B[0]), tw: 90 }]; }
    h.b.message('error', `Beam ${w.id} runs along the floor joists: it carries nothing. Turn it across the joists, or make it a wall again.`, 'storey.beam');
    return [];
  });
}

/** Does a set of lines at one place cover a0–a1 together? */
export function covers(lines, a0, a1) {
  let at = a0 + 1;
  for (const l of [...lines].sort((p, q) => p.a0 - q.a0)) if (l.a0 <= at) at = Math.max(at, l.a1);
  return at > a1 - 1;
}

/** The stretches [u0, u1] of a beam line that a wall stands in, joined. */
function taken(h, w) {
  const n = [-w.u[1], w.u[0]], uv = (p) => [(p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1], (p[0] - w.a[0]) * n[0] + (p[1] - w.a[1]) * n[1]], out = [];
  for (const x of h.walls) {
    const p = Math.min(...x.layers.map((l) => l.p)), q = Math.max(...x.layers.map((l) => l.q));
    const k = [[0, p], [x.len, p], [x.len, q], [0, q]].map(([u, v]) => uv([x.a[0] + x.u[0] * u + x.v[0] * v, x.a[1] + x.u[1] * u + x.v[1] * v]));
    const us = k.map((y) => y[0]), vs = k.map((y) => y[1]);
    if (Math.max(...vs) <= -LANE || Math.min(...vs) >= LANE || Math.max(...us) <= 0 || Math.min(...us) >= w.len) continue;
    out.push({ u0: Math.min(...us), u1: Math.max(...us), exterior: x.exterior, id: x.id, across: Math.max(...vs) > LANE && Math.min(...vs) < -LANE });
  }
  return out.sort((x, y) => x.u0 - y.u0);
}

/** The free stretches of the line between the walls: the beams to build. In the floor it passes over the walls that cross it. */
function pieces(h, w) {
  const out = [], stop = taken(h, w).filter((t) => w.beam !== 'hidden' || t.exterior || t.u1 - t.u0 > 400); let at = 0;
  for (const t of [...stop, { u0: w.len, u1: w.len }]) { if (t.u0 - at > 1) out.push([at, Math.min(t.u0, w.len)]); at = Math.max(at, t.u1); }
  return out;
}

/**
 * Size the beams and their posts, and put the posts on the slab (h.freePosts). Before slab(); after the loads of the
 * upper storey are known. Records h.floorBeams for the parts and the drawings.
 */
export function sizeBeams(h, fl) {
  const { b, rules, loads } = h, S = rules.structure, P = S.floor_beam, I = fl.ceiling ? S.imposed.loft : S.imposed.floor;
  h.floorBeams = []; fl.flush = [];
  for (const w of h.beams ?? []) {
    // in the floor: as deep as the joists, planed down by a few mm where the section is a little deeper
    const hid = w.beam === 'hidden', hj = fl.depth, most = hid ? hj : Infinity;
    if (hid && (fl.ceiling || fl.tie || fl.attic)) { b.message('error', `Beam ${w.id}: the joists tie the roof together here and run through – a beam hidden in the floor would cut them; put it under the joists.`, 'storey.beam'); continue; }
    if (fl.ceiling) {
      if (!w.carriesCeiling) b.message('error', `Beam ${w.id} carries no ceiling joists: it must run along the ridge under them, at least 300 mm from the eaves walls.`, 'storey.beam');
      if (!w.carriesCeiling) continue;
    } else if (!fl.groups.some((g) => g.sup.slice(1, -1).some((c) => Math.abs(c - fl.F.ac(w.a)[1]) < 1) && Math.min(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) < g.a1 - 1 && Math.max(fl.F.ac(w.a)[0], fl.F.ac(w.b)[0]) > g.a0 + 1)) {
      if (Math.abs(fl.F.ac(w.a)[1] - fl.F.ac(w.b)[1]) < 1) b.message('error', `Beam ${w.id} does not carry the joists: together with walls on its line it must run from outer wall to outer wall (at least 600 mm from the walls beside it).`, 'storey.beam');
      continue;
    }
    if (!canFree(h)) { b.message('error', `Beam ${w.id}: its posts stand on a slab; over a crawl space they are not generated – choose a slab, or a wall with a wide passage.`, 'storey.beam'); continue; }
    const line = h.lineLoads(w), stock = b.cat.sections(['glulam']).map((x) => x.split('x').map(Number)).map(([width, depth]) => ({ kind: 'glulam', width, depth, section: `${width}x${depth}`, groups: ['glulam'], cls: h.b.cat.glulamClass() }));
    const glulam = stock.flatMap((g) => (g.depth <= most ? [g] : g.depth <= most + P.plane_mm ? [{ ...g, depth: most }] : []));
    // beside the stairs opening: no wider than the stairs leave free
    const st = fl.stairs?.rect, uv = st ? [[st[0], st[1]], [st[2], st[1]], [st[2], st[3]], [st[0], st[3]]].map((p) => [(p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1], (p[1] - w.a[1]) * w.u[0] - (p[0] - w.a[0]) * w.u[1]]) : [], V = uv.map((x) => x[1]);
    const beside = st && Math.max(...uv.map((x) => x[0])) > 0 && Math.min(...uv.map((x) => x[0])) < w.len, room = beside && Math.min(...V) * Math.max(...V) > 0 ? 2 * Math.min(...V.map(Math.abs)) : Infinity;
    const fits = glulam.filter((g) => g.width >= P.min_width_mm && g.width <= Math.min(P.max_width_mm, Math.max(P.min_width_mm, room)) && (hid || h.H - g.depth >= P.min_clear_mm)).sort((p, q) => p.width * p.depth - q.width * q.depth);
    if (!fits.length) { b.message('error', `Beam ${w.id}: under a storey of ${h.H} mm no glulam section leaves ${P.min_clear_mm} mm to walk under it.`, 'storey.beam'); continue; }
    const over = taken(h, w).filter((t) => hid && !t.exterior && t.u1 - t.u0 <= 400), list = pieces(h, w), short = list.filter(([x, y]) => y - x < P.min_length_mm && y - x > 150);
    if (short.length) b.message('error', `Beam ${w.id}: only ${Math.round(short[0][1] - short[0][0])} mm between two walls – too short for a beam on two posts; move a wall or end the beam there.`, 'storey.beam');
    for (const [i, [u0, u1]] of list.filter(([x, y]) => y - x >= P.min_length_mm).entries()) {
      // the posts: at both ends, a gap from the wall; between them evenly, as many as the user asks or as it needs
      const asked = Number.isFinite(w.beamPosts) ? Math.max(0, Math.min(P.max_posts, w.beamPosts)) : null, G = line.G, Q = line.Q;
      const at = (n, pw) => { const e0 = u0 + P.gap_mm + pw / 2, e1 = u1 - P.gap_mm - pw / 2; return Array.from({ length: n + 2 }, (_, k) => aside(e0 + ((e1 - e0) * k) / (n + 1), pw)); };
      // a post in the way of a wall that crosses under a hidden beam stands beside it
      const aside = (u, pw) => { const t = over.find((x) => u + pw / 2 > x.u0 - P.gap_mm && u - pw / 2 < x.u1 + P.gap_mm); if (!t) return u; const c = [t.u0 - P.gap_mm - pw / 2, t.u1 + P.gap_mm + pw / 2].filter((x) => x - pw / 2 >= u0 && x + pw / 2 <= u1); return c.sort((x, y) => Math.abs(x - u) - Math.abs(y - u))[0] ?? u; };
      const widest = (us) => Math.max(...us.slice(1).map((u, k) => u - us[k]));
      // the post stands with its long side along the beam: pd long and at least 90 wide under it, the bearing of the beam
      // every joist and trimmer and what the wall above brings, at its place (landings.js), where that is more than the even load
      const uls = lineLoad(S, { g: 0, q: 0, width: 0, gLine: G, qLine: Q, safetyClass: loads.safetyClass }).uls, onPosts = (us) => beamOverPiers(h, { a0: us[0], a1: us.at(-1), at: us, q: 0, foot: { points: w.landings ?? [], segs: w.restSegs ?? [] } });
      const pds = P.post_depths_mm, one = (c, n, pd) => {
        const us = at(n, 90), l = widest(us) / 1000, x = onPosts(us), many = { moment: Math.max(0.125, x.M / (uls * l * l)), shear: Math.max(n ? 0.625 : 0.5, x.V / (uls * l)), reaction: Math.max(n ? 1.25 : 0.5, Math.max(...x.R) / (uls * l)) };   // over an inner post as two equal spans: on the safe side for three
        return sizeMember({ S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [c], L: widest(us), load: { g: 0, q: 0, width: 0, gLine: G, qLine: Q }, limit: (S.deflection.header * many.moment) / 0.125, bearing: pd * Math.min(1, 90 / c.width), support: 'the post', ...many });
      };
      const size = (n) => { let x = null; for (const pd of pds) for (const c of fits) { x = { ...one(c, n, pd), pd }; if (x.ok) return x; } return x; };
      let n = asked ?? 0, r = size(n);
      while (asked == null && !r.ok && n < P.max_posts) r = size(++n);
      const L = r.L / 1000, R = onPosts(at(n, 90)).R, N = Math.max((r.load.uls * L) * (n ? 1.25 : 0.5), ...R), dead = r.load.G, Hp = hid ? h.H + hj - r.depth : h.H - r.depth, post = freePost(h, stock, r.pd, Hp, N), pw = post.depth;   // the long side along the beam: nothing stands out of its faces
      const us = at(n, pw), tag = `${w.id}${list.length > 1 ? `/${i + 1}` : ''}`, name = `beam ${tag}`, xy = (u) => [w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u];
      const what = `limträ ${r.width} × ${r.depth} ${h.b.cat.glulamClass()}, ${n ? `${n + 1} spans of ` : ''}${Math.round(widest(us))} mm on ${n + 2} posts, line load ${G.toFixed(1)} + ${Q.toFixed(1)} kN/m (G + Q)`;
      b.strengthResult('beam', `Beam under the joists, ${tag}`, r, what, { ...FLOOR, error: (top) => `Strength: beam ${tag} under the joists, ${what}: ${percentOf(top.u)} % in ${top.check}; one post more, a shorter beam, or ask the engineer.` });
      const col = stud(S, { cls: h.b.cat.glulamClass(), b: Math.max(post.width, post.depth), h: Math.min(post.width, post.depth), L: Hp, serviceClass: loads.serviceClass, combos: [{ name: 'floor and snow', N, q: 0, duration: I.duration }] });
      result(b, 'stud', `Posts under beam ${tag}`, `limträ ${post.width} × ${post.depth} ${h.b.cat.glulamClass()}, ${Math.round(Hp)} mm, N = ${N.toFixed(1)} kN`, col.checks, 'one post more, or ask the engineer.', 'strength.stud');
      const inStairs = st ? us.findIndex((u) => { const [x, y] = xy(u); return x > st[0] - 60 && x < st[2] + 60 && y > st[1] - 60 && y < st[3] + 60; }) : -1;
      if (inStairs >= 0) b.message('error', `Post ${inStairs + 1} of beam ${tag} stands in the stairs: another number of posts, or a wall beside the stairs.`, 'storey.beam');
      us.forEach((u, k) => {
        const f = n ? (k === 0 || k === n + 1 ? 0.5 : 1.25) : 0.5, more = Math.max(1, R[k] / (r.load.uls * L * f));   // the load at its places against the even one
        (h.freePosts ??= []).push({ at: xy(u), name: `post ${k + 1} of beam ${tag}`, N: r.load.uls * L * f * more, G: dead * L * f * more, Q: r.load.Q * L * f * more, pw: Math.min(post.width, post.depth) });
      });
      h.floorBeams.push({ id: w.id, name, w, u0: u0 + P.gap_mm, u1: u1 - P.gap_mm, tag, beam: r, post, us, posts: us.map(xy), at: [xy(u0 + P.gap_mm), xy(u1 - P.gap_mm)], width: r.width, depth: r.depth, hidden: hid, z0: Hp });
      if (hid) { const A = [xy(u0 + P.gap_mm), xy(u1 - P.gap_mm)].map(fl.F.ac); fl.flush.push({ id: w.id, c: A[0][1], half: r.width / 2, a0: Math.min(A[0][0], A[1][0]), a1: Math.max(A[0][0], A[1][0]) }); }
      if (hid) b.message('info', `Beam ${tag} hidden in the floor instead of a wall: ${what}, its top flush with the joists, which hang against it in joist hangers; each post on a post base with a pad under the slab. The structural engineer confirms it.`, 'storey.beam');
      else      b.message('info', `Beam ${tag} under the joists instead of a wall: ${what}, ${Math.round(h.H - r.depth)} mm clear under it; each post on a post base with a pad under the slab. Left in sight or boxed in with plasterboard; the structural engineer confirms it.${list.length > 1 && !i ? ' A wall on or against its line interrupts the beam: a post stands on each side of it.' : ''}`, 'storey.beam');
    }
  }
}

/**
 * The glulam beams and posts with their fixings. Returns the stretches between two pieces of a beam (a wall stands there)
 * for floorgeom.js positions: a joist that would come down in one is replaced by one on the beam at each side.
 */
export function beamParts(h, fl) {
  const { b } = h, cuts = [];
  for (const q of h.floorBeams ?? []) {
    const { w, beam, post } = q, n = [-w.u[1], w.u[0]], G = (u, v, z) => [w.a[0] + w.u[0] * u + n[0] * v, w.a[1] + w.u[1] * u + n[1] * v, z], z0 = q.z0, z1 = z0 + beam.depth;
    const box = (o, u0, u1, v, a, c) => { const p = G(u0, -v / 2, a), r = G(u1, v / 2, c); b.box({ ...o, min: p.map((x, i) => Math.min(x, r[i])), max: p.map((x, i) => Math.max(x, r[i])), groups: ['glulam'] }); }, planed = Number(beam.section.split('x')[1]) > beam.depth ? { rip: beam.depth } : {};
    // one length where the stock has it, else a piece per span with its joints over the posts
    const maxL = b.cat.maxLengthOf('glulam', beam.section) - 2 * b.cat.endTrim - b.cat.kerf, joints = q.u1 - q.u0 <= maxL ? [] : q.us.slice(1, -1), ends = [q.u0, ...joints, q.u1];
    if (ends.slice(1).some((u, i) => u - ends[i] > maxL + 1)) b.message('error', `Beam ${q.tag}: a span of ${Math.round(Math.max(...ends.slice(1).map((u, i) => u - ends[i])))} mm is longer than the stock (${Math.round(maxL)} mm); one post more.`, 'storey.beam');
    ends.slice(1).forEach((u, i) => box({ name: 'Floor beam (bärlina)', role: ROLE.floorBeam, section: beam.section, origin: 'rule:storey.beam', element: `storey/beam/${q.name}/${i}`, note: q.hidden ? `in the floor between the joists instead of a wall, on ${q.us.length} posts${planed.rip ? `; planed to ${beam.depth} mm` : ''}` : `under the floor joists instead of a wall, on ${q.us.length} posts`, ...planed }, ends[i], u, beam.width, z0, z1));
    q.us.forEach((u, k) => {
      const pw = post.depth, pd = post.width;
      box({ name: 'Post (free-standing)', role: ROLE.purlinPost, section: post.section, origin: 'rule:storey.beam', element: `storey/beamPost/${q.name}/${k}`, note: `under beam ${q.tag}: on a post base on the slab` }, u - pw / 2, u + pw / 2, pd, 0, z0);
      b.hardware({ id: 'pier_bracket', pos: G(u, 0, 0), n: [0, 0, 1], axis: [w.u[0], w.u[1], 0], size: [pw + 10, pd + 10, 3], label: 'post base, 2 expansion anchors', note: 'under a post of a floor beam, on the slab over its pad' });
      for (const sd of [-1, 1]) b.angleBracket({ c: G(u + (k === q.us.length - 1 ? -1 : 1) * pw / 2, sd * Math.min(pd, beam.width) / 4, z0), nA: [w.u[0] * (k === q.us.length - 1 ? -1 : 1), w.u[1] * (k === q.us.length - 1 ? -1 : 1), 0], nB: [0, 0, -1], note: 'post – floor beam' });
      for (const sd of [-1, 1]) for (const du of [-pw / 4, pw / 4]) b.screw({ pos: G(u + du, sd * pd / 2, z0 - 60), dir: [n[0] * -sd * 0.5, n[1] * -sd * 0.5, 0.866], through: 70, receive: beam.depth, penetration: 70, type: 'structural_screw_6', label: 'post – floor beam (skew, from the sides of the post)' });
    });
  }
  for (const w of h.beams ?? []) {
    const mine = (h.floorBeams ?? []).filter((q) => q.w === w).sort((p, q) => p.u0 - q.u0);
    for (let i = 1; i < mine.length; i++) { const p = fl.F.ac(mine[i - 1].at[1]), q = fl.F.ac(mine[i].at[0]); if (Math.abs(q[0] - p[0]) < 300) cuts.push({ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), c0: p[1] - 1, c1: p[1] + 1, inner: true }); }
  }
  // a joist that would come down over the end of a hidden beam stands clear of it, on the beam or past it
  for (const f of fl.flush ?? []) for (const [x, y] of [[f.a0 - 6, f.a0 + 1], [f.a1 - 1, f.a1 + 6]]) cuts.push({ a0: x, a1: y, c0: f.c - 1, c1: f.c + 1, inner: true });
  return cuts;
}
