// The list of files for use without internet (app/sw.js) and the preload links: written again after every change in app/, rules/ or catalog/.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './shared.mjs';

export const checks = [
  ['npm run offline was run after the last change', (fail) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/offline.mjs'), '--check'], { encoding: 'utf8' });
    if (r.status) fail((r.stdout || r.stderr).trim());
  }],
];
