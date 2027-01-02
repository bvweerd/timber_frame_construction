// Solar panels on the roof (solar.js) and the heat of the sun in the rooms (windowrules.js summerHeat).
import { cat, rules, project, run } from './shared.mjs';
import { yieldShare } from '../../app/js/generate/house/solar.js';
import { ROLE } from '../../app/js/core/roles.js';

const S = rules.framing.house_roof.solar, model = (p) => run(p, cat, rules).model;
const plan = (d) => { const xs = d.bottom.map((p) => p[0]), ys = d.bottom.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };

export const checks = [
  ['the panels do not hold the walls down', (fail) => {
    for (const k of ['twoStorey', 'storeyAndHalfTie', 'referenceHouse']) {
      // (the trusses equally far apart: the weight of the panels may bring them closer)
      const close = { ...rules, framing: { ...rules.framing, roof: { ...rules.framing.roof, truss_spacing_mm: 600 } } }, pull = (/** @type {any} */ solar) => { const p = project[k](); p.building.roof.solar = solar; return run(p, cat, close).model.strength.filter((x) => /^Hold-downs|^Sheathed/.test(x.member)).map((x) => x.section).join(); };
      if (pull({ slopes: 'all' }) !== pull(undefined)) fail(`${k}: the hold-downs change with the panels`);
    }
  }],
  ['solar panels: clear of each other and of what stands on the roof, weighed and priced', (fail) => {
    for (const key of ['twoStorey', 'storeyAndHalfTie', 'hipHouse', 'lHouse', 'lGableHouse']) {
      const p = project[key](), bare = model(p); p.building.roof.solar = { slopes: 'all' };
      const m = model(p), panels = m.shapes.filter((d) => d.role === ROLE.solarPanel), it = m.items.find((x) => x.id === 'solar_panel_installed');
      if (panels.length < 10 || it?.count !== panels.length) fail(`${key}: ${panels.length} panels, ${it?.count} bought`);
      const boxes = panels.map(plan), gear = m.shapes.filter((d) => [ROLE.roofLadder, ROLE.roofHood, ROLE.chimney].includes(d.role)).map(plan);
      const hit = (a, b) => a[0] < b[1] - 1 && a[1] > b[0] + 1 && a[2] < b[3] - 1 && a[3] > b[2] + 1;
      boxes.forEach((a, i) => { if (boxes.some((q, j) => j > i && hit(a, q)) || gear.some((q) => hit(a, q))) fail(`${key}: a panel over something at ${a.map(Math.round)}`); });
      if (!(m.loads.gRoof > bare.loads.gRoof + 0.14)) fail(`${key}: the roof does not carry the panels: ${bare.loads.gRoof} → ${m.loads.gRoof}`);
      const bad = m.messages.filter((x) => x.type === 'error'); if (bad.length) fail(`${key}: ${bad[0].text}`);
    }
    const p = project.twoStorey(); p.building.roof.solar = { slopes: 'best', kw: 3 };
    if (model(p).layout.solar.count !== 6) fail('at most 3 kW is not 6 panels');
  }],
  ['the yield falls away from the south', (fail) => {
    const s = yieldShare(S, 0, 35), e = yieldShare(S, 90, 35), se = yieldShare(S, 45, 35), n = yieldShare(S, 180, 35);
    if (s !== 1 || !(se > e && se < 1) || e < 0.8 || e > 0.9 || !(n < 0.65 && n > 0.4)) fail(`${s} ${se} ${e} ${n}`);
    if (Math.abs(yieldShare(S, 89.99, 20) - yieldShare(S, 90.01, 20)) > 0.001) fail('a jump at east');
  }],
  ['the sun in summer: a wall of glass to the south warns, the north does not count', (fail) => {
    const p = project.twoStorey(), glass = p.building.openings.find((o) => o.id === 'd2'), text = (q) => model(q).messages.filter((x) => x.code === 'windows.summer' && /Living/.test(x.text)).map((x) => x.text).join();
    Object.assign(glass, { width: 2400 });
    const list = p.building.openings.filter((o) => o.wall === glass.wall && o.kind === 'window'); for (const o of list) Object.assign(o, { height: 1800, sill: 300 });
    const facing = Object.fromEntries([0, 180].map((north) => { p.site = { ...p.site, north }; return [north, text(p)]; }));
    if (!facing[0] === !facing[180]) fail(`the direction makes no difference: ${JSON.stringify(facing)}`);
  }],
];
