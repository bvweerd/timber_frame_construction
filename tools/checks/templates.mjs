// Every template right without adjustments: no error and no warning (PENDING findings aside), also under heavy
// snow on the ridge-beam roofs and for the reference house in every heated exterior build-up.
import { cat, rules, project, run, pending, snowCases } from './shared.mjs';
import { rackingSheets } from '../../app/js/generate/house/bracing.js';

export const checks = [
  ['every template: no error, no warning', (fail, ctx) => {
    for (const [name, make] of [['default (shed)', project.gardenShed], ['reference house', project.referenceHouse], ['annex', project.annex], ['garage', project.garage], ['carport', project.carport], ['extension', project.extension], ['crawl space', project.crawlHouse], ['basement', project.basementHouse], ['two storeys', project.twoStorey], ['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['storey and a half, rafters on the floor', project.storeyAndHalfTie], ['bungalow with a storage loft, Torsby', project.bungalowTorsby]]) {
      const def = run(make(), cat, rules);
      // roof.siteTruss: the reminder that an engineer checks site-built trusses (the bungalow is built by its owner)
      // the carport: the approval of the post base bought, and frost while the ground is not known
      const said = name === 'carport' ? ['carport.postBase', 'foundation.frost'] : ['roof.siteTruss'];
      for (const m of def.model.messages) if (!(m.type === 'info' || (m.type === 'warning' && said.includes(m.code))) && !pending(ctx, make.name, m)) fail(`${name}: [${m.type}] ${m.text}`);
    }
  }],
  ['ridge-beam roofs under heavy snow', (fail, ctx) => {
    // the ridge-beam roof under a heavy snow load: the studs under the posts are sized for it
    for (const [name, make] of [['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['two storeys', project.twoStorey]]) for (const [sk, p] of snowCases(make, [2.5], [2.5, 3.0, 3.5])) {
      for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fail(`${name}, ${sk}: [${m.type}] ${m.text}`);
    }
  }],
  ['reference house in every exterior build-up', (fail, ctx) => {
    // the reference house in every exterior build-up: no error, no warning
    for (const bu of Object.keys(rules.buildUps).filter((k) => !rules.buildUps[k].interior && rules.buildUps[k].heated)) {
      const p = project.referenceHouse(); p.building.buildUps.exterior = bu; p.building.sheathing = 'none';
      // a double frame without a board on its load-bearing studs does not brace: an error that names OSB, and with it none
      const bare = rackingSheets(rules.buildUps[bu].layers).length === 0;
      if (bare) {
        if (!run(p, cat, rules).model.messages.some((m) => m.code === 'strength.racking' && m.type === 'error' && /OSB/.test(m.text))) fail(`reference house, ${bu}: no board on the load-bearing frame and no error that names OSB`);
        p.building.sheathing = 'osb';           // 11 mm narrower rooms: the hall is 1290 instead of 1300, reported
      }
      const narrow = bare || bu === 'wall_passive_460';   // that wall takes about 100 mm more from the hall on each side, reported
      for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info' && !(narrow && /turning space/.test(m.text))) fail(`reference house, ${bu}: [${m.type}] ${m.text}`);
    }
  }],
];
