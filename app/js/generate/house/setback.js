// A smaller upper storey, set back from one long (eaves) side of the ground storey (*indragen övervåning*, docs/variants.md;
// 2026-12-24). On a rectangular plan the upper storey is a rectangle whose wall on that side stands d (rules
// framing.house.storey.setback) inside the ground storey's eaves wall; its other three walls stand on the ground walls.
// - The set-back wall stands on the intermediate floor over a load-bearing interior wall of the ground storey whose centre
//   line lies in the wall's load-bearing frame: the floor joists are supported there (storey.js), blocking between them
//   under the wall line takes its bottom plate screws, the wall below carries the upper wall, its share of the main roof,
//   the floor and the high side of the lean-to (storey.js lineLoads). Without such a wall: an error that asks for one.
// - The main roof stands on the upper storey (its strips from the upper outline, index.js).
// - The strip outside it gets a lean-to roof against the upper wall (*pulpettak mot vägg*): the floor joists run on as the
//   ceiling joists of a cold lean-to attic; rafters from a wall plate on the rim over the ground eaves wall up to a ledger
//   (*bärlina*) screwed into the studs of the upper wall; covering, underlay and battens as the main roof; an abutment
//   flashing turned up the upper wall behind its cladding; triangles of studs and cladding over the gable walls. Snow
//   drifts against the upper wall (EN 1991-1-3 5.3.6, a triangle): the rafters, the ledger screws and the walls carry it.
// The main roof may be a gable, hip or mono-pitch roof on trusses or rafters, also over knee walls.
// Refused with the way out: set back on more than one side or on a gable side, together with an overhang, a strip outside
// the rule, the ridge across the set-back wall, no wall under the set-back wall (an open passage in it makes its header
// the beam), a stairs opening outside the upper storey, a window of the upper wall under the flashing.
import { snow, drift } from '../../structure/loads.js';
import { sizeMember } from '../../structure/members.js';
import { struct } from '../common.js';
import { refOf } from './plan.js';
import { ROLE } from '../../core/roles.js';
import { rad } from '../../core/geometry.js';
import { positions } from './floorgeom.js';

const ERR = 'storey.setback';
/** After a refusal (the b.message it is given): false. @param {any} _message */
const fail = (_message) => false;
const STRUCT = { groups: ['structural'], origin: 'rule:storey.setback' };

/**
 * A set-back upper storey from the sides of its outline against the ground storey's (overhang.js overhangOf: d < 0 is
 * inside). Returns { side, sg, d, ce, cs, wall } (side 0: the strip at c0 of the floor frame), or false after an error.
 * @param {any} h ground storey @param {{ d: number, k: number, wall: string }[]} sides a0, a1, c0, c1 @param {any} F floor frame
 */
export function setbackOf(h, sides, F) {
  const { b, rules } = h, C = rules.framing.house.storey.setback, roof = h.project.building.roof;
  const inside = sides.filter((s) => s.d < 0), other = sides.filter((s) => s.d > 0);
  if (inside.length > 1 || inside[0].k === 0) return fail(b.message('error', `Smaller upper storey: set back ${inside.map((s) => `${-s.d} mm from wall ${s.wall}`).join(' and ')}: generated only for an upper storey set back along one long (eaves) wall of a rectangular plan, its other walls on the ground walls – draw the other upper exterior walls on those of the ground storey (a set-back gable needs a roof of its own across the ridge).`, ERR));
  if (other.length) return fail(b.message('error', `Smaller upper storey: set back from wall ${inside[0].wall} and overhanging wall ${other[0].wall}: one or the other is generated – draw the upper wall over wall ${other[0].wall} on it.`, ERR));
  const s = inside[0], d = -s.d;
  if (d < C.min_mm || d > C.max_mm) return fail(b.message('error', `Smaller upper storey: set back ${d} mm from wall ${s.wall}: a strip of ${C.min_mm}–${C.max_mm} mm under a lean-to roof is generated (practice: a usable room under it) – move the upper wall to that range, or onto wall ${s.wall}.`, ERR));
  const ridgeAlongA = (roof.ridge ?? 'x') === (F.alongY ? 'x' : 'y');
  if (!ridgeAlongA) return fail(b.message('error', `Smaller upper storey: the ridge runs across the set-back wall ${s.wall}; the lean-to roof is built against an eaves wall of the upper storey – turn the ridge along it (Roof → Ridge direction).`, ERR));
  const cs0 = sides[2], side = s === cs0 ? 0 : 1, cAll = h.outline.map((p) => F.ac(p)[1]), ce = side ? Math.max(...cAll) : Math.min(...cAll);
  return { side, sg: side ? -1 : 1, d, ce, cs: ce + (side ? -d : d), wall: s.wall };
}

