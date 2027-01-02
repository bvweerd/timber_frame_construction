// An upper storey that overhangs a gable wall of the ground storey (*utkragning över gaveln*, docs/storeys.md;
// 2026-12-25). The floor joists run along that wall, so they cannot cantilever over it: in a zone of rules
// framing.house.storey.overhang.lookout_ratio × the overhang inside the wall they give way to lookout joists (*utliggare*)
// at right angles to them, on the top plate of the gable wall, hung at their inner ends in joist hangers on a doubled
// joist that spans like the others. A rim joist on their tips carries the upper gable wall; blocking between them on the
// gable wall closes the floor zone; the underside is insulated and boarded like the overhang over a long wall
// (overhang.js soffit). NBC 9.23.9.9 (3): cantilevered joists at right angles to the main joists extend inward at least
// 6 × the cantilever and are fastened at their inner ends to an interior doubled header joist (via the Ontario mirror of
// the code text, obc-342.pages.dev, read 2026-12-25; codes-guides.nrc.ca for the limits). Checked: the lookout as a
// cantilever (EN 1995-1-1 6.1, 7.2), its hanger down and in uplift, the doubled joist with the lookouts' reactions and the
// net uplift on it (EN 1990 EQU).
import { cantilever, beam } from '../../structure/timber.js';
import { spacedPositions, clsOf } from '../common.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { hanger } from './connections.js';
import { soffitDepth } from './overhang.js';

const STRUCT = { groups: ['structural'], origin: 'rule:storey.lookout' };

/**
 * The lookout zones of the floor after it is sized (storey.js): per overhanging gable end { e, d, aw, tip, hf, plies, L,
 * cs, wall, upper, res, lift, Rdown }; errors where a lookout does not carry. @param {any} h @param {any} hU @param {any} fl
 */
