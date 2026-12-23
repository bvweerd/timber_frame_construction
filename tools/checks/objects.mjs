// The objects a user selects (core/objects.js) and their panel (ui/objectpanel.js): every door, window, wall, room,
// dormer and stairs opening of every template has a name, a place that can be set and read back, a panel without an
// unnamed choice, and an outline in 3D.
import { rules, project, run, cat } from './shared.mjs';
import { all, nameOf, placeOf, gaps, setGap, clearances, setClearance, outline3d } from '../../app/js/core/objects.js';
import { formHtml } from '../../app/js/ui/form.js';
import { objectHtml, applyAction } from '../../app/js/ui/objectpanel.js';

const t = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => v?.[k] ?? m);
const templates = () => Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length).map(([k, f]) => { try { return /** @type {[string, any]} */ ([k, f()]); } catch { return /** @type {[string, any]} */ ([k, null]); } }).filter(([, p]) => p?.building);
const unnamed = /<option value="([^"]*)"[^>]*>\s*(undefined|\[object Object\])?\s*<\/option>|\bundefined\b|NaN/;

export const checks = [
  ['settings and object panels have no choice or value without a name', (fail) => {
    for (const [name, p] of templates()) {
      const { model } = run(p, cat, rules), c = { project: p, rules, headerChoices: ['auto'], templates: [['house', 'House']], open: new Set(), layout: model.layout };
      const bad = formHtml(c).match(unnamed);
      if (bad) fail(`${name}: the settings show "${bad[0]}"`);
      for (const f of all(p)) {
        const html = objectHtml(c, f), m = html?.match(unnamed);
        if (!html || m) fail(`${name} ${f.kind} ${f.id}: the panel shows "${m?.[0] ?? 'nothing'}"`);
        if (!nameOf(f, t) || /undefined|null/.test(nameOf(f, t) + placeOf(f, t, 2))) fail(`${name} ${f.kind} ${f.id}: name "${nameOf(f, t)}"`);
      }
    }
  }],
  ['a distance to the end of the wall can be set and read back', (fail) => {
    for (const [name, p] of templates()) for (const f of all(p).filter((x) => x.kind === 'opening' || x.kind === 'dormer')) for (const side of ['left', 'right']) {
      const g = gaps(p, rules, f), sum = g.left + g.right, want = g[side] + 170;
      setGap(p, rules, f, side, want);
      const h = gaps(p, rules, f);
      if (Math.abs(h[side] - want) > 1 || Math.abs(h.left + h.right - sum) > 1) fail(`${name} ${f.id}: ${side} ${want} asked, ${JSON.stringify([h.left, h.right])} set, together ${sum}`);
    }
  }],
  ['the free width beside an inner wall can be set and read back', (fail) => {
    for (const [name] of templates()) {
      const ids = all(project[name]()).filter((x) => x.kind === 'wall' && !x.obj.exterior).map((x) => x.id);
      for (const id of ids) {
        const p = project[name](), f = all(p).find((x) => x.kind === 'wall' && x.id === id), before = clearances(p, rules, f);
        if (!before.length) { fail(`${name} ${id}: no wall opposite`); continue; }
        setClearance(p, rules, f, before[0].key, before[0].mm - 50);
        const now = clearances(p, rules, f).find((x) => x.key === before[0].key);
        if (now?.mm !== before[0].mm - 50) fail(`${name} ${id}: ${before[0].mm - 50} asked, ${now?.mm} set`);
      }
    }
  }],
  ['every door and window and wall has an outline in 3D', (fail) => {
    for (const [name, p] of templates()) {
      const { model } = run(p, cat, rules);
      // an existing wall is there already: it is not generated, nor is a door through it
      const there = (f) => (f.kind === 'wall' ? f.obj : f.view.walls.find((w) => w.id === f.obj.wall))?.existing;
      for (const f of all(p).filter((x) => !there(x))) {
        const loops = outline3d(f, model.layout);
        if (!loops.length || loops.flat(2).some((v) => !Number.isFinite(v))) fail(`${name} ${f.kind} ${f.id}: no outline`);
      }
    }
  }],
  ['the outline of a shed wall runs from its floor to its top', (fail) => {
    const p = project.gardenShed(), { layout } = run(p, cat, rules).model, z = outline3d(all(p).find((f) => f.kind === 'wall'), layout).flat().map((q) => q[2]);
    if (Math.min(...z) !== layout.zF || Math.max(...z) !== layout.zTop) fail(`${Math.min(...z)} to ${Math.max(...z)} instead of ${layout.zF} to ${layout.zTop}`);
  }],
  ['duplicate, centre, add and delete change only that object', (fail) => {
    const p = project.referenceHouse(), c = { project: p, rules }, n = p.building.openings.length, rest = JSON.stringify([p.building.walls, p.building.rooms]);
    const copy = applyAction(c, { kind: 'opening', id: 'w1' }, 'duplicate'), added = applyAction(c, { kind: 'wall', id: 'south' }, 'add-window');
    if (!copy || !added || copy.id === added.id || p.building.openings.length !== n + 2) fail(`openings ${n} → ${p.building.openings.length}`);
    applyAction(c, copy, 'delete'); applyAction(c, added, 'delete');
    if (p.building.openings.length !== n || JSON.stringify([p.building.walls, p.building.rooms]) !== rest) fail('delete did not restore the plan');
  }],
];
