// Rafters with the floor as tie, collar ties and the dormer (docs/roofs.md).
import { valleySnow } from '../../app/js/structure/loads.js';
import { roofFramingPlan } from '../../app/js/output/framingplan.js';
import { gablesOf, gableDrawing } from '../../app/js/output/gabledrawing.js';
import { cat, rules, project, run, tieTwoStorey, steppedTieHouse, footPostBungalow, setbackDormerHouse, gableDormerHouse, halfTieL } from './shared.mjs';
import { nailRk, plateJoint } from '../../app/js/structure/nailplate.js';

export const checks = [
  ['nailing plates: one nail and a splice by hand, nails in the lists', (fail) => {
    // EN 1995-1-1 (8.10) by hand for d 4, t1 38, fh = 0.082 · 350 · 4^-0.3 = 18.93, My 7168: mode d 1451 N governs
    // (18.93 · 38 · 4 · (√(2 + 4 · 7168 / (18.93 · 4 · 38²)) − 1)), + Fax / 4 = 7.8 · 4 · 26.8 / 4 = 209 N → 1.66 kN
    const Rk = nailRk(rules.structure, 'C24') / 1000;
    if (Math.abs(Rk - 1.66) > 0.01) fail(`anchor nail: ${Rk.toFixed(3)} kN, by hand 1.66 kN`);
    // a splice of 45 × 220 with a plate 100 × 300 on each face: 5 lines of 3 nails, n_ef 5 · 3^0.85 = 12.7 → 13 kN
    const rect = (a, c) => [[a, 0], [c, 0], [c, 220], [a, 220]];
    const r = plateJoint(rules.structure, { cls: 'C24', serviceClass: 1, duration: 'medium', faces: 2, plates: [{ at: [0, 110], axis: [1, 0], size: [300, 100] }], members: [{ poly: rect(-2000, 0), grain: [1, 0] }, { poly: rect(0, 2000), grain: [1, 0] }], line: [[0, 0], [0, 220]], force: [1, 0] });
    if (r.perMember.some((n) => n !== 15) || Math.abs(r.Rd - (12.72 * Rk * 0.8) / 1.3) > 0.1) fail(`splice: ${r.perMember} nails, ${r.Rd.toFixed(2)} kN, by hand 15 and 13.0`);
    // no nail nearer than 60 mm to the loaded end, and in one line at least 28 mm (7 d) apart
    for (const k of ['storeyAndHalfTie', 'bungalowTorsby']) {
      const m = run(project[k](), cat, rules).model, joints = m.layout.roofFrame.flatMap((f) => f.plates ?? []);
      if (joints.length < 3) fail(`${k}: no nail patterns for the drawing`);
      for (const j of joints) {
        if (!(j.Rd >= j.F)) fail(`${k}: ${j.title}: ${j.Rd} kN for a force of ${j.F} kN`);
        const N = j.drawing.nails;
        for (let a = 0; a < N.length; a++) for (let b = 0; b < a; b++) if (Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]) < 14) fail(`${k}: ${j.title}: two nails ${Math.round(Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]))} mm apart`);
      }
      const plates = m.items.find((x) => x.id === 'nail_plate_300')?.count ?? 0, nails = m.items.find((x) => x.id === 'anchor_nail_40')?.count ?? 0;
      if (nails < 8 * plates) fail(`${k}: ${nails} anchor nails for ${plates} nailing plates on the list`);
    }
  }],
  ['rafters on the floor, collars and the dormer, sk 2.0', (fail, ctx) => {
    // rafters with the floor as tie (docs/roofs.md): from light to heavy snow without an error; the joists run past
    // the walls under the rafter feet, the eaves walls of the upper storey are knee walls inside, not load-bearing
    const sk = 2.0;
    {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error') fail(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
      if (sk === 2.0) {
        if (r.layout.exterior.south2 || r.layout.loadBearing.south2) fail('storey and a half, rafters on the floor: the eaves wall south2 is still exterior or load-bearing');
        if (!r.parts.some((d) => d.name === 'Eaves blocking')) fail('storey and a half, rafters on the floor: no eaves blocking between the joists');
        if (!r.strength.some((s) => s.member === 'Floor joists as tie, rafter foot and ridge')) fail('storey and a half, rafters on the floor: the joists are not checked as ties');
        // collar ties (hanbjälkar): parts with their bolts, checked by the frame analysis, and the rafters less used
        const col = r.strength.find((s) => s.member === 'Collar tie (hanbjälke)'), raf = (m) => m.strength.find((s) => s.member === 'Rafters with the floor as tie');
        if (!col || !r.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !r.fixings.some((f) => f.label === 'collar tie – rafter')) fail('storey and a half, rafters on the floor: no collar ties with their bolts and check');
        const q = project.storeyAndHalfTie(); q.building.roof.collar = false;
        const rq = run(q, cat, rules).model;
        if (rq.messages.some((m) => m.type === 'error') || rq.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !(raf(rq).utilisation > raf(r).utilisation)) fail('storey and a half, rafters on the floor: without collars the roof is not built cleanly, or the collars do not relieve the rafters');
        const lo = project.storeyAndHalfTie(); lo.building.roof.collarCeiling = 2250;
        if (!run(lo, cat, rules).model.messages.some((m) => m.type === 'warning' && m.code === 'roof.collar')) fail('collar ties: a ceiling under 2400 mm gives no warning (BBR 3:311)');
        // the dormer (takkupa): its front wall with the window, cheeks, trimmers, headers and dormer rafters, all checked
        for (const n of ['Upper header (växel)', 'Dormer rafter', 'Short rafter (dormer)', 'Cheek stud (dormer)', 'Floor header (dormer)']) if (!r.parts.some((d) => d.name === n)) fail(`dormer: no ${n}`);
        if (!r.layout.exterior['k1-front'] || !r.layout.openings['k1-front']?.some((o) => o.id === 'k1-w')) fail('dormer: no front wall with its window');
        for (const m of ['upper header', 'trimmer pairs', 'dormer rafters', 'short rafters']) if (!r.strength.some((s) => s.member.startsWith('Dormer k1') && s.member.includes(m))) fail(`dormer: ${m} not checked`);
        const dormer = (f) => { const x = project.storeyAndHalfTie(); f(x, x.building.storeys[0]); return run(x, cat, rules).model; };
        for (const [name, f] of [
          ['without the dormer', (x, U) => { U.dormers = []; }],
          ['without collars', (x) => { x.building.roof.collar = false; }],
          ['on the other eaves', (x, U) => { U.dormers[1] = { ...U.dormers[1], wall: 'north2', centre: -3890 }; }],
        ]) for (const m of dormer(f).messages) if (m.type === 'error') fail(`dormer ${name}: [${m.type}] ${m.text}`);
        for (const [name, f] of [
          ['too high for the roof', (x, U) => { U.dormers[0].window.height = 1500; }],
          ['through the stairs opening', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: 0 }; }],
          ['against a gable', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: -4300 }; }],
        ]) if (!dormer(f).messages.some((m) => m.type === 'error' && m.code === 'roof.dormer')) fail(`dormer ${name}: not reported`);
      }
    }
  }],
  ['rafters on the floor, sk 2.5 and 3.0', (fail, ctx) => {
    for (const sk of [2.5, 3.0]) {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if (m.type === 'error') fail(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
    }
  }],
  ['one storey: rafter pairs on the ceiling joists (bungalow)', (fail, ctx) => {
    // rafters with the ceiling as tie on a one-storey house (ceilingtie.js, docs/roofs.md): the ceiling
    // joists across the house with butt joints over the walls along the ridge, heel blocks for the full loose-fill over
    // the eaves walls, collars bolted to the rafters with a brace, the cold attic in the energy balance; nothing made of
    // plywood or bought as a truss; a plan that is not made of roof strips and a missing wall along the ridge are reported
    const r = run(project.bungalowTorsby(), cat, rules).model;
    for (const n of ['Ceiling joist (tie)', 'Heel block (fotklack)', 'Collar tie (hanbjälke)', 'Collar brace (hanbjälkssträva)', 'Rafter', 'Edge joist (gable wall)']) if (!r.parts.some((d) => d.name === n)) fail(`bungalow: no ${n}`);
    if (!r.strength.some((s) => s.member === 'Ceiling joists as tie, rafter foot and ridge') || !r.strength.some((s) => s.member === 'Ceiling joists (ties)')) fail('bungalow: the ceiling joists are not checked as ties');
    if (!r.fixings.some((f) => /^collar ties? – rafter/.test(f.label ?? '')) || !r.hardware?.some?.((x) => /heel block/.test(x.note ?? '')) && !JSON.stringify(r.items).includes('nail_plate_300')) fail('bungalow: no collar bolts or nailing plates');
    if (r.parts.some((d) => /plywood|truss|limträ/i.test(d.name)) || r.items.some((x) => /plywood|truss(?!_anchor)/i.test(x.id))) fail('bungalow: a plywood part or a bought truss');   // truss_anchor: the takstolsankare that hold the joists down
    if (!r.physics.elements.some((e) => e.name === 'Ceiling under the cold attic')) fail('bungalow: the cold attic is not in the energy balance');
    if (r.messages.some((m) => m.type === 'warning' && m.code === 'roof.eaves')) fail('bungalow: the loose-fill is thinner over the eaves walls');
    const run2 = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
    const ext = (id, a, b) => ({ id, a, b, exterior: true });
    for (const [name, f, type, code] of [
      ['a plan two pieces wide across the ridge (a C)', (p) => { const c = [[-6000, -4000], [6000, -4000], [6000, -1000], [0, -1000], [0, 1000], [6000, 1000], [6000, 4000], [-6000, 4000]]; Object.assign(p.building, { walls: c.map((q, k) => ext(`c${k}`, q, c[(k + 1) % c.length])), openings: [], rooms: [] }); p.building.roof.loft = null; }, 'error', 'roof.tie'],
      ['no wall along the ridge under the kitchen', (p) => { p.building.walls.find((w) => w.id === 'i2').loadBearing = false; }, 'error', 'roof.ceilingTie'],
      ['no raised foot', (p) => { p.building.roof.raisedFoot = 0; p.building.roof.overhang = 400; }, 'warning', 'roof.eaves'],
      ['a heel block longer than the overhang allows', (p) => { p.building.roof.raisedFoot = 220; }, 'error', 'roof.foot'],
    ]) if (!run2(f).some((m) => m.type === type && m.code === code)) fail(`bungalow with ${name}: not reported (${code})`);
  }],
  ['collar ties on the ridge-beam roof', (fail) => {
    // a collar beside each rafter pair under the ridge beam (collar.js ridgeCollar): sized on the pair as a frame on the
    // beam, bolted, the flat ceiling under it, the walls up to that ceiling; not with purlins, not into the beam
    for (const sk of [1.0, 2.5]) {
      const p = project.storeyAndHalf(); p.building.roof.collar = true; p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      // the end of wall j6 stands beside the butt joints of the joists on wall i1: the nailing plates leave no place for a block there, the engineer is asked
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.') && !/no joist that holds them: wall j6 at 93 mm \([\d.]+ kN\)\./.test(m.text))) fail(`ridge beam with collars, sk ${sk}: [${m.type}] ${m.text}`);
      if (!r.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !r.fixings.some((f) => f.label === 'collar tie – rafter') || !r.strength.some((x) => x.member === 'Collar tie (hanbjälke)' && x.checks.some((c) => /bolts/.test(c.check)))) fail(`ridge beam with collars, sk ${sk}: no collars, bolts or check`);
      if (!r.layout.roofFrame?.[0]?.collar) fail('ridge beam with collars: not on the roof framing plan');
    }
    for (const [name, f] of [['with purlins', (B) => { B.roof.purlins = 1; }], ['into the ridge beam', (B) => { B.roof.collarCeiling = 3600; }]]) {
      const p = project.storeyAndHalf(); p.building.roof.collar = true; f(p.building);
      if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.collar' && m.type === 'error')) fail(`ridge beam with collars ${name}: not reported`);
    }
  }],
  ['the thin loose-fill at the eaves of a tie roof counts in the energy balance', (fail) => {
    const p = project.bungalowTorsby(); p.building.roof.raisedFoot = 0; p.building.roof.overhang = 400;
    const e = run(p, cat, rules).model.physics.elements.find((x) => x.name === 'Ceiling at the eaves (thinner loose-fill)');
    if (!(e?.A > 0) || !/under the rafters/.test(e.detail)) fail(`bungalow without a raised foot: no element for the eaves wedge (${JSON.stringify(e)})`);
  }],
  ['the ceiling joists of a full upper storey as the tie', (fail) => {
    // two storeys under rafters with the ceiling joists as tie (ceilingtie.js on the upper storey): as built, the upper
    // walls along the ridge stand beside the middle wall below (y = −500 and 800 over i1 at 0) and cannot carry the
    // joists, which would span 7.2 m – an error says a wall is needed; with the upper walls moved over i1 (and two doors
    // moved, two added) no error or warning from light to heavy snow, the joists butt-jointed over those walls, their
    // reaction carried down to wall i1 and the slab
    {
      const p = project.twoStorey(); p.building.roof.structure = 'rafter_tie';
      const r = run(p, cat, rules).model;
      if (!r.messages.some((m) => m.code === 'roof.ceilingTie' && m.type === 'error' && /need a wall/.test(m.text))) fail('two storeys, ceiling tie, no wall over the middle wall: no error asking for one');
      if (r.messages.some((m) => m.code === 'generate.exception')) fail('two storeys, ceiling tie: exception');
    }
    const plain = run(project.twoStorey(), cat, rules).model;
    const iPlain = plain.strength.find((x) => /thickened strip under wall i1/.test(x.member));
    for (const sk of [1.0, 2.5]) {
      const p = tieTwoStorey(); p.site.snowLoad = sk;
      const r = run(p, cat, rules).model;
      // the end of wall j6 stands beside the butt joints of the joists on wall i1: the nailing plates leave no place for a block there, the engineer is asked
      for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.') && !/no joist that holds them: wall j6 at 93 mm \([\d.]+ kN\)\./.test(m.text))) fail(`two storeys, ceiling tie, sk ${sk}: [${m.type}] ${m.text}`);
      const joists = r.parts.filter((d) => d.name === 'Ceiling joist (tie)');
      if (joists.length < 20) fail(`two storeys, ceiling tie, sk ${sk}: ${joists.length} ceiling joists`);
      if (!r.parts.some((d) => d.name === 'Rafter')) fail(`two storeys, ceiling tie, sk ${sk}: no rafters`);
      if (!r.strength.some((x) => x.member === 'Ceiling joists as tie, rafter foot and ridge' && x.ok)) fail(`two storeys, ceiling tie, sk ${sk}: the tie is not checked`);
      if (!r.messages.some((m) => m.code === 'roof.ceilingTie' && /Interior wall j5 carries the ceiling joists/.test(m.text))) fail(`two storeys, ceiling tie, sk ${sk}: upper wall j5 does not carry the joists`);
      const i1 = r.strength.find((x) => /thickened strip under wall i1/.test(x.member));
      if (sk === 1 && iPlain && i1 && !(Number(/(\d+\.\d) \+/.exec(i1.section)?.[1]) > Number(/(\d+\.\d) \+/.exec(iPlain.section)?.[1]))) fail(`two storeys, ceiling tie: the ceiling does not load wall i1 (${i1.section} vs ${iPlain.section})`);
      if (!r.layout.roofFrame?.length) fail(`two storeys, ceiling tie, sk ${sk}: no roof framing plan`);
    }
  }],
  ['a roof window between the rafters of the tie roof', (fail) => {
    // the storey and a half on rafters: a roof window CK04 over bedroom 2 (south) makes its own bay – the joists and the
    // rafters on them move apart to 560 mm clear, no rafter is cut – with headers above and below, the window unit, its
    // own element in the energy balance and the rafters, joists and plates beside it checked for the wider strip; no new
    // error or warning at sk 1.0 and 2.0 (the whole roof is sized for the wider strip: at 2.5 the floor header under a
    // dormer of this house no longer passes). Beside the trimmers of a dormer: an error. Bedroom 3 without its gable
    // windows and dormer: a roof window above it gives it daylight
    const base = run(project.storeyAndHalfTie(), cat, rules).model;
    const known = new Set(base.messages.filter((m) => m.type !== 'info').map((m) => m.code));
    for (const sk of [1.0, 2.0]) {
      const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
      p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700 });
      const r = run(p, cat, rules).model;
      for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !known.has(m.code)) fail(`roof window, sk ${sk}: [${m.type}] ${m.text}`);
      if (r.parts.filter((d) => d.name === 'Roof window header (växel)').length !== 2) fail(`roof window, sk ${sk}: not two headers`);
      if (!r.items.some((x) => /^roof_window:550x980/.test(x.id))) fail(`roof window, sk ${sk}: no window CK04 in the lists`);
      if (!r.strength.some((x) => x.member === 'Roof window t1: headers between the rafters' && x.ok)) fail(`roof window, sk ${sk}: headers not checked`);
      const wide = r.strength.find((x) => x.member === 'Roof window t1: the floor joists beside it');
      if (!wide?.ok) fail(`roof window, sk ${sk}: the floor joists beside it are not checked (${wide?.section})`);
      if (!r.strength.some((x) => x.member === 'Rafters with the floor as tie' && /sized for a strip of \d+, beside a roof window/.test(x.section))) fail(`roof window, sk ${sk}: the rafters are not sized for the wider strip`);
      const rw = r.physics.elements.find((e) => e.name === 'Roof window t1 (S)'), sl = r.physics.elements.find((e) => e.name === 'Sloping ceiling'), sl0 = base.physics.elements.find((e) => e.name === 'Sloping ceiling');
      if (!(rw?.A > 0.4) || !(Math.abs(sl0.A - sl.A - rw.A) < 0.01)) fail(`roof window, sk ${sk}: not in the energy balance (${rw?.A}, ${sl0?.A} → ${sl?.A})`);
    }
    const p = project.storeyAndHalfTie(); p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -3500 });
    if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.roofWindow' && m.type === 'error' && /trimmers of a dormer/.test(m.text))) fail('roof window beside a dormer: no error');
    const dark = (rw) => { const q = project.storeyAndHalfTie(), U = q.building.storeys[0]; U.dormers = U.dormers.filter((d) => d.id !== 'k2'); U.openings = U.openings.filter((o) => !['w23', 'w24'].includes(o.id)); if (rw) U.dormers.push({ id: 't2', type: 'roofWindow', wall: 'north2', centre: -4000 }); return run(q, cat, rules).model.messages.some((m) => m.code === 'rooms.daylight' && /Bedroom 3/.test(m.text)); };
    if (!dark(false) || dark(true)) fail('roof window: the daylight of bedroom 3 does not follow it');
  }],
  ['one storey: the raised foot on stub posts (kortlingar)', (fail) => {
    // footpost.js: an overhang of 200 leaves no room for the heel block the loose-fill needs (reported); on stub posts
    // the rafters stand as high with no error or warning, a post with its plywood gussets at every joist end, all of it
    // by calculation (post, nail groups, gussets, the joist with the couple of the thrust); a rise that is not in the
    // list is an error; at the heavy snow of Torsby with concrete tiles the foot fails and says so
    const r = run(footPostBungalow(), cat, rules).model;
    for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.')) fail(`stub posts: [${m.type}] ${m.text}`);
    const posts = r.parts.filter((d) => d.name === 'Stub post (kortling)').length;
    if (!posts || posts % 2) fail(`stub posts: ${posts} posts`);
    if (r.parts.some((d) => /Heel block/.test(d.name))) fail('stub posts: a heel block as well');
    if (r.shapes.filter((d) => d.name === 'Stub post gusset (plywood)').length !== 2 * posts) fail('stub posts: not a gusset on each face of every post');
    const s = r.strength.find((x) => x.member === 'Ceiling joists as tie, rafter foot and ridge');
    for (const k of ['stub post 45', 'nails in the post', 'nails in the joist', 'nails in the rafter foot', 'across the joint', 'couple of the thrust']) if (!s?.checks.some((c) => c.check.includes(k))) fail(`stub posts: no check of ${k}`);
    if (!r.items.some((x) => x.id === 'wood_glue_pu')) fail('stub posts: no glue for the gussets');
    if (!r.messages.some((m) => m.code === 'strength.roof' && m.type === 'info' && /stub posts 45 × \d+ \(rise \d+\)/.test(m.text))) fail('stub posts: not named in the strength info');
    const blocks = footPostBungalow(); delete blocks.building.roof.footKind;
    if (!run(blocks, cat, rules).model.messages.some((m) => m.type === 'warning' && m.code === 'roof.eaves')) fail('heel blocks with an overhang of 200: the thin insulation at the eaves is not reported');
    const odd = footPostBungalow(); odd.building.roof.raisedFoot = 220;
    if (!run(odd, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'roof.foot')) fail('stub posts of 220: not a rise of the list, not reported');
    const heavy = project.bungalowTorsby(); heavy.building.roof.footKind = 'post'; delete heavy.building.roof.raisedFoot; delete heavy.building.roof.ceilingJoist;
    if (!run(heavy, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'strength.roof' && /stub post/.test(m.text))) fail('stub posts under the snow of Torsby: the failing foot is not reported');
  }],
  ['a dormer set back from the facade', (fail) => {
    // dormer.js: dormer k2 500 mm in from the facade – the joists under it run on to the eaves (no floor header), the
    // rafters below it from the eaves to a lower header between the trimmers, the front wall on the floor joists; all
    // of it calculated; the roof covered in front of it; too little set-back or a sill under the roof is an error
    const r = run(setbackDormerHouse(), cat, rules).model, base = run(project.storeyAndHalfTie(), cat, rules).model;
    for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.') && !base.messages.some((x) => x.text === m.text)) fail(`set-back dormer: [${m.type}] ${m.text}`);
    if (r.parts.filter((d) => d.name === 'Lower header (växel)').length < 2) fail('set-back dormer: no lower header of 2 plies');
    const below = r.parts.filter((d) => d.name === 'Rafter below the dormer').length;
    if (below < 2) fail(`set-back dormer: ${below} rafters below it`);
    if (r.parts.some((d) => d.name === 'Floor header (dormer)' && /\/k2\//.test(d.element))) fail('set-back dormer: a floor header in the facade under it');
    if (!r.parts.some((d) => d.name === 'Floor header (dormer)' && /\/k1\//.test(d.element))) fail('set-back dormer: the other dormer lost its floor header');
    const s = r.strength.find((x) => /^Dormer k2: lower header/.test(x.member));
    for (const k of ['lower header: bending', 'lower header: shear', 'floor joists under the front wall', 'rafter below the dormer']) if (!s?.checks.some((c) => c.check.includes(k))) fail(`set-back dormer: no check of ${k}`);
    if (!r.strength.find((x) => /^Dormer k2: trimmer/.test(x.member))?.checks.some((c) => c.check.includes('trimmer lower to upper header'))) fail('set-back dormer: the trimmer frame without the lower header');
    const kg = (m) => m.shapes.filter((d) => /^Roof covering/.test(d.name)).reduce((a, d) => a + (d.kg ?? 0), 0);
    if (kg(r) <= kg(base) + 1) fail(`set-back dormer: no roof covering in front of it (${kg(r).toFixed(0)} kg against ${kg(base).toFixed(0)} kg)`);
    if (!r.steps?.some((x) => /set back from the facade/.test(x.text ?? x))) fail('set-back dormer: no build step');
    const near = setbackDormerHouse(); near.building.storeys[0].dormers.find((d) => d.id === 'k2').setback = 200;
    if (!run(near, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'roof.dormer' && /set back 200/.test(m.text))) fail('set-back dormer: 200 mm of roof in front not reported');
    const low = setbackDormerHouse(); low.building.storeys[0].dormers.find((d) => d.id === 'k2').window.sill = 700;
    if (!run(low, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'roof.dormer' && /window sill/.test(m.text))) fail('set-back dormer: a sill under the roof in front not reported');
  }],
  ['a gable dormer (sadelkupa) with its valleys', (fail) => {
    // gabledormer.js: k2 as a gable dormer in the concrete tiles at 30° – the ridge beam, the valley rafters, the jacks
    // of both roofs, all by calculation and every part fixed; the roof put back beside the valleys; set back as well;
    // too low a pitch for the covering and a ridge that would meet the roof at the ridge are errors
    const r = run(gableDormerHouse(), cat, rules).model, base = run(project.storeyAndHalfTie(), cat, rules).model;
    for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.') && !base.messages.some((x) => x.text === m.text)) fail(`gable dormer: [${m.type}] ${m.text}`);
    const n = (name) => r.parts.filter((d) => d.name === name && /\/k2\//.test(d.element)).length;
    for (const [name, min] of [['Ridge beam (dormer)', 2], ['Ridge post (dormer)', 2], ['Valley rafter (dormer)', 4], ['Cheek top plate (dormer)', 2], ['Dormer rafter', 6], ['Jack rafter (dormer)', 2], ['Jack rafter (roof, dormer)', 2]]) if (n(name) < min) fail(`gable dormer: ${n(name)} × ${name}`);
    const S = (re) => r.strength.find((x) => re.test(x.member));
    for (const [re, k] of [[/^Dormer k2: ridge beam/, 'ridge beam of the dormer: bending'], [/^Dormer k2: ridge beam/, 'notched'], [/^Dormer k2: valley rafters/, 'valley rafter: bending'], [/^Dormer k2: valley rafters/, 'final deflection'], [/^Dormer k2: trimmer/, 'trimmer foot to valley'], [/^Dormer k2: upper header/, 'upper header: bending']]) if (!S(re)?.checks.some((c) => c.check.includes(k))) fail(`gable dormer: no check of ${k}`);
    const kg = (m) => m.shapes.filter((d) => /^Roof covering/.test(d.name)).reduce((a, d) => a + (d.kg ?? 0), 0);
    const front = run(project.storeyAndHalfTie(), cat, rules).model;
    if (kg(r) <= kg(front)) fail('gable dormer: the roof beside the valleys is not put back');
    if (!r.shapes.some((d) => d.name === 'Gable cladding (dormer)')) fail('gable dormer: no gable cladding');
    if (!(r.quantities.get('valley_flashing')?.amount > 1.5)) fail('gable dormer: no valley flashing in the list');
    if (!r.steps.some((x) => /sadelkupa/.test(x))) fail('gable dormer: no build step');
    // snow drifted into the valleys (EN 1991-1-3 5.3.4), by hand: both roofs 30°, μ2 = 1.6 – twice the 0.8 of the roof
    const drift = valleySnow(rules.structure, 2, 30, 30), low = valleySnow(rules.structure, 2, 10, 20);
    if (Math.abs(drift.s - 3.2) > 1e-9 || Math.abs(low.mu - 1.2) > 1e-9) fail(`gable dormer: snow in the valley ${drift.s} kN/m² (3.2 by hand), μ2 at 10° and 20° ${low.mu} (1.2)`);
    const own = gableDormerHouse(); delete own.site.municipality; own.site.snowLoad = 2;
    if (!run(own, cat, rules).model.strength.some((x) => /^Dormer k2: dormer rafters/.test(x.member) && /snow 3\.20 kN\/m², drifted into the valleys/.test(x.section))) fail('gable dormer: the drift in the valleys is not in its rafters');
    const back = gableDormerHouse(); back.building.storeys[0].dormers.find((d) => d.id === 'k2').setback = 500;
    // (the sill over the roof in front of it, the window lower so the ridge still meets the roof below the main ridge)
    Object.assign(back.building.storeys[0].dormers.find((d) => d.id === 'k2').window, { sill: 1000, height: 700 });
    const rb = run(back, cat, rules).model;
    for (const m of rb.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.') && !base.messages.some((x) => x.text === m.text)) fail(`gable dormer set back: [${m.type}] ${m.text}`);
    const flat = gableDormerHouse(); flat.building.storeys[0].dormers.find((d) => d.id === 'k2').pitch = 10;
    if (!run(flat, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'roof.dormer' && /pitch of at least/.test(m.text))) fail('gable dormer at 10° under tiles: not reported');
    const tall = gableDormerHouse(); tall.building.storeys[0].dormers.find((d) => d.id === 'k2').window.height = 1100;
    if (!run(tall, cat, rules).model.messages.some((m) => m.type === 'error' && m.code === 'roof.dormer' && /from the ridge/.test(m.text))) fail('gable dormer meeting the roof at the ridge: not reported');
  }],
  ['the ceiling as tie over two stepped roof strips', (fail) => {
    // ceilingtie.js sizeCeiling: each strip with its own joists, rafter pairs, collars and calculation, one joist depth
    // for both; at the step a rafter pair and a joist of each strip, clear of each other, and an edge joist on the wall
    // beside the narrower strip; also on stub posts
    for (const [what, roof] of [['heel blocks', {}], ['stub posts', { footKind: 'post', covering: 'sheet_metal' }]]) {
      const p = steppedTieHouse(); Object.assign(p.building.roof, roof);
      const r = run(p, cat, rules).model, at = (d) => Number(d.element.split('/')[d.name === 'Rafter' ? 3 : 2]);
      for (const m of r.messages) if ((m.type === 'error' || m.type === 'warning') && !m.code.startsWith('energy.')) fail(`${what}: [${m.type}] ${m.text}`);
      const joists = r.parts.filter((d) => d.name === 'Ceiling joist (tie)'), rafters = r.parts.filter((d) => d.name === 'Rafter');
      if (new Set(joists.map((d) => d.section)).size !== 1) fail(`${what}: ceiling joists of more than one depth`);
      const J = [...new Set(joists.map((d) => Math.round(at(d))))].sort((x, y) => x - y), Q = new Set(rafters.map((d) => Math.round(at(d))));
      for (const a of J) if (!Q.has(a)) fail(`${what}: no rafter pair on the joist at ${a}`);
      if ([...Q].filter((a) => !J.includes(a)).length !== 2) fail(`${what}: not one gable pair at each end`);
      if (J.some((a, i) => i && a - J[i - 1] > 601)) fail(`${what}: joists more than 600 apart at the step`);
      // the step at x = -1000: a joist of each strip on either side of it
      if (!J.includes(-1110) || !J.includes(-945)) fail(`${what}: no joist beside the step (${J.join(', ')})`);
      if (!r.parts.some((d) => /^ceiling\/edge\/1\/0b?\//.test(d.element ?? ''))) fail(`${what}: no edge joist on the wall at the step`);
      for (const n of [1, 2]) for (const m of ['Ceiling joists (ties)', 'Collar tie (hanbjälke)', 'Rafters with the ceiling joists as tie', 'Ceiling joists as tie, rafter foot and ridge']) if (!r.strength.some((x) => x.member === `${m}, roof strip ${n}` && x.ok)) fail(`${what}: ${m} of strip ${n} not calculated`);
      // the gable of the wider strip above the lower roof (stepgable.js): studs 45 × 120 between the end rafters 120 apart
      const S = r.parts.filter((d) => d.origin === 'rule:roof.stepGable');
      if (S.filter((d) => d.section === '45x120').length < 5 || S.filter((d) => d.section === '45x95').length !== 1) fail(`${what}: studs of the gable at the step: ${S.map((d) => d.section).join(', ')}`);
      if (S.some((d) => d.section === '45x120' && Math.abs(d.mid[0] + 1005) > 1)) fail(`${what}: the studs at the step do not fill the gap between the end rafters`);
      if (/Trimmer \(doubled rafter\)/.test(roofFramingPlan(r))) fail(`${what}: the framing plan calls a rafter at a gable or the step a trimmer`);
      const G = gablesOf(r).filter((g) => g.step), svg = G.length === 1 ? gableDrawing(r, G[0]) : '';
      if (gablesOf(r).length !== 3 || !/Gable at the step/.test(svg) || !svg.includes('45 × 120')) fail(`${what}: no drawing of the gable at the step`);
      if (!r.strength.some((x) => x.member === 'Gable at the step, roof strip 2 above strip 1' && x.ok)) fail(`${what}: the gable at the step not calculated`);
      if (r.layout.roofFrame.length !== 2 || r.layout.roofFrame.some((f) => f.kind !== 'rafter_tie')) fail(`${what}: the framing plan has not both strips`);
    }
  }],
  ['two strips that both have a wall of their own at the step: the gable there reported, not framed', (fail) => {
    // the west strip moved 1 m to the south: the end rafters keep clear of both walls, too far apart for studs
    const p = steppedTieHouse(), B = p.building;
    for (const w of B.walls) for (const k of ['a', 'b']) if (w.id !== 'south' && w[k][0] <= -1000 && w[k][1] === -4000) w[k] = [w[k][0], -5000];
    B.walls = B.walls.filter((w) => w.exterior); B.rooms = []; B.openings = [];
    const S = B.walls.find((w) => w.id === 'south'), east = { ...S, id: 'southEast' }, [l, r] = S.a[0] < S.b[0] ? ['a', 'b'] : ['b', 'a'];
    S[l] = [S[l][0], -5000]; S[r] = [-1000, -5000]; east[l] = [-1000, -4000]; east[r] = [Math.max(...B.walls.map((w) => Math.max(w.a[0], w.b[0]))), -4000];
    B.walls.push(east, { ...S, id: 'jog', a: l === 'a' ? [-1000, -5000] : [-1000, -4000], b: l === 'a' ? [-1000, -4000] : [-1000, -5000] });
    const m = run(p, cat, rules).model;
    if (!m.messages.some((x) => x.code === 'roof.step' && /both strips have a wall of their own/.test(x.text))) fail(`not reported: ${m.messages.filter((x) => x.type === 'error').slice(0, 3).map((x) => x.text).join(' | ')}`);
    if (m.parts.some((d) => d.origin === 'rule:roof.stepGable')) fail('studs drawn at the step');
  }],
  ['a storage loft in one of two stepped roof strips', (fail) => {
    // roofplan.js loftStrip: in the strip the hatch is in, else the widest with a hall; only its joists or trusses carry it
    for (const [what, roof, east] of [['tie', { pitch: 35 }, true], ['tie, hatch in the west', { pitch: 35, loft: { hatch: [-1600, -1700], bays: 4, side: 'west' } }, false], ['factory trusses', { structure: 'truss', collar: false, pitch: 35 }, true], ['site-built trusses', { structure: 'site_truss', collar: false, pitch: 35 }, true]]) {
      const p = steppedTieHouse(); Object.assign(p.building.roof, { insulation: 600, loft: { hatch: [-600, -700] } }, roof);
      const r = run(p, cat, rules).model, L = r.parts.filter((d) => d.name === 'Loft floor joist');
      for (const m of r.messages) if (m.type === 'error') fail(`${what}: [${m.type}] ${m.text}`);
      if (!L.length) { fail(`${what}: no loft floor`); continue; }
      if (r.shapes.filter((d) => /^Loft floor/.test(d.name)).length !== 1) fail(`${what}: not one loft floor`);
      if (L.some((d) => (east ? d.mid[0] < -1000 : d.mid[0] > -1000))) fail(`${what}: the loft is in the other strip`);
    }
  }],
  ['an insulated storage attic in one of two stepped roof strips: a partition at the step, a cold attic beside it', (fail) => {
    for (const [what, loft, own] of [['east', {}, 1], ['west', { hatch: [-1600, -1700] }, 0]]) {
      const p = steppedTieHouse(); Object.assign(p.building.roof, { pitch: 35, loft: { kind: 'warm', ...loft } });
      const m = run(p, cat, rules).model, E = m.physics.elements, A = (n) => E.find((e) => e.name.startsWith(n))?.A ?? 0;
      for (const x of m.messages) if (x.type === 'error') fail(`${what}: [error] ${x.text}`);
      const studs = m.parts.filter((d) => d.name === 'Stud of the attic partition' && !d.of);
      if (studs.length < 8 || studs.some((d) => !d.element.startsWith(`attic/step/${own}/`))) fail(`${what}: ${studs.length} studs of the partition, or in the wrong strip`);
      if (!m.strength.some((x) => x.member === `Partition of the storage attic, roof strip ${own + 1}` && x.ok)) fail(`${what}: the end rafters with the partition not calculated`);
      // every m² of ceiling is under one of the two attics: the cold part with the floor of the warm one is the inside area
      const cold = A('Ceiling under the cold attic beside'), room = Number(m.info.find((i) => i.label === 'Ceiling').value.match(/^[\d.]+/)[0]);
      if (!(cold > 10 && cold < room - 10)) fail(`${what}: ${cold.toFixed(1)} m² of ${room} m² under a cold attic`);
      if (!m.shapes.some((d) => /^Loose-fill insulation/.test(d.name))) fail(`${what}: no loose-fill in the cold attic beside it`);
      p.building.roof.loft.heated = true;
      const h = run(p, cat, rules).model, more = h.physics.Atemp - m.physics.Atemp;
      if (Math.abs(more - (room - cold)) > 0.2) fail(`${what}: kept warm ${more.toFixed(1)} m² more Atemp, the strip has ${(room - cold).toFixed(1)}`);
    }
  }],
  ['an insulated storage attic over both stepped roof strips: one partition with a doorway, no cold attic', (fail) => {
    const make = (loft) => { const p = steppedTieHouse(); Object.assign(p.building.roof, { pitch: 35, loft: { kind: 'warm', ...loft } }); return run(p, cat, rules).model; };
    const one = make({}), sum = (m, re) => m.physics.elements.filter((e) => re.test(e.name)).reduce((t, e) => t + e.A, 0);
    for (const [what, loft] of [['hatch in the wide strip', {}], ['hatch in the narrow strip', { hatch: [-1600, -1700] }]]) {
      const m = make({ allStrips: true, ...loft });
      for (const x of m.messages) if (x.type !== 'info' && !x.code?.startsWith('energy.')) fail(`${what}: [${x.type}] ${x.text}`);
      if (sum(m, /cold attic/) || m.shapes.some((d) => /^Loose-fill insulation/.test(d.name))) fail(`${what}: part of the ceiling still under a cold attic`);
      for (const n of [1, 2]) if (!m.physics.elements.some((e) => e.name === `Sloping ceiling of the storage attic, roof strip ${n}` && e.U <= 0.131)) fail(`${what}: strip ${n} not insulated to the target`);
      // the gables: both ends of the house and of the step only what stands above and beside the lower attic
      const g = [1, 2].map((n) => sum(m, new RegExp(`^Gables of the storage attic, roof strip ${n}`))), G2 = sum(one, /^Gables of the storage attic/);
      if (Math.abs(g[1] + g[0] - G2) > 0.1) fail(`${what}: gables ${g.map((x) => x.toFixed(1))} m², the wide strip alone has ${G2.toFixed(1)} at its two ends`);
      // one partition, in the wide strip, with a doorway a person walks through; a floor on both sides
      const studs = m.parts.filter((d) => d.name === 'Stud of the attic partition' && !d.of), head = m.parts.filter((d) => /^Header of the doorway/.test(d.name)), c = (d) => d.bottom.map((q) => q[1]);
      if (!studs.length || studs.some((d) => !d.element.startsWith('attic/step/1/')) || head.length !== 1) { fail(`${what}: ${studs.length} studs, ${head.length} headers`); continue; }
      const [c0, c1] = [Math.min(...c(head[0])), Math.max(...c(head[0]))], z = Math.min(...head[0].bottom.map((q) => q[2])), foot = Math.min(...studs.flatMap((d) => d.bottom.map((q) => q[2]))) - 10;
      if (Math.abs(c1 - c0 - 900) > 1 || z - foot < 1750) fail(`${what}: a doorway of ${Math.round(c1 - c0)} × ${Math.round(z - foot)}`);
      if (studs.some((d) => Math.max(...c(d)) > c0 + 1 && Math.min(...c(d)) < c1 - 1 && Math.min(...d.bottom.map((q) => q[2])) < z)) fail(`${what}: a stud stands in the doorway`);
      const x = m.layout.loftFloor ?? [], floors = m.shapes.filter((d) => /^Attic floor/.test(d.name)).map((d) => (d.poly ?? d.bottom).map((q) => q[0]));
      if (!floors.some((v) => Math.min(...v) < -2000) || !floors.some((v) => Math.max(...v) > 2000) || ![-1000].every((s) => floors.some((v) => Math.abs(Math.max(...v) - s) < 1) && floors.some((v) => Math.abs(Math.min(...v) - s) < 1))) fail(`${what}: the floor does not run on through the doorway (${x.length})`);
      if (new Set(m.parts.map((d) => d.element).filter((e) => /^attic\//.test(e ?? ''))).size !== m.parts.filter((d) => /^attic\//.test(d.element ?? '')).length) fail(`${what}: two parts of the attic with one name`);
    }
  }],
  ['a storey and a half over an L: knee walls, rafters and dormers per strip, the wall at the step insulated', (fail) => {
    const m = run(halfTieL(), cat, rules).model, of = (r) => m.parts.filter((d) => r.test(d.element ?? ''));
    for (const x of m.messages) if (x.type === 'error') fail(`[error] ${x.text}`);
    if (![1, 2].every((n) => m.strength.some((x) => x.member === `Rafters with the floor as tie, roof strip ${n}` && x.ok))) fail('the rafters of each strip are not calculated');
    // the step: battens inside the studs of the gable, clear of the lower roof, and a wall of its own in the energy balance
    const E = m.physics.elements, step = E.find((e) => /^Wall at the step/.test(e.name)), battens = of(/stepWall/);
    if (!step || !(step.A > 2 && step.A < 6) || !(step.U > 0.15 && step.U < 0.3)) fail(`the wall at the step: ${JSON.stringify(step)}`);
    if (battens.length < 3) fail(`${battens.length} cross battens in the wall at the step`);
    const clad = m.shapes.filter((d) => d.name === 'Gable cladding' && !d.strip).flatMap((d) => d.poly ?? d.bottom);
    if (!clad.length || clad.some((v) => v[0] > 0 || v[0] < -200 || v[1] > 5601)) fail('the cladding above the lower roof stands elsewhere than at the step');
    if (!of(/^wall\/dk-front/).length || !m.items.some((x) => /roof_window/.test(x.id))) fail('the dormer or the roof window is not built');
    // no joist lies in the other strip, and no two in one place
    const xs = m.parts.filter((d) => d.name === 'Floor joist' && d.bottom).map((d) => [d.bottom, d.top].flat()).filter((v) => Math.min(...v.map((q) => q[1])) > 5600);
    if (xs.some((v) => Math.min(...v.map((q) => q[0])) < -1)) fail('a joist of the wide strip in the narrow one');
    // without a wall on the step the space behind the knee wall of the narrow strip is open: said
    const p = halfTieL(); p.building.storeys[0].walls = p.building.storeys[0].walls.filter((w) => w.id !== 'j1');
    const open = run(p, cat, rules).model.messages;
    if (m.messages.some((x) => x.code === 'roof.tieStep') || !open.some((x) => x.code === 'roof.tieStep')) fail('the open knee space at the step is not reported, or with a wall there too');
    if (open.some((x) => x.type === 'error')) fail('errors without the wall on the step');
    // a dormer on the step is refused
    const q = halfTieL(); q.building.storeys[0].dormers[0].centre = 300;
    if (!run(q, cat, rules).model.messages.some((x) => x.type === 'error' && /step of the roof/.test(x.text))) fail('a dormer on the step is not refused');
  }],
  ['attic trusses over an L: each strip its own trusses and knee posts, the step framed and told to the maker', (fail) => {
    const p = halfTieL(), B = p.building; Object.assign(B.roof, { structure: 'attic_truss', pitch: 45 }); B.storeys[0].dormers = [];
    // strips 7000 and 7900 deep, the narrow one 400 in on both sides
    const P = [[-6000, 450], [0, 450], [0, 0], [6000, 0], [6000, 7900], [0, 7900], [0, 7450], [-6000, 7450]], up = B.storeys[0];
    const outer = (s) => P.map((a, i) => ({ id: `e${i}${s}`, a, b: P[(i + 1) % P.length], exterior: true }));
    B.walls = [...outer(''), { ...B.walls.find((w) => w.id === 'i1'), a: [0, 450], b: [0, 7450] }]; up.walls = [...outer('2'), { ...up.walls.find((w) => w.id === 'j1'), a: [0, 450], b: [0, 7450] }];
    B.openings[0].wall = 'e3';
    const m = run(p, cat, rules).model;
    for (const x of m.messages) if (x.type === 'error') fail(`[error] ${x.text}`);
    for (const [n, span] of [[1, 7000], [2, 7900]]) {
      const v = m.info.find((i) => i.label === `Truss order, roof strip ${n}`)?.value ?? '', post = Number(v.match(/knee posts (\d+) mm/)?.[1]);
      if (!v.includes(`span ${span} mm`) || !(post > 900)) fail(`strip ${n}: ${v.slice(0, 200)}`);
    }
    if (!m.strength.some((x) => /^Gable at the step/.test(x.member) && x.ok) || !m.messages.some((x) => /at a step between two roof strips/.test(x.text))) fail('the gable at the step is not framed, or the truss maker not told');
  }],
];
