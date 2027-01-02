// Reference test (docs/plan.md §10): the framing generated for the garden shed template must equal that of Buildplans'
// garden house (`gardenHouse`, before December 2026 `tuinhuis`) at its default settings – same members, sections, lengths and positions (to 0.5 mm).
// Needs a Buildplans checkout: BUILDPLANS=/path/to/Buildplans (default ../Buildplans). Without it the test is skipped.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as yaml from 'js-yaml';
import { ROOT, cat, rules, project, run } from './lib.mjs';

const BP = path.resolve(process.env.BUILDPLANS ?? path.join(ROOT, '..', 'Buildplans'));
if (!fs.existsSync(BP)) {
  console.log(`reference: skipped (no Buildplans checkout at ${BP})`);
  process.exit(0);
}
// Buildplans had Dutch names until December 2026; both are read. A checkout with neither is a failure, not a skip:
// a rename there must not switch this test off unnoticed.
const has = (p) => fs.existsSync(path.join(BP, p)), DESIGN = 'configurator/js/designs/gardenHouse.js', OLD = 'configurator/js/ontwerpen/tuinhuis.js';
if (!has(DESIGN) && !has(OLD)) {
  console.log(`reference: neither ${DESIGN} nor ${OLD} in ${BP} – renamed? Adapt tools/reference.mjs`);
  process.exit(1);
}
const imp = (p) => import(pathToFileURL(path.join(BP, p)).href);
const read = (dir, files) => files.map((f) => yaml.load(fs.readFileSync(path.join(BP, dir, f), 'utf8')));

/** The model of Buildplans' garden house at its default settings: parts and the number of fixings. */
async function gardenHouse() {
  if (has(DESIGN)) {
    const { Catalogue } = await imp('configurator/js/core/catalogue.js'), { calculate } = await imp('configurator/js/calculate.js');
    const { model } = calculate((await imp(DESIGN)).default, {}, new Catalogue(...read('catalogue', ['timber_se.yaml', 'fastening_se.yaml', 'finish_se.yaml'])), {});
    return { parts: model.parts, fixings: model.fastening.length };
  }
  const { Catalogus } = await imp('configurator/js/kern/catalogus.js'), { bereken } = await imp('configurator/js/bereken.js');
  const { model } = bereken((await imp(OLD)).default, {}, new Catalogus(...read('catalogus', ['virke_se.yaml', 'bevestiging_se.yaml', 'afwerking_se.yaml'])), {});
  return { parts: model.delen.map((d) => ({ name: d.naam, section: d.doorsnede, length: d.lengte, lower: d.onder, upper: d.boven })), fixings: model.bevestiging.length };
}

/** Buildplans' part names, Dutch (until December 2026) and English → names here. Parts not in this map (the joinery of windows and door) are not compared. */
const NAMES = {
  Randbalk: 'Rim joist', Vloerbalk: 'Floor joist', Vloerdeel: 'Floor board', Onderregel: 'Bottom plate', Bovenregel: 'Top plate',
  Stijl: 'Stud', Hoofdstijl: 'King stud', Kreupelstijl: 'Jack stud', Overligger: 'Header', 'Kortling boven': 'Cripple stud',
  Borstweringsregel: 'Sill', 'Kortling onder': 'Sill cripple', Spar: 'Rafter', Bindbalk: 'Tie', Gevelregel: 'Gable stud',
  'Dakbeschot (råspont)': 'Roof boarding (råspont)', Boeiboord: 'Fascia', Windveer: 'Barge board', 'Opvulregel windveer': 'Barge filler',
  Gevelplank: 'Cladding board', 'Hoekplank voor': 'Corner board front', 'Hoekplank zij': 'Corner board side',
  'Edge beam': 'Rim joist', 'Floor joist': 'Floor joist', Floorboard: 'Floor board', 'Bottom rail': 'Bottom plate', 'Top rail': 'Top plate',
  Stud: 'Stud', 'King stud': 'King stud', 'Jack stud': 'Jack stud', Header: 'Header', 'Upper cripple': 'Cripple stud',
  'Sill rail': 'Sill', 'Lower cripple': 'Sill cripple', 'Roof rafter': 'Rafter', 'Tie beam': 'Tie', 'Gable rail': 'Gable stud',
  'Roof boarding (råspont)': 'Roof boarding (råspont)', Fascia: 'Fascia', Bargeboard: 'Barge board', 'Bargeboard filler rail': 'Barge filler', 'Eaves blocking': 'Eaves blocking',
  'Cladding board': 'Cladding board', 'Front corner board': 'Corner board front', 'Side corner board': 'Corner board side',
};
const r = (x) => Math.round(x * 2) / 2;
const key = (name, section, length, pts) => {
  const bb = [0, 1, 2].map((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))].map(r).join(':'));
  return `${name} | ${section} | ${r(length)} | ${bb.join(' ')}`;
};
const count = (keys) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map());

const theirs = await gardenHouse();
const ours = run(project.gardenShed(), cat, rules);
// the garden house builds the joinery (door, windows) last; its door leaf reuses names like "Bottom rail", so compare only the
// parts made before it (up to the last corner board) – and the bargeboards, which go on after the corner boards since January 2027
const lastShell = theirs.parts.map((d) => NAMES[d.name]).lastIndexOf('Corner board side');
const A = count(theirs.parts.filter((d, i) => NAMES[d.name] && (i <= lastShell || /^Barge /.test(NAMES[d.name]))).map((d) => key(NAMES[d.name], d.section, d.length, [...d.lower, ...d.upper])));
const B = count(ours.model.parts.map((d) => key(d.name, d.section, d.length, [...d.bottom, ...d.top])));
const diff = [];
for (const k of new Set([...A.keys(), ...B.keys()])) if ((A.get(k) ?? 0) !== (B.get(k) ?? 0)) diff.push(`  ${k}: Buildplans ${A.get(k) ?? 0}, here ${B.get(k) ?? 0}`);
const nA = [...A.values()].reduce((s, x) => s + x, 0), nB = [...B.values()].reduce((s, x) => s + x, 0);
console.log(`reference: ${nA} parts in Buildplans' garden house (framing, roof, cladding), ${nB} here`);
// fixings: reported, not compared one to one (Buildplans also adds screws in its corrections and the joinery)
console.log(`  fixings: Buildplans ${theirs.fixings} (incl. joinery and corrections), here ${ours.model.fixings.length}`);
if (diff.length) { console.log(`reference: ${diff.length} difference(s)\n${diff.slice(0, 40).join('\n')}`); process.exit(1); }
console.log('reference: equal');
