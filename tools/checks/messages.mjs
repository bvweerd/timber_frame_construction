// The texts of the results: a member is named by what it is, and a value over its limit reads as over it.
import fs from 'node:fs';
import path from 'node:path';
import { cat, rules, project, run, ROOT, monoRafterHouse } from './shared.mjs';
import { setLanguage, tm } from '../../app/js/ui/i18n.js';
import { digitsOver, percentOf } from '../../app/js/core/rounding.js';
import { result } from '../../app/js/generate/house/bracing.js';
import { roofSay } from '../../app/js/generate/house/ridgebeam.js';

const messages = (/** @type {any} */ p, /** @type {any} */ r = rules) => run(project.normalise(p), cat, r).model.messages;
/** The message in English and with every translation of its pattern: the numbers and names must stay in it. */
const translated = (/** @type {(text: string) => void} */ fail, /** @type {string} */ text, /** @type {string[]} */ keep, /** @type {string[]} */ english) => {
  for (const l of ['nl', 'sv']) {
    setLanguage(l, JSON.parse(fs.readFileSync(path.join(ROOT, `app/i18n/${l}.json`), 'utf8')));
    const s = tm(text);
    for (const k of keep) if (!s.includes(k)) fail(`${l}: "${k}" is lost in "${s}"`);
    for (const e of english) if (s.includes(e)) fail(`${l}: "${e}" is not translated in "${s}"`);
  }
  setLanguage('en', {});
};

