// The groundwork of a foundation (generate/house/groundwork.js): what is drawn is what is on the list, the frost
// insulation follows the climate of the site, and the user can leave it out.
import { cat, rules, project, run } from './shared.mjs';
import { onGround } from '../../app/js/generate/house/groundwork.js';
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
    // the boards over the pipes in the ground stay (servicefrost.js): they keep the water from freezing, not the ground from heaving
    if (m.layout.slab.ground.frost || [...(m.quantities.get('ground_insulation_100')?.notes ?? [])].some((n) => /around the foundation/.test(n)) || m.messages.some((x) => x.code.startsWith('foundation.frost'))) fail('frost insulation although the user left it out');
  }],
  ['groundwork: the kind of ground counts', (fail) => {
    const at = (ground, o = {}, n = 'crawlHouse') => { const p = project[n](); Object.assign(p.building.foundation, { ground }, o); return model(p); }, bad = (m) => m.messages.some((x) => x.type === 'error');
    const pad = (m) => Number(/(\d+) ×/.exec(m.strength.find((x) => /pads under the piers/.test(x.member)).section)?.[1]);
    if (!(pad(at('silt')) > pad(at('moraine')))) fail('pads on silt are not larger than on till');
    for (const k of ['rock', 'gravel', 'sand']) if (at(k).layout.slab.ground.frost) fail(`frost insulation proposed on ${k}`);
    for (const k of ['silt', 'firm_clay', 'moraine']) if (!at(k).layout.slab.ground.frost) fail(`no frost insulation proposed on ${k}`);
    if (!at('sand', { frostInsulation: true }).layout.slab.ground.frost) fail('the user asked for frost insulation on sand and got none');
    if (at('silt', { frostInsulation: false }).layout.slab.ground.frost) fail('the user left the frost insulation out on silt and got it');
    if (!bad(at('soft')) || !bad(at('soft', {}, 'referenceHouse'))) fail('soft ground gives no error');
    for (const n of ['referenceHouse', 'crawlHouse', 'twoStorey']) for (const k of ['rock', 'moraine', 'gravel', 'sand', 'firm_clay']) if (bad(at(k, {}, n))) fail(`${n} on ${k}: an error`);
    // by hand: 500 wide with 60 kPa through 150 of stone 2 : 1 → 60 · 500 / 650 + 1.35 · 18 · 0.15 = 49.8
    if (Math.abs(onGround(rules, 60, 500) - 49.80) > 0.01) fail('pressure through the stone differs from the calculation by hand');
  }],
  ['crawl space with a wall under the middle: footing, sill, an opening clear of joists and posts, no piers', (fail) => {
    for (const n of ['crawlHouse', 'referenceHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'bungalowTorsby', 'annex', 'garage']) {
      const p = project[n](); p.building.foundation = { kind: 'crawl', support: 'wall' };
      const m = model(p), G = m.layout.slab, bad = m.messages.find((x) => x.type === 'error' || /^crawl\.(wall|inner)/.test(x.code)), box = (d) => { const q = [...d.bottom, ...d.top]; return [0, 1, 2].map((k) => [Math.min(...q.map((x) => x[k])), Math.max(...q.map((x) => x[k]))]); };
      if (bad) { fail(`${n}: ${bad.text}`); continue; }
      if (!G.inner.length || m.parts.some((d) => d.origin === 'rule:crawl.beam')) fail(`${n}: ${G.inner.length} walls, or a beam as well`);
      if (m.strength.filter((x) => /footing of the inner/.test(x.member)).length !== G.inner.length) fail(`${n}: a footing is not checked`);
      const joists = m.parts.filter((d) => d.role === 'joist' && d.element.startsWith('crawl/')).map(box), walls = m.shapes.filter((d) => d.role === 'foundationWall').map(box), sills = m.parts.filter((d) => /^crawl\/innersill/.test(d.element)).map(box);
      for (const w of G.inner) {
        const k = Math.abs(w.a[0] - w.b[0]) > 1 ? 0 : 1, o = w.opening, c = o[1 - k];
        if (walls.some((q) => q[k][0] < o[k] && q[k][1] > o[k] && q[1 - k][0] < c && q[1 - k][1] > c && q[2][1] > G.zSill - 390)) fail(`${n} ${w.name}: the opening is not free`);
        if (!sills.some((q) => q[k][0] < o[k] - w.gap / 2 && q[k][1] > o[k] + w.gap / 2 && q[1 - k][0] < c && q[1 - k][1] > c)) fail(`${n} ${w.name}: no sill in one piece over the opening`);
        // every joist end on the wall stands on blocks, not over the opening
        for (const j of joists.filter((q) => q[1 - k][0] <= c + 1 && q[1 - k][1] >= c - 1)) if (j[k][1] > o[k] - w.gap / 2 && j[k][0] < o[k] + w.gap / 2) fail(`${n} ${w.name}: a joist over the opening`);
      }
    }
  }],
  ['crawl space: every load-bearing wall stands on joists or a beam of its own', (fail) => {
    for (const n of ['storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'twoStorey', 'bungalowTorsby']) {
      const p = project[n](); p.building.foundation = { kind: 'crawl' };
      const m = model(p), G = m.layout.slab.groups, bad = m.messages.filter((x) => x.type === 'error' || /^crawl\.wall/.test(x.code));
      if (bad.length) fail(`${n} on a crawl space: ${bad[0].text}`);
      // no two joists in one place
      const J = m.parts.filter((d) => d.role === 'joist' && d.element.startsWith('crawl/')).map((d) => { const q = [...d.bottom, ...d.top]; return [0, 1].flatMap((k) => [Math.min(...q.map((x) => x[k])), Math.max(...q.map((x) => x[k]))]); });
      if (J.some((a, i) => J.some((b, k) => k > i && a[0] < b[1] - 1 && a[1] > b[0] + 1 && a[2] < b[3] - 1 && a[3] > b[2] + 1))) fail(`${n} on a crawl space: joists overlap`);
      if (n !== 'storeyAndHalfPurlins') continue;
      const P = G.flatMap((g) => g.packs); if (!P.length) fail('walls along the joists: no joists under them');
      // under each wall over its whole length, and a pier where a pack asks for one
      for (const w of p.building.walls.filter((x) => ['i2', 'i3', 'i5', 'i6'].includes(x.id))) if (!P.some((q) => q.wall.split(' + ').includes(w.id) && q.a0 < w.a[0] && q.a1 > w.a[0])) fail(`wall ${w.id}: no joists under it`);
      const row = m.strength.find((x) => /^Joists under wall/.test(x.member)); if (!row?.ok || !row.checks.length) fail('walls along the joists: no calculation of the joists under them');
    }
  }],
  ['crawl space: a load-bearing wall that goes on in the line of the step of an L', (fail) => {
    // crawlwalls.js: the wall stands where two bands of the floor meet – two joists beside the line and one across it, screwed to them
    const c = [[-6000, -4000], [6000, -4000], [6000, 4200], [-1000, 4200], [-1000, 3200], [-6000, 3200]], p = project.bungalowTorsby();
    Object.assign(p.building, { walls: [...c.map((q, i) => ({ id: `e${i}`, a: q, b: c[(i + 1) % 6], exterior: true })), { id: 'i1', a: [-1000, -4000], b: [-1000, 3200], exterior: false, loadBearing: true }], openings: [], rooms: [] });
    p.building.foundation = { kind: 'crawl' }; Object.assign(p.building.roof, { loft: null, structure: 'truss', collar: false });
    const m = model(p); for (const x of m.messages) if (/^(check|crawl)\./.test(x.code) && x.type !== 'info') fail(x.text);
    const J = m.parts.filter((d) => /^crawl\/joist\//.test(d.element ?? '')), P = J.filter((d) => /wall-i1/.test(d.element)), len = P.reduce((s, d) => s + d.length, 0);
    if (len < 2 * 7000) fail(`${Math.round(len)} mm of joists beside the wall, not twice its length`);
    if (P.some((d) => ![-1067.5, -1022.5, -977.5].some((x) => Math.abs(d.mid[0] - x) < 1)) || !P.some((d) => /fill$/.test(d.element))) fail('the joists do not stand on both sides of the line of the wall');
    // two studs side by side in e0 at the edge of the band, 10.2 + 13.5 kN: two blocks side by side under both, not two in one place
    const Q = m.parts.filter((d) => /^crawl\/squash\/e0\//.test(d.element ?? '') && d.mid[0] > -1000 && d.mid[0] < -700).map((d) => d.mid[0]).sort((x, y) => x - y);
    if (Q.length !== 2 || Math.abs(Q[1] - Q[0] - 45) > 1) fail(`blocks on end under the two studs at ${Q.map(Math.round)}`);
    if (!m.strength.some((x) => /^Joist across the line of wall i1/.test(x.member) && x.ok)) fail('the screws across the line are not calculated');
  }],
  ['groundwork: plans and details in the drawing set', (fail) => {
    for (const [n, want] of [['referenceHouse', ['Setting out, excavation and drain', 'Bar list', 'Corner of the slab edge', 'A drain through the slab']], ['crawlHouse', ['Setting out, excavation and drain', 'Bar list', 'at the footing of the crawl space']]]) {
      const svg = drawingSet(run(project[n](), cat, rules), rules, (x) => x, { date: '2026-01-01' }).map((s) => s.svg).join('').replace(/<\/text><text[^>]*>/g, ' ');   // a long title stands on two lines
      for (const w of want) if (!svg.includes(w)) fail(`${n}: ${w} is not in the drawing set`);
      if (/NaN|undefined/.test(svg.replace(/[\w-]*undefined[\w-]+/g, ''))) fail(`${n}: a drawing has NaN or undefined`);
    }
  }],
];

// an extension against an existing building: the roof joint with that building has its own detail
checks.push(['extension: the roof and the walls against the existing building drawn (vägganslutning, fogband); the loft hatch drawn', (fail) => {
  const res = run(project.extension(), cat, rules), m = res.model, set = drawingSet(res, rules, (x) => x, { date: '2026-01-01' });
  if (!set.some((s) => s.id.startsWith('D-') && /vägganslutning/.test(s.svg))) fail('no detail of the roof against the existing building');
  if (!(amount(m, 'abutment_flashing') > 0)) fail('no abutment flashing on the list');
  if (!set.some((s) => s.id.startsWith('D-') && /fogband/.test(s.svg))) fail('no detail of the new wall against the existing wall');
  // a storage loft: the hatch drawn with its well and the airtight joint
  const lo = run(project.bungalowTorsby(), cat, rules), ls = drawingSet(lo, rules, (x) => x, { date: '2026-01-01' });
  if (!ls.some((s) => /Loft hatch \(vindslucka\)/.test(s.svg) && /U 0\.\d+ W\/m²K/.test(s.svg))) fail('no detail of the loft hatch with its U value');
}]);
