// A hip roof over a plan with wings (*valmat tak på vinkelhus*): an L, a T, a U or a cross. The part along the ridge
// direction is the main roof, a whole hip roof of its own; every wing across it is no wider and has a hip at its far end.
// Where a wing meets the main roof its first truss is a girder in line with the wall of the main roof: it carries the
// ends of the main trusses over the opening into the wing. Over the main roof the wing's roof goes on as a valley set:
// lay-on trusses (*påstolar*) on the top chords of the main trusses, smaller and smaller towards the ridge, the valleys
// flashed (*ränndalsplåt*). The surface – faces, ridges, hips, valleys – from roofsurface.js. A proposal: the truss maker
// designs the set and may divide it otherwise. The same set under a gable roof (`roof.lRoof: 'valley'`, *vinkelhus med
// sadeltak*): no hips, a gable truss at the ends of the main roof and at the outer end of each wing, the valleys as above.
import { ROLE } from '../../core/roles.js';
import { norm, add, mul, cross } from '../../core/geometry.js';
import { underside } from './roofplan.js';
import { hipTrusses, hipPositions, turnR } from './hiproof.js';
import { trussShapes } from './trussshape.js';
import { ORDER_END, closeMessage } from './trusstexts.js';
import { valleyMessage } from './valley.js';
import { ridgeCaps } from './ridgecaps.js';
import { roofSurface, area } from './roofsurface.js';

/** The user asked for crossing gable roofs with valleys. @param {any} roof */
export const asksValley = (roof) => roof.shape === 'gable' && roof.lRoof === 'valley';

/**
 * A plan with wings under a hip roof: the strips of the plan (roofplan.js) give the main roof (the cross-section all of
 * them share, along the ridge) and the wings, a strip that is wider on one side or on both. h.strips becomes the main
 * roof alone, with the wings in s.hipL.wings (each in the main frame, and as a strip of its own in the turned frame: a
 * along the wing, its end at the main roof not a hip). Two wings side by side (a stepped wing) are not taken.
 */
export function markHipL(h) {
  const roof = h.project.building.roof, gable = asksValley(roof), S = h.strips;
  if ((roof.shape !== 'hip' && !gable) || S.length < 2 || S.some((x) => x.mono)) return;
  const narrow = S.reduce((p, q) => (q.c1 - q.c0 < p.c1 - p.c0 ? q : p)), g0 = h.rules.framing.house_roof.hip.setback_mm;
  if (S.some((x) => x.c0 > narrow.c0 + 1 || x.c1 < narrow.c1 - 1)) return;
  const at = S.flatMap((x, i) => [1, -1].filter((k) => (k > 0 ? x.c1 - narrow.c1 : narrow.c0 - x.c0) > 1).map((k) => ({ i, k, x })));
  if (at.some((p) => at.some((q) => q.k === p.k && q.i === p.i + 1))) return;
  const M = { id: 0, a0: Math.min(...S.map((x) => x.a0)), a1: Math.max(...S.map((x) => x.a1)), c0: narrow.c0, c1: narrow.c1, ends: [null, null] }, D = M.c1 - M.c0;
  // a gable roof: the hip set with no hips (g 0), a gable truss at each end of the main roof
  M.hip = gable ? { g: 0, ends: [false, false], gables: [true, true], quiet: true } : { g: Math.min(g0, Math.floor(D / 2)), quiet: true };
  const wings = at.map(({ k, x }, n) => {
    const wing = { a0: x.a0, a1: x.a1, c0: k > 0 ? M.c1 : x.c0, c1: k > 0 ? x.c1 : M.c0, side: k }, Wb = wing.a1 - wing.a0;
    // the wing in the turned frame: a = c of the main frame, c = a; the junction at the main roof. Its girder carries, at
    // each end, half of the main trusses that end on it (half their span each)
    const strip = { id: n + 1, a0: wing.c0, a1: wing.c1, c0: wing.a0, c1: wing.a1, ends: [null, null], hip: { g: gable ? 0 : Math.min(g0, Math.floor(Wb / 2)), ends: gable ? [false, false] : k > 0 ? [false, true] : [true, false],
      ...(gable ? { gables: k > 0 ? [false, true] : [true, false] } : {}), junction: k > 0 ? 0 : 1, carries: (Wb * D) / 4, quiet: true } };
    // the wing's own roof in the main frame, across the main roof (its inner end stays hidden under it); under a gable
    // roof its outer end is a gable
    const full = { a0: wing.a0, a1: wing.a1, c0: Math.min(M.c0, wing.c0), c1: Math.max(M.c1, wing.c1), ...(gable ? { gable: [k > 0 ? 'c1' : 'c0'] } : {}) };
    return { wing, strip, k, full };
  });
  M.hipL = { gable, wings };
  h.strips = [M];
}

