// The house on a sloping plot (generate/house/slope.js, core/ground.js): a plot that is level under the house stays as it
// was; on a slope the footing follows the ground, the ground falls away from the house, and what cannot be is an error
// that says why.
import { cat, rules, project, run, sig, TECH } from './shared.mjs';
import { alongOutline, existingAt, finishedAt, groundBy } from '../../app/js/core/ground.js';
import { earthworks } from '../../app/js/generate/house/slope.js';
import { facingLine } from '../../app/js/output/permitviews.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { volume } from '../../app/js/core/geometry.js';

const FLOOR = { slab: 131.2, crawl: 131.8 }, DIRS = { s: [-1, -1, 1, 1], n: [1, 1, -1, -1], w: [-1, 1, 1, -1], e: [1, -1, -1, 1], sw: [-1, 0, 1, 0], ne: [1, 0, -1, 0] };
/** A template on a plot of 30 × 36 m that rises `d` m across it, the middle at +131; `floor` over the usual level. */
export function sloped(T, d, dir = 's', floor = 0) {
  const p = project[T](), kind = p.building.foundation.kind === 'crawl' ? 'crawl' : 'slab', [sw, se, ne, nw] = DIRS[dir].map((k) => 131 + (k * d) / 2);
  p.site = { ...p.site, floorLevel: FLOOR[kind] + floor, plot: { width: 30000, depth: 36000, levels: { sw, se, ne, nw } } };
  return p;
}
const model = (p) => run(p, cat, rules).model, errors = (m) => m.messages.filter((x) => x.type === 'error');
const shapes = (m, name) => m.shapes.filter((d) => d.name === name);
/** The lowest and highest z of a shape. */
const zOf = (d) => { const z = [...d.bottom, ...d.top].map((p) => p[2]); return [Math.min(...z), Math.max(...z)]; };

