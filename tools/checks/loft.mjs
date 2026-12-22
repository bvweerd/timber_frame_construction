// The storage loft over factory trusses (loft.js, docs/variants.md, Bungalow).
import { cat, rules, project, run } from './shared.mjs';

export const checks = [
  ['storage loft', (fail, ctx) => {
    // the storage loft over factory trusses (loft.js, docs/variants.md, Bungalow): floor, risers, joists, the hatch and
    // its trimming, the joists checked; the hatch and the floor in the energy balance; from light to heavy snow without an
    // error; a loft under rafters or over site-built trusses, a hatch on a wall and a thinner EPS than a layer are reported
    {
      const r = run(project.bungalowTorsby(), cat, rules).model;
      for (const n of ['Loft riser (påbyggnad)', 'Loft floor joist', 'Hatch noggin (nogging)', 'Hatch trimmer']) if (!r.parts.some((d) => d.name === n)) fail(`storage loft: no ${n}`);
      if (!r.items.some((x) => x.id === 'loft_ladder') || !r.strength.some((x) => x.member === 'Loft floor joists')) fail('storage loft: no loft ladder or the joists are not checked');
      if (!['Loft hatch', 'Ceiling under the storage loft floor'].every((n) => r.physics.elements.some((e) => e.name === n))) fail('storage loft: the hatch or the floor is not in the energy balance');
      if (!r.info.some((i) => i.label === 'Truss order, storage loft')) fail('storage loft: the truss order does not give the storage load');
      for (const sk of [1.5, 2.5, 4.5]) { const p = project.bungalowTorsby(); p.site.snowLoad = sk; for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fail(`bungalow, sk ${sk}: [${m.type}] ${m.text}`); }
      const loftCase = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
      for (const [name, f, type, code] of [
        ['under rafters on a ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }, 'error', 'roof.loft'],
        ['over site-built trusses', (p) => { p.building.roof.structure = 'site_truss'; }, 'error', 'roof.loft'],
        ['with its hatch on a wall', (p) => { p.building.roof.loft.hatch = [1250, 2500]; }, 'warning', 'roof.loft'],
        ['on 250 mm EPS', (p) => { p.building.foundation.eps = 250; }, 'error', 'slab.eps'],
      ]) if (!loftCase(f).some((m) => m.type === type && m.code === code)) fail(`storage loft ${name}: not reported (${code})`);
      const q = project.referenceHouse(); q.building.roof.loft = { hatch: [-1000, -700] };   // in the hall
      for (const m of run(q, cat, rules).model.messages) if (m.type !== 'info') fail(`reference house with a loft: [${m.type}] ${m.text}`);
    }
  }],
];
