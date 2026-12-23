// Water, sewage and ventilation (generate/house/services.js, risers.js, pipes.js, ducts.js).
import { cat, project, rules, run } from './shared.mjs';
import { all, find, outline3d, setPoint } from '../../app/js/core/objects.js';
import { applyAction, applyField, objectHtml } from '../../app/js/ui/objectpanel.js';
import { furnished, insidePoly } from '../../app/js/core/furnishplan.js';
import { airPlan, sewagePlan } from '../../app/js/output/servicesplan.js';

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
];
