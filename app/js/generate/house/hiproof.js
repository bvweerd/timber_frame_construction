// A hip roof (*valmat tak*, roof.shape 'hip') on factory trusses over a rectangular plan: the same pitch on four sides.
// Between the hips the ordinary W trusses; from the setback on, trusses with a flat top as high as the hip plane
// (*avkapade takstolar*), the first of them the girder (*bärande valmtakstol*); jack trusses (*stickstolar*) from the end
// wall to the girder, short jacks from the eaves walls to the hip rafter (*gradsparre*). The truss maker designs the
// set and may divide it otherwise; here it is drawn, ordered and its loads brought to the walls.
import { ridgeCaps } from './ridgecaps.js';
import { ROLE } from '../../core/roles.js';
import { axes } from '../../core/builder.js';
import { norm, add, mul } from '../../core/geometry.js';
import { spacedPositions } from '../common.js';
import { frameOf } from './roofplan.js';
import { trussShapes } from './trussshape.js';

/** Marks the strip of a hip roof with the setback of its girders (s.hip), before the loads. */
export function markHip(h) {
  const roof = h.project.building.roof, s = h.strips[0];
  if (roof.shape !== 'hip' || h.strips.length !== 1 || h.outline.length !== 4 || s.hipL) return;
  s.hip = { g: Math.min(h.rules.framing.house_roof.hip.setback_mm, Math.floor((s.c1 - s.c0) / 2)) };
}

/** What a hip roof can be built on; errors name the way out. @returns {boolean} */
export function hipAllowed(h, R) {
  const { b } = h, roof = R.roof, s = h.strips[0], C = R.HR.hip, no = (text) => { b.message('error', `Hip roof: ${text}`, 'roof.hip'); return false; };
  if (!s?.hip) return no('generated for a rectangular plan, or one with wings across the main roof (an L, a T, a U); choose a gable roof for this plan, or turn the ridge direction.');
  if ((roof.structure ?? 'trusses') !== 'trusses') return no('built on factory trusses so far (hip rafters and jacks sized by the truss maker); choose trusses as the roof structure, or a gable roof.');
  if (s.ends.some(Boolean)) return no('the roof ends against an existing building there; choose a gable roof.');
  const ridge = Math.round(s.a1 - s.a0 - (s.c1 - s.c0));
  if (ridge < C.min_ridge_mm) return no(`${ridge < 0 ? 'the ridge runs along the short side of the house; turn the ridge direction' : `the ridge would be ${ridge} mm long, at least ${C.min_ridge_mm} mm is needed (a pyramid roof is not generated)`}.`);
  if (roof.trussSupport === 'interior') return no('trusses on an interior support are not generated under a hip roof; set the truss support to "eaves to eaves".');
  if ((roof.heel ?? 0) > 0) return no('a raised heel is not generated under a hip roof; set it to 0.');
  if (roof.loft) return no('a storage loft is not generated under a hip roof; switch it off or choose a gable roof.');
  return true;
}

/** The roof seen from its hip ends: the same frame with along and across changed over. */
export function turned(h, R) {
  const s = h.strips[0], F = frameOf(R.F.along[0] ? 'y' : 'x');
  return { R: { ...R, F, A: axes(h.b, { u: F.along, v: F.across }) }, s: { ...s, a0: s.c0, a1: s.c1, c0: s.a0, c1: s.a1 } };
}

/** Where the trusses, the jacks from the end walls (cs) and those from the eaves walls (as) stand. */
export function hipPositions(rules, s) {
  const sp = rules.framing.roof.truss_spacing_mm, g = s.hip.g, E = hipEnds(s), side = spacedPositions(s.a0, s.a0 + g + 45, 45, sp).slice(1, -1);
  return { xs: spacedPositions(s.a0 + (E[0] ? g : 0), s.a1 - (E[1] ? g : 0), 45, sp), cs: spacedPositions(s.c0, s.c1, 45, sp).slice(1, -1), as: [...(E[0] ? side : []), ...(E[1] ? side.map((a) => s.a0 + s.a1 - 45 - a) : [])].sort((p, q) => p - q) };
}

/** Which ends of a strip are hip ends: both on a plain hip roof; the wing of an L (hipl.js) has its own end at the main roof. @returns {boolean[]} */
export const hipEnds = (s) => s.hip.ends ?? [true, true];
/** How far a member at a stands from the nearest hip end. */
const fromHip = (s, a) => { const E = hipEnds(s); return Math.min(E[0] ? a - s.a0 : Infinity, E[1] ? s.a1 - 45 - a : Infinity); };

export const GIRDER = 'girder truss';

