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
import { drawRails, overSteps } from './stairrail.js';
import { ROLE } from '../../core/roles.js';
import { cutStringers, cutTreads } from './stairwall.js';
import { beam } from '../../structure/timber.js';
import { lineLoad } from '../../structure/loads.js';
import { beyond, wedge, walkGoing, winderBoxes, winders, squareMap } from './stairwinder.js';

/** The plan of a quarter-landing stair for n1 risers below the landing and the lower flight on side −1 or +1; m treads in the turn (1: a landing). */
function plan(h, o, n1, side) {
  const { K, F, n, rise, going, nos, W, k, zUnder, T, rect, half, gap, split, lift } = o, { e, v } = K;
  const n2 = n - n1 - lift, run2 = (n2 - 1) * going, run1 = (n1 - 1) * going, zL = n1 * rise, zS = zL + lift * rise;
  // a split opening: the upper flight in the half on the side away from the lower one
  const sh = split && side < 0 ? W + gap : 0, o2 = [K.o[0] + e[0] * (F.run - run2) + v[0] * sh, K.o[1] + e[1] * (F.run - run2) + v[1] * sh];
  const at2 = (a, c) => [o2[0] + e[0] * a + v[0] * c, o2[1] + e[1] * a + v[1] * c];
  // a half landing: the lower flight beside the upper one, running the other way, a gap (trappöga) between them; the
  // landing across both (c from cA to cB); a quarter landing: the lower flight at 90°, the landing square
  const cLow = side > 0 ? W + gap : -(W + gap), cA = half ? Math.min(0, cLow) : 0, cB = half ? Math.max(W, cLow + W) : W;
  const oL = half ? at2(run1 - nos, cLow) : side < 0 ? at2(-nos - W, -run1) : at2(-nos, W + run1), uL = half ? [-e[0], -e[1]] : side < 0 ? v : [-v[0], -v[1]], vL = half ? v : side < 0 ? e : [-e[0], -e[1]];
  const atL = (a, c) => [oL[0] + uL[0] * a + vL[0] * c, oL[1] + uL[1] * a + vL[1] * c];
  const up = [at2(-nos, 0), at2(run2, 0), at2(run2, W), at2(-nos, W)], land = [at2(-nos - W, cA), at2(-nos, cA), at2(-nos, cB), at2(-nos - W, cB)];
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
  for (let a = -nos - W + 50; a < -nos; a += 100) for (let c = cA + 50; c < cB; c += 100) test(at2(a, c), zL + turnLevel(o, side, a, c) * rise);
  const start = n1 > 1 ? atL(-nos, W / 2) : half ? at2(-nos, cLow + W / 2) : side < 0 ? at2(-nos - W / 2, 0) : at2(-nos - W / 2, W);
  const down = freeRun(h.walls, start, [-uL[0], -uL[1]]);
  // the turn: towards the side of the upper flight, seen walking up the lower one
  const to = half ? [-Math.sign(cLow) * v[0], -Math.sign(cLow) * v[1]] : e, turn = uL[0] * to[1] - uL[1] * to[0] > 0 ? 'left' : 'right';
  const ok = !clash.length && hr >= T.headroom_mm && down >= T.landing_min_mm;
  return { n1, n2, side, turn, run1, run2, zL, zS, o2, at2, oL, uL, vL, atL, up, land, low, clash, hr, down, ok, cA, cB, cLow };
}

/**
 * The tread of the turn over a point (a, c) of the landing, counted in risers above the landing: 0 on a landing; the
 * winding treads of a quarter turn; in a half turn those of the first corner, then the trappöga and the second corner
 * one rise higher on a landing of their own.
 */
function turnLevel({ W, m, hw, gap, nos }, side, a, c) {
  const step = (x, y) => { let j = m - 1; while (j && !insidePoly(beyond(W, m, j), [x, y])) j--; return j; };
  if (!hw) return m > 1 ? step(-nos - a, side < 0 ? c : W - c) : 0;
  const c0 = side < 0 ? -gap : W + gap, xL = side < 0 ? c0 - c : c - c0, y = side < 0 ? c : W - c;
  if (xL >= 0) return step(xL, -nos - a);
  return y < 0 ? m : m + step(-nos - a, y);
}

/**
 * A landing frame across c from cA to cB with its deck at zL: rims of 45 × 220 (ripped when low) and joists at the
 * spacing of the square landing, on posts, decked with limfog.
 */
