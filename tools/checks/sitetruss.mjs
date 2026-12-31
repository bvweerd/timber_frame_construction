// Site-built trusses (docs/roofs.md), on an interior support, with a raised heel.
import { cat, rules, project, run, PENDING } from './shared.mjs';

export const checks = [
  ['site-built trusses on an interior support', (fail) => {
    // a truss on an interior wall (mellanstöd, docs/roofs.md): designed on three supports – a king post over a wall
    // near the middle, else a node of the bottom chord over it; every web checked for both signs; the wall load-bearing,
    // an anchor on it, the reaction on the drawing. Without a wall under the support of an upper storey: an error.
    for (const [name, at] of [['near the middle', null], ['off the middle', 1200]]) for (const sk of [1.0, 2.5]) {
      const p = project.referenceHouse(), B = p.building; B.roof.structure = 'site_truss'; B.roof.trussSupport = 'interior'; p.site.snowLoad = sk;
      const i1 = B.walls.find((w) => w.id === 'i1'); i1.buildUp = 'interior_120';
      if (at != null) { i1.a = [i1.a[0], at]; i1.b = [i1.b[0], at]; for (const w of B.walls) for (const k of ['a', 'b']) if (w.id !== 'i1' && !w.exterior && Math.abs(w[k][1]) < 1) w[k] = [w[k][0], at]; B.rooms = []; B.openings.find((o) => o.id === 'p1').centre = 0; }
      const r = run(p, cat, rules).model, T = r.layout.trusses?.[0];
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && m.code !== 'roof.siteTruss')) fail(`interior support ${name}, sk ${sk}: [${m.type}] ${m.text}`);
      if (T?.support == null || !(T.supportR > 0)) fail(`interior support ${name}: no support on the truss drawing`);
      if ((at == null) !== !!T?.king || (at == null) !== r.parts.some((d) => d.name === 'Truss king post')) fail(`interior support ${name}: a king post ${at == null ? 'missing' : 'where a node moves over the wall'}`);
      const S = r.strength.find((x) => /^Site-built trusses/.test(x.member));
      if (!S?.checks.some((c) => /interior support/.test(c.check))) fail(`interior support ${name}: the bearing on the wall is not checked`);
      if (!r.layout.loadBearing?.i1) fail(`interior support ${name}: wall i1 is not load-bearing`);
      if (!((r.items.find((x) => x.id === 'truss_anchor')?.count ?? 0) >= 3 * T.count - 2)) fail(`interior support ${name}: no truss anchor on the wall`);
    }
  }],
  ['raised heel', (fail, ctx) => {
    // site-built trusses with a raised heel (docs/roofs.md): no error from light to heavy snow; heel posts and heel
    // diagonals, the roof lifted by the heel, the loose-fill at full depth over the eaves wall; a heel out of range is an
    // error, a heel on factory trusses is reported and not drawn
    for (const [name, make] of [['reference house', project.referenceHouse], ['crawl space', project.crawlHouse]]) for (const sk of [1.0, 2.5]) {
      const base = make(); base.building.roof.structure = 'site_truss'; base.site.snowLoad = sk; base.building.sheathing = 'osb';   // the higher roof takes more wind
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
  ['the double W truss takes over where the W truss fails, its compression webs braced', (fail) => {
    // a hall of 14 × 14 m without inner walls
    const hall = (D) => {
      const p = project.referenceHouse(), w = (id, a, b) => ({ id, a, b, exterior: true }), x = 7000, y = D / 2;
      Object.assign(p.building, { rooms: [], sheathing: 'osb', walls: [w('south', [-x, -y], [x, -y]), w('east', [x, -y], [x, y]), w('north', [x, y], [-x, y]), w('west', [-x, y], [-x, -y])] });
      p.building.openings = [{ id: 'd1', wall: 'south', kind: 'door', centre: 0, width: 1000, height: 2100, sill: null, header: 'auto', hinge: 'left' }];
      p.building.roof.structure = 'site_truss'; p.site.snowLoad = 2.5; delete p.site.municipality;
      return run(p, cat, rules).model;
    };
    const m = hall(14000), T = m.layout.trusses?.[0], w12 = hall(12000).layout.trusses?.[0];
    if (w12?.type !== 'W') fail('12 m, sk 2.5: the W truss passes and is not kept');
    if (T?.type !== 'WW' || m.strength.some((x) => /Site-built trusses/.test(x.member) && !x.ok)) fail('14 m, sk 2.5: no double W truss that passes');
    const count = (n) => T.members.filter((x) => x.name === n).length;
    if (count('Truss web') !== 8 || T.gussets.length !== 11) fail(`double W: ${count('Truss web')} webs and ${T.gussets.length} gussets instead of 8 and 11`);
    if (!T.braces.length || m.parts.filter((d) => /^Web brace, diagonal/.test(d.name)).length !== 2 * T.braces.length) fail('double W: the braces of the compression webs miss a diagonal at an end');
    for (const x of m.messages) if (x.type === 'error') fail(`double W, 14 m: ${x.text}`);
  }],
];
// site-built trusses (docs/roofs.md): from light to heavy snow without an error; only the message that the
// structural engineer checks them; timber members, gussets, nails and the truss drawing. One check per template.
const TEMPLATES = [['reference house', project.referenceHouse], ['annex', project.annex], ['garage', project.garage], ['crawl space', project.crawlHouse], ['two storeys', project.twoStorey]];
for (const [name, make] of TEMPLATES) checks.push([`site-built trusses, ${name}`, (fail) => {
  for (const sk of [1.0, 2.0, 3.0]) {
    const p = make(); p.building.roof.structure = 'site_truss'; p.site.snowLoad = sk;
    const r = run(p, cat, rules).model;
    for (const m of r.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss' && !(PENDING[make.name] ?? []).includes(m.code)) fail(`${name}, site-built trusses, sk ${sk}: [${m.type}] ${m.text}`);
    if (!r.messages.some((m) => m.code === 'roof.siteTruss' && m.type === 'warning')) fail(`${name}, site-built trusses: no message that the engineer checks them`);
    if (!r.parts.some((d) => d.name === 'Truss web') || !r.fixings.some((f) => f.kind === 'nail') || !r.layout.trusses?.length) fail(`${name}, site-built trusses: no webs, gusset nails or truss drawing`);
  }
}]);
