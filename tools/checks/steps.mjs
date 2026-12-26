// Roof strips that step, and the notch by calculation: what a review of the generators found (2026-12-26).
import { cat, rules, project, run, steppedPurlinHouse, steppedTieHouse, halfTieL } from './shared.mjs';
import { addStorey } from '../../app/js/core/planedit.js';

const wall = (id, a, b) => ({ id, a, b, exterior: false, buildUp: 'interior_95' });
const errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);
const amount = (m, id) => [...(m.quantities?.values?.() ?? m.quantities ?? [])].filter((q) => q.id === id).reduce((t, q) => t + q.amount, 0);
const model = (p) => run(p, cat, rules).model;

export const checks = [
  ['the gable over a lower roof strip has its battens on the flat studs too', (fail) => {
    const m = model(steppedPurlinHouse()), deep = m.parts.filter((d) => d.name === 'Cross batten of the gable' && d.section === '45x145');
    if (!deep.length) fail('no battens against the flat studs above the lower roof');
    for (const t of errors(m)) fail(t);
  }],
  ['walls along the ridge that cross or meet a step', (fail) => {
    for (const [a, b] of [[[-2000, 3000], [6000, 3000]], [[6000, 3000], [-2000, 3000]], [[0, 3700], [6000, 3700]], [[0, 4600], [6000, 4600]]]) {
      const p = halfTieL(), S = p.building.storeys[0];
      if (Math.min(a[0], b[0]) < 0) S.walls = S.walls.filter((w) => w.id !== 'j1');
      S.walls.push(wall('jx', a, b));
      for (const t of errors(model(p))) fail(`${a} – ${b}: ${t}`);
    }
  }],
  ['a step that is not framed still counts its wool and lining', (fail) => {
    const p = halfTieL(), B = p.building, P = [[-6000, 0], [0, 0], [0, 600], [6000, 600], [6000, 7400], [0, 7400], [0, 5600], [-6000, 5600]];
    B.walls = [...P.map((a, i) => ({ id: `e${i}`, a, b: P[(i + 1) % P.length], exterior: true })), wall('i1', [0, 600], [0, 5600]), wall('i2', [0, 3700], [6000, 3700]), wall('i3', [-6000, 2800], [0, 2800])];
    B.openings = [{ id: 'd', wall: 'e0', kind: 'door', centre: 0, width: 1000, height: 2100 }]; B.storeys = [];
    addStorey(B, { knee: true, wallHeight: 1200 });
    const m = model(p);
    if (m.messages.filter((x) => /drawn and counted, not framed/.test(x.text)).length !== 2) fail('expected both strips to report their step');
    if (!(amount(m, 'gable_framing') > 1) || !(amount(m, 'mineral_wool_120') > 1)) fail(`framing ${amount(m, 'gable_framing')} m², wool ${amount(m, 'mineral_wool_120')} m²`);
  }],
  ['an insulated attic over one strip leaves the loose-fill of the cold strip', (fail) => {
    const p = steppedTieHouse(), q = steppedTieHouse();
    Object.assign(p.building.roof, { pitch: 35, loft: { kind: 'warm' } }); Object.assign(q.building.roof, { pitch: 35, loft: { kind: 'warm', allStrips: true } });
    const one = amount(model(p), 'loose_fill_wool'), all = amount(model(q), 'loose_fill_wool');
    if (!(one > all + 10)) fail(`one strip insulated: ${one.toFixed(1)} m³ loose-fill, both: ${all.toFixed(1)} m³`);
  }],
  ['the notch by calculation is not blamed for another fault of the roof', (fail) => {
    const p = project.storeyAndHalf(); Object.assign(p.building.roof, { overhang: 1500, seat: 'notch', seatDepth: 'auto' });
    if (model(p).messages.some((x) => /no depth of the notch/.test(x.text))) fail('the notch is blamed for an overhang longer than the stock');
  }],
];
