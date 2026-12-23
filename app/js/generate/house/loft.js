// A storage loft (*förvaringsvind*) in the cold attic over W trusses, factory or site-built (`roof.loft`, rules
// framing.house_roof.loft, docs/variants.md, Bungalow). The space a W truss leaves open is the triangle between its
// two inner webs, which stand on the third points of the bottom chord and meet at the ridge; the floor goes there:
//   - risers (*påbyggnad*) 45 × … on edge on the bottom chord of each truss over the floor, angle brackets to the
//     chord, as deep as lets the joists and the floor reach the top of the loose-fill;
//   - joists 45 × 220 along the ridge from truss to truss, c/c 600, in one stock length (whole bays), screwed to the
//     risers; 22 mm floor chipboard on top. The loose-fill runs on under the floor;
//   - a loft ladder with an insulated airtight hatch in the ceiling of the bay next to the floor: noggins between the
//     bottom chords at the ends of the hatch, a trimmer beside it, a hatch well (*sarg*) of OSB around it up to the top
//     of the insulation, the vapour barrier taped to the hatch frame.
// The floor joists are checked (EN 1995-1-1, imposed load of a storage loft). Over factory trusses the truss maker
// designs the bottom chords for the floor – the truss order says so; over site-built trusses the loft load is part of
// their design (sitetruss.js: the risers on the middle panel of the bottom chord), and the bay of the hatch is
// widened by moving the two trusses beside it apart (trussPositions). Not yet: a plan with more than one roof strip
// (an error), a floor over the whole attic, a loft in attic trusses (*vindsstol*).
import { spacedPositions } from '../common.js';
import { underside } from './roofplan.js';
import { sizeMember } from '../../structure/members.js';
import { ROLE } from '../../core/roles.js';
import { floorBefore, hatchRailing, loftLadder } from './loftladder.js';
import { warmBuildUp } from './warmattic.js';
import { atticEdge } from './warmframe.js';
import { HOLD, placePlate } from './nailplates.js';


/**
 * Check what the roof allows before anything is built. @param {any} h @param {any} R (prepareRoof)
 * @returns {boolean} the loft can be built
 */
function allowed(h, R) {
  const { b } = h;
  if (R.ridgeBeam || (R.tie && !R.coldTie)) { b.message('error', 'Roof: a storage loft (vind) is built in a cold attic – over trusses, or over the ceiling joists of a one-storey tie roof; under these rafters the roof space is the heated room – choose another structure or remove the loft.', 'roof.loft'); return false; }
  if (h.strips.length !== 1) { b.message('error', 'Roof: a storage loft is generated on a plan with one roof strip so far.', 'roof.loft'); return false; }
  if (!h.project.heated) { b.message('error', 'Roof: a storage loft with an insulated hatch is for a heated house; an unheated building has an open roof space.', 'roof.loft'); return false; }
  return true;
}

/** Noggins at the ends of a loft hatch between the joists or bottom chords, angle brackets, the trimmer beside it. */
function hatchFraming(h, R, { ga, gb, ta, c0h, c1h, H, hb, chord, ct }) {
  const { b } = h, A = R.A, fr = { groups: ['structural'], origin: 'rule:house_roof.loft' };
  for (const [c, n, out] of [[c0h - 45, 'start', -1], [c1h, 'end', 1]]) {
    A.box('Hatch noggin (nogging)', chord, [ga, c, H], [gb, c + 45, H + hb], { ...fr, role: ROLE.hatchNoggin, element: `loft/noggin/${n}` });
    // an angle bracket in each inner corner of noggin and chord, on the side away from the hatch
    const cf = out < 0 ? c : c + 45;
    for (const [a, sd] of [[ga, 1], [gb, -1]]) b.angleBracket({ c: A.p(a, cf, H + hb / 2), nA: A.d(sd, 0, 0), nB: A.d(0, out, 0), note: `hatch noggin – ${ct ? 'ceiling joist' : 'truss bottom chord'}` });
  }
  A.box('Hatch trimmer', chord, [ta, c0h, H], [ta + 45, c1h, H + hb], { ...fr, role: ROLE.hatchTrimmer, element: 'loft/trimmer' });
  for (const [c, d] of [[c0h - 44, 1], [c1h + 44, -1]]) A.screw([ta + 22.5, c, H + hb / 2], [0, d, 0], { through: 45, receive: 400, penetration: 60, type: 'structural_screw_6', label: 'hatch noggin – trimmer' });
}

