// A dormer (*takkupa*) in a roof with the floor as tie (tieroof.js): a front dormer with a shed roof (*frontkupa med
// pulpettak*). Its front wall stands in the facade on the floor, the window in it; beside it a cheek on each side:
// below the roof an interior wall under the trimmer (the knee space behind it), above the roof studs on the trimmer
// up to the edge rafter of the dormer, clad outside. The trimmers (*växelsparrar*) are doubled rafters on doubled
// joists; between them, where the dormer roof meets the roof, the upper header (*växel*) carries the short rafters
// above it and the dormer rafters below it, and takes the thrust of the short rafters sideways. That thrust comes back
// through the trimmers to their feet; a floor header at the facade between the trimmer joists ties the joists under
// the dormer (whose rafters are cut) to them, so every rafter pair stays tied (EN 1995-1-1: the headers in bending
// about both axes 6.1.6, the trimmer pair as a plane frame 6.3.2, the joist pair as tie 6.2.3). Snow on the dormer
// roof for its own pitch (EN 1991-1-3 5.3.2); drift against the roof behind it is not counted (the engineer checks
// it). Practice: Svenskt Trä Träguiden (takkupa), AMA Hus.
import { rafterScrew } from './toescrews.js';
import { underlay } from '../common.js';
import { cladShape, windBarrier } from './facade.js';
import { hanger } from './connections.js';
import { resolveLayers, wallBuildUp } from '../../core/buildups.js';
import { snow, valleySnow, lineLoad } from '../../structure/loads.js';
import { sizeMember } from '../../structure/members.js';
import { solveFrame } from '../../structure/frame.js';
import { beamColumn } from '../../structure/timber.js';
import { positions } from './floorgeom.js';
import { refOf } from './plan.js';
import { ceilingLine } from './ceilingline.js';
import { add, mul, norm, rad } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { bothWays, dormerPacks, floorPacks, hangerUse, plyJoint, plyScrewsAt, strips } from './headerpack.js';
import { endPlates, heelPlates, ridgePlates } from './nailplates.js';
import { gableMembers, buildGable } from './gabledormer.js';
import { clsOf } from '../common.js';

/** How far the front wall of dormer d stands in from the facade (0: in the facade, a front dormer). */
export const setbackOf = (d) => Math.max(0, Number(d.setback ?? d.sb) || 0);

/** A gable dormer (*sadelkupa*, dormer.roof 'gable'): a ridge from the front gable back to the roof, valleys. */
export const isGable = (d) => d.roof === 'gable' || d.gable === true;

/** The pitch of dormer d: its own, else the rule's (a shed roof of sheet metal, or a gable roof like the main roof). */
export const pitchOf = (d, HD) => d.pitch ?? (isGable(d) ? HD.gable_pitch : HD.pitch);

/**
 * How far in from the facade the roof of dormer d meets the roof (x of the outer face of its upper header): a shed
 * roof where the top of its rafters meets the top of the rafters; a gable roof where the top of its ridge does.
 */
export function reachOf(d, { board, fh, sb, hr, ca, tan, pD, w2 }) {
  const tP = Math.tan(rad(pD)), hd = hr / Math.cos(rad(pD));
  return isGable(d) ? (board + fh + hd + (w2 + 47.5) * tP - hr / ca) / tan : (board + fh - sb * tP + hd - hr / ca) / (tan - tP);
}

/** The front wall stops this far from the cheek line: clear of the 2 × 45 trimmer above the cheek. */
export const HW = 50;

/**
 * The plan of the dormers on knee wall w (its line moved in to the knee line): the knee wall in pieces between the
 * dormers, per dormer a front wall in the facade with its window and two cheek walls from the front wall to the knee
 * line. Errors for a dormer that does not fit (reported, not built). Returns { walls, openings, dormers }.
 * @param {any} h ground storey context @param {any} w the eaves wall of the upper storey @param {any} knee w moved in
 * @param {any[]} ds its dormers @param {any} g { F, s, A, C, tan, inset, cross } (cross: { a, c: [c0, c1] } of the walls across the ridge)
 */
export function dormerWalls(h, w, knee, ds, g) {
  const { b, project, rules } = h, B = project.building, HD = rules.framing.house_roof.dormer, { F, s, A, C, tan, inset } = g;
  const sd = Math.abs(A[1] - s.c0) < 1 ? -1 : 1, cF = A[1], cK = knee.a ? F.ac(knee.a)[1] : A[1] - sd * inset, dir = Math.sign(C[0] - A[0]) || 1;
  const board = rules.framing.house.storey.floor_board, xy = (a, c) => F.xy(a, c), mid = (A[0] + C[0]) / 2;
  const wallLayers = resolveLayers(wallBuildUp(B, rules.buildUps, w).bu), frame = refOf({ layers: wallLayers }), extDepth = Math.max(...wallLayers.map((l) => l.q));
  const half = Math.max(...resolveLayers(rules.buildUps[B.buildUps.interior]).map((l) => l.q));
  const tw = Math.max(0, ...g.gableDepths);
  const lo = Math.min(A[0], C[0]) + tw, hi = Math.max(A[0], C[0]) - tw;
  const list = ds.map((d) => { const am = mid + dir * (d.centre ?? 0), wd = d.width ?? HD.width_mm; return { d, aL: am - wd / 2, aR: am + wd / 2 }; }).sort((p, q) => p.aL - q.aL);
  const ok = [];
  for (const x of list) {
    // on a plan of more than one roof strip: within one of them, clear of the step as of a gable
    const s = g.strips ? g.strips.find((y) => x.aL >= y.a0 && x.aR <= y.a1 && Math.min(Math.abs(y.c0 - A[1]), Math.abs(y.c1 - A[1])) < 1) : g.s;
    if (!s || (g.strips && [0, 1].some((e) => s.ends[e] && (e ? s.a1 - x.aR : x.aL - s.a0) < half + HD.min_to_gable_mm))) { b.message('error', `Dormer ${x.d.id}: it stands on or too near a step of the roof; keep its cheeks at least ${HD.min_to_gable_mm + Math.ceil(half)} mm from it.`, 'roof.dormer'); continue; }
    const { d } = x, win = { width: 1200, height: 1100, sill: 800, ...(d.window ?? {}) };
    const need = win.width + 2 * (HW + 3 * 45 + 100);
    if (x.aR - x.aL < need) { b.message('error', `Dormer ${d.id}: ${Math.round(x.aR - x.aL)} mm between the cheeks is too narrow for a ${win.width} mm window with its studs (at least ${need} mm).`, 'roof.dormer'); continue; }
    if (x.aL - half - HD.min_to_gable_mm < lo || x.aR + half + HD.min_to_gable_mm > hi) { b.message('error', `Dormer ${d.id}: keep its cheeks at least ${HD.min_to_gable_mm} mm from the gable walls (the rafters beside it carry the gable).`, 'roof.dormer'); continue; }
    const prev = ok.at(-1);
    if (prev && x.aL - prev.aR < HD.min_between_mm) { b.message('error', `Dormers ${prev.d.id} and ${d.id}: ${Math.round(x.aL - prev.aR)} mm between them; keep at least ${HD.min_between_mm} mm of roof between two dormers.`, 'roof.dormer'); continue; }
    // its roof must meet the roof below the ridge (with the rafters as deep as the insulation needs: dormerGeometry)
    const R0 = rules.framing.house_roof, hr = Math.max(R0.vault_rafter_min_depth ?? 0, Number(String(B.roof.rafter ?? '0x0').split('x')[1])), ca = Math.cos(Math.atan(tan));
    const fh = d.frontHeight ?? Math.ceil((win.sill + win.height + HD.front_above_window_mm) / 10) * 10, pD = pitchOf(d, HD);
    const sb = setbackOf(d), xh0 = reachOf(d, { board, fh, sb, hr, ca, tan, pD, w2: (x.aR - x.aL) / 2 }), short = (s.c1 - s.c0) / 2 - xh0 - 90;
    // set back from the facade (indragen kupa): the front wall on the floor, roof in front of it, its window above that roof
    if (sb) {
      const cov = R0.coverings[B.roof.covering] ?? {}, build = (Number(String(cov.boarding ?? '0').split('x')[0]) || 0) + (cov.counter_batten ?? 0) + (cov.batten ?? 0) + (cov.tile_mm ?? 0);
      const roofAt = sb * tan + hr / ca + build, kneeAt = Math.abs(cK - cF);
      if (sb < HD.setback_min_mm) { b.message('error', `Dormer ${d.id}: set back ${sb} mm from the facade – keep at least ${HD.setback_min_mm} mm of roof in front of it (the apron flashing and the snow), or 0 for a dormer in the facade.`, 'roof.dormer'); continue; }
      if (sb + extDepth + 300 > kneeAt) { b.message('error', `Dormer ${d.id}: its front wall, set back ${sb} mm, would stand at or behind the knee wall (${Math.round(kneeAt)} mm in from the facade); set it back less.`, 'roof.dormer'); continue; }
      if (board + win.sill < roofAt + HD.sill_above_roof_mm) { b.message('error', `Dormer ${d.id}: the window sill (${win.sill} mm above the floor) is below the roof in front of it, which reaches ${Math.round(roofAt - board)} mm above the floor at the front wall; the sill needs ${HD.sill_above_roof_mm} mm more for the apron flashing – a higher sill or less set-back.`, 'roof.dormer'); continue; }
    }
    if (short < HD.min_short_rafter_mm) { b.message('error', `Dormer ${d.id}: its roof would meet the roof ${short < 0 ? 'beyond the ridge' : `only ${Math.round(short)} mm from the ridge`} (at least ${HD.min_short_rafter_mm} mm of short rafter); a lower window or sill, or a lower dormer pitch. Not built.`, 'roof.dormer'); continue; }
    // a wall across the ridge that comes under the dormer roof (between its upper header and the facade)
    const eave = sd < 0 ? s.c0 : s.c1, wall = g.cross.find((w) => w.a > x.aL - half - 100 && w.a < x.aR + half + 100 && w.c.some((c) => sd * (eave - c) < xh0 - 50));
    if (wall != null) { b.message('error', `Dormer ${d.id}: a wall across the ridge stands inside it (at ${Math.round(wall.a)} mm along the ridge); move the dormer or the wall.`, 'roof.dormer'); continue; }
    ok.push({ ...x, win });
  }
  if (!ok.length) return { walls: [knee], openings: [], dormers: [] };
  // the knee wall between the dormers, its pieces in the direction of the wall (the first keeps the id of the wall)
  const at = [A[0], ...(dir > 0 ? ok : [...ok].reverse()).flatMap((x) => (dir > 0 ? [x.aL, x.aR] : [x.aR, x.aL])), C[0]];
  const walls = [], openings = [], dormers = [];
  for (let i = 0; i + 1 < at.length; i += 2) walls.push({ ...knee, id: i ? `${w.id}-${i / 2 + 1}` : w.id, a: xy(at[i], cK), b: xy(at[i + 1], cK) });
  // the cheeks start at the inside of the front wall, at least where the rafter is 200 mm above the floor
  const x0 = Math.ceil(Math.max(extDepth, (200 + board) / tan) / 5) * 5;
  for (const x of ok) {
    const { d, win } = x, id = d.id, pitch = pitchOf(d, HD), gable = isGable(d);
    const fh = d.frontHeight ?? Math.ceil((win.sill + win.height + HD.front_above_window_mm) / 10) * 10;
    // where the undersides of the two roofs meet (a gable dormer: where its ridge meets the roof)
    const sb = setbackOf(d), tD = gable ? 0 : Math.tan(rad(pitch)), xi = (board + fh - sb * tD + (gable ? ((x.aR - x.aL) / 2) * Math.tan(rad(pitch)) : 0)) / (tan - tD);
    const sn = h.loads.snow.s, sD = dormerSnow(h, pitch, gable);
    const [p, q] = dir > 0 ? [x.aL + HW, x.aR - HW] : [x.aR - HW, x.aL + HW];
    // the front wall carries the dormer rafters: half their span and the overhang (snow on the low pitch counted by
    // the ratio of the snow loads, the dead load of the roof as on the main roof)
    // (set back: the front wall on the floor, sb in from the facade; the cheeks from its inside face)
    // (a gable dormer: the front gable and the front end of its ridge beam on the window header – as a line load of
    // the same moment, 2 P / L over the window, P half the ridge beam's load)
    const cS = cF - sd * sb, xc = sb ? sb + extDepth : x0, tribG = gable ? ((x.aR - x.aL) / 2) * (xi - sb) / Math.max(win.width, 600) + HD.overhang_mm : 0;
    walls.push({ id: `${id}-front`, a: xy(p, cS), b: xy(q, cS), exterior: true, ...(w.buildUp ? { buildUp: w.buildUp } : {}), ...(w.sheathing ? { sheathing: w.sheathing } : {}), loadBearing: true, dormer: id, dormerFront: true, frontHeight: fh, inward: F.xy(0, -sd), tributary: (gable ? tribG : (xi - sb) / 2 + HD.overhang_mm) * Math.max(1, sD / sn), ...(sb ? { setback: sb } : {}) });
    for (const [k, a] of [[1, x.aL], [2, x.aR]]) walls.push({ id: `${id}-cheek${k}`, a: xy(a, cF - sd * xc), b: xy(a, cK), exterior: false, loadBearing: false, dormer: id, cheek: true });
    openings.push({ id: win.id ?? `${id}-w`, wall: `${id}-front`, kind: 'window', centre: 0, width: win.width, height: win.height, sill: win.sill, header: 'auto' });
    dormers.push({ id, wall: w.id, sd, aL: x.aL, aR: x.aR, cF, cK, x0: xc, fh, pitch, xi, win, front: `${id}-front`, plateC: (frame.p + frame.q) / 2, extDepth, sb, ...(gable ? { gable: true } : {}) });
  }
  return { walls, openings, dormers };
}

