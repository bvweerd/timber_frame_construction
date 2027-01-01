// The fire separation towards another building nearer than 8 m (generate/house/fire.js, BFS 2024:7 6 kap.).
import { cat, rules, project, run } from './shared.mjs';

const near = (p, distance, side) => { p.site.neighbour = { distance, side }; return run(p, cat, rules).model; };
const warned = (m) => m.messages.filter((x) => x.code === 'fire.distance' && x.type === 'warning').map((x) => x.text);

export const checks = [
  ['the fire separation of the facing walls', (fail) => {
    for (const make of ['referenceHouse', 'twoStorey', 'storeyAndHalf', 'bungalowTorsby', 'crawlHouse', 'hipHouse']) for (const side of ['left', 'right', 'top', 'bottom']) {
      const p = project[make](), m = near(p, 6000, side), S = [p.building, ...(p.building.storeys ?? [])];
      const at = (w) => (side === 'left' || side === 'right' ? w.a[0] === w.b[0] && Math.sign(w.a[0]) === (side === 'left' ? -1 : 1) : w.a[1] === w.b[1] && Math.sign(w.a[1]) === (side === 'bottom' ? -1 : 1));
      const walls = S.flatMap((s) => s.walls.filter((w) => w.exterior && at(w)).map((w) => w.id)), A = walls.flatMap((w) => m.layout.openings[w] ?? []).reduce((a, o) => a + (o.width * (o.z1 - o.z0)) / 1e6, 0), W = warned(m);
      if (W.some((x) => /cannot be/.test(x))) fail(`${make}, ${side}: ${W[0]}`);
      if (W.some((x) => /without a fire class/.test(x)) !== A > 4) fail(`${make}, ${side}: ${A.toFixed(1)} m² of openings: ${W.join(' | ') || 'no warning'}`);
      if (!m.steps.some((x) => x.startsWith('Fire separation')) || !m.messages.some((x) => x.type === 'info' && walls.every((w) => x.text.includes(w)) && x.text.startsWith('Fire separation'))) fail(`${make}, ${side}: not in the messages or the build sequence`);
    }
    // the openings that are marked fire-rated do not count
    const p = project.referenceHouse(); p.building.openings.forEach((o) => { o.fireRated = true; });
    const pm = near(p, 1500, 'bottom');
    if (warned(pm).length) fail('fire-rated openings still count');
    // and they are bought as fire-rated units, the interior doors as before
    const ids = pm.items.filter((x) => x.unit).map((x) => x.id.split(':')[0]), has = (id) => ids.includes(id);
    if (!has('window_fire_ei30') || !has('door_fire_ei30') || !has('door_interior') || has('window_house')) fail(`the fire-rated windows and doors are not priced as such: ${[...new Set(ids)].join(', ')}`);
    if (warned(near(project.garage(), 6000, 'left')).length !== 1) fail('the uninsulated garage wall passes as EI 30');
    const far = near(project.referenceHouse(), 9000, 'left'); if (far.steps.some((x) => x.startsWith('Fire'))) fail('a separation at 9 m');
  }],
  ['a garage in or against a home: its own fire compartment, a warning', (fail) => {
    const of = (p) => run(p, cat, rules).model.messages.filter((x) => x.code === 'fire.garage'), as = (p) => { const r = p.building.rooms.find((x) => x.id === 'r4'); r.type = 'garage'; r.name = 'Garage'; return p; };
    const a = of(as(project.referenceHouse())), w = a.filter((x) => x.type === 'warning').map((x) => x.text).join(' ');
    if (!/EI 30/.test(w) || !/walls i1, i4/.test(w) || !/\bd4 as fire-rated/.test(w) || !/ceiling/.test(w) || !/pipe, duct and cable/.test(w) || !/cannot be EI 30/.test(w)) fail(`in the house: ${w || 'nothing'}`);
    const p = as(project.referenceHouse()); p.building.buildUps.interior = 'interior_95';
    if (!of(p).some((x) => x.type === 'info' && /i1, i4 .*can be EI 30/.test(x.text)) || of(p).some((x) => /cannot be/.test(x.text))) fail('walls of 95 with plasterboard on both sides are not said to be possible');
    const e = project.garage(); e.settings.buildingType = 'extension'; e.building.walls[2].existing = true; e.building.roof.ridge = 'y';
    if (!of(e).some((x) => x.type === 'warning' && /wall north of the existing house/.test(x.text))) fail('against an existing house: no warning');
    for (const make of ['garage', 'referenceHouse', 'extension']) if (of(project[make]()).length) fail(`${make}: a message about a garage`);
  }],
  ['8 m to other buildings for an annex, and a house near the boundary', (fail) => {
    const asked = (p) => run(p, cat, rules).model.messages.filter((x) => x.code === 'fire.distance' && /no distance to another building/.test(x.text)).length;
    for (const [make, n] of [['annex', 1], ['garage', 1], ['referenceHouse', 0]]) if (asked(project[make]()) !== n) fail(`${make}: ${asked(project[make]())} messages about 8 m`);
    const p = project.annex(); p.site.neighbour = { distance: 9000, side: 'left' }; if (asked(p)) fail('asked with the distance known');
    // 12.0 m of framing and 0.1 m of wall outside it on each side, on a plot of 14 m: 0.9 m
    const near = (width) => { const q = project.referenceHouse(); if (width) q.site.plot = { width, depth: 32000 }; return run(q, cat, rules).model.messages.filter((x) => x.code === 'site.boundary').map((x) => `${x.type} ${/stands ([\d.]+) m/.exec(x.text)?.[1]}`).join(); };
    if (near(14000) !== 'info 0.9' || near(24000) || near(0)) fail(`14 m: ${near(14000)}; 24 m: ${near(24000)}; no plot: ${near(0)}`);
  }],
];
