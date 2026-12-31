// Shared by the check files (tools/checks/*.mjs, run by tools/check.mjs).
//
// A check file exports `checks`: a list of [name, fn]. Each fn gets `fail(text)` and `ctx` and may be async; every
// [file, name] is one task of the worker pool, so a long file is split into several checks to spread over the cores.
// A failure is printed with its file and check name.
export { cat, rules, project, run, rng, ROOT, purlinHouse, monoRafterHouse, tieTwoStorey, steppedPurlinHouse, steppedTieHouse, footPostBungalow, setbackDormerHouse, gableDormerHouse, halfTieL } from '../lib.mjs';

/** Codes of a technical error: never allowed, also not in the sweep. */
export const TECH = /^(check\.|material\.|generate\.)/;

/** Signature of a model for the determinism test: every part by name, length and centre. */
export const sig = (r) => r.model.parts.map((d) => `${d.name}|${Math.round(d.length)}|${d.mid.map(Math.round)}`).join(';');

// Template findings of the accessibility checks (rooms.js, BFS 2024:12) that wait for a change of the template in
// core/project.js (docs/open-work.md): printed as a note, not a failure, until the template is changed – then the
// entry must go (an entry that no longer occurs is a failure, so the list cannot go stale). { template: [code, …] }
export const PENDING = {
  basementHouse: ['slope.door'],   // the steps outside its doors are not generated: on a slope the owner plans them
};

/**
 * True if message m of template t is a PENDING finding; records it in ctx (seen, notes), which tools/check.mjs
 * collects from every task. @param {string} t template function name
 */
export const pending = (ctx, t, m) => {
  if (!(PENDING[t] ?? []).includes(m.code)) return false;
  ctx.pendingSeen.push(`${t}|${m.code}`); ctx.notes.push(`${t}: [${m.type}] ${m.text}`);
  return true;
};

/**
 * Snow cases for a steep roof: with snow guards (mu1 0.8, the default of a heated house) up to `max`, and without them
 * up to the heaviest snow `bare`, where the pitch lets the snow slide off. The municipality is taken out: the values
 * are not those of the site. Yields [label, project].
 */
export function* snowCases(make, guarded, bare) {
  for (const [list, guard] of [[guarded, true], [bare, false]]) for (const sk of list) {
    const p = make(); p.site.snowLoad = sk; delete p.site.municipality;
    if (!guard) p.building.roof.snowGuard = false;
    yield [`sk ${sk}${guard ? '' : ' without snow guards'}`, p];
  }
}
