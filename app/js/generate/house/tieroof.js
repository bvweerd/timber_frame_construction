// Rafters with the floor as tie (*sparrtak med bjälklaget som dragband*) over a storey and a half: the rafter foot
// sits on the end of the floor joist of the upper storey, in its plane, like the heel of a truss – the joist end cut
// along the underside of the rafter, nailing plates on each side – so the joist takes the outward thrust of the rafter
// pair as a tie and no ridge beam is needed. The rafter pairs are a three-hinged frame: thrust H = (W1 + W2) · D / 8r
// (W1, W2 the loads on the two halves, D the span, r the rise), the rafter a strut under bending (EN 1995-1-1 6.3.2),
// the joist in tension and bending (6.2.3), the nailing plates at the heel, the butt joints and
// the ridge nail by nail (nailplates.js), at the ridge in shear under unbalanced snow (EN 1991-1-3 5.3.3: one side half the snow). The eaves walls of the upper storey
// move in as knee walls (partitions, not load-bearing) where the sloping ceiling is at the knee height; the gables
// of the upper storey are walls up to the rafters. Generated for a rectangular plan (one roof strip). Practice:
// Svenskt Trä (Träguiden, sparrtak), AMA Hus; the structural engineer checks the rafter foot and the floor as tie.
import { rafterScrew } from './toescrews.js';
import { gableWindow, gableWindows } from './roofgable.js';
import { inWindow, ridgeStud, studFrom } from './gableframe.js';
import { warmBuildUp } from './warmbuildup.js';
import { lineLoad, withWind } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { sizeMember } from '../../structure/members.js';
import { frameOf } from './roofplan.js';
import { collarWithPartition, studInside } from './warmstep.js';
import { bothWays, floorPacks, plyJoint } from './headerpack.js';
import { cornerPlates, endPlates, pairPlates, placePlate, share } from './nailplates.js';
import { footPostDesign } from './footpost.js';
import { positions } from './floorgeom.js';
import { rad } from '../../core/geometry.js';
import { refOf } from './plan.js';
import { resolveLayers, wallBuildUp } from '../../core/buildups.js';
import { collarFrame } from './collar.js';
import { atticFloor } from './ceilingtie.js';
import { dormerWalls, prepareDormers, dormerOver, trimmerPly, shortRafter, buildDormer } from './dormer.js';
import { carryUp, outsideDepth } from './eavescladding.js';
import { prepareAttic, atticTrusses, onFloor, ATTIC } from './attictruss.js';
import { ROLE } from '../../core/roles.js';
import { buildRoofWindows, isRoofWindow, resolveRoofWindows } from './roofwindow.js';
import { percentOf } from '../../core/rounding.js';
import { struct, clsOf } from '../common.js';


/**
 * A rafter pair as a three-hinged frame (feet and ridge hinged, the feet tied): W1, W2 the loads on the two halves
 * (uniform over each half, kN), D the span and r the rise (any one unit). H the thrust (the force in the tie), VA and
 * VB the vertical reactions, Vc the shear at the ridge.
 */
export function threeHinged({ W1, W2, D, r }) {
  return { H: ((W1 + W2) * D) / (8 * r), VA: (3 * W1 + W2) / 4, VB: (W1 + 3 * W2) / 4, Vc: (W2 - W1) / 4 };
}
export const isTie = (project) => onFloor(project.building.roof.structure);

/**
 * The walls of the upper storey under a tie roof: the eaves walls move inwards as knee walls (interior, not
 * load-bearing) to where the sloping ceiling is at their height; interior walls across the ridge end on them; the
 * windows of the gables become ordinary windows of the gable walls (which run up to the rafters). Returns the
 * storey with its walls changed, or null when the plan is not one rectangle (reported).
 * @param {any} S upper storey of the project @param {any} h ground storey context @param {number} k knee height
 * @param {any[]|null} [strips] the roof strips over an overhang (overhang.js tieOverhang), else those of the ground storey
 */