/**
 * After the upper plan is resolved: the upper wall on the set-back line, the load-bearing interior wall of the ground
 * storey under it (its centre line in the upper wall's load-bearing frame, along the whole wall), what the roof and the
 * storey may be. Sets S.upper, S.below, S.cw; errors name the way out. @param {any} h @param {any} hU @returns {boolean}
 */
export function setbackSupport(h, hU) {
  const { b } = h, S = hU.setback, F = crawlFrameOf(h);
  const up = hU.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[1] - S.cs) < 1));
  if (!up) return fail(b.message('error', 'Smaller upper storey: no exterior wall of the upper storey on the set-back line.', ERR));
  const t = refOf(up).t, lo = Math.min(S.cs, S.cs + S.sg * t), hi = Math.max(S.cs, S.cs + S.sg * t);
  const [ua0, ua1] = [up.a, up.b].map((p) => F.ac(p)[0]).sort((x, y) => x - y);
  const below = h.walls.filter((w) => !w.exterior && w.userLoadBearing !== false).map((w) => ({ w, A: F.ac(w.a), B: F.ac(w.b) }))
    .find(({ A, B }) => Math.abs(A[1] - B[1]) < 1 && A[1] > lo - 1 && A[1] < hi + 1 && Math.min(A[0], B[0]) < ua0 + 1 && Math.max(A[0], B[0]) > ua1 - 1);
  if (!below) return fail(b.message('error', `Smaller upper storey: the set-back wall ${up.id} of the upper storey has no wall under it: put a load-bearing interior wall in the ground storey along the whole wall, its centre line within the ${t} mm frame of wall ${up.id} (${Math.round(lo)}–${Math.round(hi)} mm across), or draw the upper wall over such a wall. Where the room below must stay open, a wide open passage in that wall (Open passage, no door) makes its header the glulam beam that carries the set-back wall; a beam in the floor without a wall under it is not generated.`, ERR));
  if (!below.w.loadBearing) b.message('info', `Interior wall ${below.w.id} carries the set-back wall ${up.id} of the upper storey, half of the main roof, the floor and the high side of the lean-to roof: it is load-bearing – its headers and studs are checked with those loads.`, ERR);
  below.w.loadBearing = true; below.w.carriesFloor = true;
  Object.assign(S, { upper: up.id, below: below.w.id, cw: below.A[1], t });
  const st = hU.src.stairs;
  if (st && (F.alongY ? [st.y0, st.y1] : [st.x0, st.x1]).some((x) => S.sg * (x - S.cs) < 0)) return fail(b.message('error', 'Smaller upper storey: the stairs opening lies outside the upper storey (over the strip under the lean-to roof) – move it inside the upper walls.', ERR));
  b.message('info', `Smaller upper storey: set back ${S.d} mm from wall ${S.wall}; its wall ${up.id} stands on the floor over wall ${below.w.id}, the strip in front gets a lean-to roof against it (pulpettak mot vägg) with a cold, insulated attic over the ceiling of the ground storey.`, ERR);
  return true;
}

/** The floor frame (crawl.js crawlFrame) of the ground storey: a along the long side, c across. */
function crawlFrameOf(h) {
  const xs = h.outline.map((p) => p[0]), ys = h.outline.map((p) => p[1]);
  const alongY = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  return alongY ? { alongY, ac: (p) => [p[0], p[1]], xy: (a, c, z) => [a, c, z] } : { alongY, ac: (p) => [p[1], p[0]], xy: (a, c, z) => [c, a, z] };
}

/**
 * The lean-to roof before the walls are framed: its geometry, the snow with the drift against the upper wall, the rafters
 * by calculation and the line loads on the walls under its two sides. h.lean. @param {any} h @param {any} hU @param {any} fl
 * @param {any} R the main roof (prepareRoof)
 */