/**
 * The landings of a hip roof on a wall (landings.js): the trusses between the hips with half the span, the girder with
 * the half of the jacks as well, the short jacks with their own part; on the end walls half of the jacks.
 * @returns {{ u: number, G: number, Q: number, what: string, floor: boolean }[]}
 */
export function hipLandings(h, R, w) {
  return hipRects(h, R).flatMap(([Q, s]) => landingsOf(h, Q, s, w));
}

/** The hip strips with the frame each is seen in: the main roof, and the wings (hipl.js) in the turned frame. @returns {[any, any][]} */
export function hipRects(h, R) {
  const s = h.strips[0];
  return [[R, s], ...(s.hipL?.wings ?? []).map((x) => [turnR(h, R), x.strip])];
}

/** The frame R with along and across changed over. */
export const turnR = (h, R) => { const F = frameOf(R.F.along[0] ? 'y' : 'x'); return { ...R, F, A: axes(h.b, { u: F.along, v: F.across }) }; };

function landingsOf(h, R, s, w) {
  const { rules, loads } = h, ov = R.ov, D = s.c1 - s.c0, g = s.hip.g, P = R.F.ac(w.a), Q = R.F.ac(w.b), out = [], { xs, cs, as } = hipPositions(rules, s);
  const put = (a, c, m2, what) => { const p = R.F.xy(a, c), u = (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1]; if (u > -50 && u < w.len + 50) out.push({ u, G: (loads.gRoof * m2) / 1e6, Q: (loads.snow.s * m2) / 1e6, what, floor: false }); };
  const E = hipEnds(s), J = s.hip.junction, girder = (i) => (i === 0 && E[0]) || (i === xs.length - 1 && E[1]), gap = (l, i) => ((l[i + 1] ?? l[i]) - (l[i - 1] ?? l[i])) / 2;
  // the girder of the wing at the main roof (hipl.js) carries the ends of the main trusses over the opening as well
  const junction = (i) => (J === 0 && i === 0) || (J === 1 && i === xs.length - 1);
  if (Math.abs(P[1] - Q[1]) < 1) {
    if (![s.c0, s.c1].some((c) => Math.abs(c - P[1]) < 1)) return out;
    xs.forEach((a, i) => put(a + 22.5, P[1], (D / 2 + ov) * (gap(xs, i) + (girder(i) ? g / 2 : 0)) + (junction(i) ? s.hip.carries : 0), girder(i) || junction(i) ? GIRDER : 'truss'));
    for (const a of as) put(a + 22.5, P[1], rules.framing.roof.truss_spacing_mm * (fromHip(s, a) / 2 + ov), 'jack truss');
  } else if ([s.a0, s.a1].some((a, e) => E[e] && Math.abs(a - P[0]) < 1)) {
    const all = [s.c0, ...cs, s.c1 - 45];
    cs.forEach((c, i) => put(P[0], c + 22.5, gap(all, i + 1) * (g / 2 + ov), 'jack truss'));
  }
  return out;
}