export function tieStorey(S, h, k, strips = null) {
  if (strips) h = { ...h, strips };
  const { b, project, rules } = h, B = project.building, F = frameOf(B.roof.ridge ?? 'x');
  const many = h.strips.length > 1;
  if (!h.strips.length || h.stripError) { b.message('error', 'Rafters with the floor as tie: generated for a plan of rectangular roof strips along the ridge; choose the ridge beam for this plan.', 'roof.tie'); return null; }
  const s = h.strips[0], tan = Math.tan(rad(B.roof.pitch)), roofWins = (S.dormers ?? []).filter(isRoofWindow);
  S = { ...S, dormers: (S.dormers ?? []).filter((d) => !isRoofWindow(d)) };
  if (B.roof.structure === ATTIC && S.dormers?.length) { b.message('error', 'Attic trusses: a dormer cuts through several trusses – the truss maker designs that; not generated yet. Remove the dormer or choose rafters with the floor as tie.', 'roof.attic'); S = { ...S, dormers: [] }; }
  // the sloping ceiling (rafter − battens 28 − plasterboard 13) reaches the knee height above the floor here; the studs of
  // a thick knee wall stay under the rafters over their lower face too
  const half = Math.max(...[B.buildUps.interior, ...S.walls.map((w) => w.kneeBuildUp)].map((id) => (rules.buildUps[id] ? refOf({ layers: resolveLayers(rules.buildUps[id]) }).t / 2 : 0)));
  const board = rules.framing.house.storey.floor_board, inset = Math.ceil(Math.max((k + board + 41) / tan, (k + board) / tan + half) / 5) * 5;
  const xy = (a, c) => F.xy(a, c);
  // on a plan of more than one roof strip: the strip of an eaves wall, and the free depth at a place along the ridge (at a
  // step both strips: a wall there runs on behind the knee wall of the lower one, up to the wider room)
  const eavesOf = (c, a0, a1) => (many ? h.strips.find((x) => Math.min(Math.abs(x.c0 - c), Math.abs(x.c1 - c)) < 1 && Math.min(x.a1, Math.max(a0, a1)) - Math.max(x.a0, Math.min(a0, a1)) > 1) ?? s : s);
  const range = (a) => { const on = many ? h.strips.filter((x) => a > x.a0 - 1 && a < x.a1 + 1) : [s]; return [Math.min(...on.map((x) => x.c0)) + inset, Math.max(...on.map((x) => x.c1)) - inset]; };
  const walls = [], knee = new Set(), dormers = [], extra = [], shift = new Map();
  // the walls across the ridge (a dormer may not stand on one) and the depth of the gable walls
  const cross = S.walls.filter((w) => !w.exterior && Math.abs(F.ac(w.a)[1] - F.ac(w.b)[1]) >= 1).map((w) => ({ a: F.ac(w.a)[0], c: [F.ac(w.a)[1], F.ac(w.b)[1]] }));
  const gableDepths = S.walls.filter((w) => w.exterior && Math.abs(F.ac(w.a)[0] - F.ac(w.b)[0]) < 1).map((w) => Math.max(...resolveLayers(wallBuildUp(B, rules.buildUps, w).bu).map((l) => l.q)));
  for (const d of S.dormers ?? []) if (!S.walls.some((w) => w.id === d.wall && w.exterior && Math.abs(F.ac(w.a)[1] - F.ac(w.b)[1]) < 1)) b.message('error', `Dormer ${d.id}: wall ${d.wall} is not an eaves wall of the upper storey (a dormer stands in an eaves wall, along the ridge).`, 'roof.dormer');
  for (const w of S.walls) {
    const A = F.ac(w.a), C = F.ac(w.b), along = Math.abs(A[1] - C[1]) < 1;
    if (w.exterior && along) {
      const x = eavesOf(A[1], A[0], C[0]), c = Math.abs(A[1] - x.c0) < 1 ? x.c0 + inset : x.c1 - inset;
      const kw = { ...w, exterior: false, knee: true, loadBearing: false, buildUp: w.kneeBuildUp ?? B.buildUps.interior, a: xy(A[0], c), b: xy(C[0], c) };
      knee.add(w.id);
      const ds = (S.dormers ?? []).filter((d) => d.wall === w.id);
      if (!ds.length) { walls.push(kw); continue; }
      const r = dormerWalls(h, w, kw, ds, { F, s: x, strips: many ? h.strips : null, A, C, tan, inset, cross, gableDepths });
      walls.push(...r.walls); extra.push(...r.openings); dormers.push(...r.dormers);
      for (const x of r.walls.filter((y) => y.knee)) knee.add(x.id);
      continue;
    }
    // a gable wall runs up to the rafters; it stops where they come down to 200 mm above the floor
    // (at a step between two roof strips: only at the eaves of the higher roof, on to the lower one at its other end)
    if (w.exterior) {
      const t = Math.ceil((200 + board) / tan / 5) * 5, trim = [A, C].map((P) => (!many || h.strips.some((x) => Math.min(Math.abs(P[0] - x.a0), Math.abs(P[0] - x.a1)) < 1 && Math.min(Math.abs(P[1] - x.c0), Math.abs(P[1] - x.c1)) < 1 && (A[1] + C[1]) / 2 > x.c0 && (A[1] + C[1]) / 2 < x.c1) ? t : 0));
      if (Math.abs(A[1] - C[1]) - trim[0] - trim[1] < 135) { b.message('info', `Wall ${w.id} of the upper storey: ${Math.round(Math.abs(A[1] - C[1]))} mm beside the step of the roof is too low for a frame of its own under the higher roof; the corner over the floor is packed with timber, insulated and clad on site.`, 'roof.tieStep'); continue; }
      walls.push({ ...w, trim }); continue;
    }
    if (along) {
      const at = [A[0] + Math.sign(C[0] - A[0]) * 2, C[0] - Math.sign(C[0] - A[0]) * 2].map(range);
      if (at.some(([p, q]) => A[1] < p - 1 || A[1] > q + 1)) { b.message('error', `Wall ${w.id} of the upper storey stands behind the knee wall (the sloping ceiling is lower than ${k} mm there); move it or choose the ridge beam.`, 'roof.tie'); continue; }
      walls.push(w); continue;
    }
    const clamp = (P) => { const [a, c] = F.ac(P), [p, q] = range(a); return xy(a, Math.min(q, Math.max(p, c))); };
    const a = clamp(w.a), c = clamp(w.b), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    // an opening stays where the user put it: its offset is from the middle of the wall as drawn, not as cut off here
    const move = [0, 1].reduce((t, i) => t + (((w.a[i] + w.b[i]) / 2 - (a[i] + c[i]) / 2) * (w.b[i] - w.a[i])) / L, 0);
    if (Math.abs(move) > 0.5) shift.set(w.id, move);
    walls.push({ ...w, a, b: c });
  }
  // the trimmer pairs and joists beside a dormer run over both sides of the roof: not through the hole of another one
  dormers.sort((p, q) => p.aL - q.aL).forEach((d, i) => { const n = dormers[i + 1]; if (n && n.aL - d.aR < 150) b.message('error', `Dormers ${d.id} and ${n.id} stand opposite each other: the trimmers beside one would run through the opening of the other; keep them at least 150 mm clear of each other along the ridge.`, 'roof.dormer'); });
  const openings = [];
  for (const o of S.openings ?? []) {
    if (knee.has(o.wall) && o.kind === 'window') { b.message('error', `Window ${o.id}: wall ${o.wall} is a knee wall under the tie roof; a window there needs a dormer or a roof window above it (add one) – or put it in a gable.`, 'roof.tie'); continue; }
    const { gable: _g, ...rest } = o;
    openings.push(shift.has(o.wall) ? { ...rest, centre: Number(o.centre ?? 0) + shift.get(o.wall) } : rest);
  }
  if (many) openKnees(h, S, F, inset);
  const roofWindows = resolveRoofWindows(h, roofWins, { S, F, at: (c, a) => eavesOf(c, a - 1, a + 1), inset, k });
  return { ...S, walls, openings: [...openings, ...extra], inset, dormers, roofWindows };
}

/** At a step the room of the wider strip looks into the space behind the knee wall of the narrower one, where no wall of the plan stands there: reported. */
function openKnees(h, S, F, inset) {
  for (const s of h.strips) for (const e of [0, 1]) {
    const nb = s.ends[e]?.strip != null ? h.strips[s.ends[e].strip] : null, a = e ? s.a1 : s.a0;
    if (!nb) continue;
    // the eaves of this strip that lie inside those of the other one: its knee space, from the eaves to its knee wall
    const gaps = [[s.c0, s.c0 + inset, s.c0 - nb.c0], [s.c1 - inset, s.c1, nb.c1 - s.c1]].filter((g) => g[2] > 100);
    const on = S.walls.filter((w) => !w.exterior && [w.a, w.b].every((P) => Math.abs(F.ac(P)[0] - a) < 150)).map((w) => [F.ac(w.a)[1], F.ac(w.b)[1]].sort((p, q) => p - q));
    if (gaps.some(([p, q]) => !on.some(([u, v]) => u < p + 250 && v > q - 1))) h.b.message('info', `Upper storey, at the step between roof strips ${nb.id + 1} and ${s.id + 1}: the space behind the knee wall of strip ${s.id + 1} is open to the room beside it; a wall across the ridge on the step, from eaves to eaves, closes it.`, 'roof.tieStep');
  }
}

/** The rafter depths that hold the insulation: of a sloping ceiling, of an insulated storage attic; any over a cold attic. */
const insulated = (R, cold) => R.HR.rafter_depths.filter((d) => d >= ((R.warm ? R.HR.warm_attic.rafter_min_depth : cold ? 0 : R.HR.vault_rafter_min_depth) ?? 0));

/**
 * The rafters, the joist as tie and the connections by calculation. h: the roof context (H = top of the joists);
 * fl: the floor of the upper storey. Fills R.tieInfo.
 */