export function prepareLean(h, hU, fl, R) {
  const { b, rules, project } = h, S = hU.setback, C = rules.framing.house.storey.setback, St = rules.structure, roof = project.building.roof;
  const cov = R.cov ?? rules.framing.house_roof.coverings[roof.covering], F = fl.F;
  const pitch = roof.leanPitch ?? Math.max(C.pitch_deg, cov.min_pitch);
  if (pitch < cov.min_pitch) b.message('error', `Lean-to roof: ${roof.covering.replace(/_/g, ' ')} needs a pitch of at least ${cov.min_pitch}° (product data); the lean-to has ${pitch}° – raise it (Roof → Pitch of the lean-to roof) or choose another covering.`, 'roof.pitch');
  const tan = Math.tan(rad(pitch)), ca = Math.cos(rad(pitch)), up = hU.walls.find((w) => w.id === S.upper), ground = h.walls.find((w) => w.id === S.wall);
  const wb = Math.max(0, ...up.layers.filter((l) => (l.kind === 'sheet' || l.kind === 'membrane') && l.q <= 0.5).map((l) => -l.p));
  const pw = Number(C.wall_plate.split('x')[1]), tp = Number(C.wall_plate.split('x')[0]), dl = Number(C.ledger.split('x')[1]);
  const zJ = fl.z0 + fl.depth, zP = zJ + tp, U = (x) => zP + (x - pw) * tan, xw = S.d - wb, xh = xw - 10, zL = U(xh);
  const build = (cov.boarding ? Number(cov.boarding.split('x')[0]) : 0) + cov.counter_batten + cov.batten + cov.tile_mm, ov = roof.overhang;
  // a mono-pitch main roof high over the set-back wall: the step is its high side, and its snow slides away from the lean-to
  const st0 = (hU.strips ?? h.strips)[0], monoHigh = roof.shape === 'mono' && ((st0.mono ?? 1) > 0) === (S.side === 1);
  const sk = h.loads.snow.sk, base = snow(St, sk, pitch), stepTop = hU.z + hU.H + R.build / R.ca + (monoHigh ? (st0.c1 - st0.c0) * R.tan : 0);
  // the main roof falls onto the lean-to: snow slides from it above 15° (EN 1991-1-3 5.3.6 (1) μs)
  const zRoof0 = zL + (Math.max(...C.rafter_depths) + build) / ca;
  const dr = drift(St, { sk, h: Math.max(0, stepTop - zRoof0) / 1000, b1: (st0.c1 - st0.c0) / 1000, b2: S.d / 1000, slides: R.pitch > 15 && !monoHigh });
  // a warm lean-to (leanwarm.js) carries its wool, battens and plasterboard: taken as an insulated ceiling (kN/m² of plan)
  const gCov = St.dead_loads.roof[roof.covering] / ca + (roof.leanWarm ? St.dead_loads.ceiling.insulated : 0), sAt = driftShape(base, dr, xw), s = sAt(xw);
  // rafters: simply supported from the wall plate to the ledger (EN 1995-1-1); the snow uniform at its value over the wall
  // plate, the rest of the drift triangle as point loads along the rafter
  const xp = pw / 2, xq = xw - 45 / 2, L = (xq - xp) / ca, common = { S: St, cat: b.cat, snow: base, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass };
  const s0 = sAt(xp), n = 10, points = Array.from({ length: n }, (_, i) => { const x = xp + ((xq - xp) * (i + 0.5)) / n; return { u: (x - xp) / ca, G: 0, Q: ((sAt(x) - s0) * C.rafter_spacing_mm * (xq - xp) * ca) / n / 1e6 }; }).filter((p) => p.Q > 1e-6);
  const r = sizeMember({ ...common, candidates: C.rafter_depths.map((x) => struct(x)), L, load: { g: gCov * ca * ca, q: s0 * ca * ca, width: C.rafter_spacing_mm }, points, limit: St.deflection.rafter, bearing: 45, support: 'the wall plate and the ledger' });
  const hr = r.depth, zRoof = zL + (hr + build) / ca;
  const reach = S.d + ov, { low, high } = leanReactions(sAt, gCov, -ov, xp, xq, S.d);
  const outer = Math.max(0, ...ground.layers.map((l) => -l.p));
  const a = h.outline.map((p) => F.ac(p)[0]), L0 = { ...S, F, pitch, tan, ca, pw, tp, dl, zJ, zP, U, xw, xh, zL, hr, build, ov, zRoof, reach, low, high, gCov, s, s0, sAt, base, drift: dr, rafter: r, a0: Math.min(...a), a1: Math.max(...a), wb };
  L0.X = (x) => S.ce + S.sg * x;
  L0.eavesTop = U(-outer) - fl.z0 - 10;                // the outer layers of the ground eaves wall stop under the rafters
  L0.outerFrom = zRoof + 30 - hU.z;                    // those of the upper wall start over the abutment flashing
  if (zL - dl < hU.z + 45 + 50) b.message('error', `Lean-to roof: its ledger would lie ${Math.round(hU.z + 95 - (zL - dl))} mm too low on the upper wall ${S.upper} (under its bottom plate); make the lean-to steeper or the strip deeper.`, 'roof.lean');
  if (dr && dr.s > base.s) b.message('info', `Snow drifts against the upper wall ${S.upper}: μ2 = ${dr.mu.toFixed(2)}, ${dr.s.toFixed(2)} kN/m² at the wall instead of ${base.s.toFixed(2)} on the lean-to roof, falling to it over ${dr.ls.toFixed(1)} m (EN 1991-1-3 5.3.6${R.pitch > 15 && !monoHigh ? ', the snow of the main roof sliding onto it' : ''}); the strip is ${(S.d / 1000).toFixed(1)} m, so ${s0.toFixed(2)} kN/m² are left over the wall plate (5.3.6 (3)). The rafters, the ledger and the walls are counted with this triangle.`, 'roof.drift');
  b.strengthResult('beam', 'Rafters of the lean-to roof', r, `45 × ${hr} C24 c/c ${C.rafter_spacing_mm}, span ${Math.round(L)} mm along the slope at ${pitch}°, snow ${s0.toFixed(2)}–${s.toFixed(2)} kN/m² from the eaves to the wall (the drift as a triangle)`, { code: 'strength.roof' });
  return L0;
}

