// The climate impact of the materials (analysis/carbon.js, rules/carbon.yaml).
import { cat, rules, project, run } from './shared.mjs';
import { carbon, uncounted } from '../../app/js/analysis/carbon.js';
import { carbonTable } from '../../app/js/output/carbontable.js';
import { normalise } from '../../app/js/core/project.js';
import { brief } from '../../app/js/analysis/brief.js';

const R = rules.carbon, near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const templates = () => Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length).map(([k, f]) => { try { return /** @type {[string, any]} */ ([k, f()]); } catch { return /** @type {[string, any]} */ ([k, null]); } }).filter(([, p]) => p?.building);
const line = (id, count) => ({ kind: 'material', id, name: id, count, price: 100 });
const of = (shopping, sections = [], shapes = []) => carbon({ cutting: { sections }, shopping, model: { shapes } }, R, cat, 100);

export const checks = [
  ['boards from the own stock count as much as bought ones', (fail) => {
    const p = project.referenceHouse(), kg = (r) => r.carbon.rows.find((x) => x.key === 'timber:structural').kg, was = run(p, cat, rules), sec = was.cutting.sections.find((s) => s.group === 'structural');
    p.purchase = { stock: [{ id: 's1', group: sec.group, section: sec.section, length: 5400, count: 999 }] };
    const now = run(p, cat, rules); if (now.cutting.sections.find((s) => s.key === sec.key).boughtM !== 0 || Math.abs(kg(now) - kg(was)) > 0.1 * kg(was)) fail(`${kg(was)} kg became ${kg(now)}`);
  }],
  ['every factor has a source, a value and an honest mark, every product a factor or none, and exists in the catalogue', (fail) => {
    if (!R.date || !R.source) fail('the date or the source is missing');
    for (const [id, f] of Object.entries(R.factors)) {
      // an entry of Boverket was read in its workbook and names its id; the EPDs were not read on their own page
      if (!(f.co2e > 0) || !f.source || !(f.kind === 'boverket' ? /^6\d{9}$/.test(f.id) && f.conservative && f.verify === undefined : f.kind === 'epd' && f.verify === true)) fail(`factor ${id}`);
      if (f.conservative && !near(f.conservative, f.co2e * 1.25, 0.01)) fail(`factor ${id}: Boverket's conservative value is 1.25 × the typical one`);
    }
    for (const [id, d] of Object.entries(R.products)) {
      if (!cat.material(id) && !cat.item(id)) fail(`product ${id} is not in the catalogue`);
      if (d.factor && !R.factors[d.factor]) fail(`product ${id}: factor ${d.factor}`);
      if (!R.groups[d.group]) fail(`product ${id}: group ${d.group}`);
      if ((d.kg || d.kg_each || d.kg_m2) && !d.basis && !d.stand_in) fail(`product ${id}: a mass without its basis`);
      const ways = ['mm', 'm3', 'section', 'kg', 'kg_each', 'kg_m2', 'model'].filter((k) => d[k]);
      if (ways.length !== 1) fail(`product ${id}: mass by ${ways.join(', ') || 'nothing'}`);
      const unit = cat.material(id)?.unit;
      if ((d.mm && unit !== 'm2') || (d.m3 && unit !== 'm3')) fail(`product ${id} is counted in ${unit}`);
    }
    for (const [g, f] of Object.entries(R.timber)) if (!cat.group(g) || !R.factors[f]) fail(`timber group ${g}`);
  }],
  ['units: m³, m², metres, pieces and the size of a window become kg (calculated by hand)', (fail) => {
    const C = of([line('concrete_c25', 10), line('eps_s100_100', 100), line('gypsum_13', 10), line('mineral_wool_195', 10), line('roof_boarding_23', 1000), line('casing_inside', 10), line('concrete_tile', 1000),
      line('rebar_12', 10), line('window_house:1000x1200', 2), line('window_house:2000x1000', 1)], [{ group: 'structural', section: '45x195', boughtM: 100, price: 1 }]);
    const want = {
      concrete_c25: [23500, 2420.5],               // 10 m³ × 2350; × 0.103
      eps_s100_100: [144, 460.8],                  // 100 × 0.72 m² × 0.1 m × 20 kg/m³; × 3.2
      gypsum_13: [287.55, 65.274],                 // 10 × 3.24 m² × 0.0125 m × 710; × 0.227
      mineral_wool_195: [96.2676, 85.678],         // 10 × 2.64 m² × 0.195 m × 18.7; × 0.89
      roof_boarding_23: [1048.8, 77.0868],         // 1000 m × 0.023 × 0.095 × 480; × 0.0735
      casing_inside: [7.0963, 0.52158],               // 10 × 2.2 m × 0.012 × 0.056 × 480
      concrete_tile: [4050, 729],                  // 1000 × 4.05; × 0.18
      rebar_12: [53.28, 31.755],                   // 10 × 6 m × 0.888; × 0.596
      window_house: [172.48, 396.704],             // (2 × 1.2 + 2) m² × 39.2; × 2.3
      'timber:structural': [421.2, 30.9582],       // 100 m × 0.045 × 0.195 × 480; × 0.0735
    };
    for (const [id, [kg, co2e]] of Object.entries(want)) { const r = C.rows.find((x) => x.key === id); if (!r || !near(r.kg, kg) || !near(r.co2e, co2e)) fail(`${id}: ${r?.kg} kg, ${r?.co2e} kg CO2e instead of ${kg}, ${co2e}`); }
    const total = Object.values(want).reduce((s, [, x]) => s + x, 0);
    if (!near(C.total, total) || !near(C.perM2, total / 100) || C.covered !== 1 || C.missing.length) fail(`total ${C.total} instead of ${total}`);
    if (!near(C.groups.reduce((s, g) => s + g.co2e, 0), C.total)) fail('the groups are not the total');
  }],
  ['a material without a factor is reported with its mass, never 0 in silence', (fail) => {
    const C = of([line('concrete_c25', 1), line('tile_adhesive', 10), line('geotextile', 2), line('sewer_110_3000', 3), line('pex_roll_50', 1), line('something_new', 1), line('garage_door:2400x2100', 1)], [{ group: 'treated', section: '45x145', boughtM: 10, price: 100 }]);
    const m = (id) => C.missing.find((r) => r.key === id);
    if (!near(m('tile_adhesive')?.kg, 200) || !near(m('timber:treated')?.kg, 39.15)) fail('the mass of a material without a factor');
    if (!m('something_new') || !m('geotextile') || !m('garage_door')) fail('a line without a factor is not reported');
    if (C.missing.filter((r) => r.key.startsWith('together:')).length !== 1) fail('the installations are not one line');
    if (C.unweighed !== 4 || !near(C.covered, 2350 / (2350 + 200 + 39.15)) || !near(C.priceMissing, 7 / 8)) fail(`coverage ${C.covered}, ${C.unweighed} without a mass, ${C.priceMissing} of the price`);
    if (C.total !== C.rows.reduce((s, r) => s + r.co2e, 0) || C.rows.length !== 1) fail('a missing factor is in the total');
  }],
  ['a comparison names what only one of the two leaves out; a wall without a point still gives a message, no crash', (fail) => {
    const tiles = project.referenceHouse(), a = brief(run(tiles, cat, rules)).carbon, cut = structuredClone(R); cut.products.shingles = undefined;
    const p = project.referenceHouse(); p.building.roof.covering = 'shingles'; const res = run(p, cat, rules), c = brief(res).carbon;
    if (uncounted(a, a).here.length || uncounted(a, a).there.length || uncounted(c, a).here.length) fail(`shingles have a factor: ${uncounted(c, a).here}`);
    const left = brief({ ...res, carbon: carbon(res, cut, cat, c.total / c.perM2) }).carbon, u = uncounted(left, a);
    if (!u.here.some((n) => /shingle/i.test(n)) || !uncounted(a, left).there.some((n) => /shingle/i.test(n))) fail(`the roof covering is not named: ${JSON.stringify(u)}`);
    const broken = project.referenceHouse(); delete broken.building.walls[0].a;
    try { if (!run(normalise(broken), cat, rules).model.messages.some((m) => m.type === 'error')) fail('no message for a wall without a point'); } catch (e) { fail(`a wall without a point: ${e.message}`); }
  }],
  ['every template: a plausible total, every line counted or reported, the trusses weighed', (fail) => {
    for (const [name, p] of templates()) {
      const res = run(p, cat, rules), C = res.carbon, b = brief(res);
      if (!(C.total > 0) || !(C.perM2 > 0) || C.perM2 > 400 || [...C.rows, ...C.missing].some((r) => Number.isNaN(r.kg) || Number.isNaN(r.co2e))) fail(`${name}: ${C.total} kg, ${C.perM2} per m²`);
      if (p.kind === 'house' && (C.perM2 < 60 || C.covered < 0.8)) fail(`${name}: ${C.perM2} per m², covers ${C.covered}`);
      const price = [...C.rows, ...C.missing].reduce((s, r) => s + r.price, 0);
      if (Math.abs(price - res.costs.total) > 5) fail(`${name}: lines for ${price} kr of ${res.costs.total} kr`);
      if (b.carbon?.total !== C.total) fail(`${name}: not in the brief`);
      if (C.missing.some((r) => r.key === 'trusses')) fail(`${name}: trusses without a mass`);
      const T = C.rows.find((r) => r.key === 'trusses'), n = res.shopping.filter((l) => R.products[l.id.split(':')[0]]?.model).reduce((s, l) => s + l.count, 0);
      if (T && !(T.kg / n > 15 && T.kg / n < 400)) fail(`${name}: a truss of ${T.kg / n} kg`);
    }
  }],
  ['the reference house: concrete first; the table names the total, what is missing and the sources', (fail) => {
    const res = run(project.referenceHouse(), cat, rules), C = res.carbon, html = carbonTable(res, R, (s) => s);
    if (C.rows[0].key !== 'concrete_c25' || C.rows[1].key !== 'eps_s100_100') fail(`largest: ${C.rows[0].key}, ${C.rows[1].key}`);
    for (const x of ['Not in the total', 'not a climate declaration', 'Installations', 'to verify', 'NEPD-4342-3573']) if (!html.includes(x)) fail(`the table lacks "${x}"`);
    for (const f of Object.values(R.factors)) for (const u of f.source.match(/https:\/\/[^\s,;()]+/g) ?? []) if (C.rows.some((r) => R.factors[r.factor] === f) && !html.includes(`href="${u.replace(/&/g, '&amp;')}"`)) fail(`the link ${u} is broken`);
    const without = { ...R, factors: { ...R.factors, eps: { ...R.factors.eps, co2e: 1.6 } } }, half = carbon(res, without, cat, C.area);
    if (!near(C.total - half.total, C.rows.filter((r) => r.factor === 'eps').reduce((s, r) => s + r.co2e, 0) / 2)) fail('a factor does not carry through');
  }],
];