export function prepareTie(h, R, fl) {
  const { b, rules, loads } = h, S = rules.structure, roof = R.roof;
  if (R.attic) { prepareAttic(h, R, fl); return; }
  const s = h.strips[0];
  if (!s || !fl) return;
  const cold = !!R.coldTie;
  if (fl.F.alongY !== ((roof.ridge ?? 'x') === 'x')) { b.message('error', 'Rafters with the floor as tie: the floor joists run along the ridge here (they span the short side of the plan); turn the ridge or choose the ridge beam.', 'roof.tie'); R.ok = false; return; }
  const e = fl.tie?.e ?? fl.depth / R.tan;                         // the joist end under the rafter foot (or the heel block)
  R.footRefused = R.ov < e + 50;
  if (R.footRefused) b.message('error', `Rafters with the ${cold ? 'ceiling' : 'floor'} as tie: the rafter foot needs the ${cold && fl.foot ? 'heel block' : 'joist'} to run ${Math.round(e)} mm past the wall; make the eaves overhang at least ${Math.ceil((e + 50) / 10) * 10} mm.`, 'roof.tie');
  const D = s.c1 - s.c0, r = (D / 2) * R.tan, sp = fl.trib ?? fl.spacing, c2 = R.ca * R.ca, sa = Math.sin(rad(R.pitch));
  const common = { S, cat: b.cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass };
  const full = lineLoad(S, { g: loads.gRoof, q: loads.snow.s, width: sp, safetyClass: loads.safetyClass });
  const half = lineLoad(S, { g: loads.gRoof, q: loads.snow.s / 2, width: sp, safetyClass: loads.safetyClass });
  const W = (q) => (q * D) / 2 / 1000;                             // kN on one half of the span
  let Hd = threeHinged({ W1: W(full.uls), W2: W(full.uls), D, r }).H;     // thrust, balanced snow (governs)
  let V = W(full.uls) + (full.uls * R.ov) / 1000;                  // at the foot, with the overhang
  let N = Hd * R.ca + V * sa;                                      // compression at the rafter foot
  let Vr = Math.abs(threeHinged({ W1: W(full.uls), W2: W(half.uls), D, r }).Vc);   // at the ridge, unbalanced snow
  const T = S.timber, m = T[clsOf(h, fl.depth)], kmod = T.kmod[loads.serviceClass][S.snow.duration];
  // the rafter holds the insulation of the sloping ceiling too: never shallower than that needs (unless chosen)
  // a rafter in one piece from the eaves to the ridge: only depths that come in a length for it (unless chosen)
  const inStock = (d) => { const sec = `45x${d}`, L = (D / 2 + R.ov) / R.ca + d * R.tan; return L <= b.cat.maxLengthOf('structural', sec) || (b.cat.findSection(sec, ['structural_long']) && L + 2 * b.cat.endTrim + b.cat.kerf <= b.cat.maxLengthOf('structural_long', sec)); };
  const depths = insulated(R, cold);
  const choice = roof.rafter ? [Number(String(roof.rafter).split('x')[1])] : depths.filter(inStock).length ? depths.filter(inStock) : depths;
  let rafter = null;
  if (roof.collar) {
    // a collar tie: the pair as a plane frame (collar.js); its thrust, foot force and ridge shear replace the above
    const HC = R.HR.collar, board = rules.framing.house.storey.floor_board, ceil = roof.collarCeiling ?? HC.ceiling_mm;
    // over a cold attic: the collar a clear height above the loft floor (or the top of the insulation), the frame
    // measured from the underside of the rafters at the wall line (raised by the heel blocks)
    // (and high enough that the collar, cut along the top of the rafters, comes in a stock length)
    const att = cold ? atticFloor(h, fl.depth) : null, cMax = b.cat.maxLengthOf('structural', `45x${Math.max(...HC.depths)}`) - 2 * b.cat.endTrim - b.cat.kerf;
    // an insulated storage attic (R.warm): the collars carry its flat ceiling with loose-fill, collar_clear_mm under it
    const WA = R.HR.warm_attic, clear = R.warm ? WA.collar_clear_mm + 41 : HC.attic_clear_mm;
    const zu = cold ? Math.max(att.rel + clear - R.lift, Math.ceil((((D - cMax) / 2) * R.tan + Math.max(...choice) / R.ca) / 10) * 10) : board + ceil + 41;
    if (cold) { /* no room under the collars */ }
    else if (ceil < HC.min_ceiling_mm) b.message('warning', `Collar tie: the ceiling under it at ${ceil} mm is lower than ${HC.min_ceiling_mm} mm, the least the former BBR 3:311 allowed even under a horizontal part of a ceiling.`, 'roof.collar');
    else if (ceil < HC.ceiling_mm) b.message('warning', `Collar tie: the ceiling under it at ${ceil} mm is lower than the room height of ${HC.ceiling_mm} mm in dwellings (practice, former BBR 3:311; BFS 2024:8 5 kap. asks a sufficient height); lower parts are allowed only where nobody needs to stand.`, 'roof.collar');
    const frame = (depths) => collarFrame({ S, cat: b.cat, loads, windK: R.windK, D, tan: R.tan, ca: R.ca, sp, ov: R.ov, zu, qCollar: R.warm ? S.dead_loads.ceiling.insulated : cold ? 0 : undefined, rafterDepths: choice, collarDepths: depths, joistDepth: fl.depth, boltD: HC.bolt_d, boltDs: cold ? HC.bolt_ds ?? [HC.bolt_d] : [HC.bolt_d], pair: cold, bolts: HC.bolts, minHalf: HC.min_length_mm / 2 });
    let cf = frame(roof.collarSection ? [Number(String(roof.collarSection).split('x')[1])] : HC.depths);
    if (cf?.ok && R.warm && !roof.collarSection) cf = collarWithPartition(h, R, s, cf, frame, { depths: HC.depths, joist: fl.depth, zu });
    if (!cf && cold) { b.message('error', `Collar tie: no room for a collar ${clear} mm above the ${att.riser || att.warm ? 'loft floor' : 'insulation'} under a ${R.pitch}° roof over ${Math.round(D)} mm – a steeper roof, or no collar.`, 'roof.collar'); R.ok = false; return; }
    if (!cf) { b.message('error', `Collar tie: no room for a collar with the ceiling at ${ceil} mm under a ${R.pitch}° roof over ${Math.round(D)} mm – a lower ceiling, a steeper roof, or no collar.`, 'roof.collar'); R.ok = false; return; }
    rafter = cf.rafter;
    ({ H: Hd, V, N, Vr } = cf);
    R.collar = { ...cf.collar, zu, ceil: cold ? null : ceil, cold, warm: !!R.warm, clear: cold ? clear : null, floor: cold ? att.rel : null };
    push(b, 'Collar tie (hanbjälke)', `${cf.collar.pair ? '2 × ' : ''}45 × ${cf.collar.depth} ${cf.collar.cls}${cf.collar.pair ? ' (one on each face of the rafter pair)' : ''}, ${Math.round(cf.collar.L)} mm, ${cf.collar.bolts} bolts M${cf.collar.boltD} to each rafter, ${R.warm ? `the ceiling of the storage attic under them ${Math.round(zu + R.lift - att.rel - 41)} mm above its floor` : cold ? `${Math.round(zu + R.lift - att.rel)} mm clear above the ${att.riser ? 'loft floor' : 'insulation'}, held sideways by a collar brace` : `ceiling at ${ceil} mm`}; N = ${cf.collar.N.toFixed(1)} kN`, round2(cf.collar.checks), roof.collarSection ? `the chosen collar ${roof.collarSection} does not pass` : 'a deeper rafter or collar, a closer spacing – ask the engineer');
  } else {
    for (const d of choice) {
      const cand = struct(d);
      const r1 = sizeMember({ ...common, candidates: [cand], L: D / 2 / R.ca, load: { g: loads.gRoof * c2, q: loads.snow.s * c2, width: sp }, limit: S.deflection.rafter, bearing: 45, support: 'the joist end (heel)' });
      const r2 = stud(S, { cls: r1.cls, b: 45, h: d, L: D / 2 / R.ca, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: full.uls * c2, duration: S.snow.duration }] });
      const checks = [...r1.result.checks.filter((c) => !c.check.startsWith('bearing')), ...r2.checks.filter((c) => c.check.startsWith('stud: compression')).map((c) => ({ ...c, check: 'rafter: compression with buckling + bending (snow)' }))];
      checks.push(...withWind(checks, R.windK));
      const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
      rafter = { depth: d, cls: r1.cls, checks, ok: top.u <= 1, utilisation: top.u, governs: top.check, L: D / 2 / R.ca };
      if (rafter.ok) break;
    }
  }
  // a rafter in one piece from the eaves to the ridge
  const rL = (D / 2 + R.ov) / R.ca + rafter.depth * R.tan, rSec = `45x${rafter.depth}`, rMax = b.cat.maxLengthOf('structural', rSec);
  // longer than a builders' merchant stocks: a long length (6 m) where the catalogue has one, with its end trims
  const longMax = b.cat.findSection(rSec, ['structural_long']) ? b.cat.maxLengthOf('structural_long', rSec) : 0;
  R.rafterGroups = rL > rMax && rL + 2 * b.cat.endTrim + b.cat.kerf <= longMax ? ['structural_long'] : ['structural'];
  if (R.rafterGroups[0] === 'structural_long') b.message('info', `Rafters: ${Math.round(rL)} mm from the eaves to the ridge – longer than the ${rMax} mm of the usual stock; ${rSec.replace('x', ' × ')} ${rafter.cls} in ${longMax} mm (long lengths, e.g. Bauhaus "Regel Vida 6 m"; order them in time).`, 'roof.rafterLength');
  else if (rL > rMax) tooLong(b, R, D, rL, Math.max(rMax, longMax), cold);
  // the joist as tie: tension from the thrust with the bending of the floor (EN 1995-1-1 6.2.3), and over the wall
  // plate the bending from the rafter foot (its reaction at the middle of the heel, e/2 outside the plate; under an
  // overhang (overhang.js tieOverhang) dOv further out, with the floor on that end)
  const g = fl.groups.find((x) => x.c0 <= s.c0 + 1 && x.c1 >= s.c1 - 1) ?? fl.groups.find((x) => x.c0 - (x.over ?? fl.over ?? [0, 0])[0] <= s.c0 + 1 && x.c1 + (x.over ?? fl.over ?? [0, 0])[1] >= s.c1 - 1) ?? fl.groups[0], d = fl.depth;
  const dOv = Math.max(0, ...(g.over ?? fl.over ?? [0]));
  const A = 45 * d, Wm = (45 * d * d) / 6, kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp));
  const ft = (kmod * kh * m.f_t_0_k) / m.gamma_M, fm = (kmod * kh * m.f_m_k) / m.gamma_M, sigT = (Hd * 1000) / A;
  // with a heel block the thrust enters the top edge of the joist through the nailing plates: its half depth as lever too
  // A heel block is nailed and screwed to the joist end over block_inside_mm past the wall: over the wall plate the two
  // act as one deeper section; at the inner end of the block the thrust has gone into the joist at its top edge
  const foot = cold ? fl.foot ?? 0 : 0, Mf = ((g.joist.load?.uls ?? 0) * g.L ** 2) / 8, Me = V * 1000 * (dOv + e / 2) + ((g.joist.load?.uls ?? 0) * dOv ** 2) / 2;
  const df = d + foot, We = foot ? (45 * df * df) / 6 : Wm, khe = Math.min(m.kh_max, Math.max(1, (m.kh_ref / df) ** m.kh_exp));
  const xb = R.HR.ceiling_tie?.block_inside_mm ?? 600, Mb = foot ? Hd * 1000 * (d / 2) + (((g.joist.load?.uls ?? 0) * xb) / 2) * (g.L - xb) : 0;
  const weak = foot ? T[clsOf(h, d, foot)] : m;                    // joist and block as one: the weaker class
  const what = cold ? 'the ceiling' : 'the floor';
  // the nailing plates at the heel, the heel block, the butt joints and the ridge, as many as the forces need
  const NP = pairPlates(h, { pitch: R.pitch, foot, d, hr: rafter.depth, inside: xb, H: Hd, V, Vr });
  const FP = cold && fl.footPost ? stubPosts(h, R, NP, { f: foot, d, H: Hd, V, hr: rafter.depth }) : null;
  R.plates = fl.plates = NP.plates;
  const Mp = FP ? Hd * 1000 * (FP.fe + d / 2) : 0;
  const ck = (check, v) => ({ check, ref: 'EN 1995-1-1 6.2.3 (6.17)', value: v, limit: 1, u: v, unit: '' });
  const tie = [
    ck(`joist as tie: tension + bending of ${what}`, sigT / ft + Mf / Wm / fm),
    FP
      ? ck(`joist as tie: tension + the couple of the thrust on the stub posts, H · (${Math.round(FP.fe)} + ${d} / 2), along the whole joist, with ${what}`, sigT / ft + Math.max(Mp, Math.abs(Mf - Mp)) / Wm / fm)
      : foot
      ? ck(`joist and heel block (45 × ${df} together) as tie: tension + bending from the rafter foot over the wall plate`, (Hd * 1000) / (45 * df) / (ft * weak.f_t_0_k / m.f_t_0_k) + Me / We / (fm * khe / kh * weak.f_m_k / m.f_m_k))
      : { check: `joist as tie: tension + bending from the rafter foot over the wall plate${dOv ? ` (${dOv} mm further out: the overhang)` : ''}`, ref: 'EN 1995-1-1 6.2.3 (6.17)', value: sigT / ft + Me / Wm / fm, limit: 1, u: sigT / ft + Me / Wm / fm, unit: '' },
    ...(foot && !FP ? [ck(`joist as tie at the inner end of the heel block (${xb} mm in): tension + the thrust at its top edge + the ceiling`, sigT / ft + Mb / Wm / fm)] : []),
    ...NP.checks,
  ];
  // the rafters over the stairs opening stand on tail joists: their thrust bends the headers sideways (between the
  // trimmers, which run on to the eaves as ties); the headers get as many plies as that needs (2…4)
  const st = fl.stairs?.g === g ? fl.stairs : null;
  if (st) tie.push(...stairsHeaders(h, g, st, { Hd, d, at: positions(fl, g).filter((a) => a >= st.sa0 + 5 && a + 45 <= st.sa1 - 5) }));
  if (g.sup.length > 2) tie.push(NP.splice);
  const round = round2;
  push(b, cold ? 'Rafters with the ceiling joists as tie' : 'Rafters with the floor as tie', `45 × ${rafter.depth} ${rafter.cls} c/c ${fl.spacing ?? sp}${sp !== (fl.spacing ?? sp) ? ` (sized for a strip of ${Math.round(sp)}, beside ${fl.roofWindows?.length ? 'a roof window' : 'the hatch'})` : ''} on the ${cold ? 'ceiling ' : ''}joist ends${roof.collar ? ' with a collar tie' : ''}, N = ${N.toFixed(1)} kN at the foot`, round(rafter.checks), roof.rafter ? `the chosen rafter ${roof.rafter} does not pass` : `no rafter up to 45 × ${rafter.depth} passes – a steeper roof, a closer spacing or the ridge beam`);
  push(b, cold ? 'Ceiling joists as tie, rafter foot and ridge' : 'Floor joists as tie, rafter foot and ridge', `thrust H = ${Hd.toFixed(1)} kN per rafter pair (design, balanced snow), joist 45 × ${d} c/c ${fl.spacing ?? sp}${FP ? `, stub posts ${FP.section.replace('x', ' × ')} (rise ${foot}) with plywood gussets ${FP.gw} mm` : foot ? `, heel block 45 × ${foot}` : ''}`, round(tie), 'a deeper joist, a closer spacing or a collar tie – ask the engineer');
  R.tieInfo = { e, rafter, H: Hd, V, N, Vr, spacing: sp, group: g, fl };
  if (h.dormers?.length) prepareDormers(h, R, push);
  if (cold) b.message('info', `Rafters with the ceiling as tie: each rafter pair pushes ${Hd.toFixed(1)} kN (design) outwards at its feet; the ceiling joists take it as ties, so they must be complete before the roof is loaded, and a joist may never be cut later (not for a hatch or a duct). The structural engineer checks the rafter foot.`, 'roof.tie');
  else b.message('info', `Rafters with the floor as tie: each rafter pair pushes ${Hd.toFixed(1)} kN (design) outwards at its feet; the floor joists take it as ties, so the floor must be complete before the roof is loaded, and a joist may not be cut later. The structural engineer checks the rafter foot.`, 'roof.tie');
  const across = g.sup.length > 2;
  if (st) b.message('info', `Rafters with the floor as tie: the rafters over the stairs opening stand on tail joists; their thrust goes through the headers (${st.pack.text}, checked for it sideways) and nailing plates at their ends into the trimmers (${st.nt} × 45), which tie the eaves together. Glue and screw the floor boards to the headers and trimmers too.${across ? ` On the wall that carries the joists the trimmers end: how the pull of these rafter pairs gets past the wall there is not calculated – the structural engineer designs it (steel straps from the trimmers to the joists beyond the wall, or a collar tie on these rafter pairs).` : ''}`, 'roof.tie');
}