/** What a roof with wings can be built with; errors name the way out (the plain rules of a hip roof are checked in hipAllowed). */
export function hipLAllowed(h, R) {
  const s = h.strips[0], L = s.hipL, roof = R.roof, C = R.HR.hip, D = s.c1 - s.c0;
  const no = (text) => { h.b.message('error', L.gable ? `Gable roof with a valley: ${text}` : `Hip roof: ${text}`, L.gable ? 'roof.lRoof' : 'roof.hip'); return false; };
  for (const { wing, strip } of L.wings) {
    const Wb = wing.a1 - wing.a0, out = wing.c1 - wing.c0, min = strip.hip.g + 1200;
    if (Wb > D + 1) return no(`the wing (${Wb} mm wide) is wider than the main roof (${D} mm) along the ridge: its ridge would stand higher; turn the ridge direction so that the wider leg is the main roof.`);
    if (out < min) return no(L.gable ? `the wing stands out only ${out} mm from the main roof; at least ${min} mm, or choose stepped roof strips.` : `the wing stands out only ${out} mm from the main roof; at least ${min} mm is needed for its hip end, or choose a gable roof.`);
  }
  for (const p of L.wings) for (const q of L.wings) {
    const gap = q.wing.a0 - p.wing.a1, min = 2 * R.ov + C.between_wings_mm;
    if (p.k === q.k && gap > 0 && gap < min) return no(`the two wings stand ${gap} mm apart; at least ${min} mm is needed between them for both eaves with their gutters (practice).`);
  }
  if (L.gable) {
    if ((roof.structure ?? 'trusses') !== 'trusses') return no('built on factory trusses (the girder and the lay-on trusses by the truss maker); choose trusses, or stepped roof strips.');
    if (roof.trussSupport === 'interior' || (roof.heel ?? 0) > 0 || roof.loft) return no('an interior truss support, a raised heel or a storage loft is not generated with it; switch it off, or choose stepped roof strips.');
  }
  return true;
}

/** The geometry of a strip as roof.js gives it. */
export function geometry(h, R, s) {
  const zU0 = underside(s, h.H, R.tan), zU = (c) => zU0(c) + R.lift, hT = R.hT;
  return { s, zU, cm: (s.c0 + s.c1) / 2, hT, zT: (c) => zU(c) + hT / R.ca, ext: [R.ov, R.ov] };
}

/** The trusses of a roof with wings: the main roof, each wing up to the main roof, its valley set on the main roof. */
export function lTrusses(h, R, g) {
  const { b } = h, s = g.s, L = s.hipL, T = turnR(h, R), D = Math.round(s.c1 - s.c0), m = hipTrusses(h, R, g), sp = h.rules.framing.roof.truss_spacing_mm;
  closeMessage(h); valleyMessage(h);
  b.infoLine(L.gable ? 'Truss order, gable roof with a valley' : 'Truss order, hip roof with a wing', L.gable
    ? `main roof: ${m.full} W trusses (the gable truss at each end), span ${D} mm; pitch ${R.pitch}°, eaves overhang ${R.ov} mm, c/c ${sp}; ${ORDER_END}`
    : `main roof: ${m.full} W trusses and ${m.cut} with a flat top (the girder of each hip ${s.hip.g} mm from the end wall), span ${D} mm, ${m.ends} jack trusses from the end walls, ${m.sides} short jacks, ${m.hips} hip rafters; pitch ${R.pitch}°, eaves overhang ${R.ov} mm, c/c ${sp}; ${ORDER_END}`);
  L.wings.forEach((x, i) => {
    const W = x.strip, gW = geometry(h, T, W), w = hipTrusses(h, T, gW), v = layOns(h, R, T, g, gW, x), Wb = Math.round(x.wing.a1 - x.wing.a0);
    b.infoLine(`Truss order, wing ${i + 1}`, L.gable
      ? `the girder at the main roof and ${w.full - 1} W trusses (the gable truss at its end), span ${Wb} mm, c/c ${sp}; ${v} lay-on trusses (påstolar) for the valley`
      : `the girder at the main roof, ${w.full - 1} W trusses and ${w.cut} with a flat top, span ${Wb} mm, c/c ${sp}, ${w.ends} + ${w.sides} jack trusses, ${w.hips} hip rafters; ${v} lay-on trusses (påstolar) for the valley`);
  });
  if (L.gable) b.message('info', 'Gable roof with a valley: the set – the girder of a wing in line with the main wall carrying the ends of the main trusses over the opening, lay-on trusses (påstolar) on the main roof for the valley – is a proposal; the truss maker designs it and may divide it otherwise. The walls are checked with the loads of this division.', 'roof.lRoof');
  else b.message('info', 'Hip roof with a wing: the set – the hips of the main roof and the wing, the girder of the wing in line with the main wall carrying the ends of the main trusses over the opening, lay-on trusses (påstolar) on the main roof for the valley – is a proposal; the truss maker designs it and may divide it otherwise. The walls are checked with the loads of this division.', 'roof.hip');
}

