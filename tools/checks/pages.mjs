// The landing pages for search engines (tools/pages.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './shared.mjs';
import { SITE, makePages, stale } from '../pages.mjs';
import { EXAMPLES } from '../pages-texts.mjs';

export const checks = [
  ['landing pages', (fail) => {
    const { files, lacking, wrong } = makePages(), { old, extra } = stale(files);
    for (const s of lacking) fail(`no translation: ${s}`);
    for (const s of wrong) fail(`a page shows an example with a warning: ${s}`);
    for (const f of [...old, ...extra]) fail(`${f} is old: npm run pages`);
    // the templates of the app, all of them on the landing page
    const main = fs.readFileSync(path.join(ROOT, 'app/js/ui/main.js'), 'utf8').match(/const TEMPLATES = \{([^}]*)\}/)[1];
    const templates = [...main.matchAll(/(\w+)(?:: (\w+))?/g)].map((m) => `${m[1]}:${m[2] ?? m[1]}`).filter((x) => !x.startsWith('blank')).sort();
    if (EXAMPLES.map((x) => `${x.key}:${x.make}`).sort().join() !== templates.join()) fail(`tools/pages-texts.mjs has other examples than the app: ${templates.join(', ')}`);
    // every link and picture exists; own titles, a description, the warning, and languages that point back
    const pages = new Map([...files].filter(([f]) => f.endsWith('.html') && f !== 'en/index.html').map(([f, html]) => [f.replace('index.html', ''), html])), titles = new Set();
    const other = (html) => [...(html ?? '').matchAll(/hreflang="[^"]+" href="(http[^"]+)"/g)].map((m) => m[1]);
    for (const [p, html] of pages) {
      for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const f = link.startsWith(SITE) ? link.slice(SITE.length) : /^(http|data:)/.test(link) ? null : path.posix.join(p, link.split(/[?#]/)[0]);
        if (f !== null && !fs.existsSync(path.join(ROOT, f))) fail(`${p}: ${link} does not exist`);
      }
      const title = html.match(/<title>(.*?)<\/title>/)[1];
      if (titles.has(title)) fail(`${p}: the title is used twice: ${title}`); titles.add(title);
      if (!/<meta name="description" content="[^"]{60,}"/.test(html)) fail(`${p}: no description`);
      if (!html.includes('<p class="note"><b>')) fail(`${p}: the warning is missing`);
      if (/undefined|NaN|\bnull\b|\{\w+\}/.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) fail(`${p}: a value is missing`);
      for (const o of other(html)) if (!other(pages.get(o.slice(SITE.length))).includes(SITE + p)) fail(`${o} does not point back to ${p}`);
    }
  }],
];
