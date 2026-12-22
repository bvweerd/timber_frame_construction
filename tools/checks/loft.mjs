// The storage loft over the ceiling joists of a one-storey tie roof, over site-built and factory trusses (loft.js,
// docs/variants.md, Bungalow).
import { cat, rules, project, run } from './shared.mjs';

/** The bungalow with its earlier roof: site-built W trusses c/c 600 with a raised heel, no collars. */
const siteTruss = () => { const p = project.bungalowTorsby(); const { collar, ...roof } = p.building.roof; p.building.roof = { ...roof, structure: 'site_truss', heel: 450, overhang: 500 }; return p; };

export const checks = [
  ['storage loft', (fail, ctx) => {
    // the storage loft over the bungalow's ceiling joists (rafter pairs with the ceiling as tie, loft.js,
    // docs/variants.md, Bungalow): floor, risers, joists, the hatch and its trimming, the joists checked, the joists
    // under the loft designed for it, the hatch bay widened (no tie cut); the hatch and the floor in the energy balance;
    // from light to heavy snow without an error; the same over site-built trusses (the loft in the truss design) and
    // over factory trusses (the truss order); a loft under rafters, a hatch on a wall and a thinner EPS than a layer are
    // reported
    {
      const t = run(project.bungalowTorsby(), cat, rules).model;
      for (const n of ['Loft riser (påbyggnad)', 'Loft floor joist', 'Hatch noggin (nogging)', 'Hatch trimmer', 'Ceiling joist (tie)']) if (!t.parts.some((d) => d.name === n)) fail(`storage loft on the ceiling joists: no ${n}`);
      if (!t.info.some((i) => i.label === 'Ceiling joists, storage loft') || !t.messages.some((m) => m.code === 'strength.roof' && /^Ceiling joists \(ties\):.*under the loft \(joists/.test(m.text)) || !t.physics.elements.some((e) => e.name === 'Loft hatch')) fail('storage loft on the ceiling joists: the joists are not designed for it or the hatch is not in the energy balance');
      const cj = t.parts.filter((d) => d.name === 'Ceiling joist (tie)').map((d) => Math.round(d.mid[0])).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      if (!cj.some((v, i) => i && v - cj[i - 1] >= 650)) fail('storage loft on the ceiling joists: no widened bay for the hatch');
      if (t.messages.some((m) => m.type !== 'info')) fail(`bungalow: ${t.messages.filter((m) => m.type !== 'info').map((m) => m.text).join(' | ')}`);
      const r = run(siteTruss(), cat, rules).model;
      if (r.messages.some((m) => m.type === 'error')) fail(`bungalow over site-built trusses: ${r.messages.filter((m) => m.type === 'error').map((m) => m.text).join(' | ')}`);
      for (const n of ['Loft riser (påbyggnad)', 'Loft floor joist', 'Hatch noggin (nogging)', 'Hatch trimmer']) if (!r.parts.some((d) => d.name === n)) fail(`storage loft: no ${n}`);
      if (!r.items.some((x) => x.id === 'loft_ladder') || !r.strength.some((x) => x.member === 'Loft floor joists')) fail('storage loft: no loft ladder or the joists are not checked');
      if (!['Loft hatch', 'Ceiling under the storage loft floor'].every((n) => r.physics.elements.some((e) => e.name === n))) fail('storage loft: the hatch or the floor is not in the energy balance');
      if (!r.info.some((i) => i.label === 'Site-built trusses, storage loft') || !r.strength.some((x) => /storage loft/.test(JSON.stringify(x.checks ?? [])))) fail('storage loft: the site-built trusses are not designed for the loft');
      const tr = r.parts.filter((d) => d.name === 'Truss bottom chord').map((d) => Math.round(Math.min(...[...d.bottom, ...d.top].map((q) => q[0])))).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      if (!tr.some((v, i) => i && v - tr[i - 1] >= 700)) fail('storage loft: no widened bay for the hatch between the site-built trusses');
      const pf = siteTruss(); pf.building.roof.structure = 'trusses'; delete pf.building.roof.heel;
      const rf = run(pf, cat, rules).model;
      if (!rf.info.some((i) => i.label === 'Truss order, storage loft') || rf.messages.some((m) => m.type === 'error')) fail('storage loft over factory trusses: no truss order or an error');
      // built by its owner: the headers made on site (building.headers solid), a 4-ply header over the patio door, its plies screwed
      if (t.parts.some((d) => /limträ/.test(d.name)) || !t.strength.some((x) => /^4 × 45x/.test(x.section ?? '')) || !t.fixings.some((f) => /header plies together/.test(f.label ?? ''))) fail('bungalow: the headers are not all made on site (solid plies, screwed together)');
      for (const sk of [1.5, 2.5, 3.5, 4.5]) for (const [what, mk] of [['', () => project.bungalowTorsby()], [' over site-built trusses', siteTruss]]) { const p = mk(); p.site.snowLoad = sk; for (const m of run(p, cat, rules).model.messages) if (m.type === 'error' || (!what && m.type === 'warning')) fail(`bungalow${what}, sk ${sk}: [${m.type}] ${m.text}`); }
      const loftCase = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
      for (const [name, f, type, code] of [
        ['under rafters on a ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }, 'error', 'roof.loft'],
        ['with its hatch on a wall', (p) => { p.building.roof.loft.hatch = [1250, -700]; }, 'warning', 'roof.loft'],
        ['on 250 mm EPS', (p) => { p.building.foundation.eps = 250; }, 'error', 'slab.eps'],
      ]) if (!loftCase(f).some((m) => m.type === type && m.code === code)) fail(`storage loft ${name}: not reported (${code})`);
      const q = project.referenceHouse(); q.building.roof.loft = { hatch: [-1000, -700] };   // in the hall
      for (const m of run(q, cat, rules).model.messages) if (m.type !== 'info') fail(`reference house with a loft: [${m.type}] ${m.text}`);
    }
  }],
];
