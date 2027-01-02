// The unheated basement (generate/house/basement.js): clean at its defaults, sized by the calculation for every ground,
// height and snow, with a door and windows where a slope leaves room; what it cannot do is an error that says why.
import { cat, rules, project, run, TECH } from './shared.mjs';
import { groundBy } from '../../app/js/core/ground.js';
import { permitAreas, permitDocument } from '../../app/js/output/permitdoc.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { calcReport } from '../../app/js/output/report.js';
import { formHtml } from '../../app/js/ui/form.js';
import { pierPad } from '../../app/js/generate/house/piers.js';
import { kindOf } from '../../app/js/output/ifcclasses.js';
import { groundOf } from '../../app/js/output/walkspace.js';
import { sloped } from './slope.mjs';

const K = rules.framing.house.basement;
/** @param {string} T a template @param {any} f building.foundation */
const level = (T = 'crawlHouse', f = {}) => { const p = project[T](); p.building.foundation = { kind: 'basement', groundwater: false, ...f }; return p; };
/** On a slope of `d` m over the plot. */
const slope = (d, dir, f = {}, floor = 0) => { const p = sloped('crawlHouse', d, dir, floor); p.building.foundation = /** @type {any} */ ({ kind: 'basement', groundwater: false, ...f }); return p; };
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
  ['basement: the footing on a slope is never narrower than on a level plot, and does not tip on the high side', (fail) => {
    for (const clear of K.clear_heights_mm) {
      const p = project.basementHouse(), q = project.basementHouse(); p.building.foundation.clear = q.building.foundation.clear = clear; delete q.site.plot; delete q.site.floorLevel;
      const a = model(p).layout.slab.basement, b = model(q).layout.slab.basement;
      if (a.B < b.B) fail(`${clear}: ${a.B} mm on the slope, ${b.B} mm on a level plot`);
      // by hand: the wall of the high side with its own weight and the earth that stands there, without the plate that compacts it
      const h = a.hr / 1000, H = (clear + 67) / 1000, B = a.B / 1000, M = (9 * h ** 3) / 6 * 1.2285 + 1.25 * h * h * 1.365, N = 4.8 * H + 6 * B + 4.5 * h, e = (4.8 * H * 0.35 + 3 * B * B + 4.5 * h * 0.125 + M) / N - B / 2;
      if (e / B > 1 / 3) fail(`${clear}: the load lies ${(e / B).toFixed(3)} of the width of ${a.B} mm out of the middle on the high side`);
    }
  }],
  ['basement: the calculation report is not green while an error stands open, and says what it is', (fail) => {
    const report = (p) => calcReport(run(p, cat, rules), (x) => x, { date: '2026-01-01' }), soft = Object.entries(rules.structure.foundation.ground.kinds).find(([, x]) => x.kpa == null)?.[0];
    for (const [n, p] of /** @type {[string, any][]} */ ([['soft ground', level('crawlHouse', { ground: soft })], ['an L', level('lHouse')], ['heated', level('crawlHouse', { heated: true })], ['of blocks', level('crawlHouse', { wall: 'block' })], ['high above the ground', slope(11, 'n', {}, 2)], ['a slab on deep fill', sloped('referenceHouse', 9, 'w')]])) {
      const s = report(p), m = model(p);
      if (/<p class="ok">/.test(s)) fail(`${n}: the summary is green`);
      if (!/errors? stands? open/.test(s)) fail(`${n}: no word that an error stands open`);
      if ((s.match(/<li class="error">/g) ?? []).length !== errors(m).length || !errors(m).length) fail(`${n}: not every error is in the report`);
    }
    const clay = report(level('crawlHouse', { ground: 'firm_clay' })), ok = report(project.basementHouse());
    if (!/<li class="warning">Basement: clay or silt/.test(clay)) fail('clay beside the wall is not in the report');
    if (!/<p class="ok">/.test(ok)) fail('the template is not in order in its report');
    for (const x of ['<dt>Basement</dt>', 'SS-EN 1997-1', 'SS-EN 1992-1-1']) if (!ok.includes(x)) fail(`the report does not name ${x}`);
  }],
  ['basement: groundwater is asked on every ground, and not known is a warning', (fail) => {
    for (const ground of ['', 'gravel', 'moraine', 'sand']) {
      const p = level('crawlHouse', { groundwater: undefined, ...(ground ? { ground } : {}) }), html = formHtml({ project: p, rules, headerChoices: ['auto'], templates: [], open: new Set(), layout: model(p).layout });
      if ((html.match(/data-path="building\.foundation\.groundwater"/g) ?? []).length !== 1 || !/<select[^>]*foundation\.groundwater/.test(html)) fail(`${ground || 'not known'}: the form does not ask it once, with three answers`);
      if (!has(model(p), 'basement.groundwater', 'warning')) fail(`${ground || 'not known'}: no warning`);
      if (has(model(level('crawlHouse', ground ? { ground } : {})), 'basement.groundwater')) fail(`${ground || 'not known'}: a warning after the answer no`);
      if (!has(model(level('crawlHouse', { groundwater: true, ...(ground ? { ground } : {}) })), 'basement.refused', 'error')) fail(`${ground || 'not known'}: made in groundwater`);
    }
  }],
  ['basement: clay or silt gets stone over the whole width of the pit, on the list and in the steps', (fail) => {
    const stone = (m) => m.quantities.get('crushed_stone').amount, [sand, clay, silt] = ['sand', 'firm_clay', 'silt'].map((ground) => model(level('crawlHouse', { ground })));
    for (const [n, m] of [['clay', clay], ['silt', silt]]) {
      if (stone(m) < stone(sand) + 60) fail(`${n}: ${stone(m).toFixed(1)} m³ of stone, on sand ${stone(sand).toFixed(1)}`);
      if (!m.steps.some((x) => /whole width of the pit/.test(x.text ?? x))) fail(`${n}: the steps do not say it`);
    }
  }],
  ['basement: the footing lies under the frost on a level plot too', (fail) => {
    for (const municipality of ['Kiruna', 'Torsby']) for (const clear of K.clear_heights_mm) {
      const p = level('crawlHouse', { ground: 'silt', clear }); p.site.municipality = municipality; const m = model(p), S = m.layout.slab, deep = S.zGround - S.basement.zF + (S.basement.down ?? 0) + K.footing_mm + rules.framing.house.groundwork.stone_mm, frost = municipality === 'Kiruna' ? 2400 : 0;
      if (deep < frost) fail(`${municipality} ${clear}: the stone reaches ${deep} mm deep, frost ${frost}`);
      if (S.basement.down > 0 !== has(m, 'basement.frost')) fail(`${municipality} ${clear}: the deeper footing is not said`);
      if (mine(m).some((x) => !x.ok)) fail(`${municipality} ${clear}: ${mine(m).find((x) => !x.ok).member} does not pass`);
    }
  }],
  ['basement: the column weighs on its pad, both directions push at once, insulation on the list is what is drawn', (fail) => {
    const h = /** @type {any} */ ({ rules, project: level(), loads: { safetyClass: 2 }, cellar: {} }), a = pierPad(h, 30, 0), b = pierPad(h, 30, 2000);
    if (!(b.load - a.load > 24 * 0.04 * 2)) fail(`the column of 2 m adds ${(b.load - a.load).toFixed(2)} kN, by hand at least 1.92`);
    // on a slope over the corner the push is the resultant, not the larger of the two
    const push = (dir, d) => mine(model(slope(d, dir, {}, 0.6))).find((x) => /sliding/.test(x.member))?.checks[0].value ?? 0, [x, y, xy] = [push('w', 3), push('s', 3), push('sw', 6)];
    if (!(xy > 1.08 * Math.max(x, y))) fail(`sliding: ${Math.round(xy)} kN over the corner, ${Math.round(x)} and ${Math.round(y)} along the sides`);
    const m = model(level()), eps = m.quantities.get('eps_s100_100').amount, drawn = m.shapes.filter((d) => /EPS under the floor of the basement/i.test(d.name)).reduce((s, d) => { const q = d.bottom; return s + Math.abs(q.reduce((t, p, i) => { const r = q[(i + 1) % q.length]; return t + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2e6; }, 0);
    if (Math.abs(eps - drawn) > 0.1 * drawn) fail(`EPS ${eps.toFixed(1)} m² on the list, ${drawn.toFixed(1)} drawn`);
    for (const c of ['basement.cracks', 'basement.radon']) if (!has(m, c)) fail(`${c} is not said`);
    if (!m.messages.some((q) => /plate of at most/.test(q.text))) fail('the heaviest plate beside the wall is not said');
    for (const p of [level(), project.basementHouse()]) { const s = model(p).messages.find((q) => /The sewer leaves the house/.test(q.text))?.text ?? ''; if (/with -/.test(s)) fail(s.slice(0, 200)); }
  }],
  ['basement: a refused one is a crawl space in the permit papers too, and a terrace beside a basement is named', (fail) => {
    const doc = (p) => permitDocument(run(p, cat, rules), rules, (x) => x);
    if (/slab on ground \(platta/.test(doc(level('lHouse')))) fail('the permit papers call it a slab');
    const p = level(); p.building.walls.find((w) => w.id === 'south').terrace = 3000; if (!has(model(p), 'terrace.basement')) fail('piers of a terrace in the refilled pit: no word');
    const off = project.basementHouse(); off.building.foundation.openings = false; if (!/is off/.test(model(off).messages.find((x) => x.code === 'basement.access')?.text ?? '')) fail('no way in: the reason is not the choice that was made');
  }],
  ['basement: posts, jack studs and trusses come down where they stand, in one storey and in two', (fail) => {
    const two = project.twoStorey(), plot = project.basementHouse().site; two.building.foundation = { kind: 'basement', groundwater: false }; two.site = { ...two.site, plot: plot.plot, floorLevel: plot.floorLevel };
    for (const [n, p] of /** @type {[string, any][]} */ ([['basementHouse', project.basementHouse()], ['twoStorey', two]])) {
      const heavier = structuredClone(p), of = (/** @type {any} */ m, /** @type {RegExp} */ re) => mine(m).find((x) => re.test(x.member)), a = model(p);
      if (errors(a).length) fail(`${n}: ${errors(a)[0].text}`);
      for (const re of [/under the studs/, /strip footing under/, /beside the openings/, /lintels/]) if (!of(a, re)?.ok) fail(`${n}: ${re} is not calculated or does not pass`);
      if (!(Number(of(a, /lintels/)?.section.match(/([\d.]+) kN \(design\) of studs/)?.[1]) > 1)) fail(`${n}: no stud or truss comes down on a lintel`);
      // more snow: more on the spots, so more in the lintel
      heavier.site.snowLoad = 2 * (heavier.site.snowLoad ?? 2); const b = model(heavier); if (!(of(b, /lintels/)?.checks[0].value > 1.15 * of(a, /lintels/)?.checks[0].value)) fail(`${n}: twice the snow does not reach the lintel`);
    }
  }],
  ['basement and slope: IFC classes, carbon and the ground of the walk', (fail) => {
    const r = run(project.basementHouse(), cat, rules), kind = (/** @type {string} */ name) => kindOf(r.model.shapes.find((d) => d.name === name) ?? {});
    if (kind('Basement wall (concrete 200)').material !== 'Concrete' || kind('Basement wall (concrete 200)').cls !== 'IfcWall') fail('the basement wall is not a concrete wall in IFC');
    if (kind('Concrete column').cls !== 'IfcColumn') fail('a column is no column in IFC');
    if (r.carbon.missing.some((x) => /^(drain_board|concrete|rebar|eps)/.test(x.key))) fail('concrete, bars or boards of the basement have no carbon factor');
    const L = r.model.layout, g = groundOf(L); if (Math.abs(g(0, -9000) - g(0, 9000)) < 500 && Math.abs(g(-9000, 0) - g(9000, 0)) < 500) fail('the walk goes over level ground on a slope');
  }],
];
