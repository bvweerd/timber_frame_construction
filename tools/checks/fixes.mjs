// The fixes the app offers (analysis/fixes.js): tried on a copy, offered only when they help, and never a change of the
// project that asked.
import { cat, rules, project, run } from './shared.mjs';
import { brief } from '../../app/js/analysis/brief.js';
import { candidates, findFix, fixAll, messageKey, solves, templatesFor } from '../../app/js/analysis/fixes.js';
import { addStorey } from '../../app/js/core/planedit.js';

const evaluate = (p) => brief(run(p, cat, rules));
const at = (p, name) => { const m = rules.climate.municipalities.find((x) => x.name === name); p.site.snowLoad = m.sk; p.site.windSpeed = m.vb; return p; };
const twoStoreys = () => { const p = project.referenceHouse(); p.building.sheathing = 'none'; addStorey(p.building); return p; };

export const checks = [
  ['a fix solves its message, brings no new error and leaves the project alone', async (fail) => {
    const p = twoStoreys(), text = JSON.stringify(p), b = evaluate(p);
    let n = 0;
    for (const m of b.messages.filter((x) => /racking|stud/.test(x.code))) {
      const f = await findFix(p, b, m, rules, evaluate);
      if (!f) { fail(`no fix for: ${m.text.slice(0, 90)}`); continue; }
      n++;
      const after = evaluate(f.project), keys = new Set(b.messages.filter((x) => x.type === 'error').map(messageKey));
      if (after.errors >= b.errors) fail(`${f.id}: ${b.errors} → ${after.errors} errors`);
      for (const x of after.messages) if (x.type === 'error' && !keys.has(messageKey(x))) fail(`${f.id}: a new error: ${x.text.slice(0, 90)}`);
    }
    if (n < 4) fail(`${n} fixes for the racking and the studs of a second storey (expected 4; the ends of the studs are solved by the generator)`);
    if (JSON.stringify(p) !== text) fail('the search changed the project itself');
  }],
  ['solve all: a second storey gets beams on posts under its floor, and the template for it is clean', async (fail) => {
    const p = twoStoreys(), r = await fixAll(p, evaluate(p), rules, evaluate);
    if (r.brief.errors || !r.steps.some((s) => s.id === 'beams')) fail(`by ${r.steps.map((s) => s.id)}, left: ${r.brief.messages.map((m) => m.code)}`);
    const [key] = templatesFor(p, rules);
    if (key !== 'twostorey' || evaluate(project.twoStorey()).errors) fail(`template ${key}`);
  }],
  ['solve all: the storage floor over the whole attic of the bungalow, on beams on posts', async (fail) => {
    const p = project.bungalowTorsby(); p.building.roof.loft = { ...p.building.roof.loft, side: 'all' };
    const r = await fixAll(p, evaluate(p), rules, evaluate);
    if (r.brief.errors || r.steps[0]?.id !== 'beams' || !r.project.building.roof.loft) fail(`by ${r.steps.map((s) => s.id)}, ${r.brief.errors} errors left`);
  }],
  ['solve all: the storey and a half in Torsby', async (fail) => {
    for (const make of [project.storeyAndHalf, project.storeyAndHalfTie]) {
      const p = at(make(), 'Torsby'), b = evaluate(p), r = await fixAll(p, b, rules, evaluate);
      if (!b.errors || r.brief.errors) fail(`${p.name}: ${b.errors} → ${r.brief.errors} errors by ${r.steps.map((s) => s.id)}`);
    }
  }],
  ['a stairs opening is found over the hall', async (fail) => {
    const p = project.twoStorey(); p.building.storeys = []; addStorey(p.building);
    const b = evaluate(p), m = b.messages.find((x) => x.code === 'storey.stairs'), f = m && await findFix(p, b, m, rules, evaluate);
    if (!f?.project.building.storeys[0].stairs) fail('no stairs opening found');
  }],
  ['an opening on a wall end is moved, a pin is removed only when its message asks', async (fail) => {
    const p = project.referenceHouse(); p.building.openings.find((o) => o.id === 'w1').centre = -2700;
    const b = evaluate(p), m = b.messages.find((x) => x.type === 'error');
    if (!m) { fail('no error to solve'); return; }
    const f = await findFix(p, b, m, rules, evaluate);
    if (f?.id !== 'move' || evaluate(f.project).errors) fail(`${m.text.slice(0, 80)}: ${f?.id}`);
    p.pins = [{ id: 'pin1', wall: 'south' }, { id: 'pin12', wall: 'east' }];
    const c = candidates(p, { type: 'warning', code: 'pin.unused', text: 'Pin pin1 (remove, wall south) matches nothing' }, rules);
    if (c.length !== 1) { fail(`${c.length} pins offered`); return; }
    c[0].apply(p); if (p.pins.map((x) => x.id).join() !== 'pin12') fail('the wrong pin is removed');
  }],
  ['a change with a new error is no fix', (fail) => {
    const m = { type: 'error', code: 'a.b', text: 'Wall x1: 30 mm too long.' }, before = { messages: [m, m], errors: 2, warnings: 0 };
    const other = { type: 'error', code: 'c.d', text: 'Something else.' };
    if (solves(before, { messages: [other], errors: 1, warnings: 0 }, m)) fail('a new error is accepted');
    if (solves(before, { messages: [{ ...m, text: 'Wall x1: 10 mm too long.' }, m], errors: 2, warnings: 0 }, m)) fail('the same message with another number counts as solved');
    if (!solves(before, { messages: [], errors: 0, warnings: 3 }, m)) fail('a solved error is refused');
  }],
];
