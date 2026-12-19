// npm run layers: a module imports only from its own or a lower layer (docs/architecture.md), no import cycles,
// and no function is longer than 150 lines.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const LAYER = { core: 0, structure: 1, physics: 1, import: 2, generate: 2, analysis: 3, output: 4, ui: 5 };
const SIBLINGS_APART = [['import', 'generate']];
const dir = path.join(ROOT, 'app/js');
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } };
walk(dir);
const fails = [], graph = new Map();
const layerOf = (p) => path.relative(dir, p).split(path.sep)[0];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'), from = layerOf(f), deps = [];
  for (const m of src.matchAll(/^\s*import\s[^'"]*['"](\.[^'"]+)['"]/gm)) {
    const to = path.resolve(path.dirname(f), m[1]); deps.push(to);
    const lt = layerOf(to);
    if (!(lt in LAYER)) fails.push(`${path.relative(ROOT, f)}: imports outside the layers (${m[1]})`);
    else if (LAYER[lt] > LAYER[from]) fails.push(`${path.relative(ROOT, f)}: ${from} may not import ${lt} (${m[1]})`);
    else if (SIBLINGS_APART.some(([a, b]) => (from === a && lt === b) || (from === b && lt === a))) fails.push(`${path.relative(ROOT, f)}: ${from} and ${lt} must not import each other`);
  }
  graph.set(f, deps);
  // function length: from a line that opens a function to the matching closing brace at the same indent
  const lines = src.split('\n');
  lines.forEach((l, i) => {
    const m = l.match(/^(\s*)(export\s+)?(async\s+)?function\s+(\w+)|^(\s*)(export\s+)?const\s+(\w+)\s*=\s*(\([^)]*\)|\w+)\s*=>\s*\{\s*$/);
    if (!m) return;
    const indent = (m[1] ?? m[5] ?? '').length;
    for (let j = i + 1; j < lines.length; j++) if (new RegExp(`^\\s{${indent}}\\}`).test(lines[j]) && lines[j].trim().startsWith('}')) {
      if (j - i > 150) fails.push(`${path.relative(ROOT, f)}:${i + 1}: function ${m[4] ?? m[7]} is ${j - i} lines (max 150)`);
      break;
    }
  });
}
// cycles
const state = new Map();
const visit = (f, stack) => {
  if (state.get(f) === 1) { fails.push(`import cycle: ${[...stack.slice(stack.indexOf(f)), f].map((x) => path.relative(dir, x)).join(' → ')}`); return; }
  if (state.get(f) === 2) return;
  state.set(f, 1);
  for (const d of graph.get(f) ?? []) visit(d, [...stack, f]);
  state.set(f, 2);
};
for (const f of files) visit(f, []);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log(`layers: ${files.length} modules ok`);
