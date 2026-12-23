// Windows in the gable of the attic over a one-storey tie roof (roofgable.js, warmframe.js) and the drawing of a gable.
import { cat, rules, project, run } from './shared.mjs';
import { applyAction, objectHtml } from '../../app/js/ui/objectpanel.js';
import { gablesOf, gableDrawing } from '../../app/js/output/gabledrawing.js';

const win = (id, wall, centre, o = {}) => ({ id, wall, kind: 'window', centre, width: 900, height: null, sill: null, header: 'auto', gable: true, ...o });
const make = (kind, wins) => { const p = project.bungalowTorsby(); if (kind) p.building.roof.loft = { ...p.building.roof.loft, kind }; p.building.openings.push(...wins); return p; };
const box = (d) => [0, 1, 2].map((i) => { const v = [...d.bottom, ...d.top].map((q) => q[i]); return [Math.min(...v), Math.max(...v)]; });
const errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);

export const checks = [
  ['windows in the gable of an attic', (fail) => {
    const cases = [['warm', [win('w20', 'east', 0), win('w21', 'west', 0, { width: 1200, height: 800, sill: 900 })]], ['warm', [win('w20', 'east', -900), win('w21', 'east', 900)]], [undefined, [win('w20', 'east', 0)]]];
    for (const [kind, wins] of cases) {
      const base = run(make(kind, []), cat, rules).model, m = run(make(kind, wins), cat, rules).model, name = `${kind ?? 'cold'} ${wins.length}`;
      if (m.messages.some((x) => x.type !== 'info')) fail(`${name}: ${m.messages.filter((x) => x.type !== 'info').map((x) => x.text).join(' | ')}`);
      for (const w of wins) {
        const o = m.layout.openings[w.wall].find((x) => x.id === w.id), sd = w.wall === 'east' ? 1 : -1;
        if (!o) { fail(`${name}: ${w.id} is not placed`); continue; }
        const A = m.layout.wallAxes[w.wall], y = [o.u0, o.u1].map((u) => A.o[1] + A.u[1] * u).sort((a, b) => a - b);
        // nothing of the framing or the cladding stands in the opening
        for (const d of [...m.parts, ...m.shapes].filter((q) => q.layer !== 'insulation')) {
          const b = box(d), near = sd > 0 ? b[0][1] > 6350 : b[0][0] < -6350;
          if (near && b[1][0] < y[1] - 2 && b[1][1] > y[0] + 2 && b[2][0] < A.o[2] + o.z1 - 2 && b[2][1] > A.o[2] + o.z0 + 2 && /able|Edge/.test(d.name)) fail(`${name}: ${d.name} in the opening of ${w.id}`);
        }
      }
      const E = m.physics.elements, wall = (x) => x.physics.elements.find((e) => e.name === 'Gables of the storage attic')?.A;
      if (kind) {
        const area = wins.reduce((s, w) => s + (w.width * (w.height ?? 900)) / 1e6, 0);
        if (Math.abs(wall(base) - wall(m) - area) > 0.01) fail(`${name}: the windows are not taken out of the gable wall`);
        if (E.filter((e) => /gable\)$/.test(e.name)).length !== wins.length) fail(`${name}: the windows are not in the energy balance`);
        for (const d of m.parts.filter((q) => q.name === 'Cross batten of the gable')) if (box(d)[1][1] - box(d)[1][0] < 150) fail(`${name}: a cross batten of ${Math.round(box(d)[1][1] - box(d)[1][0])} mm`);
      } else if (E.some((e) => /gable\)$/.test(e.name))) fail(`${name}: a window of the cold attic counts in the energy balance`);
      // the studs: 95 deep, at most 600 apart
      for (const sd of [-1, 1]) {
        const at = m.parts.filter((d) => /^Gable (stud|trimmer stud|cripple stud)$/.test(d.name) && d.mid[0] * sd > 0).map((d) => d.mid[1]).sort((a, b) => a - b);
        for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > 646) fail(`${name}: gable studs ${Math.round(at[i] - at[i - 1])} apart`);
      }
      const G = gablesOf(m), svg = gableDrawing(m, G.find((g) => g.dir === 'E'));
      if (G.length !== 2 || !svg.includes('w20') || !!gableDrawing(m, G[0], undefined, { battens: true }) !== !!kind) fail(`${name}: the drawing of the gable`);
    }
    for (const [o, why] of [[win('w20', 'east', 0, { height: 1400 }), 'too high'], [win('w20', 'east', 2600), 'under the slope'], [win('w20', 'north', 0), 'under the eaves']]) if (!errors(run(make('warm', [o]), cat, rules).model).some((x) => x.includes('w20'))) fail(`a gable window ${why} is not refused`);
  }],
  ['a gable window from the panel', (fail) => {
    const p = make('warm', []), c = { project: p, rules, layout: run(p, cat, rules).model.layout, headerChoices: ['auto'], open: () => false };
    const a = applyAction(c, { kind: 'wall', id: 'east' }, 'add-gable'), b = applyAction(c, { kind: 'wall', id: 'east' }, 'add-gable'), list = p.building.openings.filter((o) => o.gable);
    if (!a || !b || list.length !== 2 || errors(run(p, cat, rules).model).length) fail(`two gable windows added: ${errors(run(p, cat, rules).model).join(' | ') || list.length}`);
    if (!objectHtml(c, { kind: 'wall', id: 'east' }).includes('add-gable') || objectHtml(c, { kind: 'wall', id: 'south' }).includes('add-gable')) fail('the button is not on the gable walls only');
  }],
];
