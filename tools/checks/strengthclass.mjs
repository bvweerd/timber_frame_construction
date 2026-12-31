// The strength class of the timber in the calculations (Catalog.calcClass): that of the catalogue for the section, for
// the member and for the plate it bears on. 45 × 45 and 45 × 70 are sold as C14; an ungraded or unknown section is
// taken as C14, the lowest class, and a formula without a class is an error.
import fs from 'node:fs';
import path from 'node:path';
import { cat, project, rules, run, ROOT } from './shared.mjs';
import { shearOf, pullOf, sheetNail } from '../../app/js/structure/screws.js';
import { nailRk } from '../../app/js/structure/nailplate.js';
import { beam } from '../../app/js/structure/timber.js';

const S = rules.structure;
const near = (a, b, d = 0.005) => Math.abs(a - b) <= d;
const TEMPLATES = Object.entries(project).filter(([, f]) => typeof f === 'function' && f.length === 0).flatMap(([k, f]) => { try { return f()?.building ? [k] : []; } catch { return []; } });

/** What the texts and the numbers of the strength results say of 45 × d timber, against the catalogue. */
function wrong(m) {
  const out = [], treated = (s) => (/treated/.test(s) ? ['treated'] : ['structural']);
  for (const r of m.strength) {
    const said = [...`${r.section}`.matchAll(/\b45 × (\d+) (C\d\d)\b/g)];
    for (const [, d, c] of said) if (c !== cat.calcClass(`45x${d}`, treated(r.section))) out.push(`${r.member}: ${r.section} – the catalogue has 45x${d} as ${cat.calcClass(`45x${d}`, treated(r.section))}`);
    // the bearing on the bottom plate is calculated with fc,90,k of the class: the limit is kc,90 · kmod · fc,90,k / γM
    if (said.length !== 1 || r.kind !== 'stud') continue;
    const T = S.timber, c = T[cat.calcClass(`45x${said[0][1]}`)], kmods = Object.values(T.kmod[1]);
    for (const x of r.checks.filter((q) => /bearing on the bottom plate/.test(q.check))) {
      const k = (x.limit * c.gamma_M) / (T.k_c_90.continuous.solid * c.f_c_90_k);
      if (!kmods.some((v) => near(v, k, 0.01))) out.push(`${r.member}: ${r.section}, limit ${x.limit} N/mm² in bearing is not of the class of the plate`);
    }
  }
  for (const x of m.messages) for (const [, d, c] of x.text.matchAll(/\b45 × (\d+) (C\d\d)\b/g)) if (c !== cat.calcClass(`45x${d}`, treated(x.text))) out.push(`message: ${x.text.slice(0, 140)}`);
  return out;
}

