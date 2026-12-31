// npm run ui:offline: the app without internet, in Chromium (docs/architecture.md, Offline): the first visit, a reload with the site down,
// a new version, a deploy that is half there, and a change without npm run offline. It serves a copy of app/, rules/ and catalog/ under a
// subpath, as GitHub Pages does, and changes files in that copy. CHROMIUM=<path>: another browser than the one of Playwright.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'tfc-offline-')), BASE = '/timber_frame_construction/';
for (const d of ['app', 'rules', 'catalog']) fs.cpSync(path.join(ROOT, d), path.join(site, d), { recursive: true });
const list = () => execFileSync(process.execPath, [path.join(ROOT, 'tools/offline.mjs'), '--root', site]);
const edit = (file, from, to) => { const f = path.join(site, file), s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) throw new Error(`${file} has no ${from}`); fs.writeFileSync(f, s.replace(from, to)); };
list();

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let down = false;
const server = http.createServer((req, res) => {
  if (down) { req.socket.destroy(); return; }
  const p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname), f = path.join(site, p.slice(BASE.length)), file = p.endsWith('/') ? path.join(f, 'index.html') : f;
  if (!p.startsWith(BASE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  const s = fs.statSync(file), etag = `"${s.mtimeMs}-${s.size}"`, head = { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', etag };   // as Pages
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); res.end(); return; }
  res.writeHead(200, head); fs.createReadStream(file).pipe(res);
}).listen(0);
const url = `http://localhost:${/** @type {any} */ (server.address()).port}${BASE}app/`;
const ok = (cond, text) => { if (!cond) throw new Error(text); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } }), page = await context.newPage(), errors = [];
page.setDefaultTimeout(90000);
context.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
context.on('weberror', (e) => errors.push(String(e.error().stack)));
let asked = '';
page.on('dialog', (d) => { if (d.type() === 'alert') asked = d.message(); d.accept().catch(() => {}); });

const idle = (p = page) => p.waitForFunction(() => document.querySelector('#status')?.textContent && !document.body.dataset.busy, null, { polling: 100 });
const open = async (query = '', p = page) => { await p.goto(`${url}?offline=1${query}`); await idle(p); };
const again = async (p = page) => { await p.reload(); await idle(p); };
// (polling: a page behind another one draws no frames)
const toast = (text, p = page) => p.waitForFunction((t) => document.querySelector('#toast')?.textContent?.includes(t), text, { polling: 100 })
  .catch(async () => { throw new Error(`no message "${text}": ${JSON.stringify(await p.evaluate(async () => ({ toast: document.querySelector('#toast')?.textContent, controlled: !!navigator.serviceWorker.controller, caches: await caches.keys(), workers: (await navigator.serviceWorker.getRegistrations()).map((r) => [r.installing?.state, r.waiting?.state, r.active?.state]) })))}`); });
const parts = async (p = page) => Number((await p.locator('#status').textContent() ?? '').match(/^\d+/)?.[0] ?? 0);
const title = (p = page) => p.locator('#undo').getAttribute('title');
const internet = async (on) => { down = !on; if (down) server.closeAllConnections(); await context.setOffline(!on); };
const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('tfc-')).sort()));
const caches_ = () => page.evaluate(async () => (await caches.keys()).filter((n) => n.includes(' files ')));
/** Ask the worker to look, as if its last look (or its first suspicion) was long ago. @param {string} name */
const look = (name) => page.evaluate(async (n) => {
  const c = await caches.open((await caches.keys()).find((k) => k.endsWith(' notes')) ?? ''), at = new URL(`./~${n}`, location.href).href;
  await c.put(at, new Response(String(Date.now() - 864e5)));
  navigator.serviceWorker.controller?.postMessage({ offline: 'check' });
}, name);
const until = async (test, text) => { for (let i = 0; i < 450; i++) { if (await test()) return; await new Promise((r) => { setTimeout(r, 200); }); } throw new Error(text); };
const noted = (name) => until(() => page.evaluate(async (n) => !!(await caches.match(new URL(`./~${n}`, location.href).href)), name), `no note ${name}`);
/** What the page gets now for a file. */
const got = (file, p = page) => p.evaluate(async (f) => (await fetch(new URL(`../${f}`, location.href))).text(), file);

