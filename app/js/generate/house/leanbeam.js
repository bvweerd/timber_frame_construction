// The high side of a lean-to roof on a beam of its own (roof.leanSupport: 'posts', monoroof.js): a glulam beam close
// beside the existing wall, its top at the top plates, on posts on post bases on the slab. The existing building then
// carries none of the roof – the alternative to the ledger screwed into its studs (rule house_roof.lean_to). The beam
// is sized for the spans between the posts (EN 1995-1-1 by sizeMember), the posts as columns (6.3.2), the fewest posts
// that let a glulam beam of the post's width pass.
import { onTimberFloor } from '../../core/ground.js';
import { sizeMember } from '../../structure/members.js';
import { stud } from '../../structure/timber.js';
import { ROLE } from '../../core/roles.js';
import { percentOf } from '../../core/rounding.js';

/**
 * The doors and windows of the existing wall along the strip (not built, so not in the plan of the storey; their centre from
 * the middle of the wall) in the frame of the roof, `margin` round them. @returns {{ id: string, lo: number, hi: number, bot: number, top: number }[]}
 */
export function existingOpenings(h, R, s, margin) {
  const ew = (h.existing ?? []).find((w) => w.id === s.lean.wall), F = R.F, out = [];
  if (!ew) return out;
  const [e0] = F.ac(ew.a), [e1] = F.ac(ew.b), dir = Math.sign(e1 - e0), Lw = Math.abs(e1 - e0);
  for (const o of (h.project.building.openings ?? []).filter((x) => x.wall === ew.id)) {
    const u = Lw / 2 + (o.centre ?? 0), [lo, hi] = [e0 + dir * (u - o.width / 2), e0 + dir * (u + o.width / 2)].sort((p, q) => p - q);
    const bot = o.sill ?? (o.kind === 'window' ? 900 : 0);
    out.push({ id: o.id, lo: lo - margin, hi: hi + margin, bot, top: bot + (o.height ?? 2100) });
  }
  return out;
}

/**
 * @param {any} h @param {any} R @param {any} g the geometry of the strip @param {number[]} xs the trusses along it
 * @param {{ topOf?: (bw: number) => number, width?: number }} [o] on rafters (leanrafters.js): the top of the beam under
 * their bearing edge, and the width of roof it carries (mm of plan)
 */
