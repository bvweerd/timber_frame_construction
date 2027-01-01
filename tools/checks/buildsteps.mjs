// The build sequence (generate/house/steps.js, core/steporder.js): nothing comes after what covers it, and a step names only
// what the building has – by its parts and its shopping list, not by its type.
import { cat, rules, project, run } from './shared.mjs';
import { sitePlan, siteProgress } from '../../app/js/analysis/progress.js';
import { STEP_ORDER, stepRank } from '../../app/js/core/steporder.js';
import { Builder } from '../../app/js/core/builder.js';

const templates = Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length && /** @type {any} */ (f)()?.building).map(([k, f]) => /** @type {[string, () => any]} */ ([k, f]));
/** A plot that falls 2 m from north to south. @param {any} p */
const SLOPE = (p) => { p.site = { ...p.site, floorLevel: p.building.foundation.kind === 'crawl' ? 131.8 : 131.2, plot: { width: 30000, depth: 36000, levels: { sw: 130, se: 130, ne: 132, nw: 132 } } }; };
const of = (make, change) => { const p = make(); change(p); return run(p, cat, rules); };
/** The templates, and buildings no template is: unheated ones and one on a crawl space with an upper storey. */
const buildings = () => [
  ...templates.map(([name, make]) => [name, () => run(make(), cat, rules)]),
  ...['referenceHouse', 'crawlHouse', 'twoStorey', 'lGableHouse', 'storeyAndHalf', 'extension'].map((n) => [`${n}, unheated`, () => of(project[n], (p) => { p.heated = false; })]),
  ['twoStorey on a crawl space', () => of(project.twoStorey, (p) => { p.building.foundation.kind = 'crawl'; })],
  ['referenceHouse with a stove', () => of(project.referenceHouse, (p) => { p.building.stove = { at: [0, 0] }; })],
  ['leanTo with a beam on posts', () => of(project.leanTo, (p) => { p.building.roof.leanSupport = 'posts'; })],
  ['leanTo with a wall of its own', () => of(project.leanTo, (p) => { p.building.roof.leanSupport = 'wall'; })],
  ['a slab with heavy posts', () => of(project.lGableHouse, (p) => { p.site.snowLoad = 3.5; })],
  ['leanTo with rafters', () => of(project.leanTo, (p) => { p.building.roof.structure = 'ridge_beam'; })],
  ...['referenceHouse', 'crawlHouse'].map((n) => [`${n} on a sloping plot`, () => of(project[n], (p) => { SLOPE(p); })]),
];