function landingFrame(h, A2, G, { cA, cB, zL, tag, mid = false }) {
  const { b } = h, { T, W, nos, tt, slab } = G, Wl = cB - cA;
  const [jt, jd] = String(T.landing_joist).split('x').map(Number), [pt, pw] = String(T.landing_post).split('x').map(Number);
  const dF = Math.min(jd, zL - tt), zb = zL - tt - dF, zt = zL - tt, a0 = -nos - W, a1 = -nos, posts = zb > 0;
  const fr = { groups: ['structural'], origin: 'rule:storey.stairs', ...(dF < jd ? { rip: dF } : {}) };
  A2.box('Stair landing rim', T.landing_joist, [a1 - jt, cA, zb], [a1, cB, zt], { ...fr, role: ROLE.landingRim, element: `stairs/${tag}/rim/front` });
  A2.box('Stair landing rim', T.landing_joist, [a0, cA, zb], [a0 + jt, cB, zt], { ...fr, role: ROLE.landingRim, element: `stairs/${tag}/rim/back` });
  // joists across at the spacing of the square landing (rims at the ends); a half landing has posts in the middle too
  const nj = Math.ceil((Wl - jt) / ((W - jt) / 2) - 1e-6), cj = Array.from({ length: nj + 1 }, (_, i) => cA + (i * (Wl - jt)) / nj), cm = cj[Math.round(nj / 2)];
  cj.forEach((c, i) => A2.box(i % nj ? 'Stair landing joist' : 'Stair landing rim', T.landing_joist, [a0 + jt, c, zb], [a1 - jt, c + jt, zt], { ...fr, role: i % nj ? ROLE.landingJoist : ROLE.landingRim, element: `stairs/${tag}/joist/${i}` }));
  for (const [a, d] of [[a1, -1], [a0, 1]]) for (const c of cj) for (const f of [1 / 3, 2 / 3]) A2.screw([a, c + jt / 2, zb + f * dF], [d, 0, 0], { through: jt, receive: W - 2 * jt, penetration: 70, type: 'structural_screw_5', label: 'stair landing: rim – joist end' });
  if (posts) for (const [pa, side] of /** @type {[number, number | string][]} */ ([[a1 - jt - pw, 0], [a0 + jt, 0], [a1 - jt - pw, 1], [a0 + jt, 1], ...(mid ? [[a1 - jt - pw, 'm'], [a0 + jt, 'm']] : [])])) {
    const c0 = side === 'm' ? cm + jt : side ? cB - jt - pt : cA + jt, cf = side === 1 ? c0 : c0 + pt, d = side === 1 ? 1 : -1;
    A2.box('Stair landing post', T.landing_post, [pa, c0, 0], [pa + pw, c0 + pt, zt], { groups: ['structural'], role: ROLE.landingPost, origin: 'rule:storey.stairs', element: `stairs/${tag}/post/${pa}/${side}`, note: 'beside the rim, on the floor' });
    for (const a of [pa + pw / 3, pa + (2 * pw) / 3]) A2.screw([a, cf, zb + dF / 2], [0, d, 0], { through: pt, receive: jt, penetration: 35, type: 'structural_screw_5', label: 'stair landing: post – rim' });
    b.angleBracket({ c: A2.p(pa + pw / 2, cf, 0), nA: A2.d(0, 0, 1), nB: A2.d(0, -d, 0), note: `landing post to the floor${slab ? ' (expansion anchor)' : ''}` });
  }
  else for (const [c, d] of [[cA + jt, 1], [cB - jt, -1], ...(mid ? [[cm + jt, 1]] : [])]) for (const a of [a0 + jt + 60, a1 - jt - 60]) b.angleBracket({ c: A2.p(a, c, 0), nA: A2.d(0, 0, 1), nB: A2.d(0, d, 0), note: `landing frame to the floor${slab ? ' (expansion anchor)' : ''}` });
  const boards = Math.ceil(Wl / Number(String(T.tread).split('x')[1])), wd = Wl / boards;
  for (let j = 0; j < boards; j++) {
    A2.box('Stair landing deck (vilplan)', T.tread, [a0, cA + j * wd, zt], [a1, cA + (j + 1) * wd, zL], { groups: ['panels'], role: ROLE.landingDeck, rip: wd, origin: 'rule:storey.stairs', element: `stairs/${tag}/deck/${j}`, note: 'limfog furu, glued and screwed from above (holes plugged)' });
    for (const a of [a0 + jt / 2, a1 - jt / 2]) for (const f of [0.25, 0.75]) A2.screw([a, cA + (j + f) * wd, zL - 10], [0, 0, -1], { through: tt - 10, receive: dF, penetration: 40, type: 'structural_screw_5', label: 'stair landing deck – rim, from above, hole plugged (+ glue)' });
  }
  return { cA, cB, zL, dF, zb, zt, posts, cj, nj, boards, wd, fr, jt, jd, a0, a1, postCount: posts ? (mid ? 6 : 4) : 0 };
}

