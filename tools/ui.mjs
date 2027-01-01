// npm run ui: serve the repo, open the app in Chromium, change a setting and add a window; fails on console errors
// or an empty 3D view. Screenshots in tools/out/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, rules, project } from './lib.mjs';
import { toFloor } from '../app/js/import/electrical.js';
import { pointInPoly } from '../app/js/import/geom2d.js';

/** A floor plan as a 24-bit BMP (white paper, black walls with gaps for the openings): the image to import. */
function planBmp(floor, s = 50) {
  const xs = floor.walls.flatMap((w) => [w.a.x, w.b.x]), ys = floor.walls.flatMap((w) => [w.a.y, w.b.y]);
  const x0 = Math.min(...xs) - 1.5, y0 = Math.min(...ys) - 1.5, W = Math.ceil((Math.max(...xs) + 1.5 - x0) * s), H = Math.ceil((Math.max(...ys) + 1.5 - y0) * s);
  const g = new Uint8Array(W * H).fill(255);
  const rect = (ax, ay, bx, by, v) => {
    for (let y = Math.max(0, Math.round((Math.min(ay, by) - y0) * s)); y < Math.min(H, Math.round((Math.max(ay, by) - y0) * s)); y++) {
      for (let x = Math.max(0, Math.round((Math.min(ax, bx) - x0) * s)); x < Math.min(W, Math.round((Math.max(ax, bx) - x0) * s)); x++) g[y * W + x] = v;
    }
  };
  for (const w of floor.walls) { const h = w.thickness / 2; rect(Math.min(w.a.x, w.b.x) - h, Math.min(w.a.y, w.b.y) - h, Math.max(w.a.x, w.b.x) + h, Math.max(w.a.y, w.b.y) + h, 0); }
  for (const o of floor.openings) {
    const w = floor.walls.find((q) => q.id === o.wallId), L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const cx = w.a.x + ux * o.t, cy = w.a.y + uy * o.t, hw = o.width / 2, h = w.thickness / 2 + 0.02, hor = Math.abs(uy) < 0.5;
    if (hor) rect(cx - hw, cy - h, cx + hw, cy + h, 255); else rect(cx - h, cy - hw, cx + h, cy + hw, 255);
    if (o.kind === 'window') for (const f of [-0.5, 0, 0.5]) {
      if (hor) rect(cx - hw, cy + f * h - 0.5 / s, cx + hw, cy + f * h + 1.5 / s, 0); else rect(cx + f * h - 0.5 / s, cy - hw, cx + f * h + 1.5 / s, cy + hw, 0);
    }
  }
  const row = Math.ceil((W * 3) / 4) * 4, buf = Buffer.alloc(54 + row * H);
  buf.write('BM'); buf.writeUInt32LE(buf.length, 2); buf.writeUInt32LE(54, 10); buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(W, 18); buf.writeInt32LE(-H, 22); buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(row * H, 34);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[y * W + x], i = 54 + y * row + x * 3; buf[i] = v; buf[i + 1] = v; buf[i + 2] = v; }
  return buf;
}