/**
 * The snow on the lean-to (kN/m², of plan) at x mm from the ground eaves wall: the drift against the upper wall as EN
 * 1991-1-3 5.3.6 figure 5.7 draws it, μ2 · sk at the wall falling linearly to μ1 · sk at ls from it; a strip shorter
 * than ls ends with what is left at its eaves (5.3.6 (3)). Without a drift the uniform snow.
 * @param {{ s: number }} base @param {any} dr drift() or null @param {number} xw the face of the upper wall (mm from the eaves wall)
 */
export function driftShape(base, dr, xw) {
  if (!dr || dr.s <= base.s) return () => base.s;
  return (x) => base.s + (dr.s - base.s) * Math.max(0, 1 - Math.max(0, xw - x) / 1000 / dr.ls);
}

/**
 * The line loads (kN/m, characteristic) of the lean-to on its two supports: the wall plate at xp and the ledger at xq
 * (mm from the ground eaves wall), the roof from x0 (the eaves, outside) to x1 (the upper wall); the overhang on the plate.
 */
function leanReactions(sAt, gCov, x0, xp, xq, x1) {
  const n = 48, low = { G: 0, Q: 0 }, high = { G: 0, Q: 0 };
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n, dx = (x1 - x0) / n / 1000, t = Math.max(0, Math.min(1, (x - xp) / (xq - xp)));
    for (const [k, v] of [['G', gCov], ['Q', sAt(x)]]) { low[k] += v * dx * (1 - t); high[k] += v * dx * t; }
  }
  return { low, high };
}

/** The line loads (kN/m, characteristic) of the lean-to on a wall of the ground storey: the low side, or the high side through the upper wall. */
export function leanLoads(h, w) {
  const L = h.lean;
  if (!L) return { G: 0, Q: 0 };
  if (w.id === L.wall) return L.low;
  if (w.id === L.below) return L.high;
  return { G: 0, Q: 0 };
}

/**
 * Blocking between the joists under the set-back wall (its outer edge, where the bottom plate screws go in), screwed
 * through the joists; it closes the floor zone between the warm storey and the cold lean-to attic.
 * @param {any} h @param {any} fl
 */
export function setbackBlocking(h, fl) {
  const { b } = h, S = fl.setback, F = fl.F, z0 = fl.z0, hj = fl.depth, c = S.sg > 0 ? S.cs : S.cs - 45;
  for (const g of fl.groups) {
    // with the joists laid closer under a tiled wet room (wetfloor.js) in the bay the blocking crosses
    const xs = [...positions(fl, g), ...(g.extra ?? []).flatMap((/** @type {number[]} */ e, /** @type {number} */ k) => (g.sup[k] < c + 45 && g.sup[k + 1] > c ? e : []))];
    const occ = [[g.a0 - 1, g.a0 + 45], ...xs.map((a) => [a, a + 45]), [g.a1 - 45, g.a1 + 1]].sort((p, q) => p[0] - q[0]);
    for (let i = 0, top = -Infinity; i + 1 < occ.length; i++) {
      top = Math.max(top, occ[i][1]);
      const a0 = top, a1 = occ[i + 1][0];
      if (a1 - a0 < 50 || (fl.cuts ?? []).some((k) => k.a1 > a0 + 1 && k.a0 < a1 - 1 && k.c1 > c + 1 && k.c0 < c + 44)) continue;   // a squash block under a post is there
      const lo = F.xy(a0, c, z0), hi = F.xy(a1, c + 45, z0 + hj);
      b.box({ name: 'Blocking under the set-back wall', role: ROLE.eavesBlocking, section: `45x${hj}`, min: lo.map((x, j) => Math.min(x, hi[j])), max: lo.map((x, j) => Math.max(x, hi[j])), ...STRUCT, element: `storey/setback/blocking/${Math.round(a0)}`, note: `between the joists under the outer edge of wall ${S.upper}; takes its bottom plate screws and closes the floor zone towards the cold lean-to attic` });
      for (const [x, dd] of [[a0, 1], [a1, -1]]) b.screw({ pos: F.xy(x - dd * 45, c + 22.5, z0 + hj / 2), dir: F.xy(dd, 0, 0), through: 45, receive: a1 - a0, penetration: 60, type: 'structural_screw_6', label: 'joist – blocking under the set-back wall (through the joist)', pair: true });
    }
  }
}
