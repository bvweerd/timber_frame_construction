// The storage loft over site-built and factory trusses (loft.js, docs/variants.md, Bungalow).
import { cat, rules, project, run } from './shared.mjs';

export const checks = [
  ['storage loft', (fail, ctx) => {
    // the storage loft over the bungalow's site-built trusses (loft.js, docs/variants.md, Bungalow): floor, risers,
    // joists, the hatch and its trimming, the joists checked, the loft in the truss design, the hatch bay widened; the
    // hatch and the floor in the energy balance; from light to heavy snow without an error; over factory trusses the
    // truss order; a loft under rafters, a hatch on a wall and a thinner EPS than a layer are reported
    {
      const r = run(project.bungalowTorsby(), cat, rules).model;
      for (const n of ['Loft riser (påbyggnad)', 'Loft floor joist', 'Hatch noggin (nogging)', 'Hatch trimmer']) if (!r.parts.some((d) => d.name === n)) fail(`storage loft: no ${n}`);
      if (!r.items.some((x) => x.id === 'loft_ladder') || !r.strength.some((x) => x.member === 'Loft floor joists')) fail('storage loft: no loft ladder or the joists are not checked');
      if (!['Loft hatch', 'Ceiling under the storage loft floor'].every((n) => r.physics.elements.some((e) => e.name === n))) fail('storage loft: the hatch or the floor is not in the energy balance');
      if (!r.info.some((i) => i.label === 'Site-built trusses, storage loft') || !r.strength.some((x) => /storage loft/.test(JSON.stringify(x.checks ?? [])))) fail('storage loft: the site-built trusses are not designed for the loft');
      const tr = r.parts.filter((d) => d.name === 'Truss bottom chord').map((d) => Math.round(Math.min(...[...d.bottom, ...d.top].map((q) => q[0])))).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      if (!tr.some((v, i) => i && v - tr[i - 1] >= 700)) fail('storage loft: no widened bay for the hatch between the site-built trusses');
      const pf = project.bungalowTorsby(); pf.building.roof.structure = 'trusses'; delete pf.building.roof.heel;
      const rf = run(pf, cat, rules).model;
      if (!rf.info.some((i) => i.label === 'Truss order, storage loft') || rf.messages.some((m) => m.type === 'error')) fail('storage loft over factory trusses: no truss order or an error');
      // built by its owner: the headers made on site (building.headers solid), a 4-ply header over the patio door, its plies screwed
      if (r.parts.some((d) => /limträ/.test(d.name)) || !r.strength.some((x) => /^4 × 45x/.test(x.section ?? '')) || !r.fixings.some((f) => /header plies together/.test(f.label ?? ''))) fail('bungalow: the headers are not all made on site (solid plies, screwed together)');
      for (const sk of [1.5, 2.5, 4.5]) { const p = project.bungalowTorsby(); p.site.snowLoad = sk; for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fail(`bungalow, sk ${sk}: [${m.type}] ${m.text}`); }
      const loftCase = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
      for (const [name, f, type, code] of [
        ['under rafters on a ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }, 'error', 'roof.loft'],
        ['with its hatch on a wall', (p) => { p.building.roof.loft.hatch = [1250, 2500]; }, 'warning', 'roof.loft'],
        ['on 250 mm EPS', (p) => { p.building.foundation.eps = 250; }, 'error', 'slab.eps'],
      ]) if (!loftCase(f).some((m) => m.type === type && m.code === code)) fail(`storage loft ${name}: not reported (${code})`);
      const q = project.referenceHouse(); q.building.roof.loft = { hatch: [-1000, -700] };   // in the hall
      for (const m of run(q, cat, rules).model.messages) if (m.type !== 'info') fail(`reference house with a loft: [${m.type}] ${m.text}`);
    }
  }],
];
