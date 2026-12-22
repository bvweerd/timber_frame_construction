// npm run pins [n]: generated houses with random pins (docs/plan.md phase 5). Nothing may be lost:
//  - no exception, no technical error (check.*, material.*, generate.*)
//  - every pin is reported (applied, rejected with the rule, or unused) and stays in the project after save → load
//  - an applied pin shows in the model: a removed stud is gone, a moved or added stud is where the pin says, a
//    noggin is there; a pinned header section is used or its failure is an error – never replaced
//  - after a change of the plan (another exterior build-up) the pins are still kept and reported
//  - deterministic
import { cat, rules, project, run, rng } from './lib.mjs';
import { randomHouse } from '../app/js/import/generate.js';

const N = Number(process.argv[2] ?? 300);
const TECH = /^(check\.|material\.|generate\.)/;
const HEADERS = ['45x120', '45x145', '45x195', '45x220', '90x225', '140x270', '190x315'];
const r = rng(20261221), fails = [], stats = { applied: 0, rejected: 0, unused: 0 };
const sig = (res) => res.model.parts.map((d) => `${d.name}|${Math.round(d.length)}|${d.mid.map(Math.round)}`).join(';');
const pick = (l) => l[Math.floor(r() * l.length)];

for (let i = 0; i < N; i++) {
  const p = randomHouse(r);
  const base = run(p, cat, rules), L = base.model.layout;
  const walls = [...base.model.members.keys()];
  const n = 1 + Math.floor(r() * 6);
  for (let k = 0; k < n; k++) {
    const w = pick(walls), studs = base.model.members.get(w).filter((m) => m.role === 'stud'), [f0, f1] = L.frames[w];
    const kind = pick(['stud.remove', 'stud.move', 'stud.add', 'noggin', 'header']);
    const id = `pin${p.pins.length + 1}`, layer = L.refLayer[w];
    if (kind === 'header') { const o = pick(p.building.openings); if (o) o.header = pick(HEADERS); continue; }
    if ((kind === 'stud.remove' || kind === 'stud.move') && !studs.length) continue;
    const s = pick(studs);
    if (kind === 'stud.remove') p.pins.push({ id, kind, wall: w, layer, u: s.u0 });
    if (kind === 'stud.move') p.pins.push({ id, kind, wall: w, layer, u: s.u0, to: Math.round(s.u0 + pick([-1, 1]) * (100 + Math.floor(r() * 250))) });
    if (kind === 'stud.add') p.pins.push({ id, kind, wall: w, layer, u: Math.round(f0 + r() * (f1 - f0)) });
    if (kind === 'noggin') p.pins.push({ id, kind, wall: w, layer, u: Math.round(f0 + r() * (f1 - f0)), z: 600 + Math.floor(r() * 1200) });
  }
  const before = JSON.stringify(p.pins);
  const res = run(p, cat, rules), M = res.model;
  if (M.exception) { fails.push(`#${i}: exception ${M.exception.stack}`); continue; }
  for (const m of M.messages) if (m.type === 'error' && TECH.test(m.code)) fails.push(`#${i}: ${m.text}`);
  if (JSON.stringify(p.pins) !== before) fails.push(`#${i}: the run changed the pins`);
  if (JSON.stringify(project.normalise(JSON.parse(JSON.stringify(p))).pins) !== before) fails.push(`#${i}: save → load changes the pins`);
  for (const pin of p.pins) {
    const st = M.pinReport?.[pin.id];
    if (!st) { fails.push(`#${i}: pin ${pin.id} (${pin.kind}) is not reported`); continue; }
    stats[st]++;
    if (st !== 'applied') continue;
    const ms = M.members.get(pin.wall) ?? [];
    const has = (u, role) => ms.some((m) => Math.abs(m.u0 - u) < 1 && (!role || m.role === role));
    if (pin.kind === 'stud.remove' && has(pin.u, 'stud')) fails.push(`#${i}: removed stud ${pin.id} is still there`);
    if (pin.kind === 'stud.move' && !has(pin.to, 'stud')) fails.push(`#${i}: moved stud ${pin.id} is not at ${pin.to}`);
    if (pin.kind === 'stud.add' && !has(pin.u, 'stud')) fails.push(`#${i}: added stud ${pin.id} is missing`);
    if (pin.kind === 'noggin' && !ms.some((m) => m.role === 'noggin' && Math.abs(m.z0 - pin.z) < 1)) fails.push(`#${i}: noggin ${pin.id} is missing`);
  }
  // a pinned header: used, or an error that names it
  for (const o of p.building.openings.filter((x) => !['auto', 'solid', 'packed', 'glulam'].includes(x.header ?? 'auto'))) {
    const s = M.strength.find((x) => x.member === `Header ${o.id}`);
    const err = M.messages.some((m) => m.type === 'error' && m.text.includes(o.id));
    if (s && !s.section.includes(o.header) && !err) fails.push(`#${i}: header ${o.id} pinned ${o.header} became ${s.section}`);
  }
  if (sig(res) !== sig(run(p, cat, rules))) fails.push(`#${i}: not deterministic`);
  // the plan changes: the pins stay and are reported
  const q = JSON.parse(JSON.stringify(p));
  q.building.buildUps.exterior = pick(['wall_standard_195', 'wall_standard_170', 'wall_double_crossed', 'wall_double_parallel']);
  const res2 = run(q, cat, rules);
  if (res2.model.exception) fails.push(`#${i} (changed): exception ${res2.model.exception.message}`);
  if (JSON.stringify(q.pins) !== before) fails.push(`#${i} (changed): pins lost`);
  for (const pin of q.pins) if (!res2.model.pinReport?.[pin.id]) fails.push(`#${i} (changed): pin ${pin.id} not reported`);
  for (const m of res2.model.messages) if (m.type === 'error' && TECH.test(m.code)) fails.push(`#${i} (changed): ${m.text}`);
}
console.log(`pins: ${N} houses with random pins – ${stats.applied} applied, ${stats.rejected} rejected with a rule, ${stats.unused} unused`);
if (fails.length) { console.log([...new Set(fails)].slice(0, 30).join('\n')); console.log(`pins: ${fails.length} failure(s)`); process.exit(1); }
console.log('pins: ok – nothing lost');
