// Purlins (åsar) under a ridge-beam roof (docs/roofs.md).
import { cat, rules, project, run, purlinHouse, steppedPurlinHouse, monoRafterHouse } from './shared.mjs';

export const checks = [
  ['purlins, light to heavy snow', (fail, ctx) => {
    // purlins (docs/roofs.md): a house planned for them from light to heavy snow without an error (the energy
    // warning of a sloping ceiling aside); purlins, their posts, rafters jointed over a purlin with nailing plates
    for (const sk of [1.0, 2.0]) {
      const p = purlinHouse(1); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fail(`purlins, sk ${sk}: [${m.type}] ${m.text}`);
      if (!r.parts.some((d) => d.name === 'Purlin') || !r.parts.some((d) => d.name === 'Purlin post')) fail(`purlins, sk ${sk}: no purlins or purlin posts`);
      if (!r.items.some((x) => x.id === 'nail_plate_300')) fail(`purlins, sk ${sk}: the rafters longer than the stock have no butt joint with nailing plates`);
      if (!r.layout.roofFrame?.[0]?.purlins?.length) fail(`purlins, sk ${sk}: not on the roof framing plan`);
    }
  }],
  ['two purlins a side: posts on headers', (fail, ctx) => {
    // two purlins a side on the same house: their posts stand over doors and windows, on headers that carry them
    // (openings.js postOverOpening) – no error, a header with a post on it, the post studs on it, no pad under the post
    {
      const r = run(purlinHouse(2), cat, rules).model;
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fail(`two purlins a side: [${m.type}] ${m.text}`);
      if (!r.messages.some((m) => m.code === 'strength.header' && /with (a post|\d posts) on it/.test(m.text))) fail('two purlins a side: no header carries a post');
      if ((r.layout.slab.pads ?? []).some((x) => /purlin post \S+ on wall \S+$/.test(x.post) && r.messages.some((m) => m.code === 'strength.header' && m.text.includes(x.post.replace(/ on wall \S+$/, ''))))) fail('two purlins a side: a pad under a post that stands on a header');
    }
  }],
  ['rafters notched (hak) on the plate and over the purlins, or on seat blocks', (fail) => {
    for (const [name, make] of [['ridge beam', project.storeyAndHalf], ['purlins', project.storeyAndHalfPurlins]]) {
      const p = make(); p.building.roof.seat = 'notch';
      const r = run(p, cat, rules).model, R = r.strength.find((x) => x.member.startsWith('Rafters, roof strip')), has = (re) => R.checks.some((c) => re.test(c.check));
      for (const m of r.messages) if (m.type === 'error') fail(`notch, ${name}: ${m.text}`);
      if (r.parts.some((x) => /^Rafter seat/.test(x.name))) fail(`notch, ${name}: seat blocks too`);
      if (!has(/shear at the notch on the top plate/) || !has(/bearing on the seat of the notch on the top plate/) || (name === 'purlins') !== has(/bending in the notched section over the purlin/)) fail(`notch, ${name}: the notch is not in the strength`);
      // the screw from above ends well in the top plate
      const E = r.layout.eavesDetail, zp = E.H, screws = r.fixings.filter((x) => /^rafter – top plate/.test(x.label));
      if (!screws.length || screws.some((x) => x.pos[2] - x.L > zp - 30)) fail(`notch, ${name}: a rafter screw less than 30 mm in the top plate`);
      // every rafter reaches down past the top of the plate by the depth of its plumb cut, and rests on it
      if (!(E.notch?.dv > 20) || E.notch.deep > Number(r.layout.roofFrame[0].rafter.split('x')[1]) / 4) fail(`notch, ${name}: ${JSON.stringify(E.notch)}`);
    }
    const long = purlinHouse(1); long.building.roof.seat = 'notch';
    if (!run(long, cat, rules).model.messages.some((m) => m.code === 'roof.notch' && m.type === 'error')) fail('notched rafters with a butt joint over the purlin: no error');
    // a low pitch: the seat covers the purlin, so both pieces of a butt joint lie on it – no error, each piece on the beam
    const flat = monoRafterHouse(); flat.building.roof.seat = 'notch';
    const f = run(flat, cat, rules).model, pieces = f.parts.filter((x) => x.name === 'Rafter' && /\/\d$/.test(x.element ?? ''));
    for (const m of f.messages) if (m.type === 'error') fail(`mono-pitch roof, notched with butt joints: ${m.text}`);
    if (!pieces.length || !f.messages.some((m) => m.code === 'roof.rafterJoint')) fail(`mono-pitch roof, notched: ${pieces.length} pieces, no butt joint to try`);
    if (run(project.storeyAndHalf(), cat, rules).model.strength.some((x) => x.checks?.some((c) => /notch/.test(c.check)))) fail('seat blocks: a notch in the strength');
  }],
  ['the depth of the rafter notch: chosen, or by calculation', (fail) => {
    const of = (make, depth) => { const p = make(); Object.assign(p.building.roof, { seat: 'notch' }, depth == null ? {} : { seatDepth: depth }); return run(p, cat, rules).model; }, deep = (m) => Math.round(m.layout.eavesDetail.notch.deep), errors = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);
    const rafter = (m) => Number(m.layout.roofFrame[0].rafter.split('x')[1]);
    if (deep(of(project.storeyAndHalf)) !== 35) fail('without a choice not the 35 mm of the rule');
    // 38°: 25 mm gives a seat of 41 mm, 30 mm one of 49 – and the rafters stay as shallow as with 35; a low pitch needs more for the butt joints
    for (const [name, make, want] of [['ridge beam', project.storeyAndHalf, 30], ['purlins', project.storeyAndHalfPurlins, 30], ['mono-pitch', monoRafterHouse, 35]]) {
      const m = of(make, 'auto');
      for (const t of errors(m)) fail(`${name}, by calculation: ${t}`);
      if (deep(m) !== want || rafter(m) > rafter(of(make))) fail(`${name}, by calculation: ${deep(m)} mm in 45 × ${rafter(m)}, expected ${want}`);
      if (!m.messages.some((x) => x.code === 'roof.notch' && x.type === 'info')) fail(`${name}: the depth found is not said`);
      if ((m.layout.slab.pads ?? []).length !== (of(make).layout.slab.pads ?? []).length) fail(`${name}: posts of the trials stayed behind`);
    }
    for (const [d, re] of [['20', /seat of only 32 mm/], ['33', /not one of the depths/]]) if (!errors(of(project.storeyAndHalf, d)).some((t) => re.test(t))) fail(`${d} mm is not refused`);
    if (!errors(of(project.storeyAndHalfPurlins, '50')).some((t) => /depth of the notch/.test(t))) fail('50 mm in a rafter of 170: more than a quarter, not refused');
    if (!of(() => purlinHouse(1), 'auto').messages.some((x) => x.type === 'warning' && /no depth of the notch/.test(x.text))) fail('no depth passes: not said');
  }],
  ['snow drifting against a higher existing building', (fail) => {
    const s = (v) => { const p = project.extension(); if (v != null) p.building.roof.existingAbove = v; const m = run(p, cat, rules).model; return { d: m.messages.filter((x) => x.code === 'roof.drift').map((x) => x.text).join(), u: m.strength.find((x) => x.member.startsWith('Header'))?.utilisation }; };
    const none = s(null), low = s(300), high = s(2500);
    if (!/Enter how much higher/.test(none.d)) fail('extension: no question for the height of the existing building');
    if (low.d) fail(`extension: a step of 300 mm drifts: ${low.d}`);
    if (!/μ2 = 2\.90/.test(high.d)) fail(`extension: 2500 mm higher, ${high.d || 'no drift'}`);
  }],
  ['purlins without a wall below: advice where a wall would carry the posts', (fail, ctx) => {
    // purlins on the storey and a half without the short walls below: over a crawl space (no free post on its floor)
    // the error says where a wall would carry the posts; on a slab the posts go on down as free-standing posts
    {
      const q = project.storeyAndHalf(); q.building.roof.purlins = 1;
      const mq = run(q, cat, rules).model;
      if (mq.messages.some((x) => x.code === 'strength.roof' && x.type === 'error') || mq.messages.filter((x) => x.code === 'storey.freePost').length < 2 || !mq.parts.some((d) => d.name === 'Post (free-standing)')) fail('purlins without a wall below, on a slab: no free-standing posts down to the slab');
      const p = project.storeyAndHalf(); p.building.roof.purlins = 1; p.building.foundation = { ...p.building.foundation, kind: 'crawl' };
      const m = run(p, cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
      if (!m || !/in line with walls? j1 under \(-2450, \d+\)/.test(m.text)) fail(`purlins without a wall below: no advice where a wall would carry the posts (${m?.text ?? 'no error'})`);
    }
  }],
  ['purlins of solid timber: planks screwed together', (fail) => {
    // the annex on purlins of 2–3 planks of 45 on edge (roof.purlinMaterial solid): no error from light to heavy snow,
    // the planks as parts of structural timber, the screws between them drawn and checked; on the long reference house
    // (spans of 5 m) the planks do not pass and the error names the largest of them
    for (const sk of [1.0, 2.5]) {
      const p = project.annex(), B = p.building; p.site.snowLoad = sk;
      Object.assign(B.roof, { structure: 'ridge_beam', purlins: 1, purlinMaterial: 'solid' }); B.sheathing = 'osb';
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fail(`solid purlins, sk ${sk}: [${m.type}] ${m.text}`);
      const planks = r.parts.filter((d) => d.name === 'Purlin');
      if (!planks.length || planks.some((d) => !/^structural/.test(d.group ?? '') || !/^45x/.test(d.section))) fail(`solid purlins, sk ${sk}: the purlins are not planks of 45 (${planks.map((d) => `${d.section} ${d.group}`).join(', ')})`);
      if (!r.fixings.some((x) => /planks together/.test(x.label))) fail(`solid purlins, sk ${sk}: no screws between the planks`);
      if (!r.strength.some((x) => /planks screwed together$/.test(x.member) && x.ok)) fail(`solid purlins, sk ${sk}: the screws between the planks are not checked`);
      if (!r.layout.roofFrame?.[0]?.purlins?.every((q) => q.plies >= 2)) fail(`solid purlins, sk ${sk}: the framing plan does not show the planks`);
    }
    // over 5 m on a slab a free-standing post splits the span (freeposts.js); over a crawl space an error naming the planks
    const p = purlinHouse(1); p.building.roof.purlinMaterial = 'solid';
    const ms = run(p, cat, rules).model;
    if (ms.messages.some((x) => x.code === 'strength.roof' && x.type === 'error') || !ms.messages.some((x) => x.code === 'roof.freePost')) fail('solid purlins over 5 m on a slab: no free-standing post');
    p.building.foundation = { ...p.building.foundation, kind: 'crawl' };
    const m = run(p, cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
    if (!m || !/the largest, 3 × 45x220/.test(m.text)) fail(`solid purlins over 5 m over a crawl space: no error naming the planks (${m?.text ?? 'none'})`);
  }],
  ['a purlin carried by a wall along it (mellanvägg under the purlin)', (fail) => {
    // two purlins a side on the reference house: wall i2 runs along the ridge 500 mm beside purlin B. Not marked: a
    // hint; marked load-bearing: purlin B moves onto it and stands on posts on the wall (studs and pads under them),
    // no error from light to heavy snow
    const hint = run(purlinHouse(2), cat, rules).model.messages.find((m) => m.code === 'roof.purlinWall');
    if (!hint || !/Purlin B.*wall i2 runs along under it/.test(hint.text)) fail(`wall along a purlin: no hint (${hint?.text ?? 'none'})`);
    for (const sk of [1.0, 2.5]) {
      const p = purlinHouse(2); p.site.snowLoad = sk; p.building.walls.find((w) => w.id === 'i2').loadBearing = true;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fail(`wall along a purlin, sk ${sk}: [${m.type}] ${m.text}`);
      const B = r.layout.roofFrame[0].purlins.find((q) => q.letter === 'B');
      if (!B || Math.abs(B.line[0][0] + 2000) > 1) fail(`wall along a purlin, sk ${sk}: purlin B not over wall i2 (${JSON.stringify(B?.line)})`);
      if (!r.messages.some((m) => m.code === 'roof.purlinWall' && /carried by wall i2/.test(m.text))) fail(`wall along a purlin, sk ${sk}: not reported as carried by the wall`);
      const on = r.strength.filter((x) => /^Studs under purlin post B\d on wall i2/.test(x.member));
      if (on.length < 2 || on.some((x) => !x.ok)) fail(`wall along a purlin, sk ${sk}: ${on.length} posts on wall i2`);
      if (!(r.layout.slab.pads ?? []).some((x) => /purlin post B\d on wall i2/.test(x.post))) fail(`wall along a purlin, sk ${sk}: no pad under a post on the wall`);
    }
  }],
  ['purlins on a plan of two roof strips: their ends at the step', (fail) => {
    // two stepped roof strips (an L): the ridge beam of the west strip ends at the step over wall i1, which runs along it
    // (a post on that wall); the other ends at the step have no wall across under them – free-standing posts on the slab
    // with a pad each; no error or warning but the shape of one room; the gable at the step framed: studs under the end
    // rafter, lapped on the end rafter of the lower strip, one on each side of a purlin
    for (const sk of [1.0, 2.0]) {
      const p = steppedPurlinHouse(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.') && m.code !== 'rooms.aspect') fail(`stepped strips, sk ${sk}: [${m.type}] ${m.text}`);
      const S = r.parts.filter((d) => d.origin === 'rule:roof.stepGable');
      if (S.length !== 11 || !r.strength.some((x) => /^Gable at the step, roof strip 2/.test(x.member) && x.ok)) fail(`stepped strips, sk ${sk}: ${S.length} studs in the gable at the step, not 11`);
      // rooflayers.js stepEdges: the edge of the higher roof with a barge board: the whole north slope (6500 / cos), on the south
      // slope, which lies in one plane with the lower roof, only the top
      const edge = r.shapes.filter((d) => /^Barge board/.test(d.name)).map((d) => [...d.bottom, ...d.top]).filter((q) => q.every((v) => v[0] < -1000 && v[0] > -1300)).map((q) => q.map((v) => v[1]));
      if (!edge.some((y) => Math.max(...y) > 7400 && Math.min(...y) < 1100) || edge.some((y) => Math.min(...y) < 0)) fail(`stepped strips, sk ${sk}: the edge of the higher roof at the step: ${edge.map((y) => `${Math.round(Math.min(...y))}–${Math.round(Math.max(...y))}`).join(', ')}`);
      const steps = r.messages.filter((m) => m.code === 'roof.freePost' && /at the step to roof strip/.test(m.text));
      if (steps.length !== 5) fail(`stepped strips, sk ${sk}: ${steps.length} free-standing posts at the step, not 5`);
      if (!r.messages.some((m) => m.code === 'roof.purlinWall' && /Ridge beam, roof strip 1: its end at the step to roof strip 2 stands on a post on wall i1/.test(m.text))) fail(`stepped strips, sk ${sk}: the ridge beam of strip 1 does not end on wall i1`);
      // (two posts close together at the step: one pad under both, slabpads.js)
      if ((r.layout.slab.pads ?? []).flatMap((x) => x.both ?? [x.post]).filter((x) => /free-standing/.test(x)).length < 5) fail(`stepped strips, sk ${sk}: no pad under each free-standing post`);
      if (!r.strength.some((x) => /^Purlin B, roof strip 2/.test(x.member) && x.ok)) fail(`stepped strips, sk ${sk}: purlin B of strip 2 not sized`);
    }
  }],
  ['the gables above the wall plate are insulated: battens inside the studs, wool on the list, their own line in the energy balance', (fail) => {
    for (const [what, p] of [['the 1½ house', project.storeyAndHalf()], ['purlins', purlinHouse()], ['stepped strips', steppedPurlinHouse()]]) {
      const m = run(p, cat, rules).model, E = m.physics.elements.filter((e) => e.name === 'Gables above the wall plate'), A = E.reduce((x, e) => x + e.A, 0);
      for (const x of m.messages) if (x.type === 'error') fail(`${what}: [error] ${x.text}`);
      const at = (re) => m.steps.findIndex((t) => re.test(t));
      if (!(at(/^Gables above the wall plate/) > at(/^Sloping ceiling/) && at(/^Sloping ceiling/) > at(/^Roof/))) fail(`${what}: the insulation of the gables is not after the ceiling in the build sequence`);
      if (E.length !== 1 || !/cross battens/.test(E[0].detail) || !(E[0].U > 0.18 && E[0].U < 0.24)) fail(`${what}: ${JSON.stringify(E)}`);
      const battens = m.parts.filter((d) => d.name === 'Cross batten of the gable').reduce((x, d) => x + d.length, 0) / 1000;
      if (!(battens > A / 0.6 * 0.6 && battens < A / 0.6 * 1.4)) fail(`${what}: ${battens.toFixed(1)} m of cross battens for ${A.toFixed(1)} m²`);
      // the area is the cladding of the gables, without their windows and the strip over the end rafters (verge.js)
      const poly = (P) => Math.abs(P.reduce((t, q, i) => { const r = P[(i + 1) % P.length], u = (v) => (Math.abs(P[0][0] - P[1][0]) < 1 && Math.abs(P[0][0] - P[2][0]) < 1 ? v[1] : v[0]); return t + u(q) * r[2] - u(r) * q[2]; }, 0)) / 2e6;
      const clad = m.shapes.filter((d) => d.name === 'Gable cladding' && !d.strip).reduce((x, d) => x + poly(d.poly ?? d.bottom), 0);
      if (Math.abs(clad - A) > 0.1) fail(`${what}: ${A.toFixed(1)} m² of gable in the energy balance, ${clad.toFixed(1)} m² clad`);
    }
  }],
];