/** What a step may only say when it is there: [words, is it there?]. `list`: the ids and names of the shopping list. */
const NEEDS = /** @type {[RegExp, (m: any, list: string) => any][]} */ ([
  [/mineral wool|stone wool/i, (m, l) => /mineral_wool|stone_wool|loose_fill/.test(l)],
  [/vapour barrier|ångspärr/i, (m, l) => /vapour_barrier/.test(l)],
  [/loose-fill/i, (m, l) => /loose_fill/.test(l)],
  [/plasterboard on|the plasterboard|Finishing: plasterboard/i, (m, l) => /gypsum_13/.test(l)],
  [/ceiling batten|glespanel/i, (m, l) => /batten_28x70/.test(l)],
  [/wet rooms by/i, (m) => m.layout.wetRooms?.length],
  [/interior doors/i, (m, l) => /door_interior/.test(l)],
  [/windows/i, (m, l) => /window_/.test(l)],
  [/garage door/i, (m, l) => /garage_door/.test(l)],
  [/squash block/i, (m) => m.parts.some((d) => d.role === 'squashBlock')],
  [/ridge beam/i, (m) => m.parts.some((d) => d.role === 'ridgeBeam')],
  [/on the slab|in the slab|under the slab|over the slab/i, (m) => m.shapes.some((d) => d.role === 'slab')],
  [/crawl space/i, (m) => m.layout?.slab?.kind === 'crawl'],
  [/valley board|valley flashing/i, (m, l) => /valley_flashing/.test(l)],
  [/girder truss/i, (m, l) => /girder_truss/.test(l)],
  [/lay-on truss/i, (m, l) => /valley_truss/.test(l)],
  [/ledger/i, (m) => m.parts.some((d) => /^Ledger/.test(d.name))],
  [/existing/i, (m) => m.layout?.existing?.length],
  [/hold-down/i, (m, l) => /hold_down/.test(l)],
  [/gutter/i, (m, l) => /gutter/.test(l)],
  [/abutment flashing/i, (m, l) => /abutment_flashing/.test(l)],
  [/verge flashing/i, (m, l) => /verge_flashing/.test(l)],
  [/eaves ventilation|eaves vents/i, (m, l) => /eaves_vent/.test(l)],
  [/stairs \(trappa\)|the stairs opening/i, (m) => m.layout?.stairs || m.layout?.storeys?.some((s) => s.stairs)],
  [/chimney|wood stove/i, (m, l) => /wood_stove/.test(l)],
  [/perforated steel strap/i, (m, l) => /strap/.test(l)],
  [/basement/i, (m) => m.layout?.slab?.basement],
  [/heavy posts/i, (m) => m.layout?.slab?.across],
  [/behind the sheet edges/i, (m) => m.parts.some((d) => d.name === 'Noggin behind a sheet edge')],
  [/interior walls/i, (m) => Object.values(m.layout?.exterior ?? {}).some((x) => !x)],
]);
/** What a step must be about when it is there: [title, is it there?]. */
const MUST = /** @type {[RegExp, (m: any, list: string) => any][]} */ ([
  [/^Joints at the tops/, (m) => Object.values(m.layout?.wallJoints ?? {}).some((x) => x.top?.u.length)], [/steel straps \(hålband\) from the end studs/, (m) => Object.values(m.layout?.wallJoints ?? {}).some((x) => x.floorStraps)], [/^Pour: first mark the places of the anchor bolts/, (m) => m.layout?.slab?.anchors?.some((x) => x.kind === 'bolt')],
  [/^Garage door/, (m, l) => /garage_door/.test(l)],
  [/^Thickenings under the hold-downs/, (m) => m.layout?.slab?.pads?.some((p) => p.holdDown)],
  [/^Airtightness test/, (m, l) => /vapour_barrier/.test(l) && m.physics?.elements?.length], [/^Moisture check/, (m, l) => /vapour_barrier/.test(l)],
  [/^The existing building/, (m) => m.layout?.existing?.length], [/^Ledger on the existing wall/, (m) => m.parts.some((d) => /^Ledger on the existing wall/.test(d.name))],
  [/girder truss of the wing/, (m, l) => /(^|\s)girder_truss/.test(l)], [/lay-on trusses/, (m, l) => /valley_truss/.test(l)],
  [/valley flashing/, (m, l) => /valley_flashing/.test(l)], [/abutment flashing/, (m, l) => /abutment_flashing/.test(l)], [/verge flashing/, (m, l) => /verge_flashing/.test(l)],
  [/^Beam beside the existing wall/, (m) => m.parts.some((d) => /^Lean-to beam/.test(d.name))],
  [/^Wind bracing of the roof/, (m) => m.roofBracing], [/^Sloping plot/, (m) => m.layout?.ground], [/^Basement, walls/, (m) => m.layout?.slab?.basement],
  [/^Floors, paint and trim/, (m, l) => /gypsum_13/.test(l)], [/^Final inspection/, (m) => m.layout?.kind === 'house'],
]);
/** [this, comes before that]: only when both are there. */
const BEFORE = [['Weather-tight', 'Gutters and downpipes'], ['Weather-tight', 'The windows'], ['The windows', 'Insulation'], ['The windows', 'Cladding'], ['Stairs', 'Railings'], ['Floors', 'Heat source'], ['Noggins under the walls', 'Floor over the crawl space'], ['Noggins under the walls', 'Basement, floor of'], ['Intermediate floor', 'Joints at the intermediate floor'], ['Joints at the intermediate floor', 'Cladding'], ['Roof', 'Joints at the tops'], ['Joints at the tops', 'Ceiling: '], ['Joints at the tops', 'Insulation'], ['Joints at the tops', 'Weather-tight'], ['Stud ends', 'Walls'], ['Sloping plot', 'Excavation'], ['Excavation', 'Basement, footing'], ['Basement, footing', 'Basement, walls'], ['Basement, walls', 'Basement, floor:'], ['Basement, floor:', 'Basement, outside'], ['Basement, floor of', 'Walls'], ['Wind bracing', 'Roof'], ['Walls', 'Wind bracing'], ['Pads', 'Piers'], ['Beams', 'Rafters'], ['Rafters', 'Knee braces'], ['Knee braces', 'Roof boarding'], ['Roof boarding', 'Gutter'],
  ['Pipes under', 'Pour'], ['Pipes under', 'Floor over the crawl space'], ['Air duct of the wood stove', 'Pour'], ['Thickenings under', 'Reinforcement'], ['Edge and insulation', 'Reinforcement'],
  ['Pour', 'Walls'], ['Floor over', 'Walls'], ['Walls', 'Roof'], ['Roof', 'Weather-tight'], ['Ledger', 'Roof'], ['Way of the chimney', 'Weather-tight'], ['Weather-tight', 'Insulation'], ['Moisture check', 'Insulation'], ['Insulation', 'Airtightness test'],
  ['Ceiling: ', 'Airtightness test'], ['Sloping ceiling', 'Airtightness test'], ['Airtightness test', 'Interior walls'], ['Airtightness test', 'Service cavity'], ['Service cavity', 'Electrical rough-in'], ['Airtightness test', 'Ceiling battens'], ['Interior walls', 'Ceiling battens'],
  ['Weather-tight', 'Pipes and ducts inside'], ['Weather-tight', 'Heating pipes'], ['Interior walls', 'Pipes and ducts inside'], ['Heating pipes', 'Finishing'], ['Electrical rough-in', 'Finishing'], ['Finishing', 'Stairs'], ['Finishing', 'Floors'], ['Fire separation', 'Insulation'], ['Floors', 'Wood stove'], ['Floors', 'Final']];

