// Reference test (docs/plan.md §10): the framing generated for the garden shed template must equal that of Buildplans'
// `tuinhuis` at its default settings – same members, sections, lengths and positions (to 0.5 mm).
// Needs a Buildplans checkout: BUILDPLANS=/path/to/Buildplans (default ../Buildplans). Without it the test is skipped.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { ROOT, cat, rules, project, run } from './lib.mjs';

const BP = path.resolve(process.env.BUILDPLANS ?? path.join(ROOT, '..', 'Buildplans'));
if (!fs.existsSync(path.join(BP, 'configurator/js/ontwerpen/tuinhuis.js'))) {
  console.log(`reference: skipped (no Buildplans checkout at ${BP})`);
  process.exit(0);
}
const imp = (p) => import(pathToFileURL(path.join(BP, p)).href);
const { Catalogus } = await imp('configurator/js/kern/catalogus.js');
const { bereken } = await imp('configurator/js/bereken.js');
const tuinhuis = (await imp('configurator/js/ontwerpen/tuinhuis.js')).default;
const lees = (f) => yaml.load(fs.readFileSync(path.join(BP, 'catalogus', f), 'utf8'));
const bpCat = new Catalogus(lees('virke_se.yaml'), lees('bevestiging_se.yaml'), lees('afwerking_se.yaml'));

/** Buildplans (Dutch) part names → names here. Parts not in this map (the joinery of windows and door) are not compared. */
const NAMES = {
  Randbalk: 'Rim joist', Vloerbalk: 'Floor joist', Vloerdeel: 'Floor board', Onderregel: 'Bottom plate', Bovenregel: 'Top plate',
  Stijl: 'Stud', Hoofdstijl: 'King stud', Kreupelstijl: 'Jack stud', Overligger: 'Header', 'Kortling boven': 'Cripple stud',
  Borstweringsregel: 'Sill', 'Kortling onder': 'Sill cripple', Spar: 'Rafter', Bindbalk: 'Tie', Gevelregel: 'Gable stud',
  'Dakbeschot (råspont)': 'Roof boarding (råspont)', Boeiboord: 'Fascia', Windveer: 'Barge board', 'Opvulregel windveer': 'Barge filler',
  Gevelplank: 'Cladding board', 'Hoekplank voor': 'Corner board front', 'Hoekplank zij': 'Corner board side',
};
const r = (x) => Math.round(x * 2) / 2;
const key = (name, section, length, pts) => {
  const bb = [0, 1, 2].map((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))].map(r).join(':'));
  return `${name} | ${section} | ${r(length)} | ${bb.join(' ')}`;
};
const count = (keys) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map());

const theirs = bereken(tuinhuis, {}, bpCat, {});
const ours = run(project.gardenShed(), cat, rules);
// tuinhuis builds the joinery (door, windows) last; its door leaf reuses names like "Onderregel", so compare only the
// parts made before it (up to the last corner board)
const delen = theirs.model.delen, lastShell = delen.map((d) => d.naam).lastIndexOf('Hoekplank zij');
const A = count(delen.slice(0, lastShell + 1).filter((d) => NAMES[d.naam]).map((d) => key(NAMES[d.naam], d.doorsnede, d.lengte, [...d.onder, ...d.boven])));
const B = count(ours.model.parts.map((d) => key(d.name, d.section, d.length, [...d.bottom, ...d.top])));
const diff = [];
for (const k of new Set([...A.keys(), ...B.keys()])) if ((A.get(k) ?? 0) !== (B.get(k) ?? 0)) diff.push(`  ${k}: Buildplans ${A.get(k) ?? 0}, here ${B.get(k) ?? 0}`);
const nA = [...A.values()].reduce((s, x) => s + x, 0), nB = [...B.values()].reduce((s, x) => s + x, 0);
console.log(`reference: ${nA} parts in Buildplans' tuinhuis (framing, roof, cladding), ${nB} here`);
// fixings: reported, not compared one to one (Buildplans also adds screws in its corrections and the joinery)
console.log(`  fixings: Buildplans ${theirs.model.bevestiging.length} (incl. joinery and corrections), here ${ours.model.fixings.length}`);
if (diff.length) { console.log(`reference: ${diff.length} difference(s)\n${diff.slice(0, 40).join('\n')}`); process.exit(1); }
console.log('reference: equal');
