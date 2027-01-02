// The js-yaml of the browser (app/vendor) is the version the Node tools use (package.json), so an update takes both.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from './shared.mjs';
import { vendored } from '../vendor.mjs';

export const checks = [
  ['the content security policy knows the import map', (fail) => {
    const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8').replace(/\r\n/g, '\n'), map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? '';
    const hash = `sha256-${createHash('sha256').update(map).digest('base64')}`;
    if (!html.includes(`'${hash}'`)) fail(`app/index.html: the import map changed, put '${hash}' in the content security policy`);
  }],
  ['Nextcloud allows the libraries of the plan import that the page allows', (fail) => {
    const page = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8'), php = fs.readFileSync(path.join(ROOT, 'nextcloud/lib/AppInfo/Application.php'), 'utf8');
    for (const [url] of page.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^/ ]+@[^/ ]+\//g)) if (!php.includes(`'${url}'`)) fail(`nextcloud/lib/AppInfo/Application.php: LIBRARIES lacks ${url}`);
  }],
  ['js-yaml in app/vendor is the version of package.json', (fail) => {
    const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies['js-yaml'];
    const have = fs.readFileSync(path.join(ROOT, 'app/vendor/js-yaml.mjs'), 'utf8').match(/js-yaml (\d+\.\d+\.\d+)/)?.[1];
    if (have !== want) fail(`app/vendor/js-yaml.mjs is ${have}, package.json ${want}: copy dist/js-yaml.mjs of the package`);
  }],
  ['three.js in app/vendor is the version of package.json', async (fail) => {
    for (const [f, text] of await vendored()) if (fs.readFileSync(path.join(ROOT, 'app/vendor/three', f), 'utf8').replace(/\r\n/g, '\n') !== text) fail(`app/vendor/three/${f} differs from node_modules/three: npm run vendor`);
  }],
];
