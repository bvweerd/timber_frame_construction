// npm run check [N] [filter…] [--times]: the feature checks of tools/checks/*.mjs and a random sweep of N sheds
// (default 300) and N/5 generated houses (tools/checks/sweep.mjs), spread over worker threads; then calc-check and
// layers.
//  - every template: no error and no warning (the default must be right without adjustments)
//  - every random project: no exception, no technical error (check.*, material.*, generate.*); errors that reject a
//    setting (opening.*, roof.pitch) are allowed in the sweep, warnings too
//  - a project survives save → load unchanged and gives the same model twice (deterministic)
// --shard k/n runs the k-th of n equal parts (CI); together they are the whole run, calc-check and layers in the first.
// A filter runs only the check files or checks whose name contains it ('sweep' for the sweep), without calc-check and
// layers. CHECK_WORKERS=n sets the number of threads (default: the cores). The output does not depend on it: the
// results are put back in the order of the files and the cases.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'tools/checks');
const NOT_CHECKS = new Set(['shared.mjs', 'sweep.mjs']);
const checkFiles = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.mjs') && !NOT_CHECKS.has(f)).sort();
const load = (f) => import(pathToFileURL(path.join(DIR, f)).href);

if (!isMainThread) {
  // a worker: run the tasks it is sent, one at a time
  const { sweepCase } = await import('./checks/sweep.mjs');
  const modules = new Map();
  parentPort.on('message', async (t) => {
    const t0 = performance.now(), fails = [], ctx = { pendingSeen: [], notes: [] };
    let errors = [];
    try {
      if (t.kind === 'check') {
        if (!modules.has(t.file)) modules.set(t.file, await load(t.file));
        const fn = modules.get(t.file).checks[t.index][1];
        await fn((text) => fails.push(text), ctx);
      } else { const r = sweepCase(t.kind, t.i, t.n); fails.push(...r.fails); errors = r.errors; }
    } catch (err) { fails.push(`exception ${err.stack}`); }
    parentPort.postMessage({ id: t.id, fails, errors, ...ctx, ms: performance.now() - t0 });
  });
} else await main();

async function main() {
  const args = process.argv.slice(2), at = args.indexOf('--shard'), [part, parts] = at < 0 ? [1, 1] : args.splice(at, 2)[1].split('/').map(Number);
  if (!(part >= 1 && part <= parts)) throw new Error('--shard k/n, with k from 1 to n');
  const times = args.includes('--times');
  const N = Number(args.find((a) => /^\d+$/.test(a)) ?? 300);
  const filters = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith('--'));
  const want = (...names) => !filters.length || filters.some((f) => names.some((n) => n.includes(f)));
  const { housesFor } = await import('./checks/sweep.mjs');
  const { PENDING } = await import('./checks/shared.mjs');

  // the tasks: every check of every file, then one per sweep case (houses first: they take longer)
  let tasks = [];
  for (const file of checkFiles()) {
    const { checks } = await load(file);
    checks.forEach(([name], index) => { if (want(file, name)) tasks.push({ kind: 'check', file, index, name }); });
  }
  const sweep = want('sweep'), NH = housesFor(N);
  if (sweep) {
    for (let i = 0; i < NH; i++) tasks.push({ kind: 'house', i, n: NH });
    for (let i = 0; i < N; i++) tasks.push({ kind: 'shed', i, n: N });
  }
  // templates.mjs stays whole: only all of it together shows that a PENDING finding is gone
  tasks = tasks.filter((t, i) => (t.file === 'templates.mjs' ? 1 : (i % parts) + 1) === part);
  tasks.forEach((t, id) => { t.id = id; });

  const W = Math.max(1, Math.min(Number(process.env.CHECK_WORKERS) || os.availableParallelism(), tasks.length));
  const t0 = performance.now(), results = new Array(tasks.length);
  await new Promise((resolve, reject) => {
    let next = 0, done = 0;
    const feed = (w) => { if (next < tasks.length) w.postMessage(tasks[next++]); else w.terminate(); };
    for (let k = 0; k < W; k++) {
      const w = new Worker(new URL(import.meta.url));
      w.on('message', (r) => { results[r.id] = r; if (++done === tasks.length) resolve(); feed(w); });
      w.on('error', reject);
      w.on('online', () => feed(w));
    }
    if (!tasks.length) resolve();
  });
  const seconds = ((performance.now() - t0) / 1000).toFixed(1);

  // put the results back in order
  const fails = [], notes = [], pendingSeen = new Set();
  const count = (kind) => { let rejected = 0; const reasons = new Map(); for (const t of tasks) if (t.kind === kind) { const e = results[t.id].errors; if (e.length) { rejected++; for (const c of e) reasons.set(c, (reasons.get(c) ?? 0) + 1); } } return [rejected, reasons]; };
  for (const t of tasks) {
    const r = results[t.id];
    const where = t.kind === 'check' ? `tools/checks/${t.file} › ${t.name}` : 'tools/checks/sweep.mjs';
    for (const f of r.fails) fails.push(`${where}: ${f}`);
    notes.push(...r.notes); for (const s of r.pendingSeen) pendingSeen.add(s);
  }
  if (!filters.length && part === 1) for (const [t, cs] of Object.entries(PENDING)) for (const c of cs) if (!pendingSeen.has(`${t}|${c}`)) fails.push(`PENDING in tools/checks/shared.mjs: ${t} no longer gives ${c} – remove the entry`);

  const nChecks = tasks.filter((t) => t.kind === 'check').length;
  console.log(`check: ${nChecks} checks in ${new Set(tasks.filter((t) => t.kind === 'check').map((t) => t.file)).size} files${sweep ? ` and ${N + NH} sweep cases` : ''} on ${W} threads in ${seconds} s`);
  if (sweep) {
    const [hRejected, hReasons] = count('house'), [rejected, reasons] = count('shed');
    console.log(`check: ${NH} generated houses (${hRejected} with a setting the generator rejects: ${[...hReasons].map(([k, n]) => `${k} ${n}`).join(', ')})`);
    console.log(`check: default + ${N} random projects (${rejected} with a setting the generator rejects: ${[...reasons].map(([k, n]) => `${k} ${n}`).join(', ')})`);
  }
  if (times) {
    const slow = tasks.map((t) => [results[t.id].ms, t.kind === 'check' ? `${t.file} › ${t.name}` : `${t.kind} #${t.i}`]).sort((a, b) => b[0] - a[0]).slice(0, 15);
    console.log(`check: the slowest tasks:\n${slow.map(([ms, n]) => `  ${(ms / 1000).toFixed(1).padStart(6)} s  ${n}`).join('\n')}`);
  }
  if (notes.length) console.log(`check: ${notes.length} template finding(s) waiting for a template change (PENDING):\n  ${notes.join('\n  ')}`);
  if (fails.length) { console.log(fails.slice(0, 30).join('\n')); console.log(`check: ${fails.length} failure(s)`); process.exit(1); }
  console.log('check: ok');
  if (filters.length || part > 1) return;
  execFileSync('node', ['tools/calc-check.mjs'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('node', ['tools/layers.mjs'], { cwd: ROOT, stdio: 'inherit' });
}
