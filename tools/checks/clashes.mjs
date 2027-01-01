// Plans a user may draw in which parts stood in each other or hung loose: the generator finds another place, or says what to change.
import { cat, project, rules, run } from '../lib.mjs';

const opening = (p, id) => [p.building, ...(p.building.storeys ?? [])].flatMap((s) => s.openings ?? []).find((o) => o.id === id);
const model = (name, change) => { const p = project[name](); delete p.site.municipality; change(p, p.building); return run(p, cat, rules).model; };
const internal = (m, fail, name) => { for (const x of m.messages) if (x.type === 'error' && /^check\./.test(x.code)) fail(`${name}: ${x.text}`); };
const part = (m, re) => m.parts.filter((d) => re.test(d.element ?? ''));
const cold = (p, B) => { p.site.windSpeed = 26; p.site.terrain = 'II'; B.buildUps = { ...B.buildUps, exterior: 'wall_unheated_95' }; };
const mono = (B, purlins) => Object.assign(B.roof, { shape: 'mono', pitch: 14, high: 'c1', ...(purlins ? { purlins } : {}) });
/** The inner wall i1 of two storeys without the walls across it, with two wide doors in it. */
const twoDoors = (c1, w1, c2, w2) => model('twoStorey', (p, B) => {
  p.site.snowLoad = 2; B.walls = B.walls.filter((w) => !/^i[2345]$/.test(w.id)); B.openings = B.openings.filter((o) => !/^(p1|d4|d5|d6)$/.test(o.id)); B.rooms = [];
  const d = Object.assign(opening(p, 'd3'), { width: w1, centre: c1 }); B.openings.push({ ...d, id: 'dX', width: w2, centre: c2 });
});

