// npm run snapshot: summaries of fixed example projects against tools/snapshots/*.json, so a change of output never
// goes unnoticed: every template of core/project.js (found by itself, so a new template is never left out) and
// variants of the shed and the houses. The summary has the messages, parts, fixings, items, cutting, costs, the wall
// members and, per group of parts (their origin rule) and per kind of shape, a hash of the rounded geometry, so a part
// that moves with the same length is caught too. A deliberate change: `npm run snapshot -- --update` in its own commit.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cat, rules, project, run, rng, purlinHouse } from './lib.mjs';
import { randomHouse } from '../app/js/import/generate.js';

const dir = path.join(ROOT, 'tools/snapshots'), update = process.argv.includes('--update');
fs.mkdirSync(dir, { recursive: true });
const variant = (name, f) => { const p = project.gardenShed(); f(p.building, p); return [name, p]; };
// a template is every function of core/project.js without arguments that returns a project; the names of the
// snapshot files of the first templates are kept
const NAMES = { referenceHouse: 'reference-house', twoStorey: 'two-storeys', storeyAndHalf: 'storey-and-a-half', storeyAndHalfPurlins: 'storey-and-a-half-purlins', storeyAndHalfTie: 'storey-and-a-half-tie', bungalowTorsby: 'bungalow-torsby' };
const kebab = (k) => NAMES[k] ?? k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const TEMPLATES = Object.entries(project).filter(([, f]) => typeof f === 'function' && f.length === 0).map(([k, f]) => { try { const p = f(); return p?.building ? [kebab(k), p] : null; } catch { return null; } }).filter(Boolean);
/** A template on a plot of 30 × 36 m that rises `d` m from west to east, its middle at +131. */
function onSlope(template, floorLevel, d) { const p = project[template](), sw = 131 - d / 2, se = 131 + d / 2; p.site = { ...p.site, floorLevel, plot: { width: 30000, depth: 36000, levels: { sw, se, ne: se, nw: sw } } }; return p; }
const CASES = [
  ...TEMPLATES,
  variant('long-steep', (B) => { Object.assign(B, { length: 5000, depth: 3000, wallHeight: 2400 }); Object.assign(B.roof, { pitch: 30, overhang: 450 }); }),
  variant('side-windows', (B) => { B.openings.push({ id: 's1', wall: 'left', kind: 'window', centre: 0, width: 900, height: 900, sill: null }, { id: 's2', wall: 'right', kind: 'window', centre: 300, width: 600, height: 600, sill: 1100 }); }),
  variant('shed-small', (B, p) => { p.settings.buildingType = 'complement'; Object.assign(B, { length: 4800, depth: 3600 }); B.openings = [{ id: 'd1', wall: 'back', kind: 'door', centre: -1000, width: 1000, height: null, hinge: 'right' }]; }),
  (() => { const p = project.referenceHouse(); p.building.buildUps.exterior = 'wall_double_crossed'; return ['reference-house-crossed', p]; })(),
  (() => { const p = project.referenceHouse(); p.building.buildUps.exterior = 'wall_double_parallel'; return ['reference-house-parallel', p]; })(),
  (() => { const p = project.referenceHouse(); p.building.roof.structure = 'site_truss'; return ['reference-house-site-truss', p]; })(),
  ['reference-house-purlins', purlinHouse(1)],
  ['crawl-house-slope', onSlope('crawlHouse', 131.8, 3)], ['reference-house-slope', onSlope('referenceHouse', 131.2, 1.5)],
  (() => { const p = project.basementHouse(); delete p.site.plot; delete p.site.floorLevel; return ['basement-house-flat', p]; })(),
  (() => { const r = rng(7); let p; do p = randomHouse(r); while (p.building.walls.filter((w) => w.exterior).length !== 6); return ['generated-l-house', p]; })(),
];
const r1 = (x) => Math.round(x * 10) / 10;
const mm = (v) => v.map((x) => Math.round(x) || 0).join(',');
const dir3 = (v) => v.map((x) => Math.round(x * 1000) || 0).join(',');
/** Per group (a part's origin rule, a shape's name): count and a hash of the rounded geometry of its members. */
function geometry(model) {
  const groups = new Map();
  for (const d of [...model.parts, ...model.shapes]) {
    const key = d.origin ?? `shape: ${d.name}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(`${d.name}|${d.section ?? ''}|${mm([d.length, d.w, d.t])}|${mm(d.mid)}|${dir3(d.n)}|${dir3(d.U)}`);
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, `${v.length} ${crypto.createHash('sha1').update(v.sort().join('\n')).digest('hex').slice(0, 12)}`]));
}
function summary(p) {
  const r = run(p, cat, rules);
  return {
    messages: r.model.messages.map((m) => `[${m.type}] ${m.code}: ${m.text}`),
    parts: r.parts.map((x) => `${x.pos} ${x.name} ${x.section} ${r1(x.length)} ×${x.count}${x.rip ? ` rip ${r1(x.rip)}` : ''}`),
    fixings: Object.entries(r.model.fixings.reduce((m, f) => { const k = f.kind === 'bolt' ? `bolt M${f.d}×${f.L}` : `${f.type}×${f.L}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort(),
    items: r.model.items.map((i) => `${i.id} ×${i.count}`),
    cutting: r.cutting.sections.map((s) => `${s.group} ${s.section}: ${s.buy.map((b) => `${b.count}×${b.length}`).join(', ')}`),
    costs: r.costs, weight: Math.round(r.weight),
    geometry: geometry(r.model),
    wallMembers: Object.fromEntries([...r.model.members].map(([k, v]) => [k, v.map((m) => `${m.role} ${r1(m.u0)}..${r1(m.u1)} ${r1(m.z0)}..${r1(m.z1)}`)])),
  };
}
let diffs = 0;
const told = [];
for (const [name, p] of CASES) {
  const now = summary(p), file = path.join(dir, `${name}.json`);
  if (update || !fs.existsSync(file)) { fs.writeFileSync(file, `${JSON.stringify(now, null, 1)}\n`); console.log(`snapshot: ${name} written`); continue; }
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const k of Object.keys(now)) if (JSON.stringify(now[k]) !== JSON.stringify(old[k])) {
    diffs++;
    // an object (geometry, wall members) is compared per key: the groups that changed
    const entries = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).map(([key, x]) => `${key}: ${JSON.stringify(x)}`) : [].concat(v ?? []));
    const a = entries(old[k]), b = entries(now[k]);
    const gone = a.filter((x) => !b.some((y) => JSON.stringify(y) === JSON.stringify(x))), added = b.filter((x) => !a.some((y) => JSON.stringify(y) === JSON.stringify(x)));
    told.push(`snapshot: ${name}.${k} changed\n  - ${gone.slice(0, 5).map((x) => JSON.stringify(x)).join('\n  - ')}\n  + ${added.slice(0, 5).map((x) => JSON.stringify(x)).join('\n  + ')}`); console.log(told.at(-1));
  }
}
// a snapshot file without a case (a template renamed or removed)
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !CASES.some(([n]) => `${n}.json` === x))) {
  if (update) { fs.unlinkSync(path.join(dir, f)); console.log(`snapshot: ${f} removed (no such case)`); } else { diffs++; console.log(`snapshot: ${f} has no case (a template renamed or removed?)`); }
}
if (diffs && process.env.GITHUB_ACTIONS) console.log(`::error title=snapshot::${told.slice(0, 8).join('\n').slice(0, 3000).replaceAll('%', '%25').replaceAll('\n', '%0A')}`); // on the page of the run
if (diffs) { console.log(`snapshot: ${diffs} difference(s); if intended: npm run snapshot -- --update (own commit)`); process.exit(1); }
console.log(`snapshot: ${CASES.length} cases unchanged`);
