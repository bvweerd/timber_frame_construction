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
  ['purlins without a wall below: advice where a wall would carry the posts', (fail, ctx) => {
    // purlins on the storey and a half without the short walls below: the error says where a wall would carry the posts
    {
      const p = project.storeyAndHalf(); p.building.roof.purlins = 1;
      const m = run(p, cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
      if (!m || !/in line with walls? j1 under \(-2450, \d+\)/.test(m.text)) fail(`purlins without a wall below: no advice where a wall would carry the posts (${m?.text ?? 'no error'})`);
    }
  }],
];