/** A dormer whose trimmer joists would run through the stairs opening is reported (move one of them along the ridge). */
export function dormerFloorCheck(b, fl) {
  const st = fl.stairs;
  if (!st) return;
  for (const d of fl.dormers ?? []) if (d.aL - 90 < st.sa1 + st.nt * 45 + 45 && d.aR + 90 > st.sa0 - st.nt * 45 - 45) b.message('error', `Dormer ${d.id}: its trimmer joists would run through the stairs opening; move the dormer or the stairs along the ridge, clear of each other.`, 'roof.dormer');
}

/**
 * The geometry of dormer d in the roof (x from the facade inwards, z absolute): the underside of the dormer rafters
 * zd(x) through the outer top corner of the front wall's top plate; the upper header (2 or more × 45, as deep as the
 * rafters) in the rafter zone, its outer face xh0 where the top of the dormer rafters meets the top of the rafters (so
 * the two roofs meet in one line); the short rafters hang on its inner face, the dormer rafters on its outer face;
 * xm where the underside of the edge rafter of the dormer lands on the trimmer.
 */
export function dormerGeometry(h, R, d, hD) {
  const board = h.rules.framing.house.storey.floor_board, hr = R.tieInfo.rafter.depth, tan = R.tan;
  // (a gable dormer: its cheeks level at the top of the front wall – tD 0 for the cheek line; the roof's own slope tG
  // across, w2 from the cheek to the ridge; xh0 where the top of its ridge meets the roof)
  const gable = !!d.gable, tP = Math.tan(rad(d.pitch)), tD = gable ? 0 : tP, cD = Math.cos(rad(d.pitch)), zf = h.H + board + d.fh, hd = hD / cD, hm = hr / R.ca, w2 = (d.aR - d.aL) / 2;
  // (set back sb from the facade: the front wall, and so the dormer roof, starts there)
  const sb = d.sb ?? 0, xh0 = gable ? (board + d.fh + hd + (w2 + 47.5) * tP - hm) / tan : (board + d.fh - sb * tD + hd - hm) / (tan - tD), xm = (board + d.fh - sb * tD - hm) / (tan - tD);
  const s = h.strips[0], cOf = (x) => (d.sd < 0 ? s.c0 + x : s.c1 - x);
  return { tD, cD, zf, hd, hm, xh0, xm, sb, cOf, zd: (x) => zf + (x - sb) * tD, zTop: h.H + xh0 * tan + hm, D: s.c1 - s.c0, ...(gable ? { gable: true, tG: tP, w2 } : {}) };
}

/** Snow on a dormer roof, kN/m² of plan: held on it (it cannot slide off); on a gable dormer with the drift in its valleys. */
const dormerSnow = (h, pitch, gable) => Math.max(snow(h.rules.structure, h.loads.sk, pitch, true).s, gable ? valleySnow(h.rules.structure, h.loads.sk, pitch, h.project.building.roof.pitch).s : 0);

/**
 * The dormers by calculation (after the rafters of the tie roof): the dormer rafters, the short rafter pairs, the upper
 * header, the trimmer pairs, the floor header and the joist pairs under the trimmers. Fills d.calc for each dormer.
 * @param {(b: any, member: string, section: string, checks: any[], help: string) => void} push b.strength + message
 */
