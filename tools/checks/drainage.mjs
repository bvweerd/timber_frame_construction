// Gutters, downpipes and roof safety: every eaves line has a gutter with a downpipe, no pipe in front of an opening on
// the templates, the size follows the roof area, the shopping list holds what the roof plan draws, the choices work.
import { cat, rules, project, run } from './shared.mjs';
import { permitRoofPlan } from '../../app/js/output/permitviews.js';
import { cover } from '../../app/js/generate/house/drainage.js';

const HOUSES = ['referenceHouse', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'bungalowTorsby', 'annex', 'garage', 'extension'];
const count = (m, re) => m.items.filter((i) => re.test(i.id)).reduce((s, i) => s + i.count, 0);
const metres = (m) => m.items.filter((i) => /^gutter_\d+_\d+$/.test(i.id)).reduce((s, i) => s + i.count * Number(i.id.split('_')[2]), 0);
const lineLength = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export const checks = [
  ...HOUSES.map((name) => [`gutters and roof safety of ${name}`, (fail) => {
    const p = project[name](), m = run(p, cat, rules).model, D = m.layout.drainage, G = rules.framing.house_roof.drainage;
    if (!D?.runs.length) { fail(`${name}: no gutters`); return; }
    const pipes = D.runs.reduce((s, r) => s + r.pipes.length, 0), len = D.runs.reduce((s, r) => s + lineLength(r.line), 0);
    if (count(m, /^gutter_outlet/) !== pipes || count(m, /^downpipe_shoe/) !== D.runs.filter((r) => !r.dormer).reduce((n, r) => n + r.pipes.length, 0)) fail(`${name}: ${pipes} downpipes drawn, not as many outlets (and shoes on the ground) bought`);
    if (metres(m) < len) fail(`${name}: ${metres(m)} mm of gutter bought for ${Math.round(len)} mm`);
    for (const r of D.runs) if (lineLength(r.line) > r.pipes.length * G.max_per_pipe_mm + 1) fail(`${name}: more than ${G.max_per_pipe_mm} mm of gutter per downpipe`);
    const need = G.sizes.find((x) => x.max_m2 == null || Math.max(...D.runs.map((r) => r.m2)) <= x.max_m2);
    if (D.gutter !== need.gutter || D.pipe !== need.pipe) fail(`${name}: gutter ${D.gutter}, the roof area asks for ${need.gutter}`);
    if (m.messages.some((x) => ['roof.downpipe', 'roof.ladder', 'roof.gutters'].includes(x.code))) fail(`${name}: a warning on the default gutters or ladder`);
    if (!!m.layout.roofSafety?.ladder !== !!p.heated || (count(m, /^roof_ladder/) > 0) !== !!p.heated) fail(`${name}: the roof ladder does not follow "heated"`);
    if (count(m, /^snow_guard/) < (m.layout.roofSafety?.guards.length ?? 0)) fail(`${name}: snow guard drawn, not bought`);
  }]),
  ['the choices for gutters, ladder and snow guard', (fail) => {
    const make = (roof) => { const p = project.referenceHouse(); Object.assign(p.building.roof, roof); return run(p, cat, rules).model; };
    const none = make({ gutters: 'none', ladder: false, snowGuard: false });
    if (count(none, /gutter|downpipe|ladder|snow_guard/)) fail('switched off, still in the shopping list');
    if (!none.messages.some((x) => x.code === 'roof.ladder')) fail('no roof ladder on a heated house: no warning');
    if (/hängränna|takstege/.test(permitRoofPlan(none, project.referenceHouse()))) fail('switched off, still on the roof plan');
    const small = make({ gutters: '100' });
    if (small.layout.drainage.gutter !== 100 || !small.messages.some((x) => x.code === 'roof.gutters')) fail('a too small gutter is not kept with a warning');
  }],
  ['the stock lengths cover every gutter without a spare piece', (fail) => {
    for (let need = 500; need < 45000; need += 370) {
      const got = cover(need, [2500, 3000, 4000], (l) => l), sum = got.reduce((s, x) => s + x, 0);
      if (sum < need || sum - Math.min(...got) >= need) fail(`cover(${need}): ${got}`);
    }
  }],
];
