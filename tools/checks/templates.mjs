// Every template right without adjustments: no error and no warning (PENDING findings aside), also under heavy
// snow on the ridge-beam roofs and for the reference house in every heated exterior build-up.
import { cat, rules, project, run, pending } from './shared.mjs';

export const checks = [
  ['every template: no error, no warning', (fail, ctx) => {
    for (const [name, make] of [['default (shed)', project.friggebod], ['reference house', project.referenceHouse], ['attefallshus', project.attefallshus], ['garage', project.garage], ['extension', project.extension], ['crawl space', project.crawlHouse], ['two storeys', project.twoStorey], ['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['storey and a half, rafters on the floor', project.storeyAndHalfTie], ['bungalow with a storage loft, Torsby', project.bungalowTorsby]]) {
      const def = run(make(), cat, rules);
      // roof.siteTruss: the reminder that an engineer checks site-built trusses (the bungalow is built by its owner)
      for (const m of def.model.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss' && !pending(ctx, make.name, m)) fail(`${name}: [${m.type}] ${m.text}`);
    }
  }],
  ['ridge-beam roofs under heavy snow', (fail, ctx) => {
    // the ridge-beam roof under a heavy snow load: the studs under the posts are sized for it (docs/open-work.md §2)
    for (const [name, make] of [['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['two storeys', project.twoStorey]]) for (const sk of [2.5, 3.0]) {
      const p = make(); p.site.snowLoad = sk;
      for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fail(`${name}, sk ${sk}: [${m.type}] ${m.text}`);
    }
  }],
  ['reference house in every exterior build-up', (fail, ctx) => {
    // the reference house in every exterior build-up: no error, no warning
    for (const bu of Object.keys(rules.buildUps).filter((k) => !rules.buildUps[k].interior && rules.buildUps[k].heated)) {
      const p = project.referenceHouse(); p.building.buildUps.exterior = bu;
      for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`reference house, ${bu}: [${m.type}] ${m.text}`);
    }
  }],
];
