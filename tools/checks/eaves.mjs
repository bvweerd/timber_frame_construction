// The outside of the eaves (open or boxed in, the flashing) and the railing beside the loft hatch.
import { cat, rules, project, run } from './shared.mjs';
import { applyField } from '../../app/js/ui/objectpanel.js';
import { postCheck } from '../../app/js/generate/house/railing.js';
import { ROLE } from '../../app/js/core/roles.js';
import { norm, cross, sub } from '../../app/js/core/geometry.js';

const amount = (m, id) => [...(m.quantities.values?.() ?? m.quantities)].find((q) => q.id === id)?.amount ?? 0;
const make = (name, roof) => { const p = project[name](); Object.assign(p.building.roof, roof); return run(p, cat, rules).model; };
const errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);

export const checks = [
  ...['referenceHouse', 'storeyAndHalfTie', 'bungalowTorsby', 'hipHouse', 'garage', 'extension'].map((name) => [`the eaves of ${name}, open and boxed in`, (fail) => {
    const open = make(name, {}), boxed = make(name, { eaves: 'boxed' });
    for (const m of [open, boxed]) if (errors(m).length) fail(`${name}: ${errors(m)[0]}`);
    if (open.shapes.some((d) => d.role === ROLE.soffit)) fail(`${name}: boarding under open eaves`);
    if (!(amount(open, 'eaves_flashing') > 0)) fail(`${name}: no eaves flashing`);
    const S = boxed.shapes.filter((d) => d.role === ROLE.soffit);
    if (!S.length) { fail(`${name}: boxed in, no boarding`); return; }
    for (const d of S) {
      const [a, c, e] = d.bottom, n = norm(cross(sub(c, a), sub(e, a))), k = Math.abs(n[0] * d.n[0] + n[1] * d.n[1] + n[2] * d.n[2]);
      if (k < 0.999) fail(`${name}: the thickness of the boarding is not square to it (${k.toFixed(3)})`);
    }
    if (!(amount(boxed, 'cladding_panel_22x120') > amount(open, 'cladding_panel_22x120')) || !(amount(boxed, 'eaves_vent') > 0)) fail(`${name}: boarding or mesh not on the list`);
    if (!(amount(boxed, 'trim_paint') !== amount(open, 'trim_paint'))) fail(`${name}: the paint does not follow the eaves`);
  }]),
  ['the railing beside the loft hatch, and without it', (fail) => {
    for (const loft of [true, { kind: 'warm' }]) {
      const m = make('bungalowTorsby', { loft }), H = m.layout.loftHatch, n = m.items.find((i) => i.id === 'railing_indoor')?.count ?? 0;
      if (!H.rails.length || !n || !m.shapes.some((d) => d.role === ROLE.railing)) { fail(`loft ${JSON.stringify(loft)}: no railing`); continue; }
      const len = H.rails.reduce((x, [a, b]) => x + Math.hypot(a[0] - b[0], a[1] - b[1]), 0);
      if (n * 1000 < len) fail(`railing: ${n} m bought for ${Math.round(len)} mm`);
      const [p, q] = H.hatch, inside = ([x, y]) => x > Math.min(p[0], q[0]) + 1 && x < Math.max(p[0], q[0]) - 1 && y > Math.min(p[1], q[1]) + 1 && y < Math.max(p[1], q[1]) - 1;
      if (H.rails.flat().some(inside)) fail('the railing runs over the hatch');
    }
    const p = project.bungalowTorsby(); p.building.roof.loft = true;
    applyField({ project: p, rules, layout: run(p, cat, rules).model.layout }, { kind: 'hatch', id: 'hatch' }, 'hatchRail', false);
    const off = run(p, cat, rules).model;
    if (p.building.roof.loft?.railing !== false || off.items.some((i) => i.id === 'railing_indoor') || off.layout.loftHatch.rails.length) fail('switched off, still a railing');
  }],
  ['the posts of the railings: bolts, noggins and the load', (fail) => {
    const P = rules.framing.railing, S = rules.structure;
    const at = (s, depth = 220) => postCheck(S, P, { s, depth, over: 922, gd: 0.91, serviceClass: 1, sheet: true });
    if (!(at(700).u < at(900).u) || !(at(700).u < at(700, 145).u) || at(700, 90).ok) fail('the check does not follow the spacing or the depth');
    for (const [name, roof] of [['twoStorey', {}], ['storeyAndHalfAttic', {}], ['storeyAndHalfTie', {}], ['bungalowTorsby', { loft: true }], ['bungalowTorsby', { loft: { kind: 'warm' } }]]) {
      const m = make(name, roof), posts = m.shapes.filter((d) => d.name === 'Railing: post'), n = m.items.filter((i) => i.id.startsWith('railing_bolt_')).reduce((x, i) => x + i.count, 0);
      if (errors(m).length) fail(`${name}: ${errors(m)[0]}`);
      if (!posts.length || n < 2 * posts.length) fail(`${name}: ${posts.length} posts, ${n} bolts`);
      if (!m.strength.some((x) => x.member.startsWith('Railing posts') && x.ok)) fail(`${name}: the railing is not checked`);
      if (!m.layout.railingPost) fail(`${name}: no post for the detail`);
      // no post through a joist
      const box = (d) => [0, 1, 2].map((i) => { const v = [...d.bottom, ...d.top].map((q) => q[i]); return [Math.min(...v), Math.max(...v)]; });
      for (const p of posts.map(box)) for (const d of m.parts) if (box(d).every(([a, c], i) => a < p[i][1] - 2 && c > p[i][0] + 2) && ![ROLE.rafter, ROLE.trussTopChord].includes(d.role)) fail(`${name}: a railing post runs into ${d.name}`);
    }
  }],
  ['the verge: barge board, battens and boards', (fail) => {
    for (const name of ['referenceHouse', 'bungalowTorsby', 'garage', 'storeyAndHalf']) {
      const open = make(name, {}), boxed = make(name, { eaves: 'boxed' });
      for (const m of [open, boxed]) if (m.shapes.filter((d) => d.role === ROLE.bargeBoard).length < 4 || !m.strength.some((x) => x.member === 'Overhang of the roof at the gables')) fail(`${name}: no barge boards or no check`);
      if (!(amount(boxed, 'verge_batten_45x70') > amount(open, 'verge_batten_45x70')) || !boxed.shapes.some((d) => d.name === 'Boarding under the verge') || open.shapes.some((d) => d.name === 'Boarding under the verge')) fail(`${name}: the verge does not follow the choice`);
    }
  }],
  ['the insulated storage attic: cross battens and its eaves detail', (fail) => {
    const m = make('bungalowTorsby', { loft: { kind: 'warm' } }), E = m.layout.eavesDetail;
    if (errors(m).length) fail(errors(m)[0]);
    if (!E?.attic || !(E.attic.edge > 0)) fail('no eaves detail');
    if (!m.parts.some((d) => d.name === 'Cross batten of the sloping ceiling') || !m.parts.some((d) => d.name === 'Cross batten of the gable')) fail('no cross battens');
    // every piece on two rafters or studs at least, no screw nearer than 10 d to an end
    for (const d of m.parts.filter((x) => x.name.startsWith('Cross batten'))) {
      const V = [...d.bottom, ...d.top], ax = Math.abs(d.U[0]) > 0.5 ? 0 : 1, ends = [Math.min(...V.map((q) => q[ax])), Math.max(...V.map((q) => q[ax]))];
      const box = [0, 1, 2].map((i) => [Math.min(...V.map((q) => q[i])) - 1, Math.max(...V.map((q) => q[i])) + 1]);
      const S = m.fixings.filter((f) => f.label.startsWith('cross batten') && box.every(([p, q], i) => f.pos[i] >= p && f.pos[i] <= q)).filter((f) => { const w = [0, 1, 2].map((i) => f.pos[i] - d.bottom[0][i]); return Math.abs(w[0] * d.n[0] + w[1] * d.n[1] + w[2] * d.n[2] - 22.5) < 2; });
      if (S.length < 2) fail(`${d.name}: ${S.length} screw(s)`);
      if (S.some((f) => Math.min(f.pos[ax] - ends[0], ends[1] - f.pos[ax]) < 79)) fail(`${d.name}: a screw too near its end`);
    }
  }],
];
