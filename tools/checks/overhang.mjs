// An upper storey that overhangs the ground storey (utkragning, overhang.js): the template, an overhang on the other long
// side and on both, and every refusal with its way out (a smaller upper storey, an overhang over a gable wall, too far,
// under a tie roof, a cantilever that does not pass also doubled); doubled joists where single ones fail, and the uplift of
// the back ends through the wall under them.
import { cat, rules, project, run } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';

const amount = (m, id) => [...(m.quantities.values?.() ?? m.quantities)].find((q) => q.id === id)?.amount ?? 0;
const bad = (m) => m.messages.filter((x) => x.type !== 'info').map((x) => `[${x.type}] ${x.code}: ${x.text}`);
/** The upper storey of a template with the line of its walls at axis k = v moved to v + d (the openings keep their place). */
function moved(name, k, v, d) {
  const p = project[name](), U = p.building.storeys[0], mv = (pt) => (Math.abs(pt[k] - v) < 1 ? pt.map((x, i) => (i === k ? x + d : x)) : pt);
  const len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  for (const w of U.walls) {
    const L0 = len(w), a0 = w.a; w.a = mv(w.a); w.b = mv(w.b);
    const back = ((a0[0] - w.a[0]) * (w.b[0] - w.a[0]) + (a0[1] - w.a[1]) * (w.b[1] - w.a[1])) / len(w);
    for (const o of U.openings.filter((x) => x.wall === w.id)) o.centre += L0 / 2 + back - len(w) / 2;
  }
  for (const r of U.rooms) r.poly = r.poly.map(mv);
  p.building.services = { ...(p.building.services ?? {}), cooker: 'recirculate' };   // joists c/c 300: no duct up through the floor
  if (U.stairs) for (const [a, b] of [['x0', 'y0'], ['x1', 'y1']]) { const q = mv([U.stairs[a], U.stairs[b]]); U.stairs[a] = q[0]; U.stairs[b] = q[1]; }
  return p;
}
const errorOf = (p, code) => run(p, cat, rules).model.messages.filter((m) => m.type === 'error' && m.code === code);

