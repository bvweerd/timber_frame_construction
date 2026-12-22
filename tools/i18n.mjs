// npm run i18n: collect the texts of the UI and report what app/i18n/sv.json and nl.json lack, no longer need, or
// lose (a {placeholder} of the key missing in the translation). After tools/i18n.mjs of home_electrical_plans
// (docs/provenance.md). The texts:
//  - t('…') with a literal in app/js (not a template with ${…}), data-t / data-t-title in app/index.html
//  - labels that are translated where they are shown: [key, 'Label'] pairs (options, modes, templates)
//  - the names of the parts and the tab names the tables pass through t(): every part, shape and member name of the
//    templates, as the generators make them
//   node tools/i18n.mjs --list   all keys as JSON (to start a translation)   --all   every missing key   -v   unused keys
// The messages of the checks stay English for now: they are made with their numbers in them (docs/plan.md phase 11).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cat, rules, project, run } from './lib.mjs';

const keys = new Set();
// not a text: an identifier (kingStud, wall_standard_195) or a name with a project id in it (Door d1)
const ident = (s) => /^[a-z]+[A-Z]\w*$|^\w+_\w+$/.test(s) || /\b[dws]\d+$/.test(s);
const add = (s) => { if (s && /\p{L}{2}/u.test(s) && !ident(s)) keys.add(s); };
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })(path.join(ROOT, 'app/js'));
const lit = /\btv?\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*[,)]/g;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(lit)) add(m[2].replace(/\\'/g, "'"));
  // [key, 'Label'] pairs of choices (options(), MODES, TEMPLATE_NAMES)
  for (const m of src.matchAll(/\[\s*'[\w-]+',\s*'((?:\\'|[^'])+)'\s*\]/g)) if (/^[A-Za-z]/.test(m[1]) && /[a-z]{2}/.test(m[1]) && m[1].length > 3) add(m[1].replace(/\\'/g, "'"));
  // picture cards: ['key', 'Label', 'picture'], and a text chosen by a condition: t(x ? 'One' : 'Other')
  for (const m of src.matchAll(/\[\s*'[\w-]+',\s*'((?:\\'|[^'])+)',\s*'\w+'\s*\]/g)) add(m[1]);
  for (const m of src.matchAll(/\bt\([^()']*(?:\([^()']*\)[^()']*)*\?[^\n]*/g)) for (const x of m[0].matchAll(/[?:] '([A-Z][^']+)'/g)) add(x[1]);
  // sheet titles: add('K-01', 'Title', …) in output/sheets.js
  for (const m of src.matchAll(/\badd\(.*?,\s*'((?:\\'|[^'])+)',\s*\[/g)) add(m[1]);
  // the help of the plan editor: { mode: 'Text', … }
  // number fields: num(id, 'Label', …)
  for (const m of src.matchAll(/\bnum\(\s*'\w+',\s*'((?:\\'|[^'])+)'/g)) add(m[1]);
  for (const m of src.matchAll(/\b(?:select|exterior|interior|door|window|room|stairs): '((?:\\'|[^'])+)'/g)) add(m[1]);
}
const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
for (const m of html.matchAll(/<(\w+)[^>]*\sdata-t(?:\s[^>]*)?>([^<]+)</g)) add(m[2].trim());
for (const m of html.matchAll(/title="([^"]+)"[^>]*data-t-title/g)) add(m[1]);
// the names of the choices that come from rules/ (building types, build-ups, coverings, terrain, heating, ventilation)
for (const v of [...Object.values(rules.buildingTypes), ...Object.values(rules.buildUps), ...Object.values(rules.structure.wind.terrain),
  ...Object.values(rules.physics.heating.systems), ...Object.values(rules.physics.ventilation.systems)]) add(v.name);
// the permit document: checklists, inspection plan and waste plan (rules/permit.yaml)
for (const list of ['drawings', 'technical', 'control', 'waste']) for (const x of rules.permit[list]) for (const k of ['name', 'note', 'what', 'who', 'how', 'against']) add(x[k]);
for (const k of Object.keys(rules.framing.house_roof.coverings)) add(k.replace(/_/g, ' '));
// texts chosen by a condition or passed through a helper (title block, elevations, site plan, sheet titles)
for (const k of ['north', 'east', 'south', 'west', 'New house', 'New outbuilding', 'Extension', 'Wall framing plan', 'Wall framing plan, upper storey', 'Scale', 'Drawing', 'Builder', 'Property', 'Revision', 'Date', 'Project', 'side of the entrance', 'left', 'right', 'top', 'bottom']) add(k);
for (const k of ['door', 'window', 'auto', 'solid', 'one storey', 'two storeys', 'storey and a half (1½)', 'slab on ground (platta på mark)', 'crawl space (krypgrund)']) add(k);
// the foundation and floor heating plans and details: texts chosen by a condition or from a table
for (const k of ['edge all round: {low} at the bottom, 2 at the top', 'corner bars, legs 750 × 750, one for every bar at every corner', 'strip under wall {wall}, at the bottom, tied to the edge bars it meets', 'pad {size} × {size}, at the bottom, half of them each way', 'strip footing all round, at the bottom',
  'pipe 17 × 2.0 tied under the mesh, one colour per loop; each loop in one piece', 'pipe 17 × 2.0 in the grooves of the chipboard with aluminium plates, across the joists; each loop in one piece', 'water {a} / {b} °C at {te} °C outside; {kw} kW, of which {d} kW downwards', 'water {a} / {b} °C at {te} °C outside; {kw} kW',
  'joist 45 × {d} c/c {c}, 95 mm mineral wool between them: most of the heat goes up', 'joist 45 × {d} c/c {c}, the space between filled with mineral wool: the heat goes up', 'loop', 'room', 'pipe', 'spacing', 'flow', 'floor', 'Manifold in (fördelare)', 'Manifold upstairs in']) add(k);
for (const c of Object.values(rules.physics.floor_heating.coverings)) add(c.name);
// the names of objects and places (core/objects.js)
for (const k of ['Front facade', 'Back facade', 'Left facade', 'Right facade', 'Distance to the left corner', 'Distance to the right corner', 'Distance to the left end', 'Distance to the right end', 'Distance to the front end', 'Distance to the back end']) add(k);
// the names the generators give: parts, shapes and wall members of every template (parts list, drawings)
for (const make of [project.gardenShed, project.referenceHouse, project.crawlHouse, project.twoStorey, project.storeyAndHalf, project.storeyAndHalfPurlins, project.storeyAndHalfTie, project.bungalowTorsby, project.annex, project.garage, project.extension]) {
  const m = run(make(), cat, rules).model;
  for (const d of [...m.parts, ...(m.shapes ?? [])]) add(d.name);
  for (const st of m.layout?.storeys ?? []) for (const r of st.rooms ?? []) add(r.name);
  for (const b of m.physics?.buildUps ?? []) { add(b.name); for (const l of b.layers) if (l.d >= 1) add(l.name.replace(/\d+/g, '#')); }
  for (const e of m.physics?.elements ?? []) if (e.kind === 'floor') add(e.name);
  for (const list of m.members?.values() ?? []) for (const x of list) add(x.name ?? x.role);
}
// site-built trusses with a raised heel (heel posts, heel diagonals, the cladding over the heel)
{
  const p = project.referenceHouse(); p.building.roof.structure = 'site_truss'; p.building.roof.heel = 450;
  const m = run(p, cat, rules).model;
  for (const d of [...m.parts, ...(m.shapes ?? [])]) add(d.name);
}
const all = [...keys].sort((a, b) => a.localeCompare(b));
if (process.argv.includes('--list')) { console.log(JSON.stringify(Object.fromEntries(all.map((k) => [k, ''])), null, 1)); process.exit(0); }
let bad = 0;
for (const lang of ['sv', 'nl']) {
  const f = path.join(ROOT, `app/i18n/${lang}.json`);
  const dict = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  const miss = all.filter((k) => !dict[k]);
  const extra = Object.keys(dict).filter((k) => !k.startsWith('//') && !keys.has(k));
  const ph = Object.entries(dict).filter(([k, v]) => !k.startsWith('//') && v && [...k.matchAll(/\{\w+\}/g)].some((m) => !v.includes(m[0])));
  console.log(`${lang}: ${all.length} texts · ${miss.length} missing · ${extra.length} unused · ${ph.length} with lost placeholders`);
  for (const m of miss.slice(0, process.argv.includes('--all') ? 1e9 : 15)) console.log(`  missing: ${m}`);
  for (const [k] of ph) console.log(`  placeholder: ${k}`);
  if (process.argv.includes('-v')) for (const e of extra) console.log(`  unused: ${e}`);
  bad += miss.length + ph.length;
}
process.exit(bad ? 1 : 0);
