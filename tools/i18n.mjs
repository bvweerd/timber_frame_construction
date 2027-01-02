// npm run i18n: collect the texts of the UI and report what app/i18n/sv.json and nl.json lack, no longer need, or
// lose (a {placeholder} of the key missing in the translation). After tools/i18n.mjs of home_electrical_plans
// (docs/provenance.md). The texts:
//  - t('…') with a literal in app/js (not a template with ${…}), data-t / data-t-title in app/index.html
//  - labels that are translated where they are shown: [key, 'Label'] pairs (options, modes, templates)
//  - the names of the parts and the tab names the tables pass through t(): every part, shape and member name of the
//    templates, as the generators make them
//   node tools/i18n.mjs --list   all keys as JSON (to start a translation)   --all   every missing key   -v   unused keys
//  - the messages, the summary and the checks (tools/messagekeys.mjs): patterns with {0}, {1} … for their numbers, and what
//    the messages of the templates still have in English after tm()
import { serviceName } from '../app/js/core/objects.js';
import { ABOUT } from '../app/js/ui/objectpanel.js';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cat, rules, project, run, withSauna, purlinHouse, monoRafterHouse, tieTwoStorey, steppedPurlinHouse, steppedTieHouse, footPostBungalow, setbackDormerHouse, gableDormerHouse, halfTieL } from './lib.mjs';
import { messageKeys, engineTexts, sourcesOf } from './messagekeys.mjs';
import { setLanguage, tm, unknownParts } from '../app/js/ui/i18n.js';

