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
];