/**
 * The valley set: in the wing's frame, across the main roof from the junction towards its ridge, a lay-on truss every
 * spacing – a bottom chord on the top chords of the main trusses, top chords in the plane of the wing's roof.
 * @returns {number} how many
 */
function layOns(h, R, T, g, gW, { k }) {
  const { b, rules } = h, s = g.s, HR = R.HR.hip, sp = HR.layon_spacing_mm, A = T.A;
  const hb = Number(R.HR.truss.web.split('x')[1]), hT = R.hT, up = hT / R.ca, cm = gW.cm, { shape } = trussShapes(h, T);
  const zTw = (c) => gW.zU(c) + up, start = k > 0 ? s.c1 - 45 : s.c0, cross0 = hipPositions(rules, s), under = [...cross0.xs, ...cross0.as];
  let n = 0;
  for (let i = 0; ; i++) {
    const a = start - k * i * sp, y = a + 22.5, zb = g.zU(y) + up;            // on the top of the main top chords
    // where the wing's roof (top of its top chords) stands a top chord's depth over the main one
    const half = (zTw(cm) - up - zb) / R.tan;
    if (half < 300) break;
    const c0 = cm - (zTw(cm) - zb) / R.tan, cIn = cm - half, m = (c) => 2 * cm - c;
    for (const f of [(c) => c, m]) shape(['Lay-on truss (påstol): top chord', ROLE.trussTopChord], a, [[f(c0), zb], [f(cIn), zb], [cm, zTw(cm) - up], [cm, zTw(cm)]]);
    const cb = cm - (zTw(cm) - up - zb - hb) / R.tan;
    if (cb < cm - 100) shape(['Lay-on truss (påstol): bottom chord', ROLE.trussBottomChord], a, [[cIn, zb], [m(cIn), zb], [m(cb), zb + hb], [cb, zb + hb]]);
    // fixed to each main truss or jack it crosses
    for (const x of under.filter((u) => u + 45 > c0 && u < m(c0))) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, x + 22.5, zb + 30), n: T.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each lay-on truss to the top chords under it' });
    b.unit('valley_truss', Math.round(m(c0) - c0), 1000, `lay-on truss (påstol) for the valley of a wing, on the main roof, pitch ${R.pitch}°`, `span ${Math.round(m(c0) - c0)} mm, ${R.pitch}°`);
    n++;
  }
  return n;
}

/**
 * The rectangles of the roof for roofsurface.js, the main roof first: under a gable roof the main roof ends in gables at
 * both ends (the verge overhang, or the eaves overhang where a wing's side runs on in line) and a wing at its outer end.
 */
export function lRects(h, R, s) {
  const L = s.hipL;
  if (!L.gable) return [s, ...L.wings.map((x) => x.full)];
  const flush = (a) => L.wings.some(({ wing: w }) => Math.abs(w.a0 - a) < 1 || Math.abs(w.a1 - a) < 1);
  return [{ ...s, gable: ['a0', 'a1'], grow: { a0: flush(s.a0) ? R.ov : R.ovG, a1: flush(s.a1) ? R.ov : R.ovG } }, ...L.wings.map((x) => ({ ...x.full, grow: { [x.k > 0 ? 'c1' : 'c0']: R.ovG } }))];
}

