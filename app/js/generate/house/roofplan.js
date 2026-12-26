// Roof plan of a house: the outline split into strips along the ridge, each strip its own gable roof (docs/plan.md
// §7.6). Coordinates in the strip frame: a along the ridge, c across it (for ridge 'y' the plan is transposed).
// A strip ends either on an exterior gable (overhang) or against the strip next to it: there the higher roof shows a
// part of its gable above the lower one. A plan whose cross-section across the ridge is not one piece (a U or a
// courtyard) needs valleys or hips: not generated yet, reported.

const EPS = 1;

/** Plan point ↔ strip frame. @param {'x'|'y'} ridge */
export function frameOf(ridge) {
  return ridge === 'y'
    ? { ac: (p) => [p[1], p[0]], xy: (a, c) => [c, a], p3: (a, c, z) => [c, a, z], along: [0, 1, 0], across: [1, 0, 0] }
    : { ac: (p) => [p[0], p[1]], xy: (a, c) => [a, c], p3: (a, c, z) => [a, c, z], along: [1, 0, 0], across: [0, 1, 0] };
}

/**
 * Strips of the outline along the ridge.
 * @param {number[][]} outline exterior wall line (outside of the framing), orthogonal
 * @param {'x'|'y'} ridge
 * @returns {{ strips: { id: number, a0: number, a1: number, c0: number, c1: number, ends: any[] }[], error: string|null }}
 *   ends[0|1]: null for an exterior gable, else { strip, c0, c1, wider } – the neighbour, the part of the end they share and
 *   whether the neighbour has a wall of its own beside it
 */
export function roofStrips(outline, ridge = 'x') {
  const F = frameOf(ridge), P = outline.map(F.ac), n = P.length;
  const as = [...new Set(P.map((p) => Math.round(p[0])))].sort((x, y) => x - y);
  const raw = [];
  for (let i = 0; i + 1 < as.length; i++) {
    const am = (as[i] + as[i + 1]) / 2, cs = [];
    for (let k = 0; k < n; k++) {
      const p = P[k], q = P[(k + 1) % n];
      if (Math.abs(p[1] - q[1]) < EPS && Math.min(p[0], q[0]) < am && Math.max(p[0], q[0]) > am) cs.push(p[1]);
    }
    cs.sort((x, y) => x - y);
    if (cs.length !== 2) return { strips: [], error: `the plan is ${cs.length / 2} pieces wide across the ridge at ${ridge === 'x' ? 'x' : 'y'} = ${Math.round(am)} mm (a valley or hip roof is needed)` };
    raw.push({ a0: as[i], a1: as[i + 1], c0: cs[0], c1: cs[1] });
  }
  // merge neighbouring pieces with the same cross-section
  const strips = [];
  for (const r of raw) {
    const last = strips[strips.length - 1];
    if (last && Math.abs(last.a1 - r.a0) < EPS && Math.abs(last.c0 - r.c0) < EPS && Math.abs(last.c1 - r.c1) < EPS) last.a1 = r.a1;
    else strips.push({ id: strips.length, ...r, ends: [null, null] });
  }
  for (const s of strips) for (const t of strips) {
    if (s === t) continue;
    const c0 = Math.max(s.c0, t.c0), c1 = Math.min(s.c1, t.c1);
    if (c1 - c0 < EPS) continue;
    const wider = c0 - t.c0 > 100 || t.c1 - c1 > 100;
    if (Math.abs(s.a1 - t.a0) < EPS) s.ends[1] = { strip: t.id, c0, c1, wider };
    if (Math.abs(s.a0 - t.a1) < EPS) s.ends[0] = { strip: t.id, c0, c1, wider };
  }
  return { strips, error: null };
}

/**
 * The roof strip a storage loft stands in: where the project puts the hatch, else the widest strip with a hall under it
 * (the ladder folds down there), else the widest. @param {any} h storey context
 */
export function loftStrip(h) {
  if (h.strips.length === 1) return h.strips[0];
  const F = frameOf(h.project.building.roof.ridge ?? 'x'), cfg = h.project.building.roof.loft, wide = [...h.strips].sort((p, q) => q.c1 - q.c0 - (p.c1 - p.c0));
  if (Array.isArray(cfg?.hatch)) { const [a] = F.ac(cfg.hatch); return h.strips.find((s) => a >= s.a0 && a <= s.a1) ?? wide[0]; }
  const halls = ((h.rooms?.length ? h.rooms : h.project.building.rooms) ?? []).filter((r) => r.type === 'hall' && r.poly?.length > 2).map((r) => r.poly.map((p) => F.ac(p)[0]));
  return wide.find((s) => halls.some((as) => Math.min(s.a1, Math.max(...as)) - Math.max(s.a0, Math.min(...as)) > 1000)) ?? wide[0];
}