/** Build the quarter-landing stair; returns its layout (model.layout.stairs) for the drawings. */
export function quarterStairs(h, fl, o) {
  const { b, rules } = h, { T, K, F, n, rise, going, nos, W, ts, tt, gd, k, cosA, angle, Htot, src, str, cls, mat } = o;
  const rect = fl.stairs.rect, hw = src.shape === 'halfwinder', winding = src.shape === 'winder', half = src.shape === 'half' || hw, m = winding || hw ? winders(W, T.going_min_mm) : 1;
  const lift = hw ? 2 * m - 1 : m - 1, ctx = { ...o, rect, m, half, hw, lift, gap: T.half_gap_mm };
  const what = hw ? 'half-turn winding' : winding ? 'winding' : half ? 'half-landing' : 'quarter-landing';
  const fixedN1 = Number.isInteger(Number(src.landing)) && Number(src.landing) > 0 ? Number(src.landing) : null;
  const most = n - 2 - lift;
  if (fixedN1 && fixedN1 > most) b.message('warning', `Stairs: ${fixedN1} risers below the landing leave no upper flight (${n} risers in all); the landing is put after ${most}.`, 'storey.stairs');
  const n1s = fixedN1 ? [Math.min(fixedN1, most)] : Array.from({ length: most }, (_, i) => most - i);
  const sides = src.turn === 'left' || src.turn === 'right' ? [-1, 1].filter((s) => plan(h, ctx, 1, s).turn === src.turn) : [-1, 1];
  const all = n1s.flatMap((n1) => sides.map((s) => plan(h, ctx, n1, s)));
  const Q = all.find((p) => p.ok) ?? all.slice().sort((p, q) => (q.clash.length ? -1e6 : 0) + Math.min(0, q.hr - T.headroom_mm) * 10 + Math.min(0, q.down - T.landing_min_mm) - ((p.clash.length ? -1e6 : 0) + Math.min(0, p.hr - T.headroom_mm) * 10 + Math.min(0, p.down - T.landing_min_mm)))[0];
  const { n1, n2, run1, run2, zL, zS, o2, at2, atL, cA, cB } = Q, Wl = cB - cA;
  if (Q.clash.length) b.message('warning', `Stairs: the ${what} stair runs into wall${Q.clash.length > 1 ? 's' : ''} ${Q.clash.map((w) => w.id).join(', ')} of the ground storey; turn the other way, change the landing or move the opening.`, 'storey.stairs');
  if (Q.hr < T.headroom_mm && (winding || hw)) b.message('warning', `Stairs: ${Math.round(Q.hr)} mm headroom over the winding treads under the floor beside the opening; BFS 2024:9 2 kap. 25 § asks ${T.headroom_mm} mm – lengthen the opening over the turn, or widen it over the lower flight.`, 'storey.stairs');
  else if (Q.hr < T.headroom_mm) b.message('warning', `Stairs: ${Math.round(Q.hr)} mm headroom under the floor beside the opening (lower flight or landing at ${Math.round(zL)} mm); BFS 2024:9 2 kap. 25 § asks ${T.headroom_mm} mm – fewer risers below the landing, or widen the opening over the lower flight.`, 'storey.stairs');
  if (!Q.clash.length && Q.down < T.landing_min_mm) b.message('warning', `Stairs: ${Math.round(Q.down)} mm free in front of the bottom step (to a wall) – keep at least ${T.landing_min_mm} mm (practice).`, 'storey.stairs');
  // --- the landing: rims and a middle joist of 45 × 220 (ripped when the landing is low), on posts, decked with limfog;
  // a half turn with winding treads: a square frame under the first corner, and the trappöga and the second corner on a
  // frame of their own one rise above the first corner's top tread
  const A2 = axes(b, { o: [o2[0], o2[1], 0], u: [K.e[0], K.e[1], 0], v: [K.v[0], K.v[1], 0] });
  const [jt, jd] = String(T.landing_joist).split('x').map(Number), a0 = -nos - W, a1 = -nos, dF0 = Math.min(jd, zL - tt);
  const S = rules.structure, I = S.imposed.stairs, L = h.loads;
  const joist = sizeMember({ S, cat: b.cat, snow: L.snow, serviceClass: L.serviceClass, safetyClass: L.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [{ kind: 'solid', width: jt, depth: dF0, section: T.landing_joist, groups: ['structural'] }], L: W - jt, load: { g: T.dead_load_kn_m2, q: I.q, width: W / 2 }, limit: S.deflection.joist, bearing: jt, support: 'the rims' });
  report(b, 'Stair landing joist (vilplan)', joist, `${jt} × ${Math.round(dF0)} ${joist.cls}, span ${Math.round(W - jt)} mm`);
  b.begin('Stair landing (vilplan)', `${Math.round(W)} × ${Math.round(Wl)} at ${Math.round(zL)} mm, after ${n1} riser${n1 > 1 ? 's' : ''}`);
  const sL = Q.cLow < 0, zU = zL + m * rise;
  const frames = hw ? [landingFrame(h, A2, o, { cA: sL ? cA : cB - W, cB: sL ? cA + W : cB, zL, tag: 'landing' }), landingFrame(h, A2, o, { cA: sL ? cA + W : cA, cB: sL ? cB : cB - W, zL: zU, tag: 'landing2' })]
    : [landingFrame(h, A2, o, { cA, cB, zL, tag: 'landing', mid: half })];
  const F0 = frames[0], { dF, zb, boards, wd } = F0, fA = frames[hw && !sL ? 1 : 0], fB = frames[hw && sL ? 1 : 0];
  if (winding) winderBoxes(b, A2, { T, W, m, side: Q.side, a1, zL, rise, tt, nos });
  if (hw) {
    winderBoxes(b, A2, { T, W, m, side: Q.side, a1, zL, rise, tt, nos, map: squareMap({ W, side: Q.side, a1, first: true, c0: sL ? -T.half_gap_mm : W + T.half_gap_mm }), tag: 'winder' });
    winderBoxes(b, A2, { T, W, m, side: Q.side, a1, zL: zU, rise, tt, nos, tag: 'winder2' });
  }
  b.end();
  // --- the flights: upper from the landing to the floor, lower from the floor to the landing
  const { U, Lw, cut } = flights(h, A2, { ...o, Q, a1, zb, half });
  b.item('wood_glue_pu', 1, `stair: treads${o.solid ? '' : ' in the housings'}, strips and the landing deck glued`);
  guarding(h, A2, { ...o, Q, a0, a1, jt, frames, fA, fB, half, str, rect, zUnder: o.zUnder, level: (a, c) => zL + turnLevel(ctx, Q.side, a, c) * rise });
  b.end();
  const head = Number.isFinite(Q.hr) ? `${Math.round(Q.hr)} mm` : 'open above';
  if (hw) b.message('info', `Stairs: built on site with ${2 * m} winding treads in a half turn (halvsvarvstrappa med vridna steg, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm in the flights and ${Math.round(walkGoing(W, m))} mm on the walking line in the turns, ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the first corner (frame at ${Math.round(zL)} mm), the trappöga and the second corner on a frame at ${Math.round(zU)} mm, turning ${Q.turn}, ${n2} from the last winding tread to the floor; arriving at the ${K.id} end of the opening; headroom ${head}. The treads run to a point at the inner corners: keep the handrail on the outer side. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm} on the walking line, headroom ${T.headroom_mm}).`, 'storey.stairs');
  else if (winding) b.message('info', `Stairs: built on site with ${m} winding treads (kvartsvarvstrappa med vridna steg, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm in the flights and ${Math.round(walkGoing(W, m))} mm on the walking line in the turn, ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the turn, turning ${Q.turn}, ${n2} from the last winding tread to the floor; arriving at the ${K.id} end of the opening; headroom ${head}. The treads run to a point at the inner corner: keep the handrail on the outer side. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm} on the walking line, headroom ${T.headroom_mm}).`, 'storey.stairs');
  else if (half) b.message('info', `Stairs: built on site with a half landing (halvsvarvstrappa, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm (2 · rise + going = ${Math.round(F.step)} mm), ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the landing ${Math.round(W)} × ${Math.round(Wl)} at ${Math.round(zL)} mm, turning ${Q.turn}, ${n2} to the floor; the two flights side by side, ${ctx.gap} mm apart (trappöga); arriving at the ${K.id} end of the opening; headroom ${head}. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm}, headroom ${T.headroom_mm}, landing as deep as the stair is wide) and the step rule (practice).`, 'storey.stairs');
  else b.message('info', `Stairs: built on site with a quarter landing (kvartsvarvstrappa, stringers ${mat} ${str.section}): ${n} risers of ${rise.toFixed(1)} mm, going ${going} mm (2 · rise + going = ${Math.round(F.step)} mm), ${angle.toFixed(1)}°; ${n1} riser${n1 > 1 ? 's' : ''} to the landing ${Math.round(W)} × ${Math.round(W)} at ${Math.round(zL)} mm, turning ${Q.turn}, ${n2} to the floor; arriving at the ${K.id} end of the opening; headroom ${head}. Checked against BFS 2024:9 and practice (going ≥ ${T.going_min_mm}, headroom ${T.headroom_mm}, landing as wide as the stair) and the step rule (practice).`, 'storey.stairs');
  const treads = [...(n1 > 1 ? Array.from({ length: n1 - 1 }, (_, j) => ({ poly: [atL(j * going - nos, 0), atL((j + 1) * going, 0), atL((j + 1) * going, W), atL(j * going - nos, W)], z: (j + 1) * rise })) : []),
    ...Array.from({ length: n2 - 1 }, (_, j) => ({ poly: [at2(j * going - nos, 0), at2((j + 1) * going, 0), at2((j + 1) * going, W), at2(j * going - nos, W)], z: zS + (j + 1) * rise }))];
  const sq = (x, y) => at2(a1 - x, Q.side < 0 ? y : W - y), arc = (f) => [0, 1, 2, 3, 4, 5, 6].map((i) => f((W / 2) * Math.cos((i * Math.PI) / 12), (W / 2) * Math.sin((i * Math.PI) / 12)));
  const turnLine = winding ? arc(sq) : [at2(a0 + W / 2, W / 2)], first = squareMap({ W, side: Q.side, a1, first: true, c0: sL ? -T.half_gap_mm : W + T.half_gap_mm }), sqL = (x, y) => at2(...first.at(x, y));
  const walk = hw ? [n1 > 1 ? atL(-nos, W / 2) : at2(a1, Q.cLow + W / 2), ...arc(sqL), ...arc(sq), at2(run2, W / 2)] : half ? [n1 > 1 ? atL(-nos, W / 2) : at2(a1, Q.cLow + W / 2), at2(a0 + W / 2, Q.cLow + W / 2), at2(a0 + W / 2, W / 2), at2(run2, W / 2)]
    : [...(n1 > 1 ? [atL(-nos, W / 2)] : [Q.side < 0 ? at2(a0 + W / 2, 0) : at2(a0 + W / 2, W)]), ...turnLine, at2(run2, W / 2)];
  const D = str.depth, vD = D / cosA;
  return {
    shape: hw ? 'halfwinder' : winding ? 'winder' : half ? 'half' : 'quarter', n, n1, n2, zL, z0: zS, nUp: n2, turn: Q.turn, zS,
    winders: winding ? Array.from({ length: m }, (_, j) => ({ poly: wedge(W, m, j).map(([x, y]) => sq(x, y)), z: zL + j * rise }))
      : hw ? [...Array.from({ length: m }, (_, j) => ({ poly: wedge(W, m, j).map(([x, y]) => sqL(x, y)), z: zL + j * rise })), { poly: [at2(a0, 0), at2(a1, 0), at2(a1, sL ? -T.half_gap_mm : W + T.half_gap_mm), at2(a0, sL ? -T.half_gap_mm : W + T.half_gap_mm)], z: zU },
        ...Array.from({ length: m }, (_, j) => ({ poly: wedge(W, m, j).map(([x, y]) => sq(x, y)), z: zU + j * rise }))] : null, rise, going, run: run2, nosing: nos, width: W, inner: o.inner, angle, Htot, step: F.step, top: K.id,
    headroom: Q.hr, aEdge: run2 - o.Lg, zUnder: o.zUnder, e: K.e, v: K.v, o: o2,
    stringer: { kind: o.solid ? 'solid' : 'glulam', section: str.section, cls, depth: D, width: ts, length: Math.round(U.stringers[0].length), poly: U.poly, throat: cut?.upper.throat },
    lower: Lw ? { length: Math.round(Lw.stringers[0].length), n: n1, run: run1, ...(cut?.lower ? { wall: cut.lower.wall } : {}) } : null,
    ...(cut ? { wall: { ...cut.upper.wall, topLength: Math.round(cut.upper.wall.topLength) }, wallSection: T.wall, wallCls: b.cat.calcClass(T.wall) } : {}),
    landing: { size: W, length: Wl, joists: frames.reduce((t, f) => t + f.nj - 1, 0), postCount: frames.reduce((t, f) => t + f.postCount, 0), dF, zb, posts: F0.posts, zU: hw ? zU : null, frames: frames.map((f) => ({ length: f.cB - f.cA, joists: f.nj - 1, postCount: f.postCount, post: f.zt, dF: f.dF, strips: f.boards, stripWidth: f.wd })), joist: T.landing_joist, post: T.landing_post, joistCls: b.cat.calcClass(T.landing_joist), postCls: b.cat.calcClass(T.landing_post), poly: Q.land, strips: boards, stripWidth: wd, a0, a1, joistLength: Math.round(W - 2 * jt) },
    cut: cut ? { stringer: [rise / 2 - tt - vD, -tt], tread: [0, W], wall: [rise / 2 - tt - vD - cut.upper.tp, rise / 2 - tt - vD], ww: cut.upper.ww }
      : { stringer: [T.stringer_above_nosing_mm + (o.depth / 2) * k - vD, T.stringer_above_nosing_mm + (o.depth / 2) * k], tread: [ts - gd, W - ts + gd] },
    tread: { t: tt, depth: o.depth, length: cut ? W : o.inner + 2 * gd, board: T.tread }, housing: cut ? 0 : gd, strip: o.sh ? { section: T.strip, cls: b.cat.calcClass(T.strip), h: o.sh } : null,
    riser: o.riser ? { t: o.riser, section: T.riser, h: cut ? rise - tt : rise, at: cut ? -o.riser : 0 } : null,
    treads: treads.map((x) => x.poly), treadZ: treads.map((x) => x.z), walk,
    footprint: [Q.up, Q.land, Q.low].filter(Boolean), strength: { stringer: str.result?.utilisation, tread: o.tr.utilisation, landing: joist.result?.utilisation },
  };
}

