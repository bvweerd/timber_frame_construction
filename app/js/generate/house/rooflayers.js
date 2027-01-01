// The layers of a roof: outside the boarding (*råspont*), underlay, battens and covering; inside the insulation with its
// eaves ventilation, the vapour barrier and the ceiling under trusses or between rafters; and their quantities.
import { underlay } from '../common.js';
import { flatCeiling } from './loftladder.js';
import { seatOf } from './rafternotch.js';
import { ofStrip, stripRoof, underside } from './roofplan.js';
import { turned, hipFill, turnR } from './hiproof.js';
import { lFill, lEaves } from './hipl.js';
import { norm, add, mul } from '../../core/geometry.js';
import { warmAttic, warmSteps } from './warmattic.js';
import { coldCeiling } from './ceilingtie.js';
import { ridgeCaps } from './ridgecaps.js';
import { ROLE } from '../../core/roles.js';

/**
 * The edge of the higher roof at a step to a lower strip: it runs on past the cladding of the gable there (its studs
 * g.stepOut past the step), as far up and down each slope as its barge board stays clear of the lower roof.
 * @returns {{ e: number, sd: number, w: number, c0: number, c1: number, on: number }[]} w past the step, from c0 (at the ridge) to c1 (at the
 *   eaves), on: mm of it (in plan) over the lower roof
 */
function stepEdges(h, R, g) {
  const { s, zT, cm } = g, out = [];
  if (R.hip || s.mono || s.lean || s.hipL) return out;
  const ext = h.walls.find((w) => w.exterior), lo = ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0, V = R.HR.eaves_finish.verge;
  for (const e of [0, 1]) if (s.ends[e]?.strip != null) for (const sd of [-1, 1]) {
    const nb = h.strips[s.ends[e].strip], zN = underside(nb, h.H, R.tan), up = R.lift + (chordDepth(R, nb) + R.build) / R.ca, L = Math.abs((sd < 0 ? s.c0 - R.ov : s.c1 + R.ov) - cm);
    const over = (c) => c >= nb.c0 - R.ov - 1 && c <= nb.c1 + R.ov + 1, c = (x) => cm + sd * x, clear = (x) => !over(c(x)) || zT(c(x)) - 145 / R.ca - zN(c(x)) - up > 20;
    // the stretches that stay clear, at least 300 long (where the two roofs lie in one plane there is no edge)
    for (let x = 0, from = null; x <= L + 10; x += 10) {
      if (x <= L && clear(x)) { from ??= x; continue; }
      const to = Math.min(L, x > L ? L : x - 10);
      if (from != null && to - from >= 300) out.push({ e, sd, w: (g.stepOut?.[e] ?? 0) + lo + V.step_mm, c0: c(from), c1: c(to), on: Array.from({ length: Math.round((to - from) / 10) }, (_, k) => from + 10 * k).filter((y) => over(c(y))).length * 10 });
      from = null;
    }
  }
  return out;
}