/** The roof planes of a roof with wings, its fascia and eaves lines, the caps on ridges and hips and the valley flashing. */
export function lCovering(h, R, g, out) {
  const { b } = h, s = g.s, cov = R.cov, bt = cov.boarding ? Number(cov.boarding.split('x')[0]) : 0, A = R.A;
  const S = roofSurface(lRects(h, R, s), R.ov), zE = g.zT(s.c0 - R.ov), kg = h.rules.structure.dead_loads.roof[R.roof.covering] * 100;
  const z = (p, off = 0) => zE + S.height(p) * R.tan + off / R.ca;
  for (const f of S.faces) {
    const n = norm(A.d(f.fall[0] * R.tan * R.ca, f.fall[1] * R.tan * R.ca, R.ca)), axis = f.fall[0] ? R.F.across : R.F.along, m2 = area(f.poly) / R.ca / 1e6;
    const poly = (off) => f.poly.map((p) => A.p(p[0], p[1], z(p, off)));
    if (bt) b.shape({ name: 'Roof boarding (råspont)', role: ROLE.roofBoarding, poly: poly(0), n, axis, t: bt, colour: '#e3c590', layer: 'roof' });
    b.shape({ name: `Roof covering: ${R.roof.covering.replace(/_/g, ' ')}`, role: ROLE.roofCovering, poly: poly(bt), n, axis, t: R.build - bt, colour: cov.colour, layer: 'roof', kg: m2 * kg });
    const down = f.poly.map((p) => p[0] * f.fall[0] + p[1] * f.fall[1]);
    out.area += m2; out.slopes.push({ m2, up: (Math.max(...down) - Math.min(...down)) / R.ca });
  }
  eaves(h, R, g, S, zE, out);
  // caps on the ridges and hips, flashing in the valleys
  const lines = S.lines(), len3 = (x) => Math.hypot(x.line[1][0] - x.line[0][0], x.line[1][1] - x.line[0][1], (x.z[1] - x.z[0]) * R.tan);
  const T = turnR(h, R);
  for (const x of lines.filter((l) => l.kind === 'ridge')) {
    const [p, q] = x.line, along = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
    if (along) ridgeCaps(h, R, { a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), c: p[1], z: z(p) }, bt);
    else ridgeCaps(h, T, { a0: Math.min(p[1], q[1]), a1: Math.max(p[1], q[1]), c: p[0], z: z(p) }, bt);
    out.ridge += len3(x) / 1000;
  }
  const strip = (x, name, role, w, off, colour) => {
    const [p, q] = x.line, d = norm(A.d(q[0] - p[0], q[1] - p[1], (x.z[1] - x.z[0]) * R.tan)), side = norm(A.d(-(q[1] - p[1]), q[0] - p[0], 0)), nn = cross(d, side), up = nn[2] < 0 ? mul(nn, -1) : nn;
    const P = (r) => A.p(r[0], r[1], z(r, off));
    b.shape({ name, role, poly: [add(P(p), mul(side, -w)), add(P(q), mul(side, -w)), add(P(q), mul(side, w)), add(P(p), mul(side, w))], n: up, axis: d, t: role === ROLE.hipCap ? 45 : 1, colour, layer: 'roof' });
  };
  for (const x of lines.filter((l) => l.kind === 'hip')) { strip(x, 'Cap on the hip (nockpanna på graten)', ROLE.hipCap, 110, R.build - 15, cov.colour); out.ridge += len3(x) / 1000; out.hips = (out.hips ?? 0) + len3(x) / 1000; }
  for (const x of lines.filter((l) => l.kind === 'valley')) { strip(x, 'Valley flashing (ränndalsplåt)', ROLE.valleyFlashing, 250, bt + 2, '#5d6166'); out.valleys = (out.valleys ?? 0) + len3(x) / 1000; }
  out.lLines = lines.map((x) => ({ kind: x.kind, line: x.line.map((p) => R.F.xy(p[0], p[1])) }));
}

/**
 * The edges of the roof (roofsurface.js): along an eaves a fascia and an eaves line (gutter), along a verge (the
 * gable of a gable roof) a barge board up the slope.
 */
