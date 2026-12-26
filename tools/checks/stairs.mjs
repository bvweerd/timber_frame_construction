// The stair built on site, the quarter landing, a bought stair, the stairs opening at the face of a wall.
import { cat, rules, project, run } from './shared.mjs';
import { sweep } from '../../app/js/generate/house/stairdoors.js';

// the straight flight is tested in the living room of the two-storey house (the template has a quarter landing in the hall)
const straight = () => { const p = project.twoStorey(); p.building.storeys[0].stairs = { x0: -1500, y0: 400, x1: 1710, y1: 1450 }; p.building.walls.find((w) => w.id === 'i5').a[0] = 2935; Object.assign(p.building.walls.find((w) => w.id === 'i5'), { b: [2935, 1200] }); p.building.openings = p.building.openings.filter((o) => o.id !== 'p1'); return p; };

export const checks = [
  ['a door that hits the stair or opens over it', (fail) => {
    const warned = (p, re) => run(p, cat, rules).model.messages.some((x) => x.type === 'warning' && re.test(x.text));
    if (warned(project.twoStorey(), /hits the stair|swings out over/)) fail('a warning without a door at the stair');
    if (!warned(straight(), /door d15 of the upper storey swings out over/)) fail('door d15 opens over the stairs opening without a warning');
    // a door in the wall beside the flight, hung in front of it: one of the two hinge sides or the other side of the wall hits
    const p = straight(), wall = { id: 'zz', a: [0, 350], b: [2600, 350], exterior: false };
    p.building.walls.push(wall); p.building.openings.push({ id: 'zd', wall: 'zz', kind: 'door', centre: 0, width: 900, height: 2100, hinge: 'left' });
    const q = structuredClone(p), z = q.building.walls.find((w) => w.id === 'zz'); [z.a, z.b] = [z.b, z.a];
    if (warned(p, /door zd hits/) === warned(q, /door zd hits/)) fail('the side the door opens to makes no difference');
    // the same, chosen on the door itself (opens: 'other') instead of turning the wall
    const o = structuredClone(p); o.building.openings.find((x) => x.id === 'zd').opens = 'other';
    if (warned(o, /door zd hits/) !== warned(q, /door zd hits/)) fail("opens: 'other' does not turn the leaf over to the other side of its wall");
    // the leaf on the other side: the swept floor mirrored over the wall
    const w = { a: [0, 0], u: [1, 0], v: [0, 1], layers: [{ p: -45, q: 45 }] }, door = { u0: 1000, u1: 1900, hinge: 'left' };
    const one = sweep(w, door)[0], two = sweep(w, { ...door, opens: 'other' })[0];
    if (!(Math.min(...one.map((q) => q[1])) >= 44 && Math.max(...two.map((q) => q[1])) <= -44)) fail(`the sweep of a door: ${JSON.stringify(one)} and, turned over, ${JSON.stringify(two)}`);
  }],
  ['the railing posts on a quarter landing that stands free', (fail) => {
    for (const landing of [1, 2, 3]) for (const railing of [undefined, { height: '1100', infill: 'built' }]) {
      const p = straight();
      Object.assign(p.building.storeys[0].stairs, { shape: 'quarter', landing });
      if (railing) p.building.railing = railing;
      const m = run(p, cat, rules).model, r = m.strength.find((x) => x.member === 'Railing posts, landing of the stairs');
      if (!r?.ok) fail(`landing after ${landing} risers: ${r ? 'the posts do not pass' : 'not checked'}`);
      if (!m.parts.some((d) => d.name === 'Stair landing noggin')) fail('no noggin behind the posts');
    }
  }],
  ['the railing drawn along every open side of the flights and landings, stopped at the ceiling beside the opening', (fail) => {
    const make = { quarter: () => project.twoStorey(), straight, cut: () => { const p = straight(); p.building.stairs = 'cut'; return p; } };
    for (const shape of ['winder', 'half', 'halfwinder']) make[shape] = () => { const p = project.twoStorey(), s = p.building.storeys[0].stairs; s.shape = shape; if (shape !== 'winder') s.y0 -= 1000; return p; };
    for (const [what, f] of Object.entries(make)) {
      const p = f(), m = run(p, cat, rules).model, s = p.building.storeys[0].stairs, zU = m.layout.stairs.zUnder, H = rules.framing.railing.height_mm;
      // the railing of the flights has upright faces across (n level); the one round the opening upstairs lies on its plan
      const R = m.shapes.filter((d) => /^Railing/.test(d.name) && Math.abs(d.n[2]) < 0.5), of = (k) => R.filter((d) => d.name === `Railing: ${k}`), pts = (d) => [...d.bottom, ...d.top];
      if (!of('handrail').length || !of('post').length || of('baluster').length < 10) { fail(`${what}: ${of('handrail').length} handrails, ${of('post').length} posts, ${of('baluster').length} balusters`); continue; }
      for (const d of R) if (pts(d).some((q) => q[2] > zU + 1 && (q[0] < Math.min(s.x0, s.x1) - 25 || q[0] > Math.max(s.x0, s.x1) + 25 || q[1] < Math.min(s.y0, s.y1) - 25 || q[1] > Math.max(s.y0, s.y1) + 25))) { fail(`${what}: ${d.name} runs into the floor beside the opening`); break; }
      if (R.some((d) => pts(d).some((q) => q[2] < -1))) fail(`${what}: a railing goes through the floor`);
      // the handrail over the nosing of every tread beside it: the height asked, no less
      for (const d of of('handrail')) for (const [i, t] of m.layout.stairs.treads.entries()) {
        const c = [0, 1].map((k) => (d.bottom[0][k] + d.bottom[1][k]) / 2), z = (m.layout.stairs.treadZ ?? [])[i] ?? (i + 1) * m.layout.stairs.rise, near = [t[0], t[3]].find((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 100);
        if (near && Math.max(d.bottom[2][2], d.bottom[3][2]) - z < H - 2 * m.layout.stairs.rise) fail(`${what}: the handrail is too low at tread ${i + 1}`);
      }
      // the list buys what is drawn: two bolts a post, and the metres of the bottom rails
      const all = m.shapes.filter((d) => d.name === 'Railing: post').length, bolts = m.items.filter((i) => i.id.startsWith('railing_bolt_')).reduce((x, i) => x + i.count, 0);
      if (bolts !== 2 * all) fail(`${what}: ${bolts} bolts for ${all} posts drawn`);
      const gaps = of('baluster').flatMap((d) => { const c = d.bottom[0], e = of('baluster').filter((x) => x !== d && Math.abs(x.n[0] - d.n[0]) < 0.01).map((x) => Math.hypot(x.bottom[0][0] - c[0], x.bottom[0][1] - c[1])); return e.length ? [Math.min(...e) - 45] : []; });
      if (Math.max(...gaps) > rules.framing.railing.infill.gap_mm + 1 + 95 + rules.framing.railing.infill.gap_mm) fail(`${what}: ${Math.round(Math.max(...gaps))} mm between two balusters`);
    }
  }],
  ['the stair built on site', (fail, ctx) => {
    // the stair built on site (stairs.js): rise, going and step rule within the rules, headroom, the parts, no bought
    // stair; a bought stair is an item and no parts; a top end chosen by the user is kept and named, never moved
    {
      const T = rules.framing.house.storey.stairs, r = run(straight(), cat, rules).model, S = r.layout.stairs;
      if (!S) fail('stairs: the two-storey house has no stair built on site');
      else {
        if (S.rise < T.rise_mm[0] - 1e-6 || S.rise > T.rise_mm[1] + 1e-6 || S.going < T.going_min_mm || S.step < T.step_length_mm[0] - 1e-6 || S.step > T.step_length_mm[1] + 1e-6) fail(`stairs: rise ${S.rise} / going ${S.going} / step ${S.step} outside the rules`);
        if (Math.abs(S.n * S.rise - S.Htot) > 0.5) fail('stairs: the risers do not add up to the floor height');
        if (S.headroom < T.headroom_mm) fail(`stairs: headroom ${Math.round(S.headroom)} mm`);
        const n = (name) => r.parts.filter((d) => d.name === name && !d.of).length;
        if (n('Stair stringer (vangstycke)') !== 2 || n('Stair tread (plansteg)') !== S.n - 1 || S.stringer.kind !== 'glulam' || !S.housing || r.items.some((x) => x.id === 'threaded_rod_m10')) fail('stairs: not 2 housed limträ stringers with n − 1 treads and tie rods');
        if (r.items.some((x) => x.id === 'stair_straight')) fail('stairs: a bought stair next to the one built on site');
      }
      const g = straight(); g.building.stairs = 'cut';
      const rg = run(g, cat, rules).model;
      if (rg.layout.stairs?.stringer.kind !== 'solid' || !rg.parts.some((d) => d.name === 'Stair wall stud') || rg.messages.some((m) => m.type === 'error')) fail('stairs: the cut stringers on stud walls are not built cleanly');
      for (const turn of ['auto', 'left', 'right']) {   // the quarter landing: a frame, two flights, the risers add up, no errors
        const q = project.twoStorey(); Object.assign(q.building.storeys[0].stairs, { shape: 'quarter', turn });
        const rq = run(q, cat, rules).model, Q = rq.layout.stairs;
        // the template's opening lies against wall i1: turning left the lower flight would run into it – a warning names it
        if (turn === 'left') { if (!rq.messages.some((m) => m.type === 'warning' && /runs into wall i1/.test(m.text))) fail('stairs: a quarter landing turning into wall i1 is not reported'); continue; }
        if (Q?.shape !== 'quarter' || Q.n1 + Q.n2 !== Q.n || !rq.parts.some((d) => d.name === 'Stair landing joist') || rq.messages.some((m) => m.type === 'error')) fail(`stairs: the quarter landing (${turn}) is not built cleanly`);
        if (turn === 'auto' && (Q.headroom < 2000 || rq.messages.some((m) => m.type === 'warning' && m.code === 'storey.stairs'))) fail('stairs: the automatic quarter landing does not find headroom and room in front of the bottom step');
      }
      // cut stringers with a landing: each flight on its stud walls (a short lower flight on the floor), no errors
      for (const [shape, landing] of [['quarter', undefined], ['half', undefined], ['quarter', 6]]) {
        const q = project.twoStorey(); q.building.stairs = 'cut'; Object.assign(q.building.storeys[0].stairs, { shape, ...(landing ? { landing } : {}) });
        const rq = run(q, cat, rules).model, Q = rq.layout.stairs, err = rq.messages.filter((m) => m.type === 'error');
        const walls = new Set(rq.parts.filter((d) => d.name === 'Stair wall bottom plate').map((d) => d.element.split('/')[1]));
        if (Q?.shape !== shape || Q.stringer.kind !== 'solid' || rq.parts.some((d) => d.name === 'Stair tread (plansteg)' && !/stairs\/(upper|lower)\//.test(d.element ?? ''))) fail(`stairs: cut stringers with a ${shape} landing not built`);
        if (!walls.has('upper') || (landing && !walls.has('lower'))) fail(`stairs: cut stringers with a ${shape} landing: stud walls missing (${[...walls]})`);
        for (const m of err) fail(`stairs: cut stringers with a ${shape} landing${landing ? ` after ${landing}` : ''}: ${m.text}`);
      }
      const p = project.twoStorey(); p.building.stairs = 'bought';
      const rb = run(p, cat, rules).model;
      if (!rb.items.some((x) => x.id === 'stair_straight') || rb.parts.some((d) => /^Stair /.test(d.name)) || rb.layout.stairs) fail('stairs: a bought stair is not an item only');
      const q = straight(); q.building.storeys[0].stairs.top = 'x0';
      const rq = run(q, cat, rules).model;
      if (rq.layout.stairs?.top !== 'x0' || !rq.messages.some((m) => m.code === 'storey.stairs' && /arriving at the x0 end/.test(m.text))) fail('stairs: the top end chosen by the user is not kept and named');
    }
  }],
  ['a stair with winding treads instead of the landing', (fail) => {
    for (const [longer, width] of [[300, 0], [600, 0], [600, -70]]) for (const turn of ['auto', 'right']) {
      const p = project.twoStorey(), s = p.building.storeys[0].stairs;
      Object.assign(s, { shape: 'winder', turn, x0: s.x0 - longer, y0: s.y0 - width });
      const m = run(p, cat, rules).model, S = m.layout.stairs, bad = m.messages.filter((x) => x.type === 'error' || (x.type === 'warning' && x.code === 'storey.stairs' && !/free width/.test(x.text)));
      if (S?.shape !== 'winder') { fail('no winding stair'); continue; }
      for (const x of bad) fail(`winding stair, opening ${longer} mm longer, ${width}: ${x.text}`);
      const N = S.winders.length;
      if (S.n1 + (N - 1) + S.n2 !== S.n) fail(`the risers do not add up: ${S.n1} + ${N - 1} + ${S.n2} of ${S.n}`);
      if ((Math.PI * S.width) / 4 / N < rules.framing.house.storey.stairs.going_min_mm) fail('the going on the walking line is under the least');
      const area = (q) => Math.abs(q.reduce((t, a, i) => { const b = q[(i + 1) % q.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
      if (Math.abs(S.winders.reduce((t, w) => t + area(w.poly), 0) - S.width ** 2) > 10) fail('the winding treads do not fill the square of the turn');
      if (m.parts.filter((d) => d.name === 'Stair winder rim' && /riser$/.test(d.element ?? '')).length !== N - 1) fail('a winding tread without a riser rim');
    }
  }],
  ['a stairs opening at the face of the carrying wall', (fail, ctx) => {
    // a stairs opening at the face of the wall that carries the joists: an edge header, no tail joists on that side,
    // the stringer screwed to the studs; 150 mm from the wall (no room for a header with tail joists) is an error
    {
      const r = run(project.twoStorey(), cat, rules).model;
      if (!r.parts.some((d) => d.name === 'Edge header (opening on the wall)') || !(r.fixings ?? []).some((f) => /stud of wall i1/.test(f.label)) || r.messages.some((m) => m.type === 'error')) fail('stairs: the opening at the face of wall i1 has no edge header or no screws into the wall studs');
      const p = project.twoStorey(); Object.assign(p.building.storeys[0].stairs, { y0: -1200, y1: -150 });
      if (!run(p, cat, rules).model.messages.some((m) => m.type === 'error' && /at the face of wall i1/.test(m.text))) fail('stairs: an opening 150 mm from the carrying wall is not an error that names the face of the wall');
    }
  }],
  ['the headroom over the stairs under the sloping ceiling of a storey and a half', (fail) => {
    const go = (dy) => { const p = project.storeyAndHalf(), st = p.building.storeys[0].stairs; st.y0 += dy; st.y1 += dy; return run(p, cat, rules).model.messages.filter((x) => x.code === 'stairs.headroom'); };
    if (go(0).length) fail(`under the ridge: ${go(0)[0].text}`);
    const low = go(-2000);
    if (!low.length || !/^Stairs: 1\d{3} mm headroom over a tread under the sloping ceiling/.test(low[0].text)) fail(`near the eaves: ${low[0]?.text ?? 'nothing said'}`);
  }],
];

checks.push(['the half landing: two flights side by side in an opening wide enough for both, a landing across them on six posts', (fail) => {
  for (const turn of ['auto', 'left', 'right']) {
    const p = project.twoStorey(); Object.assign(p.building.storeys[0].stairs, { shape: 'half', turn, y0: -2300 });
    const m = run(p, cat, rules).model, S = m.layout.stairs, bad = m.messages.filter((x) => x.type === 'error' || (x.type === 'warning' && /^(storey\.stairs|check\.)/.test(x.code)));
    if (S?.shape !== 'half' || S.n1 + S.n2 !== S.n) { fail(`half landing (${turn}): not built (${S?.shape})`); continue; }
    if (bad.length) fail(`half landing (${turn}): ${bad[0].text}`);
    if (S.width > 1100 || Math.abs(S.landing.length - (2 * S.width + rules.framing.house.storey.stairs.half_gap_mm)) > 1) fail(`half landing (${turn}): the flights do not share the opening (width ${S.width}, landing ${S.landing.length})`);
    if (turn === 'auto' && (S.headroom < 2000 || S.n1 < 5)) fail(`half landing: the landing is low (${S.n1} risers) or without headroom (${S.headroom})`);
    if (turn !== 'auto' && S.turn !== turn) fail(`half landing: turning ${S.turn}, ${turn} asked`);
    if (m.parts.filter((d) => d.name === 'Stair landing post').length !== 6) fail('half landing: not on six posts');
  }
  // the opening of the template only fits one flight: the lower one runs under the floor, the landing low for headroom
  const q = project.twoStorey(); Object.assign(q.building.storeys[0].stairs, { shape: 'half' });
  const r = run(q, cat, rules).model.layout.stairs;
  if (r?.shape !== 'half' || r.headroom < 2000) fail('half landing in a narrow opening: no headroom found');
}]);

checks.push(['winding treads with cut stringers, and winding treads in a half turn', (fail) => {
  const bad = (m) => m.messages.filter((x) => x.type === 'error' || (x.type === 'warning' && /^(storey\.stairs|check\.)/.test(x.code)));
  // winding treads with cut stringers: the boxes on the landing frame, each flight on its stud walls, no warning
  {
    const p = project.twoStorey(), s = p.building.storeys[0].stairs; p.building.stairs = 'cut';
    Object.assign(s, { shape: 'winder', x0: s.x0 - 600 });
    const m = run(p, cat, rules).model, S = m.layout.stairs;
    if (S?.shape !== 'winder' || S.stringer.kind !== 'solid') fail(`winding treads with cut stringers: ${S?.shape} ${S?.stringer.kind}`);
    if (!m.parts.some((d) => d.name === 'Stair wall stud') || !m.parts.some((d) => d.name === 'Stair winder rim')) fail('winding treads with cut stringers: no stud walls or no winder boxes');
    for (const x of bad(m).filter((x) => !/headroom/.test(x.text))) fail(`winding treads with cut stringers: ${x.text}`);
  }
  // a half turn: both corners wind, the trappöga and the second corner on a frame one rise above the first corner's top
  for (const kind of ['site', 'cut']) for (const turn of ['auto', 'left', 'right']) {
    const p = project.twoStorey(); p.building.stairs = kind; Object.assign(p.building.storeys[0].stairs, { shape: 'halfwinder', turn, y0: -2210 });
    const m = run(p, cat, rules).model, S = m.layout.stairs, T = rules.framing.house.storey.stairs;
    if (S?.shape !== 'halfwinder') { fail(`half turn (${kind}, ${turn}): not built (${S?.shape})`); continue; }
    const N = (S.winders.length - 1) / 2;
    if (S.n1 + 2 * N - 1 + S.n2 !== S.n) fail(`half turn (${kind}, ${turn}): the risers do not add up (${S.n1} + ${2 * N - 1} + ${S.n2} of ${S.n})`);
    if ((Math.PI * S.width) / 4 / N < T.going_min_mm) fail(`half turn (${kind}): the going on the walking line is under the least`);
    if (Math.abs(S.landing.zU - S.zL - N * S.rise) > 0.5) fail(`half turn (${kind}): the second frame is not one rise above the first corner's top tread`);
    if (m.parts.filter((d) => d.name === 'Stair winder rim' && /riser$/.test(d.element ?? '')).length !== 2 * (N - 1)) fail(`half turn (${kind}): a winding tread without a riser rim`);
    if (turn !== 'auto' && S.turn !== turn) fail(`half turn: turning ${S.turn}, ${turn} asked`);
    for (const x of bad(m)) fail(`half turn (${kind}, ${turn}): ${x.text}`);
  }
}]);

checks.push(['a stair along the joists hangs on a header, across them on a trimmer', (fail) => {
  // the joists of the two-storey house span in y: an opening long in y has the stringers on its short header
  const msg = (p) => run(p, cat, rules).model.messages.filter((x) => /^Stairs opening: (headers|trimmers)/.test(x.text)).map((x) => x.text).join(' | ');
  const p = project.twoStorey(); p.building.storeys[0].stairs = { x0: -2200, y0: -3250, x1: -1150, y1: -330, shape: 'winder' };
  const along = msg(p), across = msg(project.twoStorey());
  const [hA, tA] = along.split(' | '), [hX, tX] = across.split(' | ');
  if (!/stair along the joists hung on it/.test(hA) || /stringers/.test(tA ?? '')) fail(`along the joists: ${along}`);
  if (!/stair across the joists hung on it/.test(tX ?? '') || /stringers/.test(hX)) fail(`across the joists: ${across}`);
  // two flights side by side: the upper one hangs in one half of the edge, its inner stringer near mid-span
  const w = project.twoStorey(); w.building.storeys[0].stairs = { x0: -3250, y0: -3250, x1: -1150, y1: -330, shape: 'half' };
  const split = msg(w).split(' | ')[0];
  if (!/near mid-span/.test(split)) fail(`two flights along the joists: ${split}`);
}]);
