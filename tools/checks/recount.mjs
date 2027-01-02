// The list and the drawings counted again from the model: form tubes, sill anchors, gutter corners, sill seal, the origin
// of the setting out on an upper storey, the child safety catch by the fall, and the steps of the stairs and the roof.
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { settingOut } from '../../app/js/output/settingout.js';
import { deliveries } from '../../app/js/analysis/deliveries.js';

const of = (name, change = (/** @type {any} */ p, /** @type {any} */ B) => {}) => { const p = project[name](); change(p, p.building); return run(p, cat, rules); };
const count = (r, re) => r.shopping.filter((l) => re.test(l.id)).reduce((a, l) => a + l.count, 0), step = (r, re) => r.model.steps.find((s) => re.test(s)) ?? '';
const near = (a, b, d = 1) => Math.abs(a - b) <= d;

export const checks = [
  ['the roof hood of the sewage vent comes with the roof, the sewer under the floor with the foundation', (fail) => {
    for (const name of ['crawlHouse', 'basementHouse', 'referenceHouse']) {
      const S = deliveries(of(name), rules.deliveries, cat).stages, at = (re) => S.find((s) => s.goods.some((l) => re.test(l.id)))?.id;
      if (at(/^sewer_vent_hood/) !== 'roof') fail(`${name}: the hood comes with ${at(/^sewer_vent_hood/)}`);
      if (at(/^sewer_110/) !== 'foundation') fail(`${name}: the sewer comes with ${at(/^sewer_110/)}`);
    }
  }],
  ['the setting out of an upper storey counts from its own front left corner', (fail) => {
    for (const [name, front] of /** @type {[string, number][]} */ ([['overhangHouse', -3900], ['setbackHouse', -3600], ['twoStorey', -3600]])) {
      const m = of(name).model, L = m.layout, S = settingOut(m, { storey: 1, walls: true });
      if (!near(S.y0, front)) fail(`${name}: counted from y ${S.y0}, the front wall upstairs stands at ${front}`);
      // one wall by hand: the lowest y of its bottom plates
      const id = L.storeys[1].walls.find((w) => !L.exterior[w] && Math.abs(L.wallAxes[w].u[0]) > 0.5), ys = m.parts.filter((d) => d.role === ROLE.bottomPlate && d.element?.startsWith(`wall/${id}/`)).map((d) => d.mid[1] - Number(d.section.split('x')[1]) / 2);
      if (!S.y.some((q) => q.label.split(', ').includes(id) && near(q.v, Math.min(...ys) - front))) fail(`${name}: wall ${id} at ${Math.min(...ys) - front}, the plan says ${S.y.find((q) => q.label.includes(id))?.v}`);
    }
  }],
  ['a window high above the ground gets its child safety catch on the ground storey too', (fail) => {
    const m = of('basementHouse').model, says = m.messages.find((x) => x.code === 'windows.child')?.text ?? '';
    for (const id of ['w2', 'w3', 'w4', 'w5', 'w6']) if (!new RegExp(`\\b${id}\\b`).test(says)) fail(`${id}: no catch`);
    if (of('referenceHouse').model.messages.some((x) => x.code === 'windows.child')) fail('a catch at a low window');
  }],
  ['form tubes of 600 mm by the height of every pier', (fail) => {
    for (const [name, r] of /** @type {[string, any][]} */ ([['crawlHouse', of('crawlHouse')], ['a terrace high above the ground', of('basementHouse', (p, B) => { B.walls.find((w) => w.id === 'east').terrace = 3000; })], ['carport', of('carport')]])) {
      const piers = r.model.shapes.filter((d) => /^Concrete pier/.test(d.name)), need = piers.reduce((a, d) => a + Math.ceil((d.t - 1) / 600), 0);
      if (!piers.length || count(r, /^concrete_pier/) !== need) fail(`${name}: ${count(r, /^concrete_pier/)} tubes, ${need} for ${piers.length} piers`);
    }
  }],
  ['the anchors of a sill once, and sill seal under every plate on the slab', (fail) => {
    for (const name of ['basementHouse', 'crawlHouse']) { const r = of(name), n = r.model.shapes.filter((d) => d.hardware?.id === 'chemical_anchor').length; if (count(r, /^chemical_anchor/) !== n) fail(`${name}: ${count(r, /^chemical_anchor/)} anchors on the list, ${n} drawn`); }
    const m = of('referenceHouse').model, plates = m.parts.filter((d) => d.role === ROLE.bottomPlate && d.element?.startsWith('wall/')).reduce((a, d) => a + d.length, 0) / 1000, seal = m.quantities.get('sill_seal').amount;
    if (!near(seal, plates, 0.5)) fail(`sill seal ${seal.toFixed(1)} m, bottom plates on the slab ${plates.toFixed(1)} m`);
  }],
  ['gutters: a corner piece where two meet, an end cap at every other end', (fail) => {
    for (const [name, corners, ends] of /** @type {[string, number, number][]} */ ([['lGableHouse', 1, 6], ['hipHouse', 4, 0], ['lHouse', 6, 0], ['referenceHouse', 0, 4]])) {
      const r = of(name), c = count(r, /^gutter_corner/), e = count(r, /^gutter_end/);
      if (c !== corners || e !== ends) fail(`${name}: ${c} corners and ${e} end caps, by hand ${corners} and ${ends}`);
    }
  }],
  ['the step of the stairs describes the stair that is there', (fail) => {
    const shape = (kind, s) => of('twoStorey', (p, B) => { B.stairs = kind; B.storeys[0].stairs = { ...B.storeys[0].stairs, shape: s }; });
    for (const kind of ['glulam', 'cut']) for (const s of ['straight', 'quarter', 'winder']) {
      const r = shape(kind, s), m = r.model, n = (name) => m.parts.filter((d) => d.name === name && !d.of).length, T = step(r, /^Stairs/), name = `${kind}, ${s}`;
      if (!T.includes(`cut the ${n('Stair stringer (vangstycke)')} `)) fail(`${name}: not the number of stringers: ${T.slice(0, 200)}`);
      if (/cleat/.test(T) || /housing/.test(T) !== (kind === 'glulam') || /stair walls/.test(T) !== (kind === 'cut')) fail(`${name}: another way to carry the treads`);
      if (/the landing: (\d) posts/.exec(T)?.[1] !== (n('Stair landing post') ? String(n('Stair landing post')) : undefined)) fail(`${name}: the landing`);
      if (/winding treads/.test(T) !== n('Stair winder tread (vridet steg)') > 0) fail(`${name}: the winding treads`);
    }
    if (!/bought/.test(step(shape('bought', 'straight'), /^Stairs/))) fail('no step for a bought stair');
  }],
  ['the roof from the eaves up; barge boards where there are gables; the floor insulated under a closed roof', (fail) => {
    for (const name of ['referenceHouse', 'lGableHouse', 'bungalowTorsby', 'hipHouse']) {
      const T = step(of(name), /^Weather-tight/), at = ['råspont on', 'fascia', 'gutter brackets', 'eaves flashing (fotplåt)', 'underlay,', 'counter battens', 'concrete tiles', 'roof hoods'].map((x) => T.indexOf(x));
      if (at.some((x, i) => x < 0 || (i && x < at[i - 1]))) fail(`${name}: ${at} in ${T}`);
      if (/fascia and barge boards/.test(T) !== (name !== 'hipHouse')) fail(`${name}: barge boards`);
    }
    for (const r of [of('twoStorey'), of('twoStorey', (p) => { p.heated = false; })]) {
      if (/insulation/.test(step(r, /^Intermediate floor/))) fail('wool in the floor before the roof');
      if (!/between the joists of the intermediate floor/.test(step(r, /^Insulation/))) fail('the wool of the floor in no step');
    }
  }],
];