function eaves(h, R, g, S, zE, out) {
  const { b } = h, T = turnR(h, R), s = g.s, all = S.edges(), hipIn = s.hip.g ? (s.c1 - s.c0) / 2 : 0;
  // the eaves of the main roof the way up to its ridge is on: the unbroken one, else (wings on both sides) the pieces
  // beside the wings; clear: where the roof above it runs up to the ridge, between the hips and the inner corners
  const own = (e) => e.eaves && e.rect === 0 && e.out[1] !== 0 && [s.c0 - R.ov, s.c1 + R.ov].some((c) => Math.abs(e.p[1] - c) < 1), ends = (e) => [Math.min(e.p[0], e.q[0]), Math.max(e.p[0], e.q[0])];
  const whole = (e) => own(e) && ends(e)[1] - ends(e)[0] > s.a1 - s.a0 - 1, broken = !all.some(whole);
  const clearOf = (e) => { const [u, v] = ends(e); return [u < s.a0 ? s.a0 + hipIn + 300 : u + 300, v > s.a1 ? s.a1 - hipIn - 300 : v - 300]; };
  for (const e of all) {
    const along = e.out[1] !== 0, Q = along ? R : T, sd = along ? e.out[1] : e.out[0];
    const [u, v] = along ? [Math.min(e.p[0], e.q[0]), Math.max(e.p[0], e.q[0])] : [Math.min(e.p[1], e.q[1]), Math.max(e.p[1], e.q[1])], c = along ? e.p[1] : e.p[0];
    if (!e.eaves) {
      // a verge: the barge board follows the roof up and down along the gable
      const z = (x) => zE + S.height(along ? [x, c] : [c, x]) * R.tan, steps = [u, ...Array.from({ length: 7 }, (_, k) => u + ((v - u) * (k + 1)) / 8)];
      const top = (x) => z(along ? Math.min(Math.max(x, u + 1), v - 1) : Math.min(Math.max(x, u + 1), v - 1));
      const peak = steps.reduce((m, x) => (top(x) > top(m) ? x : m), u), xs = [u, ...(peak > u + 1 && peak < v - 1 ? [peak] : []), v];
      xs.slice(1).forEach((x1, k) => {
        const x0 = xs[k];
        b.shape({ name: 'Barge board (vindskiva)', role: ROLE.fascia, poly: [[x0, c, top(x0) - 145], [x1, c, top(x1) - 145], [x1, c, top(x1)], [x0, c, top(x0)]].map((x) => Q.A.p(...x)), n: Q.A.d(0, sd, 0), axis: Q.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
        out.barge += Math.hypot(x1 - x0, top(x1) - top(x0)) / 1000;
      });
      continue;
    }
    b.shape({ name: 'Fascia', role: ROLE.fascia, poly: [[u, c, zE - 145], [v, c, zE - 145], [v, c, zE], [u, c, zE]].map((x) => Q.A.p(...x)), n: Q.A.d(0, sd, 0), axis: Q.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
    // the roof that drains here: the faces that fall to this line
    const mine = S.faces.filter((f) => f.fall[along ? 1 : 0] === sd && f.fall[along ? 0 : 1] === 0 && Math.abs(f.edge.k + (along ? f.edge.n[1] * c : f.edge.n[0] * c)) < 1 && overlaps(f.poly.map((x) => (along ? x[0] : x[1])), u, v));
    const m2 = mine.reduce((x, f) => x + area(f.poly), 0) / R.ca / 1e6, reach = Math.max(R.ov, ...mine.flatMap((f) => f.poly.map((x) => Math.abs((along ? x[1] : x[0]) - c))));
    const wall = c - sd * R.ov, lo = u + R.ov, hi = v - R.ov;
    const clear = clearOf(e), main = whole(e) || (broken && own(e) && clear[1] - clear[0] > 600);
    out.eavesRuns.push({ sd, u, v, c, z: zE, depth: g.hT, tan: R.tan, build: R.build, reach, covering: R.roof.covering, area: m2, corner: true, faces: mine.map((f) => f.poly.map((p) => Q.F.ac(R.F.xy(...p)))),
      ...(main ? { clear } : { hip: { R: Q, top: { strips: [{ a0: lo, a1: hi, c0: wall, c1: wall }] } } }) });
    out.eaves += (v - u) / 1000;
  }
}

/** Whether the span of the values ts overlaps (u, v): a gable face has its corners only at the ends of the eaves. */
const overlaps = (ts, u, v) => Math.min(...ts) < v - 1 && Math.max(...ts) > u + 1;

/** A wing (one of s.hipL.wings) in the roof plan for the drawings: its rectangle beyond the main roof, its ridge, an arrow down its hip end. */
export function lWingRect(R, s, out, { wing: w, k }) {
  const [x0, y0] = R.F.xy(w.a0 - R.ov, k > 0 ? s.c1 + R.ov : w.c0 - R.ov), [x1, y1] = R.F.xy(w.a1 + R.ov, k > 0 ? w.c1 + R.ov : s.c0 - R.ov);
  // its ridge runs across the main one, on the middle of this wing and on its side
  const mid = (w.a0 + w.a1) / 2, across = (x) => { const [P, Q] = x.line.map(R.F.ac); return Math.abs(Q[1] - P[1]) > Math.abs(Q[0] - P[0]) && Math.abs(P[0] - mid) < 5 && k * ((P[1] + Q[1]) / 2 - (s.c0 + s.c1) / 2) > 0; };
  const ridge = (out.lLines ?? []).find((x) => x.kind === 'ridge' && across(x))?.line ?? [R.F.xy(mid, w.c0), R.F.xy(mid, w.c1)];
  return { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), ridge, wing: k, ...(s.hipL.gable ? { gableEnds: true } : {}) };
}

/** The loose-fill over the ceiling of a plan with wings (mm³): its depth from the distance to the nearest exterior wall. */
export function lFill(h, R, ins, depthAt) {
  const P = h.outline.map(R.F.ac), n = P.length, step = 100, segs = lEaves(h, R);
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const inside = (x, y) => { let k = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [a, c] = P[i], [b2, d] = P[j]; if ((c > y) !== (d > y) && x < ((b2 - a) * (y - c)) / (d - c) + a) k = !k; } return k; };
  const seg = (x, y, p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy); };
  let V = 0;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
    if (!inside(x, y)) continue;
    const d = Math.min(...segs.map(([p, q]) => seg(x, y, p, q)));
    V += step * step * Math.max(0, Math.min(ins, depthAt(d)));
  }
  return V;
}