/** @type {[string, (fail: (x: string) => void) => void][]} */
export const checks = [
  ['the upper header of a dormer clear of the wall under it', (fail) => {
    // its top at 5135, the plate of wall j5 up to 4903: 232 mm – glulam 225 deep, not 270
    for (const sk of [3.5, 4.5]) {
      const m = model('storeyAndHalfTie', (p) => { p.site.snowLoad = sk; }), H = part(m, /^roof\/dormer\/k1\/header\//); internal(m, fail, `sk ${sk}`);
      if (!H.length || H.some((d) => Number(d.section.split('x')[1]) > 232)) fail(`sk ${sk}: header ${H.map((d) => d.section)}`);
    }
  }],
  ['a post from above that comes down beside a wall: refused, with what to change; changed so it stands', (fail) => {
    // storeyAndHalf, d22 1400 wide: the studs beside it stand 30 mm off the line of wall i1, whose frame is 95: ±47.5
    const wide = (by) => model('storeyAndHalf', (p) => { p.site.snowLoad = 3; const d = opening(p, 'd22'); d.width += 500; d.centre += by; });
    const a = wide(0), t = a.messages.filter((x) => x.code === 'storey.postWall').map((x) => x.text).join(); internal(a, fail, 'd22 wider');
    if (!/30 mm beside the line of wall i1/.test(t) || !/make opening d22 in wall j3 narrower or move it/.test(t)) fail(`d22 wider: ${t || 'not refused'}`);
    const b = wide(300); internal(b, fail, 'd22 moved'); if (b.messages.some((x) => x.code === 'storey.postWall')) fail('d22 moved 300 mm, as the text says: still refused');
    const c = model('storeyAndHalfPurlins', (p) => { opening(p, 'd24').width += 1100; }); internal(c, fail, 'd24 wider');
    if (!c.messages.some((x) => x.code === 'storey.postWall' && /opening d24/.test(x.text))) fail('d24 wider: not refused');
  }],
  ['a mono-pitch roof on a storey and a half: purlin posts, and a roof that is refused', (fail) => {
    for (const n of ['storeyAndHalf', 'storeyAndHalfPurlins']) {
      const m = model(n, (p, B) => mono(B)); internal(m, fail, n);
      if (!m.messages.some((x) => x.code === 'storey.postWall' && /another number of purlins/.test(x.text))) fail(`${n}: the purlin posts are not refused`);
    }
    const two = model('storeyAndHalf', (p, B) => mono(B, 2)); internal(two, fail, 'two purlins'); if (two.messages.some((x) => x.code === 'storey.postWall')) fail('two purlins, as the text says: still refused');
    for (const n of ['storeyAndHalfAttic', 'storeyAndHalfTie']) {
      const m = model(n, (p, B) => mono(B)); internal(m, fail, n);
      if (!m.messages.some((x) => x.code === 'roof.mono' && x.type === 'error') || !m.messages.some((x) => x.code === 'check.roofless')) fail(`${n}: the refused roof is not said`);
    }
  }],
  ['the short bottom plate between two wide doors is screwed to the king studs', (fail) => {
    const m = twoDoors(-2700, 2400, 100, 2400); internal(m, fail, 'two doors');
    if (m.fixings.filter((f) => /^king stud – bottom plate between two doors/.test(f.label)).length !== 2) fail('not one screw at each end');
  }],
  ['a thin outer wall: backing studs at an inner corner, cross battens of the gable beside an inner wall', (fail) => {
    internal(model('lGableHouse', cold), fail, 'L'); const m = model('storeyAndHalf', cold); internal(m, fail, 'gable');
    // wall j6 at y = 450, frame 70: no batten of the west gable between 415 and 485
    const on = part(m, /^roof\/0\/gableBatten\/0\/\d+\/\d+$/).filter((d) => d.mid[1] - d.length / 2 < 485 && d.mid[1] + d.length / 2 > 415); if (on.length) fail(`${on.length} cross battens through wall j6`);
  }],
  ['the pads beside two neighbouring wide openings that would lie in each other: one pad under both loads', (fail) => {
    // the studs of d3 and dX stand 265 mm apart, pads of 600 under each: overlap 335 mm. Together 6.5 + 22.1 kN on 800 × 800: EPS S100
    // (G + 0.3·Q)/A + the slab: (6.5 + 6.6)/0.64 = 20 kPa and about 8 of the slab and its floor, of 30
    const m = twoDoors(-1500, 2000, 900, 2000), P = m.layout.slab.pads.filter((x) => !x.holdDown), one = P.find((x) => x.both); internal(m, fail, 'pads');
    for (const [i, p] of P.entries()) for (const q of P.slice(i + 1)) if ([0, 1].every((k) => Math.abs(p.at[k] - q.at[k]) < (p.size + q.size) / 2 - 1)) fail(`${p.post} and ${q.post} lie in each other`);
    if (P.length !== 3 || one?.size !== 800 || Math.abs(one.G - 6.5) > 0.2 || Math.abs(one.Q - 22.1) > 0.5) fail(`${P.length} pads, together ${JSON.stringify(one)}`);
    // its middle under the middle of the loads: 16.4 kN at −432 and 12.2 (incl. the wall) at −167
    if (one && Math.abs(one.at[0] + 334) > 15) fail(`the pad at ${one.at[0].toFixed(0)}`);
    const r = m.strength.find((x) => /^Slab: one pad under/.test(x.member)); if (!r?.ok || !(r.utilisation > 0.85)) fail(`one pad: ${r?.utilisation}`);
  }],
  ['a steep roof: the screws of the gable rafter reach the sloping plate under it', (fail) => {
    // 220 / cos 43° = 300.8 mm of rafter, 45 / cos 43° = 61.5 mm of plate under it: a screw of 300 stays in the rafter, 350 ends 49 mm in the plate
    const m = model('storeyAndHalfTie', (p) => { p.building.roof.pitch = 43; }), L = m.fixings.filter((f) => /^gable rafter – top plate of the gable wall/.test(f.label)).map((f) => f.L); internal(m, fail, '43°');
    if (!L.length || L.some((x) => x !== 350)) fail(`screws of ${[...new Set(L)]} mm, 350 expected`);
  }],
  ['a noggin under a sloping ceiling: its brackets checked against their capacity', (fail) => {
    const s = model('storeyAndHalf', () => {}).strength.find((x) => x.member === 'Tops of the bracing interior walls, upper storey'), c = s?.checks.find((x) => /^angle bracket at the end of a noggin over/.test(x.check));
    if (!c || c.limit !== rules.structure.anchors.angle_bracket_shear || !(c.u > 0 && c.u < 1)) fail(`bracket: ${JSON.stringify(c)}`);
  }],
];
