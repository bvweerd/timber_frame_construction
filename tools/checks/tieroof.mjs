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
          ['on the other eaves', (x, U) => { U.dormers[0] = { ...U.dormers[0], wall: 'north2', centre: 3850 }; }],
        ]) for (const m of dormer(f).messages) if (m.type === 'error') fail(`dormer ${name}: [${m.type}] ${m.text}`);
        for (const [name, f] of [
          ['too high for the roof', (x, U) => { U.dormers[0].window.height = 1500; }],
          ['through the stairs opening', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: 0 }; }],
          ['against a gable', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: -4300 }; }],
        ]) if (!dormer(f).messages.some((m) => m.type === 'error' && m.code === 'roof.dormer')) fail(`dormer ${name}: not reported`);
      }
    }
  }],
  ['rafters on the floor, sk 2.5 and 3.0', (fail, ctx) => {
    for (const sk of [2.5, 3.0]) {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error') fail(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
    }
  }],
  ['two storeys with rafters on the floor is reported', (fail, ctx) => {
    {
      const p = project.twoStorey(); p.building.roof.structure = 'rafter_tie';
      if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.tie' && m.type === 'error')) fail('two storeys with rafters on the floor: not reported (generated for a storey and a half only)');
    }
  }],
];
