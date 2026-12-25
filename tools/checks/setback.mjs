// A smaller upper storey set back from the front of the ground storey under a lean-to roof against its wall (setback.js,
// leanto.js): the template and its load path (the set-back wall on wall i0, the lean-to on the ground eaves wall and the
// upper wall, the drift as a triangle), the strip as a cold attic in the energy balance, the lean-to on the roof plan and
// the framing plan, the building height measured both ways, the set-back wall over an open passage, and every refusal.
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';
import { roofFramingPlan } from '../../app/js/output/framingplan.js';
import { heights, permitRoofPlan, permitSection } from '../../app/js/output/permitviews.js';

const amount = (m, id) => [...(m.quantities.values?.() ?? m.quantities)].find((q) => q.id === id)?.amount ?? 0;
const bad = (m) => m.messages.filter((x) => x.type !== 'info').map((x) => `[${x.type}] ${x.code}: ${x.text}`);
const errorOf = (p, code) => run(p, cat, rules).model.messages.filter((m) => m.type === 'error' && m.code === code);
const ys = -6600, yU = -3600;
/** The template with an edit. */
const edited = (f) => { const p = project.setbackHouse(); f(p); return p; };
/** The upper storey's wall line y = v moved to v + d (the openings keep their place along the walls that shorten). */
function moveUpper(p, k, v, d) {
  const U = p.building.storeys[0], mv = (pt) => (Math.abs(pt[k] - v) < 1 ? pt.map((x, i) => (i === k ? x + d : x)) : pt), len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  for (const w of U.walls) {
    const L0 = len(w), a0 = w.a; w.a = mv(w.a); w.b = mv(w.b);
    const back = ((a0[0] - w.a[0]) * (w.b[0] - w.a[0]) + (a0[1] - w.a[1]) * (w.b[1] - w.a[1])) / len(w);
    for (const o of U.openings.filter((x) => x.wall === w.id)) o.centre += L0 / 2 + back - len(w) / 2;
  }
  for (const r of U.rooms) r.poly = r.poly.map(mv);
  return p;
}
const lowest = (d) => Math.min(...[...d.bottom, ...d.top].map((q) => q[2]));
const ySpan = (d) => [Math.min(...[...d.bottom, ...d.top].map((q) => q[1])), Math.max(...[...d.bottom, ...d.top].map((q) => q[1]))];