export function prepareDormers(h, R, push) {
  const { b, rules, loads } = h, S = rules.structure, HD = rules.framing.house_roof.dormer, info = R.tieInfo, fl = info.fl;
  for (const d of h.dormers ?? []) {
    const sD = dormerSnow(h, d.pitch, d.gable), cD = Math.cos(rad(d.pitch)), cov = coveringOf(h, d);
    if (d.pitch < R.HR.coverings[cov].min_pitch) b.message('error', `Dormer ${d.id}: ${cov.replace(/_/g, ' ')} needs a pitch of at least ${R.HR.coverings[cov].min_pitch}° (product data); the dormer roof has ${d.pitch}°.`, 'roof.dormer');
    // the dormer rafters: from the top plate of the front wall to the upper header, as deep as the insulation needs
    // (a gable dormer: pairs from the top plates of the cheeks to the ridge beam, spaced along the dormer)
    const n = d.gable ? 0 : Math.max(2, Math.ceil((d.aR - d.aL) / info.spacing)), spD = d.gable ? info.spacing : (d.aR - d.aL) / n;
    const gD = S.dead_loads.roof[cov] / cD + (h.project.heated ? S.dead_loads.ceiling.insulated : 0);
    const depths = R.HR.rafter_depths.filter((x) => x >= (R.HR.vault_rafter_min_depth ?? 0));
    let dr = null, G = null;
    for (const hD of depths) {
      G = dormerGeometry(h, R, d, hD);
      dr = sizeMember({ S, cat: b.cat, snow: { ...loads.snow, s: sD }, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass, candidates: [{ kind: 'solid', width: 45, depth: hD, section: `45x${hD}`, groups: ['structural'] }], L: (d.gable ? G.w2 : G.xh0 - G.sb) / cD, load: { g: gD * cD * cD, q: sD * cD * cD, width: spD }, limit: S.deflection.rafter, bearing: 45, support: d.gable ? 'the top plate of the cheek' : 'the top plate of the front wall' });
      if (dr.ok) break;
    }
    const hD = Number(dr.section?.split('x')[1] ?? depths.at(-1));
    G = dormerGeometry(h, R, d, hD);
    const short = G.D / 2 - (G.xh0 + 90);
    if (short < HD.min_short_rafter_mm) { b.message('error', `Dormer ${d.id}: its roof would meet the roof only ${Math.round(short)} mm from the ridge (at least ${HD.min_short_rafter_mm} mm of short rafter); a lower window or sill, or a lower dormer pitch.`, 'roof.dormer'); d.calc = null; continue; }
    if (G.xm - G.sb < 300) { b.message('error', `Dormer ${d.id}: the front wall (${d.fh} mm) is too low for the cheeks to stand on the trimmers; raise it.`, 'roof.dormer'); d.calc = null; continue; }
    const nG = d.gable ? Math.max(1, Math.floor((G.xm - G.sb - 45) / spD) + 1) : 0;
    push(b, `Dormer ${d.id}: dormer rafters`, `45 × ${hD} ${dr.cls}, ${d.gable ? `${nG} pairs` : n + 1} at c/c ${Math.round(spD)}, ${d.pitch}° (snow ${sD.toFixed(2)} kN/m²${d.gable ? ', drifted into the valleys' : ''})`, dr.result.checks.map(round), 'a steeper dormer roof or a narrower dormer');
    const g = info.group, nS = positions(fl, g).filter((a) => a >= d.aL + 45 - 0.5 && a + 45 <= d.aR - 45 + 0.5).length;
    const pair = shortPairs(h, R, G, sD, gD);
    const gab = d.gable ? gableMembers(h, R, d, G, { gD, sD, hD, spD }) : null;
    const hdr = upperHeader(h, R, d, G, pair, { sD, gD, nS, gab });
    const low = G.sb ? lowerHeader(h, R, d, G, pair, { nS, gD, sD }) : null;
    const tr = trimmers(h, R, d, G, hdr, pair, low, gab);
    if (gab) {
      push(b, `Dormer ${d.id}: ridge beam (kupnock)`, `${gab.ridge.n} × 45 × ${gab.ridge.depth} ${clsOf(h, gab.ridge.depth)}, ${Math.round(gab.ridge.L)} mm from the front gable to the upper header, the dormer rafters in hangers on it`, gab.ridge.checks.map(round), 'a glulam ridge beam – ask the engineer');
      push(b, `Dormer ${d.id}: valley rafters (ränndalssparrar)`, `${gab.valley.n} × 45 × ${gab.valley.depth} ${clsOf(h, gab.valley.depth)}, ${Math.round(gab.valley.L)} mm from the end of each cheek to the ridge end, the jack rafters on them`, gab.valley.checks.map(round), 'a third ply or a deeper valley rafter – ask the engineer');
    }
    push(b, `Dormer ${d.id}: short rafters (on the upper header) and the rafters opposite`, `45 × ${info.rafter.depth} ${clsOf(h, info.rafter.depth)}, ${nS} pairs without a collar, thrust ${pair.H.toFixed(1)} kN on the header`, pair.checks.map(round), 'a deeper rafter or a closer spacing – ask the engineer');
    push(b, `Dormer ${d.id}: upper header (växel)`, `${hdr.pack.text}, ${Math.round(hdr.L)} mm between the trimmers, in joist hangers`, hdr.checks.map(round), 'a narrower dormer or a closer spacing of the rafters – ask the engineer');
    if (low) push(b, `Dormer ${d.id}: lower header (växel), the rafters below it and the floor under the front wall`, `${low.pack.text}, ${Math.round(low.L)} mm between the trimmers, ${nS} rafters below it; the front wall ${G.sb} mm in from the facade on the floor joists`, low.checks.map(round), 'a narrower dormer, a deeper joist or less set-back – ask the engineer');
    push(b, `Dormer ${d.id}: trimmer pairs (2 × 45 × ${info.rafter.depth}) and their joists`, `the header on them ${(hdr.P / 1000).toFixed(1)} kN down, ${(hdr.Ph / 1000).toFixed(1)} kN out; thrust ${tr.H.toFixed(1)} kN`, tr.checks.map(round), 'a third ply or a deeper rafter – ask the engineer');
    d.calc = { hD, spD, n, nG, G, hdr, tr, pair, nS, sD, low, gab, drR: dr.result?.reaction ?? 0, ...tr.plates };
  }
}

const round = (c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 });

/** Load cases on the two roof sides (N/mm per horizontal length per mm of width) and their durations. */
function cases(S, loads, sp) {
  const ll = (q) => lineLoad(S, { g: loads.gRoof, q, width: sp, safetyClass: loads.safetyClass });
  const full = ll(loads.snow.s), half = ll(loads.snow.s / 2), dur = S.snow.duration;
  return [
    { name: 'snow', qD: full.uls, qO: full.uls, dur, k: 'uls' },
    { name: 'snow on the dormer side, half opposite', qD: full.uls, qO: half.uls, dur, k: 'uls' },
    { name: 'snow opposite, half on the dormer side', qD: half.uls, qO: full.uls, dur, k: 'uls' },
    { name: 'permanent', qD: full.ulsPermanent, qO: full.ulsPermanent, dur: 'permanent', k: 'ulsPermanent' },
  ];
}

