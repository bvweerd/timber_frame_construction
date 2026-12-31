// The load path at the places where it changes hands (docs/structural-review.md, the review of the load path): a beam on a top
// plate, a girder truss on its wall, the pads beside a wide opening, a beam end in the foundation wall, the steel plates on the
// list, the studs of a post, a post in a doorway, the stairs in a wall. Every number worked out by hand.
import { cat, rules, project, run, purlinHouse } from './shared.mjs';
import { acrossEdge, slabTop } from '../../app/js/generate/house/edgeacross.js';
import { onBed } from '../../app/js/structure/elastic.js';

const model = (p) => run(p, cat, rules).model;
const say = (m, re) => m.strength.find((s) => re.test(s.member));
const snow = (p, sk) => { p.site.snowLoad = sk; delete p.site.municipality; return p; };
const items = (m, re) => (m.items ?? []).filter((x) => re.test(x.id));

export const checks = [
  ['the top plate under the ridge beam on an interior wall, and the steel plate over the whole pack', (fail) => {
    // storeyAndHalf: N 58.0 kN, a beam of 190 on 95 deep, 6 studs (270): 58000/(95·(190 + 60)) = 2.44 N/mm² against 1.25·0.8·2.5/1.3 = 1.92 → 127 %;
    // over the pack 58000/(95·330) = 1.85 → 96 %; the plate overhangs 40 with 2.26 N/mm²: t = 40·√(3·2.26/235) = 6.8 mm → 10
    const m = model(project.storeyAndHalf()), r = say(m, /^Top plates under the posts/), c = r?.checks[0];
    if (!r?.ok || Math.abs(c.u - 0.96) > 0.02) fail(`top plate: ${r?.section} ${c?.u}`);
    const n = m.shapes.filter((d) => /^bearing_plate_seat/.test(d.hardware?.id ?? '')); if (n.length !== 2 || n.some((d) => d.t !== 10)) fail(`${n.length} plates of ${n.map((d) => d.t)} mm, 2 of 10`);
    const p = say(model(project.storeyAndHalfPurlins()), /^Top plates under the posts/); if (!(p?.ok && p.utilisation > 0.8 && p.utilisation < 0.9)) fail(`storeyAndHalfPurlins: ${p?.utilisation} (84 % on timber alone)`);
  }],
  ['the bearing length a girder truss needs, for its order', (fail) => {
    // lGableHouse 81.6 kN with the snow of the valley on a plate of 195: 81600/(195·1.92) − 60 = 158 mm; a girder of 90 mm would be at 145 %
    const t = model(project.lGableHouse()).info.find((x) => x.label === 'Truss order, bearing of the girders')?.value, mm = Number(t?.match(/plate asks for (\d+) mm/)?.[1]);
    if (!(mm >= 158 && mm <= 165)) fail(`girder truss: ${t}`);
  }],
  ['the pads beside a wide opening get what comes down on their own side', (fail) => {
    const p = project.twoStorey(), B = p.building; B.walls = B.walls.filter((w) => !['i3', 'i5'].includes(w.id)); B.openings = B.openings.filter((o) => !['i3', 'i5'].includes(o.wall));
    Object.assign(B.openings.find((o) => o.id === 'd3'), { width: 2400, centre: 900 });
    const pads = model(p).layout.slab.pads.filter((x) => /^opening d3/.test(x.post)), [l, r] = ['left', 'right'].map((s) => pads.find((x) => x.post.endsWith(`${s} side`)));
    // the stairs stand on the right half: 1.7 + 7.0 kN left, 3.6 + 14.7 kN right (half each: 2.8 + 10.8, and 118 % in the EPS under the right one)
    // on the right 0.6 m needs (4.6 + 0.3·17.4)/0.36 + 8.1 = 35 kPa of 30: 0.8 m
    if (!(r?.Q - l?.Q > 6) || !(r.size > l.size) || pads.some((x) => !x.ok)) fail(`pads ${JSON.stringify(pads.map((x) => [x.post, x.size, x.Q]))}`);
  }],
  ['the steel plate on the list is as thick as the calculation asks', (fail) => {
    for (const [sk, t] of [[2, 15], [2.5, 20], [3, 25]]) {
      const m = model(snow(project.storeyAndHalf(), sk)), said = m.messages.filter((x) => x.code === 'storey.postCross').map((x) => Number(x.text.match(/× (\d+) mm S235/)?.[1])), l = items(m, /^bearing_plate_cross/);
      // sk 2.5: 315 wide on 95, 66.7 kN: c = 110, σ = 66700/(315·95) = 2.23 → t = 110·√(3·2.23/235) = 18.6 mm → 20
      if (said.some((x) => x !== t) || l.length !== 1 || l[0].id !== `bearing_plate_cross_${t}` || l[0].count !== 2) fail(`snow ${sk}: said ${said}, list ${l.map((x) => `${x.count} ${x.id}`)}`);
    }
  }],
  ['the studs of a post are screwed to each other', (fail) => {
    // ridge post of 6 studs in a wall 2.4 m high: 5 joints, rows every 600
    const m = model(project.storeyAndHalf()), n = m.fixings.filter((f) => f.label === 'post stud – post stud').length, k = m.parts.filter((d) => d.role === 'postStud').length;
    if (!k || n < 2 * k) fail(`${n} screws between ${k} post studs`);
  }],
  ['a free-standing post keeps out of the way through a door', (fail) => {
    const p = purlinHouse(1), B = p.building; B.walls = B.walls.filter((w) => !['i4', 'i6'].includes(w.id)); B.openings = B.openings.filter((o) => !['i4', 'i6'].includes(o.wall));
    const d = B.openings.find((o) => o.wall === 'i1' && o.kind === 'door'); Object.assign(d, { width: 900, centre: 0 });
    const m = model(p), at = m.layout.slab.pads.find((x) => /^ridge post 2, free/.test(x.post))?.at;
    if (!at || (Math.abs(at[0]) < 450 && Math.abs(at[1]) < 900) || m.messages.some((x) => x.code === 'roof.freePostDoor')) fail(`ridge post at ${at}, the door in y = 0 from −450 to 450`);
  }],
  ['the stairs moved: into a wall said in plain words, no screw beside the trimmer into the air', (fail) => {
    const moved = (dx, dy) => { const p = project.twoStorey(), s = p.building.storeys[0].stairs; s.x0 += dx; s.x1 += dx; s.y0 += dy; s.y1 += dy; return model(p).messages.filter((x) => x.type === 'error'); };
    // the edge 60 from the centre of wall i1, its face at 61: 50 further it lies 51 mm inside
    const a = moved(0, 50); if (a.some((x) => /^check\./.test(x.code)) || !a.some((x) => /lies 51 mm inside wall i1/.test(x.text))) fail(`50 mm into the wall: ${a.map((x) => x.text.slice(0, 120))}`);
    const b = moved(100, 0); if (b.length) fail(`100 mm along it: ${b.map((x) => x.text.slice(0, 120))}`);
  }],
  ['an edge of the slab that nothing carries says how wide it was tried', (fail) => {
    const p = snow(project.lHouse(), 3.5); p.building.foundation = { ...p.building.foundation, ground: 'silt' };   // 50 kPa
    const t = model(p).messages.find((x) => x.code === 'strength.foundation' && x.type === 'error')?.text ?? ''; if (!/no width up to 1200 mm/.test(t)) fail(t || 'no error');
  }],
  ['the slab edge under a heavy post: bars at the top across it and deeper stone', (fail) => {
    // Hetényi, a load at the end of a long strip: p = 2·λ·q, λ = (k/4EI)^¼ = (60/(4·15500·1000·300³/12))^¼ = 8.10·10⁻⁴ per mm: as if on 1/(2λ) = 617 mm
    const x = acrossEdge(rules, { B: 6000, at: 0, q: 20 }); if (Math.abs(x.wide - 617) > 12) fail(`${x.wide.toFixed(0)} mm, 617 by hand`);
    // ø12 c/c 200 at 54 mm: 565·435 = 246 kN/m, a = 14.7 mm: 246·(54 − 7.4) = 11.5 kNm/m; shear 0.035·2^1.5·5·54 = 26.7 kN/m
    const t = slabTop(rules, 200); if (Math.abs(t.m - 11.5) > 0.1 || Math.abs(t.v - 26.7) > 0.2) fail(`bars c/c 200: ${t.m.toFixed(1)} kNm/m, ${t.v.toFixed(1)} kN/m`);
    // a girder truss of 92 kN beside the inward corner at sk 3.5: the mesh holds 0.26 m level, 301 % in the ground
    for (const k of ['lHouse', 'lGableHouse']) {
      const m = model(snow(project[k](), 3.5)), e = say(m, /^Slab: thickened edge/), S = m.layout.slab, row = S.ground.bars.rows.find((r) => r.kind === 'edge_top');
      if (!e?.ok || !/at the heavy posts bars/.test(e.section)) fail(`${k}: ${e?.section} ${e?.utilisation}`);
      if (!row?.n || !(row.length > S.edge[0]) || !S.ground.heavy || !m.steps.some((s) => /at the heavy posts ø12/.test(s))) fail(`${k}: bars ${JSON.stringify(row)}, stone ${JSON.stringify(S.ground.heavy)}`);
    }
  }],
  ['a corner of the slab edge: the bed under two crossing strips is there once', (fail) => {
    // four sides of 3 m on a very stiff beam settle evenly: p = q·L / (L − B), with B = 300 half the bed of each at both ends: 10·3/2.7 = 11.1 kN/m
    const side = { L: 3000, points: [], segs: [{ u0: 0, u1: 3000, G: 10, Q: 0 }], thin: [{ u0: 0, u1: 300, f: 0.5 }, { u0: 2700, u1: 3000, f: 0.5 }] };
    const [r] = onBed([side, side, side, side], { EI: 1e16, k: 1, ring: true }), p = Math.max(...r.pG); if (Math.abs(p - 11.11) > 0.05) fail(`${p.toFixed(2)} kN/m, 11.11 by hand`);
    const e = say(model(project.storeyAndHalfTie()), /^Slab: thickened edge/); if (!e?.ok) fail(`storeyAndHalfTie: ${e?.section} ${e?.utilisation}`);
  }],
  ['the end of a floor beam in its pocket of the foundation wall', (fail) => {
    const crawl = (p) => { p.building.foundation = { kind: 'crawl' }; return p; }, ends = (m) => m.strength.filter((s) => /^Crawl space: ends of the floor beam/.test(s.member));
    // blocks 290 less the sill 145 = 145 deep; f_k 2.0/2.7 = 0.74 N/mm²: a beam of 90 carries 0.74·90·145 = 9.7 kN there, 8.9 kN → 92 %
    const a = ends(model(crawl(project.crawlHouse()))); if (!a.length || a.some((s) => !s.ok || /cast block/.test(s.section) || Math.abs(s.utilisation - 0.92) > 0.02)) fail(`crawlHouse: ${a.map((s) => s.section)}`);
    // under wall i1 of the two-storey house 13.2 kN on 115 × 145: 0.79 N/mm², 107 %: a cast block, 13200/(590·290) = 0.08
    const b = model(crawl(project.twoStorey())), w = ends(b).find((s) => /under wall i1/.test(s.member)); if (!w?.ok || !/cast block/.test(w.section) || !b.shapes.some((d) => d.name === 'Cast block under a beam end')) fail(`twoStorey: ${w?.section}`);
  }],
];