export const checks = [
  ...['referenceHouse', 'crawlHouse', 'twoStorey', 'bungalowTorsby'].map((T) => [`slope: a level plot changes nothing: ${T}`, (fail) => {
    const plain = sloped(T, 0); plain.site.plot = { width: 30000, depth: 36000 };
    const a = run(plain, cat, rules), b = run(sloped(T, 0), cat, rules), c = run(sloped(T, 0.08), cat, rules);
    for (const [x, what] of [[b, 'levels all the same'], [c, 'levels within 50 mm under the house']]) {
      if (sig(a) !== sig(x) || JSON.stringify(a.model.messages) !== JSON.stringify(x.model.messages) || JSON.stringify(a.model.items) !== JSON.stringify(x.model.items)) fail(`${what}: not the same as without levels`);
      if (x.model.layout.ground) fail(`${what}: taken as a slope`);
    }
  }]),
  ...Object.keys(DIRS).map((dir) => [`slope: the crawl space steps down, falling to ${dir}`, (fail) => {
    const C = rules.framing.house.crawl;
    for (const d of [1, 3, 5]) {
      const m = model(sloped('crawlHouse', d, dir)), L = m.layout, T = L.ground, at = `${d} m`;
      if (!T) { fail(`${at}: no slope`); continue; }
      if (errors(m).length) fail(`${at}: ${errors(m)[0].text}`);
      let face = 0;
      for (const e of L.slab.steps) {
        const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); let u = 0;
        for (const q of e.pieces) {
          if (Math.abs(q.u0 - u) > 1e-6) fail(`${at}: a gap in the steps`);
          u = q.u1; face += (q.u1 - q.u0) * (L.slab.zSill - q.zF);
          for (let k = 0; k <= 10; k++) { const s = q.u0 + ((q.u1 - q.u0) * k) / 10, p = [0, 1].map((i) => e.a[i] + ((e.b[i] - e.a[i]) * s) / len); if (groundBy(T, p) - q.zF < C.footing_below_ground_mm - 1) fail(`${at}: the footing lies ${Math.round(groundBy(T, p) - q.zF)} mm under the ground`); }
          if (e.pieces.length > 1 && q.u1 - q.u0 < rules.framing.house.slope.step_min_mm - 1) fail(`${at}: a step of ${Math.round(q.u1 - q.u0)} mm`);
        }
        if (Math.abs(u - len) > 1e-6) fail(`${at}: the steps end at ${u} of ${len}`);
      }
      // less the cast blocks in its top course (under posts, drawn 1 mm out of both faces, and under beam ends)
      const cast = m.shapes.filter((x) => /^Cast block under a (post|beam end)$/.test(x.name)).reduce((t, x) => t + volume(x) / (/post/.test(x.name) ? 292 : 290), 0);
      if (Math.abs(m.quantities.get('lightweight_block_290').amount - (face - cast) / 1e6) > 0.01) fail(`${at}: blocks on the list are not those of the wall`);
      // every pier stands on its pad, the pads at least as deep as asked
      for (const p of shapes(m, 'Concrete pier')) { const [z] = zOf(p); if (finishedAt(T, p.mid) - z < C.footing_below_ground_mm - 1) fail(`${at}: a pad ${Math.round(finishedAt(T, p.mid) - z)} mm under the ground`); }
      if (m.messages.some((x) => x.code === 'crawl.height')) fail(`${at}: too low to crawl in on the high side`);
    }
  }]),
  ['slope: the ground falls away from the house on every side', (fail) => {
    for (const T0 of ['referenceHouse', 'crawlHouse']) for (const dir of Object.keys(DIRS)) for (const d of [1, 4, 7]) {
      const T = model(sloped(T0, d, dir)).layout.ground, [n, run0] = T.fall;
      for (const p of alongOutline(T.outline, 700)) {
        const a = T.outline[p[2]], b = T.outline[(p[2] + 1) % T.outline.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], c = finishedAt(T, [p[0] + out[0] * 10, p[1] + out[1] * 10]) > finishedAt(T, [p[0] - out[0] * 10, p[1] - out[1] * 10]) ? -1 : 1;
        for (const s of [1000, run0]) { const z = finishedAt(T, [p[0] + c * out[0] * s, p[1] + c * out[1] * s]); if (z > groundBy(T, p) - s / n + 1) { fail(`${T0} ${dir} ${d}: at ${s} mm out the ground lies ${Math.round(z - groundBy(T, p))} mm against the wall`); return; } }
      }
      for (const [x, y] of [[-14000, -17000], [13000, 16000]]) if (d < 4 && Math.abs(finishedAt(T, [x, y]) - existingAt(T, [x, y])) > 1) fail(`${T0} ${dir} ${d}: far from the house the ground is not the existing one`);
    }
  }],
  ['slope: cut and fill by hand', (fail) => {
    // a pad of 10 × 10 m at z = −600 in ground that rises from −1600 to 400 over it (1:5): cut to the pad
    // ½ · 1.0 · 5 · 10 = 25 m³; filled from 200 under the ground: ½ · 1.2 · 6 · 10 = 36 m³, and the strip of topsoil there 6 · 10 · 0.2 = 12 m³
    const O = [[0, 0], [10000, 0], [10000, 10000], [0, 10000]], T = { box: [0, 0, 10000, 10000], z: [-1600, 400, 400, -1600], outline: O, zG: -200, follow: false, fall: [20, 3000], bank: 2 };
    const W = earthworks({ terrain: T, rules }, { edge: O, trench: null, more: [], zDigAt: () => -600 });
    // between −600 and −400 the ground is higher than the pad and its topsoil lower: counted as fill of topsoil depth, 1 m wide
    if (Math.abs(W.fill - 36) > 1.5) fail(`fill ${W.fill.toFixed(1)} m³, by hand 36`);
    if (Math.abs(W.dig - (25 + 12)) > 1.5) fail(`dug ${W.dig.toFixed(1)} m³, by hand 37`);
    if (Math.abs(W.deepest - 1200) > 40) fail(`deepest fill ${W.deepest} mm`);
  }],
  ['slope: the slab says how much is filled, and stops', (fail) => {
    let last = -1;
    for (const d of [1, 2, 4, 6, 9, 14]) {
      const m = model(sloped('referenceHouse', d, 'w')), W = m.layout.slab.ground.earth;
      if (W.deepest < last) fail(`${d} m: less fill on a steeper plot`); last = W.deepest;
      const say = m.messages.filter((x) => x.code === 'slope.fill').map((x) => x.type)[0] ?? null, R = rules.framing.house.slope, want = W.deepest > R.slab_fill_max_mm ? 'error' : W.deepest > R.slab_fill_warn_mm ? 'warning' : null;
      if (say !== want) fail(`${d} m: ${Math.round(W.deepest)} mm of fill gives ${say}`);
    }
    if (last < 1500) fail('the sweep never reached the limit');
  }],
  ['slope: a crawl space too steep, too low or too high is an error, never a crash', (fail) => {
    for (const [d, f, code] of /** @type {[number, number, RegExp][]} */ ([[12, 0, /^slope\.wall$/], [25, 0, /^slope\.(wall|cut)$/], [2, -4, /^slope\.cut$/], [2, 6, /^slope\.wall$/]])) for (const dir of ['s', 'w']) {
      const m = model(sloped('crawlHouse', d, dir, f)), E = errors(m);
      if (E.some((x) => TECH.test(x.code))) fail(`${d}/${f} ${dir}: ${E.find((x) => TECH.test(x.code)).text}`);
      if (!E.some((x) => code.test(x.code))) fail(`${d}/${f} ${dir}: no error ${code}`);
    }
  }],
  ['slope: terrace, doors and drawings', (fail) => {
    for (const [T, d] of /** @type {[string, number][]} */ ([['crawlHouse', 3], ['referenceHouse', 1.5], ['twoStorey', 2]])) {
      const p = sloped(T, d, 'w'), flat = sloped(T, 0); for (const q of [p, flat]) { const w = q.building.walls.find((x) => x.exterior && !q.building.openings.some((o) => o.wall === x.id && o.kind === 'door')); if (T === 'crawlHouse') w.terrace = 3000; }
      const r = run(p, cat, rules), m = r.model, L = m.layout;
      if (errors(m).length) fail(`${T}: ${errors(m)[0].text}`);
      if (T === 'crawlHouse') { const piers = shapes(m, 'Concrete pier').map((x) => zOf(x)[0]); if (new Set(piers.map(Math.round)).size < 3) fail('the piers do not follow the ground'); if (!L.terraces.length) fail('no terrace'); }
      for (const s of L.doorSteps) if (Math.abs(s.rise + finishedAt(L.ground, s.at)) > 1 || (s.n + 1) * 175 < s.rise) fail(`${T}: door ${s.id}: ${s.n} steps for ${s.rise} mm`);
      const sheets = drawingSet(r, rules, (x) => x, { date: '2026-01-01' });
      if (/NaN|undefined/.test(sheets.map((x) => x.svg).join(''))) fail(`${T}: a drawing without a number`);
    }
  }],
  ['slope: a floor that does not fit a level plot, and levels that are no numbers', (fail) => {
    for (const [T, f] of /** @type {[string, number][]} */ ([['referenceHouse', 131.2], ['crawlHouse', 131.8]])) for (const off of [-3, -0.5, 0, 0.2, 0.5, 5]) {
      const x = model(sloped(T, 0, 's', off)).messages.find((m) => m.code === 'slope.floor');
      if (!!x !== Math.abs(off) > 0.25) fail(`${T} ${off} m: ${x ? 'a' : 'no'} warning`);
      if (x && !x.text.includes(`${f.toFixed(2)} m`)) fail(`${T} ${off} m: the level that fits is not named: ${x.text}`);
    }
    const /** @type {[string, (p: any) => void][]} */ junk = [['floor abc', (p) => { p.site.floorLevel = 'abc'; }], ['level x', (p) => { p.site.plot.levels.sw = 'x'; }], ['level {}', (p) => { p.site.plot.levels.sw = {}; }], ['level true', (p) => { p.site.plot.levels.sw = true; }], ['level 1e9', (p) => { p.site.plot.levels.sw = 1e9; }], ['floor 1325', (p) => { p.site.floorLevel = 1325; }]];
    for (const T of ['referenceHouse', 'crawlHouse', 'basementHouse']) for (const [n, f] of junk) {
      const p = T === 'basementHouse' ? project[T]() : sloped(T, 2); f(p); const m = model(p), E = errors(m);
      if (E.length !== 1 || E[0].code !== 'slope.levels') fail(`${T} ${n}: ${E.map((x) => x.code).join(', ') || 'no error'}`);
      if (m.layout.ground) fail(`${T} ${n}: taken as a slope`);
    }
    for (const d of [1e8, 'x', -5]) { const p = sloped('crawlHouse', 2); p.site.plot.depth = d; if (errors(model(p)).some((x) => TECH.test(x.code))) fail(`plot ${d} deep: a crash`); }
    const s = sloped('crawlHouse', 2); s.site.floorLevel = String(s.site.floorLevel); if (!model(s).layout.ground) fail('a level given as text is not read');
  }],
  ['slope: the sewer follows the slope to its end', (fail) => {
    for (const T of ['referenceHouse', 'crawlHouse']) for (const dir of Object.keys(DIRS)) for (const given of [null, 1500]) for (const d of [2, 4]) {
      const p = sloped(T, d, dir, 0.6); if (given) p.building.services = { ...p.building.services, sewerDepth: given };
      const m = model(p), L = m.layout, S = L.services, F = S.frost?.sewer, R = S.frost?.routes?.sewer, at = `${T} ${dir} ${d} m ${given ?? '-'}`; if (!F || !L.ground) { fail(`${at}: no sewer`); continue; }
      const z = (q) => finishedAt(L.ground, q), foot = z(R[0]) - F.cover - 110, end = foot - F.fall * F.length;
      if (Math.abs(z(R[1]) - end - F.end) > 5) fail(`${at}: it arrives ${Math.round(z(R[1]) - end)} mm deep, the app says ${F.end}`);
      if (F.fall < rules.services.sewer.fall_range[0]) fail(`${at}: a fall of ${F.fall}`);
      if (F.end < 0) fail(`${at}: it ends above the ground`);
      const warned = m.messages.some((x) => x.code === 'services.sewer' && x.type === 'warning');
      if ((given ? Math.abs(F.end - given) > 5 : F.end > rules.services.frost.deep_mm) && !warned) fail(`${at}: ${F.end} mm deep without a warning`);
    }
  }],
  ['slope: the drain goes down with the footing', (fail) => {
    for (const d of [2, 4]) { const g = model(sloped('crawlHouse', d, 's')).layout.slab, z = g.steps.flatMap((e) => e.pieces.map((p) => p.zF)), fall = Math.max(...z) - Math.min(...z); if (!(fall > 0) || g.ground.drain.drop < fall) fail(`${d} m: the footing goes down ${fall} mm, the drain ${g.ground.drain.drop}`); }
  }],
  ['slope: steps at doors beside a terrace, and a ramp at a garage door', (fail) => {
    for (const [from, to, want] of [[0, 3500, true], [6000, 10000, false], [0, 8000, true]]) {
      const p = sloped('crawlHouse', 3, 'w'), w = p.building.walls.find((x) => x.id === 'north'); Object.assign(w, { terrace: 3000, terraceFrom: from, terraceTo: to });
      const m = model(p); if (!m.layout.terraces.length) { fail('no terrace'); continue; }
      if (m.layout.doorSteps.some((x) => x.id === 'd2') !== want) fail(`terrace from ${from} to ${to}: the door from 6.8 to 9.2 m ${want ? 'lost its steps' : 'gets steps on it'}`);
    }
    const g = sloped('garage', 1.5, 's', 0.3), n = model(g), id = g.building.openings.find((o) => o.product === 'garage_door' || o.width > 2000)?.id;
    if (n.layout.doorSteps.some((s) => s.id === id) || n.messages.some((x) => x.code === 'slope.door' && x.text.startsWith(`Door ${id}`))) fail('steps for a car');
  }],
  ['slope: every facade of an L-shape has its own ground on the elevations', (fail) => {
    const p = sloped('lHouse', 3, 'sw', 0.4); p.building.foundation = { kind: 'crawl' }; p.site.floorLevel += 0.6; const L = model(p).layout, T = L.ground; let n = 0;
    for (const [r, out] of [[[1, 0], [0, -1]], [[-1, 0], [0, 1]], [[0, 1], [1, 0]], [[0, -1], [-1, 0]]]) {
      const line = facingLine(L, { r, n: out }, -20000, 20000);
      T.outline.forEach((a, i) => { const b = T.outline[(i + 1) % T.outline.length], on = (q, v) => q[0] * v[0] + q[1] * v[1]; if (Math.abs(on(a, out) - on(b, out)) > 1) return; const u = (on(a, r) + on(b, r)) / 2, q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (T.outline.some((c, k) => { const e = T.outline[(k + 1) % T.outline.length]; return on(c, out) + on(e, out) > on(a, out) + on(b, out) + 1 && (on(c, r) - u) * (on(e, r) - u) < 0; })) return; n++; const k = line.findIndex((z) => z[0] > u), [x0, z0] = line[k - 1], [x1, z1] = line[k], z = z0 + ((z1 - z0) * (u - x0)) / (x1 - x0); if (Math.abs(z - groundBy(T, q)) > 60) fail(`wall at ${q.map(Math.round)}: drawn ${Math.round(z)}, the ground there ${Math.round(groundBy(T, q))}`); });
    }
    if (n < 6) fail(`only ${n} walls looked at`);
  }],
];