export function prepareLookouts(h, hU, fl) {
  const { b, rules, loads } = h, S = rules.structure, C = rules.framing.house.storey.overhang, I = S.imposed.floor, F = fl.F;
  const ends = hU.overhang?.gable;
  if (!ends) return null;
  const A = h.outline.map((p) => F.ac(p)[0]), Cc = h.outline.map((p) => F.ac(p)[1]), ga = [Math.min(...A), Math.max(...A)], gc = [Math.min(...Cc), Math.max(...Cc)];
  const gd = S.safety.gamma_d[loads.safetyClass], Cb = S.combination, hj = fl.depth, s = fl.spacing;
  const ulsOf = (G, Q) => ({ G, Q, uls: Math.max(gd * Cb.g_610a * G, gd * (Cb.g_610b * G + Cb.q * Q)), ulsPermanent: gd * Cb.g_610a * G });
  const self = (45 * hj * 1e-6 * b.cat.density('structural') * 9.81) / 1000, T = S.joist_hangers.types.filter((x) => x.plies === 1 && hj >= x.min_depth).at(-1);
  const kH = S.timber.kmod[loads.serviceClass][I.duration] / S.joist_hangers.gamma_M;
  const out = [];
  for (const e of [0, 1].filter((k) => ends[k] > 0)) {
    const d = ends[e], sg = e ? -1 : 1, aw = ga[e], tip = aw - sg * d, hf = Math.round(aw + sg * C.lookout_ratio * d);
    const wall = h.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[0] - aw) < 1));
    const upper = hU.walls.find((w) => w.exterior && [w.a, w.b].every((p) => Math.abs(F.ac(p)[0] - tip) < 1));
    const bearing = wall ? refOf(wall).t : 95, L = Math.abs(hf - aw) - bearing / 2;
    // at the tip the upper gable wall with its gable triangle (on the mean) and the verge of the roof
    const H = hU.H + (hU.strips?.[0] ? ((hU.strips[0].c1 - hU.strips[0].c0) / 4) * Math.tan((h.project.building.roof.pitch * Math.PI) / 180) : 0);
    const verge = (h.project.building.roof.overhang ?? 0) / 1000;
    const q = ulsOf((S.dead_loads.floor_intermediate * s) / 1000 + self, ((I.q + I.partitions) * s) / 1000);
    const P = ulsOf(((S.dead_loads.wall * H) / 1000 + loads.gRoof * verge) * s / 1000, (loads.snow.s * verge * s) / 1000);
    const R2 = T ? kH * (T.R2_k ?? 0) : 0;
    const o = { cls: clsOf(h, hj), b: 45, h: hj, a: d, L, bearing, serviceClass: loads.serviceClass, duration: I.duration, psi2: I.psi2, limit: S.deflection.joist, q, P, gBack: (S.dead_loads.floor_intermediate * s) / 1000 + self };
    const lift = cantilever(S, o).lift, r = cantilever(S, { ...o, anchor: R2 });
    const max = hj >= C.deep_from_mm ? C.max_mm : C.max_shallow_mm;
    r.checks.push({ check: `overhang at most ${max} mm with lookout joists 45 × ${hj} (practice, NBC 9.23.9.9 (3))`, ref: 'NBC 9.23.9.9 (3)', value: d, limit: max, u: d / max, unit: 'mm' });
    const top = r.checks.reduce((x, c) => (c.u > x.u ? c : x));
    Object.assign(r, { ok: top.u <= 1, utilisation: top.u, governs: top.check });
    // the inner end into its hanger: down with the back span loaded (the tip at its own weight: on the safe side, all of it)
    const Rdown = (q.uls * L) / 2 / 1000 + (q.uls * d * d) / (2 * L) / 1000;
    const cs = spacedPositions(gc[0] + 45, gc[1] - 45, 45, s), z = { e, d, sg, aw, tip, hf, L, cs, wall: wall?.id ?? '?', upper: upper?.id ?? '?', res: r, lift, Rdown, R2, q, P, hanger: T };
    // the joist they hang on: doubled, tripled or of four plies, the first that carries their reactions
    for (const n of [2, 3, 4]) { Object.assign(z, { n, plies: Array.from({ length: n }, (_, k) => (e ? hf - 45 * (k + 1) : hf + 45 * k)), beam: headerBeam(h, fl, z, n) }); if (z.beam.r.ok) break; }
    out.push(z);
  }
  const st = fl.stairs;
  for (const z of out) if (st && Math.max(st.sa0, st.sa1) > Math.min(z.tip, z.hf) - 90 && Math.min(st.sa0, st.sa1) < Math.max(z.tip, z.hf) + 90) b.message('error', `Overhang over the gable wall ${z.wall}: the stairs opening lies in the zone of the lookout joists (${Math.round(Math.abs(z.hf - z.aw))} mm inside the wall) – move it out of that zone.`, 'storey.overhang');
  return out;
}

/**
 * The lookout joists, their hangers, the blocking on the gable wall, the screws of the tip rim and of the doubled joist,
 * the underside; the checks. @param {any} h @param {any} fl
 */