/**
 * The eaves lines in plan (the outline, less the gables of a gable roof: the ends of the main roof over its depth and
 * the outer ends of the wings). @returns {number[][][]}
 */
export function lEaves(h, R) {
  const P = h.outline.map(R.F.ac), n = P.length, s = h.strips[0], L = s.hipL, out = [];
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n];
    if (!L.gable) { out.push([p, q]); continue; }
    if (Math.abs(p[1] - q[1]) < 1) { if (!L.wings.some(({ wing: w, k }) => Math.abs(p[1] - (k > 0 ? w.c1 : w.c0)) < 1 && Math.abs(Math.min(p[0], q[0]) - w.a0) < 1)) out.push([p, q]); continue; }
    // a side across the ridge: a gable over the main roof's depth, an eaves of the wing beyond it
    const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]), x = p[0], end = Math.abs(x - s.a0) < 1 || Math.abs(x - s.a1) < 1;
    const parts = end ? [[lo, Math.max(lo, s.c0)], [Math.min(hi, s.c1), hi]] : [[lo, hi]];
    for (const [c0, c1] of parts) if (c1 - c0 > 1) out.push([[x, c0], [x, c1]]);
  }
  return out;
}

/** The lines of the roof plan for the drawings (ridges, hips and valleys), and where the trusses are named. */
export function lPlan(h, R, s, out) {
  return {
    hips: (out.lLines ?? []).filter((x) => x.kind !== 'ridge').map((x) => x.line),
    labels: s.hipL.wings.flatMap(({ strip: W, k }) => { const c = (W.c0 + W.c1) / 2; return [{ at: R.F.xy(c, W.hip.junction === 0 ? W.a0 + 400 : W.a1 - 400), text: 'junction girder' }, { at: R.F.xy(c, k > 0 ? s.c1 - 600 : s.c0 + 600), text: 'lay-on trusses' }]; }),
  };
}