/** Bending, compression or tension and shear of a member of a frame result (any number of 45 plies). */
function memberChecks(S, loads, cls, e, b, hh, name, c) {
  const T = S.timber, m = T[cls], Mmax = Math.max(...Array.from({ length: 21 }, (_, j) => Math.abs(e.M((e.L * j) / 20))));
  const bc = beamColumn(S, { cls, b, h: hh, L: e.L, N: -e.N / 1000, M: Mmax / 1e6, serviceClass: loads.serviceClass, duration: c.dur });
  const fv = (T.kmod[loads.serviceClass][c.dur] * m.f_v_k) / m.gamma_M, tau = (1.5 * Math.max(Math.abs(e.Vi), Math.abs(e.Vj))) / (T.k_cr * b * hh);
  return [
    { check: `${name}: ${-e.N >= 0 ? 'compression with buckling' : 'tension'} + bending (${c.name})`, ref: bc.ref, value: bc.u, limit: 1, u: bc.u, unit: '' },
    { check: `${name}: shear (${c.name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' },
  ];
}

/**
 * A short rafter (from the inner face of the upper header to the ridge) with the full rafter opposite: three-hinged,
 * the header holding its foot in both directions, the far foot on the joist. Returns the largest thrust and vertical
 * force on the header per pair (kN, per case), and the checks of both rafters.
 */
function shortPairs(h, R, G, sD, gD) {
  const { rules, loads } = h, S = rules.structure, hr = R.tieInfo.rafter.depth, cls = clsOf(h, hr), m = S.timber[cls], sp = R.tieInfo.spacing, tan = R.tan;
  const xs = G.xh0 + 90, D = G.D, I = (45 * hr ** 3) / 12, out = { H: 0, V: 0, byCase: [], checks: [] };
  void sD; void gD;
  for (const c of cases(S, loads, sp)) {
    const f = solveFrame({
      nodes: [[xs, xs * tan], [D / 2, (D / 2) * tan], [D, 0]],
      elements: [{ i: 0, j: 1, E: m.E_0_mean, A: 45 * hr, I, qz: c.qD, hingeJ: true }, { i: 1, j: 2, E: m.E_0_mean, A: 45 * hr, I, qz: c.qO, hingeI: true }],
      supports: [{ node: 0, x: true, z: true }, { node: 2, x: true, z: true }],
      loads: [{ node: 2, fz: -c.qO * R.ov }],
    });
    const H = Math.abs(f.R[0][0]) / 1000, V = f.R[0][1] / 1000;
    out.byCase.push({ ...c, H, V });
    out.H = Math.max(out.H, H); out.V = Math.max(out.V, V);
    out.checks.push(...memberChecks(S, loads, cls, f.el[0], 45, hr, 'short rafter', c), ...memberChecks(S, loads, cls, f.el[1], 45, hr, 'rafter opposite (no collar)', c));
  }
  return out;
}

/**
 * The upper header between the trimmers: down the dormer rafters (half their span) and the short rafters, sideways
 * the thrust of the short rafters; bending about both axes (6.1.6, sideways each plank on its own: headerpack.js),
 * shear, deflection. The smallest pack that passes: planks of 45 × (rafter depth), then glulam.
 */
function upperHeader(h, R, d, G, pair, { sD, gD, nS, gab = null }) {
  const { rules, loads } = h, S = rules.structure, T = S.timber, sp = R.tieInfo.spacing, dh = R.tieInfo.rafter.depth;
  const L = d.aR - d.aL - 90, sc = loads.serviceClass;
  // (a gable dormer: no dormer rafters on it; the jack rafters of the roof beside the valleys hang on it, and at its
  // middle the ridge beam and the upper ends of the two valley rafters – a point load Pm)
  const dorm = gab ? gab.jacks : lineLoad(S, { g: gD, q: sD, width: (G.xh0 - G.sb) / 2, safetyClass: loads.safetyClass }), Pm = (k) => (gab ? gab.Pmid[k] : 0);
  // the short rafters as a line load (nS of them over L; at least one per spacing)
  const per = Math.max(nS / (L / 1000), 1000 / sp) / 1000;
  let best = null;
  // no deeper than the walls under it leave: their top plates stand right under the ceiling
  const packs = dormerPacks(h.b.cat, dh, dh / R.ca), low = (p) => wallUnder(h, R, d, G, p.width), fit = packs.filter((p) => G.zTop - p.depth >= (low(p)?.z ?? -Infinity));
  for (const p of fit.length ? fit : packs.slice(0, 1)) {
    const bw = p.width, d0 = p.depth, mp = T[p.cls], checks = [];
    let P = 0, Ph = 0, flow = [0, 0];
    for (const c of pair.byCase) {
      const fv = (T.kmod[sc][c.dur] * mp.f_v_k) / mp.gamma_M;
      const wv = dorm[c.k] + c.V * 1000 * per, wh = c.H * 1000 * per;      // N/mm
      const u = bothWays(S, p, { My: (wv * L * L) / 8 + (Pm(c.k) * L) / 4, Mz: (wh * L * L) / 8, serviceClass: sc, duration: c.dur });
      if (c.k === 'uls') flow = [Math.max(flow[0], c.V * 1000 * per), Math.max(flow[1], dorm[c.k] + Pm(c.k) / L)];
      checks.push({ check: `upper header: bending down and sideways${p.glulam ? '' : ', each plank on its own'} (${c.name})`, ref: 'EN 1995-1-1 6.1.6', value: u, limit: 1, u, unit: '' });
      const tau = (1.5 * ((wv * L) / 2 + Pm(c.k) / 2)) / (T.k_cr * bw * d0);
      checks.push({ check: `upper header: shear (${c.name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' });
      P = Math.max(P, (wv * L) / 2 + Pm(c.k) / 2); Ph = Math.max(Ph, (wh * L) / 2);
    }
    // final deflection under the dormer roof and the short rafters (G and snow; the share of the short rafters as on
    // the design case, scaled back to characteristic by 1.35 on the safe side)
    const EI = mp.E_0_mean * (bw * d0 ** 3) / 12, wG = dorm.G + (pair.byCase[3].V * 1000 * per) / 1.35, wQ = dorm.Q + Math.max(0, (pair.byCase[0].V - pair.byCase[3].V) * 1000 * per) / 1.5;
    const pt = (L ** 3) / (48 * EI), w = (5 * L ** 4) / (384 * EI) * (wG * (1 + T.kdef[sc]) + wQ * (1 + loads.snow.psi2 * T.kdef[sc])) + pt * (Pm('G') * (1 + T.kdef[sc]) + Pm('Q') * (1 + loads.snow.psi2 * T.kdef[sc])), lim = L / S.deflection.joist;
    checks.push({ check: 'upper header: final deflection', ref: 'EN 1995-1-1 7.2', value: w, limit: lim, u: w / lim, unit: 'mm' });
    const join = plyJoint(h, p, { inner: flow[0], outer: flow[1], duration: S.snow.duration, name: 'upper header' });
    if (join) checks.push(...join.checks);
    const top = checks.reduce((a, c) => (c.u > a.u ? c : a));
    best = { pack: p, join, width: bw, depth: d0, L, checks, P, Ph, ok: top.u <= 1 && hangerUse(h, p, { F: P / 1000, H: Ph / 1000, duration: S.snow.duration }) <= 1 };
    if (best.ok) break;
  }
  const w = fit.length ? null : low(best.pack);
  if (w) h.b.message('error', `Dormer ${d.id}: its upper header (${best.pack.text}) hangs ${Math.ceil(w.z - G.zTop + best.depth)} mm into the top of wall ${w.id} of the upper storey; ${w.by > 1 ? `move that wall ${Math.ceil(w.by)} mm further from the dormer's header` : 'end that wall before the header'}, or make the dormer another height.`, 'roof.dormerWall');
  return best;
}

/** The highest top of an inner wall under the upper header (wide: across it), absolute z, and how far it has to move to be clear. */
function wallUnder(h, R, d, G, wide) {
  const [c0, c1] = [G.cOf(G.xh0), G.cOf(G.xh0 + wide)].sort((p, q) => p - q), a = [d.aL + 45, d.aR - 45]; let top = null;
  for (const w of h.walls.filter((x) => !x.exterior && !x.cheek && !x.dormerFront)) {
    const A = R.F.ac(w.a), B = R.F.ac(w.b), t = refOf(w).t / 2, along = Math.abs(A[1] - B[1]) < 1, [u0, u1] = [A[0], B[0]].sort((p, q) => p - q), [w0, w1] = [A[1], B[1]].sort((p, q) => p - q);
    // (its frame ends at the face of the wall it meets)
    const meets = (v) => { const x = h.walls.find((y) => y !== w && Math.abs(R.F.ac(y.a)[1] - v) < 1 && Math.abs(R.F.ac(y.b)[1] - v) < 1 && (R.F.ac(y.a)[0] - A[0]) * (R.F.ac(y.b)[0] - A[0]) <= 0); return along || !x ? 0 : refOf(x).t / 2; }, [v0, v1] = [w0 + meets(w0), w1 - meets(w1)];
    const by = along ? Math.min(c1 + t - A[1], A[1] + t - c0) : 0; if (u1 + t < a[0] || u0 - t > a[1] || v1 + (along ? t : 0) < c0 + 1 || v0 - (along ? t : 0) > c1 - 1) continue;
    const line = ceilingLine(h, { ...R, ok: true }, w, h.z); if (!line) continue;
    // (a wall across the ridge: its sloping top where the header passes over it)
    const uOf = (c) => Math.max(0, Math.min(w.len, Math.abs(c - A[1]))), zAt = (u) => { const i = Math.max(1, line.findIndex((p) => p[0] >= u)), [p, q] = [line[i - 1], line[i]]; return p[1] + ((q[1] - p[1]) * (u - p[0])) / Math.max(1, q[0] - p[0]); };
    const z = h.z + (along ? Math.max(...line.map((p) => p[1])) : Math.max(...[c0, c1].map((c) => zAt(uOf(Math.max(v0, Math.min(v1, c)))))));
    if (!top || z > top.z) top = { id: w.id, z, by };
  }
  return top;
}

/** The covering of dormer d: sheet metal on the low shed roof, the main roof's on a gable dormer. */
export const coveringOf = (h, d) => (d.gable ? h.project.building.roof.covering : h.rules.framing.house_roof.dormer.covering);

/**
 * A set-back dormer: the rafters below it (from the eaves, on their joist ends as elsewhere, to the lower header in
 * front of the front wall) and the lower header between the trimmers. The joists under the dormer still tie the rafters
 * opposite (whose short partners hang on the upper header): their pull comes through the heel into the rafter below,
 * which pushes it into the lower header – bent sideways like the upper header. Down on it: the rafters below (half
 * their span). The front wall stands on the floor joists sb in from the wall: each joist under it carries its share of
 * the dormer roof and the wall (6.1.6, 6.2.3 with the tension). Returns { pack, join, width, depth, L, x, P, Ph, checks } (P, Ph in N
 * at each end of the header).
 */
function lowerHeader(h, R, d, G, pair, { nS, gD, sD }) {
  const { rules, loads } = h, S = rules.structure, T = S.timber, info = R.tieInfo, sp = info.spacing, dh = info.rafter.depth, m = T[clsOf(h, dh)], tan = R.tan, sc = loads.serviceClass;
  const L = d.aR - d.aL - 90, per = Math.max(nS / (L / 1000), 1000 / sp) / 1000, kh = (x) => Math.min(m.kh_max, Math.max(1, (m.kh_ref / x) ** m.kh_exp));
  const checks = [], below = [];
  let best = null;
  // in front of the cladding of the front wall (the wall's outer layers stand on the floor behind it)
  const ext = h.walls?.find((w) => w.id === d.front), lo = ext?.layers ? -Math.min(...ext.layers.map((l) => l.p)) : 0;
  for (const [i, p] of dormerPacks(h.b.cat, dh, dh / R.ca).entries()) {
    const bw = p.width, d0 = p.depth, mp = T[p.cls], x = G.sb - lo - bw / 2, out = [];
    let P = 0, Ph = 0, W = 0;
    for (const c of cases(S, loads, sp)) {
      // the rafter below: pinned in the hanger on the header (both ways), on the joist end at the eaves, pulled in there
      const pc = pair.byCase.find((y) => y.name === c.name) ?? pair.byCase[0];
      const f = solveFrame({
        nodes: [[0, 0], [x - bw / 2, (x - bw / 2) * tan]],
        elements: [{ i: 0, j: 1, E: m.E_0_mean, A: 45 * dh, I: (45 * dh ** 3) / 12, qz: c.qD }],
        supports: [{ node: 0, z: true }, { node: 1, x: true, z: true }],
        loads: [{ node: 0, fz: -c.qD * R.ov, fx: pc.H * 1000 }],
      });
      if (i === 0) below.push(...memberChecks(S, loads, clsOf(h, dh), f.el[0], 45, dh, 'rafter below the dormer', c));
      const fv = (T.kmod[sc][c.dur] * mp.f_v_k) / mp.gamma_M;
      const wv = f.R[1][1] * per, wh = Math.abs(f.R[1][0]) * per;                    // N/mm along the header
      const u = bothWays(S, p, { My: (wv * L * L) / 8, Mz: (wh * L * L) / 8, serviceClass: sc, duration: c.dur });
      if (c.k === 'uls') W = Math.max(W, wv);
      out.push({ check: `lower header: bending down and sideways${p.glulam ? '' : ', each plank on its own'} (${c.name})`, ref: 'EN 1995-1-1 6.1.6', value: u, limit: 1, u, unit: '' });
      const tau = (1.5 * (wv * L) / 2) / (T.k_cr * bw * d0);
      out.push({ check: `lower header: shear (${c.name})`, ref: 'EN 1995-1-1 6.1.7', value: tau, limit: fv, u: tau / fv, unit: 'N/mm²' });
      P = Math.max(P, (wv * L) / 2); Ph = Math.max(Ph, (wh * L) / 2);
    }
    const join = plyJoint(h, p, { outer: W, duration: S.snow.duration, name: 'lower header' });
    if (join) out.push(...join.checks);
    best = { pack: p, join, width: bw, depth: d0, L, x, x0: x - bw / 2, lo, P, Ph, checks: out };
    if (out.every((y) => y.u <= 1) && hangerUse(h, p, { F: P / 1000, H: Ph / 1000, duration: S.snow.duration }) <= 1) break;
  }
  checks.push(...below, ...best.checks);
  // the floor joists under the front wall: the dormer roof on it (half the dormer rafters and the overhang) and the
  // wall itself, at sb from the wall line, with the floor and the tension of the tie
  const fl = info.fl, g = info.group, fd = fl.depth, HD = rules.framing.house_roof.dormer;
  const wall = Number(S.dead_loads.wall) || 0.5, dz = (G.xh0 - G.sb) / 2 + HD.overhang_mm;
  const roof = lineLoad(S, { g: gD, q: sD, width: dz, safetyClass: loads.safetyClass }), wallG = (wall * d.fh) / 1000;
  const Pj = (roof.uls + 1.35 * wallG) * sp, a = G.sb, Lj = g.L;
  const kmod = T.kmod[sc][S.snow.duration], ft = (kmod * kh(fd) * m.f_t_0_k) / m.gamma_M, fmj = (kmod * kh(fd) * m.f_m_k) / m.gamma_M;
  const Mj = ((g.joist.load?.uls ?? 0) * Lj ** 2) / 8 + (Pj * a * Math.max(0, Lj - a)) / Lj, uj = (pair.H * 1000) / (45 * fd) / ft + Mj / ((45 * fd * fd) / 6) / fmj;
  checks.push({ check: `floor joists under the front wall (${Math.round(Pj / 100) / 10} kN each, ${a} mm from the wall): bending + the tension of the tie`, ref: 'EN 1995-1-1 6.1.6, 6.2.3', value: uj, limit: 1, u: uj, unit: '' });
  return { ...best, checks };
}

/**
 * A trimmer pair (2 × 45 rafters on each side, on a doubled joist) as a plane frame: the feet on the joist pair (the
 * tie), hinged at the ridge, the upper header on it at its centre line – its end reaction down and the thrust of the
 * short rafters outwards. Checks: the plies in compression/tension with bending (6.3.2), shear, the ridge plates, the
 * joist pair as tie, the heel; the floor header in the facade bent sideways by the pull of the joists under the dormer.
 */
function trimmers(h, R, d, G, hdr, pair, low = null, gab = null) {
  const { rules, loads } = h, S = rules.structure, T = S.timber, info = R.tieInfo, m = T[clsOf(h, info.rafter.depth)], fl = info.fl;
  const hr = info.rafter.depth, sp = info.spacing, D = G.D, tan = R.tan, xh = G.xh0 + 45, fd = fl.depth, sc = loads.serviceClass;
  const I2 = (90 * hr ** 3) / 12, checks = [];
  let H = 0, Vr = 0, N = 0;
  for (const c of cases(S, loads, sp)) {
    // the header's reactions are the largest of the snow cases; under the permanent case scaled by its share
    const k = c.k === 'uls' ? 1 : c.qD / cases(S, loads, sp)[0].qD;
    // the nodes on the trimmer from its foot to the upper header: a set-back dormer's lower header (down and pulled
    // inwards by the joists under the dormer through the rafters below it); a gable dormer's valley rafter at the end
    // of the cheek, the cheek with the dormer rafters on it as a line load from the foot to there
    const pts = [{ x: 0, from: 'foot' },
      ...(low ? [{ x: low.x, fz: -low.P * k, fx: low.Ph * k, from: 'lower', to: 'lower header' }] : []),
      ...(gab ? [{ x: G.xm, fz: -gab.low[c.k], from: 'valley', to: 'valley' }] : []),
      { x: xh, fz: -hdr.P * k, fx: -hdr.Ph * k, from: 'header', to: low ? 'upper header' : 'header' }].sort((p, q) => p.x - q.x);
    const n0 = pts.length, iR = n0, iF = n0 + 1, el = (i, j, qz, o = {}) => ({ i, j, E: m.E_0_mean, A: 90 * hr, I: I2, qz, ...o });
    const f = solveFrame({
      nodes: [...pts.map((p) => [p.x, p.x * tan]), [D / 2, (D / 2) * tan], [D, 0]],
      elements: [
        ...pts.slice(1).map((p, j) => el(j, j + 1, c.qD + (gab && p.x <= G.xm + 1 ? gab.cheek[c.k] : 0))),
        el(n0 - 1, iR, c.qD, { hingeJ: true }), el(iR, iF, c.qO, { hingeI: true }),
        { i: 0, j: iF, E: m.E_0_mean, A: 90 * fd, I: 1, hingeI: true, hingeJ: true },
      ],
      supports: [{ node: 0, x: true, z: true }, { node: iF, z: true }],
      loads: [...pts.slice(1).map((p, j) => ({ node: j + 1, fz: p.fz, fx: p.fx ?? 0 })), { node: 0, fz: -c.qD * R.ov }, { node: iF, fz: -c.qO * R.ov }],
    });
    const tie = f.el[n0 + 1];
    H = Math.max(H, tie.N / 1000);
    N = Math.max(N, (tie.N * R.ca + Math.abs(f.R[0][1]) * R.tan * R.ca) / 1000);   // the foot along the bevel, with the overhang
    Vr = Math.max(Vr, Math.abs(f.el[n0 - 1].Fj[1]) / 1000);
    const names = [...pts.slice(1).map((p, j) => `trimmer ${pts[j].from} to ${p.to}`), 'trimmer header to ridge', 'trimmer opposite'];
    names.forEach((name, j) => checks.push(...memberChecks(S, loads, clsOf(h, hr), f.el[j], 90, hr, name, c)));
  }
  // the joist pair as tie (tension with the bending of the floor, 6.2.3); the heel: the plies are bolted together, so
  // the nailing plates go on the outer faces only; the ridge: one on each outer face
  const kmod = T.kmod[sc][S.snow.duration], kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / fd) ** m.kh_exp));
  const ft = (kmod * kh * m.f_t_0_k) / m.gamma_M, fm = (kmod * kh * m.f_m_k) / m.gamma_M, g = info.group;
  const Mf = ((g.joist.load?.uls ?? 0) * g.L ** 2) / 8, u = (H * 1000) / (90 * fd) / ft + Mf / ((45 * fd * fd) / 6) / fm;
  checks.push({ check: 'joist pair under the trimmer as tie: tension + bending of the floor', ref: 'EN 1995-1-1 6.2.3 (6.17)', value: u, limit: 1, u, unit: '' });
  const heel = heelPlates(h, { pitch: R.pitch, f: fd, inside: 3000, hr, N: N / 2, faces: 1 }), ridge = ridgePlates(h, { pitch: R.pitch, hr, faces: 1 });
  let end = endPlates(h, fd, 90, pair.H);
  const plate = (check, r, F) => checks.push({ check, ref: 'EN 1995-1-1 8.2.3, 8.3', value: F, limit: 2 * r.Rd, u: F / (2 * r.Rd), unit: 'kN' });
  plate(`heel of the trimmer pair: ${heel.n} nailing plates on each outer face, ${2 * heel.nails} nails, rafter foot along the bevel`, heel, N);
  plate(`ridge of the trimmer pairs (a nailing plate on each outer face, ${2 * ridge.nails} nails), shear`, ridge, Vr);
  // the floor header: the joists under the dormer pull it inwards with the thrust of their rafters (the trimmer feet
  // push it back), bent about its weak axis over the span between the trimmer joists; a nailing plate over and under each joint
  // (set back: the joists under the dormer run on to the eaves and their pull goes into the lower header – lowerHeader)
  let floor = null;
  if (!low) {
    const L = d.aR - d.aL - 90, Mh = (hdr.Ph * 2 * L) / 8, ub = (p) => bothWays(S, p, { Mz: Mh, serviceClass: sc, duration: S.snow.duration });
    const packs = floorPacks(h.b.cat, fd), p = packs.find((x) => ub(x) <= 1 && hangerUse(h, x, { F: 0, H: hdr.Ph / 1000, duration: S.snow.duration }) <= 1) ?? packs.at(-1), join = plyJoint(h, p, { pull: (hdr.Ph * 2) / L, duration: S.snow.duration, name: 'floor header' }), uh = ub(p);
    floor = { pack: p, join };
    end = endPlates(h, fd, p.width, pair.H);
    checks.push({ check: `floor header ${p.text}: bent sideways by the pull of the joists under the dormer${p.glulam ? '' : ', each plank on its own'}`, ref: 'EN 1995-1-1 6.1.6', value: uh, limit: 1, u: uh, unit: '' }, ...(p.n > 3 ? join.checks : []));
    plate(`joint of each joist under the dormer and the floor header (a nailing plate over and under it, ${2 * end.nails} nails${end.long ? ' 4.0 × 60' : ''}), tension`, end, pair.H);
  }
  return { H, Vr, N, checks, floor, plates: { heel, ridge, end } };
}