/** One after the other: each goes on where the one before stopped. @type {[string, () => Promise<void>][]} */
const STEPS = [
  ['the first visit: every file is kept, and a project that was there stays as it was', async () => {
    await page.goto(`${url}?template=garage`); await idle();   // a visit from before the worker
    ok(!(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))), 'a worker on localhost without ?offline=1');
    const before = await saved(); ok(before.length > 100, 'no project');
    await open(); await toast('also works without internet');
    ok(await saved() === before, 'the saved projects changed');
    ok((await caches_()).length === 1, `versions: ${await caches_()}`);
  }],
  ['without internet: a reload, a house, the catalogue outside the scope, a language, a worker, the link of a project', async () => {
    await internet(false);
    const from = new Map(); const seen = (r) => from.set(new URL(r.url()).pathname.slice(BASE.length), r.fromServiceWorker()); page.on('response', seen);
    await again(); page.off('response', seen);
    for (const f of ['app/', 'app/js/ui/main.js', 'rules/framing.yaml', 'catalog/timber_se.yaml']) ok(from.get(f), `${f} did not come from the worker`);
    await open('&template=house'); const n = await parts(); ok(n > 300, `${n} parts`);
    await page.locator('[data-tab=shopping]').click(); ok(await page.locator('#tab-shopping tr').count() > 20, 'no shopping list');
    await open('&template=house&worker=1'); ok(await parts() === n, 'other parts from the worker');
    await open('&lang=sv'); ok(await title() === 'Ångra (Ctrl+Z)', `Swedish: ${await title()}`);
    await page.locator('#import').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
    await page.waitForFunction(() => !(/** @type {HTMLInputElement} */ (document.querySelector('#import')).value)); ok(/PDF kräver internet/.test(asked), `the message about a PDF: ${asked}`);
    errors.splice(0, errors.length, ...errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)));   // pdf.js, just now
    const p = await project(); await page.goto('about:blank');
    await page.goto(`${url}?offline=1&lang=en#p=${Buffer.from(JSON.stringify({ ...p, name: 'From a link' })).toString('base64')}`); await idle();
    ok(await page.locator('#project-name').inputValue() === 'From a link', 'the link');
    await page.goto('about:blank'); await internet(true);
  }],
  ['other sites do not go through the worker', async () => {
    await context.route('https://www.googleapis.com/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'google' }));
    await open('&lang=en');
    const [r, text] = await Promise.all([page.waitForResponse(/googleapis/), page.evaluate(() => fetch('https://www.googleapis.com/x', { cache: 'no-store' }).then((x) => x.text()))]);
    ok(text === 'google' && !r.fromServiceWorker(), 'Google went through the worker');
    ok(!(await page.evaluate(async () => { for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) if (!q.url.startsWith(location.origin)) return q.url; return ''; })), 'something of another site is kept');
  }],
  ['a new version: an open page keeps its own files, also for a worker it starts later; the next load is new', async () => {
    const other = await context.newPage(); await open('', other);
    edit('app/index.html', 'Undo (Ctrl+Z)', 'Undo, version 2'); edit('app/js/ui/worker.js', '// The pipeline', '// version 2\n// The pipeline'); list();
    await again(); await toast('new version of the app'); await toast('new version of the app', other);
    ok(!/version 2/.test(await title() ?? ''), 'the page changed under the user');
    for (const p of [page, other]) ok(!/version 2/.test(await got('app/js/ui/worker.js', p)), 'a page of version 1 gets a file of version 2');
    ok(await other.evaluate(() => new Promise((done) => {   // a module worker with all it imports, from the version of its page
      const w = new Worker(new URL('js/ui/worker.js', location.href), { type: 'module' }); w.onerror = () => done(false); w.onmessage = (e) => done(!!e.data.error); w.postMessage({ id: 1 });
    })), 'a worker of version 1 does not start');
    await page.evaluate(() => { const w = /** @type {any} */ (window); w.setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; });
    await page.locator('#project-name').fill('Not saved'); await page.locator('#project-name').press('Tab'); await idle();
    await page.locator('#toast button').click(); await toast('no room left to save');   // no reload: the project would be lost
    await page.evaluate(() => { Storage.prototype.setItem = /** @type {any} */ (window).setItem; }); await page.locator('#project-name').fill('Saved'); await page.locator('#project-name').press('Tab'); await idle(); await again();
    await page.waitForFunction(() => /version 2/.test(document.querySelector('#undo')?.getAttribute('title') ?? '')); await idle();
    ok(/version 2/.test(await got('app/js/ui/worker.js')) && !/version 2/.test(await got('app/js/ui/worker.js', other)), 'the versions are mixed');
    await other.close();
  }],
  ['a browser without room for a note, and a version of which a part is gone', async () => {
    const worker = async (f) => { for (const w of context.serviceWorkers()) await w.evaluate(f).catch(() => {}); };   // the older ones have ended
    await worker(() => { const C = /** @type {any} */ (Cache.prototype); C.real = C.put; C.put = () => Promise.reject(new Error('full')); });
    await again(); ok(await parts() > 100, 'no house');
    await worker(() => { const C = /** @type {any} */ (Cache.prototype); C.put = C.real; });
    const count = () => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) if (k.includes(' files ')) n = Math.max(n, (await (await caches.open(k)).keys()).length); return n; }), all = await count();
    await page.evaluate(async () => {   // stopped halfway: the mark is put last
      for (const k of await caches.keys()) if (k.includes(' files ')) { const c = await caches.open(k); for (const q of (await c.keys()).filter((x) => /~whole|rules/.test(x.url))) await c.delete(q); }
      navigator.serviceWorker.controller?.postMessage({ offline: 'check' });
    });
    await until(async () => await count() === all, 'the files do not come back');
  }],
  ['a deploy that is half there: the version that is whole stays', async () => {
    const sw = fs.readFileSync(path.join(site, 'app/sw.js'), 'utf8'), css = fs.readFileSync(path.join(site, 'app/css/app.css'), 'utf8');
    edit('app/index.html', 'version 2', 'version 3'); edit('app/css/app.css', ':root {', ':root { --v: 3;'); list();
    fs.writeFileSync(path.join(site, 'app/css/app.css'), css);   // the list is new, this file is not yet
    await again(); await page.evaluate(async () => { const r = await navigator.serviceWorker.ready, w = r.installing; if (w) await new Promise((d) => w.addEventListener('statechange', d)); });
    await again(); ok(/version 2/.test(await title() ?? ''), `${await title()}`); ok((await caches_()).length <= 2, 'half a version is kept');
    ok(sw !== fs.readFileSync(path.join(site, 'app/sw.js'), 'utf8'), 'the test changed nothing');
    list(); await again(); await toast('new version of the app'); await again(); ok(/version 3/.test(await title() ?? ''), 'version 3 does not come');
  }],
  ['a change without npm run offline: the worker steps aside, and comes back with the next list', async () => {
    edit('app/index.html', 'version 3', 'version 4');
    await again(); ok(/version 3/.test(await title() ?? ''), 'mixed');
    await page.evaluate(async () => { for (const k of await caches.keys()) if (k.includes(' files ')) await (await caches.open(k)).delete(new URL('./~whole', location.href).href); });   // also when a part is gone
    await look('checked'); await noted('suspect'); await look('suspect'); await toast('new version of the app');
    await again(); ok(/version 4/.test(await title() ?? ''), 'stuck on the old files');
    await again(); ok(/version 4/.test(await title() ?? ''), 'back to the old files');
    ok(!(await page.evaluate(() => !!navigator.serviceWorker.controller)), 'a worker with a list that is wrong');
    list(); await again(); await page.evaluate(() => navigator.serviceWorker.ready); await again();
    await internet(false); await again(); ok(/version 4/.test(await title() ?? '') && await parts() > 100, 'without internet'); await internet(true);
    await page.evaluate(async () => {   // the closed pages were closed long ago
      const c = await caches.open((await caches.keys()).find((k) => k.endsWith(' notes')) ?? '');
      for (const q of await c.keys()) if (q.url.includes('~page/')) await c.put(q, new Response(JSON.stringify({ ...await (await c.match(q))?.json(), time: 0 })));
      navigator.serviceWorker.controller?.postMessage({ offline: 'check' });
    });
    await until(async () => (await caches_()).length === 1, 'old versions are kept');
  }],
  ['on localhost without ?offline=1 the files are fresh again', async () => {
    edit('app/index.html', 'version 4', 'version 5');
    await page.goto(url); await page.waitForFunction(() => /version 5/.test(document.querySelector('#undo')?.getAttribute('title') ?? '')); await idle();
    ok(!(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))), 'the worker is still there');
  }],
];
const project = () => page.evaluate(() => JSON.parse(localStorage.getItem('tfc-project') ?? 'null'));

let done = 0;
try {
  for (const [name, step] of STEPS) {
    await step(); ok(!errors.length, `${name}: console: ${errors.join('; ')}`);
    done++; console.log(`ok   ${name}`);
  }
} catch (e) { console.log(`FAIL ${STEPS[done][0]}\n     ${/** @type {Error} */ (e).message.slice(0, 600)}${errors.length ? `\n     console: ${errors.join('; ').slice(0, 600)}` : ''}`); }
await browser.close(); server.close(); fs.rmSync(site, { recursive: true, force: true });
console.log(`ui:offline: ${done} of ${STEPS.length} ok`);
process.exit(done === STEPS.length ? 0 : 1);