/** @type {[string, (fail: (text: string) => void) => any][]} */
export const checks = [
  ['strength class: none is written in the code, the catalogue says it', (fail) => {
    const walk = (/** @type {string} */ d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
    for (const f of walk(path.join(ROOT, 'app/js'))) {
      if (f.endsWith('core/preload.js')) continue;
      const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, ' ')).split('\n').map((l) => l.replace(/(^|\s)\/\/ .*$|^\s*\/\/.*$/, ''));
      code.forEach((l, i) => { if (/\b(C(14|16|18|24|30)|GL\d\d[ch]?)\b/.test(l) && !/LOWEST_CLASS = 'C14'/.test(l)) fail(`${path.relative(ROOT, f)}:${i + 1}: ${/.{0,40}\b(C(14|16|18|24|30)|GL\d\d[ch]?)\b.{0,20}/.exec(l)?.[0]}`); });
    }
  }],
  ['strength class: of a section by the catalogue, the lowest where none is stated', (fail) => {
    for (const [s, c, g] of /** @type {[string, string, string[]?][]} */ ([['45x45', 'C14'], ['45x70', 'C14'], ['45x95', 'C24'], ['45x220', 'C24'], ['45x120', 'C14', ['treated']], ['45x145', 'C24', ['treated']], ['45x133', 'C14']])) if (cat.calcClass(s, g) !== c) fail(`${s}: ${cat.calcClass(s, g)}, not ${c}`);
    const low = Object.entries(S.timber).filter(([, v]) => v?.f_m_k).sort(([, a], [, b]) => a.f_m_k - b.f_m_k)[0][0];
    if (low !== cat.calcClass('no such section')) fail(`the lowest class of the rules is ${low}`);
    const o = { serviceClass: 1, duration: 'medium' }, throws = (/** @type {() => any} */ f, /** @type {string} */ what) => { try { f(); } catch { return; } fail(`${what} calculates without a strength class`); };
    throws(() => shearOf(S, /** @type {any} */ ({ d: 4.3, fu: 900, t1: 45, t2: 35, ...o })), 'shearOf');
    throws(() => pullOf(S, /** @type {any} */ ({ d: 2.8, dh: 6, pen: 27, ...o })), 'pullOf');
    throws(() => /** @type {any} */ (nailRk)(S), 'nailRk');
  }],
  ['strength class: screws and nails in C14 hold less (EN 1995-1-1 8.2.2, by hand)', (fail) => {
    // ø6 (d_ef 4.3) through 45 into 35: fh,k = 0.082 · 290 · 4.3^-0.3 = 15.35 N/mm², My,k 11 978 Nmm, mode (c) 1108 N
    const v = shearOf(S, { cls: 'C14', ...S.fasteners.structural_screw_6, t1: 45, t2: 35, serviceClass: 1, duration: 'medium' });
    if (!near(v, (1108.3 * 0.8) / 1.3 / 1000, 0.002)) fail(`a screw in C14: ${v} kN`);
// a gypsum screw ø3.9 through 12.5: β = 0.082 · ρk · 3.9^-0.3 / 10.1 = 1.888 (C24), 1.565 (C14), My 6195 Nmm: (8.6 d) 0.965,
    // (8.6 f) 0.966; a nail ø2.8 through plywood 15: β 0.637 and 0.528, (8.6 d) 0.954, (8.6 f) 0.942
    for (const [x, by] of [[S.racking.sheets.gypsum.nail, 0.965], [S.site_truss.nail_in, 0.942]]) if (!near(sheetNail(S, 'C14', x), by, 0.0015) || sheetNail(S, 'C24', x) !== 1 || sheetNail(S, 'GL30c', x) !== 1) fail(`a nail through a sheet in C14: ${sheetNail(S, 'C14', x)}, by hand ${by}`);
  }],
  ['strength class: the top plate under a joist in its own class', (fail) => {
    const o = { cls: 'C24', b: 45, h: 220, L: 3500, uls: 3, ulsPermanent: 1, G: 1, Q: 1, psi2: 0.3, serviceClass: 1, duration: 'medium', limit: 300, bearing: 33 };
    // by hand: R = 3 · 3.5 / 2 = 5.25 kN on (45 + 60) · 33 mm² = 1.515 N/mm², against 1.25 · 0.8 · 2.0 / 1.3 = 1.538
    const x = beam(S, { ...o, onto: { cls: 'C14' } }).checks.find((c) => /top plate/.test(c.check));
    if (!x || !near(x.value, 1.515) || !near(x.limit, 1.538)) fail(`the plate: ${JSON.stringify(x)}`);
    const p = project.twoStorey(); for (const w of p.building.walls) if (!w.exterior) delete w.buildUp;   // interior_70 under the joists
    const j = run(p, cat, rules).model.strength.find((r) => /^Floor joists of the upper storey/.test(r.member));
    if (!j?.checks.some((c) => /top plate, C14/.test(c.check))) fail('the joists on a wall of 45 × 70: its top plate is not checked as C14');
  }],
  ['strength class: the studs under purlin post A2 on 45 × 70 (EN 1995-1-1 6.3.2, 6.1.5, by hand)', (fail) => {
    // C14, L 2410: λrel 2.215, kc 0.186; fc,0,d 0.8 · 16 / 1.3 = 9.85, fc,90,d 0.8 · 2.0 / 1.3 = 1.23 N/mm². N = 38.3 kN:
    // 5 studs 133 % in buckling and 125 % in bearing, 6 studs 111 %, 7 studs 95 %
    const m = run(project.storeyAndHalfPurlins(), cat, rules).model, r = m.strength.find((x) => /^Studs under purlin post A2 on wall j1 \(from the upper storey\)/.test(x.member));
    const n = Number(/^(\d+) × 45 × 70 C14/.exec(r?.section ?? '')?.[1]), N = Number(/N = ([\d.]+) kN/.exec(r?.section ?? '')?.[1]) * 1000;
    if (n !== 7) fail(`studs under A2: ${r?.section}`);
    if (!r?.ok || !near(r.utilisation, N / (n * 45 * 70) / (0.18599 * 9.8462), 0.01)) fail(`A2: utilisation ${r?.utilisation}`);
    const studs = m.parts.filter((d) => d.name === 'Post stud' && d.element?.startsWith('wall/i2/'));
    if (studs.length !== n) fail(`${studs.length} studs built, ${n} calculated`);
    if (m.messages.some((x) => x.type === 'error')) fail(m.messages.find((x) => x.type === 'error').text);
  }],
  ...TEMPLATES.map((k) => /** @type {[string, any]} */ ([`strength class: texts and limits of ${k} agree with the catalogue`, (/** @type {(t: string) => void} */ fail) => {
    const house = () => /** @type {any} */ (project)[k]();
    for (const x of wrong(run(house(), cat, rules).model)) fail(x);
    // and with every inner wall of 45 × 70 and load-bearing
    const p = house(), walls = (p.building.walls ?? []).filter((/** @type {any} */ w) => !w.exterior); if (!walls.length) return;
    for (const w of walls) { delete w.buildUp; w.loadBearing = true; }
    p.building.buildUps = { ...p.building.buildUps, interior: 'interior_70' };
    for (const x of wrong(run(p, cat, rules).model)) fail(`inner walls 45 × 70: ${x}`);
  }])),
];
