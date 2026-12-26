// The windows against the rules on escape, glass, children and daylight (windowrules.js) and their schedule.
import { cat, rules, project, run, halfTieL } from './shared.mjs';
import { windowSchedule } from '../../app/js/output/windowschedule.js';

const model = (p) => run(p, cat, rules).model, codes = (m, type) => m.messages.filter((x) => x.type === type && /^windows\./.test(x.code ?? '')).map((x) => x.code);

export const checks = [
  ['escape, glass, child safety and daylight', (fail) => {
    const p = project.twoStorey(), U = p.building.storeys[0], m = model(p), by = (id) => m.layout.windows.find((w) => w.id === id);
    if (codes(m, 'warning').length) fail(`the template: ${codes(m, 'warning')}`);
    if (!by('w11').escape || by('w13').escape || by('w11').child !== 'catch' || by('d2').glass !== 'safety') fail(JSON.stringify([by('w11'), by('w13'), by('d2')]));
    // only small, high windows upstairs: no way out; not enough daylight
    for (const o of U.openings) if (o.kind === 'window') Object.assign(o, { width: 500, height: 500, sill: 1500 });
    if (!codes(model(p), 'warning').includes('windows.escape')) fail('no warning without a window to climb out of upstairs');
    for (const o of p.building.openings) if (o.kind === 'window' || o.width > 1500) Object.assign(o, { width: 600, height: 500, sill: 1500 });
    if (!codes(model(p), 'warning').includes('windows.daylight')) fail('no warning for a dark house');
    // a window down to the floor upstairs: laminated glass, a catch that locks
    const q = project.twoStorey(), w = q.building.storeys[0].openings.find((o) => o.id === 'w11'); Object.assign(w, { sill: 300, height: 1800 });
    const r = model(q).layout.windows.find((x) => x.id === 'w11');
    if (r.glass !== 'laminated' || r.child !== 'lock') fail(JSON.stringify(r));
    if (codes(model(project.garage()), 'info').length) fail('a garage gets messages of a home');
  }],
  ['an attic window lights no room, a garage door is no way out, an extension keeps its safety glass', (fail) => {
    const row = (p, id) => model(p).layout.windows.find((w) => w.id === id);
    const p = project.referenceHouse(); p.building.roof.structure = 'rafter_tie';
    p.building.openings.push({ id: 'g1', wall: p.building.walls.find((w) => w.id === 'east').id, kind: 'window', gable: true, centre: 0, width: 900, height: 600 });
    const g = row(p, 'g1'); if (!g || g.room || g.escape) fail(`the attic window: ${JSON.stringify(g)}`);
    const q = project.referenceHouse(), doors = q.building.openings.filter((o) => o.kind === 'door' && q.building.walls.find((w) => w.id === o.wall).exterior);
    for (const o of q.building.openings) if (o.kind === 'window') Object.assign(o, { width: 500, height: 500, sill: 1500 });
    doors.forEach((o, i) => { if (i) o.product = 'garage_door'; });
    if (doors.length < 2 || !codes(model(q), 'warning').includes('windows.escape')) fail('a garage door counts as a way out');
    const x = project.extension(), w = x.building.openings.find((o) => o.kind === 'window'); Object.assign(w, { sill: 200, height: 1900 });
    if (row(x, w.id).glass !== 'safety' || !codes(model(x), 'info').includes('windows.extension')) fail('an extension without its glass check');
    const r = project.storeyAndHalfTie(); (r.building.storeys[0].dormers ??= []).push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700 });
    if (!(row(r, 't1')?.sill > 0)) fail('a roof window without its sill');
  }],
  ['the window and door schedule has every unit', (fail) => {
    for (const p of [project.twoStorey(), halfTieL(), project.garage()]) {
      const m = model(p), svg = windowSchedule(m).join(''), gone = m.layout.windows.filter((w) => !svg.includes(`>${w.id}</text>`));
      const units = m.items.filter((i) => i.unit && /window|door/.test(i.id)).reduce((a, i) => a + i.count, 0);
      if (gone.length) fail(`${p.name}: not in the schedule: ${gone.map((w) => w.id)}`);
      if (units !== m.layout.windows.length) fail(`${p.name}: ${units} units bought, ${m.layout.windows.length} in the schedule`);
    }
  }],
];