/** The hatch opens into a room: no wall under it (its top plate would be in the way). */
function hatchClear(h, R, ga, W, c0h, c1h) {
  const [x0, y0] = R.F.xy(ga - 50, c0h - 50), [x1, y1] = R.F.xy(ga + W + 50, c1h + 50), bx = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  const hit = h.walls.filter((w) => !w.exterior && [0, 1].every((k) => Math.max(w.a[k], w.b[k]) >= bx[k] && Math.min(w.a[k], w.b[k]) <= bx[k + 2]));
  if (hit.length) h.b.message('warning', `Roof: the loft hatch lands on wall ${hit.map((w) => w.id).join(', ')} – move it into a room (roof.loft.hatch, the hall is usual).`, 'roof.loft');
}

/**
 * The floor and hatch of an insulated storage attic (warmattic.js): floor chipboard straight on the ceiling joists that
 * are designed for it (ceilingtie.js marks them), from the inside of one eaves wall to the other – the eaves triangle is
 * inside the envelope; the hatch with a loft ladder, no well (no loose-fill) and no airtight frame (the attic is inside).
 */
function warmLoft(h, R, out, cfg) {
  const { b } = h, L = R.HR.loft, A = R.A, s = h.strips[0], ct = R.tieInfo.fl, H = h.H - ct.depth, hb = ct.depth, xs = ct.xs;
  const [ha, hc] = R.F.ac(cfg.hatch), E = atticEdge(R, warmBuildUp(h, R).D2), lo = s.c0 + E.x, hi = s.c1 - E.x, zJ = h.H;
  if (ha < s.a0 || ha > s.a1 || hc < s.c0 || hc > s.c1) { b.message('error', `Roof: the loft hatch at (${cfg.hatch.join(', ')}) is outside the house.`, 'roof.loft'); return; }
  const g = hatchBay(R, s, xs, cfg), W = L.hatch.width_mm, Lh = L.hatch.length_mm;
  if (cfg.chosen && !(ha >= xs[g] + 45 && ha <= xs[g + 1])) b.message('warning', `Roof: the loft hatch at (${cfg.hatch.join(', ')}) is on a joist; it is drawn in the bay beside it (joists ${g + 1}–${g + 2}) – move it there in the project.`, 'roof.loft');
  if (xs[g + 1] - xs[g] - 45 < W + 55) { b.message('error', `Roof: the loft hatch (${W} mm) does not fit between the joists with its trimmer.`, 'roof.loft'); return; }
  const c0h = Math.max(lo, Math.min(hc - Lh / 2, hi - Lh)), c1h = c0h + Lh, ga = xs[g] + 45, gb = xs[g + 1], ta = ga + W + 10;
  // the floor: over each run of joists designed for it (an unfloored joist stops the run), the hatch left open
  const on = ct.joists.map((j) => j.loft), runs = [];
  for (let k = 0; k < xs.length; k++) if (on[k]) { if (runs.length && runs.at(-1)[1] === k - 1) runs.at(-1)[1] = k; else runs.push([k, k]); }
  b.begin('Storage attic floor', `floor chipboard ${L.floor_mm} on the ceiling joists, ${Math.round(hi - lo)} mm wide between the heel blocks at the eaves`);
  let floorA = 0;
  const rect = (a0, a1, c0, c1) => { if (a1 - a0 < 20 || c1 - c0 < 20) return; floorA += ((a1 - a0) * (c1 - c0)) / 1e6; (out.loftFloor ??= []).push([[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => A.p(a, c, 0).slice(0, 2))); b.shape({ name: `Attic floor: floor chipboard ${L.floor_mm}`, role: ROLE.floorSheet, poly: [[a0, c0, zJ], [a1, c0, zJ], [a1, c1, zJ], [a0, c1, zJ]].map((p) => A.p(...p)), n: [0, 0, 1], axis: R.F.along, t: L.floor_mm, colour: '#d8c29a', layer: 'sheets' }); };
  for (const [k0, k1] of runs) {
    const a0 = k0 === 0 ? s.a0 + 45 : xs[k0], a1 = k1 === xs.length - 1 ? s.a1 - 45 : xs[k1] + 45;
    if (g >= k0 && g + 1 <= k1) { rect(a0, a1, lo, c0h); rect(a0, a1, c1h, hi); rect(a0, ga, c0h, c1h); rect(ta + 45, a1, c0h, c1h); } else rect(a0, a1, lo, hi);
  }
  b.quantity(L.floor, floorA, `floor of the storage attic ${floorA.toFixed(1)} m², glued tongue and groove, screwed to the ceiling joists`);
  b.end();
  b.begin('Loft hatch (vindslucka)', `${W} × ${Lh} in the bay of joists ${g + 1}–${g + 2}, a loft ladder`);
  hatchFraming(h, R, { ga, gb, ta, c0h, c1h, H, hb, chord: `45x${hb}`, ct: true });
  loftLadder(h, R, { ga, W, c0h, c1h, H }, out);
  hatchRailing(h, R, out, zJ + L.floor_mm);
  b.item(L.hatch.id, 1, `in the ceiling at (${Math.round(cfg.hatch[0])}, ${Math.round(cfg.hatch[1])}) – into the insulated storage attic (inside the envelope)`);
  b.end();
  hatchClear(h, R, ga, W, c0h, c1h);
  const n = on.filter(Boolean).length;
  if (!on[g] && !on[g + 1]) b.message('warning', `Storage attic: no floor beside the loft hatch – the joists on both sides of it (${g + 1}–${g + 2}) span too far to carry it. Move the hatch to a joist with a floor, or put a load-bearing wall under them.`, 'roof.loft');
  if (n < xs.length) b.message('info', `Storage attic: ${xs.length - n} of ${xs.length} ceiling joists span too far for the storage load (no wall under them close enough) and are not floored.`, 'roof.loft');
  b.step(`Storage attic: floor chipboard ${L.floor_mm} glued and screwed to the ceiling joists between the heel blocks at the eaves, notched round the gable studs (before the sloping ceiling), the hatch framed with noggins and a trimmer, the loft ladder.`);
  out.loft = { hatch: null, floor: floorA, insulation: 0, free: null, riser: null, bays: n, warm: true };
}

/** The kind of storage loft of roof.loft: 'cold' (on the ceiling, in the cold attic), 'warm' (an insulated attic) or null. */
export const loftKind = (cfg) => (!cfg ? null : typeof cfg === 'object' && cfg.kind === 'warm' ? 'warm' : 'cold');

/**
 * The cross-section of the loft in a W truss of span s.c1 − s.c0: the riser depth that keeps the floor at or under the
 * top of the loose-fill, the floor between the inner webs (lo–hi at the joists) and the risers (rLo–rHi on the chord).
 * @param {any} h @param {any} R @param {any} s strip @param {number} hb bottom chord depth @param {number} tw web depth
 * @returns {{ riser?: number, need?: number, zR?: number, zJ?: number, zF?: number, lo?: number, hi?: number, rLo?: number, rHi?: number }}
 */
export function loftSection(h, R, s, hb, tw) {
  const { H } = h, L = R.HR.loft, [, jd] = L.joist.split('x').map(Number);
  const ins = R.HR.ceiling.insulation_mm, D = s.c1 - s.c0, cm = (s.c0 + s.c1) / 2, zU = underside(s, H, R.tan);
  const t1 = s.c0 + D / 3, t2 = s.c1 - D / 3, rise = zU(cm) - (H + hb);
  // the inner web from its foot (t1, top of the chord) to the ridge: how far in from t1 it is at a height z
  const webIn = (z) => ((z - (H + hb)) / rise) * (cm - t1) + tw / 2 / Math.sin(Math.atan2(rise, cm - t1)) + L.web_clear_mm;
  // risers: the deepest that keeps the floor at or under the top of the insulation
  const riser = [...L.riser_depths].reverse().find((r) => hb + r + jd <= ins);
  if (!riser) return { need: hb + L.riser_depths[0] + jd };
  const zR = H + hb + riser, zJ = zR + jd, zF = zJ + L.floor_mm;
  return { riser, zR, zJ, zF, lo: t1 + webIn(zJ), hi: t2 - webIn(zJ), rLo: t1 + webIn(zR), rHi: t2 - webIn(zR) };
}

/**
 * Where the trusses of a strip stand: c/c the truss spacing (factory or site-built); with a loft over site-built
 * trusses the bay of the hatch is widened to take the hatch and its trimmer, the two trusses beside it moved apart
 * evenly (a site-built truss is never cut for a hatch). Also gives the widest tributary width, for the design.
 * @param {any} h @param {any} R @param {any} s strip @returns {{ xs: number[], trib: number }}
 */
export function trussPositions(h, R, s) {
  const { rules, project } = h, F = rules.framing.roof, sp = R.siteBuilt ? F.site_truss_spacing_mm : F.truss_spacing_mm;
  const xs = spacedPositions(s.a0, s.a1, 45, sp), cfg = project.building.roof.loft && loftConfig(h, R.F, s, project.building.roof.loft, xs);
  if (cfg && R.siteBuilt && R.HR.loft && h.strips.length === 1 && xs.length > 3) widenForHatch(R, s, xs, cfg, R.HR.loft);
  const trib = Math.max(...xs.map((a, i) => ((xs[i + 1] ?? a) - (xs[i - 1] ?? a)) / (i === 0 || i === xs.length - 1 ? 1 : 2)));
  return { xs, trib: Math.max(sp, trib) };
}

/**
 * Widen the bay that holds the hatch (in place) so the hatch and its trimmer fit between two members that may not be
 * cut (trusses, the ceiling joists of a tie roof): the two members beside it move apart evenly; the end members stay.
 * @param {any} R anything with the strip frame F @param {any} s strip @param {number[]} xs @param {any} cfg roof.loft
 * @param {any} L rules house_roof.loft
 */
export function widenForHatch(R, s, xs, cfg, L) {
  const g = hatchBay(R, s, xs, cfg), need = L.hatch.width_mm + 10 + 45 + 45, gap = xs[g + 1] - xs[g];
  const extra = need - gap, last = xs.length - 1;
  if (extra > 0) {   // the gable trusses stay where they are
    if (g === 0) xs[1] += extra; else if (g + 1 === last) xs[g] -= extra; else { xs[g] -= extra / 2; xs[g + 1] += extra / 2; }
  }
  return xs;
}

/**
 * The bays of the storage floor: beside the hatch bay (east unless cfg.side is 'west'), `bays` of them – over members
 * c/c 600 (site-built trusses, ceiling joists) as many as give the floor length of the factory-truss rule.
 */
export function loftBays(R, s, xs, cfg, rules, c600) {
  const L = rules.framing.house_roof.loft, g = hatchBay(R, s, xs, cfg);
  const bays = cfg.bays ?? (c600 ? Math.round((L.bays * rules.framing.roof.truss_spacing_mm) / rules.framing.roof.site_truss_spacing_mm) : L.bays);   // the same floor length over trusses c/c 600
  // over trusses not on a gable truss (its studs are in the way): xs holds the gable trusses, the ceiling joists not
  const e0 = R.coldTie ? 0 : 1, e1 = xs.length - 1 - e0;
  const east = g + 1 + bays <= e1 && cfg.side !== 'west', k0 = east ? g + 1 : g - bays < e0 ? -1 : g - bays;
  return { g, bays, k0, k1: k0 + bays };
}

/**
 * The loft settings with the hatch resolved: where the project puts it (chosen: never moved), else in a hall or
 * landing of the top storey – the point nearest the ridge and the middle of that room whose hatch (with 50 mm around
 * it) is clear of every interior wall and inside the room, with floor to stand on before the folded-out ladder – else in the middle of the house as before.
 * @param {any} h top storey @param {any} F strip frame (ac, xy) @param {any} s strip @param {any} cfg roof.loft
 * @param {number[] | null} [xs] the joists or trusses: the hatch goes to the middle of a bay. The first call has them; the place it finds stays.
 * @param {(a: number) => number} [cost] what a bay costs besides its distance to the middle (mm)
 * @returns {any} { ...cfg, hatch: [x, y], chosen }
 */
export function loftConfig(h, F, s, cfg, xs = null, cost = (/** @type {number} */ _a) => 0) {
  const base = cfg && typeof cfg === 'object' ? cfg : {};
  if (Array.isArray(base.hatch)) return { ...base, chosen: true };
  if (h.hatchPlace) return { ...base, hatch: h.hatchPlace, chosen: false };
  const L = h.rules.framing.house_roof.loft, hw = L.hatch.width_mm / 2 + 50, hl = L.hatch.length_mm / 2 + 50, cm = (s.c0 + s.c1) / 2;
  const rooms = ((h.rooms?.length ? h.rooms : h.project.building.rooms) ?? []).filter((r) => r.type === 'hall' && r.poly?.length > 2);
  const inside = (poly, [x, y]) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } return k; };
  const walls = h.walls.filter((w) => !w.exterior);
  let best = null;
  for (const r of rooms) {
    const px = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]), mx = (Math.min(...px) + Math.max(...px)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const ps = r.poly.map(F.ac), lim = (k, f) => f(...ps.map((p) => p[k])), [aLo, aHi, cLo, cHi] = [lim(0, Math.min), lim(0, Math.max), lim(1, Math.min), lim(1, Math.max)];
    const at = xs ? xs.slice(0, -1).map((x, i) => (x + 45 + xs[i + 1]) / 2).filter((a) => a > aLo && a < aHi) : Array.from({ length: Math.floor((aHi - aLo) / 50) + 1 }, (_, i) => aLo + i * 50);
    for (const a of at) for (let c = cLo, extra = cost(a); c <= cHi; c += 50) {
      const [x, y] = F.xy(a, c, 0), corners = [[a - hw, c - hl], [a + hw, c - hl], [a + hw, c + hl], [a - hw, c + hl]].map((q) => F.xy(q[0], q[1], 0));
      if (!corners.every((q) => inside(r.poly, q))) continue;
      const bx = [Math.min(...corners.map((q) => q[0])), Math.min(...corners.map((q) => q[1])), Math.max(...corners.map((q) => q[0])), Math.max(...corners.map((q) => q[1]))];
      if (walls.some((w) => [0, 1].every((k) => Math.max(w.a[k], w.b[k]) >= bx[k] && Math.min(w.a[k], w.b[k]) <= bx[k + 2]))) continue;
      let score = Math.abs(c - cm) * 2 + Math.hypot(x - mx, y - my) + extra;
      if (best && score >= best.score) continue;
      if (floorBefore(h, F, L.hatch, a, c) < L.hatch.free_at_foot_mm) score += 1e6;   // only when no hall has the room
      if (!best || score < best.score) best = { score, at: [x, y] };
    }
  }
  h.hatchPlace = best ? best.at : F.xy((s.a0 + s.a1) / 2, cm);
  return { ...base, hatch: h.hatchPlace, chosen: false };
}

