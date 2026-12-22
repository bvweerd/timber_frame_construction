// Random edits of the plan (core/planedit.js) never break the generator.
import { cat, rules, run, rng, TECH } from './shared.mjs';
import { randomHouse } from '../../app/js/import/generate.js';
import * as E from '../../app/js/core/planedit.js';
export const checks = [
  ['random plan edits', (fail, ctx) => {
    // editing: random edits of the plan (move walls and corners, add and remove openings) never break the generator

    const re = rng(20261221);
    for (let i = 0; i < 20; i++) {
      const p = randomHouse(re), B = p.building, pick = (l) => l[Math.floor(re() * l.length)];
      for (let k = 0; k < 4; k++) {
        const a = re();
        if (a < 0.3) E.moveWall(B, pick(B.walls), [Math.round((re() - 0.5) * 12) * 100, Math.round((re() - 0.5) * 12) * 100]);
        else if (a < 0.5) { const w = pick(B.walls.filter((x) => x.exterior)); E.moveJoint(B, [...w.a], [w.a[0] + 300, w.a[1] - 300]); }
        else if (a < 0.8) E.addOpening(B, re() < 0.5 ? 'door' : 'window', pick(B.walls).a.map((v, j) => v + 1500 * (j ? 0 : 1)));
        else if (B.openings.length) E.deleteIds(B, [pick(B.openings).id]);
      }
      const res = run(p, cat, rules);
      if (res.model.exception) fail(`edited house #${i}: exception ${res.model.exception.stack}`);
      for (const m of res.model.messages) if (m.type === 'error' && TECH.test(m.code)) fail(`edited house #${i}: ${m.text}`);
    }
  }],
];