/** Does the insulated storage attic (roof.loft.kind 'warm') take in strip s: that of the hatch, or every one (roof.loft.allStrips)? */
export const warmStrip = (h, s) => !!h.project.building.roof.loft?.allStrips || loftStrip({ ...h, strips: h.allStrips ?? h.strips }).id === s.id;

/** The context of one roof strip of a plan with several: only that strip, over its own rectangle; loftHere: the hatch of a storage loft is in it, warmHere: an insulated one stands in it; allStrips: those of the whole plan. */
export function ofStrip(h, s) {
  const F = frameOf(h.project.building.roof.ridge ?? 'x');
  return { ...h, strips: [s], loftHere: loftStrip(h).id === s.id, warmHere: warmStrip(h, s), allStrips: h.allStrips ?? h.strips, outline: [[s.a0, s.c0], [s.a1, s.c0], [s.a1, s.c1], [s.a0, s.c1]].map(([a, c]) => F.xy(a, c)) };
}

/** The roof as one strip sees it: under a tie roof over several strips each has its own rafters, plates and collars (roof.js prepareRoof). */
export const stripRoof = (R, s) => (R.tieStrips?.has(s.id) ? { ...R, ...R.tieStrips.get(s.id) } : R);

/**
 * At a step the last joist and rafter of a tie roof stand this far (mm) from it: 65 clear of the cladding of the wall
 * that the strip next to it has there (the joist tails and rafters run past it over the eaves), 55 clear of the edge
 * joist on a wall of its own – together room for a stud 120 deep between the end rafters of the two (stepgable.js).
 */
export const CLEAR = { wall: 55, open: 65 };

/** The place of the last joist of a tie roof at end e of strip s (mm from the end). */
export const endClear = (s, e) => { const x = s.ends[e]; return x?.strip == null ? 45 : (x.c0 - s.c0 > 100 || s.c1 - x.c1 > 100) && !x.wider ? CLEAR.wall : CLEAR.open; };

/** Underside of the top chords/rafters of a strip: through the outside top edge of the eaves walls (a mono-pitch strip: of its low wall). */
export const underside = (s, H, tan) => (c) => H + (s.mono ? (s.mono > 0 ? c - s.c0 : s.c1 - c) : (s.c1 - s.c0) / 2 - Math.abs(c - (s.c0 + s.c1) / 2)) * tan;

/**
 * The underside of the roof structure over a wall at a plan point, above the floor of the wall (Infinity outside the
 * roof): the eaves come down over the walls. `u` is plain data on the wall (`w.roofUnder`): the roof strips, or the
 * sloping plane of a dormer roof that rises from the line c in the direction dir across the ridge.
 * @param {import('../../types').RoofUnder} u @param {number} x @param {number} y
 */
export function roofUnderAt(u, x, y) {
  const [a, c] = frameOf(u.ridge).ac([x, y]);
  if (u.plane) return u.plane.z + (c - u.plane.c) * u.plane.dir * u.plane.tan;
  let z = Infinity;
  for (const s of u.strips) {
    // a little past the eaves too: a batten that reaches beyond the end of the top chord stops under that end
    if (a < s.a0 - u.ovG - 1 || a > s.a1 + u.ovG + 1 || c < s.c0 - u.ov - 100 || c > s.c1 + u.ov + 100) continue;
    z = Math.min(z, underside(s, u.H, u.tan)(Math.min(s.c1 + u.ov, Math.max(s.c0 - u.ov, c))));
  }
  return z;
}

/**
 * Load width on an exterior wall from the roof: an eaves wall carries half the span of its strip (trusses or
 * rafters on a structural ridge: a quarter) plus the overhang; a gable wall half a truss or rafter spacing plus the
 * overhang. @param {any} w resolved wall @param {any[]} strips @param {any} roof project roof @param {any} R rules.framing.roof
 */
