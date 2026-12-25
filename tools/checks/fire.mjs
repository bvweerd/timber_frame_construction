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
];