/**
 * The headers of a stairs opening in the floor that ties the rafters: the tail joists at `at` pull them towards the eaves
 * with the thrust Hd (kN) of their rafter pairs, while the floor bends them down (6.1.6, sideways each plank on its own:
 * headerpack.js). Two combinations: all snow with ψ0 of the floor load, and all of the floor load with ψ0 of the snow.
 * Their ends bring that pull into the trimmers through nailing plates over and under the corner; the trimmers are ties
 * for it too (6.2.3). Sets st.pack (planks, or glulam planed to the floor), st.join (the screws between the planks), st.nt (a trimmer of
 * three planks where the corner needs it) and st.pull (the plates).
 */
function stairsHeaders(h, g, st, { Hd, d, at }) {
  const { b, rules, loads } = h, S = rules.structure, T = S.timber, m = T[clsOf(h, d)], I = S.imposed.floor, C = S.combination, sc = loads.serviceClass, dur = S.snow.duration, L = st.sa1 - st.sa0, x = at.map((a) => a + 22.5 - st.sa0);
  // the pull as point loads where the tail joists are: the reactions and the moment under each of them (N, Nmm)
  const P = Hd * 1000, R0 = x.reduce((t, q) => t + (P * (L - q)) / L, 0), H = Math.max(R0, P * x.length - R0) / 1000, Mz = Math.max(0, ...x.map((z) => R0 * z - x.reduce((t, q) => t + P * Math.max(0, z - q), 0)));
  const bend = (r) => r?.checks.find((c) => /^bending \((?!permanent)/.test(c.check))?.value ?? 0, part = (G, Q, psi) => (C.g_610b * G + C.q * psi * Q) / (C.g_610b * G + C.q * Q);
  const share = (l) => part(l?.G ?? 1, l?.Q ?? 0, I.psi0), v = st.header, My = bend(v.result) * ((v.width * d * d) / 6), psiS = part(loads.gRoof, loads.snow.s, loads.snow.psi0);
  const cases = [['snow', share(v.load), 1, dur], ['floor load', 1, psiS, I.duration]];
  const u = (p) => cases.map(([name, kv, ks, duration]) => ({ name, u: bothWays(S, p, { My: My * kv, Mz: Mz * ks, serviceClass: sc, duration }) }));
  const nts = [2, 3].filter((n) => n >= st.nt), corner = (q, n, long = false) => cornerPlates(h, d, q.width, 45 * n, long), holds = (q, n, long = false) => 2 * corner(q, n, long).Rd >= H, most = nts.at(-1) ?? st.nt;
  // anchor nails of 40 as in the other plates; of 60 where no header takes the corner with those
  const packs = floorPacks(b.cat, d, st.nh), find = (long) => packs.find((q) => u(q).every((y) => y.u <= 1) && holds(q, most, long)), p = find(false) ?? find(true) ?? packs.at(-1), end = endPlates(h, d, p.width, Hd);
  st.pack = p; st.nh = p.n;
  // what lands on the header lands on its plank beside the tail joists; the plates over the joints reach three planks
  st.join = plyJoint(h, p, { inner: v.load?.uls ?? 0, pull: (at.length * P) / L, duration: I.duration, name: 'stairs opening: headers' });
  const nt = nts.find((n) => holds(p, n)) ?? Math.max(st.nt, 3), K = corner(p, nt, !holds(p, nt)), n0 = st.nt;
  // the lists of the floor (storey.js) name what is built
  for (const [what, from, to] of [['headers', `${v.width / 45} × 45 × ${d} ${clsOf(h, d)}`, p.text], ['trimmers', `${n0} × 45 × ${d} ${clsOf(h, d)}`, `${nt} × 45 × ${d} ${clsOf(h, d)}`]]) if (from !== to) {
    for (const s of b.strength) if (s.member.startsWith(`Stairs opening: ${what}`)) s.section = s.section.replace(from, to);
    for (const x of b.messages) if (x.text.startsWith(`Stairs opening: ${what}`)) x.text = x.text.replace(from, to);
  }
  st.nt = nt; st.pull = { end, corner: K };
  const kt = (T.kmod[sc][dur] / m.gamma_M) * Math.min(m.kh_max, Math.max(1, (m.kh_ref / d) ** m.kh_exp)), sm = (bend(st.trimmer.result) * n0) / nt;
  const tie = Math.max(...cases.map(([, kv, ks]) => (((H + Hd) * 1000 * ks) / (45 * nt * d)) / (kt * m.f_t_0_k) + (sm * kv) / (kt * m.f_m_k)));
  const plate = (check, F, Rd) => ({ check, ref: 'EN 1995-1-1 8.2.3, 8.3', value: F, limit: Rd, u: F / Rd, unit: 'kN' });
  return [
    ...u(p).map((y) => ({ check: `stairs opening: headers ${p.text} bent sideways by the thrust of ${at.length} rafter pairs on the tail joists${p.glulam ? '' : ', each plank on its own'}, and down by the floor (${y.name})`, ref: 'EN 1995-1-1 6.1.6', value: y.u, limit: 1, u: y.u, unit: '' })),
    ...(st.join?.checks ?? []),
    plate(`joint of each tail joist and its header at the stairs opening (a nailing plate over and under it, ${2 * end.nails} nails${end.long ? ' 4.0 × 60' : ''}), tension`, Hd, 2 * end.Rd),
    plate(`corner of the header and the trimmer at the stairs opening (${K.at.length} nailing plates over and under it, ${2 * K.nails} nails${K.long ? ' 4.0 × 60' : ''}), the pull along the trimmer`, H, 2 * K.Rd),
    { check: `trimmers of the stairs opening (${nt} × 45 × ${d}) as tie: tension + bending of the floor`, ref: 'EN 1995-1-1 6.2.3 (6.17)', value: tie, limit: 1, u: tie, unit: '' },
  ];
}

/**
 * On stub posts (footpost.js): the post and its gussets take the place of the heel plates and the heel block (NP from
 * pairPlates, changed in place); the thrust acts f + b tan / 2 above the top of the joist, a couple along the whole tie.
 */
function stubPosts(h, R, NP, { f, d, H, V, hr }) {
  const FP = footPostDesign(h, { f, d, H, V, tan: R.tan, ca: R.ca, hr });
  NP.plates = { ...NP.plates, heel: FP, block: null, post: true };
  NP.checks = [...FP.checks, NP.checks.at(-1)];
  R.footPost = FP;
  return FP;
}

/** A rafter longer than the stock (max): the error, with the overhang and the pitch that would fit. */
function tooLong(b, R, D, rL, max, cold) {
  const at = reach(D, R, b.cat);
  b.message('error', `Rafters with the ${cold ? 'ceiling' : 'floor'} as tie: ${Math.round(rL)} mm from the eaves to the ridge – longer than the longest stock length (${max} mm); at ${R.pitch}° a rafter in stock reaches an overhang of ${at.ov} mm; ${at.p >= 14 ? `an overhang of ${R.ov} mm fits at ${at.p}° or less` : 'no pitch above 14° gives this overhang'} – or a narrower house.`, 'roof.rafterLength');
}

/**
 * What a rafter in stock reaches (every depth with its longest piece): the widest overhang at this pitch and the steepest pitch (whole
 * degrees, at least 14) at this overhang – a lower pitch keeps the wider overhang in one piece (a joint in a rafter of a
 * three-hinged pair would need a support under it).
 */
function reach(D, R, cat) {
  const stock = R.HR.rafter_depths.map((d) => [d, Math.max(cat.maxLengthOf('structural', `45x${d}`), cat.findSection(`45x${d}`, ['structural_long']) ? cat.maxLengthOf('structural_long', `45x${d}`) : 0) - 2 * cat.endTrim - cat.kerf]);
  const fits = (p, ov) => stock.some(([d, L]) => (D / 2 + ov) / Math.cos(rad(p)) + d * Math.tan(rad(p)) <= L);
  const ov = Math.max(0, ...stock.map(([d, L]) => Math.floor(((L - d * R.tan) * R.ca - D / 2) / 10) * 10));
  let p = Math.floor(R.pitch);
  while (p >= 14 && !fits(p, R.ov)) p--;
  return { ov, p };
}

const round2 = (cs) => cs.map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 }));

