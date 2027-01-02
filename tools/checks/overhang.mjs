// An upper storey that overhangs the ground storey (utkragning, overhang.js): the template, an overhang on the other long
// side and on both, over a gable wall on lookout joists, under a tie roof, and every refusal with its way out (a smaller
// upper storey, too far, a cantilever that does not pass also doubled, under a tie roof a dormer, a set-back or a gable);
// doubled joists where single ones fail, and the uplift of the back ends through the wall under them.
import { cat, rules, project, run, halfTieL } from './shared.mjs';
import { ROLE } from '../../app/js/core/roles.js';

const amount = (m, id) => [...(m.quantities.values?.() ?? m.quantities)].find((q) => q.id === id)?.amount ?? 0;
// (a pull of an upper panel between doubled joists or on a lookout joist is a fair warning on these changed plans; the templates have none: floorties.mjs, templates)
const bad = (m) => m.messages.filter((x) => x.type !== 'info' && !/no stud of a wall under them and no joist/.test(x.text)).map((x) => `[${x.type}] ${x.code}: ${x.text}`);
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
/**
 * The two-storey house as an L (a wing 2.8 × 4 m at the north-east, the joists along y in two bands) with the upper
 * storey moved out d mm over the south wall (both bands) or over the end of the wing (`northw`, one band).
 */