/** The bay (index of its first truss) that holds the hatch: the one whose middle is nearest to it. */
function hatchBay(R, s, xs, cfg) {
  const [hx, hy] = Array.isArray(cfg.hatch) ? cfg.hatch : R.F.xy((s.a0 + s.a1) / 2, (s.c0 + s.c1) / 2), [ha] = R.F.ac([hx, hy]);
  const mid = (i) => (xs[i] + 45 + xs[i + 1]) / 2;
  return xs.slice(0, -1).reduce((best, _, i) => (Math.abs(mid(i) - ha) < Math.abs(mid(best) - ha) ? i : best), 0);
}

/**
 * The storage loft: floor, risers, joists, the hatch with its trimming and well. Adds to `out.loft` what the energy
 * calculation needs (the hatch, the floor area and the insulation under it).
 * @param {any} h top storey (H at the top plate) @param {any} R @param {any} out the roof result
 */
export function buildLoft(h, R, out) {
  const { b, rules, project } = h;
  if (!project.building.roof.loft || !R.ok || !allowed(h, R)) return;
  const cfg = loftConfig(h, R.F, h.strips[0], project.building.roof.loft);
  if (R.warm) { warmLoft(h, R, out, cfg); return; }
  const L = R.HR.loft, T = R.HR.truss, S = rules.structure, A = R.A, s = h.strips[0], site = R.siteBuilt && R.site?.get(s.id);
  // over a one-storey tie roof the ceiling joists take the place of the bottom chords (ceilingtie.js); h.H is then the
  // top of the joists, H the top plate under them
  const ct = R.coldTie ? R.tieInfo.fl : null, H = ct ? h.H - ct.depth : h.H, member = ct ? 'joist' : 'truss';
  // the bottom chord and the webs: the truss maker's (factory) or the designed site-built truss
  const chord = ct ? `45x${ct.depth}` : site ? `45x${site.hb}` : T.bottom_chord, hb = Number(chord.split('x')[1]), tw = site ? site.hw : Number(T.web.split('x')[1]), [jt, jd] = L.joist.split('x').map(Number);
  const ins = R.HR.ceiling.insulation_mm, cm = (s.c0 + s.c1) / 2, zU = ct ? (c) => underside(s, h.H, R.tan)(c) + R.lift : underside(s, H, R.tan);
  const X = ct ? tieSection(R, s, H, hb, zU, Math.floor((b.cat.maxLengthOf('structural', L.joist) - 2 * b.cat.endTrim - b.cat.kerf) / 10) * 10) : loftSection(h, R, s, hb, tw);
  if (!X.riser) { b.message('error', `Roof: a storage loft needs ${X.need} mm of loose-fill at least (bottom chord, riser, joist); this ceiling has ${ins} mm.`, 'roof.loft'); return; }
  const { riser, zR, zJ, zF, lo, hi, rLo, rHi } = X;
  if (hi - lo < 2 * L.joist_spacing_mm) { b.message('error', `Roof: the storage loft would be ${Math.round(hi - lo)} mm wide ${ct ? `with ${L.min_free_height_mm} mm under the rafters` : 'between the webs'} at ${Math.round(zF - H)} mm above the ceiling – a steeper roof or a wider house.`, 'roof.loft'); return; }
  // the trusses as trusses() places them; the hatch in the bay that holds it, the floor over the bays beside it
  const xs = ct ? ct.xs : trussPositions(h, R, s).xs;
  // the hatch: where the project puts it, else in the middle of the house; on a truss it goes to the nearest bay
  const chosen = cfg.chosen, [hx, hy] = cfg.hatch;
  const [ha, hc] = R.F.ac([hx, hy]);
  if (ha < s.a0 || ha > s.a1 || hc < s.c0 || hc > s.c1) { b.message('error', `Roof: the loft hatch at (${hx}, ${hy}) is outside the house.`, 'roof.loft'); return; }
  const g = hatchBay(R, s, xs, cfg);
  if (chosen && !(ha >= xs[g] + 45 && ha <= xs[g + 1])) b.message('warning', `Roof: the loft hatch at (${hx}, ${hy}) is on a ${member}; it is drawn in the bay beside it (${member}s ${g + 1}–${g + 2}) – move it there in the project.`, 'roof.loft');
  const W = L.hatch.width_mm, Lh = L.hatch.length_mm, gap = xs[g + 1] - xs[g] - 45;
  if (gap < W + 10 + 45) { b.message('error', `Roof: the loft hatch (${W} mm) does not fit between the ${member}s with its trimmer (${Math.round(gap)} mm).`, 'roof.loft'); return; }
  const c0h = Math.max(lo, Math.min(hc - Lh / 2, hi - Lh)), c1h = c0h + Lh;
  if (c1h > hi + 1 || c0h < lo - 1) { b.message('error', `Roof: the loft hatch (${Lh} mm) does not fit in the floor width (${Math.round(hi - lo)} mm).`, 'roof.loft'); return; }
  const { bays, k0, k1 } = loftBays(R, s, xs, cfg, rules, !!(site || ct));
  if (k0 < 0 || k1 > xs.length - 1) { b.message('error', `Roof: ${bays} bays of storage floor do not fit beside the hatch between the gables.`, 'roof.loft'); return; }
  const a0 = xs[k0], a1 = xs[k1] + 45, maxL = b.cat.maxLengthOf('structural', L.joist);
  if (a1 - a0 > maxL) { b.message('error', `Roof: the loft joists would be ${Math.round(a1 - a0)} mm, longer than the stock (${maxL} mm); fewer bays (roof.loft.bays).`, 'roof.loft'); return; }

  // the joists by calculation: truss to truss, the storage load of the loft (EN 1991-1-1 cat. A, Boverket)
  const I = S.imposed.loft, Lj = xs[k0 + 1] - xs[k0];
  const jr = sizeMember({ S, cat: b.cat, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, duration: I.duration, psi2: I.psi2, candidates: [{ kind: 'solid', width: jt, depth: jd, section: L.joist, groups: ['structural'], cls: 'C24' }], L: Lj, load: { g: I.g, q: I.q, width: L.joist_spacing_mm }, limit: S.deflection.joist, bearing: 45, support: 'the risers' });
  b.strength.push({ kind: 'beam', member: 'Loft floor joists', section: `${L.joist.replace('x', ' × ')} C24 c/c ${L.joist_spacing_mm}`, span: Lj, load: jr.load, ok: jr.ok, utilisation: jr.result.utilisation, governs: jr.result.governs, checks: jr.result.checks });
  if (!jr.ok) b.message('error', `Strength: loft floor joists ${L.joist} c/c ${L.joist_spacing_mm} reach ${Math.round(jr.result.utilisation * 100)} % in ${jr.result.governs}.`, 'strength.roof');

  b.begin('Storage loft (förvaringsvind)', `${bays} ${member} bays, floor ${Math.round(hi - lo)} mm wide at ${Math.round(zF - H)} mm above the ceiling`);
  const fr = { groups: ['structural'], origin: 'rule:house_roof.loft' };
  const cs = spacedPositions(lo, hi, jt, L.joist_spacing_mm);
  for (let k = k0; k <= k1; k++) {
    const a = xs[k];
    A.box('Loft riser (påbyggnad)', `45x${riser}`, [a, rLo, H + hb], [a + 45, rHi, zR], { ...fr, role: ROLE.loftRiser, element: `loft/riser/${k}` });
    // a nailing plate on each face at each end and in the middle, over the joint of riser and chord (the riser stands on
    // the 45 mm chord, so no angle bracket finds a seat)
    for (const c of [rLo + 160, (rLo + rHi) / 2, rHi - 160]) for (const f of [a - 2, a + 45]) placePlate(b, { pos: A.p(f, c, H + hb), n: R.F.along, axis: R.F.across, nails: HOLD, note: `loft riser – ${ct ? 'ceiling joist' : 'truss bottom chord'}, each face` });
  }
  cs.forEach((c, j) => {
    A.box('Loft floor joist', L.joist, [a0, c, zR], [a1, c + jt, zJ], { ...fr, role: ROLE.loftJoist, element: `loft/joist/${j}` });
    for (let k = k0; k <= k1; k++) A.screw([xs[k] + 22.5, c + jt / 2, zJ - 1], [0, 0, -1], { through: jd, receive: riser, penetration: 60, type: 'structural_screw_8', label: 'loft joist – riser' });
  });
  const floorA = ((a1 - a0) * (hi - lo)) / 1e6;
  b.shape({ name: 'Loft floor: floor chipboard 22', role: ROLE.floorSheet, poly: [[a0, lo, zJ], [a1, lo, zJ], [a1, hi, zJ], [a0, hi, zJ]].map((p) => A.p(...p)), n: [0, 0, 1], axis: R.F.along, t: L.floor_mm, colour: '#d8c29a', layer: 'sheets' });
  out.loftFloor = [[[a0, lo], [a1, lo], [a1, hi], [a0, hi]].map(([a, c]) => A.p(a, c, 0).slice(0, 2))];
  b.quantity(L.floor, floorA, `loft floor ${floorA.toFixed(1)} m², glued tongue and groove, screwed to the joists`);
  b.end();

  // the hatch: noggins at its ends between the bottom chords, a trimmer beside it, the well, the ladder unit
  b.begin('Loft hatch (vindslucka)', `${W} × ${Lh} in the bay of ${member}s ${g + 1}–${g + 2}, a loft ladder`);
  const ga = xs[g] + 45, gb = xs[g + 1], ta = ga + W + 10;
  hatchFraming(h, R, { ga, gb, ta, c0h, c1h, H, hb, chord, ct: !!ct });
  // the well: four OSB sides standing on the chord, the trimmer and the noggins, flush with the opening, from their
  // top up to the top of the insulation
  const z0w = H + hb, wellH = ins - hb, t = 12;
  const panel = (p, q, n) => b.shape({ name: 'Hatch well (sarg), OSB', role: ROLE.hatchWell, poly: [[...p, z0w], [...q, z0w], [...q, H + ins], [...p, H + ins]].map(([a, c, z]) => A.p(a, c, z)), n: A.d(...n, 0), axis: [0, 0, 1], t, colour: '#c9a96b', layer: 'sheets' });
  panel([ga - t, c0h - t], [ga - t, c1h + t], [1, 0]);
  panel([ta, c0h - t], [ta, c1h + t], [1, 0]);
  panel([ga, c0h - t], [ta, c0h - t], [0, 1]);
  panel([ga, c1h], [ta, c1h], [0, 1]);
  loftLadder(h, R, { ga, W, c0h, c1h, H }, out);
  // the edge of the floor beside the hatch: noggins between the ends of the loft joists, on the riser, for the railing posts
  if (h.project.building.roof.loft?.railing !== false) for (const [x, near] of [[a0, a0 - ga - W], [a1 - 45, ga - a1]]) if (near > -5 && near < 200) for (let j = 0; j + 1 < cs.length; j++) {
    const p = cs[j] + jt, q = cs[j + 1];
    if (q < c0h || p > c1h) continue;
    A.box('Loft edge noggin', L.joist, [x, p, zR], [x + 45, q, zJ], { ...fr, role: ROLE.hatchNoggin, element: `loft/edge/${Math.round(x)}/${j}`, note: 'the railing posts are bolted to it' });
    for (const z of [zR + 60, zJ - 60]) for (const [c, d] of [[cs[j], 1], [q + jt, -1]]) A.screw([x + 22.5, c, z], [0, d, 0], { through: jt, receive: 300, penetration: 80, type: 'structural_screw_8', label: 'loft joist – edge noggin' });
  }
  hatchRailing(h, R, out, zF);
  b.quantity(L.hatch.well, (2 * (W + 10 + Lh) * wellH) / 1e6, `hatch well (sarg) around the loft hatch, ${wellH} mm high: keeps the loose-fill back`);
  b.item(L.hatch.id, 1, `in the ceiling at (${Math.round(hx)}, ${Math.round(hy)}), the vapour barrier taped to its frame`);
  b.end();

  hatchClear(h, R, ga, W, c0h, c1h);
  // the free height: under the ridge, or under the collar ties of a tie roof
  const under = ct && R.collar ? 'the collar ties' : 'the ridge', free = (ct && R.collar ? zU(s.c0) + R.collar.zu : zU(cm)) - zF;
  if (free < L.min_free_height_mm) b.message('warning', `Roof: the storage loft has only ${Math.round(free)} mm free height under ${under} (≥ ${L.min_free_height_mm} mm for a loft one can use, Boverket category A) – a steeper roof${ct && R.collar ? ' or higher collars' : ''}.`, 'roof.loft');
  b.message('info', `Storage loft: ${floorA.toFixed(1)} m² of floor (${Math.round(a1 - a0)} × ${Math.round(hi - lo)} mm) ${ct ? 'on the ceiling joists' : 'between the webs'}, ${Math.round(free)} mm free height under ${under}; joists ${L.joist.replace('x', ' × ')} c/c ${L.joist_spacing_mm} on risers 45 × ${riser}, ${Math.round(jr.result.utilisation * 100)} % (${jr.result.governs}); loft ladder ${W} × ${Lh} in the ceiling.`, 'roof.loft');
  if (ct) b.infoLine('Ceiling joists, storage loft', `joists ${k0 + 1}–${k1 + 1} carry the storage floor (${I.g} kN/m² + imposed qk ${I.q} kN/m², category A) on risers – in their design; the bay of the hatch (joists ${g + 1}–${g + 2}) is ${Math.round(xs[g + 1] - xs[g])} mm c/c, the joists (and the rafters on them) beside it moved apart: a joist is a tie and is never cut.`);
  else if (site) b.infoLine('Site-built trusses, storage loft', `trusses ${k0 + 1}–${k1 + 1} carry the storage floor (${I.g} kN/m² + imposed qk ${I.q} kN/m², category A) on the middle panel of the bottom chord – in the truss design; the bay of the hatch (trusses ${g + 1}–${g + 2}) is ${Math.round(xs[g + 1] - xs[g])} mm c/c, the trusses beside it moved apart instead of cut.`);
  else b.infoLine('Truss order, storage loft', `trusses ${k0 + 1}–${k1 + 1}: a storage floor on the bottom chords between the web feet, ${Math.round(lo - s.c0)}–${Math.round(hi - s.c0)} mm from the eaves wall: floor ${I.g} kN/m² + imposed qk ${I.q} kN/m², Qk ${I.Q} kN (storage loft, Boverket category A); trusses ${g + 1}–${g + 2}: the hatch between them. The truss maker designs the bottom chords for it.`);
  b.step(`Storage loft: risers 45 × ${riser} on the ${ct ? 'ceiling joists' : 'bottom chords of trusses'} ${k0 + 1}–${k1 + 1} with nailing plates, joists ${L.joist.replace('x', ' × ')} along the ridge, floor chipboard; noggins, trimmer and the hatch well for the loft ladder – before the loose-fill is blown in.`);
  out.loft = { hatch: { A: (W * Lh) / 1e6, U: L.hatch.U }, floor: floorA, insulation: zJ - H, free, riser, bays };
}

/**
 * The cross-section of a loft over the ceiling joists of a one-storey tie roof: risers on the joists (the deepest that
 * keeps the floor at the top of the loose-fill), the floor where the rafters leave at least min_free_height_mm above it.
 * @param {any} R @param {any} s strip @param {number} H top plate @param {number} hb joist depth @param {(c: number) => number} zU underside of the rafters
 */
function tieSection(R, s, H, hb, zU, maxL) {
  const L = R.HR.loft, [, jd] = L.joist.split('x').map(Number), ins = R.HR.ceiling.insulation_mm, cm = (s.c0 + s.c1) / 2;
  const riser = [...L.riser_depths].reverse().find((r) => hb + r + jd <= ins);
  if (!riser) return { need: hb + L.riser_depths[0] + jd };
  const zR = H + hb + riser, zJ = zR + jd, zF = zJ + L.floor_mm;
  // (no wider than a riser in one stock length)
  const lo = Math.max(cm - maxL / 2, Math.min(cm, s.c0 + Math.max(0, zF + L.min_free_height_mm - zU(s.c0)) / R.tan)), hi = s.c0 + s.c1 - lo;
  return { riser, zR, zJ, zF, lo, hi, rLo: lo, rHi: hi };
}