/** b.strength and a message. */
function push(b, member, section, checks, help) {
  const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
  b.strength.push({ kind: 'beam', member, section, ok: top.u <= 1, utilisation: top.u, governs: top.check, checks });
  if (top.u <= 1) b.message('info', `${member}: ${section}, utilisation ${percentOf(top.u)} % (${top.check}).`, 'strength.roof');
  else b.message('error', `Strength: ${member} – ${section} reaches ${percentOf(top.u)} % in ${top.check}; ${help}.`, 'strength.roof');
}

/** The rafters of the tie roof on the joist ends, the gable rafters on the gable walls, nailing plates, anchors. */
export function tieRafters(h, R, geo) {
  if (R.attic) { atticTrusses(h, R, geo); return; }
  const { b } = h, { s, zU, cm } = geo, A = R.A, info = R.tieInfo, hr = info.rafter.depth, fl = info.fl;
  const STRUCT = { groups: R.rafterGroups ?? ['structural'] }, c0 = s.c0, c1 = s.c1, e = info.e;
  const xs = (fl.xs ?? positions(fl, info.group)).map((a) => R.F.ac(fl.F.xy(a, 0))[0]);
  const gable = [s.ends[0] ? null : s.a0, s.ends[1] ? null : s.a1 - 45].filter((x) => x != null);
  if (R.coldTie) {
    R.gableAttic = { floor: atticFloor(h, fl.depth).rel, warm: !!R.warm, ...(R.warm ? { lining: warmBuildUp(h, R).D2 + 13, zc: zU(c0) + R.collar.zu - 41 } : {}) };
    R.gableWins = [0, 1].map((k) => (s.ends[k] ? [] : gableWindows(h, R, geo, k)));
    for (const k of [0, 1]) for (const win of R.gableWins[k]) gableWindow(h, R, geo, k ? s.a1 - 45 : s.a0, win, hr, k);
  }
  for (const a of [...gable, ...xs]) for (const sd of [-1, 1]) {
    // in the opening of a dormer: a short rafter from the upper header to the ridge (its joist ends at the facade)
    const dm = dormerOver(h, a, sd);
    // (a set-back dormer: also the rafter below it, from the eaves to the lower header, on its joist like the others)
    if (dm) { shortRafter(h, R, geo, dm, a); ridgeJoint(h, R, geo, a, sd, hr); if (!dm.sb) continue; }
    const ce = sd < 0 ? c0 - R.ov : c1 + R.ov, lo = (c) => zU(c), up = (c) => zU(c) + hr / R.ca, onGable = gable.includes(a);
    const ct = dm ? dm.calc.G.cOf(dm.calc.low.x0) : cm;      // the top end: the ridge, or the lower header of a set-back dormer
    A.part(dm ? 'Rafter below the dormer' : 'Rafter', `45x${hr}`, [[a, ce, lo(ce)], [a, ct, lo(ct)], [a, ct, up(ct)], [a, ce, up(ce)]], [1, 0, 0], [0, -sd * R.ca, R.tan * R.ca], { ...STRUCT, role: ROLE.rafter, origin: dm ? 'rule:roof.dormer' : 'rule:roof.tieRafter', element: `roof/${s.id}/rafter/${Math.round(a)}/${sd}`, length: Math.abs(ct - ce) / R.ca + (dm ? 0 : hr * R.tan), angleA: R.pitch, angleB: 90 - R.pitch, note: onGable ? (R.coldTie ? 'on the gable studs over the gable wall; plumb cut at the ridge' : 'on the sloping top plate of the gable wall; plumb cut at the ridge') : `foot on the bevelled ${R.coldTie && fl.foot ? 'heel block' : 'joist end'} (heel), plumb cut at the ridge`, ...(dm ? { angleB: 90 - R.pitch, note: `from the eaves to the lower header of dormer ${dm.id}, in a joist hanger on it; on the joist end like the other rafters` } : {}) });
    if (onGable && R.coldTie) gableStuds(h, R, geo, a, sd, hr);
    if (onGable) {
      for (let c = Math.min(c0, c1) + 300; c < cm - 100; c += 600) {
        const cc = sd < 0 ? c : c0 + c1 - c;
        // (the plate slopes with the rafter: from above through the rafter, or square to the plate from its inner face)
        if (!R.coldTie) rafterScrew(b, { foot: A.p(a + 22.5, cc, lo(cc)), top: A.p(a + 22.5, cc, up(cc)), receive: 45 / R.ca, penetration: 40, type: 'structural_screw_8', label: 'gable rafter – top plate of the gable wall' }, { side: A.d(1, 0, 0), n: A.d(0, sd * R.tan * R.ca, R.ca), along: A.d(0, R.ca, -sd * R.tan * R.ca), sides: [a < (s.a0 + s.a1) / 2 ? 1 : -1] });
      }
      continue;
    }
    // the heel: nailing plates on each side across the bevel of the joist end and the rafter foot, a screw from above
    // holds it in place (a ply of a trimmer pair: plates on its outer face only, the plies are bolted together)
    const ch = sd < 0 ? c0 - e / 2 : c1 + e / 2, tip = sd < 0 ? c0 - e : c1 + e, tp = trimmerPly(h, a), faces = tp ? [tp.outer] : [0, 1], hp = tp ? tp.d.calc.heel : R.plates.heel;
    if (R.footPost) {     // on a stub post: its plates with the post (ceilingtie.js); the anchor on the face of the gusset
      b.hardware({ id: 'truss_anchor', pos: A.p(a + 46 + h.rules.structure.site_truss.gusset_t, sd < 0 ? c0 + 60 : c1 - 60, h.H - fl.depth + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'joist anchor', note: 'each joist to the top plate at both eaves (uplift), over the gusset of the stub post, nailed through it into the joist' });
      if (!dm) ridgeJoint(h, R, geo, a, sd, hr); continue;
    }
    if (!R.footRefused) A.screw([a + 22.5, ch, up(ch)], [0, 0, -1], { through: hr / R.ca, receive: zU(ch) - (h.H - fl.depth), penetration: 40, type: 'structural_screw_8', label: 'rafter foot – joist end (with the nailing plates)' });
    for (const side of faces) for (const { p: [x, z] } of hp.at) placePlate(b, { pos: A.p(a + side * 45, tip - sd * x, zU(tip) + z), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, sd * R.tan * R.ca, R.ca), nails: share(hp.nails, faces.length * hp.n, side), note: tp ? `heel of the trimmer pair of dormer ${tp.d.id}: ${hp.n} plates on the outer face, across the joint` : `heel: rafter foot – joist end (the joist is the tie): ${hp.n} on each face, across the joint` });
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, sd < 0 ? c0 + 60 : c1 - 60, h.H - fl.depth + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'joist anchor', note: 'each joist to the top plate at both eaves (uplift)' });
    if (!dm) ridgeJoint(h, R, geo, a, sd, hr);
  }
  if (h.roofWindows?.length) buildRoofWindows(h, R, geo, [...gable, ...xs], hr);
  for (const d of h.dormers ?? []) if (d.calc) R.dormerOut = [...(R.dormerOut ?? []).filter((x) => x.id !== d.id), { id: d.id, ...buildDormer(h, R, geo, d) }];
  // the floor zone at the eaves: closed on the outside of the blocking, round the joist ends, up to the rafters
  if (!R.coldTie) carryUp(h, R, s, { name: 'Cladding over the floor zone (eaves)', z0: h.H - fl.depth, z1: zU(c0) - outsideDepth(h) * R.tan, note: 'over the floor zone along the eaves, fitted round the joist ends', skip: (h.dormers ?? []).filter((d) => d.calc && !d.sb).map((d) => ({ sd: d.sd, a0: d.aL, a1: d.aR })) });
  if (R.collar) collars(h, R, geo, xs);
  b.infoLine(`Rafters, roof strip ${s.id + 1}`, `45 × ${hr} ${info.rafter.cls} c/c ${info.fl.spacing ?? info.spacing} with the ${R.coldTie ? 'ceiling' : 'floor'} joists as ties (sparrtak), ${xs.length} pairs + gable rafters; thrust ${info.H.toFixed(1)} kN per pair (design)`);
}

