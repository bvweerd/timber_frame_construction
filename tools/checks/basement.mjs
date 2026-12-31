// The unheated basement (generate/house/basement.js): clean at its defaults, sized by the calculation for every ground,
// height and snow, with a door and windows where a slope leaves room; what it cannot do is an error that says why.
import { cat, rules, project, run, TECH } from './shared.mjs';
import { groundBy } from '../../app/js/core/ground.js';
import { permitAreas } from '../../app/js/output/permitdoc.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { sloped } from './slope.mjs';

const K = rules.framing.house.basement;
/** @param {string} T a template @param {any} f building.foundation */
const level = (T = 'crawlHouse', f = {}) => { const p = project[T](); p.building.foundation = { kind: 'basement', ...f }; return p; };
/** On a slope of `d` m over the plot. */
const slope = (d, dir, f = {}, floor = 0) => { const p = sloped('crawlHouse', d, dir, floor); p.building.foundation = /** @type {any} */ ({ kind: 'basement', ...f }); return p; };
const model = (p) => run(p, cat, rules).model, errors = (m) => m.messages.filter((x) => x.type === 'error'), has = (m, code, type) => m.messages.some((x) => x.code === code && (!type || x.type === type));
const mine = (m) => m.strength.filter((x) => /^Basement/.test(x.member)), volume = (m, re) => m.shapes.filter((d) => re.test(d.name)).reduce((s, d) => { const q = d.bottom, a = Math.abs(q.reduce((t, p, i) => { const r = q[(i + 1) % q.length]; return t + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2; return s + (a * d.t) / 1e9; }, 0);

/** @type {[string, (fail: (s: string) => void) => void][]} */
export const checks = [
  ['basement: the template is clean, with a door on the free side', (fail) => {
    const m = model(project.basementHouse()), B = m.layout.slab.basement, T = m.layout.ground;
    if (errors(m).length) fail(errors(m)[0].text);
    if (B.openings.filter((o) => o.kind === 'door').length !== 1) fail('no door');
    if (B.openings.filter((o) => o.kind === 'window').length < 3) fail('hardly a window');
    for (const o of B.openings) for (const u of [o.u0, o.u1]) {
      const L = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), z = groundBy(T, [0, 1].map((k) => o.a[k] + ((o.b[k] - o.a[k]) * u) / L));
      if (z > o.z0 - K.door_above_ground_mm + 1) fail(`${o.id}: the ground lies ${Math.round(z - o.z0)} mm over its foot`);
      if (o.z1 > m.layout.slab.zSill - K.lintel_mm + 1) fail(`${o.id}: no room for the lintel`);
    }
    if (has(m, 'basement.access')) fail('says there is no way in');
    const off = project.basementHouse(); off.building.foundation.openings = false; const n = model(off);
    if (n.layout.slab.basement.openings.length || !has(n, 'basement.access', 'warning')) fail('openings: false is not followed, or nothing is said about the way in');
  }],
  ['basement: level plot, sizes, concrete on the list and the way in', (fail) => {
    const m = model(level()), S = m.layout.slab, B = S.basement;
    if (errors(m).length) fail(errors(m)[0].text);
    if (!has(m, 'basement.access', 'warning')) fail('no word about the way in');
    if (S.zGround - B.zF !== B.hr) fail(`earth ${B.hr} mm against ${S.zGround - B.zF}`);
    if (m.layout.groundZ != null && Math.abs(m.layout.groundZ - S.zGround) > 1) fail('two levels of the ground');
    if (mine(m).length < 4) fail('a part is not calculated');
    const drawn = volume(m, /Basement wall|trip footing|Floor of the basement|Concrete column|Pad under a column/), listed = m.quantities.get('concrete_c25').amount;
    if (Math.abs(drawn - listed) > 0.05 * listed) fail(`concrete ${listed.toFixed(1)} m³ on the list, ${drawn.toFixed(1)} drawn`);
    for (const [id, x] of m.quantities) if (!(x.amount > 0)) fail(`${id}: ${x.amount}`);
    // the columns stand under the beams and reach them
    const top = m.shapes.filter((d) => d.name === 'Concrete column').map((d) => Math.max(...d.top.map((p) => p[2]))), beams = m.parts.filter((d) => d.origin === 'rule:crawl.beam' || (d.role === 'beam' && d.mid[2] < -200)).map((d) => Math.min(...[...d.bottom, ...d.top].map((p) => p[2])));
    if (!top.length || !beams.length || Math.abs(Math.max(...top) - Math.min(...beams)) > 1) fail(`columns to ${Math.max(...top)}, beams from ${Math.min(...beams)}`);
  }],
  ['basement: every ground, height and snow: calculated, and passes or says why', (fail) => {
    for (const ground of ['', 'rock', 'moraine', 'gravel', 'sand', 'firm_clay', 'silt']) for (const [clear, snow] of [[2200, 1], [2400, 3], [2600, 5.5]]) {
      const p = level('crawlHouse', { clear, ...(ground ? { ground } : {}) }); p.site.snowLoad = snow;
      const m = model(p), at = `${ground || 'not known'}, ${clear}, snow ${snow}`, B = m.layout.slab.basement; if (!B) { fail(`${at}: no basement`); continue; }
      if (B.clear !== clear) fail(`${at}: ${B.clear} high`);
      for (const x of mine(m)) if (x.checks.some((c) => !Number.isFinite(c.u)) || x.ok !== x.checks.every((c) => c.u <= 1)) fail(`${at}: ${x.member} has no clear result`);
      if (has(m, 'basement.clay', 'warning') !== ['firm_clay', 'silt'].includes(ground)) fail(`${at}: clay or silt beside the wall`);
      if (mine(m).some((x) => !x.ok) !== errors(m).some((x) => /^strength\./.test(x.code) && /asement/.test(x.text))) fail(`${at}: what fails in the calculation is not said`);
      if (ground !== 'silt' && mine(m).some((x) => !x.ok)) fail(`${at}: ${mine(m).find((x) => !x.ok).member} does not pass`);
    }
  }],
  ['basement: a higher one asks more', (fail) => {
    const [a, b] = [2200, 2600].map((clear) => model(level('crawlHouse', { clear })).layout.slab.basement);
    if (!(b.moment > a.moment * 1.3) || b.B < a.B || b.cc > a.cc) fail(`moment ${a.moment} → ${b.moment}, footing ${a.B} → ${b.B}, bars c/c ${a.cc} → ${b.cc}`);
  }],
  ['basement: slopes in every direction: no crash, frost-free, sliding calculated', (fail) => {
    for (const dir of ['s', 'n', 'w', 'e', 'sw']) for (const d of [1, 3, 6]) {
      const m = model(slope(d, dir, {}, 0.6)), L = m.layout, at = `${d} m ${dir}`, B = L.slab.basement; if (!B) { fail(`${at}: no basement`); continue; }
      if (L.ground && !mine(m).some((x) => /sliding/.test(x.member))) fail(`${at}: sliding is not calculated`);
      if (mine(m).some((x) => !x.ok) && !errors(m).length) fail(`${at}: fails without an error`);
      for (const e of errors(m)) if (!/^(basement|strength|slope)\b/.test(e.code)) fail(`${at}: ${e.code} ${e.text}`);
      if (B.low != null && B.zFloor - B.low > K.low_max_mm && !has(m, 'basement.low', 'error')) fail(`${at}: high over the ground without an error`);
    }
    if (!has(model(slope(11, 'n', {}, 2)), 'basement.low', 'error')) fail('a floor far above the ground is accepted');
  }],
  ['basement: what cannot be is an error with its reason and a crawl space', (fail) => {
    const soft = Object.entries(rules.structure.foundation.ground.kinds).find(([, x]) => x.kpa == null)?.[0];
    for (const [name, p] of /** @type {[string, any][]} */ ([['an L', level('lHouse')], ['groundwater', level('crawlHouse', { ground: 'sand', groundwater: true })], ['soft ground', level('crawlHouse', { ground: soft })], ['beside a house', level('extension')]])) {
      const m = model(p);
      if (!has(m, 'basement.refused', 'error')) fail(`${name}: not refused`);
      if (m.layout.slab?.basement || !m.layout.slab?.zSill) fail(`${name}: no crawl space instead`);
      if (!m.shapes.some((d) => d.name === 'Footing' || d.role === 'footing')) fail(`${name}: no foundation at all`);
    }
    for (const [f, code, type] of /** @type {[any, string, string][]} */ ([[{ wall: 'block' }, 'basement.wall', 'error'], [{ heated: true }, 'basement.heated', 'error'], [{ support: 'wall' }, 'basement.support', 'warning'], [{ clear: 3000 }, 'basement.clear', 'warning'], [{ clear: 'high' }, 'basement.clear', 'warning']])) if (!has(model(level('crawlHouse', f)), code, type)) fail(`${JSON.stringify(f)}: ${code} is not said`);
  }],
  ['basement: under other houses, with a stove, floor heating and a terrace', (fail) => {
    const make = { twoStorey: null, storeyAndHalf: null, bungalowTorsby: null, garage: null, monoHouse: null, stove: (p) => { p.building.stove = true; }, heating: (p) => { p.building.floorHeating = { ground: true, covering: 'wood' }; }, terrace: (p) => { p.building.walls.find((w) => w.id === 'south').terrace = 3000; } };
    for (const [n, f] of Object.entries(make)) {
      const p = level(f ? 'crawlHouse' : n); f?.(p); const m = model(p);
      const before = f || n === 'garage' ? [] : errors(model((() => { const q = project[n](); q.building.foundation = { kind: 'crawl' }; return q; })())).map((x) => x.code);
      for (const e of errors(m)) if (!before.includes(e.code) && !(n === 'garage' && !/basement/i.test(e.text))) fail(`${n}: ${e.code} ${e.text}`);
      if (!m.layout.slab?.basement) fail(`${n}: no basement`);
    }
  }],
  ['basement: energy, areas and the sheets', (fail) => {
    const r = run(project.basementHouse(), cat, rules), m = r.model, floor = m.physics.elements.find((x) => x.kind === 'floor');
    if (!/basement/.test(floor?.name ?? '') || !(floor.U > 0.1 && floor.U < 0.2)) fail(`floor ${floor?.name} U ${floor?.U}`);
    const A = permitAreas(m.layout), one = permitAreas(model(project.crawlHouse()).layout);
    if (Math.abs(A.bta - one.bta - m.layout.slab.area) > 0.01 || A.bya !== one.bya) fail(`BTA ${A.bta} against ${one.bta}`);
    const flat = project.basementHouse(); delete flat.site.plot; delete flat.site.floorLevel;
    for (const p of [project.basementHouse(), flat]) {
      const q = run(p, cat, rules), text = drawingSet(q, rules, (x) => x, TECH ?? {}).map((s) => s.svg ?? s).join('\n');
      for (const want of ['Basement plan (källarplan)', 'Reinforcement of the basement walls and their footing', 'Basement wall with its footing, drain and floor', 'Foot of a column in the basement', 'Setting out, excavation and drain']) if (!text.includes(want)) fail(`no drawing: ${want}`);
      if (/NaN|undefined/.test(text)) fail('NaN or undefined in a drawing');
      if (/crawl space \(krypgrund\)|light clinker/.test(text)) fail('a drawing speaks of the crawl space');
    }
  }],
];
