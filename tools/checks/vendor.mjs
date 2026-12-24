// The js-yaml of the browser (app/vendor) is the version the Node tools use (package.json), so an update takes both.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from './shared.mjs';

export const checks = [
  ['the content security policy knows the import map', (fail) => {
    const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8').replace(/\r\n/g, '\n'), map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? '';
    const hash = `sha256-${createHash('sha256').update(map).digest('base64')}`;
    if (!html.includes(`'${hash}'`)) fail(`app/index.html: the import map changed, put '${hash}' in the content security policy`);
  }],
  ['Nextcloud allows the libraries of the plan import that the page allows', (fail) => {
    const page = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8'), php = fs.readFileSync(path.join(ROOT, 'nextcloud/lib/Controller/PageController.php'), 'utf8');
    for (const [url] of page.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^/ ]+@[^/ ]+\//g)) if (!php.includes(`'${url}'`)) fail(`nextcloud/lib/Controller/PageController.php: LIBRARIES lacks ${url}`);
  }],
  ['js-yaml in app/vendor is the version of package.json', (fail) => {
    const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies['js-yaml'];
    const have = fs.readFileSync(path.join(ROOT, 'app/vendor/js-yaml.mjs'), 'utf8').match(/js-yaml (\d+\.\d+\.\d+)/)?.[1];
    if (have !== want) fail(`app/vendor/js-yaml.mjs is ${have}, package.json ${want}: copy dist/js-yaml.mjs of the package`);
  }],
  ['three.js in app/vendor is the version of package.json', (fail) => {
    for (const [ours, theirs] of [['three.module.min.js', 'build/three.module.min.js'], ['three.core.min.js', 'build/three.core.min.js'], ['OrbitControls.js', 'examples/jsm/controls/OrbitControls.js']]) {
      const [a, b] = [path.join(ROOT, 'app/vendor/three', ours), path.join(ROOT, 'node_modules/three', theirs)].map((f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
      if (a !== b) fail(`app/vendor/three/${ours} differs from node_modules/three/${theirs}: copy it again`);
    }
  }],
];
