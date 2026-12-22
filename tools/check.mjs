// npm run check: the default project and N generated projects with random settings.
//  - default: no error and no warning (the default must be right without adjustments)
//  - every project: no exception, no technical error (check.*, material.*, generate.*); errors that reject a
//    setting (opening.*, roof.pitch) are allowed in the sweep, warnings too
//  - a project survives save → load unchanged and gives the same model twice (deterministic)
// Then the layers (tools/layers.mjs).
import { execFileSync } from 'node:child_process';
import { cat, rules, project, run, rng, ROOT, purlinHouse } from './lib.mjs';
import { calcReport } from '../app/js/output/report.js';
import { addStorey } from '../app/js/core/planedit.js';

const N = Number(process.argv[2] ?? 300);
const TECH = /^(check\.|material\.|generate\.)/;
const fails = [];
const sig = (r) => r.model.parts.map((d) => `${d.name}|${Math.round(d.length)}|${d.mid.map(Math.round)}`).join(';');

// Template findings of the accessibility checks (rooms.js, BFS 2024:12) that wait for a change of the template in
// core/project.js (docs/open-work.md): printed as a note, not a failure, until the template is changed – then the
// entry must go (an entry that no longer occurs is a failure, so the list cannot go stale).
const PENDING = {
};
const pendingSeen = new Set(), notes = [];
const pending = (t, m) => { if (!(PENDING[t] ?? []).includes(m.code)) return false; pendingSeen.add(`${t}|${m.code}`); notes.push(`${t}: [${m.type}] ${m.text}`); return true; };
// every template (the variants of phase 9 too) must be right without adjustments
for (const [name, make] of [['default (shed)', project.friggebod], ['reference house', project.referenceHouse], ['attefallshus', project.attefallshus], ['garage', project.garage], ['extension', project.extension], ['crawl space', project.crawlHouse], ['two storeys', project.twoStorey], ['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['storey and a half, rafters on the floor', project.storeyAndHalfTie], ['bungalow with a storage loft, Torsby', project.bungalowTorsby]]) {
  const def = run(make(), cat, rules);
  // roof.siteTruss: the reminder that an engineer checks site-built trusses (the bungalow is built by its owner)
  for (const m of def.model.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss' && !pending(make.name, m)) fails.push(`${name}: [${m.type}] ${m.text}`);
}
// the ridge-beam roof under a heavy snow load: the studs under the posts are sized for it (docs/open-work.md §2)
for (const [name, make] of [['storey and a half', project.storeyAndHalf], ['storey and a half with purlins', project.storeyAndHalfPurlins], ['two storeys', project.twoStorey]]) for (const sk of [2.5, 3.0]) {
  const p = make(); p.site.snowLoad = sk;
  for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fails.push(`${name}, sk ${sk}: [${m.type}] ${m.text}`);
}
// rafters with the floor as tie (docs/variants.md): from light to heavy snow without an error; the joists run past
// the walls under the rafter feet, the eaves walls of the upper storey are knee walls inside, not load-bearing
for (const sk of [2.0, 2.5, 3.0]) {
  const p = project.storeyAndHalfTie(); p.site.snowLoad = sk;
  const r = run(p, cat, rules).model;
  for (const m of r.messages) if (m.type === 'error') fails.push(`storey and a half, rafters on the floor, sk ${sk}: [${m.type}] ${m.text}`);
  if (sk === 2.0) {
    if (r.layout.exterior.south2 || r.layout.loadBearing.south2) fails.push('storey and a half, rafters on the floor: the eaves wall south2 is still exterior or load-bearing');
    if (!r.parts.some((d) => d.name === 'Eaves blocking')) fails.push('storey and a half, rafters on the floor: no eaves blocking between the joists');
    if (!r.strength.some((s) => s.member === 'Floor joists as tie, rafter foot and ridge')) fails.push('storey and a half, rafters on the floor: the joists are not checked as ties');
    // collar ties (hanbjälkar): parts with their bolts, checked by the frame analysis, and the rafters less used
    const col = r.strength.find((s) => s.member === 'Collar tie (hanbjälke)'), raf = (m) => m.strength.find((s) => s.member === 'Rafters with the floor as tie');
    if (!col || !r.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !r.fixings.some((f) => f.label === 'collar tie – rafter')) fails.push('storey and a half, rafters on the floor: no collar ties with their bolts and check');
    const q = project.storeyAndHalfTie(); q.building.roof.collar = false;
    const rq = run(q, cat, rules).model;
    if (rq.messages.some((m) => m.type === 'error') || rq.parts.some((d) => d.name === 'Collar tie (hanbjälke)') || !(raf(rq).utilisation > raf(r).utilisation)) fails.push('storey and a half, rafters on the floor: without collars the roof is not built cleanly, or the collars do not relieve the rafters');
    const lo = project.storeyAndHalfTie(); lo.building.roof.collarCeiling = 2250;
    if (!run(lo, cat, rules).model.messages.some((m) => m.type === 'warning' && m.code === 'roof.collar')) fails.push('collar ties: a ceiling under 2400 mm gives no warning (BBR 3:311)');
    // the dormer (takkupa): its front wall with the window, cheeks, trimmers, headers and dormer rafters, all checked
    for (const n of ['Upper header (växel)', 'Dormer rafter', 'Short rafter (dormer)', 'Cheek stud (dormer)', 'Floor header (dormer)']) if (!r.parts.some((d) => d.name === n)) fails.push(`dormer: no ${n}`);
    if (!r.layout.exterior['k1-front'] || !r.layout.openings['k1-front']?.some((o) => o.id === 'k1-w')) fails.push('dormer: no front wall with its window');
    for (const m of ['upper header', 'trimmer pairs', 'dormer rafters', 'short rafters']) if (!r.strength.some((s) => s.member.startsWith('Dormer k1') && s.member.includes(m))) fails.push(`dormer: ${m} not checked`);
    const dormer = (f) => { const x = project.storeyAndHalfTie(); f(x, x.building.storeys[0]); return run(x, cat, rules).model; };
    for (const [name, f] of [
      ['without the dormer', (x, U) => { U.dormers = []; }],
      ['without collars', (x) => { x.building.roof.collar = false; }],
      ['on the other eaves', (x, U) => { U.dormers[0] = { ...U.dormers[0], wall: 'north2', centre: 3850 }; }],
    ]) for (const m of dormer(f).messages) if (m.type === 'error') fails.push(`dormer ${name}: [${m.type}] ${m.text}`);
    for (const [name, f] of [
      ['too high for the roof', (x, U) => { U.dormers[0].window.height = 1500; }],
      ['through the stairs opening', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: 0 }; }],
      ['against a gable', (x, U) => { U.dormers[0] = { ...U.dormers[0], centre: -4300 }; }],
    ]) if (!dormer(f).messages.some((m) => m.type === 'error' && m.code === 'roof.dormer')) fails.push(`dormer ${name}: not reported`);
  }
}
{
  const p = project.twoStorey(); p.building.roof.structure = 'rafter_tie';
  if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.tie' && m.type === 'error')) fails.push('two storeys with rafters on the floor: not reported (generated for a storey and a half only)');
}
// site-built trusses (docs/variants.md): from light to heavy snow without an error; only the message that the
// structural engineer checks them; timber members, gussets, nails and the truss drawing
for (const [name, make] of [['reference house', project.referenceHouse], ['attefallshus', project.attefallshus], ['garage', project.garage], ['crawl space', project.crawlHouse], ['two storeys', project.twoStorey]]) for (const sk of [1.0, 2.0, 3.0]) {
  const p = make(); p.building.roof.structure = 'site_truss'; p.site.snowLoad = sk;
  const r = run(p, cat, rules).model;
  for (const m of r.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss' && !(PENDING[make.name] ?? []).includes(m.code)) fails.push(`${name}, site-built trusses, sk ${sk}: [${m.type}] ${m.text}`);
  if (!r.messages.some((m) => m.code === 'roof.siteTruss' && m.type === 'warning')) fails.push(`${name}, site-built trusses: no message that the engineer checks them`);
  if (!r.parts.some((d) => d.name === 'Truss web') || !r.fixings.some((f) => f.kind === 'nail') || !r.layout.trusses?.length) fails.push(`${name}, site-built trusses: no webs, gusset nails or truss drawing`);
}
{
  const p = project.referenceHouse(); p.building.roof.structure = 'site_truss'; p.building.roof.trussSupport = 'interior';
  if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.siteTruss' && m.type === 'error')) fails.push('site-built trusses on an interior support: not reported');
}
// site-built trusses with a raised heel (docs/variants.md): no error from light to heavy snow; heel posts and heel
// diagonals, the roof lifted by the heel, the loose-fill at full depth over the eaves wall; a heel out of range is an
// error, a heel on factory trusses is reported and not drawn
for (const [name, make] of [['reference house', project.referenceHouse], ['crawl space', project.crawlHouse]]) for (const sk of [1.0, 2.5]) {
  const base = make(); base.building.roof.structure = 'site_truss'; base.site.snowLoad = sk;
  const p = structuredClone(base); p.building.roof.heel = 450;
  const r = run(p, cat, rules).model, r0 = run(base, cat, rules).model;
  for (const m of r.messages) if (m.type !== 'info' && m.code !== 'roof.siteTruss') fails.push(`${name}, raised heel, sk ${sk}: [${m.type}] ${m.text}`);
  if (!r.parts.some((d) => d.name === 'Truss heel post') || !r.parts.some((d) => d.name === 'Truss heel diagonal')) fails.push(`${name}, raised heel: no heel posts or heel diagonals`);
  if (Math.abs(r.layout.ridgeHeight - r0.layout.ridgeHeight - 450) > 1) fails.push(`${name}, raised heel: the ridge is ${Math.round(r.layout.ridgeHeight - r0.layout.ridgeHeight)} mm higher, not 450`);
  const eaves = r.info.find((x) => x.label === 'Insulation at the eaves')?.value ?? '';
  if (!/^500 mm of 500/.test(eaves)) fails.push(`${name}, raised heel 450: the loose-fill over the eaves wall is not at full depth (${eaves || 'no line'})`);
  if (!r.layout.trusses?.[0]?.heel) fails.push(`${name}, raised heel: not on the truss drawing`);
}
for (const [heel, structure, type] of [[200, 'site_truss', 'error'], [1000, 'site_truss', 'error'], [450, 'trusses', 'info']]) {
  const p = project.referenceHouse(); p.building.roof.structure = structure; p.building.roof.heel = heel;
  if (!run(p, cat, rules).model.messages.some((m) => m.code === 'roof.heel' && m.type === type)) fails.push(`raised heel ${heel} on ${structure}: no ${type} message`);
}
// purlins (docs/variants.md): a house planned for them from light to heavy snow without an error (the energy
// warning of a sloping ceiling aside); purlins, their posts, rafters jointed over a purlin with nail plates
for (const sk of [1.0, 2.0]) {
  const p = purlinHouse(1); p.site.snowLoad = sk;
  const r = run(p, cat, rules).model;
  for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fails.push(`purlins, sk ${sk}: [${m.type}] ${m.text}`);
  if (!r.parts.some((d) => d.name === 'Purlin') || !r.parts.some((d) => d.name === 'Purlin post')) fails.push(`purlins, sk ${sk}: no purlins or purlin posts`);
  if (!r.items.some((x) => x.id === 'nail_plate')) fails.push(`purlins, sk ${sk}: the rafters longer than the stock have no butt joint with nail plates`);
  if (!r.layout.roofFrame?.[0]?.purlins?.length) fails.push(`purlins, sk ${sk}: not on the roof framing plan`);
}
// two purlins a side on the same house: their posts stand over doors and windows, on headers that carry them
// (openings.js postOverOpening) – no error, a header with a post on it, the post studs on it, no pad under the post
{
  const r = run(purlinHouse(2), cat, rules).model;
  for (const m of r.messages) if (m.type === 'error' || (m.type === 'warning' && !m.code.startsWith('energy.'))) fails.push(`two purlins a side: [${m.type}] ${m.text}`);
  if (!r.messages.some((m) => m.code === 'strength.header' && /with (a post|\d posts) on it/.test(m.text))) fails.push('two purlins a side: no header carries a post');
  if ((r.layout.slab.pads ?? []).some((x) => /purlin post \S+ on wall \S+$/.test(x.post) && r.messages.some((m) => m.code === 'strength.header' && m.text.includes(x.post.replace(/ on wall \S+$/, ''))))) fails.push('two purlins a side: a pad under a post that stands on a header');
}
// purlins on the storey and a half without the short walls below: the error says where a wall would carry the posts
{
  const p = project.storeyAndHalf(); p.building.roof.purlins = 1;
  const m = run(p, cat, rules).model.messages.find((x) => x.code === 'strength.roof' && x.type === 'error');
  if (!m || !/in line with wall j1 under \(-2450, \d+\)/.test(m.text)) fails.push(`purlins without a wall below: no advice where a wall would carry the posts (${m?.text ?? 'no error'})`);
}
// the stair built on site (stairs.js): rise, going and step rule within the rules, headroom, the parts, no bought
// stair; a bought stair is an item and no parts; a top end chosen by the user is kept and named, never moved
{
  // the straight flight is tested in the living room of the two-storey house (the template has a quarter landing in the hall)
  const straight = () => { const p = project.twoStorey(); p.building.storeys[0].stairs = { x0: -1500, y0: 400, x1: 1710, y1: 1450 }; return p; };
  const T = rules.framing.house.storey.stairs, r = run(straight(), cat, rules).model, S = r.layout.stairs;
  if (!S) fails.push('stairs: the two-storey house has no stair built on site');
  else {
    if (S.rise < T.rise_mm[0] - 1e-6 || S.rise > T.rise_mm[1] + 1e-6 || S.going < T.going_min_mm || S.step < T.step_length_mm[0] - 1e-6 || S.step > T.step_length_mm[1] + 1e-6) fails.push(`stairs: rise ${S.rise} / going ${S.going} / step ${S.step} outside the rules`);
    if (Math.abs(S.n * S.rise - S.Htot) > 0.5) fails.push('stairs: the risers do not add up to the floor height');
    if (S.headroom < T.headroom_mm) fails.push(`stairs: headroom ${Math.round(S.headroom)} mm`);
    const n = (name) => r.parts.filter((d) => d.name === name && !d.of).length;
    if (n('Stair stringer (vangstycke)') !== 2 || n('Stair tread (plansteg)') !== S.n - 1 || S.stringer.kind !== 'glulam' || !S.housing || r.items.some((x) => x.id === 'threaded_rod_m10')) fails.push('stairs: not 2 housed limträ stringers with n − 1 treads and tie rods');
    if (r.items.some((x) => x.id === 'stair_straight')) fails.push('stairs: a bought stair next to the one built on site');
  }
  const g = straight(); g.building.stairs = 'cut';
  const rg = run(g, cat, rules).model;
  if (rg.layout.stairs?.stringer.kind !== 'solid' || !rg.parts.some((d) => d.name === 'Stair wall stud') || rg.messages.some((m) => m.type === 'error')) fails.push('stairs: the cut stringers on stud walls are not built cleanly');
  for (const turn of ['auto', 'left', 'right']) {   // the quarter landing: a frame, two flights, the risers add up, no errors
    const q = project.twoStorey(); Object.assign(q.building.storeys[0].stairs, { shape: 'quarter', turn });
    const rq = run(q, cat, rules).model, Q = rq.layout.stairs;
    // the template's opening lies against wall i1: turning left the lower flight would run into it – a warning names it
    if (turn === 'left') { if (!rq.messages.some((m) => m.type === 'warning' && /runs into wall i1/.test(m.text))) fails.push('stairs: a quarter landing turning into wall i1 is not reported'); continue; }
    if (Q?.shape !== 'quarter' || Q.n1 + Q.n2 !== Q.n || !rq.parts.some((d) => d.name === 'Stair landing joist') || rq.messages.some((m) => m.type === 'error')) fails.push(`stairs: the quarter landing (${turn}) is not built cleanly`);
    if (turn === 'auto' && (Q.headroom < 2000 || rq.messages.some((m) => m.type === 'warning' && m.code === 'storey.stairs'))) fails.push('stairs: the automatic quarter landing does not find headroom and room in front of the bottom step');
  }
  const p = project.twoStorey(); p.building.stairs = 'bought';
  const rb = run(p, cat, rules).model;
  if (!rb.items.some((x) => x.id === 'stair_straight') || rb.parts.some((d) => /^Stair /.test(d.name)) || rb.layout.stairs) fails.push('stairs: a bought stair is not an item only');
  const q = straight(); q.building.storeys[0].stairs.top = 'x0';
  const rq = run(q, cat, rules).model;
  if (rq.layout.stairs?.top !== 'x0' || !rq.messages.some((m) => m.code === 'storey.stairs' && /arriving at the x0 end/.test(m.text))) fails.push('stairs: the top end chosen by the user is not kept and named');
}
// a stairs opening at the face of the wall that carries the joists: an edge header, no tail joists on that side,
// the stringer screwed to the studs; 150 mm from the wall (no room for a header with tail joists) is an error
{
  const r = run(project.twoStorey(), cat, rules).model;
  if (!r.parts.some((d) => d.name === 'Edge header (opening on the wall)') || !(r.fixings ?? []).some((f) => /stud of wall i1/.test(f.label)) || r.messages.some((m) => m.type === 'error')) fails.push('stairs: the opening at the face of wall i1 has no edge header or no screws into the wall studs');
  const p = project.twoStorey(); Object.assign(p.building.storeys[0].stairs, { y0: -1200, y1: -150 });
  if (!run(p, cat, rules).model.messages.some((m) => m.type === 'error' && /at the face of wall i1/.test(m.text))) fails.push('stairs: an opening 150 mm from the carrying wall is not an error that names the face of the wall');
}
// the plan as a home (rooms.js): every template is clean; a stair in the living room, a narrow bedroom, a bedroom
// without a window or a door and a heat pump without a laundry are each reported
{
  const codes = (f) => { const p = project.twoStorey(); f(p, p.building.storeys[0]); return run(p, cat, rules).model.messages.filter((m) => /^rooms\./.test(m.code)).map((m) => m.code); };
  const cases = [
    ['a stair in the living room', 'rooms.stairs', (p, U) => { U.stairs = { x0: -1500, y0: 400, x1: 1710, y1: 1450 }; }],
    ['a narrow bedroom', 'rooms.width', (p, U) => { const j = U.walls.find((w) => w.id === 'j1'); j.a = [-3500, -3600]; j.b = [-3500, 3600]; for (const r of U.rooms) r.poly = r.poly.map(([x, y]) => [x === -2450 ? -3500 : x, y]); }],
    ['a bedroom without a window', 'rooms.daylight', (p, U) => { U.openings = U.openings.filter((o) => o.id !== 'w15'); }],
    ['a bedroom without a door', 'rooms.door', (p, U) => { U.openings = U.openings.filter((o) => o.id !== 'd15'); }],
    ['a heat pump without a laundry', 'rooms.heatPump', (p) => { p.building.rooms.find((r) => r.type === 'laundry').type = 'storage_room'; }],
  ];
  for (const [name, code, f] of cases) if (!codes(f).includes(code)) fails.push(`rooms: ${name} is not reported (${code})`);
  // circulation and accessibility of the entrance storey (BFS 2024:12) on the reference house: a narrow hall, a hall
  // without the turning circle, an 8M door, no bathroom downstairs, a bathroom below 1.7 × 1.9 m; none of them on
  // the upper storey, in an unheated building or on an extension
  const ref = (f) => { const p = project.referenceHouse(); f(p, p.building); return run(p, cat, rules).model.messages.filter((m) => /^rooms\./.test(m.code)).map((m) => m.code); };
  const narrowHall = (p, B) => { const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-1000, -5000]; i2.b = [-1000, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-1000, -5000], [-1000, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-1000, -5000], [0, -5000], [0, 0], [-1000, 0]]; for (const o of B.openings) if (o.id === 'd1' || o.id === 'd3') Object.assign(o, { centre: -500, width: 700 }); };   // the doors of the hall shrink with it (other codes are not counted here)
  const access = [
    ['a hall 1 m wide', 'rooms.hallWidth', narrowHall],
    ['a hall without a turning circle', 'rooms.turning', (p, B) => { narrowHall(p, B); const i2 = B.walls.find((w) => w.id === 'i2'); i2.a = [-1350, -5000]; i2.b = [-1350, 0]; B.rooms.find((r) => r.id === 'r1').poly = [[-6000, -5000], [-1350, -5000], [-1350, 0], [-6000, 0]]; B.rooms.find((r) => r.id === 'r2').poly = [[-1350, -5000], [0, -5000], [0, 0], [-1350, 0]]; }],
    ['an 8M door into a bedroom', 'rooms.doorWidth', (p, B) => { B.openings.find((o) => o.id === 'd4').width = 800; }],
    ['no bathroom on the entrance storey', 'rooms.bathroomEntrance', (p, B) => { B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }],
    ['a bathroom of 1.5 m', 'rooms.bathroomSize', (p, B) => { const i4 = B.walls.find((w) => w.id === 'i4'); i4.a = [1500, -5000]; i4.b = [1500, 0]; B.rooms.find((r) => r.id === 'r3').poly = [[0, -5000], [1500, -5000], [1500, 0], [0, 0]]; B.rooms.find((r) => r.id === 'r4').poly = [[1500, -5000], [6000, -5000], [6000, 0], [1500, 0]]; }],
  ];
  for (const [name, code, f] of access) if (!ref(f).includes(code)) fails.push(`rooms: ${name} is not reported (${code})`);
  if (ref(narrowHall).includes('rooms.turning')) fails.push('rooms: a hall under 1.2 m gets both rooms.hallWidth and rooms.turning');
  const p8 = project.twoStorey(); p8.building.storeys[0].openings.find((o) => o.id === 'd15').width = 800;
  if (run(p8, cat, rules).model.messages.some((m) => m.code === 'rooms.doorWidth' && /upper storey/.test(m.text))) fails.push('rooms: an 8M door on the upper storey is reported (only the entrance storey needs the free passage, BFS 2024:12 2 kap. 12 §)');
  if (ref((p, B) => { p.heated = false; B.rooms.find((r) => r.id === 'r3').type = 'laundry'; }).includes('rooms.bathroomEntrance')) fails.push('rooms: an unheated building is asked for an accessible bathroom');
  if (codes((p) => { p.building.rooms.find((r) => r.type === 'bathroom').type = 'laundry'; }).filter((c) => c === 'rooms.bathroomEntrance').length !== 1) fails.push('rooms: a two-storey home with its only bathroom upstairs is not reported once (rooms.bathroomEntrance)');
  for (const t of ['referenceHouse', 'attefallshus', 'crawlHouse', 'twoStorey', 'storeyAndHalf', 'storeyAndHalfPurlins', 'storeyAndHalfTie', 'bungalowTorsby']) {
    const m = run(project[t](), cat, rules).model.messages.filter((x) => /^rooms\./.test(x.code) && !(PENDING[t] ?? []).includes(x.code));
    if (m.length) fails.push(`rooms: the ${t} template is not clean: ${m[0].text}`);
  }
}
for (const [t, cs] of Object.entries(PENDING)) for (const c of cs) if (!pendingSeen.has(`${t}|${c}`)) fails.push(`PENDING in check.mjs: ${t} no longer gives ${c} – remove the entry`);
// the storage loft over factory trusses (loft.js, docs/variants.md, Bungalow): floor, risers, joists, the hatch and
// its trimming, the joists checked; the hatch and the floor in the energy balance; from light to heavy snow without an
// error; a loft under rafters or over site-built trusses, a hatch on a wall and a thinner EPS than a layer are reported
{
  const r = run(project.bungalowTorsby(), cat, rules).model;
  for (const n of ['Loft riser (påbyggnad)', 'Loft floor joist', 'Hatch noggin (nogging)', 'Hatch trimmer']) if (!r.parts.some((d) => d.name === n)) fails.push(`storage loft: no ${n}`);
  if (!r.items.some((x) => x.id === 'loft_ladder') || !r.strength.some((x) => x.member === 'Loft floor joists')) fails.push('storage loft: no loft ladder or the joists are not checked');
  if (!['Loft hatch', 'Ceiling under the storage loft floor'].every((n) => r.physics.elements.some((e) => e.name === n))) fails.push('storage loft: the hatch or the floor is not in the energy balance');
  if (!r.info.some((i) => i.label === 'Site-built trusses, storage loft') || !r.strength.some((x) => /storage loft/.test(JSON.stringify(x.checks ?? [])))) fails.push('storage loft: the site-built trusses are not designed for the loft');
  {   // the hatch bay over site-built trusses c/c 600 is widened, no truss is cut; factory trusses get the truss order
    const tr = r.parts.filter((d) => d.name === 'Truss bottom chord').map((d) => Math.round(Math.min(...[...d.bottom, ...d.top].map((q) => q[0])))).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
    if (!tr.some((v, i) => i && v - tr[i - 1] >= 700)) fails.push('storage loft: no widened bay for the hatch between the site-built trusses');
    const pf = project.bungalowTorsby(); pf.building.roof.structure = 'trusses'; delete pf.building.roof.heel;
    const rf = run(pf, cat, rules).model;
    if (!rf.info.some((i) => i.label === 'Truss order, storage loft') || rf.messages.some((m) => m.type === 'error')) fails.push('storage loft over factory trusses: no truss order or an error');
  }
  for (const sk of [1.5, 2.5, 4.5]) { const p = project.bungalowTorsby(); p.site.snowLoad = sk; for (const m of run(p, cat, rules).model.messages) if (m.type === 'error') fails.push(`bungalow, sk ${sk}: [${m.type}] ${m.text}`); }
  const loftCase = (f) => { const p = project.bungalowTorsby(); f(p); return run(p, cat, rules).model.messages; };
  for (const [name, f, type, code] of [
    ['under rafters on a ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }, 'error', 'roof.loft'],
    ['with its hatch on a wall', (p) => { p.building.roof.loft.hatch = [1250, 2500]; }, 'warning', 'roof.loft'],
    ['on 250 mm EPS', (p) => { p.building.foundation.eps = 250; }, 'error', 'slab.eps'],
  ]) if (!loftCase(f).some((m) => m.type === type && m.code === code)) fails.push(`storage loft ${name}: not reported (${code})`);
  const q = project.referenceHouse(); q.building.roof.loft = { hatch: [-1000, -700] };   // in the hall
  for (const m of run(q, cat, rules).model.messages) if (m.type !== 'info') fails.push(`reference house with a loft: [${m.type}] ${m.text}`);
}
// load-bearing interior walls (docs/variants.md): a strip in the slab under them, a pad under every post, a beam
// line on piers on a crawl space, the trusses on an interior support; the user's "not load-bearing" is kept
{
  const two = run(project.twoStorey(), cat, rules).model.layout;
  if (!two.slab.strips?.some((x) => x.wall === 'i1')) fails.push('two storeys: no thickened strip in the slab under the load-bearing wall i1');
  const half = run(project.storeyAndHalf(), cat, rules).model.layout;
  if ((half.slab.pads?.length ?? 0) < 4) fails.push(`storey and a half: ${half.slab.pads?.length ?? 0} pads under the posts of the ridge beam (4 expected)`);
  const pc = project.twoStorey(); pc.building.foundation = { kind: 'crawl' };
  const crawl = run(pc, cat, rules).model.layout.slab;
  if (!crawl.groups.some((g) => g.walls?.includes('i1'))) fails.push('two storeys on a crawl space: no beam line under the load-bearing wall i1');
  const pn = project.twoStorey(); pn.building.walls.find((w) => w.id === 'i1').loadBearing = false;
  const rn = run(pn, cat, rules).model;
  if (rn.layout.loadBearing.i1 && !rn.messages.some((m) => m.code === 'storey.notBearing' || m.code === 'roof.notBearing')) fails.push('two storeys, i1 marked not load-bearing: it is made load-bearing without a message');
  const pm = project.referenceHouse(); pm.building.roof.trussSupport = 'interior'; pm.building.walls.find((w) => w.id === 'i1').buildUp = 'interior_95';
  const rm = run(pm, cat, rules).model;
  for (const m of rm.messages) if (m.type !== 'info') fails.push(`reference house, trusses on wall i1: [${m.type}] ${m.text}`);
  if (!rm.layout.slab.strips?.some((x) => x.wall === 'i1')) fails.push('reference house, trusses on wall i1: no strip in the slab under it');
}
// the reference house in every exterior build-up: no error, no warning
for (const bu of Object.keys(rules.buildUps).filter((k) => !rules.buildUps[k].interior && rules.buildUps[k].heated)) {
  const p = project.referenceHouse(); p.building.buildUps.exterior = bu;
  for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fails.push(`reference house, ${bu}: [${m.type}] ${m.text}`);
}
// the reference house in every municipality of rules/climate.yaml (snow and wind of the site) and every terrain
for (const { name, ...c } of rules.climate.municipalities) for (const terrain of ['0', 'II', 'III', 'IV']) {
  const p = project.referenceHouse(); Object.assign(p.site, { municipality: name, snowLoad: c.sk, windSpeed: c.vb, terrain });
  for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fails.push(`reference house in ${name}, terrain ${terrain}: [${m.type}] ${m.text}`);
}

/** Random project within the limits; extremes come more often. */
function random(r) {
  const p = project.friggebod(), L = project.LIMITS, B = p.building;
  const pick = (k) => { const q = L[k], x = r(); const v = x < 0.1 ? q.min : x > 0.9 ? q.max : q.min + Math.round((r() * (q.max - q.min)) / q.step) * q.step; return v; };
  B.length = pick('length'); B.depth = pick('depth'); B.wallHeight = pick('wallHeight');
  B.roof.pitch = pick('pitch'); B.roof.overhang = pick('overhang');
  p.settings.buildingType = r() < 0.5 ? 'friggebod' : 'attefall';
  const door = B.openings[0];
  door.width = [800, 900, 1000][Math.floor(r() * 3)];
  door.centre = Math.round((r() - 0.5) * (B.length - door.width - 800) / 2 / 10) * 10;
  const w = [500, 600, 700, 800, 900, 1000][Math.floor(r() * 6)], h = [500, 600, 700, 800, 900, 1000][Math.floor(r() * 6)];
  B.openings = [door, ...project.windowsBesideDoor(p, w, h).slice(0, Math.floor(r() * 3))];
  if (r() < 0.4) B.openings.push({ id: 's1', wall: r() < 0.5 ? 'left' : 'right', kind: 'window', centre: 0, width: w, height: h, sill: null, header: 'auto' });
  // the header is sized by calculation: random snow load, heating and choice; sometimes a wide door at the back
  p.site.snowLoad = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.5][Math.floor(r() * 7)];
  p.heated = r() < 0.5;
  for (const o of B.openings) o.header = ['auto', 'auto', 'solid', 'glulam'][Math.floor(r() * 4)];
  if (r() < 0.3) B.openings.push({ id: 'b2', wall: 'back', kind: 'door', centre: 0, width: [1800, 2400, 3000].filter((x) => x <= B.length - 1000)[Math.floor(r() * 3)] ?? 1200, height: 1900, hinge: 'left', header: r() < 0.5 ? 'auto' : 'glulam' });
  if (r() < 0.3) B.openings.push({ id: 'b1', wall: 'back', kind: 'window', centre: Math.round((r() - 0.5) * B.length), width: w, height: h, sill: null, header: 'auto' });   // anywhere: some do not fit and must be rejected
  return p;
}

