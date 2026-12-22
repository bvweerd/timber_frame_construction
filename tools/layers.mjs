// npm run layers: every module imports only from its own layer or from a layer its row of the table in
// docs/architecture.md allows (static `import`, `export … from` and dynamic `import()`), no import cycles, and no
// function is longer than LINES lines or CHARS characters. The 10 largest functions are printed as a warning list,
// so the limits can be lowered as the code is split up.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// "May import" of docs/architecture.md, Layers (a layer may always import its own modules)
const ALLOW = {
  core: [],
  structure: ['core'],
  physics: ['core'],
  import: ['core', 'structure'],
  generate: ['core', 'structure', 'physics'],
  analysis: ['core', 'structure', 'generate'],
  output: ['core', 'structure', 'physics', 'import', 'generate', 'analysis'],
  ui: ['core', 'structure', 'physics', 'import', 'generate', 'analysis', 'output'],
};
// dynamic import() of a computed specifier (a CDN URL in a constant) cannot be checked: only in these layers
const DYNAMIC_COMPUTED = ['ui'];
const LINES = 150;      // per function
const CHARS = 15000;    // per function; today's largest is prepareTie (see the warning list) – lower it as it is split

const dir = path.join(ROOT, 'app/js');
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } };
walk(dir);
const fails = [], graph = new Map(), sizes = [];
const layerOf = (p) => path.relative(dir, p).split(path.sep)[0];
const rel = (f) => path.relative(ROOT, f);
const lineAt = (src, i) => src.slice(0, i).split('\n').length;
// comments out, strings kept (the specifiers are strings); positions stay the same
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/[^\n]*/g, (m, pre = '') => pre + m.slice(pre.length).replace(/[^\n]/g, ' '));

/** The module specifiers of a source: [specifier, offset, how] – static import, export … from, import(). */
function specifiers(src) {
  const out = [];
  for (const m of src.matchAll(/(?:^|[;\n}])\s*(import|export)\s+(?:type\s+)?([^'"`;]*?)\s*from\s*(['"])([^'"]+)\3/g)) out.push([m[4], m.index + m[0].indexOf(m[1]), m[1] === 'export' ? 'export … from' : 'import']);
  for (const m of src.matchAll(/(?:^|[;\n}])\s*import\s*(['"])([^'"]+)\1/g)) out.push([m[2], m.index + m[0].indexOf('import'), 'import']);
  for (const m of src.matchAll(/\bimport\s*\(\s*([^)]*?)\s*\)/g)) {
    const lit = m[1].match(/^(['"`])([^'"`$]+)\1$/);
    out.push([lit ? lit[2] : null, m.index, lit ? 'import()' : `import(${m[1]})`]);
  }
  return out;
}

for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n'), src = stripComments(raw), from = layerOf(f), deps = [];
  for (const [spec, at, how] of specifiers(src)) {
    const where = `${rel(f)}:${lineAt(src, at)}`;
    if (spec == null) { if (!DYNAMIC_COMPUTED.includes(from)) fails.push(`${where}: ${how} with a computed specifier (only in ${DYNAMIC_COMPUTED.join(', ')})`); continue; }
    if (!spec.startsWith('.')) continue;   // a package of the import map or a URL
    const to = path.resolve(path.dirname(f), spec); deps.push(to);
    const lt = layerOf(to);
    if (!(lt in ALLOW) || !to.startsWith(dir)) fails.push(`${where}: ${how} outside the layers (${spec})`);
    else if (lt !== from && !ALLOW[from].includes(lt)) fails.push(`${where}: ${from} may not import ${lt} (${how} ${spec}; docs/architecture.md, Layers)`);
  }
  graph.set(f, deps);
  // function size: from a line that opens a function to the matching closing brace at the same indent
  const lines = raw.split('\n');
  lines.forEach((l, i) => {
    const m = l.match(/^(\s*)(export\s+)?(default\s+)?(async\s+)?function\s*\*?\s*(\w+)|^(\s*)(export\s+)?const\s+(\w+)\s*=\s*(async\s+)?(\([^)]*\)|\w+)\s*=>\s*\{\s*$/);
    if (!m) return;
    const indent = (m[1] ?? m[6] ?? '').length, name = m[5] ?? m[8];
    for (let j = i + 1; j < lines.length; j++) if (new RegExp(`^\\s{${indent}}\\}`).test(lines[j]) && lines[j].trim().startsWith('}')) {
      const n = j - i, chars = lines.slice(i, j + 1).join('\n').length;
      sizes.push({ at: `${rel(f)}:${i + 1}`, name, n, chars });
      if (n > LINES) fails.push(`${rel(f)}:${i + 1}: function ${name} is ${n} lines (max ${LINES})`);
      if (chars > CHARS) fails.push(`${rel(f)}:${i + 1}: function ${name} is ${chars} characters (max ${CHARS})`);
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
const top = sizes.sort((a, b) => b.chars - a.chars).slice(0, 10);
console.log(`layers: the 10 largest functions (warning; limits ${LINES} lines, ${CHARS} characters):\n${top.map((s) => `  ${String(s.chars).padStart(6)} ch ${String(s.n).padStart(4)} lines  ${s.name}  ${s.at}`).join('\n')}`);
if (fails.length) { console.log(fails.join('\n')); console.log(`layers: ${fails.length} failure(s)`); process.exit(1); }
console.log(`layers: ${files.length} modules ok`);
