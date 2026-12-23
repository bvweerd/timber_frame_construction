// A quarter-landing stair (*kvartsvarvstrappa med vilplan*), built on site: the upper flight arrives at the end of the
// stairs opening as the straight stair does, a square landing (*vilplan*) at its foot and a lower flight at 90° to
// it, turning left or right. Both flights have housed limträ stringers (stairflight.js); the landing is a frame of
// 45 × 220 C24 (rims and a middle joist) on four posts, decked with limfog like the treads. The stringers of both
// flights are plumb cut against the rims and fixed with angle brackets, as at the header upstairs. The number of
// risers below the landing and the turn are chosen so that the flights keep 2000 mm headroom under the floor edge
// (BFS 2024:9 2 kap. 5–7 and 25 §§; sizes from the former BBR 8:232 as practice) and stay clear of the walls; a value the user chose is kept and warned about (rules/framing.yaml
// house.storey.stairs). The landing is as wide and as deep as the stair (practice, former BBR 8:232: a vilplan as wide as the stair).
import { axes } from '../../core/builder.js';
import { sizeMember } from '../../structure/members.js';
import { stringerToWall, housedFlight, wallPoly, overlap, freeRun, insidePoly, report } from './stairflight.js';
import { flightPosts, landingPosts, railFill } from './railing.js';
import { ROLE } from '../../core/roles.js';
import { beyond, wedge, walkGoing, winderBoxes, winders } from './stairwinder.js';

/** The plan of a quarter-landing stair for n1 risers below the landing and the lower flight on side −1 or +1; m treads in the turn (1: a landing). */
function plan(h, o, n1, side) {
  const { K, F, n, rise, going, nos, W, k, zUnder, T, rect, m } = o, { e, v } = K;
  const n2 = n - n1 - (m - 1), run2 = (n2 - 1) * going, run1 = (n1 - 1) * going, zL = n1 * rise, zS = zL + (m - 1) * rise;
  const o2 = [K.o[0] + e[0] * (F.run - run2), K.o[1] + e[1] * (F.run - run2)];
  const at2 = (a, c) => [o2[0] + e[0] * a + v[0] * c, o2[1] + e[1] * a + v[1] * c];
  const oL = side < 0 ? at2(-nos - W, -run1) : at2(-nos, W + run1), uL = side < 0 ? v : [-v[0], -v[1]], vL = side < 0 ? e : [-e[0], -e[1]];
  const atL = (a, c) => [oL[0] + uL[0] * a + vL[0] * c, oL[1] + uL[1] * a + vL[1] * c];
  const up = [at2(-nos, 0), at2(run2, 0), at2(run2, W), at2(-nos, W)], land = [at2(-nos - W, 0), at2(-nos, 0), at2(-nos, W), at2(-nos - W, W)];
  const low = n1 > 1 ? [atL(-nos, 0), atL(run1, 0), atL(run1, W), atL(-nos, W)] : null;
  const clash = h.walls.filter((w) => [up, land, low].some((q) => q && overlap(q, wallPoly(w))));
  // headroom along the walking area, from the nosing line (flights) or the deck (landing), where the floor is above
  const open = (p) => p[0] >= rect[0] - 1 && p[0] <= rect[2] + 1 && p[1] >= rect[1] - 1 && p[1] <= rect[3] + 1;
  let hr = Infinity;
  const test = (p, z) => { if (!open(p)) hr = Math.min(hr, zUnder - z); };
  for (const c of [0.15, 0.5, 0.85].map((f) => f * W)) {
    for (let a = -nos; a <= run2 - 1; a += 50) test(at2(a, c), zS + rise + (a + nos) * k);
    if (n1 > 1) for (let a = -nos; a <= run1; a += 50) test(atL(a, c), rise + (a + nos) * k);
  }
  for (let a = -nos - W + 50; a < -nos; a += 100) for (let c = 50; c < W; c += 100) {
    let j = m - 1; while (j && !insidePoly(beyond(W, m, j), [-nos - a, side < 0 ? c : W - c])) j--;
    test(at2(a, c), zL + j * rise);
  }
  const start = n1 > 1 ? atL(-nos, W / 2) : side < 0 ? at2(-nos - W / 2, 0) : at2(-nos - W / 2, W);
  const down = freeRun(h.walls, start, [-uL[0], -uL[1]]);
  const turn = uL[0] * e[1] - uL[1] * e[0] > 0 ? 'left' : 'right';
  const ok = !clash.length && hr >= T.headroom_mm && down >= T.landing_min_mm;
  return { n1, n2, side, turn, run1, run2, zL, zS, o2, at2, oL, uL, vL, atL, up, land, low, clash, hr, down, ok };
}