/** The roof planes: boarding and covering as shapes, from the ridge to the eaves. */
export function covering(h, R, g, out) {
  const { b } = h, { s, zT, cm } = g, A = R.A, cov = R.cov;
  const bt = cov.boarding ? Number(cov.boarding.split('x')[0]) : 0, a0 = s.a0 - g.ext[0], a1 = s.a1 + g.ext[1], steps = stepEdges(h, R, g);
  // a mono-pitch roof (monoroof.js): one plane, from the low eaves up to the high edge (cm)
  for (const sd of s.mono ? [-s.mono] : [-1, 1]) {
    const ce = sd < 0 ? s.c0 - R.ov : s.c1 + R.ov, n = norm(A.d(0, sd * R.tan * R.ca, R.ca));
    // a dormer on this side: the roof plane in pieces around it, above it only from where the dormer roof meets it
    const holes = (R.dormerOut ?? []).filter((x) => x.sd === sd && x.a0 >= s.a0 && x.a1 <= s.a1).sort((p, q) => p.a0 - q.a0);
    const cut = [a0, ...holes.flatMap((x) => [x.a0, x.a1]), a1], pieces = [];
    for (let i = 0; i + 1 < cut.length; i++) pieces.push({ u: cut[i], v: cut[i + 1], ce: i % 2 ? (sd < 0 ? s.c0 + holes[(i - 1) / 2].x1 : s.c1 - holes[(i - 1) / 2].x1) : ce });
    // a dormer set back from the facade: the roof runs on in front of it, from the eaves up to its front wall (x0)
    for (const x of holes.filter((y) => y.x0)) pieces.push({ u: x.a0, v: x.a1, ce, cm: sd < 0 ? s.c0 + x.x0 : s.c1 - x.x0 });
    // (at a step to a lower strip: on past the cladding of the gable there, with its barge board)
    for (const x of steps.filter((y) => y.sd === sd)) {
      const a = x.e ? s.a1 + x.w : s.a0 - x.w, slope = Math.abs(x.c1 - x.c0) / R.ca / 1000;
      pieces.push({ u: Math.min(a, x.e ? s.a1 : s.a0), v: Math.max(a, x.e ? s.a1 : s.a0), ce: x.c1, cm: x.c0, step: true });
      out.barge += slope;
      if (bt) (out.vergeRuns ??= []).push({ a, dir: x.e ? 1 : -1, cm: x.c0, ce: x.c1, zT, bt, depth: g.hT, wall: x.c1, step: true, at: x.e ? s.a1 : s.a0, past: g.stepOut?.[x.e] ?? 0, line: Math.min(Math.max(x.c1, s.c0), s.c1) });
      b.quantity('abutment_flashing', x.on / R.ca / 1000, `on the lower roof along the gable at the step of roof strip ${s.id + 1} (vägganslutning), up behind its cladding`);
    }
    let m2 = 0;
    for (const p of pieces) {
      const top = p.cm ?? cm, quad = (off) => [[p.u, top], [p.v, top], [p.v, p.ce], [p.u, p.ce]].map(([a, c]) => add(A.p(a, c, zT(c)), mul(n, off)));
      const m = ((Math.abs(top - p.ce) / R.ca) * (p.v - p.u)) / 1e6;
      if (bt) b.shape({ name: 'Roof boarding (råspont)', role: ROLE.roofBoarding, poly: quad(0), n, axis: R.F.along, t: bt, colour: '#e3c590', layer: 'roof' });
      b.shape({ name: `Roof covering: ${R.roof.covering.replace(/_/g, ' ')}`, role: ROLE.roofCovering, poly: quad(bt), n, axis: R.F.along, t: R.build - bt, colour: cov.colour, layer: 'roof', kg: m * h.rules.structure.dead_loads.roof[R.roof.covering] * 100 });
      m2 += m;
    }
    // a gable dormer: the roof beside its valleys, between the cheek and the ridge end (triangles [a, x from the eaves wall])
    for (const t of holes.flatMap((x) => x.tri ?? [])) {
      const P = (off) => t.map(([a, x]) => { const c = sd < 0 ? s.c0 + x : s.c1 - x; return add(A.p(a, c, zT(c)), mul(n, off)); });
      const m = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2 / R.ca / 1e6;
      if (bt) b.shape({ name: 'Roof boarding (råspont)', role: ROLE.roofBoarding, poly: P(0), n, axis: R.F.along, t: bt, colour: '#e3c590', layer: 'roof' });
      b.shape({ name: `Roof covering: ${R.roof.covering.replace(/_/g, ' ')}`, role: ROLE.roofCovering, poly: P(bt), n, axis: R.F.along, t: R.build - bt, colour: cov.colour, layer: 'roof', kg: m * h.rules.structure.dead_loads.roof[R.roof.covering] * 100 });
      m2 += m;
    }
    const slope = Math.abs(cm - ce) / R.ca;
    // fascia on the plumb ends of the trusses/rafters (not in front of a dormer: it has its own)
    const zf = zT(ce) - 145;
    for (const p of pieces.filter((x) => x.ce === ce)) b.shape({ name: 'Fascia', role: ROLE.fascia, poly: [[p.u, ce, zf], [p.v, ce, zf], [p.v, ce, zf + 145], [p.u, ce, zf + 145]].map((q) => A.p(...q)), n: A.d(0, sd, 0), axis: R.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
    // the lines the water leaves the roof over, for the gutters and the roof safety (drainage.js, roofsafety.js)
    for (const p of pieces.filter((x) => x.ce === ce && !x.step)) out.eavesRuns.push({ sd, u: p.u, v: p.v, c: ce, z: zT(ce), depth: g.hT, tan: R.tan, build: R.build, reach: Math.abs(cm - ce), covering: R.roof.covering });
    out.area += m2; if (m2 > 0) out.slopes.push({ m2, up: slope, to: sd > 0 && !R.mono }); out.eaves += pieces.filter((x) => x.ce === ce).reduce((x, p) => x + p.v - p.u, 0) / 1000;
    for (const e of [0, 1]) if (!s.ends[e]) {
      out.barge += slope / 1000;
      if (bt && !s.hip) (out.vergeRuns ??= []).push({ a: e ? a1 : a0, dir: e ? 1 : -1, cm, ce, zT, bt, depth: g.hT, wall: sd < 0 ? s.c0 : s.c1, at: e ? s.a1 : s.a0, past: 0 });
    } else if (s.ends[e].existing) out.abutment = (out.abutment ?? 0) + slope / 1000;
  }
  if (s.lean) { out.abutment = (out.abutment ?? 0) + (a1 - a0) / 1000; return; }   // against the existing wall
  if (s.mono) {
    // the high edge: a fascia on the plumb ends of the top chords, a flashing over it and the top of the covering
    const zf = zT(cm) - 145, k = s.mono;
    b.shape({ name: 'Fascia', role: ROLE.fascia, poly: [[a0, cm, zf], [a1, cm, zf], [a1, cm, zf + 145], [a0, cm, zf + 145]].map((q) => A.p(...q)), n: A.d(0, k, 0), axis: R.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
    out.monoTop = (out.monoTop ?? 0) + (a1 - a0) / 1000;
    return;
  }
  out.ridge += (a1 - a0) / 1000;
  const past = (e) => Math.max(0, ...steps.filter((x) => x.e === e && Math.abs(x.c0 - cm) < 1).map((x) => x.w));
  ridgeCaps(h, R, { a0: a0 - past(0), a1: a1 + past(1), c: cm, z: zT(cm) }, bt);
}

/** Depth of the rafters or top chords of a strip. */
export const chordDepth = (R, s) => (R.tie ? (R.tieStrips?.get(s.id) ?? R).tieInfo.rafter.depth : R.ridgeBeam ? R.strip.get(s.id).rafter.depth : R.siteBuilt ? R.site.get(s.id).ht : R.hT);

/**
 * The loose-fill of a strip and what holds it at the eaves (rules house_roof.eaves): it runs out over the wall plates to
 * the wind barrier and up between the top chords to the ventilation gap; the wind deflector (vindavledare) between the
 * trusses folds down to the wind barrier. Adds its volume to out.looseFill and the geometry for the detail drawings
 * (output/details.js) to out.eavesDetail. @param {number} hi inside of the exterior walls from the outside of the framing
 * @param {{ H?: number, lift?: number, one?: number, trim?: boolean[], edges?: boolean }} [o] the underside of the loose-fill (default h.H) and the height of the rafters
 *   over it at the wall line (default R.lift) – over ceiling joists as ties (ceilingtie.js) the fill lies between them
 */
function eavesInsulation(h, R, s, hi, out, o = {}) {
  const { b, rules } = h, H = o.H ?? h.H, lift = o.lift ?? R.lift, C = R.HR.ceiling, E = R.HR.eaves, hT = chordDepth(R, s), cm = (s.c0 + s.c1) / 2, top = H + C.insulation_mm;
  // a mono-pitch roof: worked out with its low wall at c0 (mirrored back where it is at c1), one eaves only; so is a
  // piece of a hip roof on an L with eaves on one side (o.one: −1 eaves at c1, 1 at c0)
  const mono = s.mono ?? o.one ?? 0, mir = (c) => (mono < 0 ? s.c0 + s.c1 - c : c);
  const zI = (c) => underside(s, H, R.tan)(mir(c)) + lift + (hT - E.gap_mm) / R.ca;       // under the deflector
  const e0 = Math.min(s.mono ? s.c1 : cm, Math.max(s.c0, s.c0 + (top - zI(s.c0)) / R.tan)), e1 = s.c0 + s.c1 - e0, zE = Math.min(top, zI(s.c0));
  const sec = (mono ? [[s.c0, H], [s.c1, H], [s.c1, top], [e0, Math.min(top, zI(e0))], [s.c0, zE]] : [[s.c0, H], [s.c1, H], [s.c1, zE], [e1, Math.min(top, zI(e1))], [e0, Math.min(top, zI(e0))], [s.c0, zE]])
    .filter((p, k, arr) => k === 0 || Math.hypot(p[0] - arr[k - 1][0], p[1] - arr[k - 1][1]) > 1).map(([c, z]) => [mir(c), z]);
  const trim = (o.trim ?? (s.hip ? [true, true] : [false, false])).map((x) => (x ? e0 - s.c0 : 0));
  const solid = (name, poly, colour, x = {}) => b.shape({ name, role: x.role ?? ROLE.windDeflector, poly: poly.map(([c, z]) => R.A.p(s.a0 + trim[0], c, z)), n: R.F.along, axis: R.F.across, t: s.a1 - s.a0 - trim[0] - trim[1], colour, layer: 'insulation', ...x });
  // under a hip roof (o.trim) the ends of the section stay clear of the other pair of eaves; the volume by depth
  // over a part that another section fills already (o.edges) only the strips along the eaves: the ground is not filled twice
  const edge = [[s.c0, H], [e0, H], [e0, Math.min(top, zI(e0))], [s.c0, zE]], fill = o.edges ? (e0 - s.c0 > 1 ? [edge.map(([c, z]) => [mir(c), z]), ...(mono ? [] : [edge.map(([c, z]) => [s.c0 + s.c1 - c, z])])] : []) : [sec];
  for (const poly of fill) solid(`Loose-fill insulation ${C.insulation_mm}`, poly, '#f3d36b', { role: ROLE.looseFill, opacity: 0.25 });
  const area = sec.reduce((x, p, i) => { const q = sec[(i + 1) % sec.length]; return x + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
  if (!s.hip) out.looseFill = (out.looseFill ?? 0) + Math.abs(area) * (s.a1 - s.a0);
  else out.looseFill = hipFill(s, C.insulation_mm, (x) => zI(s.c0 + x) - H);
  // the deflector: a leg down to the wind barrier (the top plate, or the underside of the chord over a raised heel)
  // and the slope up to min_above_mm over the loose-fill, at most to the ridge
  const zF = H + lift, cT = Math.min((s.mono ? s.c1 : cm) - 100, e0 + E.min_above_mm / R.tan), leg = Math.max(0, zI(s.c0) - zF), t = 4;
  for (const m of mono ? [mir] : [(c) => c, (c) => s.c0 + s.c1 - c]) {
    const P = (list) => list.map(([c, z]) => [m(c), z]);
    solid('Wind deflector (vindavledare)', P([[s.c0, zI(s.c0)], [cT, zI(cT)], [cT, zI(cT) + t], [s.c0, zI(s.c0) + t]]), '#8fa3b8');
    if (leg > 1) solid('Wind deflector (vindavledare), folded down', P([[s.c0 - t, zF], [s.c0, zF], [s.c0, zI(s.c0) + t], [s.c0 - t, zI(s.c0) + t]]), '#8fa3b8');
  }
  const F = rules.framing.roof, sp = R.siteBuilt ? F.site_truss_spacing_mm : F.truss_spacing_mm, len = leg + (cT - s.c0) / R.ca;
  const rows = Math.ceil(len / E.deflector.length_mm), bays = Math.ceil((s.a1 - s.a0) / sp), across = Math.max(1, Math.floor(E.deflector.width_mm / sp));
  b.quantity(E.deflector.id, (mono ? 1 : 2) * rows * Math.ceil(bays / across), `${s.mono ? 'the low eaves' : mono ? 'one eaves' : 'both eaves'}, roof strip ${s.id + 1}: ${bays} bays, ${Math.round(len)} mm long from the wind barrier to ${E.min_above_mm} mm over the loose-fill`);
  out.eavesDetail ??= { along: R.F.along, across: R.F.across, a0: s.a0, a1: s.a1, c0: s.c0, open: !s.ends[0] && !s.hip, H, hi, ins: C.insulation_mm, lift, heel: R.coldTie ? lift : R.heel, tan: R.tan, ca: R.ca, hT, ov: R.ov, gap: E.gap_mm, above: E.min_above_mm, atWall: Math.round(zE - H), sp, tie: !!R.tie };
}

/**
 * The loose-fill and the wind deflectors of a roof with wings (hipl.js): the main roof along its eaves, with no eaves
 * where it opens into a wing; its hip ends; each wing along its sides from the main roof out, and its hip end.
 */
function lInsulation(h, R, s, hi, out) {
  const L = s.hipL, T = turnR(h, R);
  const cut = [s.a0, ...L.wings.flatMap(({ wing: w }) => [w.a0, w.a1]), s.a1].sort((p, q) => p - q).filter((a, i, l) => i === 0 || a - l[i - 1] > 1);
  cut.slice(1).forEach((a1, i) => {
    const a0 = cut[i], open = L.wings.filter(({ wing: w }) => a0 >= w.a0 - 1 && a1 <= w.a1 + 1).map((x) => x.k);
    if (open.length > 1) return;     // wings on both sides: no eaves there
    eavesInsulation(h, R, { ...s, a0, a1 }, hi, out, { ...(open.length ? { one: open[0] > 0 ? 1 : -1 } : {}), trim: open.length ? [true, true] : [!L.gable && a0 === s.a0, !L.gable && a1 === s.a1] });   // under the wing: its eaves wedge at both sides
  });
  // the ends of the main roof and the outer ends of the wings: eaves under a hip roof, gables under a gable roof
  if (!L.gable) eavesInsulation(h, T, { ...s, a0: s.c0, a1: s.c1, c0: s.a0, c1: s.a1 }, hi, out, { trim: [true, true], edges: true });
  for (const { wing: w, strip: W, k } of L.wings) {
    eavesInsulation(h, T, W, hi, out, { trim: L.gable ? [false, false] : W.hip.junction === 0 ? [false, true] : [true, false] });
    const end = { ...W, a0: W.c0, a1: W.c1, c0: k > 0 ? s.c1 : w.c0, c1: k > 0 ? w.c1 : s.c0 };
    if (!L.gable) eavesInsulation(h, R, end, hi, out, { one: k > 0 ? -1 : 1, trim: [true, true], edges: true });
  }
  const D = out.eavesDetail, zI = (x) => x * R.tan + D.lift + (D.hT - D.gap) / R.ca;
  out.looseFill = lFill(h, R, R.HR.ceiling.insulation_mm, zI);
}

/** The insulation between the rafters of a sloping ceiling (thickness th), over the wall plates up to the ridge; left out beside a dormer. */
function slopeInsulation(h, R, th, hi, out) {
  const { b, H } = h;
  for (const s of h.strips) {
    const zU = (c) => underside(s, H, R.tan)(c) + R.lift, cm = (s.c0 + s.c1) / 2;
    if (s.mono) { monoSlope(h, R, s, th, hi, zU, out); continue; }
    for (const side of [-1, 1]) {
      const m = (c) => (side > 0 ? s.c0 + s.c1 - c : c), gone = (R.dormerOut ?? []).filter((d) => d.sd === side && d.a0 >= s.a0 && d.a1 <= s.a1).sort((x, y) => x.a0 - y.a0);
      let from = s.a0;
      for (const d of [...gone, { a0: s.a1, a1: s.a1 }]) {
        const wool = (poly) => b.shape({ name: `Insulation ${th} between the rafters`, role: ROLE.insulation, poly: poly.map(([c, z]) => R.A.p(from, m(c), z)), n: R.F.along, axis: R.F.across, t: d.a0 - from, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
        if (d.a0 - from > 1) {
          wool([[s.c0, zU(s.c0)], [cm, zU(cm)], [cm, zU(cm) + th / R.ca], [s.c0, zU(s.c0) + th / R.ca]]);
          if (R.ridgeBeam) { const c = s.c0 + Math.max(0, H - zU(s.c0)) / R.tan; if (c < s.c0 + hi - 1) wool([[c, H], [s.c0 + hi, H], [s.c0 + hi, zU(s.c0 + hi)], ...(zU(c) > H + 1 ? [[c, zU(c)]] : [])]); }     // the wedge between the wall plate and the rafters
        }
        // (below a set-back dormer: from the wall plate up to its front wall, the rafters there are the roof too)
        if (d.x0) { const c1 = s.c0 + d.x0; b.shape({ name: `Insulation ${th} between the rafters`, role: ROLE.insulation, poly: [[s.c0, zU(s.c0)], [c1, zU(c1)], [c1, zU(c1) + th / R.ca], [s.c0, zU(s.c0) + th / R.ca]].map(([c, z]) => R.A.p(d.a0, m(c), z)), n: R.F.along, axis: R.F.across, t: d.a1 - d.a0, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 }); }
        from = Math.max(from, d.a1);
      }
    }
    out.eavesDetail ??= { sloping: th, along: R.F.along, across: R.F.across, a0: s.a0, a1: s.a1, c0: s.c0, open: !s.ends[0], H, hi, lift: R.lift, tan: R.tan, ca: R.ca, hT: chordDepth(R, s), ov: R.ov, gap: 50, tie: !!R.tie, notch: R.notch ? seatOf(R, R.notch.t) : null };
  }
}

/** The insulation between the rafters of a mono-pitch roof: one slope from the low wall to the knee wall, the wedge over the low wall plate. */
function monoSlope(h, R, s, th, hi, zU, out) {
  const { b, H } = h, k = s.mono, cl = k > 0 ? s.c0 : s.c1, ch = k > 0 ? s.c1 : s.c0;
  const wool = (poly) => b.shape({ name: `Insulation ${th} between the rafters`, role: ROLE.insulation, poly: poly.map(([c, z]) => R.A.p(s.a0, c, z)), n: R.F.along, axis: R.F.across, t: s.a1 - s.a0, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
  wool([[cl, zU(cl)], [ch, zU(ch)], [ch, zU(ch) + th / R.ca], [cl, zU(cl) + th / R.ca]]);
  const c = cl + (k * Math.max(0, H - zU(cl))) / R.tan, ci = cl + k * hi;
  if ((ci - c) * k > 1) wool([[c, H], [ci, H], [ci, zU(ci)], ...(zU(c) > H + 1 ? [[c, zU(c)]] : [])]);     // the wedge between the wall plate and the rafters
  // the eaves detail (output/details.js) draws the eaves at c0 looking along +across: low at c1, the same seen from
  // the other side (across reversed, the line of the low wall as -c1)
  out.eavesDetail ??= { sloping: th, along: R.F.along, across: k > 0 ? R.F.across : R.F.across.map((x) => -x), a0: s.a0, a1: s.a1, c0: k > 0 ? s.c0 : -s.c1, open: !s.ends[0], H, hi, lift: R.lift, tan: R.tan, ca: R.ca, hT: chordDepth(R, s), ov: R.ov, gap: 50, tie: false, notch: R.notch ? seatOf(R, R.notch.t) : null };
}

/** Ceiling under the trusses (cold attic) or a sloping ceiling between the rafters. */
export function ceiling(h, R, out) {
  const { b, H, project, rules } = h;
  if (!project.heated) return;
  const C = R.HR.ceiling, ext = h.walls.filter((w) => w.exterior);
  const hi = Math.max(0, ...ext.flatMap((w) => w.layers.map((l) => l.q)));
  const perim = ext.reduce((x, w) => x + w.len, 0);
  const inside = (h.area - perim * hi + 4 * hi * hi) / 1e6;       // inside of the exterior walls (orthogonal plan)
  const vault = R.ridgeBeam || (R.tie && !R.coldTie);
  // an insulated storage attic is the strip of the hatch, or all of them (roofplan.js warmStrip); the others keep a cold attic
  const cold = R.coldTie && R.warm ? h.strips.filter((s) => !stripRoof(R, s).warm) : h.strips;
  if (R.coldTie && R.warm) {
    for (const s of h.strips) if (stripRoof(R, s).warm) warmAttic(ofStrip(h, s), stripRoof(R, s), out);
    warmSteps(h, out);
    if (cold.length) out.warm.cold = Math.max(0, inside - out.warm.room); else out.warm.room = inside;
  }
  if (R.coldTie && cold.length) {
    // the loose-fill lies between the ceiling joists on the top plates, out over the wall plates (the joists and heel
    // blocks lift the rafters by joist depth + foot over it)
    const d = R.tieInfo.fl.depth;
    for (const s of cold) eavesInsulation(h, R, s, hi, out, { H: H - d, lift: d + R.lift });
    coldCeiling({ ...h, strips: cold }, R, out, out.warm?.cold ?? inside);
  }
  else if (R.coldTie) { /* all of it insulated */ }
  else if (!vault) {
    for (const s of h.strips) {
      const a0 = s.a0 + (s.ends[0] ? 0 : hi), a1 = s.a1 - (s.ends[1] ? 0 : hi), c0 = s.c0 + hi, c1 = s.c1 - hi;
      flatCeiling(b, R, [a0, a1, c0, c1], H - 28 - 13, out.hatch);
      for (const { wing: w } of s.hipL?.wings ?? []) flatCeiling(b, R, [w.a0 + hi, w.a1 - hi, w.side > 0 ? w.c0 : w.c0 + hi, w.side > 0 ? w.c1 - hi : w.c1], H - 28 - 13, out.hatch);
      if (s.hipL) lInsulation(h, R, s, hi, out);
      else { eavesInsulation(h, R, s, hi, out); if (s.hip) { const T = turned(h, R); eavesInsulation(h, T.R, T.s, hi, out, { edges: true }); } }
    }
    const under = out.loft && !out.loft.warm ? out.loft.floor * (C.insulation_mm - out.loft.insulation) / 1000 : 0;   // under a storage floor it stops at the floor
    b.quantity('loose_fill_wool', out.looseFill / 1e9 - under, `ceiling ${inside.toFixed(1)} m² × ${C.insulation_mm} mm and over the wall plates, thinner under the roof at the eaves (cold attic)${out.loft ? `, ${Math.round(out.loft.insulation)} mm under the loft floor` : ''}`);
    // a raised heel: the depth of the insulation over the inside face of the eaves wall (50 mm under the top chords)
    // every truss roof (a lesson of the bungalow): how deep the insulation is over the eaves walls, and the heel that
    // would give the full depth there (practice: the thin strip at the eaves is a cold, damp corner)
    const between = (Math.min(...h.strips.map((st) => chordDepth(R, st))) - R.HR.eaves.gap_mm) / R.ca;   // between the top chords, up to the ventilation gap
    const at = (lift) => Math.round(Math.max(0, Math.min(C.insulation_mm, hi * R.tan + lift + between)));
    const full = Math.max(rules.structure.site_truss.heel.min_mm, Math.ceil((C.insulation_mm - between - hi * R.tan) / 10) * 10);
    // the strip inside the eaves walls where the loose-fill is thinner than full depth: an element of its own (physics.js)
    const wS = Math.max(0, (C.insulation_mm - between - R.lift) / R.tan - hi), lE = h.strips[0]?.hipL ? lEaves(h, R).reduce((x, [p, q]) => x + Math.hypot(q[0] - p[0], q[1] - p[1]), 0) - (h.strips[0].hipL.gable ? 0 : 4 * wS) : h.strips.reduce((x, st) => x + 2 * (st.a1 - st.a0) + (st.hip ? 2 * (st.c1 - st.c0) - 4 * wS : 0), 0);
    if (wS > 0) out.eavesStrip = { A: (lE * wS) / 1e6, d0: at(R.lift), w: Math.round(wS) };
    if (R.heel > 0) b.infoLine('Insulation at the eaves', `${at(R.lift)} mm of ${C.insulation_mm} mm over the inside face of the eaves walls with the raised heel of ${R.heel} mm (${at(0)} mm without it); full depth ${Math.round(Math.max(0, (C.insulation_mm - between - R.lift) / R.tan))} mm in from the outside of the framing`);
    else {
      b.infoLine('Insulation at the eaves', `${at(0)} mm of ${C.insulation_mm} mm over the inside face of the eaves walls (an ordinary heel); full depth ${Math.round(Math.max(0, (C.insulation_mm - between) / R.tan))} mm in from the outside of the framing`);
      if (at(0) < C.insulation_mm) b.message('info', `Roof: over the eaves walls the loose-fill is ${at(0)} of ${C.insulation_mm} mm deep; a raised heel of about ${full} mm (Roof → Raised heel; factory trusses are ordered with it) gives the full depth there – a warmer, drier eaves corner (practice).`, 'roof.eavesInsulation');
    }
  } else {
    // vaulted: insulation between the rafters, a 50 mm ventilated gap under the boarding
    const depth = Math.min(...h.strips.map((s) => chordDepth(R, s))) - 50;
    const th = b.cat.batts().filter((t) => t >= 70).find((t) => t <= depth);
    if (th) slopeInsulation(h, R, th, hi, out);
    // a dormer: its ceiling under the dormer rafters replaces the sloping ceiling over its opening
    const dorm = (R.dormerOut ?? []).reduce((x, d) => x + d.ceiling - d.removed, 0);
    const slopeIn = inside / R.ca + dorm;
    if (th) b.quantity(`mineral_wool_${th}`, slopeIn * 0.92, `between the rafters (${th} mm, 50 mm ventilated gap under the boarding)${dorm ? ', the dormer rafters included' : ''}`);
    out.vaulted = slopeIn;
    out.gable += (R.dormerOut ?? []).reduce((x, d) => x + d.cheek, 0);     // the cheeks of the dormers: walls above the roof
  }
  // under collar ties a flat strip replaces the top of the sloping ceiling (the insulation stays between the rafters)
  const flat = [...(R.tieStrips?.values() ?? [R])].reduce((x, { collar: C }) => x + (C?.flat ? (C.flat.width * C.flat.length) / 1e6 : 0), 0), dormer = vault ? (R.dormerOut ?? []).reduce((x, d) => x + d.ceiling - d.removed, 0) : 0;
  const m2 = vault ? (inside - flat) / R.ca + flat + dormer : inside;
  b.quantity('gypsum_13', m2, 'ceiling');
  // under an insulated storage attic the room ceiling is inside the envelope: its vapour barrier is in the slope
  // (warmattic.js), joined to that of the walls at the eaves
  const pe = R.warm ? out.warm.cold ?? 0 : m2;
  if (pe) b.quantity('vapour_barrier_pe', pe, 'ceiling, lapped onto the vapour barrier of the walls');
  b.quantity('vapour_barrier_tape', pe / 2.5 + perim / 1000, R.warm ? 'the joint of the walls to the sloping ceiling of the storage attic' : 'ceiling laps and the joint to the walls');
  b.quantity('batten_28x70', m2 / (C.batten_spacing_mm / 1000), `ceiling battens (glespanel) c/c ${C.batten_spacing_mm}`);
  b.infoLine('Ceiling', `${m2.toFixed(1)} m² ${R.warm && pe ? `under the ceiling joists, plasterboard on battens: ${out.warm.room.toFixed(1)} m² under the insulated storage attic (no insulation), ${pe.toFixed(1)} m² beside it under a cold attic (${C.insulation_mm} mm loose-fill)` : R.warm ? 'under the ceiling joists, plasterboard on battens, no insulation (the storage attic above is inside the envelope)' : vault ? `sloping, insulated between the rafters${flat ? `, flat under the collar ties (${flat.toFixed(1)} m²)` : ''}` : `under the ${R.coldTie ? 'ceiling joists' : 'trusses'}, ${C.insulation_mm} mm loose-fill (cold attic, ventilated at the eaves)`}`);
  out.ceiling = m2;
}

/** Where the counter battens c/c 600 lie under trusses further apart: the tile battens 25 × 38 span 600, not 1200. */
export const counterBattens = (h) => ((h.project.building.roof.structure ?? 'trusses') === 'trusses' && h.rules.framing.roof.truss_spacing_mm > 600 ? ': over each truss and one between every two, nailed in the råspont' : ': over each rafter or truss');

/** Covering, underlay, battens, ridge, fascia and ventilation by quantity. */
export function roofQuantities(h, R, out) {
  const { b } = h, m2 = out.area, cov = R.cov, c = R.roof.covering, t = m2.toFixed(1), ridges = out.hips ? 'ridge and hips' : 'ridges';
  if (cov.boarding) b.quantity('roof_boarding_23', m2, `roof ${t} m²`);
  const U = underlay(h.rules.framing.underlay, out.slopes);
  b.item('roof_underlay', U.rolls, `${t} m² roof: ${Math.round(U.metres)} m of strips parallel to the eaves, 10 cm overlap, over the ridge`);
  if (cov.counter_batten) b.quantity('counter_batten_25', m2 / 0.6, `along the slope, c/c 600${counterBattens(h)}`);
  if (cov.batten) b.quantity('tile_batten_38', m2 / (cov.batten_spacing_mm / 1000), `c/c ${cov.batten_spacing_mm}`);
  if (c === 'concrete_tiles') { b.quantity('concrete_tile', m2, `roof ${t} m²`); if (out.ridge) b.quantity('ridge_tile', out.ridge, ridges); }
  if (c === 'sheet_metal') { b.quantity('roof_sheet', m2, `roof ${t} m²`); if (out.ridge) b.quantity('ridge_cap', out.ridge, ridges); }
  if (out.valleys) b.quantity('valley_flashing', out.valleys, 'in the valleys, on a valley board in the boarding (ränndal), laps of 150 mm');
  if (c !== 'shingles') b.quantity('verge_flashing', out.barge, 'along the verges, over the edge of the covering and the barge board');
  if (out.monoTop) b.quantity('mono_top_flashing', out.monoTop, 'the high edge of the mono-pitch roof, over the fascia and the top of the covering');
  if (c === 'shingles') {
    b.item('shingles', Math.ceil((m2 * 1.1) / 2), `${t} m² + 10 % cutting waste, starter row and ridge`);
    b.item('roofing_nails', Math.max(1, Math.ceil(m2 / 15)), 'about 4 nails per shingle strip + underlay');
    b.item('drip_edge', Math.ceil((out.eaves + out.barge) / 1.9), `eaves and verges (${(out.eaves + out.barge).toFixed(1)} m)`);
  }
  b.quantity('fascia_board', out.eaves + out.barge + (out.monoTop ?? 0), out.monoTop ? 'fascia along the low eaves and the high edge, barge boards on the gables' : out.hips ? 'fascia along the eaves on four sides' : 'fascia along the eaves, barge boards on the gables');
  if (out.abutment) b.quantity('abutment_flashing', out.abutment, 'where the roof meets the existing wall (vägganslutning), under the existing cladding');
  // a lean-to roof: no outlet at its top against the existing wall; out through grilles high in the gable triangles
  const lean = h.strips[0]?.lean;
  if (h.project.heated && lean) b.quantity('gable_vent', 2 * Math.max(2, Math.ceil(((h.strips[0].a1 - h.strips[0].a0) / 1000) * 0.5)), 'the outlet of the cold attic of the lean-to roof: high in both gable triangles at the existing wall, a free area about that of the eaves inlet (practice)');
  if (h.project.heated) b.quantity('eaves_vent', out.eaves + (out.monoTop ?? 0), lean ? 'the inlet of the cold attic along the low eaves of the lean-to roof' : out.monoTop && !R.ridgeBeam ? 'ventilation of the cold attic along the low eaves and under the high edge' : out.monoTop ? 'ventilation of the gap over the insulated slope, in at the low eaves and out under the high edge' : R.ridgeBeam || (R.tie && !R.coldTie) || R.warm ? 'ventilation of the gap over the insulated slope, along both eaves' : out.hips ? 'ventilation of the cold attic along the eaves on four sides' : 'ventilation of the cold attic along both eaves');
  b.infoLine('Roof', `${R.roof.covering.replace(/_/g, ' ')} ${R.pitch}°, ${t} m², ${R.coldTie ? 'rafters with the ceiling joists as tie' : R.attic ? 'attic trusses' : R.tie ? 'rafters with the floor as tie' : R.ridgeBeam ? (out.monoTop ? `rafters${R.purlins ? ` on ${R.purlins === 1 ? 'a purlin' : R.purlins === 3 ? 'three purlins' : 'two purlins'}` : ''} and a knee wall (mono-pitch roof)` : `rafters on a glulam ridge beam${R.purlins ? ` and ${R.purlins === 1 ? 'a purlin' : 'two purlins'} per side` : ''}`) : R.siteBuilt ? 'site-built trusses' : out.hips ? 'hip roof on trusses' : 'trusses'}; ridge ${Math.round(out.ridgeHeight)} mm above the floor`);
}
