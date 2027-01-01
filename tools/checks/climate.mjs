// The reference house on the snow and wind of every municipality (rules/climate.yaml; each pair of values once) and
// every terrain category: the generator picks the bracing; where the site
// asks more than that, an error that the Solve button takes away. The same for a house of two storeys.
import { cat, rules, project, run } from './shared.mjs';
import { brief } from '../../app/js/analysis/brief.js';
import { fixAll } from '../../app/js/analysis/fixes.js';

const M = rules.climate.municipalities, pairs = [...new Map(M.map((m) => [`${m.sk}|${m.vb}`, m])).values()];
const house = (m, site = {}) => { const p = project.referenceHouse(); Object.assign(p.site, { municipality: m.name, snowLoad: m.sk, windSpeed: m.vb, ...site }); return run(p, cat, rules).model; };
const evaluate = (/** @type {any} */ p) => brief(run(p, cat, rules));
/** A template on the snow and wind of every municipality: no error or warning, or an error that Solve takes away. */
async function everywhere(fail, key, terrain) {
  for (const m of pairs) {
    const p = project[key](); Object.assign(p.site, { municipality: m.name, snowLoad: m.sk, windSpeed: m.vb, terrain });
    const b = evaluate(p), left = b.errors ? (await fixAll(p, b, rules, evaluate)).brief : b;
    for (const x of left.messages) if (x.type !== 'info') fail(`${key} in ${m.name} (sk ${m.sk}, vb ${m.vb}), terrain ${terrain}: [${x.type}] ${x.text}`);
  }
}

export const checks = [
  ...['0', 'II', 'III', 'IV'].map((terrain) => [`every municipality, terrain ${terrain}`, (fail) => everywhere(fail, 'referenceHouse', terrain)]),
  ...['II', 'III'].map((terrain) => [`every municipality, terrain ${terrain}, two storeys`, (fail) => everywhere(fail, 'twoStorey', terrain)]),
  ['the bracing of the outer walls: chosen by the generator where nobody chose, else an error that Solve takes away', async (fail) => {
    const make = (/** @type {string | undefined} */ v) => { const p = project.referenceHouse(); if (v) p.building.sheathing = v; Object.assign(p.site, { snowLoad: 1.5, windSpeed: 27, terrain: 'III' }); return p; };
    const p = make(undefined), text = JSON.stringify(p), a = run(p, cat, rules).model, said = a.messages.filter((x) => x.code === 'choice.sheathing');
    if (said.length !== 1 || a.layout.sheathing !== 'osb' || !a.parts.concat(a.shapes).some((d) => d.role === 'bracingSheet') || JSON.stringify(p) !== text) fail('wind 27: no OSB on the studs, not said, or the project itself was changed');
    if (run(project.referenceHouse(), cat, rules).model.layout.sheathing) fail('wind 24: OSB though the wind barrier holds');
    const n = make('none'), b = run(n, cat, rules);
    if (b.model.layout.sheathing || !b.model.messages.some((x) => x.type === 'error' && x.code === 'strength.racking')) fail('the choice of the wind barrier alone is not kept, or gives no error');
    const r = await fixAll(n, brief(b), rules, evaluate);
    if (r.brief.errors || !/^osb/.test(r.steps[0]?.id)) fail(`Solve: ${r.steps.map((s) => s.id)}, ${r.brief.errors} errors left`);
  }],
  ['the climate table is complete and ordered', (fail) => {
    if (M.length !== 290 || new Set(M.map((m) => m.name)).size !== 290) fail(`${M.length} municipalities, expected 290 different ones`);
    for (const m of M) {
      const ok = m.sk_zones[0] <= m.sk_town && m.sk_town <= m.sk && m.sk <= m.sk_zones[1] && m.vb_zones[0] <= m.vb_town && m.vb_town <= m.vb && m.vb <= m.vb_zones[1];
      if (!ok || !(m.sk >= 1 && m.sk <= 5.5 && m.vb >= 20 && m.vb <= 27 && m.fgeo >= 0.8 && m.fgeo <= 1.9)) fail(`climate of ${m.name}: ${JSON.stringify(m)}`);
    }
  }],
  ['a project with a value of the old maps gets a warning', (fail) => {
    const g = M.find((m) => m.name === 'Göteborg'), warn = (x) => x.messages.some((y) => y.code === 'site.climate' && y.type === 'warning');
    if (!warn(house(g, { windSpeed: 25 }))) fail('Göteborg with vb 25 m/s (EKS) gives no warning');
    if (warn(house(g))) fail('Göteborg with its own values gives a warning');
    if (!warn(house({ ...g, name: 'Visby', vb: 27 }, { snowLoad: 1 }))) fail('the older name Visby is not found');
  }],
  ['the energy rules of the project decide the limit', (fail) => {
    const m = M.find((x) => x.name === 'Kiruna'), a = house(m, { snowLoad: 3.5 }).physics, b = house(m, { snowLoad: 3.5, energyRules: 'bbr' }).physics;
    if (Math.abs(a.limit - (19 + 76 * 1.8)) > 1e-9 || b.limit !== 95) fail(`Kiruna: limits ${a.limit} and ${b.limit}`);
    if (!(a.EP > b.EP)) fail(`Kiruna: ${a.EP} at the site is not above ${b.EP} in the reference climate`);
    if (!(a.power > 0)) fail('no limit of the electric power named');
  }],
  ['the timber share of a gable counts the area up to the sloping ceiling', (fail) => {
    // by hand, the gable of the attic truss house (east2, 45 x 195): the triangle under the ceiling at 42 degrees, 3760 high at
    // the ridge: 3.76^2 / tan 42 = 15.70 m2, less two windows of 1.1 m2 = 13.50 m2. Timber: 40.03 m of studs, 7.9 m of
    // bottom plate, 2 m of sills and 3.2 m of noggins behind the sheet edges x 0.045 = 2.391; the sloping plates 7.9 x 0.0606 = 0.478; four header planks
    // (1.09 x 0.095) and two closers (1 x 0.045) at 45 and 95 of 195 mm = 0.140; together 3.01 / 13.50 = 22 %
    const wall = (/** @type {any} */ m, /** @type {string} */ id) => m.physics.elements.find((/** @type {any} */ e) => e.name.startsWith(`Wall ${id} `));
    const e = wall(run(project.storeyAndHalfAttic(), cat, rules).model, 'east2');
    if (!/timber 22 % \+/.test(e.detail)) fail(`storeyAndHalfAttic, east2: ${e.detail}, by hand 22 %`);
    for (const k of ['storeyAndHalfAttic', 'storeyAndHalfTie']) for (const bu of ['wall_standard_195', 'wall_double_crossed']) {
      const p = project[k](); p.building.buildUps.exterior = bu;
      for (const x of run(project.normalise(p), cat, rules).model.physics.elements.filter((/** @type {any} */ y) => /^Wall (east2|west2) /.test(y.name))) for (const s of x.detail.split('timber')[1].match(/\d+/g)) if (Number(s) > 35) fail(`${k}, ${bu}, ${x.name}: ${x.detail}`);
    }
  }],
];
