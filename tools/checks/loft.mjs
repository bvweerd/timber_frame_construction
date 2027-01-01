// The storage loft over the ceiling joists of a one-storey tie roof, over site-built and factory trusses (loft.js,
// docs/roofs.md).
import { roofFramingPlan } from '../../app/js/output/framingplan.js';
import { cat, rules, project, run, snowCases } from './shared.mjs';

/** The bungalow with its earlier roof: site-built W trusses c/c 600 with a raised heel, no collars. */
const siteTruss = () => { const p = project.bungalowTorsby(); const { collar, ...roof } = p.building.roof; p.building.roof = { ...roof, structure: 'site_truss', heel: 450, overhang: 500 }; return p; };
/** From sk 4 four solid plies no longer carry the rafters and trusses over the patio door: glulam where it is needed. */
const glued = (p) => { if (p.site.snowLoad >= 4) p.building.headers = 'auto'; return p; };

export const checks = [
  ['the storage floor over the whole attic', (fail) => {
    // roof.loft.side 'all': the floor from the second truss to the last but one, round the hatch; joists in stock lengths,
    // every end on a riser, nothing in the well; over site-built and factory trusses, the hatch in the middle, beside
    // the edge and in the end bay; on ceiling joists without support an error about their span, not about the floor
    for (const structure of ['site_truss', 'trusses']) for (const hatch of [[850, 1400], [850, 0], [-9999, 0]]) {
      const p = siteTruss(), what = `whole floor, ${structure}, hatch ${hatch}`; p.building.roof.structure = structure; p.building.headers = 'auto';
      if (structure === 'trusses') { delete p.building.roof.heel; p.site.snowLoad = 1; }   // (little snow: the trusses stay c/c 1200)
      const x0 = Math.min(...p.building.walls.map((w) => w.a[0])), at = [Math.max(hatch[0], x0 + 700), hatch[1]]; p.building.roof.loft = { hatch: at, side: 'all' };
      const m = run(p, cat, rules).model, of = (re) => m.parts.filter((d) => re.test(d.element ?? ''));
      for (const x of m.messages) if (x.type === 'error') fail(`${what}: ${x.text}`);
      const box = (d) => { const V = [...d.bottom, ...d.top]; return [0, 1].map((k) => [Math.min(...V.map((q) => q[k])), Math.max(...V.map((q) => q[k]))]); };
      const joists = of(/^loft\/joist/), risers = of(/^loft\/riser/).map(box), h = m.layout.loftHatch.hatch, hx = [Math.min(...h.map((q) => q[0])), Math.max(...h.map((q) => q[0]))], hy = [Math.min(...h.map((q) => q[1])), Math.max(...h.map((q) => q[1]))];
      if (!joists.length || risers.length < 8) fail(`${what}: ${joists.length} joists on ${risers.length} risers`);
      for (const d of joists) { const [x, y] = box(d); if (![x[0], x[1] - 1].every((e) => risers.some(([r]) => e >= r[0] - 101 && e <= r[1] + 101)) || risers.filter(([r]) => r[0] >= x[0] - 1 && r[1] <= x[1] + 1).length < 2) fail(`${what}: ${d.element} does not end on a riser`); if (x[1] > hx[0] && x[0] < hx[1] && y[1] > hy[0] && y[0] < hy[1]) fail(`${what}: ${d.element} stands in the hatch`); }
      if (structure === 'trusses' && hatch[0] > 0 && !of(/^loft\/header/).length) fail(`${what}: no header at the edge of the floor in the wide bay`);
    }
    // the roof framing plan: no thickenings of the slab under hold-downs in it
    { const m = run(siteTruss(), cat, rules).model, plan = roofFramingPlan(m), grey = m.shapes.find((d) => /under a hold-down/.test(d.name)); if (grey && (plan.match(new RegExp(`fill="${grey.colour}"`, 'g')) ?? []).length) fail('roof framing plan: the thickenings under hold-downs are drawn in it'); }
    const t = project.bungalowTorsby(); t.building.roof.loft.side = 'all';
    const e = run(t, cat, rules).model.messages.filter((x) => x.type === 'error');
    if (!e.some((x) => /no joist up to/.test(x.text)) || e.some((x) => !x.code.startsWith('strength'))) fail(`whole floor on ceiling joists: ${e.map((x) => x.text).join(' | ')}`);
  }],
  ['storage loft', (fail, ctx) => {
    // the storage loft over the bungalow's ceiling joists (rafter pairs with the ceiling as tie, loft.js,
    // docs/roofs.md): floor, risers, joists, the hatch and its trimming, the joists checked, the joists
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
      const pf = siteTruss(); pf.building.roof.structure = 'trusses'; pf.building.headers = 'auto'; delete pf.building.roof.heel;   // trusses c/c 1200 bring more on the patio door than four plies carry
      const rf = run(pf, cat, rules).model;
      if (!rf.info.some((i) => i.label === 'Truss order, storage loft') || rf.messages.some((m) => m.type === 'error')) fail('storage loft over factory trusses: no truss order or an error');
      // built by its owner: the headers made on site (building.headers solid), a 4-ply header over the patio door, its plies screwed
      if (t.parts.some((d) => /limträ/.test(d.name)) || !t.strength.some((x) => /^4 × 45x/.test(x.section ?? '')) || !t.fixings.some((f) => /header plies together/.test(f.label ?? ''))) fail('bungalow: the headers are not all made on site (solid plies, screwed together)');
      for (const [what, mk] of [['', () => project.bungalowTorsby()], [' over site-built trusses', siteTruss]]) for (const [sk, p] of snowCases(mk, what ? [1.5, 2.5, 3.5] : [1.5, 2.5, 3.5, 4.0], [4.5])) { glued(p); for (const m of run(p, cat, rules).model.messages) if (m.type === 'error' || (!what && m.type === 'warning')) fail(`bungalow${what}, ${sk}: [${m.type}] ${m.text}`); }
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
  ['trusses with a storage room', (fail) => {
    // roof.loft.kind 'room' (roomtruss.js): knee posts and a collar instead of the W webs, the floor between them clear of the
    // truss, wider than between the webs; ordered as such; over one storey and a full upper storey; what a truss maker does
    // not make, or a roof without a truss maker, is an error
    const room = (mk, roof) => { const p = project[mk](); p.building.sheathing = 'osb'; p.building.roof = { ...p.building.roof, structure: 'trusses', loft: { kind: 'room', side: 'all' }, ...roof }; return p; };
    const go = (p) => run(p, cat, rules).model, errs = (m) => m.messages.filter((x) => x.type === 'error').map((x) => x.text);
    for (const [mk, pitch] of [['referenceHouse', 35], ['referenceHouse', 27], ['twoStorey', 38]]) {
      const m = go(room(mk, { pitch })), what = `${mk} ${pitch}°`, W = go(room(mk, { pitch, loft: { side: 'all' } }));
      for (const x of errs(m)) fail(`storage room, ${what}: ${x}`);
      const posts = m.shapes.filter((d) => d.name === 'Truss knee post').flatMap((d) => d.bottom.map((q) => q[1])), risers = m.parts.filter((d) => /^loft\/riser/.test(d.element ?? ''));
      const lo = Math.max(...posts.filter((y) => y < 0)), hi = Math.min(...posts.filter((y) => y > 0)), y = risers.flatMap((d) => [...d.bottom, ...d.top]).map((q) => q[1]);
      if (!posts.length || Math.min(...y) < lo - 1 || Math.max(...y) > hi + 1) fail(`storage room, ${what}: the floor ${Math.min(...y)}–${Math.max(...y)} is not between the knee posts ${lo}–${hi}`);
      const area = (q) => (q.layout.loftFloor ?? []).reduce((t, f) => t + Math.abs(f[1][0] - f[0][0]) * Math.abs(f[2][1] - f[1][1]), 0);
      if (pitch > 30 && area(m) <= area(W)) fail(`storage room, ${what}: no wider than between the webs`);
      if (!m.items.some((x) => /^attic_truss/.test(x.id)) || m.items.some((x) => /^roof_truss/.test(x.id))) fail(`storage room, ${what}: not ordered as trusses with a room`);
      if (pitch === 35 && !m.shapes.some((d) => d.name === 'Truss collar')) fail(`storage room, ${what}: no collar`);
    }
    for (const roof of [{ pitch: 22 }, { pitch: 35, structure: 'site_truss' }, { pitch: 35, structure: 'rafter_tie' }]) if (!go(room('referenceHouse', roof)).messages.some((x) => x.type === 'error' && x.code === 'roof.loft')) fail(`storage room, ${JSON.stringify(roof)}: not refused`);
  }],
  ['insulated storage attic', (fail) => {
    // the option of an insulated storage attic (warmattic.js, docs/roofs.md): no errors or warnings from
    // light to heavy snow; the floor on the ceiling joists, no risers and no hatch well; the slope, the ceiling under the
    // collars and the gables in the energy balance in place of the cold ceiling and the hatch; the slope reaches the
    // target U; the energy difference against the cold loft and the floor areas reported; the default stays cold; on
    // factory trusses it is refused
    const warm = (sk) => { const p = project.bungalowTorsby(); p.building.roof.loft = { ...p.building.roof.loft, kind: 'warm' }; if (sk) p.site.snowLoad = sk; return p; };
    for (const [sk, p] of snowCases(warm, [1.5, 3.5, 4.0], [4.5])) for (const m of run(glued(p), cat, rules).model.messages) if (m.type !== 'info') fail(`storage attic at ${sk}: [${m.type}] ${m.text}`);
    const m = run(warm(), cat, rules).model, E = m.physics.elements, names = E.map((e) => e.name);
    for (const n of ['Sloping ceiling of the storage attic', 'Ceiling under the collar ties', 'Gables of the storage attic']) if (!names.includes(n)) fail(`storage attic: no ${n} in the energy balance`);
    for (const n of ['Ceiling under the cold attic', 'Loft hatch', 'Ceiling under the storage loft floor']) if (names.includes(n)) fail(`storage attic: ${n} still in the energy balance`);
    const slope = E.find((e) => e.name === 'Sloping ceiling of the storage attic');
    if (slope && slope.U > rules.framing.house_roof.warm_attic.target_u + 1e-6) fail(`storage attic: slope U ${slope.U.toFixed(3)} above the target`);
    if (!m.shapes.some((d) => /^Attic floor/.test(d.name)) || m.parts.some((d) => d.name === 'Loft riser (påbyggnad)') || m.shapes.some((d) => /^Hatch well/.test(d.name))) fail('storage attic: the floor is not on the joists, or risers / a hatch well are left');
    if (!m.messages.some((x) => x.code === 'energy.warmAttic') || !m.info.some((i) => i.label === 'Storage attic (insulated)' && /1900 mm or more/.test(i.value))) fail('storage attic: the energy difference or the floor areas are not reported');
    if (run(project.bungalowTorsby(), cat, rules).model.physics.elements.some((e) => e.warm)) fail('the bungalow default is no longer the cold loft');
    // kept above 10 °C (roof.loft.heated): the attic floor counts in Atemp (and in the airflow and hot water per m²), a lower EP
    const hp = warm(); hp.building.roof.loft.heated = true;
    const mh = run(hp, cat, rules).model;
    if (!(mh.physics.Atemp > m.physics.Atemp * 1.8) || !(mh.physics.EP < m.physics.EP)) fail(`heated storage attic: Atemp ${m.physics.Atemp?.toFixed(1)} → ${mh.physics.Atemp?.toFixed(1)}, EP ${m.physics.EP?.toFixed(1)} → ${mh.physics.EP?.toFixed(1)}`);
    const t = project.bungalowTorsby(); t.building.roof = { ...t.building.roof, structure: 'trusses', collar: false, loft: { kind: 'warm' } };
    if (!run(t, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.loft')) fail('storage attic on factory trusses: not refused');
  }],
];