export function buildLookouts(h, fl) {
  const { b, rules } = h, F = fl.F, z0 = fl.z0, hj = fl.depth, I = rules.structure.imposed.floor;
  const box = (name, role, a0, a1, c0, c1, x) => { const lo = F.xy(Math.min(a0, a1), Math.min(c0, c1), z0), hi = F.xy(Math.max(a0, a1), Math.max(c0, c1), z0 + hj); b.box({ name, role, section: `45x${hj}`, min: lo.map((v, j) => Math.min(v, hi[j])), max: lo.map((v, j) => Math.max(v, hi[j])), ...STRUCT, ...x }); };
  for (const z of fl.look) {
    const inner = z.e ? Math.max(...z.plies) + 45 : Math.min(...z.plies), a0 = z.tip + z.sg * 45, wallIn = z.aw + z.sg * 45;
    for (const [i, c] of z.cs.entries()) {
      box('Lookout joist (utliggare)', ROLE.joist, a0, inner, c, c + 45, { element: `storey/lookout/${z.e}/${i}`, length: Math.abs(inner - a0), note: `over the top plate of gable wall ${z.wall}, ${z.d} mm past it; its inner end in a joist hanger on the doubled joist; the rim joist on its tip carries wall ${z.upper}` });
      hanger(h, { plies: 1, depth: hj, F: z.Rdown, U: z.lift, duration: I.duration, what: 'lookout joist on the joist of several plies', pos: F.xy(inner, c + 22.5, z0 + hj / 2), n: F.xy(-z.sg, 0, 0), axis: F.xy(0, 1, 0), size: [65, hj - 20, 2], note: 'lookout joist in the doubled joist (holds it down as well)' });
      b.screw({ pos: F.xy(z.tip + z.sg * 1, c + 22.5, z0 + hj / 2), dir: F.xy(z.sg, 0, 0), through: 45, receive: Math.abs(inner - a0), penetration: 60, type: 'structural_screw_6', label: 'rim joist – lookout joist (through the rim)', pair: true });
      b.screw({ pos: F.xy(z.aw + z.sg * 22.5, c + 22.5, z0 + 35), dir: [0, 0, -1], through: 35, receive: 45, penetration: 30, type: 'structural_screw_5', label: 'lookout joist – top plate (toe screw)' });
    }
    // blocking between the lookouts on the gable wall (the edge of the floor zone)
    const occ = [z.cs[0] - 45, ...z.cs, z.cs.at(-1) + 45 + 45].sort((p, q) => p - q);
    for (let i = 0; i + 1 < occ.length; i++) {
      const c0 = occ[i] + 45, c1 = occ[i + 1];
      if (c1 - c0 < 50) continue;
      box('Blocking on the gable wall under the overhang', ROLE.eavesBlocking, z.aw, wallIn, c0, c1, { element: `storey/lookout/block/${z.e}/${i}`, note: `between the lookout joists on the top plate of wall ${z.wall}: closes the floor zone and holds the lookouts upright` });
      b.screw({ pos: F.xy(z.aw + z.sg * 22.5, (c0 + c1) / 2, z0 + 35), dir: [0, 0, -1], through: 35, receive: 45, penetration: 30, type: 'structural_screw_5', label: 'blocking – top plate (toe screw)' });
    }
    // the plies of the joist screwed together pair by pair from alternate sides, c/c 300 in two rows
    const p0 = Math.min(...z.plies);
    for (let j = 0; j + 1 < z.n; j++) for (let c = z.cs[0], k = 0; c < z.cs.at(-1) + 45; c += 300, k++) b.screw({ pos: F.xy(k % 2 ? p0 + 45 * (j + 2) : p0 + 45 * j, c + 150 + 40 * j, z0 + (k % 2 ? hj * 0.7 : hj * 0.3)), dir: F.xy(k % 2 ? -1 : 1, 0, 0), through: 45, receive: 45, penetration: 40, type: 'structural_screw_6', label: 'ply – ply of the joist at the lookouts' });
  }
  lookoutSoffit(h, fl);
  reportLookouts(h, fl);
}

