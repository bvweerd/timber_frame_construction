// Purlins (åsar) under a ridge-beam roof (docs/variants.md).
import { cat, rules, project, run, purlinHouse } from './shared.mjs';

export const checks = [
  ['purlins, light to heavy snow', (fail, ctx) => {
    // purlins (docs/variants.md): a house planned for them from light to heavy snow without an error (the energy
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
    if (run(project.storeyAndHalf(), cat, rules).model.strength.some((x) => x.checks?.some((c) => /notch/.test(c.check)))) fail('seat blocks: a notch in the strength');
  }],
  ['snow drifting against a higher existing building', (fail) => {
    const s = (v) => { const p = project.extension(); if (v != null) p.building.roof.existingAbove = v; const m = run(p, cat, rules).model; return { d: m.messages.filter((x) => x.code === 'roof.drift').map((x) => x.text).join(), u: m.strength.find((x) => x.member.startsWith('Header'))?.utilisation }; };
    const none = s(null), low = s(300), high = s(2500);
    if (!/Enter how much higher/.test(none.d)) fail('extension: no question for the height of the existing building');
    if (low.d) fail(`extension: a step of 300 mm drifts: ${low.d}`);
    if (!/μ2 = 2\.90/.test(high.d)) fail(`extension: 2500 mm higher, ${high.d || 'no drift'}`);
  }],
  ['purlins without a wall below: advice where a wall would carry the posts', (fail, ctx) => {
    // purlins on the storey and a half without the short walls below: the error says where a wall would carry the posts
    {
      const p = project.storeyAndHalf(); p.building.roof.purlins = 1;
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
    const p = purlinHouse(1); p.building.roof.purlinMaterial = 'solid';
    const m = run(p, cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
    if (!m || !/the largest, 3 × 45x220/.test(m.text)) fail(`solid purlins over 5 m: no error naming the planks (${m?.text ?? 'none'})`);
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
  ['a column under a purlin post with no wall below', (fail) => {
    // the storey and a half with purlins without the short walls i5 and i6 of the ground storey: purlin B's posts on
    // the upper walls j1 and j3 have no wall under them. Without columns an error (naming the column as a way out);
    // with roof.postColumns a glulam column under each, on a pad, squash blocks in the floor over it, no error
    const make = (cols) => { const p = project.storeyAndHalfPurlins(), B = p.building; B.walls = B.walls.filter((w) => !['i5', 'i6'].includes(w.id)); B.openings = B.openings.filter((o) => !['i5', 'i6'].includes(o.wall)); if (cols) B.roof.postColumns = true; return p; };
    const m = run(make(false), cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
    if (!m || !/a column under each/.test(m.text)) fail(`no column offered in the error (${m?.text ?? 'none'})`);
    for (const sk of [1.0, 2.5]) {
      const p = make(true); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const x of r.messages) if (x.type === 'error' || (x.type === 'warning' && !x.code.startsWith('energy.') && x.code !== 'roof.purlinHeadroom')) fail(`columns, sk ${sk}: [${x.type}] ${x.text}`);
      const cols = r.parts.filter((d) => d.name === 'Column (pelare)');
      if (cols.length !== 2) fail(`columns, sk ${sk}: ${cols.length} columns`);
      if (!r.strength.some((x) => /^Column \(pelare\) under purlin post B\d on wall j1/.test(x.member) && x.ok && x.checks.some((c) => /joist across the column top/.test(c.check)))) fail(`columns, sk ${sk}: the column under j1 is not checked`);
      if ((r.layout.slab.pads ?? []).filter((x) => /^column under/.test(x.post)).length !== 2) fail(`columns, sk ${sk}: no pad under each column`);
      if (!r.parts.some((d) => d.name === 'Squash block' && /over the column/.test(d.note ?? ''))) fail(`columns, sk ${sk}: no squash blocks over the columns`);
      if (!r.items.some((x) => x.id === 'pier_bracket')) fail(`columns, sk ${sk}: no post base`);
    }
  }],
];
