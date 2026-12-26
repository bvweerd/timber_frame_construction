// The timber terrace in front of a wall and the canopy over a door (terrace.js).
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { terraceDrawing } from '../../app/js/output/terracedrawing.js';

const model = (p) => run(p, cat, rules).model;

export const checks = [
  ['two terraces in an inner corner: clear of the other wall, an error where they lie over each other', (fail) => {
    const p = project.lHouse(), ext = p.building.walls.filter((w) => w.exterior), codes = (q) => model(q).messages.filter((x) => x.type === 'error').map((x) => x.code);
    for (const w of ext) w.terrace = 2500;
    if (codes(p).join() !== 'terrace') fail(`all round: ${codes(p)}`);
    for (const w of ext) { delete w.terrace; }
    for (const w of ext) { w.terrace = 2500; const c = codes(p); if (c.length) fail(`${w.id}: ${c}`); delete w.terrace; }
  }],
  ['a terrace: calculated, fixed, free of the house, in front of a part of a wall too', (fail) => {
    for (const [key, id, part] of /** @type {any[]} */ ([['storeyAndHalfTie', 'south'], ['crawlHouse', 'north', [1000, 6000]], ['annex', 'south']])) {
      const p = project[key](), w = p.building.walls.find((x) => x.id === id); w.terrace = 3000; if (part) [w.terraceFrom, w.terraceTo] = part;
      const m = model(p), bad = m.messages.filter((x) => x.type === 'error'), T = m.layout.terraces[0];
      if (bad.length) fail(`${key}: ${bad.map((x) => x.text).join(' | ')}`);
      if (!T) { fail(`${key}: no terrace`); continue; }
      const area = m.parts.filter((d) => d.role === ROLE.terraceBoard).reduce((a, d) => a + d.length * 125, 0) / 1e6, xs = T.outline.map((q) => q[0]), want = ((Math.max(...xs) - Math.min(...xs)) * 3000) / 1e6;
      if (Math.abs(area - want) > 0.05 * want) fail(`${key}: ${area.toFixed(1)} m² of decking for ${want.toFixed(1)} m²`);
      if (part && Math.abs(Math.min(...xs) - (Math.min(w.a[0], w.b[0]) + (w.a[0] < w.b[0] ? part[0] : Math.abs(w.b[0] - w.a[0]) - part[1]))) > 1) fail(`${key}: starts at ${Math.min(...xs)}`);
      if (/NaN|undefined/.test(terraceDrawing(T))) fail(`${key}: the drawing`);
      // free of the house: nothing of it behind the facade
      const s = Math.sign(w.a[1]), face = Math.max(...m.shapes.filter((d) => d.role === ROLE.claddingBoard || d.role === ROLE.cladding).flatMap((d) => d.bottom.map((q) => q[1] * s)));
      for (const d of m.parts.filter((x) => [ROLE.terraceBoard, ROLE.terraceBeam, ROLE.terraceJoist].includes(x.role))) if (Math.min(...d.bottom.map((q) => q[1] * s)) < face) { fail(`${key}: ${d.name} in the facade`); break; }
      if (m.strength.filter((x) => x.member.startsWith('Terrace')).some((x) => !x.ok)) fail(`${key}: strength`);
    }
  }],
  ['a terrace too high asks for a railing, one that does not fit is an error', (fail) => {
    const p = project.crawlHouse(), w = p.building.walls.find((x) => x.id === 'south'); w.terrace = 2400;
    if (!model(p).messages.some((x) => x.code === 'terrace.railing')) fail('no railing asked');
    w.terrace = 500; if (!model(p).messages.some((x) => x.type === 'error' && x.code === 'terrace')) fail('500 mm deep passes');
  }],
  ['a canopy: bought, drawn, its snow load compared with the roof above it', (fail) => {
    const p = project.twoStorey(); p.building.openings.find((o) => o.id === 'd1').canopy = true;
    const m = model(p), w = m.messages.find((x) => x.code === 'canopy');
    if (m.items.find((x) => x.id === 'canopy_1500')?.count !== 1 || !m.shapes.some((d) => d.role === ROLE.canopy)) fail('no canopy');
    if (w?.type !== 'warning') fail(`under a high wall: ${w?.type}`);
  }],
];
