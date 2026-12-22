// Rafters with the floor as tie, collar ties and the dormer (docs/variants.md).
import { cat, rules, project, run } from './shared.mjs';

export const checks = [
  ['rafters on the floor, collars and the dormer, sk 2.0', (fail, ctx) => {
    // rafters with the floor as tie (docs/variants.md): from light to heavy snow without an error; the joists run past
    // the walls under the rafter feet, the eaves walls of the upper storey are knee walls inside, not load-bearing
    const sk = 2.0;
    {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error') fail(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
      if (sk === 2.0) {
        if (r.layout.exterior.south2 || r.layout.loadBearing.south2) fail('storey and a half, rafters on the floor: the eaves wall south2 is still exterior or load-bearing');
        if (!r.parts.some((d) => d.name === 'Eaves blocking')) fail('storey and a half, rafters on the floor: no eaves blocking between the joists');
        if (!r.strength.some((s) => s.member === 'Floor joists as tie, rafter foot and ridge')) fail('storey and a half, rafters on the floor: the joists are not checked as ties');
        // collar ties (hanbjälkar): parts with their bolts, checked by the frame analysis, and the rafters less used
        const col = r.strength.find((s) => s.member === 'Collar tie (hanbjälke)'), raf = (m) => m.strength.find((s) => s.member === 'Rafters with the floor as tie');
        if (!col || !r.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !r.fixings.some((f) => f.label === 'collar tie – rafter')) fail('storey and a half, rafters on the floor: no collar ties with their bolts and check');
        const q = project.storeyAndHalfTie(); q.building.roof.collar = false;
        const rq = run(q, cat, rules).model;
        if (rq.messages.some((m) => m.type === 'error') || rq.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !(raf(rq).utilisation > raf(r).utilisation)) fail('storey and a half, rafters on the floor: without collars the roof is not built cleanly, or the collars do not relieve the rafters');
        const lo = project.storeyAndHalfTie(); lo.building.roof.collarCeiling = 2250;
        if (!run(lo, cat, rules).model.messages.some((m) => m.type === 'warning' && m.code === 'roof.collar')) fail('collar ties: a ceiling under 2400 mm gives no warning (BBR 3:311)');
        // the dormer (takkupa): its front wall with the window, cheeks, trimmers, headers and dormer rafters, all checked
        for (const n of ['Upper header (växel)', 'Dormer rafter', 'Short rafter (dormer)', 'Cheek stud (dormer)', 'Floor header (dormer)']) if (!r.parts.some((d) => d.name === n)) fail(`dormer: no ${n}`);
        if (!r.layout.exterior['k1-front'] || !r.layout.openings['k1-front']?.some((o) => o.id === 'k1-w')) fail('dormer: no front wall with its window');
        for (const m of ['upper header', 'trimmer pairs', 'dormer rafters', 'short rafters']) if (!r.strength.some((s) => s.member.startsWith('Dormer k1') && s.member.includes(m))) fail(`dormer: ${m} not checked`);
        const dormer = (f) => { const x = project.storeyAndHalfTie(); f(x, x.building.storeys[0]); return run(x, cat, rules).model; };
        for (const [name, f] of [
          ['without the dormer', (x, U) => { U.dormers = []; }],
          ['without collars', (x) => { x.building.roof.collar = false; }],
          ['on the other eaves', (x, U) => { U.dormers[1] = { ...U.dormers[1], wall: 'north2', centre: -3890 }; }],
        ]) for (const m of dormer(f).messages) if (m.type === 'error') fail(`dormer ${name}: [${m.type}] ${m.text}`);
        for (const [name, f] of [
          ['too high for the roof', (x, U) => { U.dormers[0].window.height = 1500; }],
          ['through the stairs opening', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: 0 }; }],
          ['against a gable', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: -4300 }; }],
        ]) if (!dormer(f).messages.some((m) => m.type === 'error' && m.code === 'roof.dormer')) fail(`dormer ${name}: not reported`);
      }
    }
  }],
  ['rafters on the floor, sk 2.5; at 3.0 the calculation refuses it', (fail, ctx) => {
    // the dormer holds the snow on the roof (mu1 0.8): from sk 3.0 the collar and the trimmers beside the dormer are too
    // weak, and the project has to say so
    { const p = project.storeyAndHalfTie(); p.site.snowLoad = 3.0; if (!run(p, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'strength.roof')) fail('storey and a half, rafters on the floor, sk 3.0: no strength error under the held snow'); }
    for (const sk of [2.5]) {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error') fail(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
    }
  }],
  ['one storey: rafter pairs on the ceiling joists (bungalow)', (fail, ctx) => {
    // rafters with the ceiling as tie on a one-storey house (ceilingtie.js, docs/variants.md, Bungalow): the ceiling
    // joists across the house with butt joints over the walls along the ridge, heel blocks for the full loose-fill over
    // the eaves walls, collars bolted to the rafters with a brace, the cold attic in the energy balance; nothing made of
    // plywood or bought as a truss; a plan that is not a rectangle and a missing wall along the ridge are reported
    const r = run(project.bungalowTorsby(), cat, rules).model;
    for (const n of ['Ceiling joist (tie)', 'Heel block (fotklack)', 'Collar tie (hanbjälke)', 'Collar brace (hanbjälkssträva)', 'Rafter', 'Edge joist (gable wall)']) if (!r.parts.some((d) => d.name === n)) fail(`bungalow: no ${n}`);
    if (!r.strength.some((s) => s.member === 'Ceiling joists as tie, rafter foot and ridge') || !r.strength.some((s) => s.member === 'Ceiling joists (ties)')) fail('bungalow: the ceiling joists are not checked as ties');
    if (!r.fixings.some((f) => /^collar ties? – rafter/.test(f.label ?? '')) || !r.hardware?.some?.((x) => /heel block/.test(x.note ?? '')) && !JSON.stringify(r.items).includes('nail_plate')) fail('bungalow: no collar bolts or nail plates');
    if (r.parts.some((d) => /plywood|truss|limträ/i.test(d.name)) || r.items.some((x) => /plywood|truss(?!_anchor)/i.test(x.id))) fail('bungalow: a plywood part or a bought truss');   // truss_anchor: the takstolsankare that hold the joists down
    if (!r.physics.elements.some((e) => e.name === 'Ceiling under the cold attic')) fail('bungalow: the cold attic is not in the energy balance');
    if (r.messages.some((m) => m.type === 'warning' && m.code === 'roof.eaves')) fail('bungalow: the loose-fill is thinner over the eaves walls');
    const run2 = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
    const ext = (id, a, b) => ({ id, a, b, exterior: true });
    for (const [name, f, type, code] of [
      ['an L-shaped plan', (p) => { p.building.walls = [ext('s', [-6000, -4000], [6000, -4000]), ext('e', [6000, -4000], [6000, 4000]), ext('n', [6000, 4000], [0, 4000]), ext('m', [0, 4000], [0, 0]), ext('n2', [0, 0], [-6000, 0]), ext('w', [-6000, 0], [-6000, -4000])]; p.building.openings = []; p.building.rooms = []; p.building.roof.loft = null; }, 'error', 'roof.tie'],
      ['no wall along the ridge under the kitchen', (p) => { p.building.walls.find((w) => w.id === 'i2').loadBearing = false; }, 'error', 'roof.ceilingTie'],
      ['no raised foot', (p) => { p.building.roof.raisedFoot = 0; p.building.roof.overhang = 400; }, 'warning', 'roof.eaves'],
      ['a heel block longer than the overhang allows', (p) => { p.building.roof.raisedFoot = 220; }, 'error', 'roof.foot'],
    ]) if (!run2(f).some((m) => m.type === type && m.code === code)) fail(`bungalow with ${name}: not reported (${code})`);
  }],
  ['two storeys with rafters on the floor is reported', (fail, ctx) => {
    {
      const p = project.twoStorey(); p.building.roof.structure = 'rafter_tie';
      if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.tie' && m.type === 'error')) fail('two storeys with rafters on the floor: not reported (generated for a storey and a half only)');
    }
  }],
];
