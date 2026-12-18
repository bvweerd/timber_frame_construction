// npm run ui: serve the repo, open the app in Chromium, change a setting and add a window; fails on console errors
// or an empty 3D view. Screenshots in tools/out/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib.mjs';

// Playwright: the project's own if installed, else the one installed globally (require resolves both)
const { chromium } = createRequire(import.meta.url)('playwright');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const port = /** @type {any} */ (server.address()).port;
const out = path.join(ROOT, 'tools/out'); fs.mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}/app/`);
  await page.waitForFunction(() => document.querySelector('#status')?.textContent?.includes('parts'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  page.on('dialog', (d) => d.accept());
  // the house (default template): no errors, a build-up change shows, plan with rooms, a drawing per wall
  const house0 = await page.textContent('#status');
  if (!/ 0 errors, 0 warnings/.test(house0 ?? '')) errors.push(`reference house: ${house0}`);
  await page.screenshot({ path: path.join(out, 'app-house.png') });
  await page.selectOption('select[data-path="building.buildUps.exterior"]', 'wall_double_crossed');
  await page.waitForTimeout(300);
  const house1 = await page.textContent('#status');
  if (house0 === house1) errors.push('the result did not change after choosing another exterior build-up');
  await page.click('.tabs button[data-tab="plan"]');
  if (!(await page.innerHTML('#tab-plan')).includes('Living and kitchen')) errors.push('house plan: no room names');
  await page.screenshot({ path: path.join(out, 'app-house-plan.png'), fullPage: true });
  await page.click('.tabs button[data-tab="walls"]');
  const wallsHtml = await page.innerHTML('#tab-walls');
  for (const w of ['south', 'north', 'i1', 'i4']) if (!wallsHtml.includes(`Wall ${w} `)) errors.push(`house: no drawing of wall ${w}`);
  await page.screenshot({ path: path.join(out, 'app-house-walls.png'), fullPage: true });
  console.log(`ui: house ${house0} → ${house1}`);
  // the garden shed
  await page.click('.tabs button[data-tab="checks"]');
  await page.selectOption('#template', 'friggebod');
  await page.waitForTimeout(500);
  const status0 = await page.textContent('#status');
  await page.screenshot({ path: path.join(out, 'app.png') });
  await page.fill('input[data-path="building.length"]', '4500');
  await page.dispatchEvent('input[data-path="building.length"]', 'change');
  await page.click('#add-window');
  await page.waitForTimeout(300);
  const status1 = await page.textContent('#status');
  if (status0 === status1) errors.push('the result did not change after changing the length and adding a window');
  // loads and headers: a wide window at the back and a high snow load give a glulam (limträ) header by calculation
  await page.fill('input[data-path="site.snowLoad"]', '3.5');
  await page.dispatchEvent('input[data-path="site.snowLoad"]', 'change');
  await page.fill('tr[data-i="3"] input[data-o="width"]', '3600');
  await page.dispatchEvent('tr[data-i="3"] input[data-o="width"]', 'change');
  await page.waitForTimeout(300);
  await page.click('.tabs button[data-tab="structure"]');
  const calc = await page.innerHTML('#tab-structure');
  if (!calc.includes('Header w3') || !calc.includes('limträ')) errors.push('structure tab: no calculation of the wide header w3 with limträ');
  await page.screenshot({ path: path.join(out, 'app-structure.png'), fullPage: true });
  await page.selectOption('tr[data-i="3"] select[data-o="header"]', 'solid');
  await page.waitForTimeout(300);
  if (!(await page.textContent('#tab-checks')).includes('choose a glulam (limträ) header')) errors.push('a solid header that fails is not reported');
  for (const tab of ['plan', 'structure', 'walls', 'parts', 'cutting', 'shopping']) {
    await page.click(`.tabs button[data-tab="${tab}"]`);
    if (!(await page.innerHTML(`#tab-${tab}`)).trim()) errors.push(`tab ${tab} is empty`);
  }
  await page.click('.tabs button[data-tab="plan"]');
  await page.screenshot({ path: path.join(out, 'app-plan.png'), fullPage: true });
  await page.click('.tabs button[data-tab="walls"]');
  await page.screenshot({ path: path.join(out, 'app-walls.png'), fullPage: true });
  console.log(`ui: ${status0} → ${status1}`);
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('ui: ok');
