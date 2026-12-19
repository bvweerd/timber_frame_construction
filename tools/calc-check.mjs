// npm run calc-check: the calculation core against values from the standards and hand calculations
// (docs/calc-check.md). Each case: what, the expected value with its source, the tolerance.
import { rules } from './lib.mjs';
import { mu1, snow, lineLoad, peakPressure } from '../app/js/structure/loads.js';
import { beam, stud } from '../app/js/structure/timber.js';

const S = rules.structure, fails = [], rows = [];
const near = (name, got, want, tol, source) => {
  const ok = Math.abs(got - want) <= tol;
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(3)} (expected ${+want.toFixed(4)} ± ${tol}; ${source})`);
  if (!ok) fails.push(name);
};

// snow: shape coefficient of a pitched roof (EN 1991-1-3 table 5.2) and s = mu1 · Ce · Ct · sk
for (const [a, m] of [[15, 0.8], [27, 0.8], [30, 0.8], [45, 0.4], [60, 0]]) near(`mu1(${a}°)`, mu1(a), m, 1e-9, 'EN 1991-1-3 table 5.2');
near('s for sk 2.0 at 27°', snow(S, 2.0, 27).s, 1.6, 1e-9, 'EN 1991-1-3 5.2: 0.8 · 1 · 1 · 2.0');
near('psi0 of snow for sk 2.0', snow(S, 2.0, 27).psi0, 0.7, 1e-9, 'EKS 13 tabell B-1');

// wind: exposure factor ce(z) = qp / qb read from EN 1991-1-4 figure 4.2 (co = 1, kI = 1)
const qb = (vb) => (0.5 * S.wind.rho * vb * vb) / 1000;
for (const [terrain, z, ce] of [['II', 5, 1.9], ['II', 10, 2.35], ['III', 10, 1.7], ['IV', 20, 1.7], ['0', 10, 2.95]]) {
  near(`ce(${z} m, terrain ${terrain})`, peakPressure(S, 24, terrain, z).qp / qb(24), ce, 0.08, 'EN 1991-1-4 figure 4.2 (read from the graph)');
}
near('qb for vb 24 m/s', qb(24), 0.36, 1e-9, 'EN 1991-1-4 (4.10): ½ · 1.25 · 24² = 360 N/m²');

// load combination (EN 1990 6.10a/b with EKS, safety class 2): G 1, Q 1 kN/m² over 1 m
const L = lineLoad(S, { g: 1, q: 1, width: 1000, safetyClass: 2 });
near('ULS line load, G = Q = 1 kN/m', L.uls, 0.91 * (1.2 + 1.5), 1e-9, 'EN 1990 6.10b, EKS: γd (1.2 G + 1.5 Q)');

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

console.log(rows.join('\n'));

if (fails.length) { console.log(`calc-check: ${fails.length} failure(s)`); process.exit(1); }
console.log(`calc-check: ${rows.length} cases ok`);
