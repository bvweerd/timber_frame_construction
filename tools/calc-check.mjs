// npm run calc-check: the calculation core against values from the standards and hand calculations
// (each case names its source; see docs/architecture.md, Tools). Each case: what, the expected value with its source, the tolerance.
import { rules } from './lib.mjs';
import { mu1, snow, lineLoad, peakPressure } from '../app/js/structure/loads.js';
import { beam, stud, boltRow } from '../app/js/structure/timber.js';
import { solveFrame } from '../app/js/structure/frame.js';
import { uValue, uSlab, uBasement, uCrawl, psat, glaser } from '../app/js/physics/thermal.js';
import { frequency } from '../app/js/generate/house/crawl.js';
import { tributary } from '../app/js/generate/house/roofplan.js';
import { threeHinged } from '../app/js/generate/house/tieroof.js';
import { solveTruss } from '../app/js/structure/truss.js';
import { continuousBeam } from '../app/js/structure/continuous.js';
import { doubleWGeometry, finkGeometry } from '../app/js/generate/house/sitetruss.js';
import { pointDeflection } from '../app/js/generate/house/crawl.js';
import { heatingNeed, primaryEnergy, epLimit } from '../app/js/physics/energy.js';
import { holdDown } from '../app/js/generate/house/stability.js';
import { panels } from '../app/js/generate/house/bracing.js';
import { notchFactor, splitting, lateral, compressionAt } from '../app/js/structure/notch.js';
import { shearOf, pullOf } from '../app/js/structure/screws.js';
import { outputPerK, surfaceTemperature, extraLoss, flow, pressureLoss, radiatorOutput } from '../app/js/physics/heating.js';
import { frostInsulation, lapped } from '../app/js/generate/house/groundwork.js';
import { wallShares, plateShear, monoWind } from '../app/js/structure/racking.js';
import { drift, roofWind } from '../app/js/structure/loads.js';
import { onBed, overSupports } from '../app/js/structure/elastic.js';
import { flight } from '../app/js/generate/house/stairs.js';
import { basementWall, bendingRd, compaction, earthAtRest, floats, footingCases, masonryPhi, plainPier, shearRd } from '../app/js/structure/groundwall.js';

