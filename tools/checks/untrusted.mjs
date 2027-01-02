// A project from a share link or a file of somebody else: no value of it may become markup in the page.
import { deliveries } from '../../app/js/analysis/deliveries.js';
import { cat, rules, project, run } from './shared.mjs';
import { all } from '../../app/js/core/objects.js';
import { drawingSet } from '../../app/js/output/sheets.js';
import { permitDocument } from '../../app/js/output/permitdoc.js';
import { calcReport } from '../../app/js/output/report.js';
import { planDrawing } from '../../app/js/output/plandrawing.js';
import { wallDrawing } from '../../app/js/output/walldrawing.js';
import * as tables from '../../app/js/output/tables.js';
import { formHtml } from '../../app/js/ui/form.js';
import { objectHtml } from '../../app/js/ui/objectpanel.js';

const EVIL = '"><img src=x onerror=alert(1)>', TEXT = new Set(['name', 'label', 'note']);
/** Every value (or, with `texts`, only the texts of the user) replaced by markup. */
const spoil = (v, texts, text = false) => (Array.isArray(v) ? v.map((x) => spoil(x, texts, text))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, spoil(x, texts, text || k === 'site' || TEXT.has(k))]))
    : texts && !(text && typeof v === 'string') ? v : EVIL);
/** The strings and keys outside the texts of the user. */
function* values(v, text = false) {
  if (typeof v === 'string' && !text) yield v;
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { yield k; yield* values(x, text || k === 'site' || k === 'data' || TEXT.has(k)); }
}

export const checks = [
  ['no id, choice, number or key of a project holds markup', (fail) => {
    for (const make of [project.twoStorey, project.gardenShed]) {
      const doc = spoil(make(), false);
      Object.assign(doc, { version: 2, kind: make().kind, pins: [{ [EVIL]: EVIL, name: EVIL }] });
      const bad = [...values(project.normalise(doc))].find((x) => /[<>"'`&]/.test(x));
      if (bad) fail(`${make.name}: "${bad}" is still in the project`);
      const same = project.normalise(make());
      if (JSON.stringify(project.normalise(same)) !== JSON.stringify(same)) fail(`${make.name}: a project of the app itself is changed`);
    }
  }],
  ['an impossible roof pitch in a file does not hang the app', (fail) => {
    for (const pitch of [0, 90, -400, 'x', null]) {
      const p = project.normalise({ ...project.storeyAndHalfTie(), building: { ...project.storeyAndHalfTie().building, roof: { ...project.storeyAndHalfTie().building.roof, pitch: /** @type {any} */ (pitch) } } }), got = p.building.roof.pitch;
      if (!(got >= 2 && got <= 70)) fail(`${pitch} became ${got}`);
      if (pitch === 0 && !run(p, cat, rules).model.messages.some((x) => x.type === 'error' && /pitch/.test(x.text))) fail('no error about the pitch');
    }
  }],
  ['a text of the user is escaped in every drawing, list and panel', (fail) => {
    for (const make of [project.storeyAndHalfTie, project.gardenShed]) {
      const p = project.normalise(spoil(make(), true)), res = run(p, cat, rules), m = res.model, t = (s) => s;
      if (!p.name.includes('<img')) fail('the test does not reach the name of the project');
      const c = { project: p, rules, headerChoices: ['auto'], templates: [], open: new Set(), layout: m.layout };
      const out = {
        sheets: () => drawingSet(res, rules).map((s) => s.svg).join(''), permit: () => (p.kind === 'house' ? permitDocument(res, rules) : ''), report: () => calcReport(res, t),
        plan: () => (m.layout.storeys ?? [0]).map((_, k) => planDrawing(m, t, { storey: k })).join(''), walls: () => [...m.members.keys()].map((w) => wallDrawing(w, m)).join(''),
        settings: () => formHtml(c), panels: () => all(p).map((f) => objectHtml(c, f)).join(''),
        ...Object.fromEntries(Object.entries(tables).filter(([, f]) => typeof f === 'function').map(([k, f]) => [k, () => (k === 'deliveriesTable' ? f(res, deliveries(res, rules.deliveries, cat), t) : f(res, t))])),
      };
      for (const [k, f] of Object.entries(out)) if (String(f()).includes('<img')) fail(`${make.name}: a text of the user is markup in: ${k}`);
    }
  }],
];
