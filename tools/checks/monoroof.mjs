// The mono-pitch roof (pulpettak, generate/house/monoroof.js).
import { cat, rules, project, run, snowCases, monoRafterHouse } from './shared.mjs';
import { detailDrawings } from '../../app/js/output/details.js';

/** The true area of a flat 3D polygon: half the length of the summed cross products. */
function polyArea(P) {
  const s = [0, 0, 0];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; s[0] += p[1] * q[2] - p[2] * q[1]; s[1] += p[2] * q[0] - p[0] * q[2]; s[2] += p[0] * q[1] - p[1] * q[0]; });
  return Math.hypot(...s) / 2;
}

export const checks = [
  ['mono-pitch roof', (fail) => {
    // over the reference house, high at either side: no errors or warnings from light to heavy snow; one roof plane as
    // large as the plan over the overhangs / cos; no ridge caps but a top flashing; one gutter, at the low eaves; every
    // top chord at or below the roof boarding; the high side clad up to the roof
    const make = (high) => (f = (p) => p) => { const p = project.referenceHouse(); p.building.roof = { ...p.building.roof, shape: 'mono', high, pitch: 14 }; p.building.sheathing = 'osb'; f(p); return p; };
    for (const high of ['c1', 'c0']) {
      for (const [sk, p] of snowCases(make(high), [1.0, 3.5], [4.5])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`mono-pitch roof (${high}) at sk ${sk}: [${m.type}] ${m.text}`);
      const p = make(high)(), m = run(p, cat, rules).model, R = p.building.roof, ca = Math.cos((R.pitch * Math.PI) / 180), tan = Math.tan((R.pitch * Math.PI) / 180);
      const [x0, y0, x1, y1] = m.layout.roofOutline, plan = ((x1 - x0) * (y1 - y0)) / 1e6;
      const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((a, d) => a + polyArea(d.bottom), 0) / 1e6;
      if (Math.abs(area - plan / ca) > 0.2) fail(`mono-pitch roof (${high}): ${area.toFixed(1)} m² of covering, ${(plan / ca).toFixed(1)} expected`);
      const ids = m.items.map((x) => x.id).join(' ');
      if (/ridge_(cap|tile)/.test(ids)) fail(`mono-pitch roof (${high}): ridge caps counted`);
      const top = m.quantities.get('mono_top_flashing')?.amount ?? 0;
      if (Math.abs(top - (x1 - x0) / 1000) > 0.1) fail(`mono-pitch roof (${high}): ${top.toFixed(1)} m of top flashing, ${((x1 - x0) / 1000).toFixed(1)} expected`);
      const runs = m.layout.drainage?.runs ?? [], k = high === 'c1' ? 1 : -1;
      if (runs.length !== 1 || runs[0].sd !== -k) fail(`mono-pitch roof (${high}): ${runs.length} gutter runs, at ${runs.map((r) => r.sd)}; one at the low eaves expected`);
      // the low eaves along y0 (high c1) or y1; every top chord under the plane of the boarding
      const eaves = Math.min(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.bottom.map((q) => q[2])));
      for (const d of m.shapes.filter((x) => x.role === 'trussTopChord')) for (const q of [...d.bottom, ...d.top]) {
        const top = eaves + (k > 0 ? q[1] - y0 : y1 - q[1]) * tan;
        if (q[2] > top + 30 * tan) { fail(`mono-pitch roof (${high}): top chord ${Math.round(q[2] - top)} mm through the roof`); break; }
      }
      if (!m.shapes.some((d) => /high side/.test(d.name) && d.role === 'cladding') || !m.parts.some((d) => d.name === 'Mono high-side stud')) fail(`mono-pitch roof (${high}): the high side is not framed and clad`);
    }
    for (const [name, f, want] of [
      ['rafter pairs', (p) => { p.building.roof.structure = 'rafter_tie'; }, /factory mono trusses .* or on rafters/],
      ['loft', (p) => { p.building.roof.loft = { hatch: [0, 0] }; }, /storage loft/],
      ['raised heel', (p) => { p.building.roof.heel = 200; }, /raised heel/],
      ['interior support', (p) => { p.building.roof.trussSupport = 'interior'; }, /interior support/],
    ]) {
      const p = make('c1')(f), m = run(p, cat, rules).model;   // an upper storey is no longer refused: 'mono-pitch roof over two storeys'
      if (m.exception || !m.messages.some((x) => x.type === 'error' && x.code === 'roof.mono' && want.test(x.text))) fail(`mono-pitch roof, ${name}: not refused with its reason`);
    }
  }],
  ['mono-pitch roof on rafters', (fail) => {
    // monorafters.js on the reference house (planned for it: tools/lib.mjs monoRafterHouse), high at either side, 14°
    // and 22°, light and medium snow: no error or warning (the energy warning of a sloping ceiling aside, as for
    // purlins); rafters within the stock, purlins with posts, the knee wall on the high wall with the rafters on its
    // plate, the sloping ceiling insulated, the knee wall in the heated envelope
    for (const high of ['c1', 'c0']) for (const pitch of [14, 22]) {
      const label = `mono on rafters (${high}, ${pitch}°)`;
      for (const [sk, p] of snowCases(() => monoRafterHouse({ high, pitch }), [1.0, 2.0], [])) {
        for (const x of run(p, cat, rules).model.messages) if (x.type === 'error' || (x.type === 'warning' && !x.code.startsWith('energy.'))) fail(`${label} at ${sk}: [${x.type}] ${x.text}`);
      }
      const m = run(monoRafterHouse({ high, pitch }), cat, rules).model, k = high === 'c1' ? 1 : -1;
      const rafters = m.parts.filter((d) => d.role === 'rafter'), studs = m.parts.filter((d) => /^Knee wall: (end )?stud$/.test(d.name));
      if (!rafters.length || studs.length < 10 || !m.parts.some((d) => d.name === 'Purlin') || !m.parts.some((d) => d.name === 'Purlin post')) { fail(`${label}: rafters ${rafters.length}, knee studs ${studs.length}, purlins or posts missing`); continue; }
      for (const d of rafters.filter((x) => !x.of)) if (d.length > cat.maxLengthOf('structural', d.section)) fail(`${label}: a rafter of ${Math.round(d.length)} mm, longer than the stock`);
      // the inner top edge of the knee wall plate (x across the slope, the ridge along y) under every rafter
      const plates = m.parts.filter((d) => d.name === 'Knee wall: top plate'), pts = (d) => [...d.bottom, ...d.top];
      const zK = Math.max(...plates.flatMap((d) => pts(d).map((q) => q[2]))), xs = plates.flatMap((d) => pts(d).map((q) => q[0])), xIn = k > 0 ? Math.min(...xs) : Math.max(...xs);
      const under = (d, x) => { const P = d.bottom, z = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if ((p[0] - x) * (q[0] - x) <= 0 && p[0] !== q[0]) z.push(p[2] + ((q[2] - p[2]) * (x - p[0])) / (q[0] - p[0])); }); return z.length ? Math.min(...z) : null; };
      const atKnee = rafters.map((d) => under(d, xIn)).filter((z) => z != null);
      if (atKnee.length < 10 || atKnee.some((z) => Math.abs(z - zK) > 2)) fail(`${label}: the rafters do not meet the inner top edge of the knee wall plate (${zK.toFixed(0)}): ${[...new Set(atKnee.map(Math.round))].slice(0, 4).join(', ')}`);
      if (!m.layout.roofFrame?.[0]?.knee?.section || !m.layout.roofFrame[0].purlins?.length) fail(`${label}: knee wall or purlins not on the framing plan`);
      if (!m.shapes.some((d) => /^Cladding of the knee wall/.test(d.name)) || !m.shapes.some((d) => /^Insulation \d+ between the rafters/.test(d.name))) fail(`${label}: knee wall not clad or slope not insulated`);
      const gables = m.physics.elements.filter((e) => / above the wall plate$/.test(e.name)).reduce((x, e) => x + e.A, 0), D = 12, tan = Math.tan((pitch * Math.PI) / 180);
      if (gables < D * D * tan + 10 * (D - 0.2) * tan * 0.9) fail(`${label}: ${gables.toFixed(1)} m² of heated wall above the wall plate – the knee wall is not in the envelope`);
      const runs = m.layout.drainage?.runs ?? [];
      if (runs.length !== 1) fail(`${label}: ${runs.length} gutter runs, one at the low eaves expected`);
    }
    // a lean-to roof on rafters (leanrafters.js): the rafters to a ledger on the existing wall, to a beam on posts or to
    // a wall of its own beside it; no error or warning, nothing loose, every rafter screwed down at the high end
    for (const leanSupport of ['ledger', 'posts', 'wall']) {
      const q = project.leanTo(); Object.assign(q.building.roof, { structure: 'ridge_beam', leanSupport });
      const m = run(q, cat, rules).model, label = `lean-to roof on rafters (${leanSupport})`;
      for (const x of m.messages) if (x.type === 'error' || (x.type === 'warning' && !x.code.startsWith('energy.'))) fail(`${label}: [${x.type}] ${x.text}`);
      const support = { ledger: 'Ledger on the existing wall (bärregel)', posts: 'Lean-to beam (limträ)', wall: 'Lean-to wall: top plate' }[leanSupport];
      if (!m.parts.some((d) => d.role === 'rafter') || !m.parts.some((d) => d.name === support) || m.parts.some((d) => /^Knee wall/.test(d.name))) fail(`${label}: no rafters, no ${support}, or a knee wall`);
      if (m.fixings.filter((f) => /^rafter – (seat on the|ledger)/.test(f.label)).length < m.parts.filter((d) => d.role === 'rafter').length - 2) fail(`${label}: rafters not screwed down at the high end`);
    }
    // an extension with a gable roof against the existing house on rafters: the ridge beam's end there on a free post
    const ex = project.extension(); ex.building.roof.structure = 'ridge_beam';
    const me = run(ex, cat, rules).model;
    for (const x of me.messages) if (x.type === 'error') fail(`extension on rafters: [error] ${x.text}`);
    if (!me.messages.some((x) => x.code === 'roof.freePost' && /against the existing building/.test(x.text)) || !me.parts.some((d) => d.name === 'Ridge post')) fail('extension on rafters: no free-standing post under the end of the ridge beam at the existing wall');
    // the number of purlins is the user's: two set, two built (the rafters then fail – said, not changed)
    const two = run(monoRafterHouse({ purlins: 2 }), cat, rules).model;
    if (two.layout.roofFrame[0].purlins?.length !== 2 || !two.messages.some((x) => x.type === 'error' && /Rafters, roof strip 1/.test(x.text))) fail('mono on rafters: the purlins set by the user are not kept, or the failing rafters not said');
  }],
  ['mono-pitch roof on rafters, steep and low', (fail) => {
    // steep (27°, 30° on the 12 m house): the knee wall and gable studs past the stock are spliced (two pieces and a lap),
    // no material error, the laps checked and passing
    for (const pitch of [27, 30]) {
      const m = run(monoRafterHouse({ pitch }), cat, rules).model, label = `mono on rafters ${pitch}°`;
      for (const x of m.messages) if (/^(material\.|check\.)/.test(x.code)) fail(`${label}: [${x.type}] ${x.text}`);
      if (!m.parts.some((d) => d.name === 'Knee wall: stud lap (skarvlask)') || !m.parts.some((d) => d.name === 'Gable stud lap (skarvlask)')) fail(`${label}: no spliced knee wall or gable studs`);
      for (const n of ['Studs of the knee wall', 'Gable studs past the stock length']) {
        const r = m.strength.filter((x) => x.member.startsWith(n));
        if (!r.length || r.some((x) => !x.ok) || !r.some((x) => x.checks.some((c) => /lap of a spliced stud/.test(c.check)))) fail(`${label}: ${n} – not checked with the lap, or failing`);
      }
    }
    // low: 8° on sheet metal – the lowest purlin moved up the slope until a section passes; 6° – no room for that: two
    // free-standing posts under it; over a crawl space (no free posts) an error that names the way out (the section
    // that would pass, a pitch, fewer purlins or a wall across)
    const low = run(monoRafterHouse({ pitch: 8, covering: 'sheet_metal' }), cat, rules).model;
    for (const x of low.messages) if (x.type === 'error') fail(`mono on rafters 8°: [error] ${x.text}`);
    // (a post beside wall i1 is another matter: its 45 × 70 studs, C14, cannot carry post A2)
    if (!low.messages.some((x) => x.code === 'roof.purlinLift') || low.messages.some((x) => x.code === 'roof.freePost' && !/cannot carry the post/.test(x.text))) fail('mono on rafters 8°: the low purlin not moved up the slope (or free posts before that)');
    const free = run(monoRafterHouse({ pitch: 6, covering: 'sheet_metal' }), cat, rules).model;
    for (const x of free.messages) if (x.type === 'error') fail(`mono on rafters 6°: [error] ${x.text}`);
    if (!free.messages.some((x) => x.code === 'roof.freePost') || !free.parts.some((d) => d.name === 'Purlin post' && Math.min(...[...d.bottom, ...d.top].map((q) => q[2])) < 1)) fail('mono on rafters 6°: no free-standing purlin post on the slab');
    const crawl = monoRafterHouse({ pitch: 6, covering: 'sheet_metal' }); crawl.building.foundation = { ...crawl.building.foundation, kind: 'crawl' };
    const six = run(crawl, cat, rules).model;
    if (!six.messages.some((x) => x.type === 'error' && /^Strength: Purlin A/.test(x.text) && /would pass but needs .* a pitch of about \d+°, fewer purlins .* or a wall across under it/.test(x.text))) fail('mono on rafters 6° over a crawl space: the low purlin fails without its way out');
  }],
  ['mono-pitch roof on rafters, knee wall', (fail) => {
    // the top plate of the high wall under the wind sideways: checked; at 22° a wind beam, screwed and bracketed, no
    // overlap; the knee wall studs over the studs of the wall below; the knee wall detail on the D sheets
    for (const pitch of [14, 22]) {
      const m = run(monoRafterHouse({ pitch }), cat, rules).model, label = `mono on rafters ${pitch}°`;
      const r = m.strength.find((x) => /^Top plate of wall .* under the knee wall/.test(x.member));
      if (!r?.ok) fail(`${label}: the top plate under the knee wall is not checked against the wind, or fails`);
      const beams = m.parts.filter((d) => d.name === 'Wind beam (vindbalk)');
      if (pitch === 22 && (!beams.length || !m.fixings.some((f) => /wind beam – top plates/.test(f.label)))) fail(`${label}: no wind beam`);
      const knee = m.parts.filter((d) => /^Knee wall: (end )?stud$/.test(d.name)), K = m.layout.roofFrame[0].knee, ax = Math.abs(K.line[0][0] - K.line[1][0]) < 1 ? 1 : 0;
      // under each: a stud of the wall (a king and its jack count as one), or a header
      const span = (d) => [Math.min(...[...d.bottom, ...d.top].map((q) => q[ax])), Math.max(...[...d.bottom, ...d.top].map((q) => q[ax]))];
      const wall = m.parts.filter((d) => d.element?.startsWith(`wall/${K.wall}/`) && (/stud/i.test(d.name) || /header/i.test(d.name)) && Math.max(...[...d.bottom, ...d.top].map((q) => q[2])) > 2300).map(span);
      const off = knee.filter((d) => !wall.some(([a, b]) => d.mid[ax] > a - 70 && d.mid[ax] < b + 70)).length;
      if (off > 2) fail(`${label}: ${off} knee wall studs not over a stud of the wall below`);
      if (!m.strength.some((x) => /^Top plate of the knee wall/.test(x.member) && x.ok)) fail(`${label}: the knee wall plate under the rafters is not checked`);
    }
    const D = detailDrawings(run(monoRafterHouse({}), cat, rules).model).find((x) => x.id === 'knee');
    if (!D || !/vapour barrier of the wall lapped/.test(D.svg) || !/sloping ceiling and taped/.test(D.svg)) fail('mono on rafters: no knee wall detail with the vapour barrier joints');
  }],
  ['mono-pitch roof on rafters over two storeys', (fail) => {
    // the two-storey template: the roof is built (rafters, knee wall, no overlap or loose part); its ground storey has no
    // wall under the upper partitions north of i1, so the purlin posts there go on down as free-standing posts on the
    // slab (freeposts.js): squash blocks in the floor, a post with a post base, a pad, no purlin error
    for (const pitch of [14, 22]) {
      const p = project.twoStorey(); p.building.roof = { ...p.building.roof, shape: 'mono', structure: 'ridge_beam', pitch };
      const m = run(p, cat, rules).model;
      for (const x of m.messages) if (x.code.startsWith('check.')) fail(`mono on rafters over two storeys (${pitch}°): [${x.type}] ${x.text}`);
      if (!m.parts.some((d) => d.role === 'rafter') || !m.parts.some((d) => d.name === 'Knee wall: stud')) fail(`mono on rafters over two storeys (${pitch}°): no rafters or knee wall`);
      for (const x of m.messages) if (x.type === 'error' && /^Strength: (Purlin|Post|Slab)/.test(x.text)) fail(`mono on rafters over two storeys (${pitch}°): ${x.text}`);
      const free = m.parts.filter((d) => d.name === 'Post (free-standing)');
      if (!free.length || !m.messages.some((x) => x.code === 'storey.freePost') || !m.shapes.some((d) => d.hardware?.id === 'pier_bracket') || (m.layout.slab?.pads ?? []).filter((x) => !x.wall).length < free.length) fail(`mono on rafters over two storeys (${pitch}°): no free-standing post down to the slab with its post base and pad`);
    }
  }],
  ['mono-pitch roof below 14°', (fail) => {
    // sheet metal at 8° on mono trusses: no errors or warnings; tiles at 8° refused by the covering
    for (const [sk, p] of snowCases(() => { const p = project.monoHouse(); p.building.roof.pitch = 8; return p; }, [1.0], [4.5])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`mono 8° at ${sk}: [${m.type}] ${m.text}`);
    const p = project.monoHouse(); p.building.roof.pitch = 8; p.building.roof.covering = 'concrete_tiles';
    if (!run(p, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.pitch')) fail('mono 8° with tiles: not refused');
    const q = project.monoHouse(); q.building.roof.pitch = 4;
    if (!run(q, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.pitch')) fail('mono 4°: not refused');
  }],
  ['mono-pitch roof over two storeys', (fail) => {
    // the mono trusses stand on the walls of the upper storey, no error or warning from light to heavy snow; wind 23: at 24
    // the wind on the high wall pulls 101 % of two hold-downs per end out of a pier of 1015 mm, and that is an error
    for (const [sk, p] of snowCases(() => { const q = project.twoStorey(); q.building.roof = { ...q.building.roof, shape: 'mono', pitch: 14 }; q.site.windSpeed = 23; return q; }, [1.0, 2.5], [3.5])) {
      const m = run(p, cat, rules).model;
      for (const x of m.messages) if (x.type !== 'info') fail(`mono over two storeys at ${sk}: [${x.type}] ${x.text}`);
      const top = Math.max(...m.parts.filter((d) => /^Top plate|top plate/i.test(d.name)).flatMap((d) => (d.faces ?? []).flat().map((q) => q[2])).filter(Number.isFinite));
      const chords = m.shapes.filter((d) => d.name === 'Truss bottom chord');
      if (!chords.length || !m.items.some((x) => /^roof_truss/.test(x.id))) fail(`mono over two storeys at ${sk}: no mono trusses`);
      if (Number.isFinite(top) && top < 4000) fail(`mono over two storeys at ${sk}: the walls end at ${Math.round(top)} mm – not over the upper storey`);
    }
  }],
  ['lean-to roof on a stud wall of its own', (fail) => {
    // roof.leanSupport: wall – a stud wall beside the existing wall, no ledger and no screw into the existing wall, no error or
    // warning from light to heavy snow; the door of the existing wall gets an opening with a header; over a crawl space an error
    for (const [sk, p] of snowCases(() => { const q = project.leanTo(); q.building.roof.leanSupport = 'wall'; return q; }, [1.0, 2.5], [3.5])) {
      const m = run(p, cat, rules).model;
      for (const x of m.messages) if (x.type !== 'info') fail(`lean-to on a wall at ${sk}: [${x.type}] ${x.text}`);
      if (m.parts.some((d) => /Ledger/.test(d.name)) || m.fixings.some((f) => f.existing)) fail(`lean-to on a wall at ${sk}: still fixed to the existing wall`);
      if (m.parts.filter((d) => /^Lean-to wall: (end |king )?stud$/.test(d.name)).length < 4) fail(`lean-to on a wall at ${sk}: studs missing`);
      if (!m.parts.some((d) => /^Lean-to wall: header over d2/.test(d.name)) || m.parts.filter((d) => d.name === 'Lean-to wall: jack stud').length !== 2) fail(`lean-to on a wall at ${sk}: no opening for the door d2 of the existing wall`);
    }
    const c = project.leanTo(); c.building.roof.leanSupport = 'wall'; c.building.foundation = { ...(c.building.foundation ?? {}), kind: 'crawl' };
    if (!run(c, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.lean')) fail('lean-to on a wall over a crawl space: no error');
  }],
  ['lean-to roof on a beam on its own posts', (fail) => {
    // roof.leanSupport: posts – a glulam beam on posts beside the existing wall, no ledger and no screw into the existing
    // wall, no error or warning from light to heavy snow; the posts on post bases; over a crawl space an error
    for (const [sk, p] of snowCases(() => { const q = project.leanTo(); q.building.roof.leanSupport = 'posts'; return q; }, [1.0, 2.5], [3.5])) {
      const m = run(p, cat, rules).model;
      for (const x of m.messages) if (x.type !== 'info') fail(`lean-to on posts at ${sk}: [${x.type}] ${x.text}`);
      if (m.parts.some((d) => /Ledger/.test(d.name)) || m.fixings.some((f) => f.existing)) fail(`lean-to on posts at ${sk}: still fixed to the existing wall`);
      const posts = m.parts.filter((d) => d.name === 'Lean-to post').length;
      if (!m.parts.some((d) => /Lean-to beam/.test(d.name)) || posts < 2) fail(`lean-to on posts at ${sk}: beam or posts missing (${posts} posts)`);
      if ((m.items.find((x) => x.id === 'pier_bracket')?.count ?? 0) < posts) fail(`lean-to on posts at ${sk}: not every post on a post base`);
    }
    // a post in front of a door of the existing wall: a warning, the post is not moved
    const d = project.leanTo(); d.building.roof.leanSupport = 'posts'; d.building.openings.find((x) => x.id === 'd2').centre = -1600;
    if (!run(d, cat, rules).model.messages.some((x) => x.type === 'warning' && /in front of opening d2/.test(x.text))) fail('lean-to on posts: a post in front of a door of the existing wall is not said');
    const c = project.leanTo(); c.building.roof.leanSupport = 'posts'; c.building.foundation = { ...(c.building.foundation ?? {}), kind: 'crawl' };
    if (!run(c, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.lean')) fail('lean-to on posts over a crawl space: no error');
  }],
  ['lean-to roof', (fail) => {
    // the extension with a lean-to roof from light to heavy snow: no errors or warnings; high at the existing wall without
    // an overhang there, an abutment flashing instead of the top flashing; the ledger screwed into the existing wall; a
    // low eaves set to the existing wall is refused
    for (const [sk, p] of snowCases(() => project.leanTo(), [1.0, 3.5], [4.5])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`lean-to roof at ${sk}: [${m.type}] ${m.text}`);
    const p = project.leanTo(), m = run(p, cat, rules).model, Y = 1600;
    const top = Math.max(...m.shapes.filter((d) => d.role === 'roofCovering').flatMap((d) => d.bottom.map((q) => q[1])));
    if (top > Y + 1) fail(`lean-to roof: the covering reaches ${Math.round(top - Y)} mm into the existing wall`);
    if (!m.quantities.get('abutment_flashing') || m.quantities.get('mono_top_flashing')) fail('lean-to roof: no abutment flashing, or a top flashing');
    if (!m.parts.some((d) => d.element?.includes('/lean/ledger')) || !m.fixings?.some?.((f) => f.existing)) fail('lean-to roof: no ledger screwed into the existing wall');
    if (!m.quantities.get('gable_vent')) fail('lean-to roof: no outlet for the cold attic');
    const q = project.leanTo(); q.building.roof.high = 'c0';
    if (!run(q, cat, rules).model.messages.some((x) => x.type === 'error' && x.code === 'roof.mono' && /low eaves/.test(x.text))) fail('lean-to roof: the low eaves against the existing wall is not refused');
  }],
  ['mono-pitch roof over an L', (fail) => {
    // the reference house with a deeper east half: the low eaves in line (one plane) and the high sides in line (a step)
    const make = (high, structure) => {
      const p = project.lGableHouse(), B = p.building; delete B.roof.lRoof; B.sheathing = 'osb';
      Object.assign(B.roof, { shape: 'mono', pitch: 14, high, covering: 'sheet_metal', structure: structure ?? 'trusses' });
      return p;
    };
    for (const [high, planes] of [['c1', 1], ['c0', 2]]) {
      const m = run(make(high), cat, rules).model, cov = m.shapes.filter((d) => d.role === 'roofCovering');
      if (m.exception) { fail(`mono L, ${high}: ${m.exception}`); continue; }
      for (const x of m.messages) if (x.type === 'error') fail(`mono L, ${high}: ${x.text}`);
      // the height of each plane at one place across: equal where the low eaves are in line
      const at = cov.map((d) => { const [p, , q] = d.bottom, k = (q[2] - p[2]) / (q[1] - p[1]); return Math.round(p[2] - k * p[1]); });
      if (cov.length !== 2 || (Math.abs(at[0] - at[1]) < 2 ? 1 : 2) !== planes) fail(`mono L, ${high}: ${cov.length} roof parts, offset ${at}`);
      if (m.messages.some((x) => x.code === 'roof.drift') !== (planes === 2)) fail(`mono L, ${high}: snow drift ${planes === 2 ? 'missing at the step' : 'without a step'}`);
      const spans = new Set(m.items.filter((x) => /^(roof|gable)_truss:/.test(x.id)).map((x) => x.id.match(/span (\d+)/)?.[1] ?? x.id));
      if (spans.size < 2) fail(`mono L, ${high}: one truss for two depths`);
    }
    // on rafters: 6 m deep beside 9 m, every strip its own purlins; where the high sides are in line one wind beam along that
    // wall, not one per strip over each other; posts of two purlins over one place of the wall between them share their studs
    const P = [[-6000, 0], [6000, 0], [6000, 9000], [0, 9000], [0, 6000], [-6000, 6000]];
    for (const [high, pitch] of [['c1', 14], ['c0', 14], ['c0', 8], ['c1', 20]]) {
      const p = make(high, 'ridge_beam'), B = p.building; B.roof.pitch = pitch; B.rooms = [];
      p.site = { ...p.site, windSpeed: 21 };                                    // i1 ends free under the slope and does not brace (walltops.js freeTops) if (pitch === 20) p.site.windSpeed = 20;   // 9 m deep, one wall inside: at 24 m/s its ceiling is too weak a plate
      B.walls = [...P.map((a, i) => ({ id: `e${i}`, a, b: P[(i + 1) % 6], exterior: true })), { id: 'i1', a: [0, 0], b: [0, 6000], exterior: false, buildUp: 'interior_95' }];
      B.openings = [{ id: 'd', wall: 'e0', kind: 'door', centre: 1500, width: 1000, height: 2100 }];
      const m = run(p, cat, rules).model;
      if (m.exception) { fail(`mono L on rafters, ${high} ${pitch}°: ${m.exception}`); continue; }
      // at 20° the ceiling plate and the end rafters at the step are too heavily loaded: that has to be said, and nothing else
      const said = (x) => pitch === 20 && /^Strength: (Ceiling as a stiff plate|Gable at the step)/.test(x.text);
      for (const x of m.messages) if (x.type === 'error' && !said(x)) fail(`mono L on rafters, ${high} ${pitch}°: ${x.text}`);
      if (!m.parts.some((d) => d.role === 'gableStud' && d.element?.startsWith('roof/1/step/'))) fail(`mono L on rafters, ${high} ${pitch}°: no studs in the gable above the lower strip`);
      if (m.strength.filter((x) => /^Rafters, roof strip/.test(x.member)).length !== 2) fail(`mono L on rafters, ${high} ${pitch}°: not every strip its rafters`);
    }
  }],
];
