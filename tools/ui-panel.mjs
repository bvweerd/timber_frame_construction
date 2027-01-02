// npm run ui:panel: the interaction of the page, as a user has it: select an object in the plan, the 3D view, the list or
// a message and change only that object in its panel; the settings of the whole building; every language, a desktop and
// a phone. Elements are found by role, label and text; a wait is for a state (data-busy), never a fixed time. Fails on
// a console error, a page wider than the window, or a serious accessibility fault (axe-core). Runs in CI on every PR.
// UI_WORKERS: the number of pages at once (default 4; 1 on a computer without a GPU, where they share its cores).
//   node tools/ui-panel.mjs            all tests        node tools/ui-panel.mjs wall     the tests with "wall" in the name
//   node tools/ui-panel.mjs --shard 1/2   the first of two equal parts (CI)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { fakeDrive } from './fakedrive.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)), file = f.endsWith(path.sep) || f.endsWith('/') ? path.join(f, 'index.html') : f;
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
}).listen(0);
const url = `http://localhost:${/** @type {any} */ (server.address()).port}/app/`;
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js'), out = path.join(ROOT, 'tools/out');
fs.mkdirSync(out, { recursive: true });
const DESKTOP = { width: 1440, height: 950 }, PHONE = { width: 390, height: 844 };
const ok = (cond, text) => { if (!cond) throw new Error(text); };
const equal = (a, b, text) => ok(a === b, `${text}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`);
const word = (lang, key) => (lang === 'en' ? key : JSON.parse(fs.readFileSync(path.join(ROOT, `app/i18n/${lang}.json`), 'utf8'))[key] ?? key);