const r = rng(20261218);
let rejected = 0; const reasons = new Map();
for (let i = 0; i < N; i++) {
  const p = random(r);
  const again = project.normalise(JSON.parse(JSON.stringify(p)));
  if (JSON.stringify(again) !== JSON.stringify(p)) fails.push(`#${i}: save → load changes the project`);
  const res = run(p, cat, rules);
  if (res.model.exception) { fails.push(`#${i}: exception ${res.model.exception.stack}`); continue; }
  for (const m of res.model.messages) if (m.type === 'error' && TECH.test(m.code)) fails.push(`#${i} ${JSON.stringify(p.building)}: ${m.text}`);
  if (res.model.messages.some((m) => m.type === "error")) { rejected++; for (const m of res.model.messages.filter((m) => m.type === "error")) reasons.set(m.code, (reasons.get(m.code) ?? 0) + 1); }
  if (sig(res) !== sig(run(again, cat, rules))) fails.push(`#${i}: not deterministic`);
}
// houses: generated plans (rectangles and L-shapes) with random build-ups, roofs and snow loads
const NH = Math.max(20, Math.round(N / 5));
const { randomHouse } = await import('../app/js/import/generate.js');
const rh = rng(20261219);
let hRejected = 0; const hReasons = new Map();
for (let i = 0; i < NH; i++) {
  const p = randomHouse(rh);
  // the roof in its other forms: a ridge beam, the ridge along y, shingles (rejections by calculation are allowed)
  if (i % 3 === 1) p.building.roof.structure = 'ridge_beam';
  if (i % 10 === 8) p.building.roof.structure = 'site_truss';
  if (i % 4 === 2) p.building.roof.ridge = 'y';
  if (i % 5 === 3) p.building.roof.covering = 'shingles';
  // the variants of phase 9: a crawl space, an unheated building, an extension against an existing wall
  if (i % 6 === 5) p.building.foundation = { kind: 'crawl' };
  if (i % 7 === 4) { p.heated = false; p.building.buildUps.exterior = 'wall_unheated_95'; }
  if (i % 8 === 6) p.building.walls.find((w) => w.exterior).existing = true;
  // an upper storey on the outline: full walls or knee walls (rejections by calculation are allowed: a house without a
  // load-bearing line under the floor gets 'strength.floor')
  if (i % 9 === 7 && !p.building.walls.some((w) => w.existing)) addStorey(p.building, { knee: i % 2 === 1, wallHeight: i % 2 === 1 ? 1200 : 2400 });
  if (i % 9 === 7 && i % 2 === 1) p.building.roof.structure = 'ridge_beam';
  // purlins (åsar) under the rafters of a ridge-beam roof: one or two per side, a storey and a half among them
  if (i % 11 === 10 || (i % 9 === 7 && i % 4 === 3)) { p.building.roof.structure = 'ridge_beam'; p.building.roof.purlins = 1 + (i % 2); }
  const again = project.normalise(JSON.parse(JSON.stringify(p)));
  if (JSON.stringify(again) !== JSON.stringify(p)) fails.push(`house #${i}: save → load changes the project`);
  const res = run(p, cat, rules);
  if (res.model.exception) { fails.push(`house #${i}: exception ${res.model.exception.stack}`); continue; }
  try { calcReport(res, (x) => x, { date: '2026-01-01' }); } catch (err) { fails.push(`house #${i}: calculation report ${err.stack}`); }
  for (const m of res.model.messages) if (m.type === 'error' && (TECH.test(m.code) || m.code.startsWith('plan.'))) fails.push(`house #${i} (${p.name}, ${p.building.buildUps.exterior}): ${m.text}`);
  if (res.model.messages.some((m) => m.type === 'error')) { hRejected++; for (const m of res.model.messages.filter((m) => m.type === 'error')) hReasons.set(m.code, (hReasons.get(m.code) ?? 0) + 1); }
  if (sig(res) !== sig(run(again, cat, rules))) fails.push(`house #${i}: not deterministic`);
}
// the floor format of home_electrical_plans: a house goes there and back with the same walls and openings
const { toFloor, fromFloor } = await import('../app/js/import/electrical.js');
const rt = rng(20261220);
for (let i = 0; i < 20; i++) {
  const p = i === 0 ? project.referenceHouse() : randomHouse(rt);
  const { project: q, messages } = fromFloor(toFloor(p, rules.buildUps), { buildUps: rules.buildUps, exterior: p.building.buildUps.exterior, interior: p.building.buildUps.interior });
  if (!q) { fails.push(`round trip #${i}: ${messages.join(' ')}`); continue; }
  const key = (B) => JSON.stringify([B.walls.map((w) => [w.exterior, ...w.a, ...w.b].join(',')).sort(), B.openings.map((o) => [o.kind, o.width, Math.round(o.centre / 10)].join(',')).sort()]);
  if (key(q.building) !== key(p.building)) fails.push(`round trip #${i} (${p.name}): walls or openings changed`);
}
// the points of an electrical plan (a project made by home_electrical_plans for the reference house): they come in
// on their walls, are checked against the framing without errors, and go back unchanged
{
  const fs = await import('node:fs');
  const doc = JSON.parse(fs.readFileSync(new URL('./fixtures/reference-house-electrical.json', import.meta.url), 'utf8'));
  const floor = doc.buildings[0].floors[0];
  for (const exterior of Object.keys(rules.buildUps).filter((k) => rules.buildUps[k].layers && !rules.buildUps[k].interior && rules.buildUps[k].heated)) {
    const { project: q, messages } = fromFloor(floor, { buildUps: rules.buildUps, exterior, interior: 'interior_70' });
    if (!q) { fails.push(`electrical plan, ${exterior}: ${messages.join(' ')}`); continue; }
    if ((q.building.electrical?.points.length ?? 0) !== floor.points.length) fails.push(`electrical plan, ${exterior}: ${q.building.electrical?.points.length ?? 0} of ${floor.points.length} points imported`);
    const res = run(q, cat, rules);
    if (res.model.exception) { fails.push(`electrical plan, ${exterior}: exception ${res.model.exception.stack}`); continue; }
    for (const m of res.model.messages) if (m.type === 'error') fails.push(`electrical plan, ${exterior}: ${m.text}`);
    if (!res.model.electrical?.boxes.length) fails.push(`electrical plan, ${exterior}: no boxes in the framing`);
    const back = toFloor(q, rules.buildUps).points, mm = (x) => (x == null ? '' : Math.round(x * 1000)), key = (p) => [p.id, p.type, mm(p.x), mm(p.y), mm(p.h), p.wallId, p.roomId].join(',');
    const lost = floor.points.filter((p) => !back.some((x) => key(x) === key(p) && Math.abs((((p.angle ?? 0) - (x.angle ?? 0)) % 360 + 360) % 360 % 359) < 1));
    if (lost.length) fails.push(`electrical plan, ${exterior}: ${lost.length} points changed on the way back (${lost.slice(0, 3).map((p) => p.id).join(', ')})`);
  }
}
// a two-storey electrical plan (made by home_electrical_plans for the two-storey template, tools/fixtures): every
// floor is read – the upper one becomes the upper storey with its points (storey 1) – the boxes go into the walls of
// their own storey, the ceiling boxes between the ceiling battens of both storeys, and the points go back unchanged,
// each to its own floor. The user's edits after opening (the stairs opening, the build-up of the load-bearing middle
// wall) are made as the user would; then no errors.
{
  const fs = await import('node:fs');
  const { fromProject, toElectricalProject } = await import('../app/js/import/electrical.js');
  const doc = JSON.parse(fs.readFileSync(new URL('./fixtures/two-storey-electrical.json', import.meta.url), 'utf8'));
  const floors = doc.buildings[0].floors, { project: q, messages } = fromProject(doc, { buildUps: rules.buildUps });
  if (!q?.building.storeys?.length) fails.push(`two-storey electrical plan: no upper storey (${messages.join(' ')})`);
  else {
    const P = q.building.electrical?.points ?? [];
    floors.forEach((f, k) => { const n = P.filter((p) => (p.storey ?? 0) === k).length; if (n !== f.points.length) fails.push(`two-storey electrical plan: ${n} of ${f.points.length} points of floor ${k} imported`); });
    const t = project.twoStorey();
    q.building.storeys[0].stairs = t.building.storeys[0].stairs;
    Object.assign(q.building.walls.find((w) => w.id === 'i1'), { buildUp: 'interior_95' });
    const res = run(q, cat, rules), E = res.model.electrical;
    if (res.model.exception) fails.push(`two-storey electrical plan: exception ${res.model.exception.stack}`);
    else {
      for (const m of res.model.messages) if (m.type === 'error') fails.push(`two-storey electrical plan: ${m.text}`);
      const up = E?.boxes.filter((x) => x.storey === 1) ?? [], upWalls = new Set(q.building.storeys[0].walls.map((w) => w.id));
      if (up.length < 30 || up.some((x) => !upWalls.has(x.wall))) fails.push(`two-storey electrical plan: ${up.length} boxes in the upper storey, or on a wall of the ground storey`);
      if (!E?.holes.some((x) => x.storey === 1)) fails.push('two-storey electrical plan: no holes for the conduits of the upper storey');
      for (const k of [0, 1]) if (!E?.ceiling.some((x) => x.storey === k && x.ok && ['batten', 'bridge'].includes(x.fix))) fails.push(`two-storey electrical plan: no ceiling box fixed between the battens of storey ${k}`);
      // a ceiling box clear of the battens: its edge at least half a batten from the centre of the nearest one
      for (const x of E?.ceiling.filter((c) => c.ok && c.fix !== 'sloping') ?? []) {
        const c = Math.abs(x.c - x.batten);
        if (c < 35 + rules.framing.house.electrical.ceiling_box_mm / 2 - 0.5) fails.push(`two-storey electrical plan: ceiling box ${x.id} overlaps the batten at ${x.batten}`);
      }
    }
    const back = toElectricalProject(q, rules.buildUps).buildings[0].floors, mm = (x) => (x == null ? '' : Math.round(x * 1000)), key = (p) => [p.id, p.type, mm(p.x), mm(p.y), mm(p.h), p.roomId].join(',');
    if (back.length !== floors.length) fails.push(`two-storey electrical plan: ${back.length} floors on the way back`);
    floors.forEach((f, k) => {
      const lost = f.points.filter((p) => !(back[k]?.points ?? []).some((x) => key(x) === key(p)));
      if (lost.length) fails.push(`two-storey electrical plan, floor ${k}: ${lost.length} points changed on the way back (${lost.slice(0, 3).map((p) => p.id).join(', ')})`);
    });
  }
  // the house itself there and back: walls and openings of both storeys unchanged
  const t = project.twoStorey(), { project: t2 } = fromProject(toElectricalProject(t, rules.buildUps), { buildUps: rules.buildUps, exterior: t.building.buildUps.exterior, interior: t.building.buildUps.interior });
  const key = (S) => JSON.stringify([S.walls.map((w) => [w.id, w.exterior, ...w.a, ...w.b].join(',')).sort(), S.openings.map((o) => [o.wall, o.kind, o.width, Math.round(o.centre / 10)].join(',')).sort()]);
  if (!t2 || key(t2.building) !== key(t.building) || key(t2.building.storeys[0]) !== key(t.building.storeys[0])) fails.push('two-storey house: walls or openings changed on the way to the electrical plan and back');
}
// a box under a window is fed sideways: a horizontal run at the height of the box through the studs beside the
// window (holes in the middle of the stud depth), then the drop from above in the first stud bay clear of it
{
  const fs = await import('node:fs');
  const floor = JSON.parse(fs.readFileSync(new URL('./fixtures/reference-house-electrical.json', import.meta.url), 'utf8')).buildings[0].floors[0];
  for (const exterior of ['wall_standard_195', 'wall_double_crossed']) {
    const { project: q } = fromFloor(floor, { buildUps: rules.buildUps, exterior, interior: 'interior_70' }), B = q.building;
    const o = B.openings.find((x) => x.kind === 'window' && x.width >= 1000), w = B.walls.find((x) => x.id === o.wall), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const like = B.electrical.points.find((p) => p.wall === w.id);
    B.electrical.points.push({ id: 'under-window', type: 'outlet', wall: w.id, u: L / 2 + o.centre + 50, n: like.n, z: 300, face: like.face, data: { h: 0.3 } });
    const res = run(q, cat, rules), E = res.model.electrical, box = E?.boxes.find((x) => x.id === 'under-window');
    if (!box?.run) { fails.push(`box under window ${o.id} (${exterior}): not fed sideways ${JSON.stringify(box)}`); continue; }
    const H = E.holes.filter((x) => x.point === 'under-window'), hor = H.filter((x) => x.run === 'horizontal');
    // the drop crosses the horizontal service battens (none in the crossed build-up: its service battens stand)
    if (exterior !== 'wall_double_crossed' && !H.some((x) => x.run === 'vertical' && x.u === box.run.u)) fails.push(`box under window ${o.id} (${exterior}): no drop at the end of the horizontal run`);
    if (box.run.u > (L / 2 + o.centre - o.width / 2) && box.run.u < (L / 2 + o.centre + o.width / 2)) fails.push(`box under window ${o.id} (${exterior}): the drop is under the window`);
    // the run crosses the members of the service cavity beside the window in the crossed build-up (standing battens);
    // between horizontal battens it crosses nothing
    if (exterior === 'wall_double_crossed' ? !hor.length : hor.length) fails.push(`box under window ${o.id} (${exterior}): ${hor.length} holes for the horizontal run`);
  }
}
// room names from the words OCR reads in an imported plan: words in reading order, a short number kept, areas and
// sizes left out, a named room kept
{
  const { nameRooms } = await import('../app/js/import/rooms.js');
  const sq = (x) => [{ x, y: 0 }, { x: x + 4, y: 0 }, { x: x + 4, y: 4 }, { x, y: 4 }];
  const R = [{ poly: sq(0) }, { poly: sq(4) }, { poly: sq(8), name: 'Kept' }, { poly: sq(12) }];
  const w = (text, x, y, h = 0.2) => ({ text, x, y, h });
  nameRooms(R, [w('2', 2.3, 2), w('Sovrum', 1.5, 2), w('12,5', 1.6, 2.4, 0.15), w('m²', 2.1, 2.4, 0.15), w('vardagsrum', 5, 2.1), w('Kök', 5, 1.8), w('och', 5.5, 1.8), w('Hall', 9, 2), w('3600', 13, 2), w('125m', 13, 2.3), w('+0', 13, 2.6)]);
  const got = R.map((r) => r.name ?? '–').join(' | '), want = 'Sovrum 2 | Kök och vardagsrum | Kept | –';
  if (got !== want) fails.push(`room names from OCR: ${got}, expected ${want}`);
}
// editing: random edits of the plan (move walls and corners, add and remove openings) never break the generator
const E = await import('../app/js/core/planedit.js');
const re = rng(20261221);
for (let i = 0; i < 20; i++) {
  const p = randomHouse(re), B = p.building, pick = (l) => l[Math.floor(re() * l.length)];
  for (let k = 0; k < 4; k++) {
    const a = re();
    if (a < 0.3) E.moveWall(B, pick(B.walls), [Math.round((re() - 0.5) * 12) * 100, Math.round((re() - 0.5) * 12) * 100]);
    else if (a < 0.5) { const w = pick(B.walls.filter((x) => x.exterior)); E.moveJoint(B, [...w.a], [w.a[0] + 300, w.a[1] - 300]); }
    else if (a < 0.8) E.addOpening(B, re() < 0.5 ? 'door' : 'window', pick(B.walls).a.map((v, j) => v + 1500 * (j ? 0 : 1)));
    else if (B.openings.length) E.deleteIds(B, [pick(B.openings).id]);
  }
  const res = run(p, cat, rules);
  if (res.model.exception) fails.push(`edited house #${i}: exception ${res.model.exception.stack}`);
  for (const m of res.model.messages) if (m.type === 'error' && TECH.test(m.code)) fails.push(`edited house #${i}: ${m.text}`);
}
console.log(`check: ${NH} generated houses (${hRejected} with a setting the generator rejects: ${[...hReasons].map(([k, n]) => `${k} ${n}`).join(', ')})`);
console.log(`check: default + ${N} random projects (${rejected} with a setting the generator rejects: ${[...reasons].map(([k, n]) => `${k} ${n}`).join(", ")})`);
if (notes.length) console.log(`check: ${notes.length} template finding(s) waiting for a template change (PENDING):\n  ${notes.join('\n  ')}`);
if (fails.length) { console.log(fails.slice(0, 30).join('\n')); console.log(`check: ${fails.length} failure(s)`); process.exit(1); }
console.log('check: ok');
execFileSync('node', ['tools/calc-check.mjs'], { cwd: ROOT, stdio: 'inherit' });
execFileSync('node', ['tools/layers.mjs'], { cwd: ROOT, stdio: 'inherit' });