const seen = new Map();
const each = (fn) => { for (const [name, make] of buildings()) { if (!seen.has(name)) { const r = make(); seen.set(name, { m: r.model, list: r.shopping.map((l) => `${l.id} ${l.name}`).join('\n') }); } const { m, list } = seen.get(name); fn(name, m, list); } };

export const checks = [
  ['the order: nothing is written after what covers it (pipes before the pour, the airtightness test before the interior walls)', (fail) => {
    each((name, m) => {
      const at = (w) => m.steps.findIndex((s) => s.startsWith(w));
      for (const [a, b] of BEFORE) if (at(a) >= 0 && at(b) >= 0 && at(a) > at(b)) fail(`${name}: "${a}" is step ${at(a) + 1}, after "${b}" (${at(b) + 1})`);
      if (m.steps.filter((s) => /^Pipes under/.test(s)).length > 1) fail(`${name}: two steps for the pipes under the floor`);
      if (m.stepIds?.length !== m.steps.length || m.stepIds.some((x, i) => i && stepRank(x) < stepRank(m.stepIds[i - 1]))) fail(`${name}: the steps are not in the order of core/steporder.js`);
    });
  }],
  ['a step names only what the building has, by its parts and its list; what needs a step has one', (fail) => {
    each((name, m, list) => {
      for (const s of m.steps) for (const [re, there] of NEEDS) { const x = s.match(re); if (x && !there(m, list)) fail(`${name}: "${s.split(':')[0].slice(0, 40)}" speaks of "${x[0]}", which it does not have`); }
      if (m.layout?.kind === 'house') for (const [re, there] of MUST) if (there(m, list) && !m.steps.some((s) => re.test(s))) fail(`${name}: no step says ${re.source}`);
    });
  }],
  ['a step written late lands at its place; one without a place is an error', (fail) => {
    const b = new Builder(cat, { groups: [], fastenerMaterial: 'zinc_plated' });
    b.step('walls', 'Walls'); b.step('pour', 'Pour'); b.step('dormers', 'A'); b.step('dormers', 'B'); b.step('pipes_slab', 'Pipes');
    if (b.steps.join() !== 'Pipes,Pour,Walls,A,B') fail(b.steps.join());
    let thrown = false; try { b.step('no_such_step', 'x'); } catch { thrown = true; } if (!thrown) fail('a step without a place is taken');
    if (new Set(STEP_ORDER).size !== STEP_ORDER.length) fail('a step has two places');
  }],
  ['ticks saved in the old order stay on their own step; the tick of a step that is gone is kept and shown', (fail) => {
    // as they were saved before the steps got a fixed place (referenceHouse)
    const old = { pour: 'pour|order the concrete', walls: 'walls|build each wall', pipes: 'pipes under the floor|before the insulation', ceiling: 'ceiling|vapour barrier under', fin: 'finishing|plasterboard on the' };
    const p = project.referenceHouse(); p.progress = { steps: Object.fromEntries(Object.values(old).map((k, i) => [k, { at: `2026-05-0${i + 1}`, sig: 'x' }])) };
    const q = project.normalise(JSON.parse(JSON.stringify(p))), x = siteProgress(sitePlan(run(q, cat, rules), rules.deliveries, cat), q.progress);
    const done = x.steps.filter((s) => s.done).map((s) => `${s.text.split(':')[0]} ${s.at.slice(-1)}`).sort().join();
    if (done !== 'Ceiling 4,Finishing 5,Pour 1,Walls 2') fail(`done: ${done}`);
    if (!JSON.stringify(x.gone).includes('pipes under the floor')) fail('the tick of the old pipes step is lost');
  }],
];