/**
 * The two flights of a stair with a landing: housed limträ stringers fixed with angle brackets to the header, the landing
 * rims and the floor; or cut stringers (*sågade vangstycken*) of konstruktionsvirke, each on its stud wall (stairwall.js)
 * – the upper flight's walls down to the floor beside the landing, its stringers plumb cut against the landing rim.
 */
function flights(h, A2, G) {
  const { b } = h, { T, W, ts, nos, rise, going, k, cosA, vD, tt, angle, Htot, str, cls, mat, slab, solid, Q, a1, zb, half } = G, { n1, n2, run1, run2, zL, zS, oL, uL, vL } = Q;
  const note = (what) => `${mat} ${cls}: ${what} (${angle.toFixed(1)}°)`, AL = n1 > 1 ? axes(b, { o: [oL[0], oL[1], 0], u: [uL[0], uL[1], 0], v: [vL[0], vL[1], 0] }) : null;
  const sides = /** @type {[number, number][]} */ ([[ts, 1], [W - ts, -1]]);
  if (solid) {
    const base = { T, rise, going, k, cosA, vD, tt, W, ts, section: str.section, angle, slab };
    const cu = cutStringers(b, A2, { ...base, n: n2, run: run2, z0: zS, foot: -nos, pre: 'stairs/upper' });
    cutTreads(A2, { ...G, n: n2, z0: zS, pre: 'stairs/upper' });
    b.message('info', `Stair stringers (vangstycken): 2 × konstruktionsvirke ${str.section.replace('x', ' × ')} ${cls}, cut (sågade), throat ${Math.round(cu.throat)} mm, carried along their length by a stud wall (trappvägg) ${T.wall.replace('x', ' × ')} c/c ${T.wall_spacing_mm}: a free-spanning cut stringer needs a throat ≥ ${T.throat_free_mm} mm and spans ≤ ${T.span_free_mm} mm (AWC DCA 6, practice).`, 'strength.stairs');
    for (const [c, s] of sides) {
      b.angleBracket({ c: A2.p(run2, c, zS + (n2 - 1) * rise - tt - 15), nA: A2.d(-1, 0, 0), nB: A2.d(0, s, 0), note: 'cut stair stringer to the header of the opening' });
      b.angleBracket({ c: A2.p(a1, c, zS - tt - 60), nA: A2.d(1, 0, 0), nB: A2.d(0, s, 0), note: ['winder', 'halfwinder'].includes(G.src.shape) ? 'cut stair stringer to the rim of the top winder box' : 'cut stair stringer to the landing rim' });
    }
    const cl = AL ? cutStringers(b, AL, { ...base, n: n1, run: run1, pre: 'stairs/lower' }) : null;
    if (AL && cl) {
      cutTreads(AL, { ...G, n: n1, pre: 'stairs/lower' });
      for (const [c, s] of sides) b.angleBracket({ c: AL.p(run1, c, Math.max(zb + 40, zL - rise - tt - 60)), nA: AL.d(-1, 0, 0), nB: AL.d(0, s, 0), note: 'cut stair stringer to the landing rim' });
      if (cl.bare) {
        // no stud wall: the stringers on the floor, spanning to the landing rim on their throat
        for (const [c, s] of sides) b.angleBracket({ c: AL.p(Math.max(60, cl.outline[cl.outline.length - 1][0] / 2), c, 0), nA: AL.d(0, 0, 1), nB: AL.d(0, s, 0), note: `cut stair stringer to the floor${slab ? ' (2 expansion anchors)' : ''}` });
        if (slab) b.item('expansion_bolt', 4, 'the lower cut stringers to the slab');
        const S = h.rules.structure, I = S.imposed.stairs, L = h.loads, gSelf = (cl.throat * ts * 1e-6 * b.cat.density('structural') * 9.81) / 1000;
        const lu = lineLoad(S, { g: T.dead_load_kn_m2 * cosA, q: I.q * cosA, width: W / 2, gSelf, safetyClass: L.safetyClass });
        const r = beam(S, { cls, b: ts, h: cl.throat, L: cl.span, psi2: I.psi2, serviceClass: L.serviceClass, duration: I.duration, limit: S.deflection.joist, bearing: 100, support: 'the floor and the landing rim', uls: lu.uls, ulsPermanent: lu.ulsPermanent, G: lu.G, Q: lu.Q });
        report(b, 'Lower stair stringer (cut, on the floor)', { ok: r.ok, result: r, L: cl.span, load: lu }, `konstruktionsvirke ${str.section.replace('x', ' × ')} ${cls}, throat ${Math.round(cl.throat)} mm, span ${Math.round(cl.span)} mm`);
      }
    }
    if (slab) b.item('expansion_bolt_120', cu.anchors + (cl?.anchors ?? 0), 'bottom plates of the stair walls to the slab');
    if (slab) b.item('expansion_bolt', half ? 6 : 4, 'landing posts or frame to the slab');
    return { U: { stringers: cu.stringers, poly: cu.outline }, Lw: cl ? { stringers: cl.stringers, poly: cl.outline } : null, cut: { upper: cu, lower: cl } };
  }
  const U = housedFlight(A2, { ...G, n: n2, z0: zS, zBot: zb, zTop: Htot, pre: 'stairs/upper', note: note('plumb cut at the top against the header, at the foot against the landing rim') });
  for (const [c, s] of sides) {
    for (const z of [Htot - 80, Htot - 200]) b.angleBracket({ c: A2.p(run2, c, z), nA: A2.d(-1, 0, 0), nB: A2.d(0, s, 0), note: 'stair stringer to the header of the opening' });
    b.angleBracket({ c: A2.p(a1, c, zS - 70), nA: A2.d(1, 0, 0), nB: A2.d(0, s, 0), note: 'stair stringer to the landing rim' });
  }
  let Lw = null;
  if (AL) {
    Lw = housedFlight(AL, { ...G, n: n1, z0: 0, zBot: 0, zTop: zL, pre: 'stairs/lower', note: note('plumb cut at the top against the landing rim, level cut on the floor') });
    for (const [c, s] of sides) {
      b.angleBracket({ c: AL.p(run1, c, Math.max(zb + 40, zL - 110)), nA: AL.d(-1, 0, 0), nB: AL.d(0, s, 0), note: 'stair stringer to the landing rim' });
      b.angleBracket({ c: AL.p(60, c, 0), nA: AL.d(0, 0, 1), nB: AL.d(0, s, 0), note: `stair stringer to the floor${slab ? ' (2 expansion anchors)' : ''}` });
    }
  }
  stringerToWall(h, A2, { run: run2, W, ts, poly: U.poly, label: 'upper stair stringer' });
  if (AL && Lw) stringerToWall(h, AL, { run: run1, W, ts, poly: Lw.poly, label: 'lower stair stringer' });
  if (slab) b.item('expansion_bolt', (half ? 6 : 4) + (n1 > 1 ? 4 : 0), 'landing posts or frame and the lower stringers to the slab');
  return { U, Lw, cut: null };
}

