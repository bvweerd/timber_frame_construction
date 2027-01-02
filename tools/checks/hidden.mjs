// What a change in the plan made unsafe or unbuildable without a word of it (review of 2027-01): each case stays reported, or built.
import { cat, rules, project, run } from './shared.mjs';
import { permitAreas } from '../../app/js/output/permitdoc.js';
import { brief } from '../../app/js/analysis/brief.js';
import { dxfBytes, planDxf } from '../../app/js/output/dxf.js';
import { volume } from '../../app/js/core/geometry.js';

/** @param {any} p */
const built = (p) => run(p, cat, rules).model;
/** @param {any} m @param {RegExp} re */
const use = (m, re) => m.strength.find((/** @type {any} */ x) => re.test(x.member))?.utilisation ?? 0;
/** @param {any} m */
const faults = (m) => m.messages.filter((/** @type {any} */ x) => /^check\./.test(x.code)).map((/** @type {any} */ x) => x.text);

export const checks = [
  ['studs taken out by pins: the studs beside them carry the wider strip, and the plate that fails is an error', (fail) => {
    const garage = () => { const p = project.garage(); Object.assign(p.site, { windSpeed: 26, terrain: 'I' }); return p; }, m0 = built(garage());
    for (const wall of ['east', 'north']) {
      const layer = m0.parts.map((/** @type {any} */ d) => (d.element ?? '').split('/')).find((/** @type {string[]} */ e) => e[0] === 'wall' && e[1] === wall && e[3] === 'stud')[2];
      const p = garage(); p.pins = [1177.5, 1777.5, 2377.5].map((u, i) => ({ id: `pin${i + 1}`, kind: 'stud.remove', wall, layer, u }));
      const m = built(p), re = new RegExp(`^Studs, wall ${wall}`);
      if (!(use(m, re) > 1 && use(m, re) > 1.5 * use(m0, re))) fail(`wall ${wall}: the studs beside three removed ones at ${use(m, re).toFixed(2)}, before at ${use(m0, re).toFixed(2)}`);
      if (wall === 'north' && !m.messages.some((/** @type {any} */ x) => x.code === 'pin.landing' && x.type === 'error')) fail('a truss on a plate without studs is no error');
    }
  }],
  ['a truss on the king stud beside an opening counts in the studs there', (fail) => {
    const p = project.referenceHouse(); p.site.snowLoad = 2; Object.assign(/** @type {any} */ (p.building.openings.find((o) => o.id === 'd2')), { width: 2600, centre: 1380 });
    const u = use(built(p), /^King and jack studs, wall north/); if (u < 0.9) fail(`the studs beside d2 at ${u.toFixed(2)}`);
  }],
  ['two purlins a side, a thick interior wall, a very low opening: every part fixed, none through another', (fail) => {
    const cases = /** @type {[string, () => any, (b: any) => void][]} */ ([
      ['two purlins', project.storeyAndHalfPurlins, (b) => { b.roof.purlins = 2; }], ['two purlins on a crawl space', project.storeyAndHalfPurlins, (b) => { b.roof.purlins = 2; b.foundation.kind = 'crawl'; }],
      ['interior walls of 120', project.storeyAndHalfPurlins, (b) => { b.buildUps.interior = 'interior_120'; }], ['a door of 400 × 300', project.lHouse, (b) => Object.assign(b.openings[0], { width: 400, height: 300 })],
    ]);
    for (const [name, make, edit] of cases) { const p = make(); edit(p.building); for (const x of faults(built(p))) fail(`${name}: ${x}`); }
  }],
  ['a set-back wall with nothing under it is one error, without screws into a rim joist that is not there', (fail) => {
    const p = project.setbackHouse(); p.building.buildUps.exterior = 'wall_unheated_95'; const m = built(p);
    if (!m.messages.some((/** @type {any} */ x) => x.code === 'storey.setback' && x.type === 'error')) fail('no error for the wall'); for (const x of faults(m)) fail(x);
  }],
  ['the areas of a smaller or an overhanging upper storey are its own', (fail) => {
    for (const [make, smaller] of /** @type {[() => any, boolean][]} */ ([[project.setbackHouse, true], [project.overhangHouse, false]])) {
      const r = run(make(), cat, rules), A = permitAreas(r.model.layout), b = brief(r), [g, u] = A.storeys.map((s) => s.bta);
      if ((u < g - 1) !== smaller || (u > g + 1) === smaller || A.bya < Math.max(g, u) - 0.1) fail(`${make.name}: ${g.toFixed(1)} + ${u.toFixed(1)} m², footprint ${A.bya.toFixed(1)}`);
      if (Math.abs(b.ground / b.area - g / (g + u)) > 0.02) fail(`${make.name}: ground storey ${b.ground.toFixed(1)} of ${b.area.toFixed(1)} m²`);
    }
  }],
  ['the loose-fill under a hip roof is drawn once', (fail) => {
    for (const make of [project.hipHouse, project.lHouse]) { const m = built(make()), v = m.shapes.filter((/** @type {any} */ s) => s.role === 'looseFill').reduce((/** @type {number} */ a, /** @type {any} */ s) => a + volume(s) / 1e9, 0), n = m.quantities.get('loose_fill_wool')?.amount ?? 0; if (v > n * 1.02 || v < n * 0.85) fail(`${make.name}: ${v.toFixed(1)} m³ drawn, ${n.toFixed(1)} m³ listed`); }
  }],
  ['the DXF has the openings of the ground storey only, in the code page it names', (fail) => {
    const p = project.twoStorey(); p.building.rooms[0].name = 'Kök åäö'; const m = built(p), dxf = planDxf(m), up = p.building.storeys[0].openings.map((/** @type {any} */ o) => o.id);
    for (const id of up) if (new RegExp(`^${id} \\d+x`, 'm').test(dxf)) fail(`opening ${id} of the upper storey is in the plan`);
    if (!dxf.includes('ANSI_1252')) fail('no code page'); const bytes = dxfBytes('Kök'); if (bytes.length !== 3 || bytes[1] !== 0xf6) fail(`ö became ${[...bytes]}`);
  }],
];