/** The dormer whose opening the rafter at a (on roof side sd: −1 at c0, +1 at c1) stands in, or null. */
export function dormerOver(h, a, sd) {
  return (h.dormers ?? []).find((d) => d.calc && d.sd === sd && a >= d.aL + 45 - 0.5 && a + 45 <= d.aR - 45 + 0.5) ?? null;
}

/** A ply of a trimmer pair at a: { d, outer: 0 | 1 } (the face of the ply that is outside the pair), or null. */
export function trimmerPly(h, a) {
  for (const d of h.dormers ?? []) {
    if (!d.calc) continue;
    for (const ac of [d.aL, d.aR]) {
      if (Math.abs(a - (ac - 45)) < 0.5) return { d, outer: 0 };
      if (Math.abs(a - ac) < 0.5) return { d, outer: 1 };
    }
  }
  return null;
}

/** A short rafter from the inner face of the upper header to the ridge, in a joist hanger, a screw through the header. */
export function shortRafter(h, R, geo, d, a) {
  const A = R.A, { zU, cm } = geo, G = d.calc.G, hr = R.tieInfo.rafter.depth, sd = d.sd, wh = d.calc.hdr.width, xs = G.xh0 + wh, c = G.cOf(xs);
  const up = (x) => zU(x) + hr / R.ca;
  A.part('Short rafter (dormer)', `45x${hr}`, [[a, c, zU(c)], [a, cm, zU(cm)], [a, cm, up(cm)], [a, c, up(c)]], [1, 0, 0], [0, -sd * R.ca, R.tan * R.ca], { groups: ['structural'], role: ROLE.shortRafter, origin: 'rule:roof.dormer', element: `roof/dormer/${d.id}/short/${Math.round(a)}`, length: Math.abs(cm - c) / R.ca, angleA: 90 - R.pitch, angleB: 90 - R.pitch, note: `in a joist hanger on the upper header of dormer ${d.id}, plumb cuts at both ends` });
  hanger(h, { plies: 1, depth: hr, F: d.calc.pair.V, duration: h.rules.structure.snow.duration, what: 'short rafter on the upper header of a dormer', pos: A.p(a + 22.5, c, zU(c) + hr / R.ca / 2), n: A.d(0, sd, 0), axis: A.d(1, 0, 0), size: [65, hr - 20, 2], note: `short rafter on the upper header of dormer ${d.id}` });
  A.screw([a + 22.5, G.cOf(G.xh0), Math.max(G.zTop - hr / 2, zU(G.cOf(xs + 110)) + 30)], [0, -sd, 0], { through: wh, receive: 200, penetration: 80, type: 'structural_screw_8', label: 'upper header – short rafter (through the header)' });
}