export function tributary(w, strips, roof, R) {
  const F = frameOf(roof.ridge ?? 'x'), A = F.ac(w.a), B = F.ac(w.b);
  const eaves = Math.abs(A[1] - B[1]) < EPS;
  const ridgeBeam = roof.structure === 'ridge_beam';
  const lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]);
  // trusses on an interior support (mellanstöd, strip.mid): a two-span continuous beam under a uniform load, the
  // moment over the support M = q (L1³ + L2³) / 8 (L1 + L2); the support carries (L1 + L2)/2 + M/L1 + M/L2, the eaves
  // L/2 − M/L of its side
  const moment = (s) => { const L1 = s.mid - s.c0, L2 = s.c1 - s.mid; return { L1, L2, M: (L1 ** 3 + L2 ** 3) / (8 * (L1 + L2)) }; };
  if (!w.exterior) {
    if (!eaves || ridgeBeam) return 0;              // posts of a ridge beam are point loads (roof.js)
    const s = strips.find((x) => x.mid != null && Math.abs(x.mid - A[1]) < EPS && x.a0 < hi - EPS && x.a1 > lo + EPS);
    if (!s) return 0;
    const { L1, L2, M } = moment(s);
    return (L1 + L2) / 2 + M / L1 + M / L2;
  }
  if (strips[0]?.hipL) return lTributary(strips[0], A, B, eaves) + roof.overhang;
  if (!eaves && strips[0]?.hip) return strips[0].hip.g / 2 + roof.overhang;       // the jack trusses of a hip roof
  if (!eaves) return (ridgeBeam || ['rafter_tie', 'attic_truss'].includes(roof.structure) ? R.rafter_spacing_mm : trussSpacing(R, roof)) / 2 + roof.overhang;
  const on = strips.filter((s) => s.a0 < hi - EPS && s.a1 > lo + EPS && (Math.abs(s.c0 - A[1]) < EPS || Math.abs(s.c1 - A[1]) < EPS));
  const width = (s) => {
    // a ridge beam: a quarter of the span; with purlins the eaves reaction of the rafter of that side (s.eavesShare
    // [c0 side, c1 side], roof.js)
    if (s.mid == null || ridgeBeam) return (ridgeBeam ? s.eavesShare?.[Math.abs(s.c0 - A[1]) < EPS ? 0 : 1] ?? (s.c1 - s.c0) / 4 : (s.c1 - s.c0) / 2);
    const { L1, L2, M } = moment(s), L = Math.abs(s.c0 - A[1]) < EPS ? L1 : L2;
    return L / 2 - M / L;
  };
  return Math.max(0, ...on.map(width)) + roof.overhang;
}

/**
 * The load width on a wall of a plan with wings under a hip roof (hipl.js), without the overhang: half the span of the roof part
 * whose eaves it is, half the setback of the girder on a hip end; a wall that is both (the outer wall in line from the
 * main roof into the wing) the larger. A, B: the ends of the wall in the main frame.
 */
function lTributary(M, A, B, eaves) {
  const lo = Math.min(A[eaves ? 0 : 1], B[eaves ? 0 : 1]), hi = Math.max(A[eaves ? 0 : 1], B[eaves ? 0 : 1]), x = eaves ? A[1] : A[0];
  const over = (p, q) => p < hi - EPS && q > lo + EPS, D = M.c1 - M.c0, out = [0];
  if (eaves) {
    if ((Math.abs(x - M.c0) < EPS || Math.abs(x - M.c1) < EPS) && over(M.a0, M.a1)) out.push(D / 2);
    for (const { wing: w, k, strip } of M.hipL.wings) if (Math.abs(x - (k > 0 ? w.c1 : w.c0)) < EPS && over(w.a0, w.a1)) out.push(strip.hip.g / 2);
  } else {
    if ((Math.abs(x - M.a0) < EPS || Math.abs(x - M.a1) < EPS) && over(M.c0, M.c1)) out.push(M.hip.g / 2);
    for (const { wing: w } of M.hipL.wings) if ((Math.abs(x - w.a0) < EPS || Math.abs(x - w.a1) < EPS) && over(w.c0, w.c1)) out.push((w.a1 - w.a0) / 2);
  }
  return Math.max(...out);
}

/** The spacing of the trusses: factory trusses c/c 1200, site-built c/c 600 (rules/framing.yaml roof). @param {any} R rules.framing.roof @param {any} roof */
export const trussSpacing = (R, roof) => (roof.structure === 'site_truss' ? R.site_truss_spacing_mm : R.truss_spacing_mm);