/** The ridge joint of a rafter pair: a screw through the rafters, a nailing plate on each outer face (one per pair side). */
function ridgeJoint(h, R, geo, a, sd, hr) {
  const { b } = h, A = R.A, { zU, cm } = geo, tp = trimmerPly(h, a);
  if (sd < 0) A.screw([a + 22.5, cm - 80, zU(cm - 80) + hr / R.ca / 2], [0, 1, 0], { through: 80, receive: 150, penetration: 60, type: 'structural_screw_8', label: 'rafter – rafter at the ridge (with the nailing plates)' });
  if (sd > 0) for (const side of tp ? [tp.outer] : [0, 1]) placePlate(b, { pos: A.p(a + side * 45, cm, zU(cm) + R.plates.ridge.dz), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, 1, 0), nails: tp ? tp.d.calc.ridge.nails : share(R.plates.ridge.nails, 2, side), note: 'ridge joint of the rafter pair, level across the plumb joint' });
}

/**
 * The collar ties: a board on the side of each rafter pair towards the middle of the roof, its ends cut along the top
 * of the rafters, bolted to each rafter (a row along the collar, 7 d apart, two rows when one does not fit); the
 * flat ceiling under them.
 */
export function collars(h, R, geo, xs, hr = R.tieInfo.rafter.depth, posts = []) {
  const { b } = h, { s, zU } = geo, A = R.A, C = R.collar, dc = C.depth, HC = R.HR.collar;
  const zb = zU(s.c0) + C.zu, zt = zb + dc, am = (s.a0 + s.a1) / 2, d = C.boltD ?? HC.bolt_d, placed = [];
  // where the top and the underside of the rafters are at a height z (left side; the right one mirrored)
  const cTop = (z) => s.c0 + (z - zU(s.c0) - hr / R.ca) / R.tan, cUnder = (z) => s.c0 + (z - zU(s.c0)) / R.tan;
  const L0 = cTop(zb), L1 = cTop(zt), r0 = s.c0 + s.c1 - L0, r1 = s.c0 + s.c1 - L1;
  // the gable walls run up to the rafters: a pair over a gable wall has its frame and needs no collar
  const tw = Math.max(0, ...h.walls.filter((w) => w.exterior).flatMap((w) => w.layers.map((l) => l.q)));
  const g0 = s.a0 + (s.ends[0] ? 0 : tw), g1 = s.a1 - (s.ends[1] ? 0 : tw);
  // beside a dormer: no collar on the pairs in its opening (their rafters are cut at the upper header); a trimmer pair
  // gets its collar on the outer face of the pair, where the place is free
  // on a ridge beam: not through a post of the beam (posts: [a0, a1] along the ridge)
  const skip = (h.dormers ?? []).filter((d) => d.calc).map((d) => [d.aL - 45, d.aR + 45]);
  const side = (a) => { const tp = trimmerPly(h, a); return tp ? (tp.outer ? 1 : -1) : a < am ? 1 : -1; };
  for (const a of xs) {
    const tp = trimmerPly(h, a), x0 = side(a) > 0 ? a + 45 : a - 45;
    if (x0 < g0 || x0 + 45 > g1) continue;
    if (posts.some(([p, q]) => Math.max(x0, a) < q && Math.min(x0, a) + 45 > p)) continue;
    if (skip.some(([p, q]) => a + 45 > p + 0.5 && a < q - 0.5) && !tp) continue;
    if (tp && xs.some((y) => y !== a && y + 45 > x0 + 0.5 && y < x0 + 45 - 0.5)) continue;
    if (tp && skip.some(([p, q]) => x0 + 45 > p + 0.5 && x0 < q - 0.5)) continue;
    // a pair of collars (C.pair): one on each face of the rafters, bolted through all three
    const both = C.pair && !tp ? [a - 45, a + 45] : [x0];
    for (const x of both) {
      placed.push(x);
      A.part('Collar tie (hanbjälke)', `45x${dc}`, [[x, L0, zb], [x, r0, zb], [x, r1, zt], [x, L1, zt]], [1, 0, 0], [0, 1, 0], { groups: ['structural'], role: ROLE.collar, origin: 'rule:roof.collar', element: `roof/${s.id}/collar/${Math.round(a)}${both.length > 1 ? `/${x < a ? 'w' : 'e'}` : ''}`, length: r0 - L0, angleA: 90 - R.pitch, angleB: 90 - R.pitch, note: `${both.length > 1 ? 'one of a pair, on each face of the rafters' : 'beside the rafter pair (towards the middle of the house)'}, ends cut along the top of the rafters; ${C.bolts} bolts M${d} to each rafter` });
    }
    // the bolts: in the overlap of collar and rafter, along the collar axis (or two rows), through collar and rafter
    const rows = C.bolts > 2 ? 2 : 1, per = Math.ceil(C.bolts / rows);
    for (let row = 0; row < rows; row++) {
      const z = rows === 1 ? zb + dc / 2 : zb + (dc * (row + 1)) / 3, mid = (cTop(z) + cUnder(z)) / 2;
      for (let k = 0; k < per && row * per + k < C.bolts; k++) {
        const c = mid + (k - (per - 1) / 2) * 7 * d;
        for (const cc of [c, s.c0 + s.c1 - c]) b.bolt(both.length > 1 ? { pos: A.p(a + 90, cc, z), dir: A.d(-1, 0, 0), grip: 135, d, label: 'collar ties – rafter (double shear)' } : { pos: A.p(side(a) > 0 ? x0 + 45 : x0, cc, z), dir: A.d(side(a) > 0 ? -1 : 1, 0, 0), grip: 90, d, label: 'collar tie – rafter' });
      }
    }
  }
  if (C.cold) collarBrace(h, R, geo, placed, zb, zt);
  if (C.cold && !C.warm) return;
  // the flat ceiling under the collars (battens, vapour barrier, plasterboard): its width between the sloping parts
  const zc = zb - 28 - 13, c0 = cUnder(zb) + 1, c1 = s.c0 + s.c1 - c0, [a0, a1] = C.warm ? [s.ends[0] ? s.a0 + studInside(s, 0) : g0, s.ends[1] ? s.a1 - studInside(s, 1) : g1] : [g0, g1];
  // not over a dormer: its pairs have no collars, the ceiling follows the dormer rafters and the rafters up to the ridge
  const pieces = [[a0, a1]];
  for (const [p, q] of skip) for (let i = pieces.length - 1; i >= 0; i--) {
    const [u, v] = pieces[i];
    if (q <= u || p >= v) continue;
    pieces.splice(i, 1, ...[[u, Math.max(u, p)], [Math.min(v, q), v]].filter(([x, y]) => y - x > 50));
  }
  for (const [u, v] of pieces) b.shape({ name: 'Ceiling under the collar ties: plasterboard on battens', role: ROLE.ceiling, poly: [[u, c0, zc], [v, c0, zc], [v, c1, zc], [u, c1, zc]].map((p) => A.p(...p)), n: [0, 0, 1], axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
  C.flat = { width: c1 - c0, length: pieces.reduce((x, [u, v]) => x + v - u, 0), z: zc };
}

/**
 * Over a one-storey tie roof (cold attic): gable studs c/c 600 on the edge joist under the gable rafter of side sd, top
 * cut along the rafter; they carry the wind barrier and the cladding of the gable.
 */
function gableStuds(h, R, geo, a, sd, hr) {
  const { s, zU, cm } = geo, A = R.A, e = a > s.a0 + 1 ? 1 : 0, aS = studFrom(a, e);
  for (let c = s.c0 + 300; c < cm - 100; c += 600) {
    // beside the heel blocks of the first pair of rafters there is only the end rafter's own 45: the stud flat
    const flat = R.lift > 0 && c < s.c0 + R.HR.ceiling_tie.block_inside_mm + 50, half = flat ? 47.5 : 22.5, x = flat ? a : aS;
    const cc = sd < 0 ? c : s.c0 + s.c1 - c, c0 = cc - half, c1 = cc + half;
    if (Math.min(zU(c0), zU(c1)) - h.H < 150 || inWindow(R.gableWins[e], c0, c1)) continue;
    A.part('Gable stud', '45x95', [[x, c0, h.H], [x, c1, h.H], [x, c1, zU(c1)], [x, c0, zU(c0)]], [1, 0, 0], [0, 0, 1], { groups: ['structural'], across: !flat, role: ROLE.gableStud, origin: 'rule:roof.gableStud', element: `roof/${s.id}/gable/${Math.round(a)}/${Math.round(cc)}`, length: Math.max(zU(c0), zU(c1)) - h.H, note: `on the edge joist of the gable wall, top cut sloping under the gable rafter${flat ? '; flat, beside the heel block' : ''}` });
    A.screw([a + 22.5, cc, h.H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – edge joist (toe screws)' });
    A.screw([a + 22.5, cc, zU(cc) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'gable rafter – gable stud (from above)' });
  }
  // the studs count from both eaves: one under the ridge where that leaves more than 600 between the last two
  if (sd > 0 || !ridgeStud(s) || inWindow(R.gableWins[e], cm - 22.5, cm + 22.5)) return;
  const z = zU(cm - 22.5);
  A.part('Gable stud', '45x95', [[aS, cm - 22.5, h.H], [aS, cm + 22.5, h.H], [aS, cm + 22.5, z], [aS, cm, zU(cm)], [aS, cm - 22.5, z]], [1, 0, 0], [0, 0, 1], { groups: ['structural'], across: true, role: ROLE.gableStud, origin: 'rule:roof.gableStud', element: `roof/${s.id}/gable/${Math.round(a)}/ridge`, length: zU(cm) - h.H, note: 'on the edge joist of the gable wall, under the ridge, top cut to both rafters' });
  A.screw([a + 22.5, cm, h.H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – edge joist (toe screws)' });
  for (const d of [-13, 13]) A.screw([a + 22.5, cm + d, zU(cm + d) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'gable rafter – gable stud (from above)' });
}

/**
 * The collar brace (*hanbjälkssträva*) of a cold attic: a 45 × 95 along the ridge on top of the collars in their
 * middle, screwed to each – it holds the collars sideways (their buckling out of the frame plane) where no ceiling
 * battens do; in pieces jointed on a collar. Under a low roof, where the rafters leave no room over the collars: under them.
 */
function collarBrace(h, R, geo, placed, zb, zt) {
  const { b } = h, { s } = geo, A = R.A, cm = (s.c0 + s.c1) / 2, maxL = b.cat.maxLengthOf('structural', '45x95') - 2 * b.cat.endTrim - b.cat.kerf;
  const at = [...placed].sort((p, q) => p - q), under = geo.zU(s.c0 < cm ? cm - 47.5 : cm + 47.5) < zt + 45, z = under ? zb - 45 : zt;
  if (at.length < 2) return;
  const cuts = [at[0]];
  for (const x of at) if (x + 45 - cuts.at(-1) > maxL) cuts.push(at[at.indexOf(x) - 1] + 22.5);
  cuts.push(at.at(-1) + 45);
  for (let k = 0; k + 1 < cuts.length; k++) A.box('Collar brace (hanbjälkssträva)', '45x95', [cuts[k], cm - 47.5, z], [cuts[k + 1], cm + 47.5, z + 45], { groups: ['structural'], role: ROLE.collarBrace, origin: 'rule:roof.collarBrace', element: `roof/${s.id}/collarBrace/${k}` });
  for (const x of at) A.screw([x + 22.5, cm, under ? z : zt + 45], [0, 0, under ? 1 : -1], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'collar brace – collar tie', pair: true });
}
