// The js-yaml of the browser (app/vendor) is the version the Node tools use (package.json), so an update takes both.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './shared.mjs';

export const checks = [
  ['js-yaml in app/vendor is the version of package.json', (fail) => {
    const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies['js-yaml'];
    const have = fs.readFileSync(path.join(ROOT, 'app/vendor/js-yaml.mjs'), 'utf8').match(/js-yaml (\d+\.\d+\.\d+)/)?.[1];
    if (have !== want) fail(`app/vendor/js-yaml.mjs is ${have}, package.json ${want}: copy dist/js-yaml.mjs of the package`);
  }],
  ['three.js in app/vendor is the version of package.json', (fail) => {
    for (const [ours, theirs] of [['three.module.min.js', 'build/three.module.min.js'], ['OrbitControls.js', 'examples/jsm/controls/OrbitControls.js']]) {
      const [a, b] = [path.join(ROOT, 'app/vendor/three', ours), path.join(ROOT, 'node_modules/three', theirs)].map((f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
      if (a !== b) fail(`app/vendor/three/${ours} differs from node_modules/three/${theirs}: copy it again`);
    }
  }],
];