/** The trusses, girders, jacks and hip rafters: shapes, order and fixings. @param {any} g geometry of the strip (roof.js) */
export function hipTrusses(h, R, g) {
  const { b, H, rules } = h, { s, zU, cm } = g, T = R.HR.truss, A = R.A, D = s.c1 - s.c0, hb = Number(T.bottom_chord.split('x')[1]), hT = R.hT, setback = s.hip.g;
  const { shape, bar } = trussShapes(h, R), { xs, cs, as } = hipPositions(rules, s), last = xs.length - 1, t1 = s.c0 + D / 3, m = (c) => s.c0 + s.c1 - c, n = { full: 0, cut: 0 };
  // under a gable roof over an L (hipl.js) the same set without hips
  const gableL = !!s.hip.gables, unit = (id, len, what) => b.unit(gableL && id === 'hip_girder_truss' ? 'girder_truss' : id, Math.round(len), 1000, gableL ? `gable roof with a valley: ${what === 'between the hips' ? 'W truss' : what}, pitch ${R.pitch}°, eaves overhang ${R.ov} mm` : `hip roof: ${what}, pitch ${R.pitch}°, eaves overhang ${R.ov} mm`, `span ${Math.round(len)} mm, ${R.pitch}°`);
  const E = hipEnds(s), J = s.hip.junction;
  xs.forEach((a, i) => {
    const t = fromHip(s, a), full = t >= D / 2 - 1, cE = full ? cm : s.c0 + t, zE = zU(cE), junction = (J === 0 && i === 0) || (J === 1 && i === last), girder = (i === 0 && E[0]) || (i === last && E[1]) || junction;
    shape(['Truss bottom chord', ROLE.trussBottomChord], a, [[s.c0, H], [s.c1, H], [s.c1 - hb / R.tan, H + hb], [s.c0 + hb / R.tan, H + hb]]);
    for (const f of [(c) => c, m]) {
      const ce = s.c0 - R.ov, q = full ? s.c0 + D / 4 : s.c0 + t / 2;
      shape(['Truss top chord', ROLE.trussTopChord], a, [[f(ce), zU(ce)], [f(cE), zE], [f(cE), zE + hT / R.ca], [f(ce), zU(ce) + hT / R.ca]]);
      bar(['Truss web', ROLE.trussWeb], a, [f(t1), H + hb], [f(q), zU(q)]);
      bar(['Truss web', ROLE.trussWeb], a, [f(t1), H + hb], full ? [cm, zE] : [f(cE), zE - hT]);
      if (!full) bar(['Truss web', ROLE.trussWeb], a, [f(t1), H + hb], [cm, zE - hT]);
    }
    if (!full) shape(['Truss flat top chord', ROLE.trussTopChord], a, [[cE - hT / R.tan, zE - hT], [m(cE) + hT / R.tan, zE - hT], [m(cE), zE], [cE, zE]]);
    for (const c of [s.c0 + 60, s.c1 - 60]) for (const [da, k] of girder ? [[46, 1], [-1, -1]] : [[46, 1]]) b.hardware({ id: 'truss_anchor', pos: A.p(a + da, c, H + 40), n: R.F.along.map((x) => k * x), axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: girder ? 'the girder trusses of the hips: two at each bearing' : 'each truss to the top plate, both bearings' });
    // a gable end of an L under a gable roof (hipl.js): the gable truss, with studs for the cladding
    const gableEnd = !girder && ((i === 0 && s.hip.gables?.[0]) || (i === last && s.hip.gables?.[1]));
    if (gableEnd) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar(['Gable truss stud', ROLE.gableTrussStud], a, [c, H + hb], [c, zU(c)]);
    if (gableEnd) unit('gable_truss', D, 'the gable truss at the end, with studs for the cladding');
    else unit(girder ? 'hip_girder_truss' : full ? 'roof_truss' : 'hip_truss', D, junction ? 'the girder of the wing in line with the wall of the main roof, carries the ends of its trusses over the opening' : girder ? 'the girder, carries the jack trusses of the hip' : full ? 'between the hips' : 'flat top under the hip plane');
    n[full ? 'full' : 'cut']++;
  });
  endJacks(h, R, g, cs, hb, unit); sideJacks(h, R, g, as, unit); hipRafters(h, R, g, unit);
  if (s.hip.quiet) return { ...n, ends: 2 * cs.length * hipEnds(s).filter(Boolean).length / 2, sides: 2 * as.length, hips: corners(s).length };
  const L = h.loads;
  b.infoLine('Truss order, hip roof', `${n.full} W trusses and ${n.cut} with a flat top (the first of each hip the girder, ${setback} mm from the end wall), span ${Math.round(D)} mm; ${2 * cs.length} jack trusses from the end walls, ${2 * as.length} short jacks from the eaves walls, 4 hip rafters; pitch ${R.pitch}°, overhang ${R.ov} mm, c/c ${rules.framing.roof.truss_spacing_mm}; loads: snow sk ${L.sk} kN/m² (s = ${L.snow.s.toFixed(2)}), roof ${(rules.structure.dead_loads.roof[R.roof.covering]).toFixed(2)} kN/m² of roof, ceiling ${h.project.heated ? rules.structure.dead_loads.ceiling.insulated : 0} kN/m², safety class ${L.safetyClass}. The truss maker designs the trusses.`);
  b.message('info', `Hip roof: the set of trusses – girder ${setback} mm from each end wall, jack trusses in joist hangers on it, hip rafters – is a proposal; the truss maker designs it and may divide it otherwise. The walls are checked with the loads of this division.`, 'roof.hip');
}

