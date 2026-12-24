// An upper storey that overhangs the ground storey (utkragning, overhang.js): the template, an overhang on the other long
// side and on both, and every refusal with its way out (a smaller upper storey, an overhang over a gable wall, too far,
// under a tie roof, a cantilever that does not pass).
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
  ['refused: a smaller upper storey, an overhang over a gable wall, too far, under a tie roof, a cantilever that fails', (fail) => {
    if (!errorOf(moved('twoStorey', 1, -3600, 600), 'storey.setback').some((m) => /set back 600 mm from wall south/.test(m.text))) fail('a set-back upper storey is not refused');
    if (!errorOf(moved('twoStorey', 0, 5700, 300), 'storey.overhang').some((m) => /run along that wall/.test(m.text))) fail('an overhang over a gable wall is not refused');
    if (!errorOf(moved('twoStorey', 1, -3600, -700), 'storey.overhang').some((m) => /at most 600 mm/.test(m.text))) fail('an overhang of 700 mm is not refused');
    if (!errorOf(moved('storeyAndHalfTie', 1, -3600, -300), 'storey.overhang').some((m) => /floor as tie/.test(m.text))) fail('an overhang under a tie roof is not refused');
    if (!errorOf(moved('twoStorey', 1, -3600, -500), 'strength.floor').some((m) => /carries the overhang over wall south/.test(m.text))) fail('a cantilever that fails is not refused');
  }],
];
