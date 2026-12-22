// Site-built trusses (docs/variants.md), on an interior support, with a raised heel.
import { cat, rules, project, run, PENDING } from './shared.mjs';

export const checks = [
  ['site-built trusses on an interior support are reported', (fail, ctx) => {
    {
      const p = project.referenceHouse(); p.building.roof.structure = 'site_truss'; p.building.roof.trussSupport = 'interior';
      if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.siteTruss' && m.type === 'error')) fail('site-built trusses on an interior support: not reported');
    }
  }],
  ['raised heel', (fail, ctx) => {
    // site-built trusses with a raised heel (docs/variants.md): no error from light to heavy snow; heel posts and heel
    // diagonals, the roof lifted by the heel, the loose-fill at full depth over the eaves wall; a heel out of range is an
    // error, a heel on factory trusses is reported and not drawn
    for (const [name, make] of [['reference house', project.referenceHouse], ['crawl space', project.crawlHouse]]) for (const sk of [1.0, 2.5]) {
      const base = make(); base.building.roof.structure = 'site_truss'; base.site.snowLoad = sk;
      const p = structuredClone(base); p.building.roof.heel = 450;
      const r = run(p, cat, rules).model, r0 = run(base, cat, rules).model;
      for (const m of r.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss') fail(`${name}, raised heel, sk ${sk}: [${m.type}] ${m.text}`);
      if (!r.parts.some((d) => d.name === 'Truss heel post') || !r.parts.some((d) => d.name === 'Truss heel diagonal')) fail(`${name}, raised heel: no heel posts or heel diagonals`);
      if (Math.abs(r.layout.ridgeHeight - r0.layout.ridgeHeight - 450) > 1) fail(`${name}, raised heel: the ridge is ${Math.round(r.layout.ridgeHeight - r0.layout.ridgeHeight)} mm higher, not 450`);
      const eaves = r.info.find((x) => x.label === 'Insulation at the eaves')?.value ?? '';
      if (!/^500 mm of 500/.test(eaves)) fail(`${name}, raised heel 450: the loose-fill over the eaves wall is not at full depth (${eaves || 'no line'})`);
      if (!r.layout.trusses?.[0]?.heel) fail(`${name}, raised heel: not on the truss drawing`);
    }
  }],
  ['raised heel out of range, or on a roof without trusses', (fail, ctx) => {
    for (const [heel, structure, type] of [[200, 'site_truss', 'error'], [1000, 'site_truss', 'error'], [200, 'trusses', 'error'], [450, 'ridge_beam', 'info']]) {
      const p = project.referenceHouse(); p.building.roof.structure = structure; p.building.roof.heel = heel;
      if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.heel' && m.type === type)) fail(`raised heel ${heel} on ${structure}: no ${type} message`);
    }
    // factory trusses ordered with a raised heel (a lesson of the bungalow): heel posts drawn, the order names it, the
    // loose-fill over the eaves walls nearly full and the thin eaves strip smaller in the energy balance
    const p0 = project.referenceHouse(), p1 = project.referenceHouse(); p1.building.roof.heel = 400;
    const [m0, m1] = [p0, p1].map((p) => run(p, cat, rules).model);
    const strip = (m) => m.physics.elements.find((e) => /at the eaves/.test(e.name))?.A ?? 0;
    if (!m1.shapes.some((d) => d.name === 'Truss heel post') || !m1.shapes.some((d) => d.name === 'Truss heel diagonal') || !m1.shapes.some((d) => /^Heel cladding/.test(d.name)) || !m1.info.some((i) => /Truss order/.test(i.label) && /raised heel 400/.test(i.value))) fail('factory trusses with a raised heel: no heel posts, diagonals or cladding over them, or not in the truss order');
    if (!m0.messages.some((m) => m.code === 'roof.eavesInsulation') || m1.messages.some((m) => m.code === 'roof.eavesInsulation')) fail('factory trusses: the thin loose-fill at the eaves is not reported without a heel (or still with one)');
    if (!(strip(m0) > 2 * strip(m1))) fail(`factory trusses: the eaves strip in the energy balance does not shrink with the heel (${strip(m0).toFixed(1)} → ${strip(m1).toFixed(1)} m²)`);
  }],
];
// site-built trusses (docs/variants.md): from light to heavy snow without an error; only the message that the
// structural engineer checks them; timber members, gussets, nails and the truss drawing. One check per template.
const TEMPLATES = [['reference house', project.referenceHouse], ['attefallshus', project.attefallshus], ['garage', project.garage], ['crawl space', project.crawlHouse], ['two storeys', project.twoStorey]];
for (const [name, make] of TEMPLATES) checks.push([`site-built trusses, ${name}`, (fail) => {
  for (const sk of [1.0, 2.0, 3.0]) {
    const p = make(); p.building.roof.structure = 'site_truss'; p.site.snowLoad = sk;
    const r = run(p, cat, rules).model;
    for (const m of r.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss' && !(PENDING[make.name] ?? []).includes(m.code)) fail(`${name}, site-built trusses, sk ${sk}: [${m.type}] ${m.text}`);
    if (!r.messages.some((m) => m.code === 'roof.siteTruss' && m.type === 'warning')) fail(`${name}, site-built trusses: no message that the engineer checks them`);
    if (!r.parts.some((d) => d.name === 'Truss web') || !r.fixings.some((f) => f.kind === 'nail') || !r.layout.trusses?.length) fail(`${name}, site-built trusses: no webs, gusset nails or truss drawing`);
  }
}]);
