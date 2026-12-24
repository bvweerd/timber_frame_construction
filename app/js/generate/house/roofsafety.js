// Roof safety (*taksäkerhet*; rules house_roof.roof_safety, BFS 2024:9 15–24 §§): the roof ladder from the eaves to the
// ridge of a heated house (its roof has a ventilation hood to reach), the stop for a loose ladder at the eaves, and a
// snow guard over an entrance under the eaves, and the roof walkways (*takbrygga*) from the ladder to the hoods and the
// chimney that are serviced. Bought as kits for the covering. A proposal: the roofer decides.
import { ROLE } from '../../core/roles.js';
import { norm, add, mul } from '../../core/geometry.js';
import { facadeOf, openingsAlong } from './drainage.js';

const STEEL = '#3a3d40';

/** A flat bar on the roof of a run: a from–to along the eaves, t from–to up the roof (in plan), `off` above the covering. */
function bar(b, R, r, name, role, a, t, off, h = 25) {
  const A = R.A, k = Math.hypot(1, r.tan), n = norm(A.d(0, r.sd * r.tan / k, 1 / k));
  const P = (x, y) => add(A.p(x, r.c - r.sd * y, r.z + y * r.tan), mul(n, r.build + off));
  b.shape({ name, role, poly: [P(a[0], t[0]), P(a[1], t[0]), P(a[1], t[1]), P(a[0], t[1])], n, axis: R.F.along, t: h, colour: STEEL, layer: 'roof', kg: 1 });
}

/** @param {any} h the ground storey @param {any} top the context the roof stands on @param {any} R @param {any} roof the result of buildRoof */
export function roofSafety(h, top, R, roof) {
  const { project } = h, S = R.HR.roof_safety;
  if (!S || !project.heated) return;
  roof.safety = { ladder: null, guards: [], walkways: [], ladders: [], platform: null };
  if (R.roof.ladder !== false) { const L = ladder(h, top, R, roof, S); if (L && S.walkway) walkways(h, R, roof, S, L); }
  else h.b.message('warning', 'Roof ladder: none chosen on a heated house. Where the roof has to be walked on (ventilation hood, chimney) a fixed way over it is asked for (BFS 2024:9 15 and 19 §§).', 'roof.ladder');
  if (R.roof.snowGuard !== false && R.pitch > S.snow_guard.min_pitch) snowGuards(h, top, R, roof, S);
}

