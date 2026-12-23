// Roof safety (*taksäkerhet*; rules house_roof.roof_safety, BFS 2024:9 15–24 §§): the roof ladder from the eaves to the
// ridge of a heated house (its roof has a ventilation hood to reach), the stop for a loose ladder at the eaves, and a
// snow guard over an entrance under the eaves. Bought as kits for the covering. A proposal: the roofer decides.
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
  roof.safety = { ladder: null, guards: [] };
  if (R.roof.ladder !== false) ladder(h, top, R, roof, S);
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
  if (h.stove && (!climbs(pick.r) || Math.abs(pick.a - ch[0]) > 1200)) b.message('info', 'Roof ladder: it cannot stand beside the chimney of the wood stove (doors, windows or downpipes below). Ask the roofer for a walkway (takbrygga) from the ladder to the chimney; it is not in the shopping list.', 'roof.ladder');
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
