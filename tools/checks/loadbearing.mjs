// Load-bearing interior walls (docs/variants.md).
import { cat, rules, project, run } from './shared.mjs';

export const checks = [
  ['load-bearing interior walls', (fail, ctx) => {
    // load-bearing interior walls (docs/variants.md): a strip in the slab under them, a pad under every post, a beam
    // line on piers on a crawl space, the trusses on an interior support; the user's "not load-bearing" is kept
    {
      const two = run(project.twoStorey(), cat, rules).model.layout;
      if (!two.slab.strips?.some((x) => x.wall === 'i1')) fail('two storeys: no thickened strip in the slab under the load-bearing wall i1');
      const half = run(project.storeyAndHalf(), cat, rules).model.layout;
      if ((half.slab.pads?.length ?? 0) < 4) fail(`storey and a half: ${half.slab.pads?.length ?? 0} pads under the posts of the ridge beam (4 expected)`);
      const pc = project.twoStorey(); pc.building.foundation = { kind: 'crawl' };
      const crawl = run(pc, cat, rules).model.layout.slab;
      if (!crawl.groups.some((g) => g.walls?.includes('i1'))) fail('two storeys on a crawl space: no beam line under the load-bearing wall i1');
      const pn = project.twoStorey(); pn.building.walls.find((w) => w.id === 'i1').loadBearing = false;
      const rn = run(pn, cat, rules).model;
      if (rn.layout.loadBearing.i1 && !rn.messages.some((m) => m.code === 'storey.notBearing' || m.code === 'roof.notBearing')) fail('two storeys, i1 marked not load-bearing: it is made load-bearing without a message');
      const pm = project.referenceHouse(); pm.building.roof.trussSupport = 'interior'; pm.building.walls.find((w) => w.id === 'i1').buildUp = 'interior_95';
      const rm = run(pm, cat, rules).model;
      for (const m of rm.messages) if (m.type !== 'info') fail(`reference house, trusses on wall i1: [${m.type}] ${m.text}`);
      if (!rm.layout.slab.strips?.some((x) => x.wall === 'i1')) fail('reference house, trusses on wall i1: no strip in the slab under it');
    }
  }],
];