export const checks = [
  ['the template: lean-to rafters, ledger, wall plate, blocking, triangles, flashing, gutter, no floor over the strip', (fail) => {
    const m = run(project.setbackHouse(), cat, rules).model;
    for (const t of bad(m)) fail(t);
    const rafters = m.parts.filter((d) => d.role === ROLE.rafter && !d.of && /lean-to/.test(d.name));
    if (rafters.length < 18) fail(`only ${rafters.length} lean-to rafters`);
    // the body from the wall plate to the ledger, its tail past the eaves and its notch on the ledger as pieces of it
    for (const d of rafters) {
      const all = [d, ...m.parts.filter((x) => x.of && x.of === d)], y0 = Math.min(...all.map((x) => ySpan(x)[0])), y1 = Math.max(...all.map((x) => ySpan(x)[1]));
      if (y0 > ys - 300 || y1 < yU - 100 || y1 > yU) fail(`a lean-to rafter from y ${Math.round(y0)} to ${Math.round(y1)}: not from past the eaves to the upper wall`);
    }
    const ledger = m.parts.filter((d) => /bärlina/.test(d.name)), plate = m.parts.filter((d) => /hammarband/.test(d.name));
    if (!ledger.length || !plate.length) fail('no ledger or wall plate');
    const zU = m.layout.storeys?.[1]?.z ?? m.layout.floor.z + m.layout.floor.depth + m.layout.floor.board;
    for (const d of ledger) if (lowest(d) < zU + 45) fail(`the ledger reaches down to ${Math.round(lowest(d))}, under the top of the bottom plate of the upper wall (${Math.round(zU + 45)})`);
    const screws = m.fixings.filter((f) => /ledger – stud of the upper wall/.test(f.label)).length;
    if (screws < 2 * 19) fail(`${screws} screws through the ledger: not two or more into every stud`);
    if (!m.parts.some((d) => /Blocking under the set-back wall/.test(d.name))) fail('no blocking under the set-back wall');
    if (m.parts.filter((d) => /Gable stud of the lean-to/.test(d.name)).length < 4) fail('no studs in the triangles over the gable walls');
    if (!m.shapes.some((d) => d.role === ROLE.facadeFlashing && /Abutment flashing/.test(d.name))) fail('no abutment flashing');
    if (!m.shapes.some((d) => d.role === ROLE.cladding && /lean-to triangle/.test(d.name))) fail('no cladding in the triangles');
    // the floor board only over the upper storey; the joists run on over the strip as ceiling joists
    for (const d of m.shapes.filter((x) => x.role === ROLE.floorSheet)) if (ySpan(d)[0] < yU - 1) fail(`floor board over the strip (from y ${Math.round(ySpan(d)[0])})`);
    if (!m.parts.some((d) => d.role === ROLE.joist && ySpan(d)[0] < ys + 100)) fail('no joists over the strip (the ceiling of the lean-to attic)');
    if (!m.shapes.some((d) => d.role === ROLE.looseFill && /lean-to attic/.test(d.name))) fail('no loose-fill on the ceiling under the lean-to');
    // the gutter of the lean-to, and the downpipes of the main roof's south gutter end on the lean-to roof
    if (!(m.layout.drainage?.runs ?? []).some((r) => Math.abs(r.line[0][1] - (ys - 500)) < 200)) fail('no gutter along the lean-to eaves');
    for (const id of ['abutment_flashing', 'gable_vent', 'loose_fill_wool']) if (!(amount(m, id) > 0)) fail(`${id} not on the list`);
    const notes = m.items.filter((i) => /^downpipe_shoe/.test(i.id)).map((i) => i.note).join(' ');
    if (!/lean-to roof/.test(notes)) fail('no downpipe of the main roof ends on the lean-to roof');
  }],
  ['the load path: wall i0 under the set-back wall, the lean-to on wall south and on the upper wall, the drift', (fail) => {
    const m = run(project.setbackHouse(), cat, rules).model, two = run(project.twoStorey(), cat, rules).model;
    const r = m.strength.find((x) => /Rafters of the lean-to roof/.test(x.member));
    if (!r?.ok) fail(`the lean-to rafters are not checked or fail: ${JSON.stringify(r?.governs)}`);
    if (!m.messages.some((x) => x.code === 'roof.drift' && /against the upper wall south2/.test(x.text))) fail('no snow drift against the upper wall');
    const stud = (mm, w) => mm.strength.find((x) => x.member === `Studs, wall ${w}`);
    const i0 = stud(m, 'i0'), south = stud(m, 'south');
    if (!i0 || !(i0.utilisation > 0.6)) fail(`wall i0 does not carry the set-back wall and the roof: ${i0?.utilisation}`);
    if (!south || !(south.utilisation > 0.1)) fail(`wall south does not carry the lean-to: ${south?.utilisation}`);
    if (!m.messages.some((x) => x.code === 'storey.setback' && /stands on the floor over wall i0/.test(x.text))) fail('no info on the set-back wall over i0');
    if (!(m.physics.Atemp < two.physics.Atemp + 40 && m.physics.Atemp > two.physics.Atemp)) fail(`Atemp ${m.physics.Atemp} against ${two.physics.Atemp} of the two-storey house: the ground storey 34 m² larger, the upper storey the same`);
    const c = m.physics.elements.find((e) => e.name === 'Ceiling under the lean-to roof');
    if (!c || c.A < 25 || c.U > 0.15) fail(`the ceiling under the lean-to roof is not in the energy balance: ${JSON.stringify(c)}`);
  }],
  ['the strip on the north side, a shallower strip and a steeper lean-to', (fail) => {
    // the whole house mirrored in y: the strip on the north side
    const north = edited((p) => {
      const B = p.building, f = (pt) => [pt[0], -pt[1]];
      for (const ws of [B.walls, B.storeys[0].walls]) for (const w of ws) { const a = f(w.a); w.a = f(w.b); w.b = a; }
      for (const o of [...B.openings, ...B.storeys[0].openings]) o.centre = -o.centre;
      for (const r of [...B.rooms, ...B.storeys[0].rooms]) r.poly = r.poly.map(f).reverse();
      const s = B.storeys[0].stairs; [s.y0, s.y1] = [-s.y1, -s.y0];
    });
    for (const [what, p] of [['north', north], ['pitch 18°', edited((p) => { p.building.roof.leanPitch = 18; p.building.storeys[0].openings = p.building.storeys[0].openings.filter((o) => o.wall !== 'south2'); })]]) {
      const m = run(p, cat, rules).model;
      for (const t of bad(m).filter((x) => !/rooms\.|stairs|storey\.stairs|services\./.test(x))) fail(`${what}: ${t}`);
      if (!m.parts.some((d) => /Rafter of the lean-to/.test(d.name))) fail(`${what}: no lean-to rafters`);
    }
  }],
  ['refused: two sides, a gable side, too narrow, with an overhang, the ridge across', (fail) => {
    const cases = [
      ['set back from two sides', moveUpper(project.setbackHouse(), 1, 3600, -1500), /one long \(eaves\) wall/],
      ['set back from a gable', moveUpper(project.twoStorey(), 0, -5700, 1500), /one long \(eaves\) wall/],
      ['a strip of 600 mm', moveUpper(project.setbackHouse(), 1, yU, -2400), /set back 600 mm from wall south: a strip of 1200–3600 mm/],
      ['with an overhang', moveUpper(project.setbackHouse(), 1, 3600, 300), /one or the other is generated/],
      ['the ridge across', edited((p) => { p.building.roof.ridge = 'y'; }), /turn the ridge along it/],
    ];
    for (const [what, p, re] of cases) if (!errorOf(p, 'storey.setback').some((m) => re.test(m.text))) fail(`${what} is not refused with ${re}: ${run(p, cat, rules).model.messages.filter((m) => m.type === 'error').map((m) => m.text).slice(0, 2).join(' | ')}`);
  }],
  ['refused: no wall under the set-back wall, the stairs over the strip, a window under the flashing, too low a pitch', (fail) => {
    const cases = [
      ['no wall under it', edited((p) => { const B = p.building; B.walls = B.walls.filter((w) => w.id !== 'i0'); B.openings = B.openings.filter((o) => o.wall !== 'i0'); B.walls.find((w) => w.id === 'i2').a = [-2450, ys]; B.walls.find((w) => w.id === 'i3').a = [2935, ys]; B.walls = B.walls.filter((w) => !['i6', 'i7'].includes(w.id)); B.openings = B.openings.filter((o) => !['i6', 'i7'].includes(o.wall)); }), 'storey.setback', /has no wall under it: put a load-bearing interior wall/],
      ['the stairs over the strip', edited((p) => { const s = p.building.storeys[0].stairs; s.y0 = -4500; s.y1 = -3300; }), 'storey.setback', /stairs opening lies outside the upper storey/],
      ['a window under the flashing', edited((p) => { p.building.storeys[0].openings.find((o) => o.id === 'w12').sill = 900; }), 'roof.lean', /window w12 in wall south2 begins 900 mm/],
      ['a pitch of 10° with tiles', edited((p) => { p.building.roof.leanPitch = 10; }), 'roof.pitch', /lean-to has 10°/],
    ];
    for (const [what, p, code, re] of cases) if (!errorOf(p, code).some((m) => re.test(m.text))) fail(`${what} is not refused (${code} ${re}): ${run(p, cat, rules).model.messages.filter((m) => m.type === 'error').map((m) => m.text).slice(0, 2).join(' | ')}`);
  }],
  ['the drift as a triangle: μ2 at the wall falling to μ1 over ls, cut at the eaves; the high side carries more than the low', (fail) => {
    const m = run(project.setbackHouse(), cat, rules).model;
    const d = m.messages.find((x) => x.code === 'roof.drift');
    if (!/falling to it over 5\.0 m/.test(d?.text ?? '') || !/left over the wall plate \(5\.3\.6 \(3\)\)/.test(d.text)) fail(`no drift triangle: ${d?.text}`);
    const [lo, hi] = /snow ([\d.]+)–([\d.]+) kN\/m²/.exec(m.strength.find((x) => /Rafters of the lean-to/.test(x.member))?.section ?? '')?.slice(1).map(Number) ?? [];
    if (!(lo > 1.5 && hi > lo + 0.5)) fail(`the rafters are not counted with a triangle: ${lo}–${hi}`);
    // the ledger carries the high side: more than half of the snow on the strip (with the overhang on the low side)
    const V = Number(/carries the high side, ([\d.]+) kN\/m/.exec(m.messages.find((x) => /ledger 45x195 on wall south2 carries/.test(x.text))?.text ?? '')?.[1]);
    if (!(V > 6 && V < 9)) fail(`the ledger line load ${V} kN/m is not that of the triangle`);
  }],
  ['the lean-to on the roof framing plan and the roof plan as a strip of its own; not on the floor framing plan', (fail) => {
    const p = project.setbackHouse(), m = run(p, cat, rules).model, L = m.layout.lean;
    if (!L || L.rafters.length < 18 || L.pitch !== 14) fail(`no lean-to in the layout: ${JSON.stringify(L)?.slice(0, 120)}`);
    const roofSvg = roofFramingPlan(m), floorSvg = roofFramingPlan(m, undefined, { floor: 'storey' });
    for (const re of [/class="lean-strip"/, /Ledger \(bärlina\) 45 × 195 on wall south2/, /Wall plate \(hammarband\) 45 × 145 on wall south/, /Lean-to roof: rafters 45 × \d+ C24 c\/c 600, 14°/]) if (!re.test(roofSvg)) fail(`roof framing plan without ${re}`);
    if (/lean-strip/.test(floorSvg)) fail('the lean-to on the floor framing plan');
    const plan = permitRoofPlan(m, p), H = Number(/viewBox="0 0 \S+ (\S+)"/.exec(plan)?.[1]);
    if (!/>14°</.test(plan) || !/Lean-to roof 14° in front of the upper storey/.test(plan)) fail('the roof plan has no lean-to with its pitch');
    if (!(H > (11200 * 0.05) + 150)) fail(`the roof plan (${H} px high) does not reach over the lean-to`);
  }],
  ['the building height on the set-back side: from the ground facade and from the upper facade', (fail) => {
    const p = project.setbackHouse(), m = run(p, cat, rules).model, H = heights(m, p);
    if (!H?.setback || !(H.setback.ground < H.setback.upper - 1500) || Math.abs(H.setback.upper - H.building) > 50) fail(`heights ${JSON.stringify(H?.setback)} against ${H?.building}`);
    const svg = permitSection(m, p);
    if (!/building height, lower facade/.test(svg) || !/which facade plane counts is for the municipality to decide/.test(svg)) fail('the section does not show both ways');
    if (heights(run(project.twoStorey(), cat, rules).model, project.twoStorey())?.setback) fail('a set-back height without a set-back storey');
  }],
  ['the set-back wall over a wide open passage: its header is the glulam beam, with pads under its ends', (fail) => {
    const p = edited((q) => { Object.assign(q.building.openings.find((o) => o.id === 'd7'), { product: 'passage', width: 3600, centre: 0, height: 2000 }); });
    const m = run(p, cat, rules).model;
    for (const t of bad(m)) fail(t);
    const hd = m.strength.find((x) => x.member === 'Header d7');
    if (!hd?.ok || !/limträ/.test(hd.section) || !(hd.load?.Q > 8)) fail(`header d7 does not carry the set-back wall: ${JSON.stringify({ s: hd?.section, Q: hd?.load?.Q })}`);
    if (!m.strength.some((x) => /pad under the studs beside opening d7/.test(x.member))) fail('no pads under the ends of the beam');
  }],
  ['other main roofs over the set-back storey: hip, mono-pitch high or low over the lean-to, rafters on a ridge beam, knee walls', (fail) => {
    // the ridge-beam posts on j1 and j3 need a wall under them in the ground storey (as in the two-storey house)
    const posts = (p) => p.building.walls.push({ id: 'i8', a: [-2450, 0], b: [-2450, 1800], exterior: false }, { id: 'i9', a: [2935, 0], b: [2935, 1800], exterior: false });
    const knee = (p) => {
      const U = p.building.storeys[0], eaves = U.walls.filter((w) => w.exterior && Math.abs(w.a[1] - w.b[1]) < 1).map((w) => w.id);
      U.wallHeight = 1200; Object.assign(p.building.roof, { structure: 'ridge_beam', pitch: 38, overhang: 400 }); posts(p);
      for (const w of U.walls.filter((x) => ['j1', 'j3'].includes(x.id))) w.buildUp = 'interior_95';
      U.openings = U.openings.filter((o) => !eaves.includes(o.wall) && !/^j/.test(o.wall) && !['w17', 'w18', 'w19'].includes(o.id));
    };
    const cases = [['hip', (p) => { p.building.roof.shape = 'hip'; }], ['mono, high over the lean-to', (p) => { Object.assign(p.building.roof, { shape: 'mono', pitch: 14, high: 'c0' }); }],
      ['mono, low over the lean-to', (p) => { Object.assign(p.building.roof, { shape: 'mono', pitch: 14, high: 'c1' }); }], ['knee walls under rafters on a ridge beam', knee]];
    for (const [what, f] of cases) {
      const m = run(edited(f), cat, rules).model;
      for (const t of bad(m).filter((x) => !/rooms\.|opening\.junction|energy\.|services\.far/.test(x))) fail(`${what}: ${t}`);
      // services.far: the plan of the case (bathroom far from the stack under the knee walls), not the roof
      if (!m.parts.some((d) => /Rafter of the lean-to/.test(d.name))) fail(`${what}: no lean-to rafters`);
    }
    const high = run(edited(cases[1][1]), cat, rules).model.messages.find((x) => x.code === 'roof.drift')?.text ?? '';
    if (/sliding onto it/.test(high)) fail('a mono-pitch roof high over the lean-to: its snow is said to slide onto it');
    if (!errorOf(edited((p) => { knee(p); p.building.roof.structure = 'rafter_tie'; }), 'storey.overhang').some((m) => /floor as tie/.test(m.text))) fail('a set-back storey under a tie roof is not refused');
  }],
  ['a warm lean-to: cross battens, wool in the slope, turned triangle studs, the envelope in the energy balance, no loose-fill', (fail) => {
    const cold = run(project.setbackHouse(), cat, rules).model, m = run(edited((p) => { p.building.roof.leanWarm = true; }), cat, rules).model;
    for (const t of bad(m)) fail(t);
    const battens = m.parts.filter((d) => d.name === 'Cross batten of the warm lean-to');
    if (battens.length < 6) fail(`${battens.length} cross battens under the lean-to rafters`);
    if (!m.fixings.some((f) => /warm lean-to cross batten/.test(f.label))) fail('the cross battens are not screwed to the rafters');
    if (!m.parts.some((d) => d.name === 'Gable stud of the lean-to roof' && d.section === '45x145')) fail('the triangle studs are not turned 45 × 145');
    if (amount(m, 'loose_fill_wool') >= amount(cold, 'loose_fill_wool') - 1) fail('the loose-fill on the ceiling of the strip is still on the list');
    for (const id of ['mineral_wool_145', 'gypsum_13', 'vapour_barrier_pe']) if (!(amount(m, id) > amount(cold, id))) fail(`${id}: no more on the list than with the cold lean-to`);
    const E = m.physics.elements, slope = E.find((e) => e.name === 'Sloping ceiling of the warm lean-to'), tri = E.find((e) => e.name === 'Triangles of the warm lean-to');
    if (!slope || !(slope.U <= rules.framing.house_roof.warm_attic.target_u + 1e-6) || !(slope.A > 20)) fail(`the sloping ceiling in the energy balance: ${JSON.stringify(slope)}`);
    if (!tri || !(tri.A > 1)) fail('the triangles are not in the energy balance');
    if (E.some((e) => e.name === 'Ceiling under the lean-to roof')) fail('the cold ceiling of the strip is still in the energy balance');
    const rafter = (x) => x.strength.find((r) => r.member === 'Rafters of the lean-to roof');
    const depth = (x) => Number(/45 × (\d+)/.exec(rafter(x)?.section ?? '')?.[1]);
    if (!(depth(m) > depth(cold) || (depth(m) === depth(cold) && rafter(m).utilisation > rafter(cold).utilisation))) fail('the weight of the warm lean-to is not on its rafters');
  }],
];
