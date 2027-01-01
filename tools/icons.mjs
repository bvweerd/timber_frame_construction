// node tools/icons.mjs: the icons of the installed app (app/icons/, named in app/app.webmanifest) from the house of the tab icon.
// Only after a change of that icon. CHROMIUM=<path>: another browser than the one of Playwright.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';

const out = path.join(ROOT, 'app/icons'), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }), page = await browser.newPage();
fs.mkdirSync(out, { recursive: true });
// [name, px, share of the width for the house, corner]: a phone cuts a maskable icon to a circle of 80 %, iOS rounds its own
for (const [name, px, part, corner] of /** @type {[string, number, number, number][]} */ ([['192', 192, .72, .2], ['512', 512, .72, .2], ['maskable-512', 512, .52, 0], ['apple-180', 180, .66, 0]])) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<style>*{margin:0}body{background:none}div{width:${px}px;height:${px}px;display:grid;place-items:center;background:#f7f4ee;border-radius:${px * corner}px}</style>
    <div><svg width="${px * part}" height="${px * part}" viewBox="0 0 16 16"><path d="M1 8 8 2l7 6M3 7v7h10V7M6 14V9h4v5" fill="none" stroke="#a0692b" stroke-width="1.6"/></svg></div>`);
  await page.screenshot({ path: path.join(out, `${name}.png`), omitBackground: true });
}
await browser.close();
console.log(`icons: ${fs.readdirSync(out).join(', ')}`);
