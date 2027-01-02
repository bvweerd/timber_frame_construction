// The vertical load path member by member (docs/structural-review.md), each fault once found with the numbers worked out by
// hand: posts over a crawl space, the trimmer beside the stairs, the loft on the trusses, a post at the edge of the slab, a
// wide window over a wide door, the weight of the joists and of tiles.
import { cat, rules, project, run, purlinHouse } from './shared.mjs';

const model = (p) => run(p, cat, rules).model;
const crawl = (p) => { p.building.foundation = { kind: 'crawl' }; return p; };
const say = (m, re) => m.strength.find((s) => re.test(s.member));
const num = (s, re) => (s?.section.match(re) ?? []).slice(1).map(Number);
const wall = (m, id) => m.layout.loadBook?.walls.find((w) => w.id === id);
const opening = (id, w, kind, centre, width, height, o = {}) => ({ id, wall: w, kind, centre, width, height, sill: null, header: 'auto', ...o });

export const checks = [
  ['crawl space: a post of 50 kN stands on blocks, a beam and a pad for it', (fail) => {
    const m = model(crawl(purlinHouse(1))), blocks = m.parts.filter((d) => d.origin === 'rule:crawl.squashBlock' && /wall i1$|wall i1:/.test(d.note)), beam = say(m, /^Floor beams.*wall i1/), pad = say(m, /^Crawl space: pads.*wall i1/);
    // purlin post A2 54.3 kN: across the grain of the glulam beam 1.5·0.8·2.5/1.25 = 2.4 N/mm² → 22 600 mm², 45 × 120 = 5400 mm² a block: 5 or more
    if (blocks.length < 5) fail(`${blocks.length} blocks on end under the posts of wall i1`);
    // the beam once was sized for 1.3 kN/m: 90 × 225. 54.3 kN 0.4 m from a pier at 2.4 m: M = 54.3·0.4·2.0/2.4 = 18 kNm, V 45 kN → τ = 1.5·45000/(0.67·90·225) = 5 N/mm² against 2.2
    const [b, h] = num(beam, /(\d+)x(\d+)/); if (!(b * h >= 115 * 225) || !beam.ok) fail(`the beam under the posts: ${beam?.section}`);
    const [N] = num(pad, /([\d.]+) kN \(design\)/); if (!(N > 54.3)) fail(`the pad under a pier gets ${N} kN, less than the post of 54.3 kN`);
    if (!say(m, /^Crawl space: the foundation wall under the studs/)) fail('the foundation wall under the ridge posts is not checked');
  }],
  ['crawl space: blocking under the whole of a load-bearing wall across the joists, also beside a door', (fail) => {
    const p = crawl(project.twoStorey()); p.building.openings.push(opening('pp', 'i1', 'door', -3900, 1800, 2100));
    for (const [t, q] of [['the template', crawl(project.twoStorey())], ['a door of 1.8 m', p]]) {
      const m = model(q); for (const s of ['strength.floor', 'strength.header']) for (const x of m.messages.filter((y) => y.type === 'error' && y.code === s)) fail(`${t}: ${x.text}`);
      if (m.parts.filter((d) => d.origin === 'rule:crawl.blocking').length < 10) fail(`${t}: no blocking between the joists under wall i1`);
      if (!m.parts.some((d) => d.origin === 'rule:crawl.squashBlock' && /d3/.test(d.note))) fail(`${t}: no blocks on end under the jack studs of door d3`);
    }
  }],
  ['the trimmer beside the stairs lands on the header of the door under it', (fail) => {
    // twoStorey d3 (750 wide) with 2 × 45 × 95: the trimmer 1.4 + 5.6 kN per ply on top of the joists: 117 % by hand
    for (const [c, least] of [[null, 120], [1755, 120]]) {
      const p = project.twoStorey(); if (c) p.building.openings.find((o) => o.id === 'd3').centre = c;
      const m = model(p), d3 = say(m, /^Header d3/), [, h] = num(d3, /(\d+)x(\d+)/); if (!(h >= least) || !d3.ok) fail(`d3 at ${c ?? 'its place'}: header ${d3?.section}`);
      if (!m.strength.some((s) => /under a stairs trimmer/.test(s.section))) fail(`d3 at ${c ?? 'its place'}: no stud checked under the stairs trimmer`);
    }
  }],
  ['a loft on trusses comes down on the walls, the slab and its EPS', (fail) => {
    const make = (loft) => { const p = project.referenceHouse(); p.building.roof.pitch = 40; p.site.snowLoad = 1.5; if (loft) p.building.roof.loft = { kind: 'room' }; else delete p.building.roof.loft; return model(p); }, a = make(false), b = make(true);
    const at = (m) => num(m.strength.find((s) => /under a truss \(/.test(s.section)), /under a truss \(([\d.]+) \+ ([\d.]+) kN/), [p, q] = [at(a), at(b)];
    // truss c/c 1196, the floor of the loft 5.35 m wide: 1.0·5.35/2·1.196 = 3.2 kN, 0.15·… = 0.5 kN at each end – more than its
    // chord takes on the plate (1.2·9.4 + 1.5·11.1 = 25.4 kN), so c/c 598: half of the roof, 1.6 and 0.24 kN of the loft
    if (!(Math.abs(q[1] - p[1] / 2 - 1.6) < 0.2) || !(Math.abs(q[0] - p[0] / 2 - 0.24) < 0.1)) fail(`truss on its stud ${p.join(' + ')} kN without the loft, ${q.join(' + ')} kN with it (half, and 1.6 kN more by hand)`);
    const sum = (m) => m.layout.loadBook.walls.filter((w) => /north|south/.test(w.id)).reduce((s, w) => s + w.ground.Q, 0); if (!(sum(b) - sum(a) > 20)) fail(`the slab gets ${(sum(b) - sum(a)).toFixed(1)} kN from the loft`);
  }],
  ['a post at the edge of the slab: the edge as a beam on the EPS, no pad with its load at the rim', (fail) => {
    const m = model(project.lGableHouse()), edge = say(m, /^Slab: thickened edge/), pads = m.layout.slab.pads ?? [];
    // a pad 1500 × 1500 with 55 kN 150 mm from its rim: e = 600 mm > B/3 – it tips (Hetényi: p = P·β for the corner of the ring instead)
    for (const x of pads.filter((y) => /girder|exterior/.test(y.post ?? ''))) fail(`a pad under ${x.post}`);
    if (!edge?.ok || !/of a post at the heaviest spot/.test(edge.section) || !edge.checks.some((c) => /Hetényi/.test(c.ref))) fail(`the slab edge: ${edge?.section}`);
  }],
  ['a wide window above a wide door: the reaction of its header on the header below', (fail) => {
    const p = project.twoStorey(), B = p.building, U = B.storeys[0];
    U.walls = U.walls.filter((w) => w.id !== 'j6'); U.openings = U.openings.filter((o) => !['w15', 'd16'].includes(o.id)); B.openings = B.openings.filter((o) => o.id !== 'w4');
    B.openings.push(opening('LO', 'north', 'door', -1900, 2400, 2100)); U.openings.push(opening('UP', 'north2', 'window', -350, 2900, 1200, { sill: 900 }));
    const m = model(p), lo = say(m, /^Header LO/);
    // the jack studs of UP bring 10.6 + 13.8 kN on one spot; as a line load over the wall 4 planks of 45 × 220 seemed enough
    if (!lo?.ok || !/limträ|GL30c/.test(lo.section)) fail(`header LO: ${lo?.section}`);
    if (!m.strength.some((s) => /under a jack stud of the upper storey \(/.test(s.section))) fail('no stud checked under the jack studs of the upper storey');
  }],
  ['the joists of a floor weigh something, tiles too', (fail) => {
    const m = model(project.twoStorey()), p = project.twoStorey(); for (const r of p.building.storeys[0].rooms) r.finish = { ...r.finish, floor: 'other' };
    // 45 × 220 c/c 400, 500 kg/m³ at most: 0.045·0.22·9.81·0.42/0.4 = 0.10 kN/m²; wall i1 carries 3.6 m of it: 0.37 kN/m
    const [G] = num(say(m, /strip under wall i1/), /line load ([\d.]+) \+/); if (!(G >= 3.3)) fail(`strip under wall i1: ${G} kN/m dead load (3.0 without the joists, 3.4 with them)`);
    const sum = (x) => x.layout.loadBook.walls.filter((w) => !w.storey).reduce((s, w) => s + w.foot.G, 0), more = sum(m) - sum(model(p)), T = rules.structure.dead_loads.tiles_on_timber;
    const area = project.twoStorey().building.storeys[0].rooms.filter((r) => rules.services.wet_rooms.floor_tiles.includes(r.type)).reduce((s, r) => s + Math.abs(r.poly.reduce((a, q, i) => { const n = r.poly[(i + 1) % r.poly.length]; return a + q[0] * n[1] - q[1] * n[0]; }, 0)) / 2e6, 0);
    if (!(area > 1) || !(more > 0.85 * T * area && more < 1.35 * T * area)) fail(`tiles on ${area.toFixed(1)} m² upstairs bring ${more.toFixed(2)} kN, by hand ${(T * area).toFixed(2)} kN`);
  }],
  ['a post on a wall across the one below: a steel plate spreads it', (fail) => {
    // storeyAndHalf, ridge post 2: 58 kN on 95 × 95 mm of crossing, with 30 mm more on each side 95·155·1.92 = 28 kN; plate c = 87.5 mm, σ = 58 000/(270·95) = 2.26: t = 87.5·√(3·2.26/235) = 14.9 mm
    const m = model(project.storeyAndHalf()), n = m.shapes.filter((d) => /^bearing_plate_cross/.test(d.hardware?.id ?? '')); if (n.length !== 2 || n.some((d) => d.t !== 15)) fail(`${n.length} steel plates, ${n.map((d) => d.t)} mm`);
    if (wall(m, 'i1')?.groups.every((g) => g.N < 50)) fail('the ridge posts are not on wall i1');
  }],
];