export const checks = [
  ['the overhang template: joists past the wall, a free rim, blocking, soffit, brackets, energy, footprint', (fail) => {
    const m = run(project.overhangHouse(), cat, rules).model, two = run(project.twoStorey(), cat, rules).model;
    for (const t of bad(m)) fail(t);
    const y = (d) => Math.min(...d.bottom.map((p) => p[1]));
    const joists = m.parts.filter((d) => [ROLE.joist, ROLE.tailJoist, ROLE.trimmerJoist].includes(d.role) && y(d) < -3600 - 200);
    if (joists.length < 30) fail(`only ${joists.length} joists cantilever past the south wall`);
    if (!m.parts.some((d) => d.role === ROLE.rimJoist && /cantilevered joists/.test(d.note ?? '') && Math.abs(y(d) - -3900) < 1)) fail('no rim joist on the joist ends at y = −3900');
    if (!m.parts.some((d) => d.role === ROLE.eavesBlocking && /overhang/.test(d.note ?? ''))) fail('no blocking over the wall under the overhang');
    for (const role of [ROLE.soffit, ROLE.windBarrierBoard, ROLE.vapourBarrier]) if (!m.shapes.some((d) => d.role === role && /overhang/i.test(d.name))) fail(`no ${role} under the overhang`);
    const s = m.strength.find((x) => /overhang over wall south/.test(x.member));
    if (!s?.ok || !s.checks.some((c) => /uplift/.test(c.check)) || !s.checks.some((c) => /back span/.test(c.check))) fail(`the cantilevers are not checked: ${JSON.stringify(s?.governs)}`);
    const n = (x) => x.items.find((i) => i.id === 'angle_bracket_70')?.count ?? 0;
    if (!(n(m) - n(two) >= 28)) fail(`${n(m) - n(two)} angle brackets more than without the overhang: not one at each back end`);
    if (!m.physics.elements.some((e) => /overhang/.test(e.name) && e.A > 3 && e.U < 0.25)) fail('no floor of the overhang in the energy balance');
    for (const id of ['cladding_panel_22x120', 'wind_barrier_board_12', 'facade_flashing', 'eaves_vent']) if (!(amount(m, id) > amount(two, id))) fail(`${id} not more than without the overhang`);
    const fp = (x) => Number(/([\d.]+) m² outside of the walls/.exec(x.info.find((i) => i.label === 'Footprint').value)[1]);
    if (!(fp(m) - fp(two) > 3)) fail(`byggnadsarea ${fp(m)} against ${fp(two)}: the overhang is not counted`);
    if (!(m.shapes.filter((d) => d.role === ROLE.downpipe).length > two.shapes.filter((d) => d.role === ROLE.downpipe).length)) fail('no downpipe bend back to the wall under the overhang');
  }],
  ['an overhang on the north side and on both long sides', (fail) => {
    for (const [what, p] of [['north', moved('twoStorey', 1, 3600, 300)], ['both', moved('overhangHouse', 1, 3600, 300)]]) {
      const m = run(p, cat, rules).model;
      for (const t of bad(m)) fail(`${what}: ${t}`);
      if (!m.messages.some((x) => x.code === 'storey.overhang' && x.type === 'info')) fail(`${what}: no info on the overhang`);
    }
  }],
  ['refused: a smaller upper storey, an overhang over a gable wall, deeper than 900 mm, under a tie roof, a cantilever that fails', (fail) => {
    if (!errorOf(moved('twoStorey', 1, -3600, 600), 'storey.setback').some((m) => /set back 600 mm from wall south/.test(m.text))) fail('a set-back upper storey is not refused');
    if (!errorOf(moved('twoStorey', 0, 5700, 300), 'storey.overhang').some((m) => /run along that wall/.test(m.text))) fail('an overhang over a gable wall is not refused');
    if (!errorOf(moved('twoStorey', 1, -3600, -950), 'storey.overhang').some((m) => /up to 900 mm with the joists doubled or tripled/.test(m.text))) fail('an overhang of 950 mm is not refused');
    if (!errorOf(moved('storeyAndHalfTie', 1, -3600, -300), 'storey.overhang').some((m) => /floor as tie/.test(m.text))) fail('an overhang under a tie roof is not refused');
    const heavy = moved('twoStorey', 1, -3600, -900); heavy.site.snowLoad = 3.5;
    if (!errorOf(heavy, 'strength.floor').some((m) => /single, doubled or tripled, carries the overhang over wall south/.test(m.text))) fail('a cantilever that fails also tripled is not refused');
  }],
  ['doubled joists where a single joist does not carry the tip: a warning, two plies screwed together, checked as 90', (fail) => {
    const m = run(moved('twoStorey', 1, -3600, -500), cat, rules).model;
    const w = m.messages.filter((x) => x.type !== 'info');
    if (w.length !== 1 || !/no single joist up to 45 × 220 c\/c 300 carries the overhang over wall south \(final deflection of the tip\); the joists are doubled/.test(w[0].text)) fail(`not one warning for the doubled joists: ${w.map((x) => x.text).join(' | ')}`);
    const s = m.strength.find((x) => /overhang over wall south/.test(x.member));
    if (!s?.ok || !/2 × 45 × 220 C24 \(doubled\)/.test(s.section)) fail(`the doubled cantilever is not checked: ${s?.section}`);
    if (m.fixings.filter((f) => /ply – ply of the doubled joist/.test(f.label)).length < 60) fail('the plies are not screwed together');
    // every joist of the overhang has a ply beside it (outside the stairs opening)
    const y = (d) => Math.min(...d.bottom.map((p) => p[1])), xs = m.parts.filter((d) => d.role === ROLE.joist && y(d) < -3600 - 300).map((d) => Math.round(Math.min(...d.bottom.map((p) => p[0]))));
    const single = xs.filter((a) => !xs.some((b) => Math.abs(Math.abs(b - a) - 45) < 2));
    if (single.length) fail(`joists without a second ply at x ${single.slice(0, 5).join(', ')}`);
    // the downpipes on the overhang side stand clear of the windows and doors of the wall below
    const B = project.twoStorey().building, south = B.walls.find((x) => x.id === 'south'), len = Math.hypot(south.b[0] - south.a[0], south.b[1] - south.a[1]), ux = (south.b[0] - south.a[0]) / len;
    const opens = B.openings.filter((o) => o.wall === 'south').map((o) => { const c = south.a[0] + ux * (len / 2 + o.centre); return [c - o.width / 2 - 100, c + o.width / 2 + 100]; });
    for (const r of (m.layout.drainage?.runs ?? []).filter((x) => x.line[0][1] < -3600)) for (const p of r.pipes) if (opens.some(([a, b]) => p[0] > a && p[0] < b)) fail(`a downpipe at x ${Math.round(p[0])} in front of an opening of wall south below`);
    const rim = run(project.overhangHouse(), cat, rules).model.strength.find((x) => /Rim joist under wall south2 of the overhang/.test(x.member));
    if (!rim?.ok || !/jack studs beside opening w11/.test(rim.section)) fail(`the rim joist under the upper wall is not checked for the jack studs: ${rim?.section}`);
  }],
  ['the uplift of the back ends through the wall under them: its weight, else steel straps and the anchor bolts', (fail) => {
    const m = run(project.overhangHouse(), cat, rules).model, u = m.strength.find((x) => /Uplift of the overhang through wall i1/.test(x.member));
    if (!u?.ok || u.checks.length !== 1) fail(`the template's back ends are not checked against the weight of wall i1: ${JSON.stringify(u)?.slice(0, 200)}`);
    const deep = run(moved('twoStorey', 1, -3600, -600), cat, rules).model, d = deep.strength.find((x) => /Uplift of the overhang through wall i1/.test(x.member));
    if (!d?.ok || !d.checks.some((c) => /steel strap/.test(c.check)) || !d.checks.some((c) => /anchor bolt/.test(c.check))) fail(`600 mm: no steel straps through wall i1: ${JSON.stringify(d?.checks?.map((c) => c.check))}`);
    if (!deep.items.some((i) => i.id === 'tension_strap' && /back ends of the cantilevered joists/.test(i.note ?? ''))) fail('the straps are not on the list');
  }],
  ['deeper than 600 mm: the joists built up into cantilever beams of three plies, by calculation, with a warning', (fail) => {
    const m = run(moved('twoStorey', 1, -3600, -800), cat, rules).model;
    // the bathroom upstairs is far from the stack between joists c/c 300 of 135: the template's plan, not the overhang
    for (const t of bad(m).filter((x) => !/services\.|strength\.floor|storey\.overhang/.test(x))) fail(t);
    const w = m.messages.filter((x) => x.type === 'warning' && x.code === 'storey.overhang');
    if (w.length !== 1 || !/800 mm over wall south: deeper than the 600 mm of practice/.test(w[0].text) || !/structural engineer designs them/.test(w[0].text)) fail(`no warning on the deep overhang: ${w.map((x) => x.text).join(' | ')}`);
    if (!m.messages.some((x) => x.type === 'warning' && x.code === 'strength.floor' && /tripled – three plies 45 × 220/.test(x.text))) fail('the joists are not tripled with a warning');
    const c = m.strength.find((x) => /overhang over wall south/.test(x.member));
    if (!c?.ok || !/3 × 45 × 220 C24 \(tripled\)/.test(c.section) || !c.checks.some((r) => /built-up cantilever beam/.test(r.check))) fail(`the cantilever beam is not checked: ${c?.section}`);
    if (m.fixings.filter((f) => /ply – ply of the tripled joist/.test(f.label)).length < 100) fail('the plies of the tripled joists are not screwed together');
    // the plies stand side by side, three to a pack, the middle one where the spacing put the joist
    const xs = [...new Set(m.parts.filter((d) => d.role === ROLE.joist && /^storey\/joist\//.test(d.element ?? '')).map((d) => Number(d.element.split('/')[2])))].sort((a, b) => a - b);
    const packs = []; for (const a of xs) { const l = packs.at(-1); if (l && Math.abs(l.at(-1) + 45 - a) < 1) l.push(a); else packs.push([a]); }
    if (!packs.every((p) => p.length % 3 === 0)) fail(`joist packs of ${[...new Set(packs.map((p) => p.length))].join(', ')} plies`);
  }],
];
