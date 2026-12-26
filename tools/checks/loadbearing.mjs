// Load-bearing interior walls (docs/foundation.md).
import { cat, rules, project, run } from './shared.mjs';

export const checks = [
  ['a strip under a wall that needs bars across it or a firmer EPS', (fail) => {
    // with the widths of the strips held short no strip passes as plain concrete on S100: bars across it and S200 or
    // S300 under it, on the bar list, the plan and the quantities; the EPS adds up to the same volume
    const eps = (m) => ['eps_s100_100', 'eps_s200_100', 'eps_s300_100'].reduce((s, id) => s + (m.quantities.get(id)?.amount ?? 0), 0);
    const narrow = structuredClone(rules); narrow.framing.house.slab.strip_widths_mm = [150, 200];
    const p = project.twoStorey(), m = run(p, cat, narrow).model, st = m.layout.slab.strips, firm = st.filter((x) => x.eps);
    if (!firm.length || firm.some((x) => !x.ok)) fail(`narrow strips: ${JSON.stringify(st.map((x) => [x.width, x.eps, x.ok]))}`);
    const wide = run(p, cat, rules).model, cut = (y) => y.layout.slab.strips.reduce((s, x) => s + (Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) * x.width) / 1e6, 0) * (y.layout.slab.thickening / 100);
    if (Math.abs(eps(m) + cut(m) - eps(wide) - cut(wide)) > 0.2) fail(`narrow strips: ${(eps(m) + cut(m)).toFixed(1)} m² of EPS, ${(eps(wide) + cut(wide)).toFixed(1)} with S100 alone`);
    for (const x of st.filter((y) => y.bars)) {
      const r = m.strength.find((y) => y.member === `Slab: thickened strip under wall ${x.wall}`), row = m.layout.slab.ground.bars.rows.find((y) => y.kind === 'strip_across' && y.wall === x.wall);
      if (!r?.checks.some((c) => /across the strip/.test(c.check)) || !row || row.length !== x.width - 80) fail(`narrow strips: the bars across the strip of ${x.wall} are not checked or listed`);
    }
    if (wide.layout.slab.strips.some((x) => x.bars || x.eps)) fail('a strip that passes as plain concrete on S100 gets bars across it or firmer EPS');
    // a heavy wall on wide strips: the concrete cracks before the EPS gives in, so the bars count
    const heavy = structuredClone(rules); heavy.structure.foundation.eps.S100.long_term_kpa = 200; heavy.structure.foundation.concrete.C25.f_ctk_005 = 0.01;
    const q = run(p, cat, heavy).model.layout.slab.strips; if (!q.some((x) => x.bars && x.ok)) fail(`weak concrete: no strip with bars across it: ${JSON.stringify(q.map((x) => [x.width, x.bars, x.ok]))}`);
  }],
  ['load-bearing interior walls', (fail, ctx) => {
    // load-bearing interior walls (docs/foundation.md): a strip in the slab under them, a pad under every post, a beam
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