const keys = new Set();
// not a text: an identifier (kingStud, wall_standard_195) or a name with a project id in it (Door d1)
const ident = (s) => /^[a-z]+[A-Z]\w*$|^\w+_\w+$/.test(s) || /\b[dws]\d+$/.test(s);
const add = (s) => { if (s && !s.startsWith('<') && /\p{L}{2}/u.test(s) && !ident(s)) keys.add(s); };
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })(path.join(ROOT, 'app/js'));
const lit = /\btv?\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*[,)]/g;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(lit)) add(m[2].replace(/\\'/g, "'"));
  // [key, 'Label'] pairs of choices (options(), MODES, TEMPLATE_NAMES)
  for (const m of src.matchAll(/\[\s*'[\w-]*',\s*'((?:\\'|[^'])+)'\s*\]/g)) if (/^[A-Za-z]/.test(m[1]) && /[a-z]{2}/.test(m[1]) && m[1].length > 3) add(m[1].replace(/\\'/g, "'"));
  // picture cards: ['key', 'Label', 'picture'], and a text chosen by a condition: t(x ? 'One' : 'Other')
  for (const m of src.matchAll(/\[\s*'[\w-]+',\s*'((?:\\'|[^'])+)',\s*'\w+'\s*\]/g)) add(m[1]);
  for (const m of src.matchAll(/\bt\([^()']*(?:\([^()']*\)[^()']*)*\?[^\n]*/g)) for (const x of m[0].matchAll(/[?:] '([A-Z][^']+)'/g)) add(x[1]);
  // sheet titles: add('K-01', 'Title', …) in output/sheets.js
  for (const m of src.matchAll(/\badd\(.*?,\s*'((?:\\'|[^'])+)',\s*\[/g)) add(m[1]);
  // a title with the codes that belong to it: ['Headers', /header/]
  for (const m of src.matchAll(/'([A-Z](?:\\'|[^'])+)', \/(?=\S)/g)) add(m[1]);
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
// the stages of the deliveries (rules/deliveries.yaml)
for (const x of rules.deliveries.stages) for (const k of ['name', 'note']) add(x[k]);
// the budget (rules/budget.yaml)
for (const x of [...Object.values(rules.budget.groups).map((name) => ({ name })), ...rules.budget.posts, rules.budget.contingency, rules.budget.turnkey]) for (const k of ['name', 'note', 'source']) add(x[k]);
// the climate impact (rules/carbon.yaml)
for (const x of [...Object.values(rules.carbon.groups).map((name) => ({ name })), ...Object.values(rules.carbon.factors), ...rules.carbon.together]) add(x.name);
for (const x of Object.values(rules.carbon.products)) add(x.stand_in);
for (const k of Object.keys(rules.framing.house_roof.coverings)) add(k.replace(/_/g, ' '));
// texts chosen by a condition or passed through a helper (title block, elevations, site plan, sheet titles)
for (const k of ['north', 'east', 'south', 'west', 'New house', 'New outbuilding', 'Extension', 'Wall framing plan', 'Wall framing plan, upper storey', 'Scale', 'Drawing', 'Builder', 'Property', 'Revision', 'Date', 'Project', 'side of the entrance', 'left', 'right', 'top', 'bottom']) add(k);
// the points of the installations (core/objects.js serviceName, ui/objectpanel.js ABOUT) and their plans (output/servicesplan.js)
for (const id of ['stack', 'hood', 'unit', 'manifold', 'intake', 'riser:exhaust', 'riser:supply', 'riser:cooker', 'riser:heating', 'heater', 'heatmanifold', 'cooker:x', 'radiator:x', 'towel:x', 'supply:x', 'exhaust:x', 'vent:x', 'drain:x']) add(serviceName(id));
for (const x of Object.values(ABOUT)) add(x);
for (const k of ['cold', 'cold + hot', 'water', 'point', 'from left', 'from front', 'Exhaust fan', 'Ventilation unit (FTX)', 'Connections of the exhaust air heat pump', 'Drains and taps', 'Connection points and valves', 'connections on the unit: U outdoor air (uteluft), T supply (tilluft), F exhaust (frånluft), A used air (avluft), Ø160 each; condensate to the floor drain; a socket of its own', 'connections: F exhaust (frånluft), A used air (avluft), Ø160 each; a socket of its own']) add(k);
for (const k of ['drain in the floor, along the joists', 'drain under the joists, in a lowered ceiling', 'ventilation unit (FTX), in {r}', 'exhaust air heat pump, in {r}', 'exhaust fan, in {r}', 'WC', 'basin', 'kitchen sink', 'washing machine', 'floor drain', 'stack Ø110 with its vent through the roof, boxed in and with an access point 400 mm above the floor', 'vent Ø110 straight up through the roof, boxed in', 'the back of the plan', 'the front of the plan', 'the left', 'the right',
  'on the ceiling joists or bottom chords in the cold attic, under and in the loose-fill, insulated; every passage of the vapour barrier with a collar', 'under the ceiling, in a lowered part or boxed in; through the walls between the studs']) add(k);
for (const k of ['door', 'window', 'auto', 'solid', 'one storey', 'two storeys', 'storey and a half (1½)', 'slab on ground (platta på mark)', 'crawl space (krypgrund)', 'unheated basement (källare)']) add(k);
// the foundation and floor heating plans and details: texts chosen by a condition or from a table
for (const k of ['edge all round: {low} at the bottom, 2 at the top', 'corner bars, legs 750 × 750, one for every bar at every corner', 'strip under wall {wall}, at the bottom, tied to the edge bars it meets', 'pad {size} × {size}, at the bottom, half of them each way', 'strip footing all round, at the bottom',
  'pipe 17 × 2.0 tied under the mesh, one colour per loop; each loop in one piece', 'pipe 17 × 2.0 in the grooves of the chipboard with aluminium plates, across the joists; each loop in one piece', 'water {a} / {b} °C at {te} °C outside; {kw} kW, of which {d} kW downwards', 'water {a} / {b} °C at {te} °C outside; {kw} kW',
  'joist 45 × {d} c/c {c}, 95 mm mineral wool between them: most of the heat goes up', 'joist 45 × {d} c/c {c}, the space between filled with mineral wool: the heat goes up', 'loop', 'room', 'pipe', 'spacing', 'flow', 'floor', 'Manifold in (fördelare)', 'Manifold upstairs in']) add(k);
for (const c of Object.values(rules.physics.floor_heating.coverings)) add(c.name);
// the parts of the messages about the way out and the garage (generate/house/windowrules.js notCounted, fire.js garageFire)
for (const k of ['{0} in a room that is open to the stairs, where the smoke comes up',
  '{0} above a lower roof or a canopy',
  '{0} in the sauna, which is no room to flee through',
  'the walls {0}',
  'the wall {0} of the existing house',
  'the floor above it',
  'its ceiling, or the walls on up to the roof boarding so that a fire does not pass through the attic',
  '{0} as fire-rated units (the list has ordinary ones)']) add(k);
// the names of objects and places (core/objects.js)
for (const k of ['Front facade', 'Back facade', 'Left facade', 'Right facade', 'Distance to the left corner', 'Distance to the right corner', 'Distance to the left end', 'Distance to the right end', 'Distance to the front end', 'Distance to the back end']) add(k);
// two storeys and a post on an inner wall over a crawl space: the timber, beams and footing under them
const OVER_CRAWL = [project.twoStorey, () => purlinHouse(1), project.storeyAndHalfPurlins].map((f) => () => { const p = f(); p.building.foundation = { kind: 'crawl' }; return p; });
// carports that ask other words than the template: one car, too much wind, no rafter long enough, posts and depth set by the user
const carportOf = (B, site) => () => { const p = project.carport(); Object.assign(p.building, B); Object.assign(p.site, site); return p; };
const CARPORTS = [carportOf({ length: 2700, cars: 1 }, {}), carportOf({ length: 3000, depth: 3000, posts: 2 }, { snowLoad: 5.5, terrain: 'I' }), carportOf({ length: 6000, depth: 6000, foundation: { kind: 'piers', depth: 600, ground: 'soft' } }, { windSpeed: 26, terrain: 'I' }), carportOf({ length: 8000 }, { snowLoad: 5.5 }), carportOf({ length: 'x', cars: 9, foundation: { kind: 'piers', ground: 'peat' } }, {}), carportOf({ depth: 2400, posts: 7 }, {}), carportOf({ clearHeight: 2000 }, { neighbour: { distance: 5000 } }), carportOf({ foundation: { kind: 'piers', ground: 'rock' } }, {}), carportOf({ foundation: { kind: 'piers', ground: 'moraine', depth: 700, groundwater: true } }, {}), carportOf({ foundation: { kind: 'piers', ground: 'sand' } }, {})];
const goods = new Set(['12 pcs', '1 × pack of 50', '3 × pack of 500', '4 × 25 pcs (90.0 pcs + 5 %)']);
/** A name; one with the size in it is translated by its pattern. */
const addName = (s) => { if (/^steel plate \d/.test(s ?? '')) goods.add(s); else add(s); };
// the names the generators give: parts, shapes and wall members of every template (parts list, drawings)
for (const make of [project.gardenShed, project.carport, ...CARPORTS, project.referenceHouse, project.hipHouse, project.lHouse, project.lGableHouse, project.monoHouse, project.leanTo, project.crawlHouse, project.basementHouse, ...OVER_CRAWL, project.twoStorey, project.storeyAndHalf, project.storeyAndHalfPurlins, project.storeyAndHalfTie, project.storeyAndHalfAttic, project.bungalowTorsby, project.annex, project.garage, project.extension]) {
  const m = run(make(), cat, rules).model;
  add(make().name);
  for (const d of [...m.parts, ...(m.shapes ?? []), ...(m.layout?.services?.shapes ?? [])]) addName(d.name);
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
for (const m of Object.values(messageKeys())) for (const k of m.keys()) keys.add(k.trim());
const made = new Set();
/** What one run says: the notes of the shopping list, the messages, the steps and the strength results. */
function collectMade(r) {
  const m = r.model;
  for (const l of r.shopping) for (const x of l.notes ?? [l.note]) if (x) made.add(x);
  for (const x of m.messages) made.add(x.text);
  for (const x of m.steps ?? []) made.add(x.text ?? x);
  for (const x of m.info) { made.add(x.label); made.add(x.value); }
  for (const x of m.strength ?? []) { made.add(x.member); made.add(x.section); for (const c of x.checks ?? []) made.add(c.check); }
}
for (const make of [project.gardenShed, project.carport, ...CARPORTS, project.referenceHouse, project.hipHouse, project.lHouse, project.lGableHouse, project.monoHouse, project.leanTo, project.crawlHouse, ...OVER_CRAWL, project.twoStorey, project.storeyAndHalf, project.storeyAndHalfPurlins, project.storeyAndHalfTie, project.storeyAndHalfAttic, project.bungalowTorsby, project.annex, project.garage, project.extension]) for (const heated of [false, true]) {
  const p = make(); if (heated && p.building) p.building.floorHeating = { ground: true, upper: true };
  collectMade(run(p, cat, rules));
}
// rooms no template has: a sauna as proposed, and with every other choice
for (const set of [null, { door: 'wood', gap: 'none', foil: 'none', height: 2400 }]) collectMade(run(withSauna(set), cat, rules));
// the shopping list (`goods`): every name of the catalogue, also what no template buys (a bought truss has its span after it), and the packs
(function walk(o) {
  if (!o || typeof o !== 'object') return;
  if (typeof o.name === 'string') for (const x of o.name.endsWith('–') ? ['', ...(/^(Roof|Gable) truss/.test(o.name) ? ['mono, '] : [])].map((m) => `${o.name} ${m}span 7000 mm, 27°`) : [o.name]) goods.add(x);
  for (const v of Object.values(o)) walk(v);
})([cat.fasteners, cat.materials, cat.timber]);
// the names of the parts of the other templates and of the variants of tools/lib.mjs (a lean-to, an overhang, dormers, purlins), as they
// stand in the parts list and the IFC file; the id of a window or a door is not translated
for (const make of [project.setbackHouse, project.overhangHouse, purlinHouse, monoRafterHouse, tieTwoStorey, steppedPurlinHouse, steppedTieHouse, footPostBungalow, setbackDormerHouse, gableDormerHouse, halfTieL]) {
  const m = run(make(), cat, rules).model;
  for (const d of [...m.parts, ...m.shapes, ...(m.layout?.services?.shapes ?? [])]) if (d.role !== 'window' && d.role !== 'door') goods.add(d.name);
}
const engine = engineTexts(rules);
const all = [...keys].sort((a, b) => a.localeCompare(b));
if (process.argv.includes('--list')) { console.log(JSON.stringify(Object.fromEntries(all.map((k) => [k, ''])), null, 1)); process.exit(0); }
const NAMES = /^(English|Nederlands|Svenska|Torsby|\w+2|\{0\}-front|s\{0\}wall\{1\})$/;   // languages in their own name, a town and the ids of walls
let bad = 0;
for (const lang of ['sv', 'nl']) {
  const f = path.join(ROOT, `app/i18n/${lang}.json`);
  const dict = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  setLanguage(lang, dict); for (const x of made) tm(x);
  const inside = [...sourcesOf(unknownParts(), engine).keys()].filter((k) => !dict[k] && !NAMES.test(k));
  const half = [...goods].filter((k) => { if (dict[k] || !/\p{L}{3}/u.test(k)) return false; setLanguage(lang, dict); return tm(k) === k || unknownParts().length > 0; });
  const miss = [...new Set([...all.filter((k) => !dict[k] && !NAMES.test(k)), ...inside, ...half])];
  const extra = Object.keys(dict).filter((k) => !k.startsWith('//') && !keys.has(k) && !goods.has(k));
  const ph = Object.entries(dict).filter(([k, v]) => !k.startsWith('//') && v && [...k.matchAll(/\{\w+\}/g)].some((m) => !v.includes(m[0])));
  console.log(`${lang}: ${all.length} texts · ${miss.length} missing · ${extra.length} unused · ${ph.length} with lost placeholders`);
  for (const m of miss.slice(0, process.argv.includes('--all') ? 1e9 : 15)) console.log(`  missing: ${m}`);
  for (const [k] of ph) console.log(`  placeholder: ${k}`);
  if (process.argv.includes('-v')) for (const e of extra) console.log(`  unused: ${e}`);
  bad += miss.length + ph.length;
}
process.exit(bad ? 1 : 0);
