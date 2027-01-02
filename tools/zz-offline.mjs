// npm run ui:offline: the app without internet, in Chromium (docs/architecture.md, Offline): the first visit, a reload with the site down,
// a new version, a deploy that is half there, a change without npm run offline, an outage and the switch-off. It serves a copy of app/, rules/ and catalog/ under a
// subpath, as GitHub Pages does, and changes files in that copy. CHROMIUM=<path>: another browser than the one of Playwright.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';

const OFF = path.join(ROOT, 'tools/sw-off.js');
if (fs.readFileSync(OFF, 'utf8') === fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8')) { console.log('ui:offline: skipped, the worker is switched off (tools/sw-off.js)'); process.exit(0); }
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'tfc-offline-')), BASE = '/timber_frame_construction/';
for (const d of ['app', 'rules', 'catalog']) fs.cpSync(path.join(ROOT, d), path.join(site, d), { recursive: true });
const list = () => execFileSync(process.execPath, [path.join(ROOT, 'tools/offline.mjs'), '--root', site]);
const edit = (file, from, to) => { const f = path.join(site, file), s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) throw new Error(`${file} has no ${from}`); fs.writeFileSync(f, s.replace(from, to)); };
list();
{ const f = path.join(site, 'app/sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('ms = MINUTE', 'ms = 15000')); }   // not a minute for a request that hangs
let v = 0;
/** A deploy that shows in the title of Undo. @param {boolean} [listed] false: npm run offline was forgotten */
const deploy = (listed = true) => { edit('app/index.html', v ? `version ${v} ` : 'Undo (Ctrl+Z)', `version ${v + 1} `); v++; if (listed) list(); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let down = false, gone = 0, slow = false, weak = false, stuck = '', looks = 0;   // gone: 404 for everything, or 200 with another page; slow: the page and sw.js do not come; weak: only those two come; stuck: a file that never comes
const FIRST = /(index\.html|sw\.js)$/;
const LOG=[]; const server = http.createServer(async (req, res) => { const L={t:Date.now(),u:req.url,done:0}; LOG.push(L); res.on('close',()=>{L.done=Date.now();});
  if (down) { req.socket.destroy(); return; }
  const p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname), f = path.join(site, p.slice(BASE.length)), file = p.endsWith('/') ? path.join(f, 'index.html') : f;
  if (file.endsWith('app.css')) looks++;
  while (slow && FIRST.test(file)) await new Promise((r) => { setTimeout(r, 100); });
  if (stuck && file.endsWith(stuck)) return;
  if (weak && !FIRST.test(file)) { req.socket.destroy(); return; }
  if (gone === 200) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<title>Maintenance</title>'); return; }
  if (gone || !p.startsWith(BASE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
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
let asked = '', refuse = false;
page.on('dialog', (d) => { if (d.type() !== 'prompt') asked = d.message(); (refuse && d.type() === 'confirm' ? d.dismiss() : d.accept()).catch(() => {}); });

const idle = (p = page) => p.waitForFunction(() => document.querySelector('#status')?.textContent && !document.body.dataset.busy, null, { polling: 100 })
  .catch(async (e) => { throw new Error(`${e.message} ${JSON.stringify(await Promise.race([p.evaluate(() => ({ url: location.href, ready: document.readyState, status: document.querySelector('#status')?.textContent, busy: document.body?.dataset.busy, controlled: !!navigator.serviceWorker.controller })), new Promise((r) => { setTimeout(() => r('the page does not answer'), 5000); })]).catch(String))}`); });
const diag = async (what) => { console.log('HANG', what, 'slow', slow, 'requests', LOG.length, 'open', LOG.filter(x=>!x.done).map(x=>x.u).slice(0,10), 'last', LOG.slice(-4).map(x=>[Date.now()-x.t,x.u])); for (const w of context.serviceWorkers()) console.log('SW', await Promise.race([w.evaluate(async () => ({ state: await state(), mine: (await current).slice(-6), versions: (await versions()).map((v)=>v.slice(-6)), reg: [!!registration.installing, !!registration.waiting, registration.active?.state] })), new Promise(r=>setTimeout(()=>r('no answer'),4000))]).catch(String)); };
const open = async (query = '', p = page) => { await p.goto(`${url}?offline=1${query}`, { timeout: 40000 }).catch(async (e) => { await diag('goto '+query); throw e; }); await idle(p); };
// Chromium can lose a load that comes in the second in which one worker replaces the other; a user reloads again, and so does this, once
let lost = 0;
const again = async (p = page) => { await p.reload({ timeout: 45000 }).catch(async (e) => { await diag('reload '+p.url()); if (lost++) throw e; console.log('     (a reload got no answer, tried again)'); await p.reload(); }); await idle(p); };
// (polling: a page behind another one draws no frames)
const toast = (text, p = page) => p.waitForFunction((t) => document.querySelector('#toast')?.textContent?.includes(t), text, { polling: 100 })
  .catch(async () => { throw new Error(`no message "${text}": ${JSON.stringify(await p.evaluate(async () => ({ toast: document.querySelector('#toast')?.textContent, controlled: !!navigator.serviceWorker.controller, caches: await caches.keys(), workers: (await navigator.serviceWorker.getRegistrations()).map((r) => [r.installing?.state, r.waiting?.state, r.active?.state]) })))}`); });
const parts = async (p = page) => Number((await p.locator('#status').textContent() ?? '').match(/^\d+/)?.[0] ?? 0);
const title = (p = page) => p.locator('#undo').getAttribute('title');
/** The page is version n. */
const is = async (n, why, p = page) => { const x = await title(p); ok(x?.includes(`version ${n} `), `${why}: ${x} instead of version ${n}`); };
const internet = async (on) => { down = !on; if (down) server.closeAllConnections(); await context.setOffline(!on); };
const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('tfc-')).sort()));
const caches_ = () => page.evaluate(async () => (await caches.keys()).filter((n) => n.includes(' files ')));
/** What the newest worker noted about its version; with a name: that time is long ago from now on. @param {string} [name] */
const state = (name) => page.evaluate(async (n) => {
  const c = await caches.open((await caches.keys()).filter((k) => k.includes(' files ')).at(-1) ?? ''), at = new URL('./~state', location.href).href, s = await (await c.match(at))?.json() ?? {};
  if (n) await c.put(at, new Response(JSON.stringify({ ...s, [n]: Date.now() - 864e5 })));
  return s;
}, name);
const look = async (name) => { await state(name); await page.evaluate(() => navigator.serviceWorker.controller?.postMessage({ offline: 'check' })); };
const until = async (test, text) => { for (let i = 0; i < 450; i++) { if (await test()) return; await new Promise((r) => { setTimeout(r, 200); }); } throw new Error(text); };
const has = async (name) => name in await state();
/** The newest version is in use, and its list is right. */
const settled = () => until(async () => !(await has('retired')) && page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r && !r.installing && !r.waiting && r.active?.state === 'activated'; }), 'the new list does not come');
const noted = (name) => until(() => has(name), `no note ${name}`);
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
    await page.goto(`${url}?offline=1&lang=en#p=${deflateRawSync(JSON.stringify({ ...p, name: 'From a link' })).toString('base64url')}`); await idle();
    ok(await page.locator('#project-name').inputValue() === 'From a link', 'the link');
    await page.goto('about:blank'); await internet(true);
  }],
  ['other sites do not go through the worker', async () => {
    await context.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'elsewhere' }));
    await open('&lang=en');
    const [r, text] = await Promise.all([page.waitForResponse(/jsdelivr/), page.evaluate(() => fetch('https://cdn.jsdelivr.net/npm/x', { cache: 'no-store' }).then((x) => x.text()))]);
    ok(text === 'elsewhere' && !r.fromServiceWorker(), 'another site went through the worker');
    ok(!(await page.evaluate(async () => { for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) if (!q.url.startsWith(location.origin)) return q.url; return ''; })), 'something of another site is kept');
  }],
  ['a new version: an open page keeps its own files, also for a worker it starts later; the next load is new', async () => {
    deploy(); await again(); await toast('new version of the app'); await again(); await is(1, 'the next load');
    const other = await context.newPage(); await open('', other);
    edit('app/js/ui/worker.js', '// The pipeline', '// version 2\n// The pipeline'); deploy();
    await again(); await toast('new version of the app'); await toast('new version of the app', other);
    await is(1, 'the page changed under the user');
    for (const p of [page, other]) ok(!/version 2/.test(await got('app/js/ui/worker.js', p)), 'a page of version 1 gets a file of version 2');
    ok(await other.evaluate(() => new Promise((done) => {   // a module worker with all it imports, from the version of its page
      const w = new Worker(new URL('js/ui/worker.js', location.href), { type: 'module' }); w.onerror = () => done(false); w.onmessage = (e) => done(!!e.data.error); w.postMessage({ id: 1 });
    })), 'a worker of version 1 does not start');
    await again(); await is(2, 'the next load');
    ok(/version 2/.test(await got('app/js/ui/worker.js')) && !/version 2/.test(await got('app/js/ui/worker.js', other)), 'the versions are mixed');
    await other.close();
  }],
  ['Reload does not lose a project that cannot be saved, and says that the picture under the plan goes', async () => {
    deploy(); await again(); await toast('new version of the app');
    const name = async (x) => { await page.locator('#project-name').fill(x); await page.locator('#project-name').press('Tab'); await idle(); }, press = () => page.locator('#toast button').click();
    await page.evaluate(() => { const w = /** @type {any} */ (window); w.setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; });
    await name('Not saved'); await press(); await toast('no room left to save');
    await page.evaluate(() => { Storage.prototype.setItem = /** @type {any} */ (window).setItem; }); await name('Saved');
    const png = await page.evaluate(() => { const c = document.createElement('canvas'), g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); c.width = 1200; c.height = 900; for (const [f, ...r] of /** @type {any[]} */ ([['#fff', 0, 0, 1200, 900], ['#000', 100, 100, 1000, 700], ['#fff', 130, 130, 940, 640], ['#000', 594, 130, 12, 640]])) { g.fillStyle = f; g.fillRect(...r); } return c.toDataURL('image/png').split(',')[1]; });
    refuse = true; await page.locator('#import').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.locator('#plan image').waitFor({ state: 'attached' }); await idle();
    asked = ''; await page.evaluate(() => navigator.serviceWorker.controller?.postMessage({ offline: 'check' })); await toast('new version of the app'); await press();   // it is said again at every look
    ok(/picture under the plan/.test(asked), `asked: ${asked}`); ok(await page.locator('#plan image').count() === 1, 'the picture is gone');
    refuse = false; await again(); await is(3, 'after the reload');
  }],
  ['a browser without room for a note, and a version of which a part is gone', async () => {
    const worker = async (f) => { for (const w of context.serviceWorkers()) await w.evaluate(f).catch(() => {}); };   // the older ones have ended
    await worker(() => { const C = /** @type {any} */ (Cache.prototype); C.real = C.put; C.put = () => Promise.reject(new Error('full')); });
    await again(); ok(await parts() > 100, 'no house');
    await worker(() => { const C = /** @type {any} */ (Cache.prototype); C.put = C.real; });
    const count = () => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) if (k.includes(' files ')) n = Math.max(n, (await (await caches.open(k)).keys()).length); return n; }), all = await count();
    await page.evaluate(async () => {   // stopped halfway: the mark is put last
      for (const k of await caches.keys()) if (k.includes(' files ')) { const c = await caches.open(k); for (const q of (await c.keys()).filter((x) => /~state|rules/.test(x.url))) await c.delete(q); }
      navigator.serviceWorker.controller?.postMessage({ offline: 'check' });
    });
    await until(async () => await count() === all, 'the files do not come back');
  }],
  ['a deploy that is half there: the version that is whole stays', async () => {
    const css = fs.readFileSync(path.join(site, 'app/css/app.css'), 'utf8');
    edit('app/css/app.css', ':root {', ':root { --v: 4;'); deploy();
    fs.writeFileSync(path.join(site, 'app/css/app.css'), css);   // the list is new, this file is not yet
    await again(); await page.evaluate(async () => { const r = await navigator.serviceWorker.ready, w = r.installing; if (w) await new Promise((d) => w.addEventListener('statechange', d)); });
    await again(); await is(3, 'half a version');
    list(); await again(); await toast('new version of the app'); await again(); await is(4, 'the whole version');
  }],
  ['a link to a template or a project opens with the newest version; with what is kept when the site is slow', async () => {
    deploy(); await open('&template=garage'); await is(5, 'the link of a template');
    await again(); await until(async () => { await again(); return (await title())?.includes('version 5 '); }, 'version 5 does not come');
    const p = Buffer.from(JSON.stringify({ ...await project(), name: 'From a link' })).toString('base64');
    deploy(); await page.goto('about:blank'); await page.goto(`${url}?offline=1#p=${p}`); await idle(); await is(6, 'the link of a project');
    ok(await page.locator('#project-name').inputValue() === 'From a link', 'the project of the link');
    slow = true; await open('&template=garage'); ok(await parts() > 50, 'no garage'); slow = false;
  }],
  ['a link on a bad connection: nothing new, so the version that is kept opens whole', async () => {
    await until(async () => { await again(); return (await title())?.includes('version 6 '); }, 'version 6 does not come');
    await (await context.newCDPSession(page)).send('Network.clearBrowserCache');   // what the browser keeps itself for ten minutes would hide it
    weak = true; await open('&template=garage'); ok(await parts() > 50, 'no garage'); weak = false;
  }],
  ['a request that never ends does not hold up the next deploy', async () => {
    edit('app/css/app.css', ':root {', ':root { --v: 7;'); stuck = 'app.css'; looks = 0; deploy(); await again(); await until(() => looks > 0, 'no update');
    stuck = ''; deploy(); const end = Date.now() + 90000;
    await until(async () => { await again(); if (Date.now() > end) throw new Error('the next deploy does not come'); return (await title())?.includes('version 8 '); }, 'version 8 does not come');
  }],
  ['the site gives 404, or another page, for everything: nothing is concluded, and the app still opens', async () => {
    for (gone of [404, 200]) {
      for (let i = 0; i < 2; i++) { looks = 0; await look('checked'); await until(async () => looks || await has('suspect'), 'the worker does not look'); }   // one look at a time: at the second the first has ended
      ok(!(await has('suspect')), `${gone}: an outage is taken for a new version`);
      await again(); await open('&template=garage'); await is(8, 'in an outage');
    }
    gone = 0;
    errors.splice(0, errors.length, ...errors.filter((e) => !/404/.test(e)));
  }],
  ['a change without npm run offline, with two tabs: new pages come from the site until the list is right', async () => {
    const other = await context.newPage(); await open('', other); await again();
    deploy(false); await again(); await is(8, 'mixed');
    await page.evaluate(async () => { for (const k of await caches.keys()) if (k.includes(' files ')) await (await caches.open(k)).delete(new URL('./~state', location.href).href); });   // also when a part is gone
    await look('checked'); await noted('suspect'); await look('suspect'); await toast('new version of the app'); await toast('new version of the app', other);
    for (let i = 0; i < 3; i++) { await again(); await is(9, `load ${i + 1}`); }
    ok(/version 8 /.test(await got('app/index.html', other)), 'the other tab gets files of two versions');
    await other.close(); await again(); await is(9, 'with one tab');
    await internet(false); await again(); await is(8, 'without internet: what is kept'); await internet(true);
    list(); await again(); await settled();
    await internet(false); await again(); await is(9, 'without internet'); ok(await parts() > 50, 'no house'); await internet(true);
    await page.evaluate(async () => {   // the closed pages were closed long ago
      const c = await caches.open((await caches.keys()).find((k) => k.endsWith(' notes')) ?? '');
      for (const q of await c.keys()) if (q.url.includes('~page/')) await c.put(q, new Response(JSON.stringify({ ...await (await c.match(q))?.json(), time: 0 })));
      navigator.serviceWorker.controller?.postMessage({ offline: 'check' });
    });
    await until(async () => (await caches_()).length === 1, 'old versions are kept');
  }],
  ['a version that fails at its start is repaired, also without npm run offline', async () => {
    const bad = "if (localStorage.getItem('fail')) throw new Error('fails at its start');\n", main = path.join(site, 'app/js/ui/main.js'), good = fs.readFileSync(main, 'utf8');
    fs.writeFileSync(main, bad + good); deploy(); await again(); await toast('new version of the app'); await page.evaluate(() => localStorage.setItem('fail', '1'));
    fs.writeFileSync(main, good); deploy(false);
    await state('checked'); await page.reload(); await noted('suspect'); await is(10, 'the bad version');
    await state('suspect'); await page.reload(); await noted('retired');
    await again(); await is(11, 'the repair');
    ok(errors.some((e) => /fails at its start/.test(e)), 'it did not fail'); errors.splice(0, errors.length, ...errors.filter((e) => !/fails at its start/.test(e)));
    list(); await again(); await settled();
  }],
  ['switched off for everybody: the next load comes from the site, the caches of other apps stay', async () => {
    await again(); await page.evaluate(() => caches.open('another app')); const before = await saved();
    const sw = fs.readFileSync(path.join(site, 'app/sw.js'), 'utf8');
    fs.copyFileSync(OFF, path.join(site, 'app/sw.js')); execFileSync(process.execPath, [path.join(ROOT, 'tools/offline.mjs'), '--root', site, '--check']);
    await again(); await until(() => page.evaluate(async () => (await caches.keys()).join() === 'another app'), 'the caches are still there');
    deploy(false); await again(); await is(12, 'after the switch-off'); await again();
    ok(!(await page.evaluate(() => !!navigator.serviceWorker.controller)) && await saved() === before, 'a worker, or a project that changed');
    fs.writeFileSync(path.join(site, 'app/sw.js'), sw); list(); await again(); await until(async () => (await caches_()).length === 1, 'it does not come on again');
  }],
  ['on localhost without ?offline=1 the files are fresh again', async () => {
    await again(); deploy(false);
    await page.goto(url); await page.waitForFunction(() => /version 13 /.test(document.querySelector('#undo')?.getAttribute('title') ?? '')); await idle();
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