/** The underside of the overhang over the gable: wool, vapour barrier, wind barrier board, battens and boards (overhang.js soffit). */
function lookoutSoffit(h, fl) {
  const { b, rules } = h, K = rules.framing.house.storey.overhang.soffit, F = fl.F, hj = fl.depth, z0 = fl.z0, t = soffitDepth(rules);
  const batts = b.cat.batts(), t1 = batts.find((x) => x <= hj), t2 = batts.find((x) => x <= hj - t1);
  let A = 0;
  for (const z of fl.look) {
    const c0 = z.cs[0] - 45, c1 = z.cs.at(-1) + 90, R = (a0, a1, zz) => [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => F.xy(a, c, zz)), n = [0, 0, 1], axis = F.xy(0, 1, 0);
    b.shape({ name: `Mineral wool ${t1}${t2 ? ` + ${t2}` : ''} between the lookout joists of the overhang`, role: ROLE.insulation, poly: R(z.aw, z.tip + z.sg * 45, z0), n, axis, t: hj, colour: '#f3d36b', layer: 'insulation', opacity: 0.35 });
    b.shape({ name: 'Vapour barrier PE under the floor board of the overhang over the gable', role: ROLE.vapourBarrier, poly: R(z.aw + z.sg * 100, z.tip + z.sg * 45, z0 + hj - 0.2), n, axis, t: 0.2, colour: '#9fc3d6', layer: 'sheets', opacity: 0.5 });
    b.shape({ name: `Wind barrier board ${K.wind_barrier_t} under the lookout joists`, role: ROLE.windBarrierBoard, poly: R(z.aw, z.tip, z0 - K.wind_barrier_t), n, axis, t: K.wind_barrier_t, colour: '#5a4630', layer: 'sheets' });
    b.shape({ name: `Soffit boards ${K.board.split('_').at(-1)} under the overhang over the gable, on battens ${K.batten}`, role: ROLE.soffit, poly: R(z.aw, z.tip, z0 - t), n, axis, t: K.board_t, colour: '#c8b48c', layer: 'cladding' });
    A += (z.d * (c1 - c0)) / 1e6;
  }
  b.quantity(`mineral_wool_${t1}`, A * 0.93, `between the lookout joists of the overhang over the gable (45 × ${hj})`);
  if (t2) b.quantity(`mineral_wool_${t2}`, A * 0.93, 'second layer between the lookout joists');
  b.quantity('vapour_barrier_pe', A * 1.2, 'under the floor board over the overhang over the gable, lapped onto the wall below');
  b.quantity(K.wind_barrier, A, 'under the lookout joists, held by the battens');
  b.quantity(`batten_${K.batten}`, (A / (K.batten_spacing_mm / 1000)) * 1.1, `across the lookout joists c/c ${K.batten_spacing_mm} (air gap of the soffit)`);
  b.quantity(K.board, A, 'soffit boards under the overhang over the gable');
  b.quantity('eaves_vent', 2 * fl.look.reduce((x, z) => x + (z.cs.at(-1) - z.cs[0] + 135) / 1000, 0), 'mesh over the air gap of the soffit under the gable overhang');
  b.quantity('facade_flashing', fl.look.reduce((x, z) => x + (z.cs.at(-1) - z.cs[0] + 135) / 1000, 0), 'drip flashing where the cladding of the upper gable hangs over that of the gable below');
  fl.lookoutM2 = A;
}