/**
 * The parts of dormer d: the upper header, the dormer rafters (the edge ones on the cheeks, landing on the trimmers),
 * the cheek studs on the trimmers, the bolts of the trimmer plies; the dormer roof, the cladding of the cheeks and the
 * ceiling under the dormer rafters as shapes; quantities. Returns { hole, area, ceiling, cheeks, eaves } for roof.js.
 */
export function buildDormer(h, R, geo, d) {
  const { b, rules } = h, A = R.A, C = d.calc, G = C.G, hr = R.tieInfo.rafter.depth, hD = C.hD, sd = d.sd, HD = rules.framing.house_roof.dormer;
  const ov = HD.overhang_mm, STRUCT = { groups: ['structural'], origin: 'rule:roof.dormer' }, x = G.cOf, zd = G.zd, zt = G.zTop;
  const a0 = d.aL + 45, a1 = d.aR - 45, dh = C.hdr.depth;
  b.begin(`Dormer ${d.id}`, 'trimmers, headers, dormer rafters, cheeks');
  if (C.low) lowerHeaderParts(h, R, geo, d);
  const sb = G.sb;
  // the upper header: plies between the trimmers, in joist hangers, screwed through the trimmers
  const HP = C.hdr.pack, wh = C.hdr.width;
  for (const [j, [w0, w1]] of strips(HP).entries()) {
    A.box('Upper header (växel)', HP.section, [a0, x(G.xh0 + w0), zt - dh], [a1, x(G.xh0 + w1), zt], { ...STRUCT, groups: HP.groups, role: ROLE.upperHeader, element: `roof/dormer/${d.id}/header/${j}`, note: `${HP.glulam ? HP.text : `${HP.n} × 45 screwed together`}, in joist hangers between the trimmer pairs; the short rafters hang on its inner face, the dormer rafters on its outer face` });
    for (const [a, dir] of [[d.aL - 45, 1], [d.aR + 45, -1]]) A.screw([a, x(G.xh0 + (w0 + w1) / 2), zt - dh / 2], [dir, 0, 0], { through: 90, receive: 300, penetration: 50, type: 'structural_screw_8', label: 'trimmer – upper header (through the trimmer)' });
  }
  plyScrewsAt(HP, C.hdr.join, a0, a1, (a, face, o) => A.screw([a, x(G.xh0 + (face ? wh : 0)), zt - dh / 2], [0, face ? sd : -sd, 0], { ...o, label: 'upper header – plies together' }));
  for (const a of [a0, a1]) hanger(h, { plies: HP.plies, depth: dh, F: C.hdr.P / 1000, H: C.hdr.Ph / 1000, duration: rules.structure.snow.duration, what: 'upper header of a dormer on the trimmers', pos: A.p(a, x(G.xh0 + wh / 2), zt - dh / 2), n: A.d(a === a0 ? 1 : -1, 0, 0), axis: A.d(0, 1, 0), size: [wh + 20, dh - 20, 2], note: `upper header of dormer ${d.id} in the trimmer`, second: { along: A.d(0, sd * R.ca, -R.tan * R.ca), up: geo.zU(x(G.xh0 + wh / 2)) + hr / R.ca / 2 - (zt - dh / 2), depth: hr } });
  // the trimmer plies bolted together along their length (both sides of the roof)
  for (const ac of [d.aL, d.aR]) for (const side of [-1, 1]) {
    const s = geo.s, cE = side < 0 ? s.c0 : s.c1, zAt = (c) => geo.zU(c) + hr / R.ca / 2;
    for (let t = 400; t < G.D / 2 - 200; t += HD.bolt_spacing_mm) { const c = cE - side * t; b.bolt({ pos: A.p(ac - 45, c, zAt(c)), dir: A.d(1, 0, 0), grip: 90, d: HD.bolt_d, label: 'trimmer – trimmer (2 × 45 bolted)' }); }
  }
  // a gable dormer: its ridge beam, rafters, valleys and jacks (gabledormer.js)
  if (d.gable) { const out = buildGable(h, R, geo, d); b.end(); return out; }
  // the dormer rafters: on the top plate of the front wall, in hangers on the header; the edge ones on the cheeks
  const axis = [0, -sd * G.cD, G.tD * G.cD], at = (k) => d.aL + k * C.spD - 22.5;
  for (let k = 0; k <= C.n; k++) {
    const a = at(k), edge = k === 0 || k === C.n;
    const f = sb - ov, poly = edge ? [[a, x(f), zd(f)], [a, x(G.xm), zd(G.xm)], [a, x(G.xh0), zt], [a, x(f), zd(f) + G.hd]] : [[a, x(f), zd(f)], [a, x(G.xh0), zd(G.xh0)], [a, x(G.xh0), zt], [a, x(f), zd(f) + G.hd]];
    A.part('Dormer rafter', `45x${hD}`, poly, [1, 0, 0], axis, { ...STRUCT, role: ROLE.dormerRafter, element: `roof/dormer/${d.id}/rafter/${k}`, length: (G.xh0 - f) / G.cD, angleA: 90 - d.pitch, angleB: edge ? 90 - (R.pitch - d.pitch) : 90 - d.pitch, note: edge ? `on the cheek studs, its end cut along the top of the trimmer` : `notched over the top plate of the front wall, in a joist hanger on the upper header` });
    if (!edge) {
      rafterScrew(b, { foot: A.p(a + 22.5, x(sb + 30), zd(sb + 30)), top: A.p(a + 22.5, x(sb + 30), zd(sb + 30) + G.hd), receive: 45, penetration: 50, type: 'structural_screw_8', label: 'dormer rafter – top plate of the front wall' }, { side: A.d(1, 0, 0), along: A.d(0, 1, 0), step: 12 });
      hanger(h, { plies: 1, depth: hD, F: C.drR, duration: rules.structure.snow.duration, what: 'dormer rafter on the upper header', pos: A.p(a + 22.5, x(G.xh0), zt - G.hd / 2), n: A.d(0, -sd, 0), axis: A.d(1, 0, 0), size: [65, hD - 20, 2], note: `dormer rafter on the upper header of dormer ${d.id}` });
      A.screw([a + 22.5, x(G.xh0 + wh), zt - G.hd / 2], [0, sd, 0], { through: wh, receive: 200, penetration: 80, type: 'structural_screw_8', label: 'upper header – dormer rafter (through the header)' });
    }
  }
  // the cheek studs on the trimmer pair, up to the edge rafter: at the facade and c/c 600 to where they get too short
  const studs = [sb, ...Array.from({ length: Math.max(0, Math.floor((G.xm - sb - 200) / 600)) }, (_, i) => sb + 600 * (i + 1) - 22.5)].filter((s0) => zd(s0 + 45) - (h.H + (s0 + 45) * R.tan + G.hm) > 100);
  for (const [k, ac] of [[0, d.aL], [1, d.aR]]) for (const s0 of studs) {
    const zb = (t) => h.H + t * R.tan + G.hm;
    A.part('Cheek stud (dormer)', '45x95', [[ac - 47.5, x(s0), zb(s0)], [ac - 47.5, x(s0 + 45), zb(s0 + 45)], [ac - 47.5, x(s0 + 45), zd(s0 + 45)], [ac - 47.5, x(s0), zd(s0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, role: ROLE.cheekStud, across: true, element: `roof/dormer/${d.id}/cheek/${k}/${Math.round(s0)}`, length: zd(s0) - zb(s0), note: 'on the trimmer pair, up to the edge rafter of the dormer; both ends cut to the slopes' });
    A.screw([at(k * C.n) + 22.5, x(s0 + 22.5), zd(s0 + 22.5) + G.hd], [0, 0, -1], { through: G.hd, receive: zd(s0 + 22.5) - zb(s0 + 22.5), penetration: 60, type: 'structural_screw_8', label: 'edge rafter of the dormer – cheek stud' });
    A.screw([ac - 20, x(s0 + 22.5), zb(s0 + 22.5) + 40], [0.35, 0, -0.94], { through: 40, receive: 90, penetration: 40, type: 'structural_screw_5', label: 'cheek stud – trimmer (toe screws)' });
  }
  b.end();
  return dormerShapes(h, R, geo, d, studs);
}

/**
 * The lower header of a set-back dormer: its plies between the trimmers in front of the front wall, in joist hangers,
 * the rafters below the dormer in hangers on it (tieroof.js lays them), screws through it; the bottom plate of the front
 * wall screwed through the floor into each joist under it.
 */
function lowerHeaderParts(h, R, geo, d) {
  const { rules } = h, A = R.A, C = d.calc, L = C.low, G = C.G, x = G.cOf, hr = R.tieInfo.rafter.depth, sd = d.sd, dur = rules.structure.snow.duration;
  const a0 = d.aL + 45, a1 = d.aR - 45, zt = geo.zU(x(L.x0)) + hr / R.ca, STRUCT = { groups: ['structural'], origin: 'rule:roof.dormer' };
  const LP = L.pack, w = L.width, dl = L.depth;
  for (const [j, [w0, w1]] of strips(LP).entries()) {
    A.box('Lower header (växel)', LP.section, [a0, x(L.x0 + w0), zt - dl], [a1, x(L.x0 + w1), zt], { ...STRUCT, groups: LP.groups, role: ROLE.upperHeader, element: `roof/dormer/${d.id}/lower/${j}`, note: `${LP.glulam ? LP.text : `${LP.n} × 45 screwed together`}, in joist hangers between the trimmer pairs in front of the front wall; the rafters below the dormer hang on its outer face` });
    for (const [a, dir] of [[d.aL - 45, 1], [d.aR + 45, -1]]) A.screw([a, x(L.x0 + (w0 + w1) / 2), zt - dl / 2], [dir, 0, 0], { through: 90, receive: 300, penetration: 50, type: 'structural_screw_8', label: 'trimmer – lower header (through the trimmer)' });
  }
  plyScrewsAt(LP, L.join, a0, a1, (a, face, o) => A.screw([a, x(L.x0 + (face ? 0 : w)), zt - dl / 2], [0, face ? -sd : sd, 0], { ...o, label: 'lower header – plies together' }));
  for (const a of [a0, a1]) hanger(h, { plies: LP.plies, depth: dl, F: L.P / 1000, H: L.Ph / 1000, duration: dur, what: 'lower header of a set-back dormer on the trimmers', pos: A.p(a, x(L.x0 + w / 2), zt - dl / 2), n: A.d(a === a0 ? 1 : -1, 0, 0), axis: A.d(0, 1, 0), size: [w + 20, dl - 20, 2], note: `lower header of dormer ${d.id} in the trimmer` });
  const info = R.tieInfo, fl = info.fl, xs = (fl.xs ?? positions(fl, info.group)).map((a) => R.F.ac(fl.F.xy(a, 0))[0]).filter((a) => a >= a0 - 0.5 && a + 45 <= a1 + 0.5);
  for (const a of xs) {
    hanger(h, { plies: 1, depth: hr, F: L.P / 1000 / Math.max(1, xs.length / 2), duration: dur, what: 'rafter below a set-back dormer on its lower header', pos: A.p(a + 22.5, x(L.x0), zt - hr / 2), n: A.d(0, sd, 0), axis: A.d(1, 0, 0), size: [65, hr - 20, 2], note: `rafter below dormer ${d.id} on the lower header` });
    A.screw([a + 22.5, x(L.x0 + w), zt - hr / 2], [0, sd, 0], { through: w, receive: 200, penetration: 80, type: 'structural_screw_8', label: 'lower header – rafter below the dormer (through the header)' });
  }
  const board = rules.framing.house.storey.floor_board, zp = h.H + board + 45;
  for (const a of xs) A.screw([a + 22.5, x(G.sb + d.plateC), zp], [0, 0, -1], { through: 45 + board, receive: fl.depth, penetration: 60, type: 'structural_screw_6', label: 'bottom plate of the front wall – joist (through the floor)' });
}

/**
 * The dormer roof (boarding and sheet metal on its battens, a fascia at the front), the cladding of the cheeks above the
 * roof and the ceiling under the dormer rafters as shapes, and the quantities of the dormer. Returns what roof.js needs
 * to leave out of the roof and the ceiling: { a0, a1, x1 } of the hole, its areas.
 */
function dormerShapes(h, R, geo, d, studs) {
  const { b, rules } = h, A = R.A, C = d.calc, G = C.G, sd = d.sd, HD = rules.framing.house_roof.dormer, cov = R.HR.coverings[HD.covering], x = G.cOf;
  const ov = HD.overhang_mm, ext = h.walls.find((w) => w.id === d.front) ?? h.walls.find((w) => w.exterior), lo = ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0;
  const bt = Number(String(cov.boarding).split('x')[0]) || 0, build = bt + cov.counter_batten + cov.batten + cov.tile_mm;
  const e0 = d.aL - 47.5 - lo - 50, e1 = d.aR + 47.5 + lo + 50, n = norm(A.d(0, sd * G.tD * G.cD, G.cD));
  const sb = G.sb, f = sb - ov, plane = (off) => [[e0, f], [e1, f], [e1, G.xh0], [e0, G.xh0]].map(([a, t]) => add(A.p(a, x(t), G.zd(t) + G.hd), mul(n, off)));
  b.shape({ name: 'Dormer roof boarding (råspont)', role: ROLE.roofBoarding, poly: plane(0), n, axis: R.F.along, t: bt, colour: '#e3c590', layer: 'roof' });
  const slope = (G.xh0 - f) / G.cD, m2 = (slope * (e1 - e0)) / 1e6;
  b.shape({ name: `Dormer roof: ${HD.covering.replace(/_/g, ' ')}`, role: ROLE.dormerCovering, poly: plane(bt), n, axis: R.F.along, t: build - bt, colour: cov.colour, layer: 'roof', kg: m2 * rules.structure.dead_loads.roof[HD.covering] * 100 });
  const zf = G.zd(f) + G.hd - 145;
  b.shape({ name: 'Fascia (dormer)', role: ROLE.fascia, poly: [[e0, zf], [e1, zf], [e1, zf + 145], [e0, zf + 145]].map(([a, z]) => A.p(a, x(f), z)), n: A.d(0, sd, 0), axis: R.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
  // the cheeks above the roof: cladding on the outside of the studs, from the facade to where the edge rafter lands
  let cheek = 0;
  for (const [ac, dir] of [[d.aL, -1], [d.aR, 1]]) {
    const q = [[sb, h.H + sb * R.tan + G.hm], [G.xm, G.zd(G.xm)], [sb, G.zd(sb)]];
    cladShape(b, { name: 'Cheek cladding (dormer)', role: ROLE.cladding, poly: q.map(([t, z]) => A.p(ac + dir * 47.5 + (dir < 0 ? -lo : 0), x(t), z)), n: R.F.along, axis: [0, 0, 1], t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, A.d(dir, 0, 0));
    cheek += Math.abs(((G.xm - sb) * (G.zd(sb) - h.H - sb * R.tan - G.hm)) / 2) / 1e6;
  }
  void studs;
  // the facade under the front wall (the floor zone, where the eaves are elsewhere) and a corner board on each side
  // over the end of the trimmer pair and the cheek, up to the dormer roof
  // (set back: no floor zone in the facade – the roof runs on below; the corner boards stand on the roof)
  const flr = R.tieInfo.fl, out = (a) => A.p(a, x(sb - lo), 0), face = A.d(0, sd, 0), zr = h.H + (sb - lo) * R.tan + G.hm + R.build;
  const box = (u, v, z0, z1) => [[u, z0], [v, z0], [v, z1], [u, z1]].map(([a, z]) => add(out(a), [0, 0, z]));
  if (!sb) cladShape(b, { name: 'Cladding over the floor zone (dormer)', role: ROLE.cladding, poly: box(d.aL + HW, d.aR - HW, flr.z0, flr.zTop), n: face, axis: R.F.along, t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, face);
  for (const ac of [d.aL, d.aR]) b.shape({ name: 'Corner board (dormer)', role: ROLE.cornerBoard, poly: box(ac === d.aL ? ac - 47.5 - lo : ac - HW, ac === d.aL ? ac + HW : ac + 47.5 + lo, sb ? zr + 50 : flr.z0, G.zd(sb) + G.hd), n: face, axis: R.F.along, t: Math.max(1, lo), colour: '#f1ede4', layer: 'cladding' });
  // the ceiling under the dormer rafters (battens 28, plasterboard 13), between the cheeks, from the front wall to the header
  const x0 = sb + d.extDepth, c0 = d.aL + 48, c1 = d.aR - 48, zc = (t) => G.zd(t) - 41;
  b.shape({ name: 'Ceiling under the dormer rafters: plasterboard on battens', role: ROLE.ceiling, poly: [[c0, x0], [c1, x0], [c1, G.xh0], [c0, G.xh0]].map(([a, t]) => A.p(a, x(t), zc(t))), n: norm(A.d(0, sd * G.tD * G.cD, G.cD)), axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
  const ceil = ((c1 - c0) * (G.xh0 - x0)) / G.cD / 1e6;
  // quantities of the dormer (the covering of the dormer roof is its own: sheet metal on the low pitch)
  const t = m2.toFixed(1), fl = cheek.toFixed(1);
  b.quantity('roof_boarding_23', m2, `dormer ${d.id} roof ${t} m²`);
  b.item('roof_underlay', underlay(h.rules.framing.underlay, [{ m2, up: slope }]).rolls, `dormer ${d.id}: ${t} m² + overlap`);
  if (cov.counter_batten) b.quantity('counter_batten_25', m2 / 0.6, `dormer ${d.id}, over each rafter`);
  if (cov.batten) b.quantity('tile_batten_38', m2 / (cov.batten_spacing_mm / 1000), `dormer ${d.id}, c/c ${cov.batten_spacing_mm}`);
  if (HD.covering === 'sheet_metal') b.quantity('roof_sheet', m2, `dormer ${d.id} roof ${t} m², ${d.pitch}°`);
  b.quantity('fascia_board', (e1 - e0 + 2 * slope) / 1000, `dormer ${d.id}: fascia at the front, barge boards on the sides`);
  if (sb) b.quantity('abutment_flashing', (2 * (G.xm - sb) / R.ca + 2 * (e1 - e0)) / 1000, `dormer ${d.id}: along both cheeks on the roof, the apron (*nockplåt*) under the front wall and where the dormer roof runs in under the roof covering`);
  else b.quantity('abutment_flashing', (2 * (G.xm + R.ov) / R.ca + (e1 - e0)) / 1000, `dormer ${d.id}: along both cheeks on the roof and where the dormer roof runs in under the roof covering`);
  const clad = ext?.layers.find((l) => l.kind === 'cladding');
  if (clad) b.quantity(`cladding_panel_${clad.board}`, cheek, `dormer ${d.id}: cheeks ${fl} m²`);
  b.quantity(windBarrier(h.project).id, cheek, `dormer ${d.id}: cheeks`);
  b.quantity('batten_28x70', (cheek / 0.6) * 1.1, `dormer ${d.id}: cavity battens on the cheeks c/c 600`);
  if (b.cat.material('mineral_wool_95')) b.quantity('mineral_wool_95', cheek * 0.9, `dormer ${d.id}: between the cheek studs`);
  b.quantity('gypsum_13', cheek, `dormer ${d.id}: inside of the cheeks`);
  b.infoLine(`Dormer ${d.id}`, `${sb ? `dormer set back ${sb} mm from the facade` : 'front dormer'} with a shed roof, ${HD.covering.replace(/_/g, ' ')} ${d.pitch}°, ${Math.round(d.aR - d.aL)} mm between the cheeks, window ${d.win.width} × ${d.win.height}; dormer rafters 45 × ${C.hD} c/c ${Math.round(C.spD)}, upper header ${C.hdr.pack.text}, trimmers 2 × 45 × ${R.tieInfo.rafter.depth} on doubled joists, ${C.low ? `lower header ${C.low.pack.text} in front of the front wall` : `floor header ${C.tr.floor.pack.text} at the facade`}`);
  return { sd, a0: d.aL - 47.5, a1: d.aR + 47.5, x1: G.xh0, ...(sb ? { x0: sb - lo } : {}), area: m2, ceiling: ceil, removed: ((d.aR - d.aL) * (G.xh0 - x0)) / R.ca / 1e6, cheek, width: e1 - e0,
    eaves: { sd, u: e0, v: e1, c: x(f), z: G.zd(f) + G.hd, tan: G.tD, build, reach: G.xh0 - f, covering: HD.covering, dormer: d.id, ...(sb ? { onRoof: true } : {}) } };
}

/** The build steps of the dormers (after the rafter pairs, before the boarding): one for those in the facade, one for those set back. */
export function dormerSteps(b, dormers) {
  const built = dormers.filter((d) => d.calc), front = built.filter((d) => !d.sb && !d.gable), back = built.filter((d) => d.sb && !d.gable), gab = built.filter((d) => d.gable);
  const ids = (xs) => xs.map((d) => d.id).join(', ');
  if (front.length) b.step('dormers', `Dormer ${ids(front)} in the facade: the trimmer pairs (2 × 45, bolted) on the doubled joists, the floor header (${[...new Set(front.map((d) => d.calc.tr.floor.pack.text))].join(', ')}) between the trimmer joists in the facade with the joists under the dormer in hangers and a nailing plate over and under each joint; the front wall on the floor header, the upper header in hangers between the trimmers, the short rafters on it up to the ridge, the dormer rafters on the front wall and in hangers on the header, the cheek studs on the trimmers; flashings along the cheeks and where the dormer roof runs in under the roof covering.`);
  if (back.length) b.step('dormers', `Dormer ${ids(back)} set back from the facade: the trimmer pairs (2 × 45, bolted) on the doubled joists; the joists under the dormer run on to the eaves like the others; the lower header between the trimmers in hangers, in front of where the front wall comes, and the rafters below the dormer from the eaves in hangers on it; then the front wall on the floor (its bottom plate screwed through the floor into each joist), the upper header, the short rafters up to the ridge, the dormer rafters on the front wall and in hangers on the header, the cheek studs on the trimmers; the apron flashing (nockplåt) turned up under the cladding of the front wall at least 150 mm, flashings along the cheeks and where the dormer roof runs in under the roof covering.`);
  if (gab.length) b.step('dormers', `Gable dormer ${ids(gab)} (sadelkupa): the trimmer pairs (2 × 45, bolted) on the doubled joists and the headers as for a dormer with a shed roof; the front wall with the two ridge posts over the window header, the cheek studs on the trimmers and their top plates level with the top plate of the front wall; the ridge beam on the posts and in its hanger on the upper header; the rafter pairs notched over the cheek plates, in hangers on the beam, an anchor on each foot; the valley rafters from the trimmers to the end of the beam in their hangers, the jack rafters of the dormer and of the roof on them; boarding with a valley board in each valley, the valley flashings (ränndalsplåt) before the covering, the gable clad.`);
}