{
  // the limits of BFS 2026:9 bilaga 2 tabell 1 by hand (Atemp bound exclusive): 89.9 m², Fgeo 1.1: 20 + 88; 90 m²: 19 + 83.6; 130 m²: 18 + 79.2
  const E = rules.physics.energy_rules.bfs2026.ep_limits;
  for (const [A, want] of [[89.9, 108], [90, 102.6], [130, 97.2]]) if (Math.abs(epLimit(E, A, 1.1) - want) > 1e-9) throw new Error(`Etal limit for ${A} m²: ${epLimit(E, A, 1.1)}, expected ${want}`);
}
const S = rules.structure, fails = [], rows = [];
const near = (name, got, want, tol, source) => {
  const ok = Math.abs(got - want) <= tol;
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(3)} (expected ${+want.toFixed(4)} ± ${tol}; ${source})`);
  if (!ok) fails.push(name);
};

// snow: shape coefficient of a pitched roof (EN 1991-1-3 table 5.2) and s = mu1 · Ce · Ct · sk
for (const [a, m] of [[15, 0.8], [27, 0.8], [30, 0.8], [45, 0.4], [60, 0]]) near(`mu1(${a}°)`, mu1(a), m, 1e-9, 'EN 1991-1-3 table 5.2');
near('s for sk 2.0 at 27°', snow(S, 2.0, 27).s, 1.6, 1e-9, 'EN 1991-1-3 5.2: 0.8 · 1 · 1 · 2.0');
near('psi0 of snow for sk 2.0', snow(S, 2.0, 27).psi0, 0.7, 1e-9, 'BFS 2024:6 tabell 3:6');

// wind: exposure factor ce(z) = qp / qb read from EN 1991-1-4 figure 4.2 (co = 1, kI = 1)
const qb = (vb) => (0.5 * S.wind.rho * vb * vb) / 1000;
for (const [terrain, z, ce] of [['II', 5, 1.9], ['II', 10, 2.35], ['III', 10, 1.7], ['IV', 20, 1.7], ['0', 10, 2.95]]) {
  near(`ce(${z} m, terrain ${terrain})`, peakPressure({ ...S, wind: { ...S.wind, peak_factor: 3.5 } }, 24, terrain, z).qp / qb(24), ce, 0.08, 'EN 1991-1-4 figure 4.2 (read from the graph)');
}
// BFS 2024:6 4 kap. 38 § by hand, terrain II, z 10 m, vb 24: kr 0.19, ln(10 / 0.05) = 5.2983, Iv 0.18874,
// qp = (1 + 6 · 0.18874) · (0.19 · 5.2983)² · 0.36 = 2.13244 · 1.01343 · 0.36 = 0.7780 kN/m²
near('qp(10 m), terrain II, vb 24', peakPressure(S, 24, 'II', 10).qp, 0.778, 0.0005, 'BFS 2024:6 4 kap. 38 §, by hand');
near('mu1 of a 45° roof with snow guards', snow(S, 2.0, 45, true).mu1, 0.8, 1e-9, 'EN 1991-1-3 5.3.3');
// Svenskt Trä, Dimensionering av träkonstruktioner del 3, example 7.2: 45 × 220 C18 c/c 400 over 3.7 m, OSB 18 (E 4930).
// By hand: 1000 · 3700³ / (48 · 9000 · 39.93e6) = 2.936 mm alone, β 0.0512, κ 0.536: 1.574 mm – the book calls it not quite met
near('floor under 1 kN, Svenskt Trä example 7.2', pointDeflection(S, 220, 3700, 400, 9000, { sheet_t: 18, sheet_E: 4930 }), 1.574, 0.003, 'EN 1995-1-1 7.3.3, by hand');
near('qb for vb 24 m/s', qb(24), 0.36, 1e-9, 'EN 1991-1-4 (4.10): ½ · 1.25 · 24² = 360 N/m²');

// load combination (BFS 2024:6 tabell 3:1, safety class 2): G 1, Q 1 kN/m² over 1 m
const L = lineLoad(S, { g: 1, q: 1, width: 1000, safetyClass: 2 });
near('ULS line load, G = Q = 1 kN/m', L.uls, 0.91 * (1.2 + 1.5), 1e-9, 'BFS 2024:6 tabell 3:1: γd (1.2 G + 1.5 Q)');

// a beam: 45 × 195 C24, L = 4000, q = 5 kN/m ULS (medium, service class 1): σm = qL²/8 / W (hand calculation)
const bm = beam(S, { cls: 'C24', b: 45, h: 195, L: 4000, uls: 5, ulsPermanent: 0, G: 0, Q: 0, psi2: 0, serviceClass: 1, duration: 'medium', limit: 300, bearing: 45 });
const sigma = (5 * 4000 ** 2) / 8 / ((45 * 195 ** 2) / 6);
near('bending stress 45 × 195, M = 10 kNm', bm.checks[0].value, sigma, 1e-6, `hand calculation: 10e6 / 285 188 = ${sigma.toFixed(2)} N/mm²`);
near('fm,d C24 medium, h 195', bm.checks[0].limit, (0.8 * 1.0 * 24) / 1.3, 1e-6, 'EN 1995-1-1 2.4.1: kmod 0.8 · kh 1.0 · 24 / 1.3');

// a stud: buckling factor kc for C24 45 × 195, L = 2410 (EN 1995-1-1 6.3.2, eqs. 6.21–6.29, hand calculation)
const st = stud(S, { cls: 'C24', b: 45, h: 195, L: 2410, serviceClass: 1, combos: [{ name: 'test', N: 10, q: 0, duration: 'medium' }] });
const lam = 2410 / (195 / Math.sqrt(12)), lr = (lam / Math.PI) * Math.sqrt(21 / 7400), k = 0.5 * (1 + 0.2 * (lr - 0.3) + lr * lr), kc = 1 / (k + Math.sqrt(k * k - lr * lr));
near('λrel of the stud', st.lamRel, lr, 1e-9, `hand calculation: λ = ${lam.toFixed(1)}, λrel = λ/π · √(fc0k/E0.05)`);
near('kc of the stud', st.kc, kc, 1e-9, `hand calculation (βc 0.2): ${kc.toFixed(3)}`);

// U-value by the combined method: 170 mm wool λ 0.037 between 45 mm studs c/c 600 (f = 0.075), gypsum 13 inside,
// a ventilated cavity outside (Rse = Rsi = 0.13). Hand calculation of the upper and lower limit (EN ISO 6946 6.7.2)
{
  const L = [{ name: 'frame', d: 170, lambda: 0.037, frac: 0.075, lambdaFrame: 0.13 }, { name: 'gypsum', d: 13, lambda: 0.25 }];
  const u = uValue(L, { Rsi: 0.13, Rse: 0.13 });
  const Rg = 0.013 / 0.25, Ra = 0.26 + Rg + 0.17 / 0.13, Rb = 0.26 + Rg + 0.17 / 0.037;
  const Rup = 1 / (0.075 / Ra + 0.925 / Rb), Rlo = 0.26 + Rg + 0.17 / (0.075 * 0.13 + 0.925 * 0.037);
  near('U, 170 wool between studs + gypsum', u.U, 2 / (Rup + Rlo), 1e-9, `hand calculation: R' ${Rup.toFixed(3)}, R'' ${Rlo.toFixed(3)}`);
  near('U of a homogeneous layer 100 mm λ 0.04', uValue([{ name: 'x', d: 100, lambda: 0.04 }], { Rsi: 0.13, Rse: 0.04 }).U, 1 / 2.67, 1e-9, 'EN ISO 6946 (6.7.1): 1 / (0.13 + 2.5 + 0.04)');
}
// slab on ground: 10 × 12 m, w 0.3, Rf 8.0, λ 2.0 (EN ISO 13370 9.1, well insulated: eq. 9.2)
{
  const B = 120 / 22, dt = 0.3 + 2 * (0.17 + 8 + 0.04), U = 2 / (0.457 * B + dt);   // dt > B': well insulated (9.2)
  near('U of a slab on ground', uSlab({ A: 120, P: 44, w: 0.3, Rf: 8, lambda: 2, Rsi: 0.17, Rse: 0.04 }).U, U, 1e-9, `EN ISO 13370 (9.2) by hand: B' ${B.toFixed(2)}, dt ${dt.toFixed(2)}, U ${U.toFixed(3)}`);
}
// vapour: saturation pressure (EN ISO 13788 annex E; tables give 2339 Pa at 20 °C, 611 Pa at 0 °C, 260 Pa at −10 °C)
near('psat(20 °C)', psat(20), 2339, 3, 'EN ISO 13788 annex E / steam tables');
near('psat(0 °C)', psat(0), 610.5, 1, 'EN ISO 13788 annex E');
near('psat(−10 °C) over ice', psat(-10), 260, 2, 'EN ISO 13788 annex E / steam tables');
// a wall with the vapour barrier on the cold side condenses; with it on the warm side it does not
{
  const wool = { name: 'wool', d: 195, lambda: 0.037, mu: 1 }, pe = { name: 'PE', d: 0.2, lambda: 0.4, sd: 50 }, gyp = { name: 'gypsum', d: 13, lambda: 0.25, mu: 10 };
  const o = { Ti: 21, Te: -1, RHe: 0.9, supplement: 4, Rsi: 0.13, Rse: 0.13 };
  near('Glaser: PE on the warm side', glaser([gyp, wool, pe, gyp], o).condensation ? 1 : 0, 0, 0, 'no condensation expected');
  near('Glaser: PE on the cold side', glaser([pe, wool, gyp], o).condensation ? 1 : 0, 1, 0, 'condensation expected under the PE');
}
// slab, poorly insulated (dt < B'): eq. 9.1
{
  const B = 120 / 22, dt = 0.3 + 2 * (0.17 + 0.5 + 0.04), U = (2 * 2) / (Math.PI * B + dt) * Math.log((Math.PI * B) / dt + 1);
  near('U of a slab, little insulation', uSlab({ A: 120, P: 44, w: 0.3, Rf: 0.5, lambda: 2, Rsi: 0.17, Rse: 0.04 }).U, U, 1e-9, `EN ISO 13370 (9.1) by hand: dt ${dt.toFixed(2)} < B', U ${U.toFixed(3)}`);
}
// monthly method: no gains → the heating need is H · ΔT · hours; EP with a heat pump
{
  const n = heatingNeed({ H: 100, Ti: 21, Te: [1], days: [31], internal: 0, solar: [0], C: 1e7 });
  near('monthly heating need without gains', n.total, (100 * 20 * 744) / 1000, 1e-9, 'EN ISO 13790 (37): Q = H (θi − θe) t');
  const pe = primaryEnergy({ heat: 9000, dhw: 2000, fan: 200, scop: 2.5, carrier: 'el', weights: { el: 1.8 }, Atemp: 100 });
  near('EP_pet with a heat pump', pe.EP, ((9000 + 2000) / 2.5 + 200) * 1.8 / 100, 1e-9, 'BBR 9:2: (E/SCOP + fans) × 1.8 / Atemp');
}

