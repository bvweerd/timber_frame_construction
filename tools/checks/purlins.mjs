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
];
