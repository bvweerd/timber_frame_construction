// The bungalow in Torsby towards passive-house level (docs/variants.md): the wider overhang, racking with margin, the
// passive thermal bridges, a wall of U ≈ 0.10, the local design temperature, the heat sources against the heat loss
// and the outdoor unit of the heat pump.
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';

const make = (edit = (p) => p) => { const p = project.bungalowTorsby(); edit(p); return run(p, cat, rules).model; };
const errors = (m) => m.messages.filter((x) => x.type === 'error');
const text = (m, code) => m.messages.filter((x) => x.code === code).map((x) => x.text).join(' ');

export const checks = [
  ['the bungalow: no error, racking with margin, walls U ≈ 0.10', (fail) => {
    const m = make();
    if (errors(m).length) fail(errors(m)[0].text);
    // the most loaded wall with the twist on it and the screws in studs of C14 (45 × 70): OSB on the two gables
    for (const s of m.strength.filter((x) => x.kind === 'racking')) if (!(Math.round(s.utilisation * 100) <= 90)) fail(`${s.member}: ${Math.round(s.utilisation * 100)} %, wanted ≤ 90 %`);
    const W = m.physics.elements.filter((e) => e.kind === 'wall'), U = W.reduce((a, e) => a + e.A * e.U, 0) / W.reduce((a, e) => a + e.A, 0);
    if (!(U <= 0.105)) fail(`walls: U ${U.toFixed(3)} over their area, wanted ≈ 0.10`);
  }],
  ['the bungalow: a wider overhang names the pitch at which it fits, and fits there', (fail) => {
    const wide = make((p) => { p.building.roof.overhang = 600; }), t = text(wide, 'roof.rafterLength');
    const at = /fits at (\d+)°/.exec(t);
    if (!at) { fail(`no pitch named: ${t || 'no message'}`); return; }
    const low = make((p) => { p.building.roof.overhang = 600; p.building.roof.pitch = Number(at[1]); });
    if (errors(low).length) fail(`at ${at[1]}°: ${errors(low)[0].text}`);
  }],
  ['passive thermal bridges: the slab edge on 400 EPS and the passive windows', (fail) => {
    const m = make(), B = m.physics.bridges ?? [], P = rules.physics.thermal_bridges.passive;
    if (B.find((x) => x.name === 'Slab edge')?.psi !== P.slab_edge) fail('the slab edge on 400 mm EPS does not take the passive psi');
    if (!B.some((x) => /^Around w/.test(x.name) && x.psi === P.opening)) fail('a passive window does not take the psi of the insulation layer');
    const ref = run(project.referenceHouse(), cat, rules).model.physics.bridges;
    if (ref.find((x) => x.name === 'Slab edge')?.psi !== rules.physics.thermal_bridges.slab_edge) fail('the reference house got the passive slab edge');
  }],
  ['the design winter temperature of the plot', (fail) => {
    const a = make(), b = make((p) => { p.site.dvut = -26; });
    if (!(b.physics.design > a.physics.design)) fail('a colder plot does not raise the heating power');
    if (!/-26 °C \(DVUT of the plot/.test(text(b, 'energy.design'))) fail('the message does not name the plot\'s temperature');
  }],
  ['every heat source against the heat loss', (fail) => {
    for (const k of Object.keys(rules.physics.heating.systems)) {
      const m = make((p) => { p.site.heating = k; p.site.ventilation = k === 'exhaust_air_heat_pump' ? 'exhaust' : 'ftx'; });
      if (!m.messages.some((x) => ['energy.power', 'energy.size'].includes(x.code) && x.text.startsWith(`Energy: ${rules.physics.heating.systems[k].name}`))) fail(`${k}: its power is not compared with the heat loss`);
    }
  }],
  ['the outdoor unit of the air/water heat pump', (fail) => {
    const m = make(), units = m.layout.services?.shapes?.filter((d) => d.role === ROLE.serviceUnit && /Outdoor unit/.test(d.name)) ?? [];
    if (units.length !== 1) fail(`${units.length} outdoor units`);
    if (!m.items.some((i) => i.id === 'heat_pump_stand')) fail('no ground stand on the list');
    const g = make((p) => { p.site.heating = 'ground_source_heat_pump'; });
    if (g.items.some((i) => i.id === 'heat_pump_stand')) fail('a ground source heat pump got an outdoor unit');
  }],
  ['an inner corner of the thickest passive wall: every stud fixed', (fail) => {
    // frame.js frameVertical: a stud of the service layer half past the end of the crossed layer gets a second one beside it
    const c = [[-6000, -4000], [6000, -4000], [6000, 4000], [0, 4000], [0, 0], [-6000, 0]], p = project.bungalowTorsby();
    Object.assign(p.building, { walls: c.map((q, i) => ({ id: `e${i}`, a: q, b: c[(i + 1) % 6], exterior: true })), openings: [], rooms: [] });
    p.building.buildUps.exterior = 'wall_passive_460'; p.building.sheathing = 'none'; Object.assign(p.building.roof, { loft: null, structure: 'truss', collar: false });
    const m = run(p, cat, rules).model;
    for (const x of m.messages) if (/^check\./.test(x.code)) fail(x.text);
    if (!m.fixings.some((f) => /inner corner/.test(f.label ?? ''))) fail('no second stud at the inner corner');
  }],
];