export function leanBeam(h, R, g, xs, o = {}) {
  const { b, rules, loads } = h, H = o.topOf ? o.topOf(rules.framing.house_roof.lean_to.beam_width_mm) : h.H, { s } = g, A = R.A, k = s.mono, L = rules.framing.house_roof.lean_to, S = rules.structure, cat = b.cat;
  if (onTimberFloor(h.project)) { b.message('error', 'Lean-to roof on posts: the posts stand on a slab; over a crawl space choose the ledger on the existing wall (Roof → Lean-to support).', 'roof.lean'); return; }
  const [pc, pa] = L.post.split('x').map(Number), bw = L.beam_width_mm, cw = k > 0 ? s.c1 : s.c0, cOut = cw - k * L.beam_gap_mm, cIn = cOut - k * bw;
  const side = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => Math.max(...w.layers.map((l) => l.q)))), a0 = s.a0 + side, a1 = s.a1 - side;
  const D = s.c1 - s.c0, common = { S, cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass };
  const choice = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([w]) => w === bw).sort((p, q) => p[1] - q[1])
    .map(([w, d]) => ({ kind: 'glulam', width: w, depth: d, section: `${w}x${d}`, groups: ['glulam'], cls: cat.glulamClass() }));
  // the posts: at both ends against the side walls, in between at equal spans – the fewest that let the beam and the
  // posts pass; a post as a column (buckling about its weak axis: free standing), on a post base on the slab
  // the openings of the existing wall (not built, so not in the plan of the storey; their centre from the middle of the
  // wall), 50 mm round them: an inner post there moves beside the opening, the beam is sized for the longest span
  const gaps = existingOpenings(h, R, s, 50);
  const at = (n) => Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + pa / 2 + ((a1 - a0 - pa) * i) / n, g = i > 0 && i < n && gaps.find((x) => a + pa / 2 > x.lo && a - pa / 2 < x.hi);
    if (!g) return a;
    const left = g.lo - pa / 2, right = g.hi + pa / 2, ok = (x) => x > a0 + pa && x < a1 - pa;
    return [left, right].filter(ok).sort((p, q) => Math.abs(p - a) - Math.abs(q - a))[0] ?? a;
  });
  const longest = (P) => Math.max(...P.slice(1).map((a, i) => a - P[i]));
  const post = (span, d) => {
    const N = (S.safety.gamma_d[loads.safetyClass] ?? 1) * (S.combination.g_610b * loads.gRoof + 1.5 * loads.snow.s) * (o.width ?? D / 2) / 1000 * (span / 1000);
    return { N, r: stud(S, { cls: h.b.cat.glulamClass(), b: Math.max(pa, pc), h: Math.min(pa, pc), L: H - d, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }] }) };
  };
  let n = 1, beam = null, col = null;
  for (; ; n++) {
    const span = longest(at(n));
    beam = sizeMember({ ...common, candidates: choice, L: span, load: { g: loads.gRoof, q: loads.snow.s, width: o.width ?? D / 2 }, held: rules.framing.roof.rafter_spacing_mm, limit: S.deflection.header, bearing: pa, support: 'the post' });
    col = post(span, beam?.depth ?? choice.at(-1)?.depth ?? 315);
    if ((beam?.ok && col.r.ok) || span / 2 < L.post_spacing_min_mm || !choice.length) break;
  }
  const posts = at(n), span = longest(posts), d = beam?.depth ?? choice.at(-1)?.depth ?? 315;
  b.strengthResult('beam', 'Lean-to beam', beam, n > 1 ? `limträ ${beam?.section} ${beam?.cls}, ${n} spans of up to ${Math.round(span)} mm on ${posts.length} posts beside the existing wall` : `limträ ${beam?.section} ${beam?.cls}, one span of ${Math.round(span)} mm on 2 posts beside the existing wall`, { code: 'strength.roof' });
  b.begin('Lean-to beam on posts', `limträ ${beam?.section}, ${posts.length} posts ${L.post}`);
  A.box('Lean-to beam (limträ)', beam?.section ?? `${bw}x${d}`, [a0, Math.min(cIn, cOut), H - d], [a1, Math.max(cIn, cOut), H], { groups: ['glulam'], origin: 'rule:house_roof.lean_to', role: ROLE.beam, element: `roof/${s.id}/lean/beam`, note: `${L.beam_gap_mm} mm clear of the existing wall, on its own posts` });
  const { N } = col, Lp = H - d;
  b.message(col.r.ok ? 'info' : 'error', `Lean-to posts: limträ ${L.post} ${h.b.cat.glulamClass()}, ${Math.round(Lp)} mm free, ${N.toFixed(1)} kN (ULS) each, utilisation ${percentOf(col.r.utilisation)} % (EN 1995-1-1 6.3.2, free standing).`, 'strength.roof');
  for (const [i, a] of posts.entries()) {
    A.box('Lean-to post', L.post, [a - pa / 2, Math.min(cIn, cOut), 0], [a + pa / 2, Math.max(cIn, cOut), H - d], { groups: ['glulam'], origin: 'rule:house_roof.lean_to', role: ROLE.leanPost, element: `roof/${s.id}/lean/post/${i}`, note: 'on a post base on the slab' });
    b.hardware({ id: 'pier_bracket', pos: A.p(a, (cIn + cOut) / 2, 0), n: A.d(0, 0, 1), axis: A.d(1, 0, 0), size: [pa + 10, pc + 10, 3], label: 'post base of a lean-to post, 2 expansion anchors' });
    // the beam on the post: an angle bracket in each free corner between the post and the underside of the beam
    for (const sd of [-1, 1].filter((x) => !(i === 0 && x < 0) && !(i === posts.length - 1 && x > 0))) b.angleBracket({ c: A.p(a + sd * (pa / 2), (cIn + cOut) / 2, H - d), nA: A.d(sd, 0, 0), nB: A.d(0, 0, -1), note: 'lean-to beam to its post' });
    // two structural screws from the top of the beam down into the post (with the brackets against uplift and sliding)
    for (const da of [-pa / 4, pa / 4]) A.screw([a + da, (cIn + cOut) / 2, H - 1], [0, 0, -1], { through: d - 1, receive: Lp, penetration: Math.min(100, 400 - d), type: 'structural_screw_8', label: 'lean-to beam – post, from above' });
  }
  b.item('expansion_bolt', 2 * posts.length, 'post bases of the lean-to posts to the slab');
  // a post still in front of a door or window of the existing wall (an end post, or no room beside it): said, not moved
  for (const o of gaps.filter((g) => posts.some((a) => a + pa / 2 > g.lo && a - pa / 2 < g.hi))) b.message('warning', `Lean-to roof on posts: a post stands in front of opening ${o.id} of the existing wall ${s.lean.wall}; move the opening, choose the ledger on the existing wall, or change the length of the lean-to so the posts fall beside it.`, 'roof.lean');
  // each truss screwed down into the beam besides its anchor
  for (const a of xs.filter((x) => x > a0 && x + 45 < a1)) A.screw([a + 22.5, (cIn + cOut) / 2, H + 45], [0, 0, -1], { through: 45, receive: d, penetration: 60, type: 'structural_screw_6', label: 'truss bottom chord – lean-to beam (from above)' });
  b.end();
  b.message('info', `Lean-to roof on its own posts${o.topOf ? ' (on rafters: the beam under their high ends)' : ''}: a glulam beam ${beam?.section} on ${posts.length} posts ${L.post} carries the high side of the roof, ${L.beam_gap_mm} mm clear of the existing wall ${s.lean.wall}: the existing building carries none of the roof; the slab under each post is the engineer's (a point load of ${N.toFixed(1)} kN, ULS).`, 'roof.lean');
  return { cIn, cOut, top: H, under: d };
}