/** The railings of guarding() in 3D and on the drawings (stairrail.js): along the flights over the nosings, round the landing over its deck or winding treads. */
function drawGuard(h, G, edges) {
  const { Q, T, nos, tt, k, rise, a0, a1, half, solid, str, frames, rect, zUnder, level } = G, up = Q.zS + rise, P = h.rules.framing.railing;
  const line = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); return (z) => [z, z + L * k]; };
  return drawRails(h, edges.map(([p, q, n, , kind]) => {
    if (!kind) {
      const lower = Q.n1 > 1 && [0, G.W].some((c) => Math.hypot(...Q.atL(-nos, c).map((x, i) => x - p[i])) < 1), [zp, zq] = line(p, q)(lower ? rise : up);
      const across = half && Q.n1 > 1 && (p[0] - Q.at2(0, (Q.cA + Q.cB) / 2)[0]) * n[0] + (p[1] - Q.at2(0, (Q.cA + Q.cB) / 2)[1]) * n[1] < 0;
      return { p, q, n, zp, zq, over: solid ? 0 : T.stringer_above_nosing_mm, cls: str.cls, depth: str.depth, narrow: across };
    }
    const at = (f) => (kind === 'back' ? level(a0 + 20, Q.cA + f * (Q.cB - Q.cA)) : level(a0 + f * (a1 - a0), kind === 'A' ? Q.cA + 20 : Q.cB - 20)), [zp, zq] = overSteps(at);
    return { p, q, n, zp, zq, cls: h.b.cat.calcClass(T.landing_joist), depth: Math.min(...frames.map((f) => f.dF)) + Math.max(0, Math.min(zp, zq) - Q.zL), hold: Math.min(...frames.map((f) => f.dF)), deck: tt, sheet: { ...P.deck_screw, t1: tt } };
  }), { rect, zUnder });
}