function ladder(h, top, R, roof, S) {
  const { b } = h, L = S.ladder, holes = R.dormerOut ?? [], pipes = roof.drainage?.runs.filter((r) => !r.hip).flatMap((r) => r.at.map((a) => ({ a, sd: r.sd }))) ?? [];
  // a place on the main roof, clear of the dormers, of the doors and windows below and of the downpipes
  let pick = null;
  // beside the chimney of a wood stove, else the ventilation hood: that is what one climbs to
  const goal = h.stove?.at ?? h.services?.air?.hood, ch = goal && R.F.ac(goal), climbs = (r) => !!ch && (r.c - ch[1]) * r.sd >= 0 && (r.c - ch[1]) * r.sd <= r.reach + 50 && ch[0] > r.u && ch[0] < r.v;
  for (const r of roof.eavesRuns.filter((r) => !r.hip).sort((p, q) => Number(climbs(q)) - Number(climbs(p)) || q.reach - p.reach || p.sd - q.sd)) {
    const busy = openingsAlong(h, R, facadeOf(top, r)).map((x) => x.a);
    const [lo, hi] = r.clear ?? [r.u + 700, r.v - 700];        // under the ridge, not under a hip
    const here = climbs(r), steps = Array.from({ length: Math.max(0, Math.floor((hi - lo) / 100) + 1) }, (_, i) => lo + 100 * i);
    if (here) steps.sort((p, q) => Math.abs(Math.abs(p - ch[0]) - 550) - Math.abs(Math.abs(q - ch[0]) - 550));
    for (const a of steps) {
      if (pick) break;
      if (here && Math.abs(a - ch[0]) < 450) continue;
      if (holes.some((d) => d.sd === r.sd && a > d.a0 - 800 && a < d.a1 + 800) || pipes.some((p) => p.sd === r.sd && Math.abs(p.a - a) < 500) || busy.some(([p, q]) => a > p - 350 && a < q + 350)) continue;
      pick = { r, a };
    }
    if (pick) break;
  }
  if (!pick) { b.message('warning', 'Roof ladder: no place on the roof clear of dormers with a free wall below it; choose the way up to the roof with the roofer.', 'roof.ladder'); return; }
  const { r, a } = pick, k = Math.hypot(1, r.tan), room = r.reach * k - L.from_eaves_mm - L.below_ridge_mm, [short, long] = L.sections_mm;
  const n = Math.max(1, Math.round(room / short)), kit = S.kits[r.covering], len = Math.min(n * short, r.reach * k - L.below_ridge_mm), t1 = r.reach - L.below_ridge_mm / k, t0 = Math.max(0, t1 - len / k);
  for (const d of [-200, 200]) bar(b, R, r, 'Roof ladder (takstege)', ROLE.roofLadder, [a + d - 15, a + d + 15], [t0, t1], 50);
  for (let t = t0 + 150 / k; t < t1; t += 300 / k) bar(b, R, r, 'Roof ladder (takstege): rung', ROLE.roofLadder, [a - 185, a + 185], [t, t + 30 / k], 55, 15);
  if (Math.floor(n / 2)) b.item(`roof_ladder_${kit}_${long}`, Math.floor(n / 2), `roof ladder ${(n * short) / 1000} m to the ridge and the ventilation hood`);
  if (n % 2) b.item(`roof_ladder_${kit}_${short}`, 1, 'the rest of the roof ladder');
  const eaves = r.z - (h.foundation?.zGround ?? -h.rules.framing.house.floor_above_ground_mm), low = eaves <= S.loose_ladder_max_eaves_mm;
  if (low) b.item('ladder_guard', 1, 'at the foot of the roof ladder');
  b.message('info', `Roof safety: a roof ladder of ${(n * short) / 1000} m to the ridge. ${low
    ? `The eaves are ${(eaves / 1000).toFixed(1)} m above the ground: a loose ladder with a stop against sliding is proposed`
    : `The eaves are ${(eaves / 1000).toFixed(1)} m above the ground, too high for a loose ladder (maker's limit ${S.loose_ladder_max_eaves_mm / 1000} m): a fixed wall ladder (väggstege) with fall protection is needed. It is not in the shopping list (no public price found), so the total is too low by it: ask the roofer`} (BFS 2024:9 15–19 §§). A proposal; choose it with the roofer.`, 'roof.safety');
  if (!low) b.infoLine('Not in the total', 'fixed wall ladder (väggstege) with fall protection to the eaves: ask the roofer for a price');
  roof.safety.ladder = { rails: [-200, 200].map((d) => [R.F.xy(a + d, r.c - r.sd * t0), R.F.xy(a + d, r.c - r.sd * t1)]), at: R.F.xy(a, r.c - r.sd * t1), length: n * short, wallLadder: !low,
    hood: h.services?.air?.hood ?? R.F.xy(a + ((ch && climbs(r) ? a > ch[0] : a < (r.u + r.v) / 2) ? 650 : -650), r.c - r.sd * Math.max(t0, r.reach - 900)) };
  return { r, a, t0, t1 };
}

function snowGuards(h, top, R, roof, S) {
  const { b } = h, C = S.snow_guard, runs = [...roof.eavesRuns, ...(R.dormerOut ?? []).map((d) => d.eaves)], seen = new Set();
  for (const r of runs) for (const { a: [p, q], o, ground } of openingsAlong(h, r.hip?.R ?? R, facadeOf(r.hip?.top ?? top, r))) {
    const mid = (p + q) / 2;
    // an entrance: a door on the ground storey; not a passage, a patio door or a garage door
    if (!ground || o.kind !== 'door' || o.width >= 1500 || o.product === 'passage' || mid < r.u || mid > r.v || seen.has(o.id)) continue;
    if (r.tan < Math.tan((C.min_pitch * Math.PI) / 180)) continue;
    seen.add(o.id);
    const n = Math.ceil((q - p + 2 * C.beyond_door_mm) / C.kit_mm), L = Math.min(n * C.kit_mm, r.v - r.u), u = Math.min(r.v - L, Math.max(r.u, mid - L / 2)), t = C.up_slope_mm / Math.hypot(1, r.tan);
    for (const off of [60, 130]) bar(b, r.hip?.R ?? R, r, 'Snow guard (snörasskydd)', ROLE.snowGuard, [u, u + L], [t, t + 30], off, 30);
    b.item(`snow_guard_${S.kits[r.covering]}`, n, `over the entrance ${o.id}`);
    roof.safety.guards.push({ door: o.id, line: [u, u + L].map((x) => (r.hip?.R ?? R).F.xy(x, r.c - r.sd * t)) });
  }
  if (roof.safety.guards.length) b.message('info', `Snow guard over the entrance ${roof.safety.guards.map((g) => g.door).join(', ')}: under the eaves of a roof steeper than ${C.min_pitch}° (BFS 2024:9 24 §; the pitch is practice from the former rules). A guard over a part of the roof can carry the snow of more than its own width: the supplier checks the fixings for the snow load.`, 'roof.snowGuard');
}

/**
 * Roof walkways (*takbrygga*): from the roof ladder L ({ r, a, t0, t1 }) to each hood or chimney that is serviced and
 * out of reach of the ladder; an object over the ridge gets a second ladder from the ridge down to its level. The
 * sweep's platform at the chimney (counted by stove.js) is drawn under it. Never moved round a dormer: a warning.
 */
function walkways(h, R, roof, S, L) {
  const { b } = h, W = S.walkway, [short, long] = W.sections_mm, kit = S.kits[L.r.covering], side = 215;
  // the sewage vent (avloppsluftare) asks no service: only the hoods of the air and the cooker, and the chimney
  const goals = [...(h.services?.hoods ?? []).filter((x) => !x.vent).map((x) => ({ at: x.at, r: x.cooker ? 140 : 200, what: x.cooker ? 'the roof hood of the cooker hood' : 'the exhaust hood of the ventilation' })),
    ...(h.stove ? [{ at: h.stove.at, r: h.stove.r, what: 'the chimney of the wood stove', chimney: true, platform: b.items.some((x) => x.id === 'chimney_platform') }] : [])];
  const main = roof.eavesRuns.filter((r) => !r.hip), ridgeC = (r) => r.c - r.sd * r.reach;
  // the roof plane of a run (its pieces between dormers) along the eaves at t up the roof: narrower up to a hip ridge
  const span = (r) => {
    const p = main.filter((x) => x.sd === r.sd && Math.abs(x.c - r.c) < 50), lo = Math.min(...p.map((y) => y.u)), hi = Math.max(...p.map((y) => y.v)), c = p.find((y) => y.clear)?.clear;
    return (t) => { const f = Math.min(1, Math.max(0, t / r.reach)); return c ? [lo + (c[0] - 300 - lo) * f, hi - (hi - c[1] - 300) * f] : [lo, hi]; };
  };
  const other = main.find((x) => x.sd === -L.r.sd && Math.abs(ridgeC(x) - ridgeC(L.r)) < 50 && L.a > span(x)(x.reach)[0] + 300 && L.a < span(x)(x.reach)[1] - 300);
  const sides = [{ r: L.r, a: L.a, t0: L.t0, t1: L.t1, goals: [], span: span(L.r) }, ...(other ? [{ r: other, a: L.a, goals: [], second: true, span: span(other) }] : [])], lost = [];
  for (const g of goals) {
    const [ga, gc] = R.F.ac(g.at), s = sides.find((x) => { const t = (x.r.c - gc) * x.r.sd, [lo, hi] = x.span(t); return t > -50 && t < x.r.reach + 50 && ga > lo && ga < hi; });
    if (!s) { lost.push(g.what); continue; }
    const k = Math.hypot(1, s.r.tan), t = (s.r.c - gc) * s.r.sd, top = t - (g.r + (g.platform ? 50 : W.below_mm)) / k;
    s.goals.push({ ...g, a: ga, t, top, bottom: top - (g.platform ? W.platform_mm[1] : W.width_mm) / k });
  }
  if (lost.length) b.message('info', `Roof walkway: no way from the roof ladder to ${lost.join(' and ')} (on another part of the roof than the ladder: a hip end or another wing); choose it with the roofer (BFS 2024:9 15–19 §§).`, 'roof.walkway');
  for (const s of sides.filter((x) => x.goals.length)) {
    const r = s.r, k = Math.hypot(1, r.tan), holes = (R.dormerOut ?? []).filter((d) => d.sd === r.sd), dormerTop = (d) => (r.c - (d.eaves.c - d.sd * d.eaves.reach)) * r.sd + 300 / k;
    if (s.second) {
      // a second ladder from the ridge down to the lowest object, hooked over the ridge (practice)
      s.t1 = r.reach - S.ladder.below_ridge_mm / k;
      const n = Math.max(1, Math.ceil(((s.t1 - Math.min(...s.goals.map((g) => g.bottom)) + 150 / k) * k) / short));
      s.t0 = Math.max(0, s.t1 - (n * short) / k);
      for (const d of [-200, 200]) bar(b, R, r, 'Roof ladder (takstege)', ROLE.roofLadder, [s.a + d - 15, s.a + d + 15], [s.t0, s.t1], 50);
      for (let t = s.t1 - 150 / k; t > s.t0; t -= 300 / k) bar(b, R, r, 'Roof ladder (takstege): rung', ROLE.roofLadder, [s.a - 185, s.a + 185], [t - 30 / k, t], 55, 15);
      if (Math.floor(n / 2)) b.item(`roof_ladder_${kit}_${long}`, Math.floor(n / 2), 'the ladder on the other side of the ridge, hooked over it');
      if (n % 2) b.item(`roof_ladder_${kit}_${short}`, 1, 'the rest of the ladder on the other side of the ridge');
      roof.safety.ladders.push({ rails: [-200, 200].map((d) => [R.F.xy(s.a + d, r.c - r.sd * s.t0), R.F.xy(s.a + d, r.c - r.sd * s.t1)]), length: n * short });
      b.message('info', `Roof safety: ${s.goals.map((g) => g.what).join(' and ')} on the other side of the ridge: a second roof ladder of ${(n * short) / 1000} m from the ridge down, hooked over it beside the first (BFS 2024:9 15–19 §§; practice). A proposal; choose it with the roofer.`, 'roof.walkway');
      if (holes.some((d) => s.a > d.a0 - 300 && s.a < d.a1 + 300 && s.t0 < dormerTop(d))) b.message('warning', 'Roof safety: the second roof ladder runs into a dormer; it is not moved. Choose its place with the roofer.', 'roof.walkway.dormer');
    }
    const w = sideWalkways(h, R, S, s, { k, kit, holes, dormerTop, side });
    roof.safety.walkways.push(...w.walks);
    if (w.platform) roof.safety.platform = w.platform;
  }
}

/**
 * The walkways of side s (a run with its ladder at a, from t0 to t1) to its objects, and the sweep's platform under a
 * chimney. Objects on the same side of the ladder whose walkways would lie within share_mm (along the slope) of each
 * other share one walkway, at the level of the lower one (of the platform if one of them is the chimney).
 */
function sideWalkways(h, R, S, s, { k, kit, holes, dormerTop, side }) {
  const { b } = h, W = S.walkway, r = s.r, [short, long] = W.sections_mm, out = { walks: [], platform: null }, plans = [];
  for (const g of [...s.goals].sort((p, q) => Math.abs(p.a - s.a) - Math.abs(q.a - s.a))) {
    // level with the object, kept on the ladder
    const depth = g.top - g.bottom, top = Math.min(s.t1, Math.max(g.top, s.t0 + depth)), dir = g.a >= s.a ? 1 : -1;
    if (g.platform) {
      const [pw] = W.platform_mm;
      bar(b, R, r, "Sweep's platform (skorstensbrygga)", ROLE.roofLadder, [g.a - pw / 2, g.a + pw / 2], [top - depth, top], 60, 30);
      out.platform = [[-1, top - depth], [1, top - depth], [1, top], [-1, top]].map(([e, t]) => R.F.xy(g.a + (e * pw) / 2, r.c - r.sd * t));
    }
    // within reach: the middle of the object at most reach_mm along the eaves from the edge of the ladder
    if (Math.abs(g.a - s.a) - side <= W.reach_mm) continue;
    // on past the object, not past the end of the roof plane (a verge, a hip)
    const [e0, e1] = s.span(top), to = g.platform ? g.a - (dir * W.platform_mm[0]) / 2 : dir > 0 ? Math.min(g.a + W.past_mm, e1 - 100) : Math.max(g.a - W.past_mm, e0 + 100), near = plans.find((p) => p.dir === dir && Math.abs(p.top - top) * k <= W.share_mm);
    if (!near) { plans.push({ dir, top, platform: !!g.platform, to, what: [g.what] }); continue; }
    near.to = dir * to > dir * near.to ? to : near.to;
    near.what.push(g.what);
    if (g.platform || (!near.platform && top < near.top)) { near.top = top; near.platform ||= !!g.platform; }
  }
  for (const p of plans) {
    const { dir, top, to } = p, from = s.a + dir * side, len = (to - from) * dir, units = Math.ceil(len / short), bottom = top - W.width_mm / k, [lo, hi] = [Math.min(from, to), Math.max(from, to)], what = p.what.join(' and ');
    bar(b, R, r, 'Roof walkway (takbrygga)', ROLE.roofLadder, [lo, hi], [bottom, top], 60, 30);
    for (let x = 0; x <= len + 1; x += W.bracket_mm) { const q = from + dir * Math.min(x, len - 15); bar(b, R, r, 'Roof walkway (takbrygga): bracket', ROLE.roofLadder, [q - 15, q + 15], [bottom - 40 / k, top + 40 / k], 30, 25); }
    if (Math.floor(units / 2)) b.item(`walkway_${kit}_${long}`, Math.floor(units / 2), `roof walkway from the roof ladder to ${what}`);
    if (units % 2) b.item(`walkway_${kit}_${short}`, 1, `the rest of the roof walkway to ${what}`);
    b.message('info', `Roof safety: a roof walkway (takbrygga) of ${(len / 1000).toFixed(1)} m along the roof from the roof ladder to ${what}, more than ${W.reach_mm} mm from the edge of the ladder (BFS 2024:9 15–19 §§; the reach is practice). Kits of ${short / 1000} and ${long / 1000} m with their brackets. A proposal; choose it with the roofer.`, 'roof.walkway');
    if (holes.some((d) => hi > d.a0 && lo < d.a1 && bottom < dormerTop(d))) b.message('warning', `Roof safety: the roof walkway to ${what} crosses a dormer; it is not moved. Choose the way with the roofer, or move the object.`, 'roof.walkway.dormer');
    out.walks.push({ edges: [bottom, top].map((t) => [lo, hi].map((x) => R.F.xy(x, r.c - r.sd * t))), to: what, length: Math.round(len) });
  }
  return out;
}
