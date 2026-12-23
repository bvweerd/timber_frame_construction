// A plan somebody is still drawing: from an empty sheet to closed walls, no message about numbers without meaning.
import { cat, rules, project, run } from './shared.mjs';
import { drawingSet } from '../../app/js/output/sheets.js';
import { permitDocument } from '../../app/js/output/permitdoc.js';
import { calcReport } from '../../app/js/output/report.js';
import { planDrawing } from '../../app/js/output/plandrawing.js';

export const checks = [
  ['an empty or half-drawn plan gives no strength errors and no NaN', (fail) => {
    const walls = project.referenceHouse().building.walls.filter((w) => w.exterior !== false);
    for (let n = 0; n <= walls.length; n++) {
      const p = project.referenceHouse();
      Object.assign(p.building, { walls: walls.slice(0, n), openings: [], rooms: [] });
      const res = run(p, cat, rules), { model } = res, t = (s) => s;
      const out = { messages: () => model.messages.map((m) => m.text).join(''), sheets: () => drawingSet(res, rules).map((s) => s.svg).join(''), permit: () => permitDocument(res, rules), report: () => calcReport(res, t), plan: () => planDrawing(model, t) };
      for (const [k, f] of Object.entries(out)) {
        const bad = String(f()).match(/.{0,60}(NaN|Infinity).{0,40}/);
        if (bad) fail(`${n} walls, ${k}: ${bad[0]}`);
      }
      const done = n === walls.length, waits = model.messages.some((m) => m.code === 'plan.unfinished');
      if (waits === done) fail(`${n} of ${walls.length} walls: "not calculated yet" is ${waits ? '' : 'not '}reported`);
      if (!done && model.messages.some((m) => m.type === 'error' && /^strength/.test(m.code))) fail(`${n} of ${walls.length} walls: a strength error before the plan is closed`);
      if (!n && model.messages.some((m) => m.type !== 'info')) fail('an empty plan opens with an error or a warning');
    }
  }],
];
