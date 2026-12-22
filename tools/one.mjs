// Run one project and print a summary: node tools/one.mjs [project.json]
import fs from 'node:fs';
import { cat, rules, project, run } from './lib.mjs';
const p = process.argv[2] ? project.normalise(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))) : project.gardenShed();
const r = run(p, cat, rules);
for (const m of r.model.messages) console.log(`[${m.type}] ${m.code}: ${m.text}`);
console.log(`${r.model.parts.length} parts, ${r.model.fixings.length} fixings, ${r.parts.length} positions, ${Math.round(r.weight)} kg`);
const n = {}; for (const d of r.model.parts) n[d.name] = (n[d.name] ?? 0) + 1; console.log(n);
console.log(r.costs);