/** The same plan as a PNG with the room names and an area under each, written by the browser: the image for OCR. */
async function planPng(page, floor, s = 50) {
  const xs = floor.walls.flatMap((w) => [w.a.x, w.b.x]), ys = floor.walls.flatMap((w) => [w.a.y, w.b.y]);
  const x0 = Math.min(...xs) - 1.5, y0 = Math.min(...ys) - 1.5;
  // as on a real plan: the name where the room is widest, clear of the walls, on two lines where it does not fit on one
  const names = floor.rooms.map((r) => {
    const q = r.poly, X = q.map((p) => p.x), Y = q.map((p) => p.y);
    const clear = (p) => Math.min(...q.map((a, i) => { const b = q[(i + 1) % q.length], dx = b.x - a.x, dy = b.y - a.y, f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy); }));
    let best = { x: 0, y: 0, d: -1 };
    for (let x = Math.min(...X) + 0.1; x < Math.max(...X); x += 0.1) for (let y = Math.min(...Y) + 0.1; y < Math.max(...Y); y += 0.1) if (pointInPoly({ x, y }, q)) { const d = clear({ x, y }); if (d > best.d + 1e-6) best = { x, y, d }; }
    return { text: r.name, x: (best.x - x0) * s, y: (best.y - y0) * s, w: 2 * best.d * s - 8 };
  });
  const png = await page.evaluate(async ({ b64, names }) => {
    const img = new Image(); img.src = `data:image/bmp;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); g.fillStyle = '#000'; g.textAlign = 'center';
    for (const n of names) { g.font = '17px sans-serif'; const lines = ['']; for (const w of n.text.split(' ')) { const l = lines.at(-1); if (l && g.measureText(`${l} ${w}`).width > n.w) lines.push(w); else lines[lines.length - 1] = l ? `${l} ${w}` : w; } lines.forEach((l, i) => g.fillText(l, n.x, n.y + i * 20)); g.font = '13px sans-serif'; g.fillText('12,5 m²', n.x, n.y + lines.length * 20); }
    return c.toDataURL('image/png').split(',')[1];
  }, { b64: planBmp(floor, s).toString('base64'), names });
  return Buffer.from(png, 'base64');
}

// Playwright: the project's own if installed, else the one installed globally (require resolves both)
const { chromium } = createRequire(import.meta.url)('playwright');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json', '.jpg': 'image/jpeg' };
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
  page.on('pageerror', (e) => errors.push(e.stack));
  // the app runs the pipeline in a worker and number fields wait 250 ms: after a pause, wait until it is done too
  const settle = async (ms = 0) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.body.dataset.busy, null, { timeout: 30000 }); };
  await page.goto(`http://localhost:${port}/app/`);
  await page.waitForFunction(() => document.querySelector('#status')?.textContent?.includes('parts'), null, { timeout: 30000 });
  await settle(500);
  // the settings with every group unfolded (they show when nothing is selected); a picture card is a radio button
  const settings = async () => {
    if (await page.$('[data-act="close"]')) await page.click('[data-act="close"]');
    await page.evaluate(() => { for (const d of document.querySelectorAll('#form details, .menu')) /** @type {HTMLDetailsElement} */ (d).open = true; });
    await page.waitForTimeout(50);
  };
  const choose = async (path, value) => { if (!(await page.$(`input[type="radio"][data-path="${path}"]`))) await settings(); await page.check(`input[type="radio"][data-path="${path}"][value="${value}"]`, { force: true }); };
  const pickObject = async (ref) => { await settings(); await page.click(`.group [data-pick="${ref}"]`); };
  await settings();
  page.on('dialog', (d) => d.accept());
  // the house (default template): no errors, a build-up change shows, plan with rooms, a drawing per wall
  const house0 = await page.textContent('#status');
  if (!/ 0 errors, 0 warnings/.test(house0 ?? '')) errors.push(`reference house: ${house0}`);
  await page.screenshot({ path: path.join(out, 'app-house.png') });
  await page.selectOption('select[data-path="building.buildUps.exterior"]', 'wall_double_crossed');
  await settle(300);
  const house1 = await page.textContent('#status');
  if (house0 === house1) errors.push('the result did not change after choosing another exterior build-up');
  // energy: the tab shows EP and Um; FTX with a ground source heat pump lowers EP, the exhaust air heat pump with FTX warns
  await page.click('.tabs button[data-tab="energy"]');
  const ep = async () => Number((await page.textContent('#tab-energy')).match(/EPpet\s*(\d+)/)?.[1]);
  const ep0 = await ep();
  if (!(ep0 > 0)) errors.push('energy tab: no primary energy number');
  await page.screenshot({ path: path.join(out, 'app-energy.png'), fullPage: true });
  await page.selectOption('select[data-path="site.ventilation"]', 'ftx');
  await settle(300);
  if (!(await page.textContent('#tab-checks')).includes('works on the exhaust air')) errors.push('energy: exhaust air heat pump with FTX gives no warning');
  await page.selectOption('select[data-path="site.heating"]', 'ground_source_heat_pump');
  await settle(300);
  const ep1 = await ep();
  if (!(ep1 < ep0)) errors.push(`energy: FTX + ground source heat pump does not lower EP (${ep0} → ${ep1})`);
  await page.selectOption('select[data-path="site.heating"]', 'exhaust_air_heat_pump');
  await page.selectOption('select[data-path="site.ventilation"]', 'exhaust');
  await settle(300);
  // the drawing set: the A3 sheets appear in their tab, the DXF downloads
  await page.click('.tabs button[data-tab="drawings"]');
  const nSheets = await page.$$eval('#tab-drawings svg.sheet', (x) => x.length);
  if (nSheets < 6) errors.push(`drawing set: ${nSheets} sheets`);
  await page.screenshot({ path: path.join(out, 'app-drawings.png') });
  // the permit set and its document: Swedish whatever the language, with what the user fills in under Building permit
  for (const [k, v] of [['site.property', 'Exempel 1:23'], ['site.builder', 'N.N.'], ['site.colours.facade', 'röd'], ['site.colours.roof', 'svart'], ['site.colours.trim', 'vit'], ['site.plot.width', '30'], ['site.plot.depth', '40'], ['site.floorLevel', '131.2'], ...['sw', 'se', 'ne', 'nw'].map((c) => [`site.plot.levels.${c}`, '131'])]) { await page.fill(`[data-path="${k}"]`, v); await page.dispatchEvent(`[data-path="${k}"]`, 'change'); }
  await settle(400);
  for (const [id, words] of [['permit-set', ['Bygglovshandling', 'Exempel 1:23', 'Planritning', 'Situationsplan', '30,00']], ['permit-doc', ['Förslag till kontrollplan', 'Byggnadsarea', 'Exempel 1:23']]]) {
    const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }), page.click(`#${id}`)]);
    await pop.waitForLoadState(); const text = await pop.content(); await pop.close();
    for (const w of words) if (!text.includes(w)) errors.push(`${id}: no "${w}"`);
  }
  await page.screenshot({ path: path.join(out, 'app-permit.png'), fullPage: true });
  const [dxf] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('#dxf')]);
  if (!fs.readFileSync(await dxf.path(), 'utf8').includes('POLYLINE')) errors.push('DXF: no polylines');
  const [ifc] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#ifc')]);
  if (!fs.readFileSync(await ifc.path(), 'utf8').includes('IFCBUILDINGSTOREY')) errors.push('IFC: no storeys');
  await page.click('.tabs button[data-tab="plan"]');
  if (!(await page.innerHTML('#tab-plan')).includes('Living room')) errors.push('house plan: no room names');
  await page.screenshot({ path: path.join(out, 'app-house-plan.png'), fullPage: true });
  await page.click('.tabs button[data-tab="walls"]');
  const wallsHtml = await page.innerHTML('#tab-walls');
  for (const w of ['south', 'north', 'i1', 'i4']) if (!wallsHtml.includes(`Wall ${w} `)) errors.push(`house: no drawing of wall ${w}`);
  // framing mode: remove a stud of the south wall, move another, add a noggin; the pins show as applied
  const stud = async (i) => { const r = await page.$$('svg.wall-drawing[data-wall="south"] rect[data-role="stud"]'); await r[i].scrollIntoViewIfNeeded(); await r[i].click(); await settle(150); };
  const n0 = await page.$$eval('svg.wall-drawing[data-wall="south"] rect[data-role="stud"]', (r) => r.length);
  await stud(2); await page.click('[data-frame="remove"]'); await settle(300);
  await stud(4); await page.fill('#frame-move', '-150'); await page.click('[data-frame="move"]'); await settle(300);
  await page.$eval('svg.wall-drawing[data-wall="south"]', (x) => x.scrollIntoView({ block: 'center' }));
  const box = await (await page.$('svg.wall-drawing[data-wall="south"]')).boundingBox();
  const first = await (await page.$$('svg.wall-drawing[data-wall="south"] rect[data-role="stud"]'))[0].boundingBox();
  await page.mouse.click(first.x + first.width + 25, box.y + box.height * 0.45); await settle(150);
  await page.click('[data-frame="noggin"]'); await settle(300);
  const n1 = await page.$$eval('svg.wall-drawing[data-wall="south"] rect[data-role="stud"]', (r) => r.length);
  const pinRows = await page.$$eval('table.pins tbody tr', (rows) => rows.map((r) => r.textContent));
  // one stud less; where the moved one stood under a truss a new one goes there (landings.js)
  if (![n0 - 1, n0].includes(n1) || pinRows.length !== 3 || !pinRows.every((r) => r.includes('applied'))) errors.push(`framing mode: studs ${n0} → ${n1}, pins ${JSON.stringify(pinRows)}`);
  if (!(await page.$('svg.wall-drawing[data-wall="south"] rect[data-role="noggin"]'))) errors.push('framing mode: no noggin drawn');
  await page.screenshot({ path: path.join(out, 'app-house-walls.png'), fullPage: true });
  const pinned = await page.textContent('#status');
  await page.click('#undo'); await page.click('#undo'); await page.click('#undo'); await settle(300);
  if ((await page.$$('table.pins tbody tr')).length) errors.push('framing mode: undo did not take the pins away');
  console.log(`ui: house ${house0} → ${house1}; pinned ${pinned}`);
  // draw a house from an empty plan in the editor: outline 10 x 8 m, one interior wall, a door and a window
  await page.selectOption('#template', 'blank');
  await settle(300);
  await page.evaluate(() => document.querySelector('.ed-svg').scrollIntoView({ block: 'end' }));
  const clickAt = async (x, y) => {
    const p = await page.evaluate(([x, y]) => { const svg = document.querySelector('.ed-svg'), q = svg.createSVGPoint(); q.x = x; q.y = -y; const r = q.matrixTransform(svg.getScreenCTM()); return [r.x, r.y]; }, [x, y]);
    await page.mouse.click(p[0], p[1]);
    await settle(150);
  };
  await page.click('[data-mode="exterior"]');
  for (const [x, y] of [[-5000, -4000], [5000, -4000], [5000, 4000], [-5000, 4000], [-5000, -4000]]) await clickAt(x, y);
  await page.click('[data-mode="interior"]');
  await clickAt(0, -4000); await clickAt(0, 4000);
  await page.click('[data-mode="door"]'); await clickAt(-2500, -4000);
  await page.click('[data-mode="window"]'); await clickAt(2500, 4000);
  const drawn = await page.textContent('#status');
  const nWalls = await page.$$eval('.ed-svg polygon[data-k="wall"]', (x) => x.length);
  if (!/ 0 errors/.test(drawn ?? '') || nWalls !== 5) errors.push(`drawn house: ${nWalls} walls, ${drawn}`);
  await page.screenshot({ path: path.join(out, 'app-editor.png') });
  await page.click('#undo'); await settle(300);
  if ((await page.textContent('#status')) === drawn) errors.push('undo did not change the result');
  // import a plan image of the reference house; the calibration asks for the outside width
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => (d.type() === 'confirm' && d.message().startsWith('Read the room names') ? d.dismiss() : d.accept(d.type() === 'prompt' && d.message().startsWith('Width') ? '12118' : undefined)));
  const bmp = path.join(out, 'plan-import.bmp');
  fs.writeFileSync(bmp, planBmp(toFloor(project.referenceHouse(), rules.buildUps)));
  await page.setInputFiles('#import', bmp);
  await page.waitForFunction(() => document.querySelector('#status')?.textContent?.includes('parts') && !document.body.dataset.busy, null, { timeout: 30000 });
  await settle(300);
  const imported = await page.textContent('#status');
  const ext = await page.evaluate(() => JSON.parse(localStorage.getItem('tfc-project') ?? '{}').building.walls.filter((w) => w.exterior).length);
  if (ext !== 4) errors.push(`imported plan: ${ext} exterior walls instead of 4 (${imported})`);
  await page.screenshot({ path: path.join(out, 'app-import.png') });
  console.log(`ui: drawn ${drawn}; imported ${imported}`);
  // the same plan with room names: OCR (Tesseract from the CDN) names the rooms; skipped without a network
  if (!process.env.NO_OCR) {
    page.removeAllListeners('dialog');
    page.on('dialog', (d) => d.accept(d.type() === 'prompt' && d.message().startsWith('Width') ? '12118' : undefined));
    const floor = toFloor(project.referenceHouse(), rules.buildUps), png = path.join(out, 'plan-import-names.png');
    fs.writeFileSync(png, await planPng(page, floor));
    await page.setInputFiles('#import', png);
    await page.waitForFunction(() => document.querySelector('#status')?.textContent?.includes('parts') && !document.body.dataset.busy, null, { timeout: 180000 });
    await page.click('.tabs button[data-tab="plan"]');
    const planHtml = await page.innerHTML('#tab-plan');
    const named = floor.rooms.filter((r) => planHtml.includes(`>${r.name}<`)).map((r) => r.name);
    if (named.length < floor.rooms.length) errors.push(`OCR of room names: ${named.length} of ${floor.rooms.length} rooms named (${named.join(', ')})`);
    await page.screenshot({ path: path.join(out, 'app-import-ocr.png'), fullPage: true });
    console.log(`ui: OCR named ${named.length} of ${floor.rooms.length} rooms: ${named.join(', ')}`);
    await page.click('.tabs button[data-tab="checks"]');
  }
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  // the variant templates (phase 9): each loads without errors or warnings and shows in 3D
  await page.click('.tabs button[data-tab="checks"]');
  for (const tpl of ['annex', 'garage', 'carport', 'extension', 'crawl', 'basement', 'twostorey', 'overhang', 'setback', 'storeyhalf', 'storeyhalfpurlins', 'storeyhalftie', 'storeyhalfattic', 'bungalow']) {
    if (!(await page.$(`#template option[value="${tpl}"]`))) continue;
    await page.selectOption('#template', tpl);
    await settle(500);
    const st = await page.textContent('#status');
    // the bungalow has site-built trusses: an engineer checks them; the carport: the approval of the post base, and frost in ground that is not known
    const rows = await page.$$eval('li.msg.warning', (l) => l.map((x) => [/** @type {HTMLElement} */ (x).dataset.rule, x.textContent])), codes = rows.map((r) => r[0]), said = { bungalow: ['roof.siteTruss'], carport: ['carport.postBase', 'foundation.frost'], basement: ['slope.door'] }[tpl] ?? [];
    const other = codes.filter((x) => !said.includes(x)), lacks = tpl === 'carport' ? said.filter((x) => !codes.includes(x)) : [];
    if (!/0 error/.test(st) || Number(st.match(/(\d+) warning/)?.[1]) !== new Set(rows.map(String)).size || other.length || lacks.length) errors.push(`template ${tpl}: ${st}; ${other.length ? `also ${other.join(', ')}` : ''}${lacks.length ? ` without ${lacks.join(', ')}` : ''}`);
    await page.screenshot({ path: path.join(out, `app-${tpl}.png`) });
    console.log(`ui: template ${tpl}: ${st}`);
  }
  // speed: in the two-storey house a number field changed → the 3D view painted again; merged meshes, few draw calls
  if (await page.$('#template option[value="twostorey"]')) {
    await page.selectOption('#template', 'twostorey');
    await settle(500);
    const ms = await page.evaluate(async () => {
      const el = /** @type {HTMLInputElement} */ (document.querySelector('input[data-path="building.roof.overhang"]'));
      const t0 = performance.now();
      el.value = String(Number(el.value) + 50); el.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => { const f = () => (document.body.dataset.busy ? requestAnimationFrame(f) : requestAnimationFrame(() => setTimeout(r))); f(); });
      return performance.now() - t0;
    });
    const calls = Number(await page.getAttribute('#view3d', 'data-calls'));
    if (!(calls > 0 && calls < 300)) errors.push(`3D view: ${calls} draw calls for the two-storey house`);
    console.log(`ui: two-storey house, a number field → 3D painted in ${Math.round(ms)} ms (with the 250 ms wait), ${calls} draw calls`);
  }
  // purlins under the ridge-beam roof (docs/roofs.md): the choice shows with the ridge beam and changes the model
  if (await page.$('#template option[value="storeyhalf"]')) {
    await page.selectOption('#template', 'storeyhalf');
    await settle(500);
    const before = await page.textContent('#status');
    if (!(await page.$('select[data-path="building.roof.purlins"]'))) errors.push('purlins: no choice under the ridge-beam roof');
    else {
      await page.selectOption('select[data-path="building.roof.purlins"]', '1');
      await settle(800);
      const st = await page.textContent('#status');
      if (st === before) errors.push(`purlins: the model did not change (${st})`);
      await page.screenshot({ path: path.join(out, 'app-purlins.png') });
      console.log(`ui: purlins on the storey and a half: ${before} → ${st}`);
    }
  }
  // site-built trusses with a raised heel (docs/roofs.md): the field shows with site-built trusses and lifts the roof
  if (await page.$('#template option[value="house"]')) {
    await page.selectOption('#template', 'house');
    await settle(500);
    await choose('building.roof.structure', 'site_truss');
    await settle(800);
    const before = await page.textContent('#status');
    if (!(await page.$('input[data-path="building.roof.heel"]'))) errors.push('raised heel: no field with site-built trusses');
    else {
      await page.fill('input[data-path="building.roof.heel"]', '450');
      await page.dispatchEvent('input[data-path="building.roof.heel"]', 'change');
      await settle(800);
      const st = await page.textContent('#status');
      if (st === before) errors.push(`raised heel: the model did not change (${st})`);
      await page.screenshot({ path: path.join(out, 'app-heel.png') });
      console.log(`ui: raised heel 450 on site-built trusses: ${before} → ${st}`);
    }
  }
  // the quarter-landing stair: the shape shows with a stair built on site, the turn and landing with a quarter landing
  if (await page.$('#template option[value="twostorey"]')) {
    await page.selectOption('#template', 'twostorey');
    await settle(500);
    const before = await page.textContent('#status');
    await pickObject('stairs:stairs');
    if (!(await page.$('input[data-path="building.storeys.0.stairs.shape"]'))) errors.push('stairs: no choice of the shape');
    else {
      // the template has a quarter landing: its turn and landing show; a straight flight changes the model, and back
      if (!(await page.$('select[data-path="building.storeys.0.stairs.turn"]')) || !(await page.$('select[data-path="building.storeys.0.stairs.landing"]'))) errors.push('stairs: no choice of the turn and the landing');
      if (!/0 error/.test(before) || !/0 warning/.test(before)) errors.push(`stairs: the two-storey template with its quarter landing is not clean (${before})`);
      await choose('building.storeys.0.stairs.shape', 'straight');
      await settle(800);
      const straight = await page.textContent('#status');
      await choose('building.storeys.0.stairs.shape', 'quarter');
      await settle(800);
      const st = await page.textContent('#status');
      if (straight === before || st !== before) errors.push(`stairs: switching to a straight flight and back does not change the model and restore it (${before} → ${straight} → ${st})`);
      await page.screenshot({ path: path.join(out, 'app-stairs-quarter.png') });
      console.log(`ui: quarter landing on the two-storey house: ${before} → ${st}`);
    }
  }
  // storeys (phase 9): the plan of the upper storey in the editor, and an upper storey added to a one-storey house
  if (await page.$('#template option[value="storeyhalf"]')) {
    await page.selectOption('#template', 'storeyhalf');
    await settle(500);
    await page.click('.ed-storeys button[data-storey="1"]');
    await settle(200);
    const upper = await page.$$eval('.ed-svg polygon[data-k="wall"]', (x) => x.length);
    if (upper < 6) errors.push(`editor, upper storey: ${upper} walls`);
    await page.screenshot({ path: path.join(out, 'app-edit-upper.png') });
    await page.click('.tabs button[data-tab="plan"]');
    const plans = await page.$$eval('#tab-plan svg', (x) => x.length);
    if (plans !== 2) errors.push(`plan tab of a storey and a half: ${plans} plans instead of 2`);
    await page.selectOption('#template', 'crawl');
    await settle(500);
    const before = await page.textContent('#status');
    await settings(); await page.check('input[data-storeys][value="two"]', { force: true });
    await settle(500);
    const after = await page.textContent('#status');
    if (before === after || !(await page.$('input[data-path="building.storeys.0.wallHeight"]'))) errors.push(`adding a storey did not change the house (${after})`);
    console.log(`ui: editor upper storey ${upper} walls; storey added: ${after}`);
    await page.click('.tabs button[data-tab="checks"]');
  }
  // phase 10: open a home_electrical_plans project – its points become boxes in the wall drawings
  await page.setInputFiles('#open', path.join(ROOT, 'tools/fixtures/reference-house-electrical.json'));
  await settle(800);
  await page.click('.tabs button[data-tab="walls"]');
  const nBoxes = await page.$$eval('#tab-walls [data-box]', (x) => x.length);
  if (nBoxes < 40) errors.push(`electrical plan opened: ${nBoxes} boxes in the wall drawings`);
  await page.screenshot({ path: path.join(out, 'app-electrical.png') });
  console.log(`ui: electrical plan opened: ${nBoxes} boxes; ${await page.textContent('#status')}`);
  await page.click('.tabs button[data-tab="checks"]');
  // a two-storey electrical plan: both floors are read, the upper one with its points becomes the upper storey
  await page.setInputFiles('#open', path.join(ROOT, 'tools/fixtures/two-storey-electrical.json'));
  await settle(1200);
  await page.click('.tabs button[data-tab="walls"]');
  const upBoxes = await page.$$eval('#tab-walls [data-box]', (x) => x.length), upStorey = await page.$('input[data-storeys]:checked');
  if (upBoxes < 70 || (upStorey && (await upStorey.inputValue()) !== 'two')) errors.push(`two-storey electrical plan opened: ${upBoxes} boxes in the wall drawings, storeys ${upStorey ? await upStorey.inputValue() : '?'}`);
  console.log(`ui: two-storey electrical plan opened: ${upBoxes} boxes; ${await page.textContent('#status')}`);
  await page.click('.tabs button[data-tab="checks"]');
  // the garden shed
  await page.selectOption('#template', 'shed');
  await settle(500);
  const status0 = await page.textContent('#status');
  await page.screenshot({ path: path.join(out, 'app.png') });
  await page.fill('input[data-path="building.length"]', '4500');
  await page.dispatchEvent('input[data-path="building.length"]', 'change');
  await page.click('#add-window');
  await settle(300);
  const status1 = await page.textContent('#status');
  if (status0 === status1) errors.push('the result did not change after changing the length and adding a window');
  // loads and headers: a wide window at the back and a high snow load give a glulam (limträ) header by calculation
  await settings();
  await page.fill('input[data-path="site.snowLoad"]', '3.5');
  await page.dispatchEvent('input[data-path="site.snowLoad"]', 'change');
  await pickObject('opening:w3');
  await page.fill('input[data-f="width"]', '3600');
  await page.dispatchEvent('input[data-f="width"]', 'change');
  await settle(300);
  await page.click('.tabs button[data-tab="structure"]');
  const calc = await page.innerHTML('#tab-structure');
  if (!calc.includes('Header w3') || !calc.includes('limträ')) errors.push('structure tab: no calculation of the wide header w3 with limträ');
  await page.screenshot({ path: path.join(out, 'app-structure.png'), fullPage: true });
  // the calculation report downloads as a standalone HTML file with the racking and stud checks
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('#out-btn').then(() => page.click('#export-calc'))]).catch((e) => { console.log(errors); throw e; });
  const report = fs.readFileSync(await dl.path(), 'utf8');
  if (!['Calculation report', 'Header w3', 'limträ'].every((k) => report.includes(k))) errors.push(`calculation report: missing sections (${['Calculation report', 'Header w3', 'limträ'].filter((k) => !report.includes(k)).join(', ')})`);
  else { const rp = await browser.newPage(); await rp.setContent(report); await rp.screenshot({ path: path.join(out, 'app-report.png'), fullPage: true }); await rp.close(); }
  await pickObject('opening:w3'); await page.click('.object .more summary');
  await page.selectOption('select[data-f="header"]', 'solid');
  await settle(300);
  if (!(await page.textContent('#tab-checks')).includes('or a glulam (limträ) header')) errors.push('a solid header that fails is not reported');
  for (const tab of ['plan', 'structure', 'walls', 'parts', 'cutting', 'shopping']) {
    await page.click(`.tabs button[data-tab="${tab}"]`);
    if (!(await page.innerHTML(`#tab-${tab}`)).trim()) errors.push(`tab ${tab} is empty`);
  }
  await page.click('.tabs button[data-tab="plan"]');
  await page.screenshot({ path: path.join(out, 'app-plan.png'), fullPage: true });
  await page.click('.tabs button[data-tab="walls"]');
  await page.screenshot({ path: path.join(out, 'app-walls.png'), fullPage: true });
  console.log(`ui: ${status0} → ${status1}`);
  // phase 11: the landing page shows the gallery, and a picture opens its template in the app
  {
    const lp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    lp.on('pageerror', (e) => errors.push(`landing page: ${e.stack}`));
    await lp.goto(`http://localhost:${port}/`);
    await lp.waitForLoadState('networkidle');
    const pics = await lp.$$eval('.gallery img', (l) => l.map((i) => /** @type {HTMLImageElement} */ (i).naturalWidth));
    // one picture per template of tools/gallery.mjs
    const expected = fs.readFileSync(path.join(ROOT, 'tools/gallery.mjs'), 'utf8').match(/const TEMPLATES = \[([^\]]*)\]/)[1].split(',').length;
    if (pics.length !== expected || pics.some((w) => !w)) errors.push(`landing page: ${pics.filter((w) => w).length} of ${pics.length} pictures`);
    await lp.screenshot({ path: path.join(out, 'landing.png'), fullPage: true });
    await lp.click('a[href="app/?template=garage"]');
    await lp.waitForFunction(() => /\d+ parts/.test(document.querySelector('#status')?.textContent ?? ''), null, { timeout: 20000 });
    if ((await lp.$eval('#template', (x) => /** @type {HTMLSelectElement} */ (x).value)) !== 'garage' || lp.url().includes('template=')) errors.push(`landing page: the garage link opened ${lp.url()}`);
    console.log(`ui: landing page with ${pics.length} pictures; garage: ${await lp.textContent('#status')}`);
    await lp.close();
  }
  // the pipeline in a module worker (the default): the same result as on the page (?worker=0), and a change runs again
  {
    const wp = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    wp.on('console', (m) => { if (m.type() === 'error') errors.push(`worker: ${m.text()}`); });
    wp.on('pageerror', (e) => errors.push(`worker: ${e.stack}`));
    const settled = () => wp.waitForFunction(() => /\d+ parts/.test(document.querySelector('#status')?.textContent ?? '') && !document.body.dataset.busy, null, { timeout: 30000 });
    const statusOf = async (q) => { await wp.goto(`http://localhost:${port}/app/?template=twostorey${q}`); await settled(); return wp.textContent('#status'); };
    const onPage = await statusOf('&worker=0'), inWorker = await statusOf('');
    if (onPage !== inWorker) errors.push(`worker: ${inWorker} instead of ${onPage}`);
    await wp.click('#form [data-group="roof"] > summary');
    await wp.selectOption('select[data-path="building.roof.covering"]', 'sheet_metal');
    await settled();
    const changed = await wp.textContent('#status');
    await wp.click('.tabs button[data-tab="walls"]');
    if (changed === inWorker || !(await wp.$('#tab-walls svg.wall-drawing'))) errors.push(`worker: a change gave ${changed}, wall drawings ${!!(await wp.$('#tab-walls svg.wall-drawing'))}`);
    console.log(`ui: worker: ${inWorker} → ${changed}`);
    await wp.close();
  }
  // phase 11: the Swedish and Dutch translations load without errors and translate the menu, tabs and status
  for (const [lang, word, tab] of [['sv', 'delar', 'Inköpslista'], ['nl', 'onderdelen', 'Boodschappenlijst']]) {
    const lp = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    lp.on('console', (m) => { if (m.type() === 'error') errors.push(`${lang}: ${m.text()}`); });
    lp.on('pageerror', (e) => errors.push(`${lang}: ${e.stack}`));
    await lp.goto(`http://localhost:${port}/app/?lang=${lang}`);
    await lp.waitForFunction(() => /\d/.test(document.querySelector('#status')?.textContent ?? ''), null, { timeout: 15000 });
    const st = await lp.textContent('#status');
    if (!st.includes(word)) errors.push(`${lang}: status not translated (${st})`);
    if (!(await lp.textContent('.tabs')).includes(tab)) errors.push(`${lang}: tabs not translated`);
    await lp.screenshot({ path: path.join(out, `app-${lang}.png`) });
    console.log(`ui: ${lang}: ${st}`);
    await lp.close();
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('ui: ok');
