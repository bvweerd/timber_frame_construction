// npm run gallery: open every template in the app (?template=…) and save its 3D view as gallery/<template>.jpg,
// the pictures of the landing page (index.html). Run it after a change that shows in 3D, and look at the pictures.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const TEMPLATES = ['house', 'hip', 'lhip', 'lgable', 'mono', 'twostorey', 'overhang', 'setback', 'storeyhalf', 'storeyhalfpurlins', 'storeyhalftie', 'storeyhalfattic', 'bungalow', 'crawl', 'basement', 'annex', 'garage', 'carport', 'extension', 'leanto', 'shed'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.yaml': 'text/yaml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const port = /** @type {any} */ (server.address()).port;
const out = path.join(ROOT, 'gallery');
/** In the page: the middle of a screenshot, 16:10, 640 wide. */
async function crop(b64) {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
  const w = Math.min(img.width, img.height * 1.6) * 0.92, h = w / 1.6, o = document.createElement('canvas'); o.width = 640; o.height = 400;
  const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, 640, 400);
  return o.toDataURL('image/jpeg', 0.85).split(',')[1];
}
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
try {
  for (const key of TEMPLATES) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.addInitScript(() => { localStorage.setItem('tfc-view', '3d'); document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>.layers, #walk-in, #ar-in { display: none; }</style>')); });   // the 3D view on the full width
    page.on('pageerror', (e) => errors.push(`${key}: ${e.message}`));
    await page.goto(`http://localhost:${port}/app/?template=${key}&lang=en`);
    await page.waitForFunction(() => /\d+ parts/.test(document.querySelector('#status')?.textContent ?? ''), null, { timeout: 30000 });
    await page.waitForTimeout(800);
    const status = await page.textContent('#status');
    if (!/ 0 errors/.test(status ?? '')) errors.push(`${key}: ${status}`);
    const png = (await (await page.$('#view3d')).screenshot({ type: 'png' })).toString('base64');
    fs.writeFileSync(path.join(out, `${key}.jpg`), Buffer.from(await page.evaluate(crop, png), 'base64'));
    console.log(`gallery: ${key}: ${status}`);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log(`gallery: ${TEMPLATES.length} pictures in gallery/`);