export function lTwo(d, side) {
  const p = project.twoStorey(), B = p.building, X = 5700, Y = 3600, K = 2935, N = 7600;
  const ext = (id, a, b) => ({ id, a, b, exterior: true });
  const ring = (s, y0, n = N) => [ext('south' + s, [-X, y0], [X, y0]), ext('east' + s, [X, y0], [X, n]), ext('northw' + s, [X, n], [K, n]), ext('wing' + s, [K, n], [K, Y]), ext('north' + s, [K, Y], [-X, Y]), ext('west' + s, [-X, Y], [-X, y0])];
  B.walls = [...ring('', -Y), ...B.walls.filter((w) => !w.exterior), { id: 'i6', a: [K, Y], b: [X, Y], exterior: false, buildUp: 'interior_95', loadBearing: true }];
  const op = (id, wall, kind, centre, width, height, extra = {}) => ({ id, wall, kind, centre, width, height, sill: null, header: 'auto', ...(kind === 'door' ? { hinge: 'left' } : {}), ...extra });
  B.openings = B.openings.filter((o) => !['w4', 'd2'].includes(o.id));
  B.openings.push(op('d2', 'north', 'door', 1317.5, 2400, 2100), op('w4', 'east', 'window', -200, 1600, 1100), op('w7', 'northw', 'window', 0, 1600, 1300), op('p3', 'i6', 'door', 0, 1800, 2100, { product: 'passage' }));
  B.rooms.push({ id: 'r7', name: 'Family room', type: 'living', poly: [[K, Y], [X, Y], [X, N], [K, N]] });
  const U = B.storeys[0], yU = side === 'south' ? -Y - d : -Y, yN = side === 'south' ? N : N + d, mv = (q) => (side === 'south' && Math.abs(q[1] + Y) < 1 ? [q[0], yU] : side !== 'south' && Math.abs(q[1] - N) < 1 ? [q[0], yN] : q);
  const len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const inner = U.walls.filter((w) => !w.exterior).map((w) => { const L0 = len(w), a0 = w.a, n = { ...w, a: mv(w.a), b: mv(w.b) }; const back = ((a0[0] - n.a[0]) * (n.b[0] - n.a[0]) + (a0[1] - n.a[1]) * (n.b[1] - n.a[1])) / len(n); for (const o of U.openings.filter((x) => x.wall === w.id)) o.centre += L0 / 2 + back - len(n) / 2; return n; });
  U.walls = [...ring('2', yU, yN), ...inner, { id: 'j7', a: [K, Y], b: [X, Y], exterior: false }];
  U.openings = U.openings.filter((o) => !['w14', 'w15', 'w16'].includes(o.id));
  U.openings.push(op('w14', 'north2', 'window', 2317.5, 1200, 1300), op('w15', 'north2', 'window', -1382.5, 1200, 1300), op('w20', 'northw2', 'window', 0, 1200, 1300), op('d17', 'j7', 'door', 0, 900, 2100));
  for (const o of U.openings.filter((o) => o.id === 'w19')) o.centre = -200;
  U.rooms = U.rooms.map((r) => ({ ...r, poly: r.poly.map(mv) }));
  U.rooms.push({ id: 'r18', name: 'Storage 2', type: 'storage', poly: [[K, Y], [X, Y], [X, yN], [K, yN]] });
  p.building.services = { ...(p.building.services ?? {}), cooker: 'recirculate' };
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
    const n = (x) => x.items.find((i) => i.id === 'angle_bracket_70_screwed')?.count ?? 0;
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
  ['over a gable wall: lookout joists on a doubled (or more) joist, hangers down and up, its net uplift, rim, soffit', (fail) => {
    const p = moved('twoStorey', 0, -5700, -400), m = run(p, cat, rules).model, two = run(project.twoStorey(), cat, rules).model;
    for (const t of bad(m)) fail(t);
    const x = (d) => Math.min(...d.bottom.map((q) => q[0]));
    const look = m.parts.filter((d) => d.role === ROLE.joist && /Lookout/.test(d.name));
    if (look.length < 15 || !look.every((d) => Math.abs(x(d) - (-6100 + 45)) < 1)) fail(`${look.length} lookout joists, not all from the rim at x = −6100`);
    if (!look.every((d) => d.length >= 6 * 400 - 100)) fail('a lookout joist does not reach 6 × the overhang inside the wall');
    if (m.parts.some((d) => d.role === ROLE.joist && !/Lookout/.test(d.name) && x(d) < -5700 + 6 * 400 - 50 && x(d) > -5700 + 50 && d.section !== '45x220')) fail('a regular joist is left in the zone of the lookouts');
    if (!m.parts.some((d) => d.role === ROLE.rimJoist && Math.abs(x(d) - -6100) < 1)) fail('no rim joist on the tips of the lookouts');
    if (!m.parts.some((d) => d.role === ROLE.eavesBlocking && /gable wall under the overhang/.test(d.name))) fail('no blocking between the lookouts on the gable wall');
    for (const role of [ROLE.soffit, ROLE.windBarrierBoard, ROLE.vapourBarrier, ROLE.insulation]) if (!m.shapes.some((d) => d.role === role && /lookout|over the gable/i.test(d.name))) fail(`no ${role} under the overhang over the gable`);
    const s = (re) => m.strength.find((r) => re.test(r.member));
    const lk = s(/^Lookout joists over gable wall west/), hd = s(/^Joist of [234] plies at the lookouts of gable wall west/), up = s(/^Net uplift on the joist of [234] plies at the lookouts/);
    if (!lk?.ok || !lk.checks.some((c) => /uplift of the back end/.test(c.check)) || !lk.checks.some((c) => /NBC 9.23.9.9/.test(c.ref))) fail('the lookouts are not checked as cantilevers');
    if (!hd?.ok) fail(`the joist the lookouts hang on is not checked: ${hd?.member} ${hd?.governs}`);
    if (!up?.ok || !up.checks.some((c) => /uplift of the lookouts/.test(c.check))) fail('no net uplift on the joist the lookouts hang on');
    const hg = s(/^Joist hangers/);
    if (!hg?.checks.some((c) => /lookout joist on the joist of several plies, uplift/.test(c.check) && /R2/.test(c.ref))) fail('the hangers of the lookouts are not checked in uplift');
    if (!m.messages.some((q) => q.code === 'storey.overhang' && /lookout joists \(utliggare\)/.test(q.text))) fail('no info on the lookouts');
    if (!(m.physics.elements.some((e) => /overhang/.test(e.name) && e.A > 2))) fail('the floor over the overhang over the gable is not in the energy balance');
    for (const id of ['wind_barrier_board_12', 'facade_flashing', 'eaves_vent']) if (!(amount(m, id) > amount(two, id))) fail(`${id} not more than without the overhang`);
    // too far, or with an overhang over a long wall as well: refused with the way out
    if (!errorOf(moved('twoStorey', 0, -5700, -700), 'storey.overhang').some((q) => /lookout joists carry at most 600 mm/.test(q.text))) fail('an overhang of 700 mm over a gable is not refused');
    const both = moved('overhangHouse', 0, -5700, -300);
    if (!errorOf(both, 'storey.overhang').some((q) => /would meet over the corner/.test(q.text))) fail('lookouts and cantilevers meeting over a corner are not refused');
  }],
  ['under a tie roof: the joists run on past the eaves wall, the rafter feet on their ends, the tie checked with that end', (fail) => {
    // the storey and a half with its north eaves wall drawn 300 mm out (its dormer taken away, the bathroom under it a store room)
    const tieOver = (d) => { const p = moved('storeyAndHalfTie', 1, 3600, d), U = p.building.storeys[0]; U.dormers = U.dormers.filter((x) => x.wall !== 'north2'); for (const r of U.rooms) if (r.type === 'bathroom') { r.name = 'Store room'; delete r.type; } return p; };
    const m = run(tieOver(300), cat, rules).model, base = run(tieOver(0), cat, rules).model;
    for (const t of bad(m)) fail(t);
    const y = (d) => Math.max(...d.bottom.map((q) => q[1])), top = (mm, role) => Math.max(...mm.parts.filter((d) => d.role === role).map(y));
    if (Math.abs(top(m, ROLE.joist) - top(base, ROLE.joist) - 300) > 1) fail(`the joists end ${Math.round(top(m, ROLE.joist) - top(base, ROLE.joist))} mm further out, not 300`);
    if (Math.abs(top(m, ROLE.rafter) - top(base, ROLE.rafter) - 300) > 1) fail('the rafter feet do not move out with the joist ends');
    const tie = m.strength.find((r) => /^Floor joists as tie/.test(r.member));
    if (!tie?.ok || !tie.checks.some((c) => /300 mm further out: the overhang/.test(c.check))) fail('the joist as tie is not checked with the rafter foot on the longer end');
    if (!m.messages.some((q) => q.code === 'storey.overhang' && /Overhang under the tie roof/.test(q.text))) fail('no info on the overhang under the tie roof');
    for (const role of [ROLE.soffit, ROLE.windBarrierBoard]) if (!m.shapes.some((d) => d.role === role && /overhang/i.test(d.name))) fail(`no ${role} under the overhang`);
    if (!m.physics.elements.some((e) => /overhang/.test(e.name) && e.A > 3)) fail('the floor of the overhang is not in the energy balance');
    if (!(amount(m, 'facade_flashing') > amount(base, 'facade_flashing'))) fail('no drip flashing at the gables');
    // refused with the way out: a dormer in the overhanging wall, set back, over a gable, too far
    for (const [what, p, re] of [['a dormer', moved('storeyAndHalfTie', 1, -3600, -300), /dormer k2 stands in wall south2/], ['set back', tieOver(-300), /set back 300 mm from wall north/], ['a gable', moved('storeyAndHalfTie', 0, -5700, -300), /outside gable wall west/], ['too far', tieOver(700), /more than the 600 mm/]]) {
      if (!errorOf(p, 'storey.overhang').some((q) => re.test(q.text) && /floor as tie/.test(q.text))) fail(`under a tie roof, ${what} is not refused`);
    }
  }],
  ['under a tie roof over two roof strips (an L): each strip its own overhang', (fail) => {
    // the eaves walls of the upper storey (north wide y 7400, north narrow y 5600, south y 0) moved out, the walls at their ends with them
    const over = (wide, narrow, south = 0, structure = 'rafter_tie') => {
      const p = halfTieL(), S = p.building.storeys[0], along = (w) => Math.abs(w.a[1] - w.b[1]) < 1;
      p.building.roof.structure = structure; S.dormers = [];
      const d = (w, q) => (q[1] === 7400 ? wide : q[1] === 0 ? -south : q[1] === 5600 && (along(w) || q[0] === -6000 || w.exterior) ? narrow : 0);
      for (const w of S.walls.filter((x) => x.exterior)) [w.a, w.b] = [w.a, w.b].map((q) => [q[0], q[1] + d(w, q)]);
      return p;
    };
    const base = run(over(0, 0), cat, rules).model, y1 = (d) => Math.max(...d.bottom.map((q) => q[1])), y0 = (d) => Math.min(...d.bottom.map((q) => q[1])), x = (d) => Math.min(...d.bottom.map((q) => q[0]));
    for (const [what, wide, narrow, south] of [['the wide strip', 300, 0, 0], ['the narrow strip', 0, 300, 0], ['each its own', 200, 400, 0], ['the straight side', 0, 0, 300]]) {
      const m = run(over(wide, narrow, south), cat, rules).model;
      for (const t of bad(m).filter((q) => !/storey.stairs/.test(q))) fail(`${what}: ${t}`);
      for (const [east, d] of [[true, wide], [false, narrow]]) for (const role of [ROLE.joist, ROLE.rafter]) {
        const of = (mm) => mm.parts.filter((q) => q.role === role && (x(q) >= 0) === east), n = Math.max(...of(m).map(y1)) - Math.max(...of(base).map(y1)), s = Math.min(...of(base).map(y0)) - Math.min(...of(m).map(y0));
        if (Math.abs(n - d) > 1 || Math.abs(s - south) > 1) fail(`${what}, ${east ? 'wide' : 'narrow'} strip: ${role} ${Math.round(n)} mm further out north and ${Math.round(s)} south, not ${d} and ${south}`);
      }
      const A = m.physics.elements.filter((e) => /overhang/.test(e.name)).reduce((t, e) => t + e.A, 0), want = (6000 * (wide + narrow) + 12000 * south) / 1e6;
      if (Math.abs(A - want) > 0.25 * want) fail(`${what}: ${A.toFixed(2)} m² of floor over the outside air, drawn ${want.toFixed(2)}`);
      // the rafter foot stands on the whole bevel: the top of the joist runs on to the line of the rafters
      const j = m.parts.filter((q) => q.role === ROLE.joist && x(q) >= 0 && y1(q) > 7400), top = Math.max(...j.flatMap((q) => q.bottom).filter((q) => q[2] > 2700).map((q) => q[1]));
      if (Math.abs(top - 7400 - wide) > 1) fail(`${what}: the top of the joist ends at ${Math.round(top)}, not on the line of the rafters (${7400 + wide})`);
    }
    for (const [what, p, re] of [['set back', over(-300, 0), /set back 300 mm from wall e2/], ['too far', over(0, 700), /700 mm outside wall e4/]]) if (!errorOf(p, 'storey.overhang').some((q) => re.test(q.text))) fail(`${what} is not refused`);
  }],
  ['refused: a smaller upper storey, deeper than 900 mm, a cantilever that fails', (fail) => {
    if (!errorOf(moved('twoStorey', 1, -3600, 600), 'storey.setback').some((m) => /set back 600 mm from wall south/.test(m.text))) fail('a set-back upper storey is not refused');
    if (!errorOf(moved('twoStorey', 1, -3600, -950), 'storey.overhang').some((m) => /up to 900 mm with the joists doubled or tripled/.test(m.text))) fail('an overhang of 950 mm is not refused');
    const heavy = moved('twoStorey', 1, -3600, -900); heavy.site.snowLoad = 3.5;
    if (!errorOf(heavy, 'strength.floor').some((m) => /single, doubled or tripled, carries the overhang over wall south/.test(m.text))) fail('a cantilever that fails also tripled is not refused');
  }],
  ['doubled joists where a single joist does not carry the tip: a warning, two plies screwed together, checked as 90', (fail) => {
    const m = run(moved('twoStorey', 1, -3600, -500), cat, rules).model;
    const w = m.messages.filter((x) => x.type !== 'info' && !/no stud of a wall under them and no joist/.test(x.text));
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
  ['on an L: each band cantilevers over the wall at its end, one entry per wall, the rest of the floor as before', (fail) => {
    for (const [side, d, wall, bands] of [['south', 300, 'south', 2], ['northw', 400, 'northw', 1]]) {
      const m = run(lTwo(d, side), cat, rules).model, what = `${d} mm over wall ${wall}`;
      // (the ceiling over the 2.8 m wide neck of the wing is too weak a plate for the wind: an error that belongs there)
      for (const t of bad(m).filter((x) => !/strength\.floor: Floor of the upper storey: no single joist|strength\.diaphragm: Strength: Ceiling as a stiff plate/.test(x))) fail(`${what}: ${t}`);
      if (!m.messages.some((x) => x.code === 'storey.overhang' && x.type === 'info' && x.text.includes(`${d} mm outside wall ${wall}`))) fail(`${what}: no info on the overhang`);
      const c = m.strength.filter((x) => x.member === `Floor joists of the upper storey: overhang over wall ${wall}`);
      if (c.length !== 1 || !c[0].ok) fail(`${what}: ${c.length} cantilever entries`);
      if (m.strength.some((x) => /overhang over wall/.test(x.member) && !x.member.endsWith(wall))) fail(`${what}: a cantilever over another wall`);
      const tip = (dd) => dd.role === ROLE.rimJoist && /cantilevered joists/.test(dd.note ?? '');
      const rims = m.parts.filter(tip), ys = rims.map((dd) => Math.round(Math.min(...[...dd.bottom, ...dd.top].map((q) => q[1])))), want = side === 'south' ? -3600 - d : 7600 + d - 45;
      if (!rims.length || ys.some((y) => Math.abs(y - want) > 1)) fail(`${what}: rims on the joist ends at y ${[...new Set(ys)].join(', ')}, not ${want}`);
      // the joists of the bands at that wall run out to the rim, the others stop at their walls
      const reach = (x0, x1) => m.parts.filter((dd) => dd.role === ROLE.joist && /^storey\/joist\//.test(dd.element ?? '')).filter((dd) => { const P = [...dd.bottom, ...dd.top]; const x = Math.min(...P.map((q) => q[0])); return x > x0 && x < x1; }).map((dd) => side === 'south' ? Math.min(...[...dd.bottom, ...dd.top].map((q) => q[1])) : Math.max(...[...dd.bottom, ...dd.top].map((q) => q[1])));
      const out = (ys2) => ys2.some((y) => side === 'south' ? y < -3600 - 1 : y > 7600 + 1);
      if (!out(reach(3000, 5600))) fail(`${what}: the joists of the wing band do not cantilever`);
      if (out(reach(-5600, 2800)) !== (bands === 2)) fail(`${what}: the joists of the main band ${bands === 2 ? 'do not cantilever' : 'cantilever'}`);
      if (!(m.physics.Aom > 0) || !m.physics.elements.some((e) => /over the outside air|overhang/i.test(e.name))) fail(`${what}: the floor over the outside air is not in the energy balance`);
    }
    // on the L too: an upper wall moved off a wall the joists run along, or set back, is refused with the way out
    const east = lTwo(0, 'south'), U = east.building.storeys[0], mv = (q) => (Math.abs(q[0] - 5700) < 1 ? [6000, q[1]] : q);
    for (const w of U.walls.filter((x) => x.exterior)) { w.a = mv(w.a); w.b = mv(w.b); }
    if (!errorOf(east, 'storey.overhang').some((x) => /joists run along that wall/.test(x.text))) fail('an L: an overhang over a wall along the joists is not refused');
    if (!errorOf(lTwo(-300, 'northw'), 'storey.setback').some((x) => /set back 300 mm from wall northw: a strip of/.test(x.text))) fail('an L: a set-back strip of 300 mm is not refused');
  }],
];