/** The guarding of a stair with a landing: a railing along every open edge (flights and the outer edges of the landing), a handrail on a wall. */
function guarding(h, A2, G) {
  const { b, rules } = h, { K, Q, W, nos, ts, tt, cosA, a0, a1, jt, frames, fA, fB, half, str, T } = G, { n1, run1, run2, at2, atL, vL, cA, cB } = Q, Wl = cB - cA;
  const edge = (p, q, nrm) => !h.walls.some((w) => overlap([p, q, [q[0] + nrm[0] * 120, q[1] + nrm[1] * 120], [p[0] + nrm[0] * 120, p[1] + nrm[1] * 120]], wallPoly(w)));
  const neg = (x) => [-x[0], -x[1]], slope = 1 / cosA;
  // the landing edges: its back, and the side not met by the lower flight (a half landing: both sides)
  const sideA = [at2(a0, cA), at2(a1, cA), neg(K.v), W, 'A'], sideB = [at2(a0, cB), at2(a1, cB), K.v, W, 'B'];
  const edges = [[at2(-nos, 0), at2(run2, 0), neg(K.v), (run2 + nos) * slope], [at2(-nos, W), at2(run2, W), K.v, (run2 + nos) * slope],
    [at2(a0, cA), at2(a0, cB), neg(K.e), Wl, 'back'], ...(half ? [sideA, sideB] : [Q.side < 0 ? sideB : sideA]),
    ...(n1 > 1 ? [[atL(-nos, 0), atL(run1, 0), neg(vL), (run1 + nos) * slope], [atL(-nos, W), atL(run1, W), vL, (run1 + nos) * slope]] : [])];
  const free = edges.map(([p, q, nr]) => edge(p, q, nr)), open = edges.filter((x, i) => free[i]), drawn = drawGuard(h, G, open);
  const openM = open.reduce((s, x, i) => s + x[3] * drawn[i].part, 0) / 1000, wallM = edges.reduce((s, x, i) => s + (free[i] ? 0 : x[3]), 0) / 1000;
  if (openM) railFill(h, openM, 'm along the open sides of the flights and the landing, with the handrail (BFS 2024:9 2 kap. 10–13 §§)');
  flightPosts(h, open.reduce((n, x, i) => n + (x[4] ? 0 : drawn[i].posts), 0), { depth: str.depth, width: ts, cls: str.cls });
  // the open sides of the landing: posts through the rims, the deck screwed closer there, a noggin behind the side rim
  const lands = edges.filter((x, i) => free[i] && x[4]);
  if (lands.length) {
    const P = rules.framing.railing.deck_screw, row = (/** @type {(u: number) => number[]} */ at, u0, u1, dF) => { for (let u = u0 + 75; u < u1 - 40; u += P.spacing_mm) A2.screw(at(u), [0, 0, -1], { through: tt - 10, receive: dF, penetration: 40, type: 'structural_screw_5', label: 'stair landing deck – rim at a railing, from above, hole plugged (+ glue)' }); };
    lands.filter((x) => x[4] !== 'back').forEach((x, k) => {
      const f = x[4] === 'B' ? fB : fA, { cj, nj, zb, zt, zL, dF, fr } = f;
      const c = x[4] === 'B' ? cB - jt / 2 : cA + jt / 2, [p, q] = x[4] === 'B' ? [cj[nj - 1] + jt, cB - jt] : [cA + jt, cj[1]], mid = (a0 + a1) / 2;
      row((u) => [u, c, zL - 10], a0 + jt, a1 - jt, dF);
      A2.box('Stair landing noggin', T.landing_joist, [mid - jt / 2, p, zb], [mid + jt / 2, q, zt], { ...fr, role: ROLE.landingJoist, element: `stairs/${f === fA && fA !== frames[0] || f === fB && fB !== frames[0] ? 'landing2' : 'landing'}/noggin${k ? `/${k}` : ''}`, note: 'behind the railing posts: the rim cannot twist' });
      for (const [y, d] of [[p - jt, 1], [q + jt, -1]]) for (const f of [1 / 3, 2 / 3]) A2.screw([mid, y, zb + f * dF], [0, d, 0], { through: jt, receive: q - p, penetration: 70, type: 'structural_screw_6', label: 'stair landing: rim – noggin' });
    });
    if (lands.some((x) => x[4] === 'back')) for (const f of frames) row((u) => [a0 + jt / 2 + 12, u, f.zL - 10], f.cA, f.cB, f.dF);
    landingPosts(h, open.reduce((n, x, i) => n + (x[4] ? drawn[i].posts : 0), 0), { depth: Math.min(...frames.map((f) => f.dF)), rim: jt, cls: b.cat.calcClass(T.landing_joist), deck: tt, screw: { ...P, t1: tt } });
  }
  if (wallM) b.item('stair_handrail', Math.ceil(wallM), 'm on the walls beside the stair, with brackets');
}