/** The jack trusses from an end wall to the girder; their top chords run on over the flat tops up to the hip or the ridge. */
function endJacks(h, R, { s }, cs, hb, unit) {
  const { b, H } = h, A = R.A, w = s.hip.g, D = s.c1 - s.c0, z = (x) => H + x * R.tan, up = R.hT / R.ca;
  for (const e of [0, 1].filter((x) => hipEnds(s)[x])) for (const c of cs) {
    const a = (x) => (e ? s.a1 - x : s.a0 + x), top = Math.min(D / 2, Math.min(c - s.c0, s.c1 - 45 - c) + 22);
    const piece = (part, role, pts) => b.shape({ name: `Jack truss (stickstol): ${part}`, role, poly: pts.map(([x, y]) => A.p(a(x), c, y)), n: R.F.across, axis: norm(A.d((e ? -1 : 1) * (pts[1][0] - pts[0][0]), 0, pts[1][1] - pts[0][1])), t: 45, colour: '#d8b878', layer: 'framing' });
    piece('bottom chord', ROLE.hipJack, [[0, H], [w, H], [w, H + hb], [hb / R.tan, H + hb]]);
    piece('top chord', ROLE.hipJack, [[-R.ov, z(-R.ov)], [top, z(top)], [top, z(top) + up], [-R.ov, z(-R.ov) + up]]);
    b.hardware({ id: 'truss_anchor', pos: A.p(a(60), c + 46, H + 40), n: R.F.across, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each jack truss to the top plate' });
    b.hardware({ id: 'joist_hanger_45', pos: A.p(a(w - 1), c + 22.5, H + hb / 2), n: R.F.along, axis: [0, 0, 1], size: [120, 70, 2], label: 'joist hanger', note: 'each jack truss on the girder truss of the hip (the truss maker may ask for its own)' });
    unit('jack_truss', w, 'from the end wall to the girder');
  }
}

/** The short jacks from the eaves walls to the hip rafter, between the end wall and the girder. */
function sideJacks(h, R, { s, zU }, as, unit) {
  const { b, H } = h, A = R.A, { shape } = trussShapes(h, R);
  for (const a of as) for (const f of [(c) => c, (c) => s.c0 + s.c1 - c]) {
    const x = fromHip(s, a), ce = s.c0 - R.ov, cE = s.c0 + x;
    shape(['Jack truss (stickstol): top chord', ROLE.hipJack], a, [[f(ce), zU(ce)], [f(cE), zU(cE)], [f(cE), zU(cE) + R.hT / R.ca], [f(ce), zU(ce) + R.hT / R.ca]]);
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, f(s.c0 + 60), H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each jack truss to the top plate' });
    unit('jack_truss', x, 'from the eaves wall to the hip rafter');
  }
}

/** The four corners as [a, c, direction along, direction across] and the run of a hip in plan. */
export const corners = (s) => [[s.a0, s.c0, 1, 1], [s.a1, s.c0, -1, 1], [s.a1, s.c1, -1, -1], [s.a0, s.c1, 1, -1]].filter(([a]) => !s.hip || hipEnds(s)[a === s.a0 ? 0 : 1]);

function hipRafters(h, R, { s, zU, zT }, unit) {
  const { b, H } = h, A = R.A, run = (s.c1 - s.c0) / 2, z = (f) => (x) => f(s.c0 + x), lo = z(zU), hi = (x) => z(zT)(x) - 12;
  for (const [a, c, i, j] of corners(s)) {
    const P = (x, y) => A.p(a + i * x + j * 22.5 / Math.SQRT2, c + j * x - i * 22.5 / Math.SQRT2, y), n = norm(A.d(-j, i, 0));
    b.shape({ name: 'Hip rafter (gradsparre)', role: ROLE.hipRafter, poly: [P(-R.ov, lo(-R.ov)), P(run, lo(run)), P(run, hi(run)), P(-R.ov, hi(-R.ov))], n, axis: norm(A.d(i, j, R.tan)), t: 45, colour: '#c9a063', layer: 'framing' });
    for (const [da, dc, nA] of [[30, 90, A.d(i, 0, 0)], [90, 30, A.d(0, j, 0)]]) b.angleBracket({ c: A.p(a + i * da, c + j * dc, H), nA, nB: [0, 0, 1], note: 'hip rafter – top plates at the corner' });
    unit('hip_rafter', (run + R.ov) * Math.hypot(Math.SQRT2, R.tan), 'from the corner to the ridge');
  }
}

/** The four roof planes: boarding, covering, fascia, the caps on the hips and the eaves lines for gutters and roof safety. */
export function hipCovering(h, R, g, out) {
  const { b } = h, { s, zT } = g, cov = R.cov, bt = cov.boarding ? Number(cov.boarding.split('x')[0]) : 0, D = s.c1 - s.c0, L = s.a1 - s.a0, reach = D / 2 + R.ov, T = turned(h, R);
  const planes = [[R, s, -1, L], [R, s, 1, L], [T.R, T.s, -1, D], [T.R, T.s, 1, D]], kg = h.rules.structure.dead_loads.roof[R.roof.covering] * 100;
  for (const [Q, q, sd, len] of planes) {
    const main = Q === R, ce = sd < 0 ? q.c0 - R.ov : q.c1 + R.ov, ct = ce - sd * reach, n = norm(Q.A.d(0, sd * R.tan * R.ca, R.ca)), m2 = (reach * (len + 2 * R.ov - reach)) / R.ca / 1e6, zE = zT(s.c0 - R.ov);
    const u = q.a0 - R.ov, v = q.a1 + R.ov, tops = v - u - 2 * reach > 1 ? [[v - reach, ct, zE + reach * R.tan], [u + reach, ct, zE + reach * R.tan]] : [[(u + v) / 2, ct, zE + reach * R.tan]];
    const poly = (off) => [[u, ce, zE], [v, ce, zE], ...tops].map(([a, c, z]) => Q.A.p(a, c, z + off / R.ca));
    if (bt) b.shape({ name: 'Roof boarding (råspont)', role: ROLE.roofBoarding, poly: poly(0), n, axis: Q.F.along, t: bt, colour: '#e3c590', layer: 'roof' });
    b.shape({ name: `Roof covering: ${R.roof.covering.replace(/_/g, ' ')}`, role: ROLE.roofCovering, poly: poly(bt), n, axis: Q.F.along, t: R.build - bt, colour: cov.colour, layer: 'roof', kg: m2 * kg });
    b.shape({ name: 'Fascia', role: ROLE.fascia, poly: [[u, ce, zE - 145], [v, ce, zE - 145], [v, ce, zE], [u, ce, zE]].map((p) => Q.A.p(...p)), n: Q.A.d(0, sd, 0), axis: Q.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
    out.eavesRuns.push({ sd, u, v, c: ce, z: zE, depth: g.hT, tan: R.tan, build: R.build, reach, covering: R.roof.covering, area: m2, corner: true, whole: true, ...(main ? { clear: [s.a0 + D / 2 + 300, s.a1 - D / 2 - 300] } : { hip: { R: T.R, top: { strips: [T.s] } } }) });
    out.area += m2; out.slopes.push({ m2, up: reach / R.ca }); out.eaves += (v - u) / 1000;
  }
  const hip = reach * Math.hypot(Math.SQRT2, R.tan), zR = (x) => zT(s.c0 - R.ov) + x * R.tan + R.build / R.ca;
  for (const [a, c, i, j] of corners(s)) {
    const dir = norm(R.A.d(i, j, R.tan)), side = norm(R.A.d(-j, i, 0)), P = (x) => R.A.p(a + i * (x - R.ov), c + j * (x - R.ov), zR(x) - 15);
    b.shape({ name: 'Cap on the hip (nockpanna på graten)', role: ROLE.hipCap, poly: [add(P(0), mul(side, -110)), add(P(reach), mul(side, -110)), add(P(reach), mul(side, 110)), add(P(0), mul(side, 110))], n: norm(R.A.d(-i * R.tan / 2, -j * R.tan / 2, 1)), axis: dir, t: 45, colour: cov.colour, layer: 'roof' });
  }
  ridgeCaps(h, R, { a0: s.a0 + D / 2, a1: s.a1 - D / 2, c: (s.c0 + s.c1) / 2, z: zT((s.c0 + s.c1) / 2) }, bt);
  out.ridge += (L - D + 4 * hip) / 1000;
  out.hips = (4 * hip) / 1000;
}

/** The hips in plan for the drawings, corner of the roof to the end of the ridge, and the names of the trusses. */
export function hipPlan(h, R, s) {
  const r = (s.c1 - s.c0) / 2, { cs } = hipPositions(h.rules, s), g = s.hip.g, c = cs[Math.floor(cs.length / 2)] + 22.5;
  return {
    hips: corners(s).map(([a, c0, i, j]) => [R.F.xy(a - i * R.ov, c0 - j * R.ov), R.F.xy(a + i * r, c0 + j * r)]),
    labels: [{ at: R.F.xy(s.a0 + g + 22, s.c0 + (s.c1 - s.c0) * 0.62), text: 'girder truss' }, { at: R.F.xy(s.a0 + g / 2, c), text: 'jack trusses' }, { at: R.F.xy(s.a0 + g * 0.45, s.c0 + g * 0.45), text: 'hip rafter' }],
  };
}

/** The loose-fill over a hip-roofed ceiling (mm³): its depth from the distance to the nearest eaves wall, top at most `ins`. */
export function hipFill(s, ins, depthAt) {
  const D = s.c1 - s.c0, L = s.a1 - s.a0, n = 400, d = D / 2 / n;
  let V = 0;
  for (let k = 0; k < n; k++) { const x = (k + 0.5) * d; V += 2 * (D + L - 4 * x) * d * Math.max(0, Math.min(ins, depthAt(x))); }
  return V;
}