/** The page with what the tests do on it. */
class App {
  constructor(page, lang) { this.page = page; this.lang = lang; /** @type {string[]} */ this.errors = []; this.t = (k) => word(lang, k); }
  idle() { return this.page.waitForFunction(() => document.querySelector('#status')?.textContent && !document.body.dataset.busy, null, { timeout: 30000 }); }
  async open(template) { await this.page.goto(`${url}?lang=${this.lang}&template=${template}`); await this.idle(); }
  project() { return this.page.evaluate(() => JSON.parse(localStorage.getItem('tfc-project') ?? 'null')); }
  /** The search for fixes has ended. */
  // the search for fixes runs dozens of trial generations: with several tests at once on a machine of CI it took more than 90 s
  solved() { return this.page.waitForFunction(() => !document.body.dataset.solving, null, { timeout: 180000 }); }
  title() { return this.page.locator('#form h2').textContent(); }
  field(label) { return this.page.locator('#form').getByLabel(this.t(label), { exact: true }); }
  async fill(label, value) { const f = this.field(label); await f.fill(String(value)); await f.press('Tab'); await this.idle(); }
  button(label) { return this.page.locator('#form').getByRole('button', { name: this.t(label), exact: true }); }
  async unfold(title) { const s = this.page.locator('#form summary').filter({ hasText: this.t(title) }).first(); if (!(await s.evaluate((x) => /** @type {any} */ (x.parentElement).open))) await s.click(); }
  /** The middle of an object in the plan, on the screen. */
  async at(kind, id) { return this.page.evaluate(([k, i]) => { const el = document.querySelector(`.ed-svg :is(polygon, circle)[data-k="${k}"][data-id="${i}"]`) ?? document.querySelector(`.ed-svg rect[data-k="${k}"]`); el?.scrollIntoView({ block: 'nearest' }); const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : [0, 0]; }, [kind, id]); }
  async pick(kind, id) { const [x, y] = await this.at(kind, id); await this.page.mouse.click(x, y); }
  async drag(from, by) { await this.page.mouse.move(from[0], from[1]); await this.page.mouse.down(); await this.page.mouse.move(from[0] + by[0] / 2, from[1] + by[1] / 2); await this.page.mouse.move(from[0] + by[0], from[1] + by[1]); await this.page.mouse.up(); await this.idle(); }
  /** A choice in the menu at the top right. */
  async menu(sel) { await this.page.locator('#menu-btn').click(); await this.page.locator(sel).click(); }
  /** A tab of the results; on a phone the results are a part of their own. */
  async results(tab) { const p = this.page.locator('.parts [data-part=output]'); if (await p.isVisible()) await p.click(); await this.page.locator(`[data-tab=${tab}]`).click(); }
  async noOverflow() { const w = await this.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(w <= 0, `the page is ${w} px wider than the window`); }
  async axe() {
    await this.page.evaluate(fs.readFileSync(AXE, "utf8"));
    // (a message that is still fading in has too little contrast for a moment)
    await this.page.evaluate(() => Promise.all(document.getAnimations().filter((x) => x.effect?.getComputedTiming().endTime !== Infinity).map((x) => x.finished.catch(() => null))));
    const bad = await this.page.evaluate(async () => (await /** @type {any} */ (window).axe.run(document, { resultTypes: ['violations'] })).violations.filter((v) => /serious|critical/.test(v.impact)).map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`));
    ok(!bad.length, `accessibility: ${bad.join('; ')}`);
  }
}
/** Google in the page: the sign-in, the Picker (it picks the file it is given, or window.__pick) and a Drive in memory; the user is window.__user. */
async function google(context) {
  const D = fakeDrive(), js = (body) => (r) => r.fulfill({ contentType: 'text/javascript', body });
  await context.route('**/app/drive.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ clientId: 'test', apiKey: 'test', appId: '1' }) }));
  await context.route('https://accounts.google.com/gsi/client', js(`window.google = window.google || {}; google.accounts = { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: window.__user || 'Anna', expires_in: 3600 }), 0) }) } };`));
  await context.route('https://apis.google.com/js/api.js', js(`window.gapi = { load: (n, cb) => cb() }; window.google = window.google || {};
    google.picker = { ViewId: { DOCS: 'docs' }, Action: { PICKED: 'picked', CANCEL: 'cancel' },
      DocsView: class { setMimeTypes() { return this; } setFileIds(i) { this.ids = i; return this; } },
      PickerBuilder: class { addView(v) { this.v = v; return this; } setOAuthToken() { return this; } setDeveloperKey() { return this; } setAppId() { return this; } setCallback(f) { this.f = f; return this; }
        build() { const s = this; return { setVisible: () => setTimeout(() => s.f({ action: 'picked', docs: [{ id: s.v.ids ?? window.__pick }] }), 0) }; } } };`));
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PATCH' };
  await context.route('https://www.googleapis.com/**', (r) => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const x = D.handle(q.method(), q.url(), q.headers(), q.postData() ?? ''); return r.fulfill({ status: x.status, headers: cors, contentType: 'application/json', body: x.body });
  });
  return D;
}

const opening = (p, id) => [p.building, ...(p.building.storeys ?? [])].flatMap((s) => s.openings).find((o) => o.id === id);

/** @type {[string, (a: App) => Promise<void>, any?][]} name, test, { template, size, lang } */
const TESTS = [
  ['the loft hatch: dragged in the plan it stays there, and the app finds its own place again', async (a) => {
    await a.pick('hatch', 'hatch');
    equal(await a.title(), 'Loft hatch with ladder', 'name');
    const x0 = await a.field('Middle from the left facade').inputValue();
    const from = await a.at('hatch', 'hatch');
    await a.drag(from, [60, 0]); await a.idle();
    const now = await a.at('hatch', 'hatch');
    ok(Math.abs(now[0] - from[0] - 60) < 12, `drawn ${Math.round(now[0] - from[0])} px from its old place, dragged 60`);   // the middle of the bay
    const p = await a.project(), moved = p.building.roof.loft.hatch;
    ok(Array.isArray(moved) && (await a.field('Middle from the left facade').inputValue()) !== x0, `the hatch did not move: ${JSON.stringify(p.building.roof.loft)}`);
    await a.page.screenshot({ path: path.join(out, 'panel-hatch.png') });
    await a.button('Let the app find a place').click(); await a.idle();
    ok(!Array.isArray((await a.project()).building.roof.loft.hatch), 'the place of the user is still there');
    ok(Math.abs((await a.at('hatch', 'hatch'))[0] - from[0]) < 3, 'the plan does not draw the place of the app');
    await a.page.screenshot({ path: path.join(out, 'panel-hatch-auto.png') });
  }, { template: 'bungalow' }],
  ['the plot by its boundary points: typed, the fields of the rectangle go, a wrong one is said, and back', async (a) => {
    await a.unfold('Building permit (bygglov)');
    await a.field('Plot width (m)').waitFor();
    await a.fill('Boundary points of the plot', '6580822,10 674032,45 131.2\n6580860.5 674041 131.9\n6580858 674071.5 131.6');
    equal(await a.field('Plot width (m)').count(), 0, 'the width beside the points');
    await a.fill('Middle of the house on the map', '6580850 674050');
    equal((await a.project()).site.plot.house, '6580850 674050', 'the middle of the house');
    await a.page.screenshot({ path: path.join(out, 'panel-plot.png') });
    await a.axe();
    await a.fill('Boundary points of the plot', '');
    ok(await a.field('Plot width (m)').isVisible(), 'the rectangle does not come back');
  }],
  ['a wood stove: switched on, dragged in the plan it stays there, turned, and the app finds its own place again', async (a) => {
    const box = a.page.locator('#form [data-path="building.stove"]');
    await box.evaluate((x) => { for (let d = x.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
    await box.check(); await a.idle();
    await a.page.locator('#form .actions [data-pick="stove:stove"]').first().click(); await a.idle();
    equal(await a.title(), 'Wood stove with chimney', 'name');
    const from = await a.at('stove', 'stove'), x0 = Number(await a.field('Chimney from the left facade').inputValue());
    await a.drag(from, [0, 60]); await a.idle();
    const now = await a.at('stove', 'stove');
    ok(Math.abs(now[1] - from[1] - 60) < 12, `drawn ${Math.round(now[1] - from[1])} px from its old place, dragged 60`);
    ok(Array.isArray((await a.project()).building.stove.at), 'the place of the user is not in the project');
    await a.page.locator('#form [data-f="stoveDir"]').selectOption('e'); await a.idle();
    equal((await a.project()).building.stove.dir, 'e', 'the way it faces');
    await a.page.screenshot({ path: path.join(out, 'panel-stove.png') });
    await a.button('Let the app find a place').click(); await a.idle();
    equal((await a.project()).building.stove, true, 'back to the app');
    equal(Number(await a.field('Chimney from the left facade').inputValue()), x0, 'the place of the app');
  }, { template: 'bungalow' }],
  ['pipes and ducts: a valve dragged in the plan stays there with its own flow, is taken away and comes back from the room', async (a) => {
    const id = await a.page.locator('.ed-svg [data-k="service"][data-id^="supply:"]').first().getAttribute('data-id'), sel = `.ed-svg [data-k="service"][data-id="${id}"]`;
    await a.page.locator(sel).click(); await a.idle();
    equal(await a.title(), 'Supply air valve', 'name');
    const x0 = Number(await a.field('Middle from the left facade').inputValue()); await a.drag(await a.at('service', id), [40, 0]); await a.idle();
    const at = (await a.project()).building.services.points[id].at; ok(Array.isArray(at), 'the place is not in the project');
    ok(Number(await a.field('Middle from the left facade').inputValue()) > x0 + 100, 'it did not move');
    await a.fill('Flow', 7); await a.idle(); equal((await a.project()).building.services.points[id].q, 7, 'the flow');
    await a.page.screenshot({ path: path.join(out, 'panel-valve.png') });
    await a.button('Delete').click(); await a.idle(); equal(await a.page.locator(sel).count(), 0, 'the valve is gone');
    await a.pick('room', id.split(':')[1]); await a.page.locator('#form [data-f="valve-supply"]').check(); await a.idle();
    equal(await a.page.locator(sel).count(), 1, 'the valve is back');
  }, { template: 'bungalow' }],
  ['heating and cooker hood: a radiator gets a length and goes, the towel radiator is dragged, the hood goes on the unit', async (a) => {
    const id = await a.page.locator('.ed-svg [data-k="service"][data-id^="radiator:"]').first().getAttribute('data-id'), sel = `.ed-svg [data-k="service"][data-id="${id}"]`;
    await a.page.locator(sel).click(); await a.idle(); equal(await a.title(), 'Radiator', 'name');
    await a.field('Length').selectOption('1400'); await a.idle(); equal((await a.project()).building.services.points[id].len, 1400, 'the length');
    await a.page.screenshot({ path: path.join(out, 'panel-radiator.png') });
    await a.button('Delete').click(); await a.idle(); equal(await a.page.locator(sel).count(), 0, 'the radiator is gone');
    const tow = await a.page.locator('.ed-svg [data-k="service"][data-id^="towel:"]').first().getAttribute('data-id'); await a.drag(await a.at('service', tow), [0, 15]); await a.idle();
    ok(Array.isArray((await a.project()).building.services.points[tow].at), 'the towel radiator has no place in the project');
    await a.page.keyboard.press('Escape'); await a.idle(); await a.unfold('Energy'); await a.field('Cooker hood').selectOption('unit'); await a.idle();
    equal((await a.project()).building.services.cooker, 'unit', 'the cooker hood'); equal(await a.page.locator('.ed-svg [data-k="service"][data-id^="cooker:"]').count(), 1, 'the hood in the plan');
  }, { template: 'bungalow' }],
  ['a window selected in the plan: its name, both distances, only its fields', async (a) => {
    await a.pick('opening', 'w1');
    equal(await a.title(), 'Window, Office', 'name');
    equal(await a.page.locator('.ed-svg .dim').count(), 3, 'dimensions in the plan');
    equal(await a.page.getAttribute('#view3d', 'data-marked'), '1', 'outline in 3D');
    ok(!(await a.page.getByText(a.t('Roof covering')).count()), 'the settings of the roof still show');
    await a.fill('Distance to the left corner', 2000);
    equal(await a.field('Distance to the right corner').inputValue(), '8200', 'distance to the right');
    equal(opening(await a.project(), 'w1').centre, -3100, 'centre in the project');
    await a.fill('Width', 1500);
    equal(opening(await a.project(), 'w1').width, 1500, 'width');
    ok(await a.page.evaluate(() => document.activeElement?.closest('#form')), 'the focus left the panel after Tab');
  }],
  ['a value that is being typed stays when the calculation of the change before it ends', async (a) => {
    await a.pick('opening', 'w1');
    const width = a.field('Width'), height = a.field('Height');
    await width.fill('1500'); await width.press('Tab');
    await height.focus(); await height.fill('11'); await a.idle();
    equal(await height.inputValue(), '11', 'the half-typed height');
    await a.fill('Height', 1150);
    equal(opening(await a.project(), 'w1').height, 1150, 'height');
  }],
  ['drag a window, then resize it by its handle', async (a) => {
    const before = opening(await a.project(), 'w1');
    await a.pick('opening', 'w1');
    await a.drag(await a.at('opening', 'w1'), [40, 0]);
    const moved = opening(await a.project(), 'w1');
    ok(moved.centre > before.centre + 300 && moved.width === before.width, `drag: centre ${before.centre} → ${moved.centre}, width ${moved.width}`);
    const h = await a.page.locator('.ed-svg [data-k="size"]').last().boundingBox();
    ok(h, 'no handle'); await a.drag([h.x + h.width / 2, h.y + h.height / 2], [30, 0]);
    const wide = opening(await a.project(), 'w1');
    ok(wide.width > moved.width + 200, `handle: width ${moved.width} → ${wide.width}`);
    equal(Math.round((wide.centre - wide.width / 2) / 50), Math.round((moved.centre - moved.width / 2) / 50), 'the other side stayed');
  }],
  ['arrow keys, Escape and Delete on the plan; undo', async (a) => {
    await a.pick('opening', 'w1');
    await a.page.locator('.ed-svg').focus(); await a.page.keyboard.press('ArrowRight'); await a.idle();
    equal(opening(await a.project(), 'w1').centre, -4040, 'moved 10 mm');
    await a.page.keyboard.press('Delete'); await a.idle();
    equal(opening(await a.project(), 'w1'), undefined, 'deleted');
    await a.page.locator('#undo').click(); await a.idle();
    equal(opening(await a.project(), 'w1')?.centre, -4040, 'undo');
    await a.pick('opening', 'w1'); await a.page.locator('.ed-svg').focus(); await a.page.keyboard.press('Escape');
    equal(await a.page.locator('#form h2').count(), 0, 'Escape leaves the object');
  }],
  ['an inner wall: free width on both sides, and a door in it', async (a) => {
    await a.page.locator('#form summary').filter({ hasText: 'Everything in the plan' }).click();
    await a.page.getByRole('searchbox').fill('i2');
    await a.page.locator('.group .objects button:visible').first().click();
    equal(await a.title(), 'Wall between Office and Hall', 'name');
    const left = Number(await a.field('Free width left of the wall').inputValue()), right = Number(await a.field('Free width right of the wall').inputValue());
    await a.fill('Free width left of the wall', left - 200);
    equal(await a.field('Free width right of the wall').inputValue(), String(right + 200), 'the other side');
    const n = (await a.project()).building.openings.length;
    await a.button('+ window').click(); await a.idle();
    equal((await a.project()).building.openings.length, n + 1, 'openings');
    ok((await a.title())?.startsWith('Window'), 'the new window is not selected');
  }],
  ['an inner wall turned into a beam on posts, one post more, and back', async (a) => {
    await a.open('two_storey');
    const id = (await a.project()).building.walls.find((w) => !w.exterior && w.a[1] === w.b[1]).id; await a.pick('wall', id);
    await a.field('Beam instead of a wall').selectOption('under'); await a.idle();
    ok((await a.project()).building.walls.find((w) => w.id === id).beam === true, 'the wall is no beam');
    ok(await a.field('Load-bearing').count() === 0, 'a beam still asks whether it is load-bearing');
    await a.fill('Posts between the ends', 1); equal((await a.project()).building.walls.find((w) => w.id === id).beamPosts, 1, 'posts between');
    await a.page.screenshot({ path: path.join(out, 'panel-beam.png') });
    await a.field('Beam instead of a wall').selectOption(''); await a.idle();
    const w = (await a.project()).building.walls.find((x) => x.id === id); ok(!w.beam && w.beamPosts == null, 'the wall did not come back');
  }],
  ['a click in 3D selects: a window, and the roof opens its settings', async (a) => {
    const box = await a.page.locator('#view3d').boundingBox(), hit = new Set();
    ok(box, 'no 3D view');
    for (let y = 0.3; y < 0.9; y += 0.06) for (let x = 0.15; x < 0.9; x += 0.05) {
      await a.page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      const h2 = a.page.locator('#form h2');
      if (await h2.count()) hit.add((await h2.textContent())?.split(',')[0]);
      else if (await a.page.locator('details[data-group="roof"][open]').count()) hit.add('Roof');
    }
    for (const x of ['Window', 'Door', 'Front facade', 'Dormer', 'Roof']) ok(hit.has(x), `nothing in 3D selects "${x}" (${[...hit].join(', ')})`);
  }],
  ['comfort: a window that tilts and turns with a screen, a wall-hung toilet, a rain shower, wall cupboards, and back', async (a) => {
    const f = (/** @type {string} */ k) => a.page.locator(`#form [data-f="${k}"]`), rooms = (await a.project()).building.rooms, bath = rooms.find((x) => /^bath/.test(x.type)).id, kitchen = rooms.find((x) => /kitchen/.test(x.type)).id;
    await a.pick('opening', 'w1');
    await f('opens').selectOption('tilt_turn'); await a.idle(); await f('hinge').selectOption('right'); await a.idle(); await f('screen').check(); await a.idle();
    const w = async () => { const o = opening(await a.project(), 'w1'); return JSON.stringify([o.opens, o.hinge, o.screen]); };
    equal(await w(), '["tilt_turn","right",true]', 'the window'); await a.axe();
    await a.page.screenshot({ path: path.join(out, 'panel-screen.png') });
    await a.pick('room', bath); await f('wc').selectOption('wall'); await a.idle(); await f('shower.head').selectOption('rain'); await a.idle();
    await a.page.screenshot({ path: path.join(out, 'panel-hung-wc.png') });
    await a.pick('room', kitchen); await f('wallCupboards').check(); await a.idle();
    const r = async () => { const R = (await a.project()).building.rooms; return JSON.stringify([R.find((x) => x.id === bath).wc, R.find((x) => x.id === bath).shower, R.find((x) => x.id === kitchen).wallCupboards]); };
    equal(await r(), '["wall",{"head":"rain"},true]', 'the rooms');
    await f('wallCupboards').uncheck(); await a.idle(); await a.pick('room', bath); await f('wc').selectOption(''); await a.idle(); await f('shower.head').selectOption(''); await a.idle();
    equal(await r(), '[null,null,null]', 'back to the standard');
    await a.pick('opening', 'w1'); await f('opens').selectOption(''); await a.idle(); await f('screen').uncheck(); await a.idle();
    equal(JSON.stringify([opening(await a.project(), 'w1').opens, opening(await a.project(), 'w1').screen]), '[null,null]', 'the window as it was');
  }, { template: 'bungalow' }],
  ['room: rename it and change its use', async (a) => {
    await a.pick('room', 'r1'); await a.fill('Name', '<b>Study</b>');
    equal(await a.title(), '<b>Study</b>', 'a name is text, not HTML');
    await a.field('Use').selectOption('bedroom'); await a.idle();
    const r = (await a.project()).building.rooms.find((x) => x.id === 'r1');
    equal(`${r.name}/${r.type}`, '<b>Study</b>/bedroom', 'room');
  }],
  ['bathroom: its floor and wall finish, drain, screen and heat recovery, and back to the proposal', async (a) => {
    await a.pick('room', 'r4');
    await a.page.locator('#form [data-f="shower.drain"]').selectOption('linear'); await a.idle();
    await a.page.locator('#form [data-f="shower.screen"]').selectOption('door'); await a.idle();
    await a.page.locator('#form [data-f="shower.recovery"]').check(); await a.idle();
    await a.page.locator('#form [data-f="finish.wall"]').selectOption('shower'); await a.idle();
    const r = () => a.project().then((p) => p.building.rooms.find((x) => x.id === 'r4'));
    equal(JSON.stringify([(await r()).shower, (await r()).finish]), '[{"drain":"linear","screen":"door","recovery":true},{"wall":"shower"}]', 'the choices');
    await a.page.screenshot({ path: path.join(out, 'panel-bathroom.png') });
    await a.page.locator('#form [data-f="shower.drain"]').selectOption(''); await a.page.locator('#form [data-f="shower.screen"]').selectOption(''); await a.idle();
    await a.page.locator('#form [data-f="shower.recovery"]').uncheck(); await a.page.locator('#form [data-f="finish.wall"]').selectOption(''); await a.idle();
    equal(JSON.stringify([(await r()).shower, (await r()).finish]), '[null,null]', 'back to the proposal');
  }, { template: 'bungalow' }],
  ['stairs and dormer: select, change, delete', async (a) => {
    await a.page.getByRole('button', { name: 'Upper floor' }).click();
    await a.pick('dormer', 'k1');
    const right = Number(await a.field('Distance to the right corner').inputValue());
    await a.fill('Distance to the left corner', Number(await a.field('Distance to the left corner').inputValue()) + 100);
    equal(await a.field('Distance to the right corner').inputValue(), String(right - 100), 'dormer: the other side');
    await a.pick('stairs', 'stairs'); await a.page.getByText('straight', { exact: true }).click(); await a.idle();
    equal((await a.project()).building.storeys[0].stairs.shape, 'straight', 'stair shape');
    await a.button('Delete').click(); await a.idle();
    equal((await a.project()).building.storeys[0].stairs, null, 'stairs deleted');
  }],
  ['invalid input is refused with a message and changes nothing', async (a) => {
    await a.pick('opening', 'w1'); const f = a.field('Width');
    for (const bad of ['-5', '99999', '']) {
      await f.fill(bad); await f.press('Enter');
      ok(await a.page.locator('#form').getByRole('alert').isVisible(), `no message for "${bad}"`);
      equal(opening(await a.project(), 'w1').width, 1200, `width after "${bad}"`);
    }
    await f.fill('1300'); await f.press('Enter'); await a.idle();
    equal(await a.page.locator('#form').getByRole('alert').count(), 0, 'the message stays after a good value');
    equal(opening(await a.project(), 'w1').width, 1300, 'width');
  }],
  ['floor heating: switch it on, choose the covering and the manifold', async (a) => {
    await a.unfold('Energy'); await a.field('Floor heating in the slab (golvvärme)').check(); await a.idle();
    await a.field('Floor covering over the pipes').selectOption('tile'); await a.idle();
    const id = (await a.project()).building.rooms[1].id; await a.field('Manifold in (fördelare)').selectOption(id); await a.idle();
    equal(JSON.stringify((await a.project()).building.floorHeating), JSON.stringify({ ground: true, covering: 'tile', manifold: id }), 'floor heating');
    await a.unfold('Foundation'); await a.field('Frost insulation around the house (markisolering)').uncheck(); await a.idle();
    equal((await a.project()).building.foundation.frostInsulation, false, 'frost insulation');
  }],
  ['settings: pictures, more options, explanation, focus kept', async (a) => {
    await a.unfold('Foundation'); await a.page.getByText('crawl space (krypgrund)', { exact: true }).last().click(); await a.idle();
    equal((await a.project()).building.foundation.kind, 'crawl', 'foundation');
    await a.unfold('Site and loads'); await a.field('Municipality').selectOption('Kiruna'); await a.idle();
    ok((await a.project()).site.snowLoad > 2, 'the municipality does not set the snow load');
    const help = a.page.getByRole('button', { name: 'Explanation: Municipality' });
    await help.click(); ok(await a.page.locator('#municipality-help').isVisible(), 'the explanation does not open');
    await a.page.locator('[data-group="site-more"] > summary').click();
    const wind = a.field('Wind speed vb (m/s)'); await wind.focus(); await wind.press('ArrowUp'); await a.idle();
    ok(await wind.evaluate((x) => x === document.activeElement), 'the field lost the focus');
    ok(await a.page.locator('#municipality-help').isVisible(), 'the explanation closed by itself');
  }, { template: 'house' }],
  ['the keyboard goes to the object and back to its place in the list', async (a) => {
    await a.unfold('Everything in the plan'); await a.page.locator('[data-pick="opening:w1"]').click(); await a.idle();
    const at = () => a.page.evaluate(() => { const e = /** @type {HTMLElement} */ (document.activeElement); return e.dataset.pick ?? e.tagName; });
    equal(await at(), 'H2', 'after choosing in the list');
    await a.page.getByRole('button', { name: /All settings/ }).click(); await a.idle();
    equal(await at(), 'opening:w1', 'after going back');
  }, { template: 'house' }],
  ['a warning in the checks selects its object', async (a) => {
    await a.pick('opening', 'w1'); await a.fill('Height', 2700); await a.button('All settings').or(a.page.getByRole('button', { name: /All settings/ })).first().click();
    await a.page.getByRole('button', { name: 'Show Window, Bedroom 1' }).first().click();
    equal(await a.title(), 'Window, Bedroom 1', 'selected from the message');
  }, { template: 'house' }],
  ['Show turns the 3D view to a window that was left out, and into the house for an inner wall', async (a) => {
    // the bedroom window on the end of an inner wall: an error, the window is not in the model
    const eye = () => a.page.evaluate(() => { const d = /** @type {HTMLElement} */ (document.querySelector('#view3d')).dataset; return { eye: d.eye ?? '', cut: d.cut ?? '', marked: d.marked }; });
    const link = await a.page.evaluate(() => { const p = JSON.parse(localStorage.getItem('tfc-project') ?? '{}'), B = p.building, w = B.openings.find((x) => x.id === 'w1'), W = B.walls.find((x) => x.id === w.wall), k = W.a[1] === W.b[1] ? 0 : 1;
      const i = B.walls.find((x) => !x.exterior && [x.a, x.b].some((q) => Math.abs(q[1 - k] - W.a[1 - k]) < 2)), at = [i.a, i.b].find((q) => Math.abs(q[1 - k] - W.a[1 - k]) < 2);
      w.centre = (at[k] - (W.a[k] + W.b[k]) / 2) * Math.sign(W.b[k] - W.a[k]);
      const d = B.openings.find((x) => !B.walls.find((y) => y.id === x.wall).exterior), D = B.walls.find((x) => x.id === d.wall); d.centre = Math.hypot(D.b[0] - D.a[0], D.b[1] - D.a[1]) / 2 - 300;
      return [d.id, `p=${btoa(unescape(encodeURIComponent(JSON.stringify(p))))}`]; });
    await a.page.goto('about:blank'); await a.page.goto(`${url}?lang=en#${link[1]}`); await a.idle(); await a.solved();
    const line = a.page.locator('#tab-checks .msg.error').filter({ hasText: 'w1' }).first(), before = await eye();
    ok(/with the opening itself/.test((await line.locator('button.solve').textContent()) ?? ''), `the price of the solution: ${await line.textContent()}`);
    await line.locator('button.show').click(); const at = await eye();
    ok(at.eye !== before.eye && at.marked === '1' && !at.cut, `the 3D view: ${JSON.stringify([before, at])}`);
    await a.page.locator('.views').screenshot({ path: path.join(out, 'show-window.png') });
    await a.page.locator('#tab-checks .msg.error').filter({ hasText: new RegExp(`\\b${link[0]}\\b`) }).first().locator('button.show').click(); const inside = await eye();
    ok(inside.eye !== at.eye && Number(inside.cut) > 1500, `an inner door: ${JSON.stringify(inside)}`);
    await a.page.locator('.views').screenshot({ path: path.join(out, 'show-inside.png') });
    await a.page.getByRole('button', { name: 'Show the whole house' }).click(); ok(!(await eye()).cut, 'the cut stays');
  }, { template: 'house' }],
  ['a worker that never loads: the page calculates itself', async (a) => {
    await a.page.route('**/js/ui/worker.js', () => {});   // no answer and no error
    await a.page.goto(`${url}?template=garage`); await a.idle();
    ok(/ 0 errors/.test(await a.page.locator('#status').textContent() ?? ''), 'no result');
  }, { template: 'garage' }],
  ['a project that cannot be read is kept, and a full browser says so until there is room', async (a) => {
    // a variant of a newer version: said, and not saved over
    const id = await a.page.evaluate(() => { const k = String(sessionStorage.getItem('tfc-open')), d = JSON.parse(String(localStorage.getItem(`tfc-variant:${k}`))); d.project.version = 99; localStorage.setItem(`tfc-variant:${k}`, JSON.stringify(d)); return k; });
    await a.page.reload(); await a.idle();
    ok(/newer version/.test(await a.page.locator('#unread').innerText()), 'nothing is said about the project that cannot be read');
    await a.pick('opening', 'w1'); await a.fill('Width', 1400);
    equal(await a.page.evaluate((k) => JSON.parse(String(localStorage.getItem(`tfc-variant:${k}`))).project.version, id), 99, 'the version of the unread variant');
    await a.page.locator('#unread-close').click();
    // no room: the message stays after the result of the change, and goes with the next save that works
    await a.page.evaluate(() => { const w = /** @type {any} */ (window), set = Storage.prototype.setItem; w.room = false; Storage.prototype.setItem = function (k, v) { if (!w.room && this === localStorage) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); }; });
    await a.fill('Width', 1300); await a.idle(); ok(await a.page.locator('#no-room').isVisible(), 'the message is gone after the run');
    await a.page.evaluate(() => { /** @type {any} */ (window).room = true; }); await a.fill('Width', 1200); await a.idle();
    ok(!await a.page.locator('#no-room').isVisible(), 'the message stays'); equal(opening(await a.project(), 'w1').width, 1200, 'saved again');
  }, { template: 'house' }],
  ['save, reload, share link and open keep the project', async (a) => {
    await a.pick('opening', 'w1'); await a.fill('Width', 1400);
    const p = JSON.stringify(await a.project());
    await a.page.reload(); await a.idle(); equal(JSON.stringify(await a.project()), p, 'after a reload');
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.menu('#save')]), file = await dl.path();
    await a.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (/** @type {string} */ x) => { /** @type {any} */ (window).copied = x; } } }); });
    await a.page.getByRole('button', { name: 'Share link' }).click(); await a.page.waitForFunction(() => /** @type {any} */ (window).copied?.includes('#p='));
    const link = await a.page.evaluate(() => /** @type {any} */ (window).copied); equal(await a.page.evaluate(() => location.hash), '', 'the address stays that of the variant');
    await a.page.goto(`${url}?template=shed&lang=en`); await a.idle(); equal((await a.project()).kind, 'shed', 'shed');
    await a.page.setInputFiles('#open', file);
    await a.page.waitForFunction(() => JSON.parse(localStorage.getItem('tfc-project') ?? '{}').kind === 'house'); await a.idle(); equal(opening(await a.project(), 'w1').width, 1400, 'opened file');
    await a.page.goto(`${url}?template=shed&lang=en`); await a.idle(); await a.page.goto('about:blank'); await a.page.goto(link); await a.idle();
    await a.pick('opening', 'w1'); equal(await a.field('Width').inputValue(), '1400', 'share link');
    // the project of a link does not replace the user's own until it is changed; after a change a reload keeps the change
    equal(await a.page.evaluate(() => JSON.parse(localStorage.getItem('tfc-project') ?? '{}').kind), 'shed', 'own project after opening a link');
    await a.fill('Width', 1200); await a.page.reload(); await a.idle();
    equal(opening(await a.project(), 'w1').width, 1200, 'a change after opening a link');
  }],
  ['Google Drive: saved, opened by a second person from the link, a save over theirs is refused and theirs opens', async (a) => {
    const D = a.drive, menu = async (pg, name) => { const m = pg.locator('#drive'); if (!(await m.evaluate((x) => /** @type {any} */ (x).open))) await m.locator('summary').click(); await pg.getByRole('button', { name, exact: true }).click(); };
    await menu(a.page, 'Save to Drive');
    await a.page.waitForFunction(() => /Google Drive/.test(document.querySelector('#drive-state')?.textContent ?? ''));
    const file = [...D.files.values()][0]; equal(JSON.parse(file.text).name, (await a.project()).name, 'the file in Drive');
    await menu(a.page, 'Copy link for others'); const link = await a.page.evaluate(() => navigator.clipboard.readText());
    ok(link.endsWith(`?drive=${file.id}`), `link ${link}`);
    // Bo opens it from the link and saves a change
    const page = await a.page.context().newPage(), b = new App(page, 'en'); page.setDefaultTimeout(10000); page.on('dialog', (d) => d.accept().catch(() => {}));
    await page.addInitScript(() => { /** @type {any} */ (window).__user = 'Bo'; }); await page.goto(link); await b.idle();
    await page.getByRole('button', { name: 'Open the shared file from Google Drive' }).click();
    await page.waitForFunction(() => /Google Drive/.test(document.querySelector('#drive-state')?.textContent ?? '')); await b.idle();
    await page.waitForFunction(() => !document.querySelector('#drive-shared:not([hidden])')); await a.idle(); await b.idle();   // both pages done
    await b.pick('opening', 'w1'); await b.fill('Width', 1300); await menu(page, 'Save to Drive');
    for (let i = 0; i < 100 && file.rev < 2; i++) await page.waitForTimeout(50);   // the Drive in memory is in this process
    ok(file.rev === 2 && file.by === 'Bo', `Bo saved: rev ${file.rev} by ${file.by}`);
    await page.close();
    // Anna changed the same window: her save is refused, Bo's version opens beside hers
    const header = () => a.page.locator('header').evaluate((h) => h.getBoundingClientRect().height);
    await a.page.bringToFront(); await a.page.reload(); await a.idle(); const high = await header();
    await a.page.waitForFunction(() => !document.querySelector('#drive-state').hidden); equal(await header(), high, 'the height of the header once Drive has answered');   // else the plan jumps
    await a.pick('opening', 'w1'); await a.fill('Width', 1100);
    const before = await a.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('tfc-variant:')).length);
    await menu(a.page, 'Save to Drive');
    await a.page.waitForFunction(() => (localStorage.getItem('tfc-project') ?? '').includes('"width":1300')); await a.idle();
    equal(opening(await a.project(), 'w1').width, 1300, 'the version of Bo opened'); equal(file.by, 'Bo', 'the file in Drive');
    const kept = await a.page.evaluate(() => Object.values(localStorage).filter((v) => v.includes('"width":1100')).length);
    ok(kept >= 1 && (await a.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('tfc-variant:')).length)) > before, 'the version of Anna stays as a variant');
  }, { drive: true }],
  ['two tabs: another project keeps its own place, the same variant in both tabs says so', async (a) => {
    const alert = a.page.locator('#other-tab'), page = await a.page.context().newPage(), b = new App(page, 'en');
    page.setDefaultTimeout(10000);
    await b.open('shed'); await b.pick('opening', 'w1'); await b.fill('Distance to the left corner', 400);
    ok(!(await alert.isVisible()), 'a message about another project');
    await a.page.reload(); await a.idle(); equal(await a.page.locator('#project-name').inputValue(), 'Storey and a half, rafters on the floor (sparrtak, 1½-plan)', 'this tab after a reload');
    await b.page.locator('#variant').selectOption({ index: 0 }); await b.idle();
    await b.pick('opening', 'w1'); await b.fill('Width', 1500);
    await alert.waitFor({ state: 'visible' });
    await a.page.locator('#other-copy').click(); await a.idle();
    ok(!(await alert.isVisible()), 'the message stays'); equal(await a.page.locator('#variant option').count(), 3, 'variants after keeping mine');
    ok(opening(await a.project(), 'w1').width !== 1500, 'mine is replaced');
    await page.close();
  }],
  ['a fix: the button changes the house, Undo takes it back, solve all goes on to the end', async (a) => {
    await a.page.locator('input[data-storeys][value=two]').check({ force: true }); await a.idle(); await a.solved();
    const before = JSON.stringify(await a.project());
    await a.page.locator('.msg.error button.solve').first().click(); await a.idle();
    const fixed = (await a.project()).building; ok(fixed.walls.some((w) => w.beam), 'the fix is not in the project');   // the first error: a floor that spans too far
    await a.page.locator('.fixbar .done').waitFor();
    await a.page.locator('#undo').click(); await a.idle(); equal(JSON.stringify(await a.project()), before, 'after Undo');
    await a.page.locator('.solve-all').click(); await a.page.locator('.fixbar .done').waitFor({ timeout: 180000 }); await a.idle(); await a.solved();
    ok(/ 0 errors/.test(await a.page.locator('#status').textContent() ?? ''), 'errors after solve all');
    await a.axe(); await a.noOverflow();
  }, { template: 'house' }],
  ['an error of the plan no change solves: the template without errors is offered, this plan stays', async (a) => {
    // (a stairs opening outside the house)
    const p = await a.project(); Object.assign(p.building.storeys[0].stairs, { x0: 20000, x1: 23000 });
    await a.page.setInputFiles('#open', { name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
    await a.page.locator('.start-from').waitFor(); const n = await a.page.locator('#variant option').count();
    await a.page.locator('.start-from').click(); await a.idle();
    ok(/ 0 errors/.test(await a.page.locator('#status').textContent() ?? ''), 'the template has errors'); equal(await a.page.locator('#variant option').count(), n + 1, 'the first plan is kept');
  }, { template: 'twostorey' }],
  ['a fix that was offered is gone as soon as something changes', async (a) => {
    await a.page.locator('input[data-storeys][value=two]').check({ force: true }); await a.idle(); await a.solved();
    ok(await a.page.locator('button.solve').count() > 0, 'no fix');
    const left = await a.page.evaluate(() => { const f = /** @type {HTMLInputElement} */ (document.querySelector('[data-path="building.wallHeight"]')); f.value = '2600'; f.dispatchEvent(new Event('change', { bubbles: true })); return document.querySelectorAll('button.solve, .solve-all, .start-from').length; });
    equal(left, 0, 'buttons with the old project');
  }, { template: 'house' }],
  ['variants: name, copy, compare, open, delete', async (a) => {
    const name = a.page.locator('#project-name');
    await name.fill('Our <b>house</b>'); await name.press('Tab'); equal((await a.project()).name, 'Our <b>house</b>', 'name');
    await a.page.locator('#variant-copy').click(); await a.idle(); equal((await a.project()).name, 'Our <b>house</b> (2)', 'copy');
    await a.pick('opening', 'w1'); await a.fill('Width', 2000);
    await a.page.locator('#variant-compare').click(); await a.page.locator('.compare').waitFor();
    equal(await a.page.locator('.compare thead th').count(), 3, 'columns'); equal(await a.page.locator('.compare thead b').count(), 0, 'markup in a name');
    await a.axe(); await a.noOverflow();
    await a.page.locator('.compare [data-do=open]').click(); await a.idle(); ok(opening(await a.project(), 'w1').width !== 2000, 'the first variant changed');
    await a.page.locator('#tab-compare [data-do=delete]').click(); await a.page.waitForFunction(() => document.querySelectorAll('.compare thead th').length === 2);
    await a.page.reload(); await a.idle(); equal((await a.project()).name, 'Our <b>house</b>', 'after a reload');
  }],
  ['solar panels, a terrace and a canopy from the panel', async (a) => {
    await a.page.evaluate(() => { const f = /** @type {HTMLSelectElement} */ (document.querySelector('[data-solar]')); f.value = 'best'; f.dispatchEvent(new Event('change', { bubbles: true })); }); await a.idle();
    equal((await a.project()).building.roof.solar?.slopes, 'best', 'solar panels');
    await a.page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('[data-pick="wall:east"]')).click()); await a.fill('Terrace in front of it (altan), depth', 2500); equal((await a.project()).building.walls.find((w) => w.id === 'east').terrace, 2500, 'terrace');
    await a.pick('opening', 'd1'); await a.page.locator('[data-f=canopy]').check({ force: true }); await a.idle(); ok(opening(await a.project(), 'd1').canopy, 'canopy');
    ok(/ 0 errors/.test(await a.page.locator('#status').textContent() ?? ''), 'errors'); await a.axe(); await a.noOverflow();
    await a.page.screenshot({ path: path.join(out, 'outdoors.png') });
  }],
  ...[DESKTOP, PHONE].map((size) => /** @type {any} */ ([`deliveries, ${size.width} px: the shopping list per building stage`, async (a) => {
    await a.results('shopping'); const S = a.page.locator('#tab-shopping details.delivery');
    ok(await S.count() >= 6, 'stages'); await S.nth(1).locator('summary').click(); await S.last().locator('summary').click();
    ok(await S.nth(1).locator('tbody tr').count() > 10 && await S.last().locator('tbody tr').count() >= 4, 'rows');
    await a.axe(); await a.noOverflow(); await S.nth(0).scrollIntoViewIfNeeded(); await a.page.screenshot({ path: path.join(out, `deliveries-${size.width}.png`) });
  }, { lang: 'nl', size }])),
  ...['en', 'nl'].flatMap((lang) => [DESKTOP, PHONE].map((size) => /** @type {any} */ ([`purchase, ${lang}, ${size.width} px: own price, own boards, CSV, kept after a reload`, async (a) => {
    await a.results('shopping');
    const kr = async () => Number(((await a.page.locator('.costs .total td.n').textContent()) ?? '').replace(/\D/g, '')), was = await kr(), f = a.page.locator('[data-price="gypsum_13"]');
    await f.fill('1000'); await f.press('Tab'); await a.idle(); const now = await kr(); ok(now > was + 50000, `the total: ${was}, ${now}`);
    ok(await a.page.evaluate(() => document.activeElement?.tagName === 'INPUT'), 'the focus is lost after Tab');
    // a result that comes while the next price is typed leaves the figures alone
    const next = a.page.locator('.goods:has([data-price="gypsum_13"]) [data-price]:not([data-price="gypsum_13"])').first(), key = await next.getAttribute('data-price'), field = a.page.locator(`[data-price="${key}"]`);
    await f.fill('1001'); await f.press('Tab'); await field.focus(); await field.press('1'); await field.press('2'); await a.idle(); await field.press('5'); equal(await field.inputValue(), '125', 'the figures while a result comes');
    await field.press('Tab'); await a.idle(); equal((await a.project()).purchase.prices[key].price, 125, 'the second price'); equal((await a.project()).purchase.prices.gypsum_13.price, 1001, 'the first price');
    await f.fill('1000'); await f.press('Tab'); await a.idle();
    await a.page.locator('[data-supplier="gypsum_13"]').fill('Bygghandel'); await a.page.locator('[data-supplier="gypsum_13"]').press('Tab'); await a.idle();
    const [file] = await Promise.all([a.page.waitForEvent('download'), a.page.locator('#tab-shopping [data-csv]').click()]), text = fs.readFileSync(await file.path(), 'utf8');
    ok(/-shopping\.csv$/.test(file.suggestedFilename()) && text.includes('Bygghandel') && text.includes(lang === 'nl' ? ';1000;' : ',1000,'), 'the CSV');
    await a.axe(); await a.noOverflow(); await f.scrollIntoViewIfNeeded(); await a.page.screenshot({ path: path.join(out, `purchase-${lang}-${size.width}.png`) });
    await a.results('cutting'); await a.page.locator('[data-add-stock]').click(); await a.idle(); equal(await a.page.locator('.stock tbody tr').count(), 1, 'a row of boards');
    await a.page.locator('[data-stock="s1.length"]').fill('5400'); await a.page.locator('[data-stock="s1.length"]').press('Tab'); await a.idle();
    ok(await a.page.locator('.board[data-stock]').count() === 1, 'the own board in the cutting plan'); await a.axe(); await a.noOverflow();
    ok(await a.page.locator('.stock').evaluate((x) => x.scrollWidth <= x.parentElement.clientWidth + 1), 'the boards are wider than the screen');
    await a.page.locator('.stock').scrollIntoViewIfNeeded(); await a.page.screenshot({ path: path.join(out, `stock-${lang}-${size.width}.png`) });
    await a.page.reload(); await a.idle(); await a.results('shopping'); equal(await a.page.locator('[data-price="gypsum_13"]').inputValue(), '1000', 'after a reload');
  }, { lang, size }]))),
  ...['en', 'nl'].flatMap((lang) => [DESKTOP, PHONE].map((size) => /** @type {any} */ ([`climate impact, ${lang}, ${size.width} px: under the energy and in the comparison`, async (a) => {
    await a.results('energy');
    const box = a.page.locator('.carbon'), kg = (s) => Number((/^\D*([\d\s]+)/.exec(s ?? '')?.[1] ?? '').replace(/\s/g, ''));
    const total = kg(await box.locator('dd strong').textContent());
    ok(total > 5000 && total < 50000, `total ${total}`); ok(await box.locator('summary').count() >= 3, 'what is missing and the sources');
    for (const s of await box.locator('summary').all()) await s.click();
    await a.axe(); await a.noOverflow(); await box.scrollIntoViewIfNeeded(); await box.screenshot({ path: path.join(out, `carbon-${lang}-${size.width}.png`) });
    await a.page.locator('[data-tab=compare]').click();
    const row = a.page.locator('.compare tr').filter({ hasText: a.t('Climate impact of the materials (CO₂e)') });
    await row.waitFor(); equal(kg(await row.locator('td').first().textContent()), total, 'the comparison'); await a.noOverflow();
    await a.page.screenshot({ path: path.join(out, `carbon-compare-${lang}-${size.width}.png`) });
  }, { lang, size }]))),
  ...['en', 'nl'].flatMap((lang) => [DESKTOP, PHONE].map((size) => /** @type {any} */ ([`budget, ${lang}, ${size.width} px: amounts, own posts, kept after a reload`, async (a) => {
    await a.results('budget');
    const total = async () => Number((await a.page.locator('.budget-total strong').textContent() ?? '').replace(/\D/g, '')), was = await total();
    const fill = async (key, v) => { const f = a.page.locator(`[data-b="${key}"]`); await f.fill(String(v)); await f.press('Tab'); };
    await fill('kitchen.amount', 100000); equal(await total(), was + 100000, 'with a kitchen');
    ok(await a.page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.dataset.b === 'kitchen.off'), 'the focus is lost after Tab');
    await fill('labour.hours', 100); equal(await total(), was + 170700, 'with 100 hours');
    await a.page.locator('#budget-add').click(); await fill('own.p1.name', 'Bastu'); await fill('own.p1.amount', 50000); equal(await total(), was + 220700, 'with an own post');
    ok(await a.page.locator('.budget').evaluate((x) => x.scrollWidth <= x.parentElement.clientWidth + 1), 'the table is wider than the screen');
    await a.axe(); await a.noOverflow(); await a.page.screenshot({ path: path.join(out, `budget-${lang}-${size.width}.png`) });
    await a.page.reload(); await a.idle(); await a.results('budget'); equal(await total(), was + 220700, 'after a reload');
  }, { lang, size }]))),
  ...[['en', PHONE], ['nl', PHONE], ['sv', PHONE], ['nl', DESKTOP]].map(([lang, size]) => /** @type {any} */ ([`building site, ${lang}, ${size.width} px: ticked, kept after a reload, and what the design changed is said`, async (a) => {
    const S = a.page.locator('#tab-site'), saved = async () => (await a.project()).progress, tr = (k, v = {}) => Object.entries(v).reduce((x, [n, y]) => x.replace(`{${n}}`, String(y)), a.t(k));
    const open = async (id) => { const d = S.locator(`details[data-fold="${id}"]`); if (!(await d.evaluate((x) => /** @type {any} */ (x).open))) { await d.locator('summary').first().click(); await d.locator('li').first().waitFor(); } return d; };
    const phone = size === PHONE;
    if (phone) await a.menu('#menu [data-tab-of=site]'); else await a.results('site');
    // a step: with the date of today, and another one
    await a.page.evaluate(() => { /** @type {any} */ (window).runs = 0; new MutationObserver(() => { if (document.body.dataset.busy) /** @type {any} */ (window).runs++; }).observe(document.body, { attributes: true, attributeFilter: ['data-busy'] }); });
    const step = (await open('steps')).locator('li').first(); await step.locator('label').click();
    ok(await step.locator('input[type=checkbox]').isChecked(), 'the step is not ticked');
    await step.locator('[data-act=when]').click(); await step.locator('[data-act=date]').fill('2026-05-03'); await step.locator('[data-act=date]').blur();
    equal(await step.locator('[data-act=when]').textContent(), { en: '3 May 2026', nl: '3 mei 2026', sv: '3 maj 2026' }[lang], 'the date');
    // goods: one line with a note, then the stage at once and Undo's message
    const frame = await open('stage:frame'), line = frame.locator('li').first(); await line.locator('[data-act=ordered]').click();
    await line.locator('[data-act=note]').click(); await line.locator('[data-act=note-text]').fill('Byggmax 4711'); await line.locator('[data-act=delivered]').click();
    equal(await line.locator('[data-act=delivered]').getAttribute('aria-pressed'), 'true', 'a tap that ends the typing of the note is lost');
    await frame.locator('[data-act=stage-ordered]').click(); ok(await a.page.locator('#toast').getByRole('button').waitFor({ timeout: 2000 }).then(() => true, () => false), 'no Undo after a whole stage'); // it slides in
    // timber: typed, and one more
    const saw = S.locator('details[data-fold^="saw:"]').first(); await saw.locator('summary').click(); const piece = saw.locator('li').first(); await piece.locator('[data-act=sawn]').fill('1'); await piece.locator('[data-act=more]').click();
    equal(await piece.locator('[data-act=sawn]').inputValue(), '2', 'sawn: 1 typed and one more');
    await (await open('walls')).locator('li').filter({ hasText: /i1/ }).locator('label').click();
    equal(await a.page.evaluate(() => /** @type {any} */ (window).runs), 0, 'runs of the pipeline for the ticks');
    const small = await S.evaluate((x) => [...x.querySelectorAll('button, summary, label, input:not([type=checkbox])')].filter((b) => { const r = b.getBoundingClientRect(); return r.height && (r.height < 43.5 || r.width < 43.5); }).map((b) => `${b.outerHTML.slice(0, 90)} ${Math.round(b.getBoundingClientRect().width)} × ${Math.round(b.getBoundingClientRect().height)}`));
    ok(!small.length, `smaller than 44 px: ${small.slice(0, 3).join(' | ')}`);
    const fits = async () => { await a.noOverflow(); ok(await S.evaluate((x) => x.scrollWidth <= x.clientWidth + 1), 'the tab is wider than the screen'); };
    await fits(); await a.axe(); const shot = (n) => a.page.screenshot({ path: path.join(out, `site-${lang}-${size.width}-${n}.png`), fullPage: phone }); await shot('ticked');
    const before = JSON.stringify(await saved());
    await a.page.reload(); await a.idle(); await a.results('site'); equal(JSON.stringify(await saved()), before, 'after a reload');
    ok(await (await open('steps')).locator('li').first().locator('input').isChecked(), 'the step after a reload'); equal(await (await open('stage:frame')).locator('li').first().locator('[data-act=note-text]').inputValue(), 'Byggmax 4711', 'the note');
    const rows = S.locator('details[data-fold="stage:frame"] li'), all = await rows.count(); await S.locator('label.only').click(); equal(await rows.count(), all - 1, 'lines that are still open'); await S.locator('label.only').click();
    // another design: one interior wall less
    if (phone) await a.page.locator('.parts [data-part=views]').click(); else await a.page.evaluate(() => window.scrollTo(0, 0));
    await a.pick('wall', 'i1'); await a.page.locator('.ed-bar [data-act=delete]').click(); await a.idle();
    ok(!(await a.project()).building.walls.some((w) => w.id === 'i1'), 'the wall is still there');
    await a.results('site'); equal(JSON.stringify(await saved()), before, 'the change of the design touched what was ticked');
    const lost = S.locator('.lost li'); ok(await lost.filter({ hasText: /i1/ }).count() === 1, 'the wall that is gone is not said');
    const changed = (await open('stage:frame')).locator('li', { has: a.page.locator('.msg') }).first(), text = await changed.locator('.msg span').textContent() ?? '', [was, need] = (text.match(/\d+/g) ?? []).map(Number);
    ok(was !== need && [tr('Changed since you ticked it: {a} ordered, now {b} needed.', { a: was, b: need }), tr('Changed since you ticked it: {a} delivered, now {b} needed.', { a: was, b: need })].includes(text), `what changed: ${text}`);
    await fits(); await a.axe(); await shot('changed');
    const n = await S.locator('.msg [data-act=accept]').count(); await changed.locator('[data-act=accept]').click(); equal(await S.locator('.msg [data-act=accept]').count(), n - 1, 'changes left after one was seen');
    const m = await lost.count(); await lost.first().locator('[data-act=drop]').click(); equal(await lost.count(), m - 1, 'left after one was taken off');
    await a.page.locator('#undo').click(); await a.idle(); equal(await lost.count(), m, 'after Undo');
  }, { template: 'house', lang, size }])),
  ['building site: a tick leaves the solutions of the checks, and a building that could not be calculated cannot be ticked', async (a) => {
    await a.page.locator('input[data-storeys][value=two]').check({ force: true }); await a.idle(); await a.solved();
    const solve = a.page.locator('.msg.error button.solve'), n = await solve.count(), step = a.page.locator('#tab-site details[data-fold=steps] li label'); ok(n > 0, 'no solution to begin with');
    await a.results('site'); await step.first().click(); await a.results('checks'); await solve.first().waitFor({ timeout: 90000 }); await a.solved(); equal(await solve.count(), n, 'solutions after a tick');
    await a.results('site'); const before = JSON.stringify((await a.project()).progress);
    await a.page.evaluate(() => { /** @type {any} */ (window).was = Object.freeze; Object.freeze = () => { throw new Error('a run that fails'); }; }); await a.page.locator('#undo').click(); await a.idle();
    equal(await a.page.locator('#tab-site :is(button, input)').count(), 0, 'to tick after a failed run'); ok(/There is no list/.test(await a.page.locator('#tab-site').textContent() ?? ''), 'the failed run is not said'); ok(before !== JSON.stringify((await a.project()).progress), 'Undo');
    await a.page.evaluate(() => { Object.freeze = /** @type {any} */ (window).was; }); await a.page.locator('#redo').click(); await a.idle(); ok(await step.first().isVisible(), 'the list does not come back'); equal(JSON.stringify((await a.project()).progress), before, 'the ticks after Redo');
    ok(a.errors.length && a.errors.every((x) => /a run that fails/.test(x)), `console: ${a.errors.join('; ')}`); a.errors.length = 0;
  }, { template: 'house&worker=0' }],   // on the page: a run there can be made to fail
  ['a window dragged from the tools onto a wall; the bar at it centres, copies and deletes; Undo in the message', async (a) => {
    const n = async () => (await a.project()).building.openings.length, was = await n(), wall = await a.at('opening', 'w1');
    const b = await a.page.locator('.ed-tools [data-mode=window]').boundingBox();
    await a.drag([b.x + 20, b.y + 10], [wall[0] + 75 - b.x - 20, wall[1] - b.y - 10]); await a.idle();
    equal(await n(), was + 1, 'the window from the tools');
    const bar = a.page.locator('.ed-bar'); ok(await bar.isVisible(), 'no bar at the window');
    await bar.locator('[data-act=delete]').click(); await a.idle(); equal(await n(), was, 'deleted');
    ok(!(await bar.isVisible()), 'the bar stays without a selection');
    await a.page.locator('#toast button').click(); await a.idle(); equal(await n(), was + 1, 'Undo in the message');
  }, { template: 'house' }],
  ['the checks: a verdict, strength folded per kind, unfolded stays so after a change; paint and ground in 3D', async (a) => {
    const fold = a.page.locator('#tab-checks details[data-fold]').first(); ok(!(await fold.evaluate((x) => /** @type {any} */ (x).open)), 'open at the start');
    ok(await a.page.locator('#tab-checks .use').first().isVisible(), 'no utilisation bar');
    await fold.locator('summary').click(); await a.pick('opening', 'w1'); await a.fill('Width', 900);
    ok(await a.page.locator('#tab-checks details[data-fold]').first().evaluate((x) => /** @type {any} */ (x).open), 'folded again after a change');
    await a.page.locator('.layers summary').click(); await a.page.locator('#facade').selectOption({ index: 1 }); await a.page.locator('[data-layer=ground]').uncheck();
    await a.page.locator('#view3d').screenshot({ path: path.join(out, 'panel-paint.png') });
  }, { template: 'house' }],
  ['the IFC file: the user hears of open errors, keeps the name of the project, and gets no file of nothing', async (a) => {
    const said = []; a.page.on('dialog', (d) => said.push(d.message()));
    const export_ = async () => { await a.page.getByRole('button', { name: 'Print and export' }).click(); await a.page.locator('#export-ifc').click(); };
    const set = async (change) => { const p = await a.project(); change(p); await a.page.setInputFiles('#open', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) }); await a.page.waitForFunction((n) => JSON.parse(localStorage.getItem('tfc-project') ?? '{}').name === n, p.name); await a.idle(); };
    await set((p) => { p.name = 'My house (2)'; Object.assign(p.building.roof, { structure: 'site_truss', trussSupport: 'interior' }); });
    const [dl] = await Promise.all([a.page.waitForEvent('download'), export_()]);
    equal(dl.suggestedFilename(), 'My house (2).ifc', 'the file name');
    const n = Number(/Open errors in the checks of the app: (\d+)/.exec(fs.readFileSync(await dl.path(), 'utf8'))?.[1]);
    ok(n > 0 && said.length === 1 && said[0].includes(String(n)), `${n} errors in the file, said: ${said}`);
    await set((p) => { p.name = 'Nothing'; Object.assign(p.building, { walls: [], openings: [], rooms: [] }); });
    let files = 0; a.page.on('download', () => files++);
    await export_(); await a.page.waitForTimeout(500);
    ok(!files && said.length === 2 && said[1].startsWith('There is nothing to export'), `${files} files of nothing, said: ${said[1]}`);
  }, { template: 'house' }],
  ['the shed has the same plan', async (a) => {
    await a.pick('opening', 'w1'); equal(await a.title(), 'Window, Front facade', 'name');
    await a.fill('Distance to the left corner', 400); equal(opening(await a.project(), 'w1').centre, -1050, 'centre');
    await a.button('Duplicate').click(); await a.idle(); equal((await a.project()).building.openings.length, 4, 'openings');
    ok(!(await a.page.getByRole('button', { name: 'Interior wall' }).isVisible()), 'a shed offers inner walls');
  }, { template: 'shed' }],
  ['walk, desktop: the keys after a room is chosen, a key held under Cmd, another building, Esc from the form', async (a) => {
    const { page } = a, box = page.locator('#walk'), list = box.locator('select'), room = () => box.getAttribute('data-room'), at = () => box.getAttribute('data-at');
    const focus = () => page.evaluate(() => document.activeElement?.className), walks = async (k) => { const p = await at(); await page.keyboard.down(k); for (let i = 0; i < 40 && (await at()) === p; i++) await page.waitForTimeout(100); await page.keyboard.up(k); return (await at()) !== p; };
    await page.locator('[data-view="3d"]').click(); await page.locator('#walk-in').click({ timeout: 40000 }); await box.waitFor();
    // with a pointer: the keys walk at once
    await list.focus(); await list.dispatchEvent('pointerdown'); await list.selectOption('0:r5');
    equal(await room(), '0:r5', 'the room'); equal(await focus(), 'walk-stage', 'the focus after a choice'); ok(await walks('KeyW'), 'W does not walk after choosing a room');
    // with the keys in the closed list: nothing happens until Enter
    await list.focus(); const from = await room(), stood = await at(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    if ((await list.inputValue()) !== from) { equal(await at(), stood, 'moved before Enter'); const to = await list.inputValue(); await page.keyboard.press('Enter'); equal(await room(), to, 'the room after Enter'); equal(await focus(), 'walk-stage', 'the focus after Enter'); }
    else throw new Error('the closed list does not follow the arrow keys here: this test needs another way');
    ok(await walks('ArrowUp') || await walks('ArrowDown'), 'the arrow keys do not walk after Enter');
    // a Mac sends no keyup for a key let go under Cmd
    await list.dispatchEvent('pointerdown'); await list.selectOption('start'); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(400); await page.keyboard.down('Meta'); await page.waitForTimeout(500);
    const yaw = await box.getAttribute('data-yaw'); await page.waitForTimeout(500); equal(await box.getAttribute('data-yaw'), yaw, 'still turns under Cmd'); await page.keyboard.up('Meta'); await page.keyboard.up('ArrowLeft');
    // another building during the walk: the button is named after it
    const kind = page.locator('#form select').filter({ has: page.locator('option[value=garage]') }).first(); await kind.selectOption('garage'); await page.waitForTimeout(600); await a.idle(); ok(await box.isVisible(), 'the walk ends with another building');
    // Esc first closes what is open over it, and stops a line being drawn
    const menu = page.locator('[popovertarget]').first(), id = await menu.getAttribute('popovertarget'), open = () => page.evaluate((x) => document.getElementById(x)?.matches(':popover-open'), id);
    await menu.click(); ok(await open(), 'no menu'); await page.keyboard.press('Escape'); ok(!(await open()), 'Esc does not close the menu'); ok(await box.isVisible(), 'Esc closes the walk instead of the menu');
    await page.locator('[data-view=both]').click(); await page.locator('.ed-tools [data-mode]:not([data-mode=select])').first().click(); await page.keyboard.press('Escape'); ok(await box.isVisible(), 'Esc stops a tool of the plan and the walk'); equal(await page.locator('.ed-tools [data-mode=select]').getAttribute('aria-pressed'), 'true', 'the tool');
    const field = page.locator('#form input[type=number], #form input[type=text]').first(); await field.focus(); await page.keyboard.press('Escape'); ok(!(await box.isVisible()), 'Esc in the form does not leave the walk');
    equal(await page.locator('#walk-in').textContent(), 'Walk through the building', 'the button');
  }, { template: 'house' }],
  ['walk, phone: nothing behind it can be reached, the page is where it was, and fingers fit the buttons', async (a) => {
    const { page } = a, box = page.locator('#walk');
    await page.locator('[data-view=both]').click(); await page.locator('#walk-in').waitFor(); await page.evaluate(() => window.scrollTo(0, 200)); const y = await page.evaluate(() => window.scrollY); ok(y > 50, 'the page does not scroll');
    await page.locator('#walk-in').evaluate((b) => /** @type {HTMLElement} */ (b).click()); await box.waitFor({ timeout: 40000 });
    // the message with Undo lies over the walk: it works, and stays clear of the pad
    ok(await page.evaluate(() => { const e = /** @type {any} */ (document.getElementById('toast')); return !e.inert && !e.closest('[inert]'); }), 'the message over the walk cannot be used');
    const bottom = await page.evaluate(() => parseFloat(getComputedStyle(/** @type {HTMLElement} */ (document.getElementById('toast'))).bottom)), pad = await box.locator('.walk-pad').boundingBox(); ok(pad && PHONE.height - bottom <= pad.y, `the message lies over the pad: ${bottom}`);
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); ok(await page.evaluate(() => { const e = document.activeElement; return !e || e === document.body || !!e.closest('#walk'); }), `Tab ${i + 1} goes behind the walk: ${await page.evaluate(() => document.activeElement?.textContent?.slice(0, 40))}`); }
    for (const x of await box.locator('.walk-out, select, summary').all()) { const r = await x.boundingBox(); ok(r && r.height >= 44 && r.width >= 44, `a target of ${r?.width} × ${r?.height}`); }
    await box.locator('.walk-more summary').click(); equal(await box.locator('output').textContent(), '1,60 m', 'eye height');
    await box.locator('.walk-out').click(); ok(!(await box.isVisible()), 'the walk goes on'); await page.waitForTimeout(300);
    equal(await page.evaluate(() => window.scrollY), y, 'the place on the page'); equal(await page.evaluate(() => document.querySelectorAll('header[inert], main > [inert], nav[inert], footer[inert]').length), 0, 'still inert');
  }, { template: 'house', size: PHONE, lang: 'nl' }],
  ...[['desktop', DESKTOP, 'en'], ['phone', PHONE, 'nl']].map(([name, size, lang]) => /** @type {any} */ ([`walk through the house, ${name}: a wall stops, a room is chosen, the design changes, and the view is as it was`, async (a) => {
    const { page } = a, box = page.locator('#walk'), view = page.locator('#view3d');
    const at = async () => String(await box.getAttribute('data-at')).split(' ').map(Number), far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    // a key held until something is so: how fast the picture comes differs per machine
    const hold = async (k, done) => { await page.keyboard.down(k); for (let i = 0; i < 60 && !(await done()); i++) await page.waitForTimeout(250); await page.keyboard.up(k); await page.waitForTimeout(300); };
    const stopped = () => { let last = [1e9, 0], n = 0; return async () => { const p = await at(); n = far(p, last) < 1 ? n + 1 : 0; last = p; return n >= 5; }; };
    const settled = async () => { await page.evaluate(() => /** @type {any} */ (document.activeElement)?.blur()); await page.mouse.move(2, 2); await page.waitForTimeout(700); return view.screenshot(); };   // (without the ring round a focused button)
    await page.locator('[data-view="3d"]').click();
    await page.locator('.layers summary').click(); await page.locator('[data-layer=cladding]').uncheck(); await page.locator('.layers summary').click();
    const before = await settled(), parts = await page.locator('#status').textContent();
    await page.locator('#walk-in').click({ timeout: 40000 }); await box.waitFor();   // (the first picture without a graphics card takes a while)
    ok(await page.evaluate(() => document.activeElement?.className === 'walk-stage'), 'the keys do not reach the walk');
    ok(!(await page.locator('.layers').isVisible()), 'the layers stand over the walk');
    const start = await at(); await a.noOverflow(); await a.axe();
    if (size === PHONE) equal(Math.round((await box.boundingBox())?.height ?? 0), PHONE.height, 'the walk fills the phone');
    await page.screenshot({ path: path.join(out, `panel-walk-${name}.png`) });
    // in at the door, and on until a wall stops
    await hold('ArrowUp', async () => (await box.getAttribute('data-room')) !== ''); ok(far(await at(), start) > 500 && (await box.getAttribute('data-room')) !== '', `did not walk in: ${start} to ${await at()}`);
    await box.locator('select').selectOption('0:r3'); equal(await box.getAttribute('data-room'), '0:r3', 'the room');
    const free = await at(); await hold('KeyW', stopped()); const wall = await at(); ok(far(wall, free) > 100, 'did not walk to the wall');
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW'); await page.waitForTimeout(300);
    ok(far(await at(), wall) < 100, `through the wall: ${wall} to ${await at()}`);   // (free it is 2.5 m; along the wall one may still slide a little)
    equal(await box.getAttribute('data-room'), '0:r3', 'the room after walking into the wall');
    // looking and walking with two pointers at once
    await box.locator('select').selectOption('0:r4');
    const pad = await box.locator('.walk-pad').boundingBox(), stage = await box.locator('.walk-stage').boundingBox(), yaw = await box.getAttribute('data-yaw'), from = await at();
    if (!pad || !stage) throw new Error('no pad');
    const cdp = await page.context().newCDPSession(page), one = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2, id: 1 }, two = { x: stage.x + stage.width * 0.7, y: stage.y + stage.height * 0.5, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [one, two] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...one, y: one.y - 6 * i }, { ...two, x: two.x + 8 * i }] }); await page.waitForTimeout(80); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150);
    const to = await at(); ok(far(to, from) > 50, `the pad does not walk: ${from} to ${to}`);
    ok((await box.getAttribute('data-yaw')) !== yaw, 'dragging does not turn');
    await page.waitForTimeout(400); equal(String(await at()), String(to), 'goes on after the thumb is lifted');
    // upstairs, without furniture
    await box.locator('select').selectOption('1:r24'); ok((await at())[2] > 2000, 'not on the upper storey');
    await box.locator('.walk-more summary').click(); await box.locator('[type=checkbox]').uncheck(); equal(await box.getAttribute('data-furniture'), '0', 'furniture');
    const more = await box.locator('.walk-more > div').boundingBox(); ok(more && more.x >= 0 && more.x + more.width <= size.width, `the settings fall off the screen: ${JSON.stringify(more)}`);
    await a.noOverflow(); await a.axe(); await page.screenshot({ path: path.join(out, `panel-walk-${name}-up.png`) });
    // the design changes under the walker (on a phone the walk covers the page)
    if (size === DESKTOP) {
      await box.locator('.walk-more summary').click();
      const steepness = page.locator('#form [data-path="building.roof.pitch"]').first(), old = await steepness.inputValue();
      await steepness.evaluate((el) => { const i = /** @type {HTMLInputElement} */ (el); i.value = '42'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(600); await a.idle();
      equal((await a.project()).building.roof.pitch, 42, 'the pitch'); ok(await box.isVisible() && (await at())[2] > 2000, 'the walk ends with a change');
      await page.locator('#undo').click(); await page.waitForTimeout(600); await a.idle(); equal((await a.project()).building.roof.pitch, Number(old), 'undone');
      ok(await box.isVisible(), 'the walk ends with undo'); await box.locator('.walk-stage').focus();
    }
    if (size === PHONE) await box.locator('.walk-out').click(); else await page.keyboard.press('Escape');
    ok(!(await box.isVisible()), 'the walk goes on');
    ok(await page.evaluate(() => document.activeElement?.id === 'walk-in'), 'the focus is not back on the button');
    ok(!(await page.locator('[data-layer=cladding]').isChecked()), 'the layer'); equal(await page.locator('#status').textContent(), parts, 'the design');
    ok(before.equals(await settled()), 'the 3D view is not as it was');
  }, { template: 'storeyhalftie', size, lang }])),
  ...['en', 'sv', 'nl'].flatMap((lang) => [['desktop', DESKTOP], ['phone', PHONE]].map(([name, size]) => /** @type {any} */ ([`${lang}, ${name}: no overflow, accessible, the object panel works`, async (a) => {
    await a.noOverflow(); await a.axe();
    await a.pick('opening', 'd1');
    ok(await a.button('Delete').isVisible(), 'no panel'); await a.noOverflow(); await a.axe();
    if (size === PHONE) {
      const [, y] = await a.page.evaluate(() => { const r = document.querySelector('.ed-svg polygon[data-id="d1"]')?.getBoundingClientRect(); return [0, r?.bottom ?? 0]; }), sheet = await a.page.locator('#form').boundingBox();
      ok(sheet && y <= sheet.y, `the panel covers the selected door (${Math.round(y)} > ${Math.round(sheet?.y ?? 0)})`);
    }
    await a.page.screenshot({ path: path.join(out, `panel-${lang}-${name}.png`) });
    for (const tab of await a.page.getByRole('tab').all()) if (await tab.isVisible()) await tab.click({ force: true }).catch(() => {});
    await a.noOverflow();
  }, { template: 'storeyhalftie', size, lang }]))),
];

