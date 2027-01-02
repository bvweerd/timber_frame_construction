// The building site (analysis/progress.js): what is ticked is kept under what a thing is, survives a change of the design,
// and what the change did to it is said (CLAUDE.md, rule 3).
import { cat, rules, project, run } from './shared.mjs';
import { sitePlan, siteProgress, setGoods, setNote, setStage, setSawn, setDone, setDate, accept, drop } from '../../app/js/analysis/progress.js';
import { siteHtml, dateText } from '../../app/js/ui/sitetab.js';

const plan = (p) => sitePlan(run(p, cat, rules), rules.deliveries, cat);
const see = (p, P = plan(p)) => siteProgress(P, p.progress);
const lines = (x) => x.stages.flatMap((s) => s.lines);
const again = (p) => project.normalise(JSON.parse(JSON.stringify(p)));
/** Every thing ticked: delivered, sawn, built. */
function tickAll(p, P = plan(p)) {
  const x = see(p, P);
  for (const l of lines(x)) setGoods(p, l, 'delivered');
  for (const r of x.saw) setSawn(p, r, r.need);
  for (const w of x.walls) setDone(p, 'walls', w, true, '2026-05-03', w.name);
  for (const s of x.steps) setDone(p, 'steps', s, true, '2026-05-04', s.text.slice(0, 20));
}
const view = (all) => ({ name: (s) => s, group: (s) => s, lang: 'en', open: { has: () => all, add() {}, delete() {} }, only: false, kept: new Set(), writing: new Set() });
const templates = Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length && /** @type {any} */ (f)()?.building).map(([k, f]) => /** @type {[string, () => any]} */ ([k, f]));