// crawl space (phase 9): the floor over a ventilated crawl space and the fundamental frequency of a joist floor
{
  const c = uCrawl({ A: 100, P: 40, w: 0.3, Uf: 0.2, Rg: 0.1 / 0.036, lambda: 2, Rsi: 0.17, Rse: 0.04, h: 0.8, Uw: 0.5, eps: 0.015 / 4, v: 4, fw: 0.05 });
  near('U of a floor over a ventilated crawl space', c.U, 0.15069, 5e-5, 'EN ISO 13370 9.3 by hand: B′ 5, dg 6.276 ≥ B′ → Ug 0.2336, Ux 0.16 + 0.2175, U = 1/(1/0.2 + 1/0.6111)');
  near('fundamental frequency, joists 45 × 220 c/c 600 over 3.333 m', frequency(S, 220, 'C24', 3333, 600, 450), 18.42, 0.02, 'EN 1995-1-1 (7.5) by hand: EI 7.32e5 Nm²/m, m 43.1 kg/m², f1 = π/(2L²)·√(EI/m)');
}

// trusses on an interior support in the middle: a two-span continuous beam, uniform load (any beam table)
{
  const strips = [{ a0: 0, a1: 10000, c0: 0, c1: 10000, mid: 5000 }], roof = { ridge: 'x', overhang: 0, structure: 'trusses' }, R = rules.framing.roof;
  near('mellanstöd: reaction of the middle support / span', tributary({ exterior: false, a: [0, 5000], b: [10000, 5000] }, strips, roof, R) / 10000, 0.625, 1e-9, 'two equal spans: 10/8 · q · L/2 = 0.625 q D');
  near('mellanstöd: reaction of an eaves wall / span', tributary({ exterior: true, a: [0, 0], b: [10000, 0] }, strips, roof, R) / 10000, 0.1875, 1e-9, 'two equal spans: 3/8 · q · L/2 = 0.1875 q D');
}
// rafters over purlins: continuous beams under a uniform load q = 1 (three-moment equation against beam tables)
{
  const two = continuousBeam([1, 1]), three = continuousBeam([1, 1, 1]), un = continuousBeam([2, 3]);
  near('continuous beam, 2 equal spans: moment over the support', two.M[1], -0.125, 1e-12, 'beam tables: −q L² / 8');
  near('continuous beam, 2 equal spans: inner reaction', two.R[1], 1.25, 1e-12, 'beam tables: 10/8 q L');
  near('continuous beam, 3 equal spans: end reaction', three.R[0], 0.4, 1e-12, 'beam tables: 0.4 q L');
  near('continuous beam, 3 equal spans: inner reaction', three.R[1], 1.1, 1e-12, 'beam tables: 1.1 q L');
  near('continuous beam, 3 equal spans: largest shear', three.Vmax, 0.6, 1e-12, 'beam tables: 0.6 q L');
  near('continuous beam, spans 2 + 3: moment over the support', un.M[1], -(8 + 27) / 40, 1e-12, 'three-moment equation: M = −q (L1³ + L2³) / 8 (L1 + L2)');
  near('continuous beam, spans 2 + 3: sum of the reactions', un.R.reduce((a, b) => a + b, 0), 5, 1e-12, 'statics: Σ R = q Σ L');
  // a post on a header (openings.js postOverOpening): a point load P at a on a simply supported beam, no line load
  {
    {
  // the limits of BFS 2026:9 bilaga 2 tabell 1 by hand (Atemp bound exclusive): 89.9 m², Fgeo 1.1: 20 + 88; 90 m²: 19 + 83.6; 130 m²: 18 + 79.2
  const E = rules.physics.energy_rules.bfs2026.ep_limits;
  for (const [A, want] of [[89.9, 108], [90, 102.6], [130, 97.2]]) if (Math.abs(epLimit(E, A, 1.1) - want) > 1e-9) throw new Error(`Etal limit for ${A} m²: ${epLimit(E, A, 1.1)}, expected ${want}`);
}
const S = rules.structure, L = 2000, I = (90 * 170 ** 3) / 12, E = S.timber.C24.E_0_mean, base = { cls: 'C24', b: 90, h: 170, L, uls: 0, ulsPermanent: 0, G: 0, Q: 0, psi2: 0, serviceClass: 1, duration: 'medium', limit: 300, bearing: 45 };
    const mid = beam(S, { ...base, points: [{ a: 1000, uls: 10, ulsPermanent: 10, G: 10, Q: 0 }] }), side = beam(S, { ...base, points: [{ a: 500, uls: 10, ulsPermanent: 10, G: 10, Q: 0 }] });
    const sm = (r) => r.checks.find((c) => c.check.startsWith('bending')).value, wf = (r) => r.checks.find((c) => c.check === 'final deflection').value;
    near('header with a post at midspan: bending stress', sm(mid), (10000 * L / 4) / ((90 * 170 ** 2) / 6), 1e-9, 'M = P L / 4');
    near('header with a post at L/4: bending stress', sm(side), (10000 * 500 * 1500 / L) / ((90 * 170 ** 2) / 6), 1e-9, 'M = P a b / L');
    const sh = (r) => r.checks.find((c) => c.check.startsWith('shear')).value, near0 = beam(S, { ...base, points: [{ a: 100, uls: 10, ulsPermanent: 10, G: 10, Q: 0 }] });
    near('header with a post at L/4: shear stress', sh(side), (1.5 * 7500) / (S.timber.k_cr * 90 * 170), 1e-9, 'V = P b / L, τ = 1.5 V / (kcr b h)');
    near('header with a post within h of the support: shear stress', sh(near0), (1.5 * 500) / (S.timber.k_cr * 90 * 170), 1e-9, 'EN 1995-1-1 6.1.7(3): F within h disregarded at that support; the other one has V = P a / L = 0.5 kN');
    near('header with a post at midspan: final deflection', wf(mid), (10000 * L ** 3) / (48 * E * I) * (1 + S.timber.kdef[1]), 1e-9, 'w = P L³ / 48 E I · (1 + kdef)');
  }
  // the eaves wall under rafters over one purlin per side, equal spans of D/4: 3/8 of a span (roof.js s.eavesShare)
  const strips = [{ a0: 0, a1: 10000, c0: 0, c1: 10000, eavesShare: [0.375 * 2500, 0.375 * 2500] }], roof = { ridge: 'x', overhang: 0, structure: 'ridge_beam' };
  near('purlins: load width of an eaves wall / span', tributary({ exterior: true, a: [0, 0], b: [10000, 0] }, strips, roof, rules.framing.roof) / 10000, 0.09375, 1e-9, 'two equal spans of D/4: 3/8 · D/4 = 0.09375 D');
}
// rafters with the floor as tie: a rafter pair as a three-hinged frame
near('rafter pair: thrust H, W1 = W2 = 10 kN, D 8 m, r 4 m', threeHinged({ W1: 10, W2: 10, D: 8, r: 4 }).H, 5, 1e-9, 'statics: moment about the ridge, H = (W1 + W2) D / 8r = 20 · 8 / 32');
near('rafter pair: foot reaction, W1 10, W2 6 kN', threeHinged({ W1: 10, W2: 6, D: 8, r: 4 }).VA, 9, 1e-9, 'statics: VA = (3 W1 + W2) / 4');
near('rafter pair: shear at the ridge, W1 10, W2 6 kN', threeHinged({ W1: 10, W2: 6, D: 8, r: 4 }).Vc, -1, 1e-9, 'statics: Vc = VA − W1 = (W2 − W1) / 4');
// site-built trusses: the plane truss solver on a triangle (two rafters 5 m and a tie 8 m, 10 kN at the apex)
{
  const tri = (slip) => solveTruss({ nodes: [[0, 0], [4000, 3000], [8000, 0]], members: [{ i: 0, j: 1, EA: 1e6, slip }, { i: 1, j: 2, EA: 1e6, slip }, { i: 0, j: 2, EA: 1e6, slip }], supports: [{ node: 0, x: true, z: true }, { node: 2, x: false, z: true }], loads: [[1, 0, -10000]] });
  const r = tri(0);
  near('triangle truss: force in the tie', r.N[2] / 1000, 6.667, 0.001, 'statics: H = P L / 4r = 10 · 8 / 12');
  near('triangle truss: force in a rafter', r.N[0] / 1000, -8.333, 0.001, 'statics: N = −P / (2 sin θ), sin θ = 0.6');
  near('triangle truss: deflection of the apex', -r.u[1][1], 105, 0.01, 'virtual work: P Σ n² L / EA = 10⁴ (2 · 0.694 · 5000 + 0.444 · 8000) / 10⁶');
  near('triangle truss: deflection with joint slip 0.001 mm/N per member', -tri(0.001).u[1][1], 123.33, 0.01, 'virtual work: + P Σ n² s = 10⁴ · 1.833 · 0.001');
}
// the W (Fink) truss: the middle panel of the bottom chord by the method of sections (moment about the ridge node)
{
  const g = finkGeometry({ D: 9000, tan: Math.tan(Math.PI / 6), ca: Math.cos(Math.PI / 6), ht: 170, hb: 170 }), P = 1000;
  const r = solveTruss({ nodes: g.nodes, members: g.members.map((m) => ({ ...m, EA: 1e8 })), supports: [{ node: 0, x: true, z: true }, { node: 4, x: false, z: true }], loads: [[1, 0, -P], [2, 0, -2 * P], [3, 0, -P]] });
  const [cr, zr] = g.nodes[2], want = (2 * P * (cr - g.nodes[0][0]) - P * (cr - g.nodes[1][0])) / (zr - g.nodes[5][1]);
  near('W truss 9 m, 30°: middle panel of the bottom chord', r.N[5], want, 1e-6, 'method of sections: (VA (xr − xA) − P (xr − x1)) / (zr − zb), VA = 2P');
}
// the W truss with a raised heel of 450: the same section through the middle panel (the support at the foot of the
// heel post); the end panel of the bottom chord carries nothing (node 0: the post is vertical, the support a roller
// on the other side), so the thrust of the top chord goes down the heel diagonal (node 7: the post vertical, Σ H = 0)
{
  const g = finkGeometry({ D: 9000, tan: Math.tan(Math.PI / 6), ca: Math.cos(Math.PI / 6), ht: 170, hb: 170, heel: { e: 450, hp: 170, ratio: 2, minRun: 800 } }), P = 1000;
  const r = solveTruss({ nodes: g.nodes, members: g.members.map((m) => ({ ...m, EA: 1e8 })), supports: [{ node: 0, x: true, z: true }, { node: 4, x: false, z: true }], loads: [[1, 0, -P], [2, 0, -2 * P], [3, 0, -P]] });
  const [cr, zr] = g.nodes[2], want = (2 * P * (cr - g.nodes[0][0]) - P * (cr - g.nodes[1][0])) / (zr - g.nodes[5][1]);
  near('W truss 9 m, 30°, heel 450: middle panel of the bottom chord', r.N[5], want, 1e-6, 'method of sections, VA at the foot of the heel post');
  near('W truss, heel 450: end panel of the bottom chord', r.N[11], 0, 1e-6, 'node 0: the only horizontal member');
  const ux = (k, n) => { const m = g.members[k], o = g.nodes[m.i === n ? m.j : m.i], p = g.nodes[n]; return (o[0] - p[0]) / Math.hypot(o[0] - p[0], o[1] - p[1]); };
  near('W truss, heel 450: heel diagonal takes the thrust of the top chord', r.N[15] * ux(15, 7), -r.N[0] * ux(0, 7), 1e-6, 'node 7 (top of the post): the post is vertical, Σ H = 0 between top chord and diagonal');
}
// the double W truss, 12 m, 30°, unit load per panel point: the middle panel of the bottom chord by a section beside the
// ridge (moment about the ridge node), and a web that ends alone under the top chord by equilibrium across the chord
{
  const g = doubleWGeometry({ D: 12000, tan: Math.tan(Math.PI / 6), ca: Math.cos(Math.PI / 6), ht: 170, hb: 170 }), P = 1000;
  const r = solveTruss({ nodes: g.nodes, members: g.members.map((m) => ({ ...m, EA: 1e8 })), supports: [{ node: 0, x: true, z: true }, { node: 6, x: false, z: true }], loads: [1, 2, 3, 4, 5].map((n) => [n, 0, -P]) });
  const [cr, zr] = g.nodes[3], arm = (n) => cr - g.nodes[n][0], want = (2.5 * P * arm(0) - P * (arm(1) + arm(2))) / (zr - g.nodes[8][1]);
  near('double W truss 12 m, 30°: middle panel of the bottom chord', r.N[8], want, 1e-6, 'method of sections: (VA a0 − P (a1 + a2)) / (zr − zb), VA = 2.5 P');
  const [p, q] = [g.nodes[1], g.nodes[7]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), across = ((q[0] - p[0]) * -0.5 + (q[1] - p[1]) * Math.cos(Math.PI / 6)) / L;
  near('double W truss: the first web', r.N[11], (P * Math.cos(Math.PI / 6)) / across, 1e-6, 'node 1, Σ F across the top chord: P cos 30° against the web');
}
// the straight stair: 2742 mm floor to floor; 14 risers (195.9) need a going of 250 and give 2h + d = 641.8 > 630,
// so 15 risers of 182.8 with the shortest going 250 (2h + d = 615.6) – hand calculation with the rules of stairs.js
{
  const F = flight(2742, rules.framing.house.storey.stairs);
  near('stair 2742: risers', F.n, 15, 0, 'hand calculation: 2742 / 15 = 182.8 (14 risers break 2h + d ≤ 630)');
  near('stair 2742: going', F.d, 250, 0, 'BBR 8:232 allmänt råd: going ≥ 250; 600 − 2 · 182.8 = 234 < 250');
  near('stair 2742: step length', F.step, 2 * 2742 / 15 + 250, 1e-9, '2 · rise + going (practice 600–630)');
  const G = flight(2900, rules.framing.house.storey.stairs);
  near('stair 2900: risers', G.n, 16, 0, 'hand calculation: 15 × 193.3 gives 2h + 250 = 636.7 > 630, so 16 × 181.25 with going 250 (2h + d 612.5)');
  near('stair 2900: run', G.run, 3750, 0, '15 treads × 250');
}
// the plane frame (collar ties): a simply supported beam by hand, and a three-hinged rafter pair against its formula
{
  const E = 11000, A = 45 * 220, I = (45 * 220 ** 3) / 12;
  const f = solveFrame({ nodes: [[0, 0], [4000, 0]], elements: [{ i: 0, j: 1, E, A, I, qz: 2 }], supports: [{ node: 0, x: true, z: true }, { node: 1, z: true }] });
  near('frame: simply supported, midspan moment (Nmm)', f.el[0].M(2000), 2 * 4000 ** 2 / 8, 1e-6, 'q L² / 8');
  near('frame: simply supported, midspan deflection (mm)', -f.el[0].w(2000), (5 * 2 * 4000 ** 4) / (384 * E * I), 1e-9, '5 q L⁴ / 384 E I');
  const r = 3500 * Math.tan((40 * Math.PI) / 180);
  const g = solveFrame({ nodes: [[0, 0], [3500, r], [7000, 0]], elements: [{ i: 0, j: 1, E, A, I, qz: 3, hingeJ: true }, { i: 1, j: 2, E, A, I, qz: 1.5, hingeI: true }], supports: [{ node: 0, x: true, z: true }, { node: 2, x: true, z: true }] });
  const th = threeHinged({ W1: 3 * 3500, W2: 1.5 * 3500, D: 7000, r });
  near('frame: three-hinged pair, thrust (N)', g.R[0][0], th.H, 1e-6, 'H = (W1 + W2) D / 8 r (tieroof.js threeHinged)');
  near('frame: three-hinged pair, foot reaction (N)', g.R[0][1], th.VA, 1e-6, 'VA = (3 W1 + W2) / 4');
  near('frame: three-hinged pair, moment at the ridge hinge', g.el[0].Mj, 0, 1e-3, 'a hinge carries no moment');
}
// a bolt M12 in single shear, 45 + 45 C24, the force along the grain of one member and at 40° to the other
{
  const b = boltRow(rules.structure, { cls1: 'C24', cls2: 'C24', t1: 45, t2: 45, a1: 0, a2: 40, d: 12, n: 1, serviceClass: 1, duration: 'medium' });
  near('bolt M12, 45/45 C24 at 0°/40°: Fv,Rk (kN)', b.Fk, 5.134, 0.002, 'EN 1995-1-1 (8.6c) by hand: fh,0 25.26, fh,40 20.72, β 0.820 → 5.134 kN');
}
// the pull at the ends of two sheathed panels: 10 kN shared 3 : 1 over 2.4 and 1.2 m, 2.4 m high, only their own weight
{
  const g = rules.structure.dead_loads.wall * 2.4, h = { H: 2400, rules, project: {}, loads: {}, lineLoads: () => ({ G: 0 }) };
  const x = holdDown(h, [{ wall: { id: 'a' }, p: 2400, r: 6 }, { wall: { id: 'b' }, p: 1200, r: 2 }], 10);
  near('hold-down of a panel 2.4 m wide (kN)', x.T, 7.5 * 2.4 / 2.4 - 0.9 * g * 1.2, 1e-9, 'EN 1995-1-1 9.2.4.2: F = Fv h / b, less 0.9 × half the weight; the narrow one: 2.5 × 2 − 0.9 g 0.6');
}
// two storeys: the upper wall weighs 1.4 kN/m with its roof and pulls 3 kN net of it (or 0 when it is held down); the lower
// panel of 2 m, 10 kN, 2.4 m high, carries that weight and 1 kN/m of floor. The upper weight counts once, in the 3 kN
{
  const g = rules.structure.dead_loads.wall * 2.4, h = { H: 2400, rules, project: {}, loads: {}, lineLoads: () => ({ G: 2.4, up: 1.4 }) }, list = [{ wall: { id: 'a' }, p: 2000, r: 1 }];
  near('hold-down of the ground storey under a pulled wall (kN)', holdDown(h, list, 10, () => 3).T, 10 * 2.4 / 2 + 3 - 0.9 * (1 + g) * 1, 1e-9, 'moments about the end of the panel: F h / b + 3 − 0.9 (floor + own wall) b / 2');
  // the same with 1.2 kN/m² of suction on 3 m of roof, 0.5 m of it not on the wall above
  const lifted = { ...h, lineLoads: () => ({ G: 2.4, up: 1.4, roof: 3, own: 0.5 }) };
  near('hold-down with the suction on the roof (kN)', holdDown(lifted, list, 10, () => null, 1.2).T, 10 * 2.4 / 2 - (0.9 * (2.4 + g) - 3.6) * 1, 1e-9, 'the suction comes off the weight');
  near('hold-down with the suction on the roof, the wall above pulls 3 kN (kN)', holdDown(lifted, list, 10, () => 3, 1.2).T, 10 * 2.4 / 2 + 3 - (0.9 * (1 + g) - 0.6) * 1, 1e-9, 'only the suction that the pull above has not got');
  near('hold-down of the ground storey without a panel above (kN)', holdDown(h, list, 10, () => null).T, 10 * 2.4 / 2 - 0.9 * (2.4 + g) * 1, 1e-9, 'the whole weight on the panel holds it down');
}
// a partition holds its panel down with its own weight, 0.22 kN/m², not with the 0.5 of an insulated wall
{
  const h = { H: 2500, rules, project: {}, loads: {}, lineLoads: () => ({ G: 0 }) };
  near('hold-down of a partition (kN)', holdDown(h, [{ wall: { id: 'i', exterior: false }, p: 2000, r: 1 }], 5).T, 5.755, 1e-3, 'by hand: 5 · 2.5 / 2 − 0.9 · 0.22 · 2.5 · 2 / 2 = 6.25 − 0.495');
}
// a box of 4 × 8 m open at one end: 15.24 kN along x on the one wall at y = 4 m; the couple of 60.96 kNm goes into the long
// walls, 4 m apart: 15.24 kN each, against each other. Then four equal walls, the wind 1 m out of the middle
{
  const box = [{ dir: 'x', at: 4, r: 20 }, { dir: 'y', at: -2, r: 6 }, { dir: 'y', at: 2, r: 6 }], w = wallShares(/** @type {any} */ (box), { dir: 'x', F: 15.24, centre: 0 });
  near('twist: the wall along the wind (kN)', w.shares[0].force, 15.24, 1e-9, 'F · r / R, one wall');
  near('twist: a wall across the wind (kN)', w.shares[1].force, 15.24, 1e-9, 'by hand: 15.24 · 4 m / 4 m');
  near('twist: the two walls across the wind work against each other (kN)', w.shares[1].signed + w.shares[2].signed, 0, 1e-9, 'equilibrium across the wind');
  const sq = [{ dir: 'x', at: -5, r: 10 }, { dir: 'x', at: 5, r: 10 }, { dir: 'y', at: -5, r: 10 }, { dir: 'y', at: 5, r: 10 }], q = wallShares(/** @type {any} */ (sq), { dir: 'x', F: 20, centre: 1 });
  near('twist: four equal walls, the worst along the wind (kN)', Math.max(...q.shares.map((x) => x.force)), 11, 1e-9, 'by hand: 10 + 20 · 1 · 10 · 5 / (4 · 10 · 25)');
}
// a plate of 12 m under 3 kN/m on walls at its ends and in the middle that hold 9, 18 and 9 kN
near('shear in the ceiling plate (kN)', Math.max(...plateShear({ lo: 0, hi: 12, w: 3, walls: [{ at: 0, F: 9 }, { at: 6, F: 18 }, { at: 12, F: 9 }] }).map((x) => x.V)), 9, 1e-9, 'by hand: 3 · 6 − 9');
// a mono-pitch roof of 10° at 0.5 of the way between 5° and 15°, 12 m along the high edge, 10 m deep, 4 m high: e = 8, strip 0.8 m
{
  const w = monoWind([[5, -2.3, -1.3, -0.8], [15, -2.5, -1.3, -0.9]], 10, { b: 12, d: 10, h: 4 });
  near('mono-pitch roof: cpe of the strip along the high edge', w.edge, -1.6667, 1e-4, 'by hand: F −2.4 over 4 of 12 m, G −1.3 over 8');
  near('mono-pitch roof: mean cpe', w.mean, -0.9153, 1e-4, 'by hand: (1.6667 · 0.8 + 0.85 · 9.2) / 10');
  near('mono-pitch roof: even cpe with the same reaction at the high wall', w.high, -0.9754, 1e-4, 'by hand: 0.85 + 0.8167 · 0.8 · (1 − 0.04) / 5');
}
// a beam with two point loads (a truss lands off the middle): by hand, L = 2 m, 10 kN at 0.5 m and 6 kN at 1.5 m:
// R = 7.5 + 1.5 = 9.0 kN, M under the first load 9.0 · 0.5 = 4.5 kNm
{
  const P = (a, uls) => ({ a, uls, ulsPermanent: 0, G: 0, Q: 0 });
  const r = beam(S, { cls: 'C24', b: 90, h: 195, L: 2000, uls: 0, ulsPermanent: 0, G: 0, Q: 0, psi2: 0, serviceClass: 1, duration: 'medium', limit: 300, bearing: 45, points: [P(500, 10), P(1500, 6)] });
  near('two point loads: support reaction (kN)', r.reaction, 9, 1e-9, 'by hand: 10 · 0.75 + 6 · 0.25');
  near('two point loads: bending stress', r.checks[0].value, 4.5e6 / ((90 * 195 ** 2) / 6), 1e-6, 'by hand: M = 9.0 · 0.5 = 4.5 kNm');
  // 20 kN at 150 mm: within h of the left support, no shear there; the right one still gets 20 · 0.15 / 2 = 1.5 kN
  const n = beam(S, { cls: 'C24', b: 90, h: 195, L: 2000, uls: 0, ulsPermanent: 0, G: 0, Q: 0, psi2: 0, serviceClass: 1, duration: 'medium', limit: 300, bearing: 45, points: [P(150, 20)] });
  near('a point load close to a support: shear stress', n.checks[1].value, (1.5 * 1500) / (0.67 * 90 * 195), 1e-6, 'EN 1995-1-1 6.1.7 (3) by hand: V = 1.5 kN at the other support');
}
// a sheathed piece of 2000 mm in a wall 2500 high: sheets of 1200 and 800; b0 = 1250, both narrower:
// 1200 · 0.96 + 800 · 0.64 = 1664; a piece of 1700: 1152, its rest of 500 is under h / 4 = 625 and counts for nothing
{
  const h = (len) => ({ H: 2500, rules, openings: new Map(), walls: [], len }), wall = (len) => ({ id: 'a', a: [0, 0], b: [len, 0], u: [1, 0], len, ends: [{ ext: () => 0 }, { ext: () => 0 }], layers: [{ kind: 'frame', role: 'loadbearing', stud: '45x195', p: 0, q: 195 }] });
  for (const [len, want] of [[2000, 1664], [1700, 1152]]) near(`racking length of a piece of ${len} mm`, panels(h(len), wall(len), 600)[0]?.eff ?? 0, want, 1e-6, 'EN 1995-1-1 9.2.4.2 (2), (4), per sheet, by hand');
}
{
  // notches, splitting, lateral buckling, nails and screws, snow drift (docs/structural-review.md, R35 and on)
  near('kv of a notch 115 in 315 glulam', notchFactor({ h: 315, hef: 200, x: 150, kn: 6.5 }), 0.41, 0.005, 'Svenskt Trä, Dimensionering av träkonstruktioner del 3, exempel 3.3');
  near('kv of a notch 35 in 220, x 30', notchFactor({ h: 220, hef: 185, x: 30 }), 5 / (Math.sqrt(220) * (Math.sqrt(0.840909 * 0.159091) + (0.8 * 30 / 220) * Math.sqrt(1 / 0.840909 - 0.840909 ** 2))), 1e-4, 'EN 1995-1-1 (6.62)');
  near('compression at 50° to the grain, kc90 1.5 (N/mm²)', compressionAt(21, 2.5, 1.5, 50), 5.677, 0.001, 'EN 1995-1-1 (6.16) by hand');
  near('splitting of 45 × 220 at its middle, medium (kN)', splitting(S, { b: 45, h: 220, he: 110, serviceClass: 1, duration: 'medium' }), 5.750, 0.001, 'EN 1995-1-1 (8.4) by hand: 14 · 45 √(110 / 0.5) · 0.8 / 1.3');
  near('kcrit 45 × 220 held every 3000', lateral(S.timber.C24, { b: 45, h: 220, held: 3000 }), 0.6668, 0.001, 'EN 1995-1-1 (6.32), (6.34) by hand: σcrit 16.92, λ 1.191');
  near('screw ø6 through 45 into 35, medium (kN)', shearOf(S, { cls: 'C24', ...S.fasteners.structural_screw_6, t1: 45, t2: 35, serviceClass: 1, duration: 'medium' }), (1307.2 * 0.8) / 1.3 / 1000, 0.001, 'EN 1995-1-1 (8.6e) by hand: 1307 N; no rope effect with the thread under 6 d deep, 8.7.2 (3)');
  near('plain nail 2.8 pulled out of 27 mm (kN, characteristic × kmod / γ)', pullOf(S, { cls: 'C24', d: 2.8, dh: 6, pen: 27, serviceClass: 2, duration: 'medium' }), (76.07 * 0.8) / 1.3 / 1000, 1e-4, 'EN 1995-1-1 (8.24), (8.26), 8.3.2 (7) by hand');
  const d = drift(S, { sk: 2.5, h: 2.5, b1: 10, b2: 6 });
  near('snow drift: μ2 beside a building 2.5 m higher', d.mu, 2.0, 1e-9, 'EN 1991-1-3 (5.8): (10 + 6) / 5 = 3.2, at most 2 · 2.5 / 2.5');
  near('wind and snow on a slope of 30° against snow alone', roofWind(S, { g: 0.5, s: 2, psi0: 0.7, pitch: 30, qp: 0.6, serviceClass: 1 }).k, 0.9511, 0.001, 'EN 1990 (6.10b) by hand: snow 2.70, with the wind 2.889 kN/m², kmod 0.8 / 0.9');
}
{
  // floor heating and groundwork
  const FH = rules.physics.floor_heating, FR = rules.structure.foundation.frost;
  near('floor heating in the slab, c/c 200, no covering (W/m²K)', outputPerK(FH, 'slab', 200, 'none'), 96.4 / 22.2, 0.005, 'Uponor TI Klett p. 11, su 65: 96.4 W/m² at 22.2 K');
  near('the same with 14 mm parquet (W/m²K)', outputPerK(FH, 'slab', 200, 'wood'), (4.34 * (1 / 10.8 + 0.065 / 1.2)) / (1 / 10.8 + 0.065 / 1.2 + 0.08), 1e-6, 'factor aB of EN 1264-2 by hand: 4.34 · 0.1468 / 0.2268 = 2.81');
  near('floor heating on a timber floor with 22 mm parquet (W/m²K)', outputPerK({ ...FH, coverings: { p: { R: 0.13 } } }, 'timber', 200, 'p'), 86.9 / 25.3, 0.01, 'Uponor TI Tignum 17: 86.9 W/m² at 25.3 K');
  near('floor surface at 50 W/m² in a room of 21 °C', surfaceTemperature(50, 21), 25.79, 0.01, 'EN 1264-2: q = 8.92 (θF − θi)^1.1 by hand');
  near('floor surface at 100 W/m² in a room of 20 °C', surfaceTemperature(100, 20), 29, 0.02, 'EN 1264-2: the limit of 100 W/m² belongs to 9 K');
  near('extra loss of a heated floor (W/K)', extraLoss(0.1, 100, 4), 2.5, 1e-9, 'by hand: 0.1 · 100 / 4');
  near('radiator type 22, 1 m, water 45/35 °C, room 20 °C (W)', radiatorOutput(1470, 50, 1.327, 20), 435.7, 0.5, 'EN 442 by hand: 1470 · 0.4^1.327 = 1470 · 0.2964');
  near('flow for 1000 W and a drop of 5 K (l/min)', flow(1000, 5), 2.866, 0.001, 'by hand: 1000 / (4186 · 5) · 60');
  near('pressure loss of 100 m of pipe 17 × 2.0 at 2 l/min, without bends (kPa)', pressureLoss({ ...FH.pipe, bends: 1 }, 2, 100000), 9.30, 0.01, 'by hand: v 0.2511 m/s, Re 4535, λ 0.3164 / Re^0.25 = 0.03856, 0.03856 · 7692 · 994 · 0.251² / 2');
  const f = frostInsulation({ ...FR, H0_by_fgeo: [[0, 1.6], [2, 1.6]] }, 1);
  near('frost insulation, H0 1.6 m: width along the sides (mm)', f.side, 800, 1e-9, 'Grundboken p. 56–57: H0 / 2');
  near('frost insulation, H0 1.6 m: width at the corners (mm)', f.corner, 1200, 1e-9, 'Grundboken p. 56–57: 0.75 H0');
  near('bars for a run of 12 m from 6 m stock, laps 720 (mm)', lapped(12000, 6000, 720), 13440, 1e-9, 'by hand: 3 pieces, 2 laps');
}
{
  // the foundation on a sloping plot
  near('Φ of a block wall 290 thick and 2000 high', masonryPhi(2000, 290, 2000 / 450), 0.8763, 0.0005, 'EN 1996-1-1 annex G by hand: A1 0.9, λ 0.2181, u 0.2310, 0.9 · 0.9737');
  near('unreinforced pier 200 × 200, 1500 high, C25 (kN)', plainPier({ N: 1, b: 200, h: 200, L: 1500, ...S.foundation.concrete, f_ck: 25 })[0].limit, 383.6, 0.1, 'EN 1992-1-1 12.6.5.2 by hand: e 23.75, φ 1.14 · 0.7625 − 0.15 = 0.7193, · 40000 · 13.33');
}
{
  // the basement: earth at rest, the concrete wall, its footing, uplift and the heat through it
  const E = S.foundation.earth, e = earthAtRest(E, 2000), F = S.foundation.reinforced, by = 'SS-EN 1997-1 9.5.2 by hand: K0 = 1 − sin 30° = 0.5';
  near('earth at rest on a wall of 2 m, moment at its foot (kNm/m)', e.MG, 12, 1e-9, `${by}, 0.5 · 18 · 2²/2 = 18 kN/m at 2/3 m`);
  near('5 kN/m² on the ground beside it, moment at its foot (kNm/m)', e.MQ, 5, 1e-9, `${by}, 0.5 · 5 · 2 = 5 kN/m at 1 m`);
  near('ø12 c/c 300 at d 154 (kNm/m)', bendingRd({ d: 154, dia: 12, cc: 300, f_yd: F.f_yd }), 22.73, 0.01, 'EN 1992-1-1 6.1 by hand: 377 mm² · 435 · 0.9 · 154');
  near('shear without links at d 154, C25 (kN/m)', shearRd({ b: 1000, d: 154, As: 377, f_ck: F.f_ck }), 76.2, 0.1, 'EN 1992-1-1 6.2.2 by hand: k 2, v_min 0.035 · 2^1.5 · √25 = 0.495 N/mm² over 0.439');
  const W = basementWall({ h: 2000, H: 2000, t: 200, cover: 40, dia: 12, cc: 300, across: 300, N: 0, F, E: { ...E, compaction: undefined }, g: 1, q: 0 });
  const C = compaction(E), P = basementWall({ h: 2000, H: 2000, t: 200, cover: 40, dia: 12, cc: 300, across: 300, N: 0, F, E, g: 1, q: 1 });
  near('push of a plate of 100 kg and 15 kN, 0.45 wide and 0.4 off the wall (kPa)', C.s, 10.68, 0.01, 'Ingold by hand: p = 15.98 / 0.45 = 35.5 kN/m, 0.45 / 0.85 · √(2 · 35.5 · 18 / π)');
  near('the depth where it is reached (m)', C.z, 0.2967, 0.0005, 'by hand: 0.5 · 10.68 / 18');
  near('the wall of 2 m with that plate, moment at its foot (kNm/m)', P.M, 20.52, 0.05, 'by hand: 12 + 5 of the earth and the load beside it, 3.5 where the plate presses more than both (0.09 to 0.91 m deep, at most 5.5 kPa)');
  near('the same wall held at its top as well, moment between (kNm/m)', W.Mi, 4.619, 0.03, 'a triangle on two supports by hand: 18 · 2²/(9√3)');
  const [f] = footingCases([{ name: '', M: 10, loads: [[20, 350], [8.4, 700], [9, 125]] }], 1400);
  near('pressure under a footing of 1.4 m out of the middle (kPa)', f.su, 29.13, 0.01, 'EN 1997-1 annex D by hand: 37.4 kN at 641.8 mm, e −58.2, B′ 1283.7');
  near('water that lifts 100 mm of concrete (m)', floats(2.4, 1, E.water_kn_m3), 0.216, 1e-9, '0.9 · 2.4 / 10 by hand');
  // a footing of 1.2 m under a wall of 2.467 m on the high side of a slope: its own height and its own earth together
  const [x] = footingCases([{ name: '', M: 10.767 * 1.2285 + 4.651 * 1.365, loads: [[0.2 * 24 * 2.467, 350], [1.2 * 0.25 * 24, 600], [0.25 * 18 * 1.929, 125]] }], 1200);
  near('tipping of a basement footing of 1.2 m on the high side, before the plate (e / B)', x.e / 1200, 0.3755, 0.001, 'by hand: 19.58 kNm and 27.7 kN per m, at 1051 mm from the outer edge; at most 0.333');
  const u = uBasement({ A: 100, P: 40, w: 0.3, Uf: 0.19, Rf: 2.8, Rw: 2.9, lambda: 2, Rsi: 0.17, RsiW: 0.13, Rse: 0.04, z: 1.5, h: 0.8, Uw: 3.5, n: 0.3, V: 230 });
  near('U of a floor over an unheated basement', u.U, 0.17108, 5e-5, 'EN ISO 13370 9.3–9.4 by hand: B′ 5, dt 6.32, Ubf 2/9.355 = 0.2138, Ubw 0.2601, 21.4 + 15.6 + 112 + 22.8 W/K');
}
{
  // beam on an elastic bed (the slab edge): the closed solutions of Hetényi. A beam 500 × 300, E 31 000, bed 0.02 N/mm³, P 60 kN
  const EI = (31000 * 500 * 300 ** 3) / 12, k = 0.02 * 500, b = (k / (4 * EI)) ** 0.25, P = 60, L = 3000, l = b * L, src = 'Hetényi, Beams on Elastic Foundation', big = (a) => Math.max(...a), at = (u, len) => onBed([{ L: len, points: [{ u, G: P, Q: 0 }], segs: [] }], { EI, k })[0];
  const inf = at(10000, 20000), semi = at(0, 20000), fin = at(L / 2, L), den = Math.sinh(l) + Math.sin(l);
  near('elastic bed, long beam, load in the middle: pressure (kN/m)', big(inf.pG), 500 * P * b, 0.05, `${src}: P·β/2`);
  near('elastic bed, long beam, load in the middle: moment (kNm)', big(inf.MG), P / (4 * b) / 1000, 0.05, `${src}: P/4β`);
  near('elastic bed, long beam, load at its end: pressure (kN/m)', semi.pG[0], 2000 * P * b, 0.1, `${src}: 2·P·β`);
  near('elastic bed, long beam, load at its end: moment (kNm)', Math.min(...semi.MG), (-0.3224 * P) / b / 1000, 0.1, `${src}: 0.3224·P/β`);
  near('elastic bed, beam of 3 m, load in the middle: pressure (kN/m)', big(fin.pG), (500 * P * b * (Math.cosh(l) + Math.cos(l) + 2)) / den, 0.05, `${src}: finite beam`);
  near('elastic bed, beam of 3 m, load in the middle: moment (kNm)', big(fin.MG), ((P / (4 * b) / 1000) * (Math.cosh(l) - Math.cos(l))) / den, 0.05, `${src}: finite beam`);
  const ring = [8000, 6000, 8000, 6000].map((x, i) => ({ L: x, points: i ? [] : [{ u: 0, G: P, Q: 0 }], segs: [] }));
  near('elastic bed, closed ring, load at a corner: pressure (kN/m)', onBed(ring, { EI, k, ring: true })[0].pG[0], 1000 * P * b, 0.05, 'two semi-infinite beams share the load: P·β');
  const r = overSupports({ L: 4000, at: [0, 2000, 4000], points: [], segs: [{ u0: 0, u1: 4000, q: 10 }] });
  near('beam over three supports 2 m apart, 10 kN/m: moment (kNm)', Math.abs(r.M), 5, 0.01, 'q·L²/8'); near('the same: reaction in the middle (kN)', r.R[1], 25, 0.01, '1.25·q·L');
}
console.log(rows.join('\n'));

if (fails.length) { console.log(`calc-check: ${fails.length} failure(s)`); process.exit(1); }
console.log(`calc-check: ${rows.length} cases ok`);