const words = process.argv.slice(2), at = words.indexOf('--shard'), [part, parts] = at < 0 ? [1, 1] : words.splice(at, 2)[1].split('/').map(Number);
if (!(part >= 1 && part <= parts)) throw new Error('--shard k/n, with k from 1 to n');
const only = words[0], list = TESTS.filter(([n]) => !only || n.includes(only)).filter((_, i) => i % parts === part - 1), browser = await chromium.launch(), failed = [];
async function runTest([name, test, o = {}]) {
  const context = await browser.newContext({ viewport: o.size ?? DESKTOP, acceptDownloads: true }), page = await context.newPage(), a = new App(page, o.lang ?? 'en'), errors = a.errors;
  page.setDefaultTimeout(10000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);   // else the share link asks with a prompt
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack)));
  page.on('dialog', (d) => d.accept().catch(() => {}));   // the page may have moved on (the prompt with the share link)
  try {
    if (o.drive) a.drive = await google(context);
    await a.open(o.template ?? 'storeyhalftie'); await test(a);
    ok(!errors.length, `console: ${errors.join('; ')}`);
    console.log(`ok   ${name}`);
  } catch (e) {
    failed.push(name); console.log(`FAIL ${name}\n     ${/** @type {Error} */ (e).message.slice(0, 600)}${errors.length ? `\n     console: ${errors.join('; ').slice(0, 400)}` : ''}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=ui:panel::${name}: ${/** @type {Error} */ (e).message.slice(0, 300).replace(/\s+/g, ' ')}`);   // on the page of the run
    await page.screenshot({ path: path.join(out, `fail-${failed.length}.png`) }).catch(() => {});
  } finally { await context.close(); }
}
const queue = [...list];
await Promise.all(Array.from({ length: Number(process.env.UI_WORKERS) || 4 }, async () => { for (let x = queue.shift(); x; x = queue.shift()) await runTest(x); }));
await browser.close(); server.close();
console.log(`ui:panel: ${list.length - failed.length} of ${list.length} ok`);
process.exit(failed.length ? 1 : 0);