export const checks = [
  ['a roof member that fails is named by its section', (fail) => {
    // rafters are single planks: no number of plies (it read "undefined × 45x220")
    const heavy = project.storeyAndHalf(); delete heavy.site.municipality; heavy.site.snowLoad = 3;
    const mono = monoRafterHouse(); delete mono.site.municipality; mono.site.snowLoad = 5.5; mono.building.roof.purlins = 0;
    for (const [label, p] of /** @type {[string, any][]} */ ([['ridge beam', heavy], ['mono-pitch', mono]])) {
      const all = messages(p), m = all.find((x) => x.code === 'strength.roof' && x.type === 'error' && x.text.includes('Rafters'));
      for (const x of all) if (/undefined|NaN|null/.test(x.text)) fail(`${label}: ${x.text}`);
      if (!m || !/no section passes; the largest, 45x\d+, reaches \d+ % in /.test(m.text)) { fail(`${label}: ${m ? m.text : 'no error of the rafters'}`); continue; }
      translated(fail, m.text, [m.text.match(/45x\d+/)[0], m.text.match(/\d+ %/)[0]], ['no section', 'the largest', 'reaches']);
    }
  }],
  ['a value over its limit reads as over it', (fail) => {
    // by hand: 0.1803 needs four decimals above 0.18, 0.19 two; 76.4 above 75.6 one (both round to 76); within the limit the usual ones
    for (const [v, lim, d, want] of [[0.1803, 0.18, 2, 4], [0.19, 0.18, 2, 2], [76.4, 75.6, 0, 1], [80, 75.6, 0, 0], [0.18, 0.18, 2, 2], [0.1799, 0.18, 2, 2]]) if (digitsOver(v, lim, d) !== want) fail(`${v} above ${lim}: ${digitsOver(v, lim, d)} decimals, by hand ${want}`);
    const over = (/** @type {string} */ label, /** @type {any} */ m, /** @type {RegExp} */ re) => {
      const x = m?.text.match(re);
      if (!x) fail(`${label}: ${m ? m.text : 'no warning'}`);
      else if (!(Number(x[1]) > Number(x[2])) || (x[3] != null && !(Number(x[3]) > 0))) fail(`${label} contradicts itself: ${m.text}`);
      else translated(fail, m.text, [x[1], x[2]], ['above']);
    };
    const U = /has U ([\d.]+) W.*above ([\d.]+) for/, warn = (/** @type {any[]} */ l, /** @type {string} */ code, re = /./) => l.find((x) => x.code === code && x.type === 'warning' && re.test(x.text));
    const p = project.extension(); p.building.buildUps.exterior = 'wall_standard_195'; p.building.roof.overhang = 600;
    over('extension, overhang 600', warn(messages(p), 'energy.element'), U);
    // the limits just under what the building has: elements, windows and doors, Um and the primary energy number
    const under = (/** @type {any} */ change) => { const r = structuredClone(rules); for (const b of Object.values(r.physics.energy_rules)) if (b?.ep_limits) change(b); return r; };
    const ph = run(project.normalise(project.extension()), cat, rules).model.physics;
    for (const kind of ['window', 'door']) {
      const e = ph.elements.find((/** @type {any} */ x) => x.kind === 'opening' && x.opening === kind);
      if (e) over(`extension, ${kind}`, warn(messages(project.extension(), under((/** @type {any} */ b) => { b.extension[kind] = e.U - 0.0004; })), 'energy.element', new RegExp(e.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), U);
    }
    const house = run(project.normalise(project.referenceHouse()), cat, rules).model.physics;
    const tight = messages(project.referenceHouse(), under((/** @type {any} */ b) => { b.um_max = { one: house.Um - 0.0002, more: house.Um - 0.0002 }; b.ep_limits = [{ below_atemp: null, max_atemp: null, base: house.EP - 0.2, geo: 0, ep: house.EP - 0.2 }]; }));
    over('Um', warn(tight, 'energy.um'), /Um ([\d.]+) W.*above ([\d.]+) \(/);
    over('primary energy number', warn(tight, 'energy.ep'), /number ([\d.]+) kWh.*above ([\d.]+) \(.*– ([\d.]+) too much/);
  }],
  ['a member just over 100 % does not read as 100 %', (fail) => {
    for (const [u, want] of [[0.996, '100'], [1, '100'], [0.874, '87'], [1.003, '100.3'], [1.0004, '100.04'], [1.05, '105'], [1.058, '106']]) if (`${percentOf(Number(u))}` !== want) fail(`${u}: ${percentOf(Number(u))} %, by hand ${want}`);
    /** @type {any[]} */ const out = [], b = { strength: [], message: (/** @type {string} */ type, /** @type {string} */ text) => out.push([type, text]) };
    for (const u of [0.998, 1.003]) result(b, 'stud', 'Studs, wall x', '45 × 95', [{ check: 'buckling', u }], 'ask the engineer.', 'strength.stud');
    if (!/utilisation 100 % /.test(out[0][1]) || !/reaches 100.3 % /.test(out[1][1])) fail(out.map((x) => x[1]).join(' | '));
    const say = roofSay(false).error({}, { section: '45x220', result: { utilisation: 1.003, governs: 'bending' } }, 'Rafters');
    if (!say.includes('reaches 100.3 %')) fail(say);
    // every text of a utilisation goes through percentOf
    (function walk(/** @type {string} */ d) {
      for (const n of fs.readdirSync(d)) {
        const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { walk(p); continue; }
        if (n.endsWith('.js')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/\$\{Math\.round\([^`]{0,40}\b(?:u|utilisation)\b[^`]{0,8}\* 100\)\} ?%/g)) fail(`${n}: ${m[0]} rounds a utilisation`);
      }
    })(path.join(ROOT, 'app/js'));
  }],
  ['an opening whose studs reach a joining wall says what takes the room', (fail) => {
    const p = project.storeyAndHalf(); delete p.site.municipality; p.site.snowLoad = 3;
    const m = messages(p).find((x) => x.code === 'opening.junction');
    // by hand: 8 studs of 45 under ridge post 3 (snow 3 kN/m2), the door itself 258 mm clear of the wall
    if (!m || !/^Opening d3 is clear of wall i3, .* 8 studs side by side \(360 mm\) .* ridge post 3/.test(m.text)) fail(m?.text ?? 'no message');
    else translated(fail, m.text, ['d3', 'i3', '360 mm'], ['studs', 'load of', 'clear']);
    // a door drawn in the junction keeps the plain text
    const q = project.storeyAndHalf(); q.building.openings.find((/** @type {any} */ o) => o.id === 'd3').centre = 2935;
    if (!messages(q).some((x) => x.text === 'Opening d3 is where wall i3 joins wall i1.')) fail(messages(q).filter((x) => x.type === 'error').map((x) => x.text).join(' | ') || 'a door in the junction is not refused');
  }],
];