export const checks = [
  ['one step for the cladding of a house, whatever its kind; boards from the own stock are not to order', (fail) => {
    for (const cladding of ['standing', 'lying', undefined]) {
      const p = project.referenceHouse(); if (cladding) p.building.cladding = cladding; else delete p.building.cladding;
      const n = run(p, cat, rules).model.steps.filter((s) => /^Cladding:/.test(typeof s === 'string' ? s : s.text ?? s.title ?? '')).length;
      if (n !== 1) fail(`${cladding}: ${n} steps for the cladding`);
    }
    const p = project.referenceHouse(), sec = run(p, cat, rules).cutting.sections.find((s) => s.group === 'structural'), of = (x) => lines(x).filter((l) => l.key.includes(`|${sec.group}|${sec.section}|`)).length;
    const was = of(see(p)); p.purchase = { stock: [{ id: 's1', group: sec.group, section: sec.section, length: 5400, count: 999 }] };
    if (!was || of(see(p)) !== 0) fail(`${was} lines to order became ${of(see(p))}`);
  }],
  ['every template: each thing on the site has a key of its own, without an index, and all of it can be ticked and saved', (fail) => {
    for (const [name, make] of templates) {
      const p = make(), P = plan(p), before = JSON.stringify(p);
      for (const [kind, rows] of Object.entries({ goods: P.stages.flatMap((s) => s.lines), sawn: P.sawn, walls: P.walls, steps: P.steps })) {
        const keys = rows.map((r) => r.key), twice = keys.filter((k, i) => keys.indexOf(k) !== i);
        if (!rows.length && !(p.kind === 'carport' && kind === 'walls')) fail(`${name}: no ${kind}`);   // a carport has no walls
        if (twice.length) fail(`${name}: the same key twice in ${kind}: ${twice.join(' ; ')}`);
      }
      tickAll(p, P);
      const x = see(again(p), P), T = x.totals;
      if (x.changed || x.gone.length || x.next.step || x.next.order || x.next.coming || Object.values(T).some((n) => n.done !== n.total)) fail(`${name}: ticked, saved and loaded: ${x.changed} changed, ${x.gone.length} gone, ${JSON.stringify(T)}`);
      for (const l of lines(x)) setGoods(p, l, 'open');
      for (const r of x.saw) setSawn(p, r, 0);
      for (const w of x.walls) setDone(p, 'walls', w, false);
      for (const s of x.steps) setDone(p, 'steps', s, false);
      if (JSON.stringify(p) !== before) fail(`${name}: something stays in the project when nothing is ticked: ${JSON.stringify(p.progress)}`);
    }
  }],
  ['another design: the positions shift, the ticks stay with their part, and every difference is said', (fail) => {
    const p = project.referenceHouse(), P = plan(p); tickAll(p, P);
    p.building.walls.push({ id: 'new1', a: [-1500, -1500], b: [-1500, 500], exterior: false, buildUp: 'interior_95' });
    const Q = plan(p), saved = JSON.stringify(p.progress), x = see(p, Q), old = new Map(P.sawn.map((r) => [r.key, r]));
    if (!Q.sawn.some((r) => old.has(r.key) && old.get(r.key).pos !== r.pos)) fail('no position shifted: this test says nothing');
    if (JSON.stringify(p.progress) !== saved) fail('looking at the progress changes what was ticked');
    for (const r of x.saw) {
      const was = old.get(r.key);
      if (r.done !== (was?.need ?? 0)) fail(`${r.key}: ${r.done} sawn, ticked for ${was?.need ?? 0}`);
      if (r.changed !== (!!was && was.need !== r.need)) fail(`${r.key}: ${was?.need} → ${r.need}, changed: ${r.changed}`);
      if (!was && !r.open) fail(`${r.key}: new and already done`);
    }
    const goods = new Map(P.stages.flatMap((s) => s.lines).map((l) => [l.key, l]));
    for (const l of lines(x)) if (l.have !== (goods.get(l.key)?.need ?? 0) || l.changed !== (goods.has(l.key) && goods.get(l.key).need !== l.need)) fail(`${l.key}: ${l.have} for ${l.need}, changed: ${l.changed}`);
    if (!lines(x).some((l) => l.changed) || !x.saw.some((r) => r.changed || r.open)) fail('a wall more changes nothing on the list');
    // nothing lost: what was ticked is on the list or among what is gone
    const now = new Set([...lines(x), ...x.saw].map((r) => r.key)), gone = new Set(x.gone.map((g) => g.key));
    for (const k of [...goods.keys(), ...old.keys()]) if (now.has(k) === gone.has(k)) fail(`${k}: ${now.has(k) ? 'on the list and gone' : 'silently dropped'}`);
    const wall = x.walls.find((w) => w.key === 'Wall new1'), south = x.walls.find((w) => w.key === 'Wall south');
    if (!wall || wall.done) fail('the new wall is built already'); if (!south?.done) fail('the tick of the south wall is lost');
    // back to the old design: everything as it was
    p.building.walls.pop();
    const y = see(p, plan(p)); if (y.changed || y.gone.length || Object.values(y.totals).some((n) => n.done !== n.total)) fail(`after going back: ${y.changed} changed, ${y.gone.length} gone`);
  }],
  ['a number that changed: said with both numbers, kept until the user takes the new one', (fail) => {
    const p = project.gardenShed(), P = plan(p), up = { ...P, stages: P.stages.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, need: l.need + 3 })) })), sawn: P.sawn.map((r) => ({ ...r, need: r.need + 3 })) };
    const a = lines(see(p, P))[0], s = see(p, P).saw.find((r) => r.need > 2);
    setGoods(p, a, 'ordered'); setSawn(p, s, 2); setNote(p, see(p, P).stages[0].lines[0], 'order <12> & "3"');
    let l = lines(see(p, up))[0];
    if (!l.changed || l.have !== a.need || l.need !== a.need + 3 || !l.open) fail(`ordered ${l.have}, needed ${l.need}, changed ${l.changed}`);
    setGoods(p, l, 'delivered'); l = lines(see(p, up))[0];
    if (l.state !== 'delivered' || l.have !== a.need || !l.changed || see(p, up).totals.delivered.done) fail('delivered: the number that was ordered became the number that is needed now');
    if (setStage(p, see(p, up).stages[0].lines, 'delivered') !== P.stages[0].lines.length - 1 || lines(see(p, up))[0].have !== a.need) fail('"all delivered" takes over a line that changed');
    accept(p, 'goods', l); l = lines(see(again(p), up))[0]; if (l.changed || l.open || l.note !== 'order <12> & "3"') fail(`after taking the new number: ${JSON.stringify(l)}`);
    if (!lines(see(p, P))[0].changed) fail('delivered more than is needed now is not said');
    let r = see(p, up).saw.find((x) => x.key === s.key); if (!r.changed || r.done !== 2 || r.was !== s.need) fail('sawn: the change is not said');
    setSawn(p, r, 3); r = see(p, up).saw.find((x) => x.key === s.key); if (!r.changed || r.was !== s.need) fail('one piece more hides the change');
    accept(p, 'sawn', r); r = see(p, up).saw.find((x) => x.key === s.key); if (r.changed || r.done !== 3) fail('sawn: seen, and still said');
    setSawn(p, r, 'x'); if (see(p, up).saw.find((x) => x.key === s.key).done) fail('a number that is none');
  }],
  ['what comes next names what is left, and "everything" only when nothing is; a ripped board says so', (fail) => {
    const p = project.gardenShed(), P = plan(p), html = () => siteHtml(see(p, P), /** @type {any} */ (view(true))), all = 'Everything is ticked off.';
    if (!P.sawn.some((r) => r.rip) || !/rip to \d+ mm/.test(html())) fail('a board that is ripped looks like the full one');
    tickAll(p, P); if (!html().includes(all) || see(p, P).next.left) fail('all is ticked and that is not said');
    const w = see(p, P).walls[0]; setDone(p, 'walls', w, false); if (html().includes(all) || see(p, P).next.wall?.name !== w.name) fail('a wall frame is left'); setDone(p, 'walls', w, true);
    const r = see(p, P).saw[0]; setSawn(p, r, 0); if (html().includes(all)) fail('timber is left to saw'); setSawn(p, r, r.need);
    const more = { ...P, stages: P.stages.map((s, i) => ({ ...s, lines: s.lines.map((l, k) => (i || k ? l : { ...l, need: l.need + 10 })) })) };
    if (see(p, more).next.order?.n !== 1) fail('delivered 10 too few: nothing to order');
    const less = { ...P, sawn: P.sawn.slice(1) }, h = siteHtml(see(p, less), /** @type {any} */ (view(true))); if (h.includes(all) || !h.includes('Look at what changed')) fail('a ticked thing is gone and everything is said to be done');
  }],
  ['screws: the same boxes for a few screws more is no change', (fail) => {
    const p = project.referenceHouse(), res = run(p, cat, rules), l = res.shopping.find((x) => / × pack of /.test(x.buy) && x.kind === 'fixing'), more = { ...res, shopping: res.shopping.map((x) => (x === l ? { ...x, count: x.count + 1 } : x)) };
    const need = (r) => sitePlan(r, rules.deliveries, cat).stages.flatMap((s) => s.lines).find((x) => x.key === l.id)?.need;
    if (!need(res) || need(res) !== need(more) || need(res) < l.count) fail(`${need(res)} and ${need(more)} pieces for ${l.buy}`);
  }],
  ['wall frames: a window moved or a wall made higher is said; a wall that only moves in the plan, or gets another number, is the same frame', (fail) => {
    const p = project.referenceHouse(); tickAll(p);
    const w = p.building.openings.find((o) => o.wall === 'south' && o.kind === 'window'); w.centre += 150;
    let x = see(p); if (!x.walls.find((r) => r.name === 'Wall south').changed || x.walls.find((r) => r.name === 'Wall north').changed) fail('a window moved 150 mm in the south wall is not said there alone');
    accept(p, 'walls', x.walls.find((r) => r.name === 'Wall south')); x = see(p);
    if (x.walls.some((r) => r.changed) || x.walls.find((r) => r.name === 'Wall south').at !== '2026-05-03') fail('seen: still said, or the date is lost');
    setDate(p, 'walls', x.walls[0], '2026-06-07'); if (see(p).walls[0].at !== '2026-06-07') fail('another date'); setDate(p, 'walls', x.walls[0], 'yesterday'); if (see(p).walls[0].at !== '' || !see(p).walls[0].done) fail('no date');
    p.building.wallHeight += 100; if (see(p).walls.some((r) => !r.changed)) fail('higher walls are not said');
    const q = project.referenceHouse(); tickAll(q);
    for (const r of [...q.building.walls]) { r.a = [r.a[0] + 3000, r.a[1] - 2000]; r.b = [r.b[0] + 3000, r.b[1] - 2000]; }
    for (const r of q.building.rooms) r.poly = r.poly.map(([a, b]) => [a + 3000, b - 2000]);
    q.building.walls.reverse();
    const y = see(q); if (y.walls.some((r) => !r.done || r.changed)) fail(`the house moved on the plot: ${y.walls.filter((r) => r.changed).map((r) => r.name)}`);
    const gone = project.referenceHouse(); tickAll(gone); const id = gone.building.walls.find((r) => !r.exterior).id; gone.building.walls = gone.building.walls.filter((r) => r.id !== id);
    const g = see(gone).gone.find((r) => r.kind === 'walls'); if (g?.name !== `Wall ${id}` || g.at !== '2026-05-03') fail(`the wall that was taken away: ${JSON.stringify(g)}`);
    drop(gone, 'walls', g.key); if (see(gone).gone.some((r) => r.kind === 'walls')) fail('taken off the list and still there');
  }],
  ['steps: a new one between them moves no tick, other sizes in one are said, and a tick with other words keeps its step', (fail) => {
    const base = plan(project.referenceHouse()), make = (texts) => sitePlan({ ...run0, model: { ...run0.model, steps: texts } }, rules.deliveries, cat), run0 = run(project.referenceHouse(), cat, rules);
    const p = /** @type {any} */ ({}), A = make(['Walls: build each wall flat, studs 45 × 195.', 'Roof: trusses on the plates.', 'Cladding: boards lying.', 'Cladding: boards standing.']);
    for (const i of [0, 1, 3]) setDone(p, 'steps', see(p, A).steps[i], true, '2026-05-04', `n${i}`);
    const done = (x) => x.steps.map((s) => (s.changed ? 'c' : s.done ? 'd' : '-')).join('');
    if (done(see(p, A)) !== 'dd-d') fail(done(see(p, A)));
    const B = make(['Setting out: strings.', 'Cladding: boards standing.', 'Walls: build each wall flat, studs 45 × 220.', 'Roof: rafters on the ridge beam.', 'Cladding: boards lying.']);
    if (done(see(p, B)) !== '-dcc-') fail(`after the change: ${done(see(p, B))}`); if (see(p, B).gone.length) fail('a step is said to be gone');
    accept(p, 'steps', see(p, B).steps[3]); if (done(see(p, B)) !== '-dcd-' || Object.keys(p.progress.steps).length !== 3) fail(`seen: ${done(see(p, B))}`);
    setDone(p, 'steps', see(p, B).steps[2], false); if (done(see(p, B)) !== '-d-d-') fail('a changed step cannot be unticked');
    const C = make(['Walls: build each wall flat.']); if (see(p, C).gone.map((g) => g.name).join() !== 'n3,n1' && see(p, C).gone.length !== 2) fail(`gone: ${JSON.stringify(see(p, C).gone)}`);
    // the real ones: the same key for the same step in another house
    const q = project.referenceHouse(); q.building.wallHeight += 100; q.building.foundation.eps = 400; const keys = new Set(base.steps.map((s) => s.key)), other = plan(q).steps.filter((s) => !keys.has(s.key));
    if (other.length) fail(`another key for the same step: ${other.map((s) => s.key).join(' ; ')}`);
  }],
  ['a broken or hostile progress from a file: no crash, no markup, nothing ticked that was not', (fail) => {
    const evil = '"><img src=x onerror=alert(1)>', p = project.gardenShed(), P = plan(p), k = P.stages[0].lines[0].key;
    for (const progress of [null, 7, 'x', [], { goods: [], sawn: 4, walls: null, steps: 'x' }, { goods: { [k]: null, x: { state: 'stolen', n: 'many' } }, sawn: { [P.sawn[0].key]: { n: -4 }, y: 3 }, walls: { 'Wall front': true }, steps: { z: { at: evil } } }]) {
      const x = see(project.normalise({ ...p, progress }), P);
      if (lines(x).some((l) => l.state !== 'open') || x.saw.some((r) => r.done)) fail(`ticked by ${JSON.stringify(progress)}`);
      siteHtml(x, /** @type {any} */ (view(true)));
    }
    const bad = project.normalise({ ...p, progress: { goods: { [k]: { state: 'ordered', n: 1, note: evil, name: evil }, [evil]: { state: evil, n: evil, name: evil, note: evil }, [`timber|${evil}|a|b|c`]: { state: 'ordered', n: 2 } }, sawn: { [`a|${evil}|3|0|${evil}`]: { n: 2, of: 3 } }, walls: { [evil]: { at: evil, name: evil, sig: evil } }, steps: { [evil]: { at: '2026-13-45', name: evil } } } });
    const x = see(bad, P), html = siteHtml(x, /** @type {any} */ (view(true)));
    if (/<img/.test(html)) fail('markup in the tab'); if (x.gone.length !== 5) fail(`${x.gone.length} of the 5 unknown things are shown`);
    if (!html.includes(`Changed since you ticked it: 1 ordered, now ${P.stages[0].lines[0].need} needed.`)) fail('the change is not in the tab');
  }],
  ['the date as the language writes it, and the size of a project with everything ticked', (fail) => {
    for (const [lang, want] of [['en', '3 May 2026'], ['nl', '3 mei 2026'], ['sv', '3 maj 2026']]) if (dateText('2026-05-03', lang) !== want) fail(`${lang}: ${dateText('2026-05-03', lang)}`);
    const p = project.twoStorey(), was = JSON.stringify(p).length; tickAll(p); const size = JSON.stringify(p).length - was;
    if (size > 60000) fail(`${size} characters more in the project and the share link`);
  }],
];
