// Water, sewage and ventilation (generate/house/services.js, risers.js, pipes.js, ducts.js).
import { cat, project, rules, run } from './shared.mjs';
import { permitSitePlan } from '../../app/js/output/permitsite.js';
import { friction } from '../../app/js/generate/house/waterpressure.js';
import { all, find, outline3d, setPoint } from '../../app/js/core/objects.js';
import { applyAction, applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { furnished, insidePoly } from '../../app/js/core/furnishplan.js';
import { airPlan, radiatorPlan, sewagePlan } from '../../app/js/output/servicesplan.js';

const V = rules.services, HOUSES = ['bungalowTorsby', 'referenceHouse', 'crawlHouse', 'hipHouse', 'annex', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'storeyAndHalfAttic'];
const build = (make, change = (/** @type {any} */ _p) => {}) => { const p = project[make](); change(p); const r = run(p, cat, rules); return { p, m: r.model, s: r.model.layout.services }; };
const meets = (a, b, by = 1) => a[0] < b[2] - by && a[2] > b[0] + by && a[1] < b[3] - by && a[3] > b[1] + by;
const count = (m, re) => m.items.filter((x) => re.test(x.id)).reduce((s, x) => s + x.count, 0);
/** The nearest member (box in the plan) to an upright pipe between two levels. */
const nearest = (m, at, z0, z1) => {
  let best = { mm: Infinity, name: '' };
  for (const d of [...m.parts, ...m.shapes.filter((x) => /^truss/.test(x.role))]) {
    if (['roofBoarding', 'floorBoard', 'floorSheet', 'claddingBoard'].includes(d.role)) continue;
    const q = [...d.bottom, ...d.top], z = q.map((p) => p[2]); if (Math.max(...z) < z0 || Math.min(...z) > z1) continue;
    const e = [0, 1].map((k) => Math.max(Math.min(...q.map((p) => p[k])) - at[k], 0, at[k] - Math.max(...q.map((p) => p[k])))), mm = Math.hypot(...e); if (mm < best.mm) best = { mm, name: d.name };
  }
  return best;
};

export const checks = [
  ['services: every drain gets to the main with a fall, at 45° at most, under the slab, and there is a vent through the roof', (fail) => {
    for (const make of HOUSES) {
      const { m, s } = build(make); if (!s?.sewer) { fail(`${make}: no sewage`); continue; }
      const low = [0, 1].flatMap((k) => (m.layout.storeys[k] ? furnished(m.layout, k).rooms : [])).flatMap((r) => r.pieces).filter((f) => f.kind === 'wc').length;
      const wcs = [...s.sewer.branches, ...s.sewer.upper].filter((x) => x.kind === 'wc'); if (wcs.length !== low) fail(`${make}: ${wcs.length} WC drains for ${low} WCs`);
      const M = s.sewer.main, u = [M[1][0] - M[0][0], M[1][1] - M[0][1]], l = Math.hypot(...u);
      for (const b of s.sewer.branches) { const n = b.pts.length; if (n < 2) continue; const v = [b.pts[n - 1][0] - b.pts[n - 2][0], b.pts[n - 1][1] - b.pts[n - 2][1]], c = (v[0] * u[0] + v[1] * u[1]) / (Math.hypot(...v) * l); if (c < 0.7) fail(`${make}: ${b.name} joins the main at ${Math.round((Math.acos(c) * 180) / Math.PI)}°`); }
      for (const d of s.shapes.filter((x) => x.role === 'sewer' && /main|branch/i.test(x.name))) if (d.n[2] > -V.sewer.fall_range[0] / 2 || d.n[2] < -V.sewer.fall_range[1] * 1.1) fail(`${make}: ${d.name} falls ${(-d.n[2] * 1000).toFixed(1)} ‰`);
      if (!s.stack || !m.shapes.some((x) => x.role === 'roofHood' && /vent through/.test(x.name))) fail(`${make}: no vent through the roof`);
      if (count(m, /^sewer_vent_hood$/) !== 1 || !count(m, /^sewer_110/) || !count(m, /^floor_drain/)) fail(`${make}: the sewage is not on the list`);
      if (m.messages.some((x) => x.type === 'error')) fail(`${make}: ${m.messages.find((x) => x.type === 'error').text}`);
    }
  }],
  ['services: what goes up is clear of every member; where it passes a room it stands in a shaft, clear of doors and furniture', (fail) => {
    for (const make of HOUSES) {
      const { m, s } = build(make), top = m.layout.storeys.length - 1;
      for (const p of s.points.filter((x) => x.id === 'stack' || x.id === 'hood')) { const q = nearest(m, p.at, p.id === 'hood' ? (top ? m.layout.storeys[1].z : m.layout.zTop ?? 2500) + 40 : 60, 1e5); if (q.mm < p.d / 2) fail(`${make}: ${p.name} ${Math.round(q.mm)} mm from ${q.name}`); }
      if (s.points.filter((x) => x.id === 'stack').length !== 1) fail(`${make}: stack`);
      for (let k = 0; k <= top; k++) if (!s.shafts.some((x) => x.storey === k && meets(x.box, [s.stack.at[0] - 5, s.stack.at[1] - 5, s.stack.at[0] + 5, s.stack.at[1] + 5]))) fail(`${make}: no shaft around the stack on storey ${k}`);
      for (const x of s.shafts) for (const r of furnished(m.layout, x.storey).rooms) for (const f of r.pieces) if (f.kind !== 'turn' && meets(f.box, x.box)) fail(`${make}: ${f.kind} stands in the shaft`);
      if (count(m, /^shaft_hatch$/) !== s.shafts.length) fail(`${make}: hatches of the shafts`);
    }
  }],
  ['services: ventilation: supply and exhaust in balance, at least 0.35 l/s m², a valve in every room that needs one, all connections', (fail) => {
    for (const make of HOUSES) for (const system of ['ftx', 'exhaust']) {
      const { m, s } = build(make, (p) => { p.site.ventilation = system; }), a = s.air, sum = (k) => a.rooms.filter((x) => x.kind === k).reduce((t, x) => t + x.q, 0); if (!a) { fail(`${make}: no ventilation`); continue; }
      if (a.total < rules.physics.ventilation.min_flow * a.area - 0.1 || Math.abs(sum('exhaust') - a.total) > 0.5) fail(`${make}: ${a.total} l/s`);
      const has = (id) => s.points.some((x) => x.id === id);
      for (const k of m.layout.storeys.keys()) for (const r of furnished(m.layout, k).rooms) {
        if (/bath|wc|laundry/.test(r.room.type) && !has(`exhaust:${r.room.id}`)) fail(`${make}: no exhaust in ${r.room.name}`);
        if (r.room.type === 'bedroom' && !(system === 'ftx' ? has(`supply:${r.room.id}`) : s.points.some((x) => x.id.startsWith(`vent:${r.room.id}:`)))) fail(`${make} ${system}: no fresh air in ${r.room.name}`);
      }
      for (const p of s.points.filter((x) => /^(supply|exhaust):/.test(x.id))) { const r = m.layout.storeys[p.storey].rooms.find((x) => x.id === p.id.split(':')[1]); if (!insidePoly(p.at, r.poly)) fail(`${make}: the valve ${p.id} is outside its room`); }
      if (system === 'ftx' && (Math.abs(sum('supply') - a.total) > 0.5 || !has('intake') || Object.keys(a.unit.connections).length !== 4 || count(m, /^ftx_unit$/) !== 1)) fail(`${make}: the FTX unit is not complete`);
      if (count(m, /^air_valve/) !== s.points.filter((x) => /^(supply|exhaust):/.test(x.id)).length) fail(`${make}: valves on the list`);
      for (const k of m.layout.storeys.keys()) for (const svg of [airPlan(m, k), sewagePlan(m, k)]) if (/NaN|undefined/.test(svg)) fail(`${make}: a plan with NaN`);
    }
  }],
  ['services: the user moves, removes and adds points; a place that does not fit stays and is named', (fail) => {
    const base = build('bungalowTorsby'), P = structuredClone(base.p), c = { project: P, rules, layout: base.m.layout, lang: 'en', open: new Set() }, pt = (s, id) => s.points.find((x) => x.id === id);
    const again = () => { const r = run(P, cat, rules).model; c.layout = r.layout; return r; };
    for (const x of base.s.points) { const f = find(P, { kind: 'service', id: x.id }); if (!f || f.storey !== x.storey) fail(`${x.id} is not found on its storey`); else if (!outline3d(f, c.layout).length || !objectHtml(c, { kind: 'service', id: x.id }).includes('data-f="pointX"')) fail(`${x.id}: no view or no fields`); }
    if (all(P).some((x) => x.kind === 'service')) fail('points are not in the list of the plan');
    const bed = base.s.points.find((x) => x.id.startsWith('supply:')).id, sel = { kind: 'service', id: bed }, was = pt(base.s, bed).at;
    setPoint(P.building, bed, { at: [was[0] + 230, was[1] + 110] }); applyField(c, sel, 'pointQ', 6); let m = again(), now = pt(m.layout.services, bed);
    if (now.at[0] !== was[0] + 230 || now.at[1] !== was[1] + 110 || now.q !== 6 || !now.own) fail(`the valve is at ${now.at} with ${now.q} l/s`);
    const other = m.layout.services.air.rooms.filter((x) => x.kind === 'supply').reduce((s, x) => s + x.q, 0); if (Math.abs(other - m.layout.services.air.total) > 0.5) fail('the other valves do not take the rest');
    applyAction(c, sel, 'point-off'); m = again(); if (pt(m.layout.services, bed)) fail('the valve is still there');
    applyField(c, { kind: 'room', id: bed.split(':')[1] }, 'valve-supply', true); m = again(); if (!pt(m.layout.services, bed)) fail('the valve did not come back');
    const joist = m.parts.find((d) => d.role === 'ceilingJoist') ?? m.shapes.find((d) => d.role === 'trussBottomChord'), on = [0, 1].map((k) => joist.bottom.reduce((s, p) => s + p[k], 0) / joist.bottom.length);
    setPoint(P.building, 'stack', { at: on }); m = again(); if (pt(m.layout.services, 'stack').at.some((v, k) => Math.abs(v - on[k]) > 1)) fail('the stack was moved'); if (!m.messages.some((x) => x.type === 'warning' && x.code === 'services.stack')) fail('no warning for a stack through a joist');
    applyAction(c, { kind: 'service', id: 'stack' }, 'point-auto'); if (P.building.services?.points?.stack) fail('the app does not find its own place again');
    const side = build('bungalowTorsby', (p) => { p.building.services = { side: 'n' }; }).s.sewer.side; if (side !== 'n') fail(`the sewage leaves at ${side}`);
    if (build('bungalowTorsby', (p) => { p.building.installations = false; }).s) fail('installations: false is not respected');
  }],
  ['services: the cooker hood hangs over the hob; its duct goes clear of the timber through the roof, to the unit, or is left out', (fail) => {
    for (const make of HOUSES) for (const mode of ['', 'unit', 'recirculate', 'none']) {
      const { m, s } = build(make, (p) => { p.building.services = { cooker: mode || undefined }; if (mode === 'unit') p.site.ventilation = 'ftx'; }), X = s.cooker, name = `${make} ${mode || 'roof'}`;
      if (m.messages.some((x) => x.type === 'error')) fail(`${name}: ${m.messages.find((x) => x.type === 'error').text}`);
      if (mode === 'none') { if (X || count(m, /^cooker_/)) fail(`${name}: a hood all the same`); continue; }
      const k = X.storey, f = furnished(m.layout, k).rooms.find((r) => r.room.id === X.room.id).pieces.find((x) => x.kind === 'kitchen').box;
      if (X.at[0] < f[0] - 1 || X.at[0] > f[2] + 1 || X.at[1] < f[1] - 1 || X.at[1] > f[3] + 1) fail(`${name}: the hood is not over the kitchen units`);
      const roofs = m.shapes.filter((x) => x.role === 'roofHood' && /cooker/.test(x.name)).length;
      if (mode === '') {
        if (!X.up || !roofs || !count(m, /^cooker_roof_hood$/) || !count(m, /^duct_fire_insulation_m$/)) { fail(`${name}: no duct through the roof`); continue; }
        const q = nearest(m, X.up.at, (m.layout.storeys[k].z ?? 0) + m.layout.storeys[k].H, 1e5); if (q.mm < X.up.d / 2) fail(`${name}: the duct is ${Math.round(q.mm)} mm from ${q.name}`);
        if (k < m.layout.storeys.length - 1 && !s.shafts.some((x) => x.storey > k && meets(x.box, [X.up.at[0] - 5, X.up.at[1] - 5, X.up.at[0] + 5, X.up.at[1] + 5]))) fail(`${name}: no shaft upstairs`);
        if (s.air.hood && Math.hypot(...[0, 1].map((i) => s.air.hood[i] - X.up.at[i])) < 250) fail(`${name}: two hoods on one place`);
      } else if (roofs || (mode === 'unit') !== !!X.net) fail(`${name}: roof hoods ${roofs}, duct to the unit ${!!X.net}`);
      if (mode === 'unit' && /NaN|undefined/.test(airPlan(m, k))) fail(`${name}: a plan with NaN`);
    }
    const warn = build('referenceHouse', (p) => { p.building.services = { cooker: 'unit' }; }).m.messages; if (!warn.some((x) => x.type === 'warning' && /exhaust air heat pump/.test(x.text))) fail('a hood on an exhaust air heat pump is not named');
  }],
  ['services: heating: every room gets its heat, radiators on a free wall, a towel radiator in every bathroom, pipes to all of them', (fail) => {
    for (const make of HOUSES) for (const floor of [false, true]) {
      const { p, m, s } = build(make, (q) => { if (floor) q.building.floorHeating = { ground: true, upper: true }; }), H = s.heating, name = `${make}${floor ? ' floor heating' : ''}`, el = p.site.heating === 'direct_electric';
      if (!H) { fail(`${name}: no heating`); continue; }
      for (const k of m.layout.storeys.keys()) {
        const warm = new Set(m.layout.heating.filter((x) => x.storey === k).flatMap((x) => x.rooms.map((r) => r.id)));
        for (const r of furnished(m.layout, k).rooms) {
          const l = H.radiators.filter((x) => x.room === r.room.id), t = H.towels.filter((x) => x.room === r.room.id), said = m.messages.some((x) => x.code === `services.radiator:${r.room.id}`);
          if (warm.has(r.room.id) && l.length) fail(`${name}: a radiator on a heated floor, ${r.room.name}`);
          if (!warm.has(r.room.id) && /bedroom|living|office/.test(r.room.type) && !l.length && !said) fail(`${name}: ${r.room.name} is cold`);
          if (l.length && l.reduce((q, x) => q + x.w, 0) < l.reduce((q, x) => q + x.need, 0) * 0.94 && !said) fail(`${name}: ${r.room.name} gets too little and nobody says so`);
          if (/^bathroom/.test(r.room.type) && t.length !== 1 && !m.messages.some((x) => x.code === `services.towel:${r.room.id}`)) fail(`${name}: no towel radiator in ${r.room.name}`);
          for (const x of [...l, ...t]) {
            if (!insidePoly(x.at, r.net)) fail(`${name}: ${x.id} is outside its room`);
            const e = (el && x.id.startsWith('radiator') ? 1000 : x.len) / 2 - 5, box = [0, 1].map((i) => x.at[i] - Math.abs(x.t[i]) * e).concat([0, 1].map((i) => x.at[i] + Math.abs(x.t[i]) * e));
            for (const f of r.pieces) if (['shower', 'tub', 'kitchen', 'basin', 'fridge', 'wardrobe'].includes(f.kind) && meets(f.box, box, 0)) fail(`${name}: ${x.id} hangs in the ${f.kind}`);
          }
        }
      }
      if (el ? H.runs || count(m, /^heating_(rir|main)/) : [...H.radiators, ...H.towels].some((x) => !H.runs.some((r) => r.id === x.id)) || !count(m, /^heating_main_m$/)) fail(`${name}: pipes`);
      if (floor && !el && m.layout.heating.some((x) => !H.mains.some((q) => q.what === `floor heating, ${x.where}`))) fail(`${name}: no mains to the floor heating`);
      if (count(m, /^radiator_(22|el)_/) !== H.radiators.length || count(m, /^towel_radiator/) !== H.towels.length) fail(`${name}: the list`);
      for (const k of m.layout.storeys.keys()) if (/NaN|undefined/.test(radiatorPlan(m, k))) fail(`${name}: a plan with NaN`);
    }
    const P = project.bungalowTorsby(), c = { project: P, rules, lang: 'en', open: new Set(), layout: run(P, cat, rules).model.layout }, first = c.layout.services.heating.radiators[0], sel = { kind: 'service', id: first.id }, again = () => (c.layout = run(P, cat, rules).model.layout).services.heating;
    applyField(c, sel, 'pointLen', '1000'); if (again().radiators.find((x) => x.id === first.id).len !== 1000) fail('the length of the user is not kept');
    applyField(c, { kind: 'room', id: first.room }, 'valve-radiator', false); if (again().radiators.some((x) => x.room === first.room)) fail('the radiators of the room did not go'); applyField(c, { kind: 'room', id: first.room }, 'valve-radiator', true); if (!again().radiators.some((x) => x.room === first.room)) fail('the radiator did not come back');
    const tow = again().towels[0]; setPoint(P.building, tow.id, { at: tow.at.map((x, i) => x + 200 * tow.t[i]) }); const now = again().towels[0]; if (Math.abs(now.at[0] - tow.at[0] - 200 * tow.t[0]) > 2 || Math.abs(now.at[1] - tow.at[1] - 200 * tow.t[1]) > 2) fail(`the towel radiator is at ${now.at}`);
    applyAction(c, { kind: 'service', id: tow.id }, 'point-off'); if (again().towels.length) fail('the towel radiator is still there');
  }],
  ['a drain upstairs over a joist goes down beside it, in the next bay', (fail) => {
    const m = run(project.twoStorey(), cat, rules).model, said = m.messages.filter((x) => x.code === 'services.joist');
    if (!said.some((x) => /goes down beside it in the next bay \(WC \d+ mm/.test(x.text))) fail(`not shifted: ${said.map((x) => x.text).join(' | ')}`);
    if (said.some((x) => /Shift the fixture/.test(x.text))) fail('still over a joist');
  }],
];

checks.push(['a bathroom with a shower and a bathtub: both placed, one floor drain at the shower, the tub on its own drain, hot and cold water to the tub too', (fail) => {
  const p = project.referenceHouse(); for (const r of p.building.rooms) if (/^bathroom/.test(r.type)) r.bath = 'both';
  const m = run(p, cat, rules).model, V = m.layout.services, bath = p.building.rooms.find((r) => /^bathroom/.test(r.type));
  const drains = V.sewer.fixtures?.filter((x) => x.room?.id === bath.id && x.kind === 'floor drain') ?? V.points.filter((x) => x.id.startsWith(`drain:${bath.id}:floor-drain`));
  if (drains.length !== 1) fail(`${drains.length} floor drains in the bathroom`);
  if (!V.points.some((x) => x.id === `drain:${bath.id}:bath`)) fail('the bathtub has no drain of its own');
  if (!m.layout.services.sewer.branches?.some((x) => x.kind === 'bath')) fail('no branch to the bathtub');
  const tub = V.water.runs.filter((r) => r.tap === 'tub'), shower = V.water.runs.filter((r) => r.tap === 'shower');
  if (tub.length !== 1 || !tub[0].hot || !shower.length) fail(`taps: ${tub.length} to the tub, ${shower.length} to the shower`);
  const small = project.twoStorey(); for (const r of small.building.rooms) if (/^bathroom/.test(r.type)) r.bath = 'both';
  if (!run(small, cat, rules).model.messages.some((x) => x.code === 'room.bath')) fail('a bathroom too small for both says nothing');
}]);

checks.push(['tap water: the pressure at every tap from the connection, the friction of the pipes and the height; a low pressure is said', (fail) => {
  const m = run(project.twoStorey(), cat, rules).model, P = m.layout.services.water.pressure;
  if (!P || !(P.lowest > 0 && P.lowest < P.street)) fail(`pressure ${JSON.stringify(P)}`);
  const r = structuredClone(rules); r.services.water.pressure.street_kpa = 120;
  const low = run(project.twoStorey(), cat, r).model;
  if (!low.messages.some((x) => x.code === 'services.pressure')) fail('120 kPa in the street gives no warning');
  // 0.2 l/s through 10 m of PEX 16 (11.6 inside): about 4 kPa per m by the tables of the makers
  const kpa = friction(0.2, 11.6, 10000) / 10; if (kpa < 3 || kpa > 5.5) fail(`${kpa.toFixed(1)} kPa/m`);
}]);

checks.push(['sound between rooms: estimates for the walls and the floor; a bedroom beside a bathroom behind a 70 mm wall is said, not behind a 95 mm one', (fail) => {
  const p = project.twoStorey(), m = run(p, cat, rules).model;
  const w = m.messages.find((x) => x.code === 'sound.wall'); if (!w) fail('no word about the 70 mm wall beside the bathroom');
  if (!m.messages.some((x) => x.code === 'sound.floor')) fail('no word about footsteps through the floor');
  const q = project.twoStorey(); q.building.buildUps.interior = 'interior_95'; for (const s of q.building.storeys ?? []) for (const x of s.walls) delete x.buildUp; for (const x of q.building.walls) if (!x.exterior) delete x.buildUp;
  if (run(q, cat, rules).model.messages.some((x) => x.code === 'sound.wall')) fail('95 mm walls still called light');
}]);

checks.push(['the ceiling under the intermediate floor on resilient channels: channels and two boards on the list, the build-up says it, the sound estimate follows', (fail) => {
  const p = project.twoStorey(); p.building.floorCeiling = 'channel';
  const res = run(p, cat, rules), m = res.model, base = run(project.twoStorey(), cat, rules).model;
  const q = (mm, id) => mm.quantities.get(id)?.amount ?? 0;
  if (!(q(m, 'resilient_channel') > 0)) fail('no resilient channels on the list');
  if (!(q(m, 'gypsum_13') > q(base, 'gypsum_13') + 20)) fail('no second layer of plasterboard');
  if (m.messages.some((x) => x.code === 'sound.floor')) fail('still a word about footsteps');
}]);

checks.push(['a laundry: the washing machine on its own outlet and a floor drain in the room', (fail) => {
  for (const k of ['twoStorey', 'bungalowTorsby', 'referenceHouse']) {
    const p = project[k](), V = run(p, cat, rules).model.layout.services;
    for (const r of p.building.rooms.concat(...(p.building.storeys ?? []).map((s) => s.rooms ?? [])).filter((x) => /laundry/.test(x.type))) {
      const ids = V.points.filter((x) => x.id.startsWith(`drain:${r.id}:`)).map((x) => x.id.split(':')[2]);
      if (!ids.includes('washer') || !ids.includes('floor-drain')) fail(`${k} ${r.name}: ${ids.join(', ')}`);
    }
  }
}]);

checks.push(['hot water tank: sized by the people and a bathtub against what the heat source holds', (fail) => {
  const ok = run(project.referenceHouse(), cat, rules).model;
  if (ok.messages.some((x) => x.code === 'energy.hotWater')) fail('three people and 180 l is called too small');
  const p = project.referenceHouse(); for (const r of p.building.rooms) if (/^bathroom/.test(r.type)) r.bath = 'tub';
  p.building.rooms.push({ id: 'rx', name: 'Bedroom x', type: 'bedroom', poly: [[0, 0], [1, 0], [1, 1]] }, { id: 'ry', name: 'Bedroom y', type: 'bedroom', poly: [[0, 0], [1, 0], [1, 1]] });
  if (!run(p, cat, rules).model.messages.some((x) => x.code === 'energy.hotWater')) fail('five people and a bathtub on 180 l says nothing');
}]);

checks.push(['own sewage and a well: tank and bed sized by the people, on the list and the site plan, the distance to the well said', (fail) => {
  const p = project.bungalowTorsby(); p.building.services = { ...(p.building.services ?? {}), sewage: 'own', water: 'well' };
  p.site = { ...p.site, plot: { width: 60000, depth: 70000 } };
  const res = run(p, cat, rules), m = res.model, O = m.layout.services.own;
  if (!O?.tank || O.bed.area !== O.people * rules.services.own.infiltration_m2_per_person || !O.well) fail(`own ${JSON.stringify(O)}`);
  for (const id of ['own_sewage_installed', 'own_sewage_permit', 'well_drilled_installed', 'well_water_test']) if (!m.items?.some?.((x) => x.id === id) && !m.quantities.get(id)) fail(`${id} not on the list`);
  if (m.messages.some((x) => x.type === 'warning' && /services\.(own|well)/.test(x.code))) fail('a 60 × 70 m plot still too small');
  if (m.layout.services.water.pressure.street !== rules.services.own.pump_kpa) fail('the pressure does not start from the pump');
  const svg = permitSitePlan(m, p, rules.permit, (x) => x);
  if (!/septic tank/.test(svg) || !/drilled well/.test(svg) || !/infiltration/.test(svg)) fail('not on the site plan');
  // without a plot entered a plot in the country is assumed, where all fits; a town plot entered says the well is near
  const rural = project.bungalowTorsby(); rural.building.services = { sewage: 'own', water: 'well' };
  if (run(rural, cat, rules).model.messages.some((x) => x.type === 'warning' && /services\.(own|well)/.test(x.code))) fail('the assumed plot in the country is too small');
  const small = project.bungalowTorsby(); small.building.services = { sewage: 'own', water: 'well' }; small.site = { ...small.site, plot: { width: 25000, depth: 32000 } };
  if (!run(small, cat, rules).model.messages.some((x) => x.code === 'services.well' && x.type === 'warning')) fail('the well 27 m from the bed says nothing');
}]);

checks.push(['tap water: a tap short of pressure through 16 mm gets a 20 mm pipe, on the list as its own roll', (fail) => {
  const r = structuredClone(rules); r.services.water.pressure.street_kpa = 150;
  const m = run(project.bungalowTorsby(), cat, r).model, ids = m.items.map((i) => i.id);
  if (!m.messages.some((x) => x.code === 'services.pipeSize') || !ids.includes('pex20_roll_50') || !ids.includes('pex_roll_50')) fail('no 20 mm pipe at 150 kPa');
  if (m.messages.some((x) => x.code === 'services.pressure')) fail('20 mm is not enough for the bungalow at 150 kPa');
  if (run(project.bungalowTorsby(), cat, rules).model.items.some((i) => i.id === 'pex20_roll_50')) fail('a 20 mm pipe at the normal pressure');
}]);

checks.push(['own sewage: a sand filter bed or a package plant in place of the infiltration, priced and on the site plan', (fail) => {
  const own = (treatment) => { const p = project.bungalowTorsby(); p.building.services = { ...(p.building.services ?? {}), sewage: 'own', water: 'well', treatment }; return run(p, cat, rules).model; };
  const s = own('sandfilter'), k = own('package');
  if (s.layout.services.own?.bed?.kind !== 'sandfilter' || !s.items.some((i) => i.id === 'own_sewage_sandfilter_installed') || s.items.some((i) => i.id === 'own_sewage_installed')) fail('sand filter bed: not sized or priced');
  if (k.layout.services.own?.bed || !k.layout.services.own?.tank?.package || !k.items.some((i) => i.id === 'own_sewage_package_installed')) fail('package plant: a bed drawn or no plant');
  if (!(k.layout.services.own.well?.toBed > 0)) fail('package plant: the well is not measured from it');
  // a closed tank for the WC water: the BDT water to a bed of half the size, both tanks on the site plan
  const c = own('closedtank'), O = rules.services.own, full = own('').layout.services.own.bed.area;
  if (!c.layout.services.own?.closed || !c.items.some((i) => i.id === 'own_sewage_closedtank_installed') || c.items.some((i) => i.id === 'own_sewage_installed')) fail('closed tank: not placed or priced');
  if (c.layout.services.own.bed?.area !== full * O.closed_tank.bdt_m2_per_person / O.infiltration_m2_per_person) fail(`closed tank: a BDT bed of ${c.layout.services.own.bed?.area} m² for a full bed of ${full}`);
}]);

checks.push(['the pipes in the ground stay frost-free: the water below the frost depth, a board over a shallow sewer, or boards and a heat cable', (fail) => {
  // the frost depth of the place (Fgeo); the water service at that depth plus the margin, its metres outside counted; the
  // sewer leaves shallower, so a board over it; 'insulated': boards and a cable along the pipe from a well; colder is deeper
  const V = rules.services.frost, m = run(project.referenceHouse(), cat, rules).model, F = m.layout.services.frost;
  if (!F || F.water?.mode !== 'deep' || F.water.depth !== F.H0 + V.margin_mm || !(F.sewer?.insulated > 0)) fail(`frost: ${JSON.stringify(F)}`);
  if (!m.messages.some((x) => x.code === 'services.frost') || m.items.some((x) => /^frost_cable/.test(x.id))) fail('frost: no message, or a heat cable on a deep pipe');
  const w = project.referenceHouse(); w.building.services = { ...(w.building.services ?? {}), water: 'well', pipesFrost: 'insulated' };
  const mw = run(w, cat, rules).model, Fw = mw.layout.services.frost, cable = mw.items.filter((x) => /^frost_cable/.test(x.id)).reduce((t, x) => t + x.count * Number(x.id.split('_').pop()), 0);
  if (Fw?.water?.mode !== 'insulated' || !(cable >= Fw.water.length / 1000)) fail(`frost from a well, insulated: cable ${cable} m for ${Fw?.water?.length} mm`);
  // the depth of the connection point known: the sewer falls evenly to it, the board shorter; too shallow: a warning, 15 ‰
  const deepTo = (d) => { const p = project.referenceHouse(); p.building.services = { ...(p.building.services ?? {}), sewerDepth: d }; return run(p, cat, rules).model; };
  const Fd = deepTo(2200).layout.services.frost, ms = deepTo(500);
  if (Fd.sewer.end !== 2200 || !(Fd.sewer.fall > 0.015) || !(Fd.sewer.insulated < F.sewer.insulated) || !(Fd.trench.m3 >= F.trench.m3)) fail(`sewer to a point 2200 deep: ${JSON.stringify(Fd.sewer)} against ${JSON.stringify(F.sewer)}`);
  if (!ms.messages.some((x) => x.type === 'warning' && x.code === 'services.sewer') || ms.layout.services.frost.sewer.fall !== F.sewer.fall) fail('sewer: a connection point too shallow is not reported');
  const n = project.referenceHouse(); n.site = { ...n.site, municipality: 'Kiruna' };
  const Fn = run(n, cat, rules).model.layout.services.frost;
  if (!(Fn?.H0 > F.H0)) fail(`frost: not deeper in Kiruna (${Fn?.H0} against ${F.H0})`);
  // on the site plan: S and V from the house, the connection point; D from each downpipe into the ground; the pipe from a
  // well round the house, never through it; the trench in m³
  const g = project.referenceHouse(); g.building.roof.downpipeOutlet = 'ground';
  const mg = run(g, cat, rules).model, svg = permitSitePlan(mg, g, rules.permit, (x) => x), tags = (k) => (svg.match(new RegExp(`>${k}</text>`, 'g')) ?? []).length;
  if (tags('S') !== 1 || tags('V') !== 1 || tags('FP') !== 1 || tags('D') !== (mg.layout.drainage?.ground?.length ?? -1) || !(tags('D') > 0)) fail(`site plan: S ${tags('S')}, V ${tags('V')}, FP ${tags('FP')}, D ${tags('D')}`);
  if (!(F.trench?.m3 > 0)) fail('frost: no trench volume');
  const xs = w.building.walls.flatMap((x) => [x.a[0], x.b[0]]), ys = w.building.walls.flatMap((x) => [x.a[1], x.b[1]]), inside = (p) => p[0] > Math.min(...xs) && p[0] < Math.max(...xs) && p[1] > Math.min(...ys) && p[1] < Math.max(...ys);
  const R = Fw.routes.water; for (let i = 1; i < R.length; i++) for (let f = 0.05; f < 1; f += 0.05) if (inside([R[i - 1][0] + (R[i][0] - R[i - 1][0]) * f, R[i - 1][1] + (R[i][1] - R[i - 1][1]) * f])) { fail('the pipe from the well runs through the house'); i = R.length; break; }
}]);

checks.push(['tap water: the service pipe 40 mm where 32 mm leaves a tap short and 40 mm does not, inside and outside alike', (fail) => {
  const at = (kpa) => { const r = structuredClone(rules); r.services.water.pressure.street_kpa = kpa; return run(project.twoStorey(), cat, r).model; };
  const ids = (m) => m.items.filter((i) => /^water_service_/.test(i.id)).map((i) => i.id);
  // the band where 32 mm leaves the worst tap short and 40 mm does not moves with the plan: look for it
  const kpas = Array.from({ length: 21 }, (_, i) => 150 + i * 5), wide = kpas.map(at).find((m) => ids(m).includes('water_service_40')), normal = at(250);
  if (!wide || ids(wide).some((x) => x !== 'water_service_40') || !wide.messages.some((x) => /40 mm service pipe/.test(x.text))) fail('150–250 kPa: never a 40 mm service pipe');
  if (ids(normal).some((x) => x !== 'water_service_32')) fail(`250 kPa: ${ids(normal)}`);
  if (ids(at(120)).some((x) => x !== 'water_service_32')) fail('120 kPa, where 40 mm does not help either: not 32 mm');
}]);

checks.push(['heating: the radiators in balance – every way loses as much as the worst one with its valve preset', (fail) => {
  const p = project.twoStorey(); p.site = { ...p.site, heating: 'air_water_heat_pump' };
  const m = run(p, cat, rules).model, B = m.layout.services.heating?.balance, V = rules.services.heating;
  if (!B?.list.length || !m.messages.some((x) => x.code === 'services.balance')) { fail('no balance of the radiators'); return; }
  for (const x of B.list) {
    const total = x.loss + ((x.q * 60) / 1000 / x.kv) ** 2 * 100;
    if (Math.abs(total - (B.worst + V.balance.valve_min_kpa)) > 0.05 * total + 0.1) fail(`${x.id}: ${total.toFixed(2)} kPa with its preset, not ${(B.worst + V.balance.valve_min_kpa).toFixed(2)}`);
  }
  if (Math.abs(B.flow - B.list.reduce((s, x) => s + x.q, 0)) > 1e-6 || !(B.head > B.worst)) fail('the pump: flow or head wrong');
}]);

checks.push(['heating: a ground source or air/water heat pump sized at a share of the heat loss, the next size sold', (fail) => {
  const Z = rules.physics.heating.sizing;
  for (const heating of ['ground_source_heat_pump', 'air_water_heat_pump', 'district_heating']) {
    const p = project.twoStorey(); p.site = { ...p.site, heating };
    const m = run(p, cat, rules).model, x = m.messages.find((y) => y.code === 'energy.size');
    if (!Z.systems.includes(heating)) { if (x) fail(`${heating}: sized`); continue; }
    const kw = Number(/of about (\d+) kW/.exec(x?.text ?? '')?.[1]), design = Number(/the (\d+\.\d) kW at/.exec(x?.text ?? '')?.[1]);
    if (!Z.sizes_kw.includes(kw) || kw < Z.share * design - 0.1 || Z.sizes_kw.some((s) => s < kw && s >= Z.share * design)) fail(`${heating}: ${kw} kW for ${design} kW`);
  }
}]);

checks.push(['a drain the user moved takes its fixture along in the furnishing of the plan', (fail) => {
  const m0 = run(project.referenceHouse(), cat, rules).model, wc = m0.layout.services.points.find((x) => /^drain:.*:wc$/.test(x.id)), room = wc.id.split(':')[1];
  const p = project.referenceHouse(); p.building.services = { ...p.building.services, points: { [wc.id]: { at: [wc.at[0] + 400, wc.at[1]] } } };
  const m = run(p, cat, rules).model, box = (M) => furnished(M.layout, 0).rooms.find((r) => r.room.id === room).pieces.find((q) => q.kind === 'wc').box;
  const [a, b] = [box(m0), box(m)];
  if (Math.abs(b[0] - a[0] - 400) > 1 || Math.abs(b[1] - a[1]) > 1) fail(`the WC is drawn at ${b}, not 400 mm along from ${a}`);
  if (box(run(project.referenceHouse(), cat, rules).model).some((x, i) => Math.abs(x - a[i]) > 0.1)) fail('without a moved drain the WC moves');
}]);