/** Build the quarter-landing stair; returns its layout (model.layout.stairs) for the drawings. */
export function quarterStairs(h, fl, o) {
  const { b, rules } = h, { T, K, F, n, rise, going, nos, W, ts, tt, gd, k, cosA, angle, Htot, src, str, cls, mat, slab } = o;
  const rect = fl.stairs.rect, winding = src.shape === 'winder', m = winding ? winders(W, T.going_min_mm) : 1, ctx = { ...o, rect, m };
  const fixedN1 = Number.isInteger(Number(src.landing)) && Number(src.landing) > 0 ? Number(src.landing) : null;
  const most = n - 1 - m;
  if (fixedN1 && fixedN1 > most) b.message('warning', `Stairs: ${fixedN1} risers below the landing leave no upper flight (${n} risers in all); the landing is put after ${most}.`, 'storey.stairs');
  const n1s = fixedN1 ? [Math.min(fixedN1, most)] : Array.from({ length: most }, (_, i) => most - i);
  const sides = src.turn === 'left' || src.turn === 'right' ? [-1, 1].filter((s) => plan(h, ctx, 1, s).turn === src.turn) : [-1, 1];
  const all = n1s.flatMap((n1) => sides.map((s) => plan(h, ctx, n1, s)));
  const Q = all.find((p) => p.ok) ?? all.slice().sort((p, q) => (q.clash.length ? -1e6 : 0) + Math.min(0, q.hr - T.headroom_mm) * 10 + Math.min(0, q.down - T.landing_min_mm) - ((p.clash.length ? -1e6 : 0) + Math.min(0, p.hr - T.headroom_mm) * 10 + Math.min(0, p.down - T.landing_min_mm)))[0];
  const { n1, n2, run1, run2, zL, zS, o2, at2, oL, uL, vL, atL } = Q;
  if (Q.clash.length) b.message('warning', `Stairs: the ${winding ? 'winding' : 'quarter-landing'} stair runs into wall${Q.clash.length > 1 ? 's' : ''} ${Q.clash.map((w) => w.id).join(', ')} of the ground storey; turn the other way, change the landing or move the opening.`, 'storey.stairs');
  if (Q.hr < T.headroom_mm && winding) b.message('warning', `Stairs: ${Math.round(Q.hr)} mm headroom over the winding treads under the floor beside the opening; BFS 2024:9 2 kap. 25 § asks ${T.headroom_mm} mm – lengthen the opening over the turn, or widen it over the lower flight.`, 'storey.stairs');
  else if (Q.hr < T.headroom_mm) b.message('warning', `Stairs: ${Math.round(Q.hr)} mm headroom under the floor beside the opening (lower flight or landing at ${Math.round(zL)} mm); BFS 2024:9 2 kap. 25 § asks ${T.headroom_mm} mm – fewer risers below the landing, or widen the opening over the lower flight.`, 'storey.stairs');
  if (!Q.clash.length && Q.down < T.landing_min_mm) b.message('warning', `Stairs: ${Math.round(Q.down)} mm free in front of the bottom step (to a wall) – keep at least ${T.landing_min_mm} mm (practice).`, 'storey.stairs');
  // --- the landing: rims and a middle joist of 45 × 220 (ripped when the landing is low), on posts, decked with limfog
  const A2 = axes(b, { o: [o2[0], o2[1], 0], u: [K.e[0], K.e[1], 0], v: [K.v[0], K.v[1], 0] });
  const [jt, jd] = String(T.landing_joist).split('x').map(Number), [pt, pw] = String(T.landing_post).split('x').map(Number);
  const dF = Math.min(jd, zL - tt), zb = zL - tt - dF, zt = zL - tt, a0 = -nos - W, a1 = -nos, posts = zb > 0;
  const S = rules.structure, I = S.imposed.stairs, L = h.loads;
  const joist = sizeMember({ S, cat: b.cat, snow: L.snow, serviceClass: L.serviceClass, safetyClass: L.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [{ kind: 'solid', width: jt, depth: dF, section: T.landing_joist, groups: ['structural'], cls: 'C24' }], L: W - jt, load: { g: T.dead_load_kn_m2, q: I.q, width: W / 2 }, limit: S.deflection.joist, bearing: jt, support: 'the rims' });
  report(b, 'Stair landing joist (vilplan)', joist, `${jt} × ${Math.round(dF)} C24, span ${Math.round(W - jt)} mm`);
  b.begin('Stair landing (vilplan)', `${Math.round(W)} × ${Math.round(W)} at ${Math.round(zL)} mm, after ${n1} riser${n1 > 1 ? 's' : ''}`);
  const fr = { groups: ['structural'], origin: 'rule:storey.stairs', ...(dF < jd ? { rip: dF } : {}) };
  A2.box('Stair landing rim', T.landing_joist, [a1 - jt, 0, zb], [a1, W, zt], { ...fr, role: ROLE.landingRim, element: 'stairs/landing/rim/front' });
  A2.box('Stair landing rim', T.landing_joist, [a0, 0, zb], [a0 + jt, W, zt], { ...fr, role: ROLE.landingRim, element: 'stairs/landing/rim/back' });
  const cj = [0, (W - jt) / 2, W - jt];
  cj.forEach((c, i) => A2.box(i === 1 ? 'Stair landing joist' : 'Stair landing rim', T.landing_joist, [a0 + jt, c, zb], [a1 - jt, c + jt, zt], { ...fr, role: i === 1 ? ROLE.landingJoist : ROLE.landingRim, element: `stairs/landing/joist/${i}` }));
  for (const [a, d] of [[a1, -1], [a0, 1]]) for (const c of cj) for (const f of [1 / 3, 2 / 3]) A2.screw([a, c + jt / 2, zb + f * dF], [d, 0, 0], { through: jt, receive: W - 2 * jt, penetration: 70, type: 'structural_screw_5', label: 'stair landing: rim – joist end' });
  if (posts) for (const [pa, side] of [[a1 - jt - pw, 0], [a0 + jt, 0], [a1 - jt - pw, 1], [a0 + jt, 1]]) {
    const c0 = side ? W - jt - pt : jt, cf = side ? c0 : c0 + pt, d = side ? 1 : -1;
    A2.box('Stair landing post', T.landing_post, [pa, c0, 0], [pa + pw, c0 + pt, zt], { groups: ['structural'], role: ROLE.landingPost, origin: 'rule:storey.stairs', element: `stairs/landing/post/${pa}/${side}`, note: 'beside the rim, on the floor' });
    for (const a of [pa + pw / 3, pa + (2 * pw) / 3]) A2.screw([a, cf, zb + dF / 2], [0, d, 0], { through: pt, receive: jt, penetration: 35, type: 'structural_screw_5', label: 'stair landing: post – rim' });
    b.angleBracket({ c: A2.p(pa + pw / 2, cf, 0), nA: A2.d(0, 0, 1), nB: A2.d(0, -d, 0), note: `landing post to the floor${slab ? ' (expansion anchor)' : ''}` });
  }
  else for (const [c, d] of [[jt, 1], [W - jt, -1]]) for (const a of [a0 + jt + 60, a1 - jt - 60]) b.angleBracket({ c: A2.p(a, c, 0), nA: A2.d(0, 0, 1), nB: A2.d(0, d, 0), note: `landing frame to the floor${slab ? ' (expansion anchor)' : ''}` });
  const boards = Math.ceil(W / Number(String(T.tread).split('x')[1])), wd = W / boards;
  for (let j = 0; j < boards; j++) {
    A2.box('Stair landing deck (vilplan)', T.tread, [a0, j * wd, zt], [a1, (j + 1) * wd, zL], { groups: ['panels'], role: ROLE.landingDeck, rip: wd, origin: 'rule:storey.stairs', element: `stairs/landing/deck/${j}`, note: 'limfog furu, glued and screwed from above (holes plugged)' });
    for (const a of [a0 + jt / 2, a1 - jt / 2]) for (const f of [0.25, 0.75]) A2.screw([a, (j + f) * wd, zL - 10], [0, 0, -1], { through: tt - 10, receive: dF, penetration: 40, type: 'structural_screw_5', label: 'stair landing deck – rim, from above, hole plugged (+ glue)' });
  }
  if (winding) winderBoxes(b, A2, { T, W, m, side: Q.side, a1, zL, rise, tt, nos });
  b.end();
  // --- the flights: upper from the landing to the floor, lower from the floor to the landing
  const note = (what) => `${mat} ${cls}: ${what} (${angle.toFixed(1)}°)`;
  const U = housedFlight(A2, { ...o, n: n2, z0: zS, zBot: zb, zTop: Htot, pre: 'stairs/upper', note: note('plumb cut at the top against the header, at the foot against the landing rim') });
  for (const [c, s] of [[ts, 1], [W - ts, -1]]) {
    for (const z of [Htot - 80, Htot - 200]) b.angleBracket({ c: A2.p(run2, c, z), nA: A2.d(-1, 0, 0), nB: A2.d(0, s, 0), note: 'stair stringer to the header of the opening' });
    b.angleBracket({ c: A2.p(a1, c, zS - 70), nA: A2.d(1, 0, 0), nB: A2.d(0, s, 0), note: 'stair stringer to the landing rim' });
  }
  let Lw = null;
  if (n1 > 1) {
    const AL = axes(b, { o: [oL[0], oL[1], 0], u: [uL[0], uL[1], 0], v: [vL[0], vL[1], 0] });
    Lw = housedFlight(AL, { ...o, n: n1, z0: 0, zBot: 0, zTop: zL, pre: 'stairs/lower', note: note('plumb cut at the top against the landing rim, level cut on the floor') });
    for (const [c, s] of [[ts, 1], [W - ts, -1]]) {
      b.angleBracket({ c: AL.p(run1, c, Math.max(zb + 40, zL - 110)), nA: AL.d(-1, 0, 0), nB: AL.d(0, s, 0), note: 'stair stringer to the landing rim' });
      b.angleBracket({ c: AL.p(60, c, 0), nA: AL.d(0, 0, 1), nB: AL.d(0, s, 0), note: `stair stringer to the floor${slab ? ' (2 expansion anchors)' : ''}` });
    }
  }
  stringerToWall(h, A2, { run: run2, W, ts, poly: U.poly, label: 'upper stair stringer' });
  if (n1 > 1) stringerToWall(h, axes(b, { o: [oL[0], oL[1], 0], u: [uL[0], uL[1], 0], v: [vL[0], vL[1], 0] }), { run: run1, W, ts, poly: Lw.poly, label: 'lower stair stringer' });
  if (slab) b.item('expansion_bolt', 4 + (n1 > 1 ? 4 : 0), 'landing posts or frame and the lower stringers to the slab');
  b.item('wood_glue_pu', 1, 'stair: treads in the housings, strips and the landing deck glued');
  // guarding: a railing along every open edge (flights and the outer edges of the landing), a handrail on a wall
  const edge = (p, q, nrm) => !h.walls.some((w) => overlap([p, q, [q[0] + nrm[0] * 120, q[1] + nrm[1] * 120], [p[0] + nrm[0] * 120, p[1] + nrm[1] * 120]], wallPoly(w)));
  const neg = (x) => [-x[0], -x[1]], slope = 1 / cosA;
  const edges = [[at2(-nos, 0), at2(run2, 0), neg(K.v), (run2 + nos) * slope], [at2(-nos, W), at2(run2, W), K.v, (run2 + nos) * slope],
    [at2(a0, 0), at2(a0, W), neg(K.e), W], Q.side < 0 ? [at2(a0, W), at2(a1, W), K.v, W] : [at2(a0, 0), at2(a1, 0), neg(K.v), W],
    ...(n1 > 1 ? [[atL(-nos, 0), atL(run1, 0), neg(vL), (run1 + nos) * slope], [atL(-nos, W), atL(run1, W), vL, (run1 + nos) * slope]] : [])];
  const openM = edges.filter(([p, q, nr]) => edge(p, q, nr)).reduce((s, x) => s + x[3], 0) / 1000, wallM = edges.filter(([p, q, nr]) => !edge(p, q, nr)).reduce((s, x) => s + x[3], 0) / 1000;
  if (openM) railFill(h, openM, 'm along the open sides of the flights and the landing, with the handrail (BFS 2024:9 2 kap. 10–13 §§)');
  const free = edges.map(([p, q, nr]) => edge(p, q, nr));
  flightPosts(h, edges.filter((x, i) => free[i] && i !== 2 && i !== 3).map((x) => x[3]), { depth: str.depth, width: ts });
  // the open sides of the landing: posts through the rims, the deck screwed closer there, a noggin behind the side rim
  if (free[2] || free[3]) {
    const P = rules.framing.railing.deck_screw, c = Q.side < 0 ? W - jt / 2 : jt / 2, row = (/** @type {(u: number) => number[]} */ at, u0, u1) => { for (let u = u0 + 75; u < u1 - 40; u += P.spacing_mm) A2.screw(at(u), [0, 0, -1], { through: tt - 10, receive: dF, penetration: 40, type: 'structural_screw_5', label: 'stair landing deck – rim at a railing, from above, hole plugged (+ glue)' }); };
    if (free[2]) row((u) => [a0 + jt / 2 + 12, u, zL - 10], 0, W);
    if (free[3]) {
      row((u) => [u, c, zL - 10], a0 + jt, a1 - jt);
      const [p, q] = Q.side < 0 ? [(W + jt) / 2, W - jt] : [jt, (W - jt) / 2], mid = (a0 + a1) / 2;
      A2.box('Stair landing noggin', T.landing_joist, [mid - jt / 2, p, zb], [mid + jt / 2, q, zt], { ...fr, role: ROLE.landingJoist, element: 'stairs/landing/noggin', note: 'behind the railing posts: the rim cannot twist' });
      for (const [x, d] of [[p - jt, 1], [q + jt, -1]]) for (const f of [1 / 3, 2 / 3]) A2.screw([mid, x, zb + f * dF], [0, d, 0], { through: jt, receive: q - p, penetration: 70, type: 'structural_screw_6', label: 'stair landing: rim – noggin' });
    }
    landingPosts(h, W, [free[2], free[3]].filter(Boolean).length, { depth: dF, rim: jt, deck: tt, screw: { ...P, t1: tt } });
  }
  if (wallM) b.item('stair_handrail', Math.ceil(wallM), 'm on the walls beside the stair, with brackets');
  b.end();
  const head = Number.isFinite(Q.hr) ? `${Math.round(Q.hr)} mm` : 'open above';
  if (winding) b.message('info', `Stairs: built on site with ${m} winding treads (kvartsvarvstrappa med vridna steg, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm in the flights and ${Math.round(walkGoing(W, m))} mm on the walking line in the turn, ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the turn, turning ${Q.turn}, ${n2} from the last winding tread to the floor; arriving at the ${K.id} end of the opening; headroom ${head}. The treads run to a point at the inner corner: keep the handrail on the outer side. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm} on the walking line, headroom ${T.headroom_mm}).`, 'storey.stairs');
  else b.message('info', `Stairs: built on site with a quarter landing (kvartsvarvstrappa, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm (2 · rise + going = ${Math.round(F.step)} mm), ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the landing ${Math.round(W)} × ${Math.round(W)} at ${Math.round(zL)} mm, turning ${Q.turn}, ${n2} to the floor; arriving at the ${K.id} end of the opening; headroom ${head}. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm}, headroom ${T.headroom_mm}, landing as wide as the stair) and the step rule (practice).`, 'storey.stairs');
  const treads = [...(n1 > 1 ? Array.from({ length: n1 - 1 }, (_, j) => ({ poly: [atL(j * going - nos, 0), atL((j + 1) * going, 0), atL((j + 1) * going, W), atL(j * going - nos, W)], z: (j + 1) * rise })) : []),
    ...Array.from({ length: n2 - 1 }, (_, j) => ({ poly: [at2(j * going - nos, 0), at2((j + 1) * going, 0), at2((j + 1) * going, W), at2(j * going - nos, W)], z: zS + (j + 1) * rise }))];
  const sq = (x, y) => at2(a1 - x, Q.side < 0 ? y : W - y), turnLine = winding ? [0, 1, 2, 3, 4, 5, 6].map((i) => sq((W / 2) * Math.cos((i * Math.PI) / 12), (W / 2) * Math.sin((i * Math.PI) / 12))) : [at2(a0 + W / 2, W / 2)];
  const walk = [...(n1 > 1 ? [atL(-nos, W / 2)] : [Q.side < 0 ? at2(a0 + W / 2, 0) : at2(a0 + W / 2, W)]), ...turnLine, at2(run2, W / 2)];
  const D = str.depth, vD = D / cosA;
  return {
    shape: winding ? 'winder' : 'quarter', n, n1, n2, zL, z0: zS, nUp: n2, turn: Q.turn, zS,
    winders: winding ? Array.from({ length: m }, (_, j) => ({ poly: wedge(W, m, j).map(([x, y]) => sq(x, y)), z: zL + j * rise })) : null, rise, going, run: run2, nosing: nos, width: W, inner: o.inner, angle, Htot, step: F.step, top: K.id,
    headroom: Q.hr, aEdge: run2 - o.Lg, zUnder: o.zUnder, e: K.e, v: K.v, o: o2,
    stringer: { kind: 'glulam', section: str.section, cls, depth: D, width: ts, length: Math.round(U.stringers[0].length), poly: U.poly },
    lower: Lw ? { length: Math.round(Lw.stringers[0].length), n: n1 } : null,
    landing: { size: W, dF, zb, posts, joist: T.landing_joist, post: T.landing_post, poly: Q.land, strips: boards, stripWidth: wd, a0, a1, joistLength: Math.round(W - 2 * jt) },
    cut: { stringer: [T.stringer_above_nosing_mm + (o.depth / 2) * k - vD, T.stringer_above_nosing_mm + (o.depth / 2) * k], tread: [ts - gd, W - ts + gd] },
    tread: { t: tt, depth: o.depth, length: o.inner + 2 * gd, board: T.tread }, housing: gd, strip: o.sh ? { section: T.strip, h: o.sh } : null, riser: o.riser ? { t: o.riser, section: T.riser, h: rise, at: 0 } : null,
    treads: treads.map((x) => x.poly), treadZ: treads.map((x) => x.z), walk,
    footprint: [Q.up, Q.land, Q.low].filter(Boolean), strength: { stringer: str.result?.utilisation, tread: o.tr.utilisation, landing: joist.result?.utilisation },
  };
}
