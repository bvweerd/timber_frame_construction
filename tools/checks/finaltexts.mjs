// The texts as they stand on the screen and on paper: every step, message, line of the list, part, shape, label and line
// of information of every template, translated, has no English left in it. npm run i18n looks at the keys; a text put
// together from parts can still keep an English half.
import fs from 'node:fs';
import { cat, rules, project, run } from './shared.mjs';
import { setLanguage, t } from '../../app/js/ui/i18n.js';

const ENGLISH = 'the|and|with|from|each|between|walls?|studs?|roof|floor|plate|storey|joists?|rafters?|trusses|at most|pieces|beside|behind|over|every|both|screws?|nails|boards?|flashing|gutters?|underlay|battens|covering|windows|doors|ends?|cut|through|upper|lower|which|where|when|must|lies|stands|corner|ridge|eaves|ceiling|insulation|noggins?|screwed|nailed|glued|goes|needed|design|counted|sheets?|edge|post|posts|beams?|free|outside|inside';
/** English words that are words of the other language too. */
const ALSO = { nl: ['over', 'wind', 'post', 'free'], sv: ['under', 'over', 'post'] };

/** Every text of a house once. */
function textsOf(r) {
  const m = r.model;
  return [...m.steps, ...m.messages.map((x) => x.text), ...r.shopping.flatMap((l) => [l.name, l.buy, ...(l.notes ?? [l.note])]), ...r.parts.flatMap((p) => [p.name, p.note]),
    ...m.shapes.map((s) => s.name), ...m.fixings.map((f) => f.label), ...m.info.flatMap((x) => [x.label, x.value])].filter(Boolean).map(String);
}

export const checks = [
  ['no English is left in the texts of the templates in Dutch and Swedish', (fail) => {
    const texts = new Map();
    for (const [name, make] of Object.entries(project)) { if (typeof make !== 'function' || make.length || !/** @type {any} */ (make)()?.building) continue; for (const x of textsOf(run(/** @type {any} */ (make)(), cat, rules))) if (!texts.has(x)) texts.set(x, name); }
    for (const lang of ['nl', 'sv']) {
      const words = ENGLISH.split('|').filter((w) => !ALSO[lang].includes(w)).join('|'), re = new RegExp(`(?<![\\p{L}'-])(${words})(?![\\p{L}'-])`, 'u');
      setLanguage(lang, JSON.parse(fs.readFileSync(`app/i18n/${lang}.json`, 'utf8')));
      for (const [x, name] of texts) { const out = t(x), hit = out.match(re); if (hit) fail(`${lang}, ${name}: "${hit[0]}" in …${out.slice(Math.max(0, Number(hit.index) - 60), Number(hit.index) + 60)}…`); }
    }
    setLanguage('en', {});
  }],
];