/** The lookouts as cantilevers, and the doubled joist with their reactions and the net uplift on it. */
function reportLookouts(h, fl) {
  const { b, rules } = h, S = rules.structure, A = S.anchors, hj = fl.depth;
  for (const z of fl.look) {
    b.strengthResult('beam', `Lookout joists over gable wall ${z.wall}`, { L: z.d, load: { uls: z.q.uls, G: z.q.G, Q: z.q.Q }, ok: z.res.ok, result: z.res }, `45 × ${hj} ${clsOf(h, hj)} c/c ${fl.spacing}, ${z.d} mm past the wall, ${Math.round(z.L)} mm back to the joist they hang on (at least ${rules.framing.house.storey.overhang.lookout_ratio} × the overhang); at the tip wall ${z.upper} (${z.P.uls.toFixed(1)} kN per lookout, design); the back end lifts ${z.lift.toFixed(2)} kN into its hanger`, { code: 'strength.floor', ok: (top, r) => r.ok && top.u <= 1 });
    const { g, span, Gl, r, line } = z.beam, per = fl.spacing / 1000;
    b.strengthResult('beam', `Joist of ${z.n} plies at the lookouts of gable wall ${z.wall}`, { L: span, load: line, ok: r.ok, result: r }, `${z.n} × 45 × ${hj} ${clsOf(h, hj)} screwed together, span ${Math.round(span)} mm, the lookouts in hangers on it every ${fl.spacing} mm (${z.Rdown.toFixed(1)} kN each, design)`, { code: 'strength.floor' });
    // up: the lifting back ends against 0.9 × its own weight and its half bay of floor (EQU); the rest to its ends
    const lift = z.lift / per, hold = 0.9 * Gl, net = lift - hold, Rend = (Math.max(0, net) * span) / 2, n = net > 0 ? Math.ceil(Rend / A.angle_bracket_uplift) : 0;
    const rows = [{ check: 'uplift of the lookouts\' inner ends against 0.9 × the weight of the joist they hang on and its half bay of floor', ref: 'EN 1990 6.4.3.1 (EQU)', value: Math.round(lift * 100) / 100, limit: Math.round(hold * 100) / 100, u: net > 0 ? Math.min(1, lift / hold) : lift / hold, unit: 'kN/m' }];
    if (net > 0) rows.push({ check: `the rest at each end of the joist they hang on: ${n} angle bracket(s) into the top plate`, ref: 'rules structure.yaml anchors, product data', value: Math.round(Rend * 100) / 100, limit: Math.min(2, n) * A.angle_bracket_uplift, u: Rend / (Math.min(2, n) * A.angle_bracket_uplift), unit: 'kN' });
    const p0 = Math.min(...z.plies);
    if (net > 0) for (const c of [g.c0 + 25, g.c1 - 25]) for (const j of [0, 1].slice(0, Math.min(2, n))) b.angleBracket({ c: fl.F.xy(p0 + j * 45 * z.n, c, fl.z0), nA: fl.F.xy(j ? 1 : -1, 0, 0), nB: [0, 0, 1], note: `holds the doubled joist at the lookouts down on the top plate (net uplift ${Rend.toFixed(2)} kN, design)` });
    const top = rows.reduce((x, y) => (y.u > x.u ? y : x));
    b.strengthResult('anchor', `Net uplift on the joist of ${z.n} plies at the lookouts of gable wall ${z.wall}`, { ok: top.u <= 1, result: { checks: rows, utilisation: top.u, governs: top.check } }, `the lookouts lift ${lift.toFixed(2)} kN/m (design) into their hangers on it; its weight and its half bay of floor hold ${hold.toFixed(2)} kN/m${net > 0 ? ', the rest in angle brackets at its ends' : ''}`, { code: 'strength.anchor' });
  }
}

/**
 * The joist of n plies the lookouts hang on, as a beam over the widest span of its band: their inner ends with the back
 * spans loaded (down) and its own half bay of floor (EN 1995-1-1 6.1, 7.2). @param {any} h @param {any} fl @param {any} z @param {number} n
 */
function headerBeam(h, fl, z, n) {
  const { b, rules, loads } = h, S = rules.structure, hj = fl.depth, gd = S.safety.gamma_d[loads.safetyClass], Cb = S.combination, per = fl.spacing / 1000;
  const g = fl.groups.find((x) => z.hf >= x.a0 - 1 && z.hf <= x.a1 + 1) ?? fl.groups[0], span = Math.max(...g.sup.slice(1).map((c, i) => c - g.sup[i]));
  const self = (45 * n * hj * 1e-6 * b.cat.density('structural') * 9.81) / 1000, k = (z.L / 2 + (z.d * z.d) / (2 * z.L)) / 1000 / per;
  const Gl = (S.dead_loads.floor_intermediate * per) / 2 + self, Ql = ((S.imposed.floor.q + S.imposed.floor.partitions) * per) / 2;
  const G = Gl + z.q.G * k, Q = Ql + z.q.Q * k;
  const line = { G, Q, uls: Math.max(gd * Cb.g_610a * G, gd * (Cb.g_610b * G + Cb.q * Q)), ulsPermanent: gd * Cb.g_610a * G };
  const r = beam(S, { cls: clsOf(h, hj), b: 45 * n, h: hj, L: span, uls: line.uls, ulsPermanent: line.ulsPermanent, G, Q, psi2: S.imposed.floor.psi2, serviceClass: loads.serviceClass, duration: S.imposed.floor.duration, limit: S.deflection.joist, bearing: 45, support: 'the walls under it' });
  return { g, span, Gl, r, line };
}

/** The floor over the outside air under the overhang over the gables (m²). @param {any} fl */
export const lookoutArea = (fl) => fl?.lookoutM2 ?? 0;
