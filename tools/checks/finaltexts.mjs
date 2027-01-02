// The texts as they stand on the screen and on paper: every step, message, line of the list, part, shape, label and line
// of information of every template, translated, has no English left in it. npm run i18n looks at the keys; a text put
// together from parts can still keep an English half.
import fs from 'node:fs';
import { cat, rules, project, run } from './shared.mjs';
import { setLanguage, t } from '../../app/js/ui/i18n.js';

const ENGLISH = 'at|ask|deeper|closer|reaches|passes|on|to|of|the|and|with|from|each|between|walls?|studs?|roof|floor|plate|storey|joists?|rafters?|trusses|at most|pieces|beside|behind|over|every|both|screws?|nails|boards?|flashing|gutters?|underlay|battens|covering|windows|doors|ends?|cut|through|upper|lower|which|where|when|must|lies|stands|corner|ridge|eaves|ceiling|insulation|noggins?|screwed|nailed|glued|goes|needed|design|counted|sheets?|edge|post|posts|beams?|free|outside|inside';
/** English words that are words of the other language too. */
const ALSO = { nl: ['over', 'of', 'post', 'free'], sv: ['under', 'over', 'post'] };

/** Every text of a house once. */
function textsOf(r) {
  const m = r.model;
  return [...m.steps, ...m.messages.map((x) => x.text), ...r.shopping.flatMap((l) => [l.name, l.buy, ...(l.notes ?? [l.note])]), ...r.parts.flatMap((p) => [p.name, p.note]),
    ...m.shapes.map((s) => s.name), ...m.fixings.map((f) => f.label), ...m.info.flatMap((x) => [x.label, x.value])].filter(Boolean).map(String);
}

/** Edits that give errors and warnings: the advice in them is read when it matters most. */
const HARD = /** @type {[string, (p: any) => void][]} */ ([
  ['much wind and snow, high walls', (p) => { Object.assign(p.site, { windSpeed: 27, snowLoad: 5 }); for (const b of [p.building, ...(p.building.storeys ?? [])]) if (b.wallHeight > 2000) b.wallHeight = 2700; }],
  ['wide openings under snow', (p) => { p.site.snowLoad = 5; for (const b of [p.building, ...(p.building.storeys ?? [])]) for (const o of b.openings ?? []) if (o.kind === 'window') o.width = 3000; }],
]);

export const checks = [
  ['no English is left in the texts of the templates in Dutch and Swedish', (fail) => {
    const texts = new Map();
    const read = (name, p) => { for (const x of textsOf(run(p, cat, rules))) if (!texts.has(x)) texts.set(x, name); };
    for (const [name, make] of Object.entries(project)) {
      if (typeof make !== 'function' || make.length || !/** @type {any} */ (make)()?.building) continue;
      read(name, /** @type {any} */ (make)());
      for (const [what, change] of HARD) { const p = /** @type {any} */ (make)(); if (!p.site) continue; change(p); read(`${name}, ${what}`, p); }
    }
    for (const lang of ['nl', 'sv']) {
      const words = ENGLISH.split('|').filter((w) => !ALSO[lang].includes(w)).join('|'), re = new RegExp(`(?<![\\p{L}'-])(${words})(?![\\p{L}'-])`, 'u');
      setLanguage(lang, JSON.parse(fs.readFileSync(`app/i18n/${lang}.json`, 'utf8')));
      for (const [x, name] of texts) { const out = t(x), hit = out.match(re); if (hit) fail(`${lang}, ${name}: "${hit[0]}" in …${out.slice(Math.max(0, Number(hit.index) - 60), Number(hit.index) + 60)}…`); }
    }
    setLanguage('en', {});
  }],
  ['the advice of every strength result has its translation', (fail) => {
    const files = fs.readdirSync('app/js/generate', { recursive: true }).map(String).filter((f) => f.endsWith('.js')), found = new Set();
    for (const f of files) for (const m of fs.readFileSync(`app/js/generate/${f}`, 'utf8').matchAll(/'([a-z][^'`$\n]*(?:ask the (?:structural )?engineer|by the engineer|is needed[^'`$\n]*|closer together|closer screws|narrower opening|edges and corners|design the foundation|second truss)\.?)'/g)) found.add(m[1]);
    if (found.size < 25) fail(`only ${found.size} found`);
    for (const lang of ['nl', 'sv']) { setLanguage(lang, JSON.parse(fs.readFileSync(`app/i18n/${lang}.json`, 'utf8'))); for (const x of found) if (t(`Strength: Studs – 45 reaches 120 % in bending; ${x.replace(/\.$/, '')}.`).includes(x.replace(/\.$/, ''))) fail(`${lang}: ${x}`); }
    setLanguage('en', {});
  }],
];
