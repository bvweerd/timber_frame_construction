// npm run snapshot: summaries of fixed example projects against tools/snapshots/*.json, so a change of output never
// goes unnoticed. A deliberate change: `npm run snapshot -- --update` in its own commit.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cat, rules, project, run, rng, purlinHouse } from './lib.mjs';
import { randomHouse } from '../app/js/import/generate.js';

const dir = path.join(ROOT, 'tools/snapshots'), update = process.argv.includes('--update');
fs.mkdirSync(dir, { recursive: true });
const variant = (name, f) => { const p = project.friggebod(); f(p.building, p); return [name, p]; };
const CASES = [
  ['friggebod', project.friggebod()],
  variant('long-steep', (B) => { Object.assign(B, { length: 5000, depth: 3000, wallHeight: 2400 }); Object.assign(B.roof, { pitch: 30, overhang: 450 }); }),
  variant('side-windows', (B) => { B.openings.push({ id: 's1', wall: 'left', kind: 'window', centre: 0, width: 900, height: 900, sill: null }, { id: 's2', wall: 'right', kind: 'window', centre: 300, width: 600, height: 600, sill: 1100 }); }),
  variant('attefall-small', (B, p) => { p.settings.buildingType = 'attefall'; Object.assign(B, { length: 4800, depth: 3600 }); B.openings = [{ id: 'd1', wall: 'back', kind: 'door', centre: -1000, width: 1000, height: null, hinge: 'right' }]; }),
  ['reference-house', project.referenceHouse()],
  (() => { const p = project.referenceHouse(); p.building.buildUps.exterior = 'wall_double_crossed'; return ['reference-house-crossed', p]; })(),
  (() => { const p = project.referenceHouse(); p.building.buildUps.exterior = 'wall_double_parallel'; return ['reference-house-parallel', p]; })(),
  ['two-storeys', project.twoStorey()],
  ['storey-and-a-half', project.storeyAndHalf()],
  ['storey-and-a-half-purlins', project.storeyAndHalfPurlins()],
  ['storey-and-a-half-tie', project.storeyAndHalfTie()],
  ['bungalow-torsby', project.bungalowTorsby()],
  (() => { const p = project.referenceHouse(); p.building.roof.structure = 'site_truss'; return ['reference-house-site-truss', p]; })(),
  ['reference-house-purlins', purlinHouse(1)],
  (() => { const r = rng(7); let p; do p = randomHouse(r); while (p.building.walls.filter((w) => w.exterior).length !== 6); return ['generated-l-house', p]; })(),
];
const r1 = (x) => Math.round(x * 10) / 10;
function summary(p) {
  const r = run(p, cat, rules);
  return {
    messages: r.model.messages.map((m) => `[${m.type}] ${m.code}: ${m.text}`),
    parts: r.parts.map((x) => `${x.pos} ${x.name} ${x.section} ${r1(x.length)} ×${x.count}${x.rip ? ` rip ${r1(x.rip)}` : ''}`),
    fixings: Object.entries(r.model.fixings.reduce((m, f) => { const k = f.kind === 'bolt' ? `bolt M${f.d}×${f.L}` : `${f.type}×${f.L}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort(),
    items: r.model.items.map((i) => `${i.id} ×${i.count}`),
    cutting: r.cutting.sections.map((s) => `${s.group} ${s.section}: ${s.buy.map((b) => `${b.count}×${b.length}`).join(', ')}`),
    costs: r.costs, weight: Math.round(r.weight),
    wallMembers: Object.fromEntries([...r.model.members].map(([k, v]) => [k, v.map((m) => `${m.role} ${r1(m.u0)}..${r1(m.u1)} ${r1(m.z0)}..${r1(m.z1)}`)])),
  };
}
let diffs = 0;
for (const [name, p] of CASES) {
  const now = summary(p), file = path.join(dir, `${name}.json`);
  if (update || !fs.existsSync(file)) { fs.writeFileSync(file, `${JSON.stringify(now, null, 1)}\n`); console.log(`snapshot: ${name} written`); continue; }
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const k of Object.keys(now)) if (JSON.stringify(now[k]) !== JSON.stringify(old[k])) {
    diffs++;
    const a = [].concat(old[k] ?? []), b = [].concat(now[k]);
    const gone = a.filter((x) => !b.some((y) => JSON.stringify(y) === JSON.stringify(x))), added = b.filter((x) => !a.some((y) => JSON.stringify(y) === JSON.stringify(x)));
    console.log(`snapshot: ${name}.${k} changed\n  - ${gone.slice(0, 5).map((x) => JSON.stringify(x)).join('\n  - ')}\n  + ${added.slice(0, 5).map((x) => JSON.stringify(x)).join('\n  + ')}`);
  }
}
if (diffs) { console.log(`snapshot: ${diffs} difference(s); if intended: npm run snapshot -- --update (own commit)`); process.exit(1); }
console.log(`snapshot: ${CASES.length} cases unchanged`);
