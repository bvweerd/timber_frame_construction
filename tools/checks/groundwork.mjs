// The groundwork of a foundation (generate/house/groundwork.js): what is drawn is what is on the list, the frost
// insulation follows the climate of the site, and the user can leave it out.
import { cat, rules, project, run } from './shared.mjs';
import { drawingSet } from '../../app/js/output/sheets.js';

const model = (p) => run(p, cat, rules).model, amount = (m, id) => m.quantities.get(id)?.amount ?? 0;
const inTown = (name) => { const p = project.referenceHouse(); p.site.municipality = name; return model(p); };

export const checks = [
  ...['referenceHouse', 'twoStorey', 'crawlHouse', 'bungalowTorsby', 'annex', 'garage', 'extension'].map((n) => [`groundwork: ${n}`, (fail) => {
    const m = model(project[n]()), G = m.layout.slab.ground, R = rules.framing.house.groundwork;
    if (!G) { fail('no groundwork'); return; }
    const bars = G.bars.rows.reduce((s, r) => s + (r.total ?? 0), 0);
    if (Math.abs(bars - amount(m, 'rebar_12')) > 0.01) fail(`bar list ${bars} m, shopping list ${amount(m, 'rebar_12')} m`);
    if (Math.abs(G.drain.length - amount(m, 'drain_pipe_110')) > 0.01) fail('the drain on the list is not the drain drawn');
    if (G.stone < R.stone_mm || Math.abs(G.bottom - G.stone - G.zDig) > 1e-6) fail(`crushed stone of ${G.stone} mm`);
    if (G.ground - G.zDig < R.least_depth_mm) fail(`the foundation lies ${G.ground - G.zDig} mm deep`);
    // the pipe (110) lies in the stone of the excavation, clear of the footing
    const side = m.layout.slab.kind === 'crawl' ? 105 : 0;
    if (G.drain.off + 55 > G.over || G.drain.off - 55 < side) fail(`the drain at ${G.drain.off}, the excavation to ${G.over}`);
    const at = (w) => m.steps.findIndex((s) => s.startsWith(w)), order = ['Setting out', 'Excavation', 'Walls'].map(at);
    if (order.some((x, i) => x < 0 || (i && x <= order[i - 1]))) fail(`the steps are not in order: ${order}`);
  }]),
  ['groundwork: the frost insulation follows the climate', (fail) => {
    const F = ['Malmö', 'Stockholm', 'Umeå', 'Kiruna'].map((t) => inTown(t).layout.slab.ground.frost);
    for (let i = 1; i < F.length; i++) if (!(F[i].H0 >= F[i - 1].H0 && F[i].side >= F[i - 1].side && F[i].corner >= F[i - 1].corner)) fail('colder ground asks for less insulation');
    for (const f of F) if (f.corner <= f.side || f.t % 100) fail(`frost insulation ${JSON.stringify(f)}`);
  }],
  ['groundwork: nothing is dug under an existing building', (fail) => {
    const p = project.extension(), m = model(p), G = m.layout.slab.ground, O = m.layout.outline, i = G.existing.indexOf(true);
    if (G.existing.filter(Boolean).length !== 1) { fail(`sides against the existing building: ${G.existing}`); return; }
    const a = O[i], b = O[(i + 1) % O.length], c = O[(i + 2) % O.length], k = Math.abs(a[0] - b[0]) < 1 ? 0 : 1, s = Math.sign(c[k] - a[k]);
    for (const [n, Q] of [['excavation', G.edge], ['drain', G.drain.line], ['frost insulation', G.frost.ring]]) if (Q.some((q) => (q[k] - a[k]) * s < -1)) fail(`${n} runs under the existing building`);
    if (!m.messages.some((x) => x.code === 'foundation.existing')) fail('no message about digging beside it');
  }],
  ['groundwork: frost insulation left out on request', (fail) => {
    const p = project.referenceHouse(); p.building.foundation.frostInsulation = false; const m = model(p);
    if (m.layout.slab.ground.frost || amount(m, 'ground_insulation_100') || m.messages.some((x) => x.code.startsWith('foundation.frost'))) fail('frost insulation although the user left it out');
  }],
  ['groundwork: plans and details in the drawing set', (fail) => {
    for (const [n, want] of [['referenceHouse', ['Setting out, excavation and drain', 'Bar list', 'Corner of the slab edge', 'A drain through the slab']], ['crawlHouse', ['Setting out, excavation and drain', 'Bar list', 'at the footing of the crawl space']]]) {
      const svg = drawingSet(run(project[n](), cat, rules), rules, (x) => x, { date: '2026-01-01' }).map((s) => s.svg).join('');
      for (const w of want) if (!svg.includes(w)) fail(`${n}: ${w} is not in the drawing set`);
      if (/NaN|undefined/.test(svg.replace(/[\w-]*undefined[\w-]+/g, ''))) fail(`${n}: a drawing has NaN or undefined`);
    }
  }],
];
