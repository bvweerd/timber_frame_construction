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
  ['roof walkways to the hoods and the chimney out of reach of the ladder', (fail) => {
    const near = (m) => m.layout.roofSafety.ladder.at;
    const make = (name, change = (/** @type {any} */ _p) => {}) => { const p = project[name](); change(p); return run(p, cat, rules).model; };
    const kits = (m) => count(m, /^walkway_/), mm = (m) => m.items.filter((i) => /^walkway_/.test(i.id)).reduce((s, i) => s + i.count * Number(i.id.split('_')[2]), 0);
    for (const name of HOUSES) {
      const m = make(name), S = m.layout.roofSafety;
      if (m.messages.some((x) => /^roof\.walkway/.test(x.code) && x.type !== 'info')) fail(`${name}: a warning on the default walkways`);
      if (mm(m) < (S?.walkways ?? []).reduce((s, w) => s + w.length, 0)) fail(`${name}: walkway drawn, not bought`);
      if ((S?.walkways.length ?? 0) > 0 !== m.shapes.some((d) => d.name === 'Roof walkway (takbrygga)')) fail(`${name}: walkway in the plan and the 3D view differ`);
    }
    // the reference house: the roof hood of the cooker hood lies over the ridge, 3.5 m along: a second ladder and a walkway
    const ref = make('referenceHouse'), S = ref.layout.roofSafety;
    if (S.ladders.length !== 1 || !S.walkways.some((w) => /cooker/.test(w.to))) fail('the reference house: no second ladder and walkway to the cooker hood over the ridge');
    // a cooker hood moved next to the ladder needs neither; the sewage vent never gets one
    const [lx, ly] = near(ref), close = make('referenceHouse', (p) => { p.building.services = { ...p.building.services, points: { ...p.building.services?.points, 'riser:cooker': { at: [lx + 500, ly - 1500] } } }; });
    const cs = close.layout.roofSafety;
    if (close.layout.services.hoods.some((h) => h.cooker && Math.hypot(h.at[0] - lx - 500, h.at[1] - ly + 1500) > 1)) fail('the moved cooker hood is not where it was put');
    else if (cs.walkways.some((w) => /cooker/.test(w.to)) || kits(close) >= kits(ref)) fail(`a cooker hood ${500 - 215} mm from the ladder edge still gets a walkway`);
    if ([ref, close].some((m) => m.layout.roofSafety.walkways.some((w) => /sewage|vent/.test(w.to)))) fail('a walkway to the sewage vent');
    // a wood stove: the sweep's platform drawn where it is bought
    for (const name of ['bungalowTorsby', 'storeyAndHalfAttic', 'referenceHouse']) {
      const m = make(name, (p) => { p.building.stove = true; });
      if (!!m.layout.roofSafety.platform !== count(m, /^chimney_platform$/) > 0) fail(`${name}: the sweep's platform drawn and bought differ`);
    }
  }],
  ['leaf guards, the foot of the downpipes and the drawn brackets', (fail) => {
    const make = (roof) => { const p = project.referenceHouse(); Object.assign(p.building.roof, roof); return run(p, cat, rules).model; };
    const base = make({}), D = base.layout.drainage, pipes = D.runs.reduce((s, r) => s + r.pipes.length, 0), wall = D.runs.filter((r) => !r.dormer).reduce((n, r) => n + r.pipes.length, 0);
    // every counted bracket is drawn: five pieces each
    if (base.shapes.filter((d) => /^Gutter bracket/.test(d.name)).length !== 5 * count(base, /^gutter_hook/)) fail('the drawn gutter brackets differ from the counted ones');
    if (count(base, /leaf_guard|downpipe_ground|ground_bend|stormwater/)) fail('leaf guards or a stormwater connection without the choice');
    const leaf = make({ leafGuards: true });
    if (count(leaf, /^gutter_leaf_guard$/) !== pipes) fail(`${count(leaf, /^gutter_leaf_guard$/)} leaf guards for ${pipes} downpipes`);
    const ground = make({ downpipeOutlet: 'ground' }), mm = count(ground, /^stormwater_110_3000$/) * 3000;
    if (count(ground, /^downpipe_shoe/) || count(ground, /^downpipe_ground_funnel$/) !== wall || count(ground, /^downpipe_ground_sleeve$/) !== wall || count(ground, /^ground_bend_110$/) !== wall) fail('into the ground: not a funnel, sleeve and bend instead of a shoe at every downpipe');
    if (mm < wall * rules.framing.house_roof.drainage.ground.out_mm) fail(`into the ground: ${mm} mm of pipe for ${wall} downpipes`);
    if (count(make({ downpipeOutlet: 'spout' }), /^downpipe_shoe/) !== count(base, /^downpipe_shoe/)) fail("'spout' is not the default");
  }],
  ['the stock lengths cover every gutter without a spare piece', (fail) => {
    for (let need = 500; need < 45000; need += 370) {
      const got = cover(need, [2500, 3000, 4000], (l) => l), sum = got.reduce((s, x) => s + x, 0);
      if (sum < need || sum - Math.min(...got) >= need) fail(`cover(${need}): ${got}`);
    }
  }],
  ['no downpipe against a corner board', (fail) => {
    // a pipe down the wall stands clear of the corner boards (room for the brush behind it)
    for (const name of ['referenceHouse', 'lHouse', 'lGableHouse', 'hipHouse', 'twoStorey']) {
      const m = run(project[name](), cat, rules).model, boards = m.shapes.filter((d) => d.name === 'Corner board');
      for (const d of m.shapes.filter((x) => /^Downpipe/.test(x.name))) {
        const c = d.bottom.reduce((t, p) => [t[0] + p[0] / d.bottom.length, t[1] + p[1] / d.bottom.length], [0, 0]), r = Math.hypot(d.bottom[0][0] - c[0], d.bottom[0][1] - c[1]);
        const gap = Math.min(...boards.flatMap((x) => [...x.bottom, ...x.top].map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))) - r;
        if (gap < 10) fail(`${name}: a downpipe ${Math.round(gap)} mm from a corner board`);
      }
    }
  }],
];
