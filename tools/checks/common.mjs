// The files that are the same in the three apps, and the lines a dragged thing keeps to (app/js/ui/common/).
import { commonProblems } from '../common.mjs';
import { align, spaces } from '../../app/js/ui/common/onplan.js';

const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });

export const checks = [
  ['the shared files are the ones in tools/common.json', (fail) => { for (const p of commonProblems()) fail(p); }],
  ['a dragged box lines up with what is near, and its free space is measured', (fail) => {
    const a = align(box(3.7, 1.06, 4.9, 5.06), [box(2, 1, 3.2, 5)], 0.1);
    if (a.dx !== null || Math.abs((a.dy ?? 0) + 0.06) > 1e-9 || a.lines.length !== 3) fail(`lined up: ${JSON.stringify(a)}`);
    const s = JSON.stringify(spaces(box(4, 1, 5, 3), [box(2, 1, 3.4, 5), box(8, 2, 9, 4)]));
    if (s !== '[[3.4,2,4,2],[5,2.5,8,2.5]]') fail(`space: ${s}`);
  }],
];
