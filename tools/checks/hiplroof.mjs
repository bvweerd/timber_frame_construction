// The hip roof on an L-shaped plan (vinkelhus, generate/house/hipl.js and roofsurface.js).
import { cat, rules, project, run, snowCases } from './shared.mjs';

/** The true area of a flat 3D polygon: half the length of the summed cross products. */
function polyArea(P) {
  const s = [0, 0, 0];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; s[0] += p[1] * q[2] - p[2] * q[1]; s[1] += p[2] * q[0] - p[0] * q[2]; s[2] += p[0] * q[1] - p[1] * q[0]; });
  return Math.hypot(...s) / 2;
}

/** The plan area of a polygon offset outward by d with only right angles: A + P·d + (convex − reflex corners)·d². */
function grown(P, d) {
  const A = Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const L = P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  return A + L * d + 4 * d * d;
}

/**
 * The reference house with wings: [x0, x1, how far out, 1 north or -1 south]. The walls inside stay; openings of a wall that
 * is cut up go, each wing gets a window in its end.
 */
export function winged(wings, roof) {
  const p = project.lHouse(), B = p.building, [X0, X1, Y0, Y1] = [-6000, 6000, -5000, 5000], P = [];
  P.push([X0, Y0]);
  for (const [a, b, d] of wings.filter((w) => w[3] < 0)) P.push([a, Y0], [a, Y0 - d], [b, Y0 - d], [b, Y0]);
  P.push([X1, Y0], [X1, Y1]);
  for (const [a, b, d] of wings.filter((w) => w[3] > 0).reverse()) P.push([b, Y1], [b, Y1 + d], [a, Y1 + d], [a, Y1]);
  P.push([X0, Y1]);
  const one = P.filter((q, i) => Math.hypot(q[0] - P[(i + 1) % P.length][0], q[1] - P[(i + 1) % P.length][1]) > 1);
  const pts = one.filter((q, i) => { const o = one.at(i - 1), r = one[(i + 1) % one.length]; return Math.abs((q[0] - o[0]) * (r[1] - q[1]) - (q[1] - o[1]) * (r[0] - q[0])) > 1; });
  const inner = B.walls.filter((w) => !w.exterior && w.id !== 'i7'), ids = new Set(inner.map((w) => w.id));
  B.walls = [...pts.map((a, i) => ({ id: `e${i}`, a, b: pts[(i + 1) % pts.length], exterior: true })), ...inner];
  B.openings = B.openings.filter((o) => ids.has(o.wall));
  const wall = (y) => B.walls.find((w) => w.exterior && Math.abs(w.a[1] - y) < 1 && Math.abs(w.b[1] - y) < 1);
  wings.forEach(([, , d, k], i) => { const w = wall(k > 0 ? Y1 + d : Y0 - d); if (w && !B.openings.some((o) => o.wall === w.id)) B.openings.push({ id: `v${i}`, wall: w.id, kind: 'window', centre: 0, width: 1200, height: 1300, sill: 800 }); });
  B.openings.push({ id: 'dd', wall: B.walls.find((w) => w.exterior && Math.abs(w.a[0] - X1) < 1 && Math.abs(w.b[0] - X1) < 1).id, kind: 'door', centre: 0, width: 1000, height: 2100 });
  B.rooms = B.rooms.filter((r) => r.id !== 'r7');
  Object.assign(B.roof, roof);
  return p;
}
export const T = [[-4000, 3000, 5000, 1]], U = [[-6000, -1800, 5000, 1], [1800, 6000, 5000, 1]], CROSS = [[-4000, 3000, 5000, 1], [-4000, 3000, 4500, -1]], ODD = [[-6000, -1000, 5000, 1], [0, 6000, 4500, -1]];
export const HIP = { shape: 'hip', pitch: 22 }, VALLEY = { shape: 'gable', lRoof: 'valley', pitch: 27 };

/** The two-storey house with a wing of both storeys on its north side, a load-bearing wall across its opening. */
function twoStoreyL(roof) {
  const p = project.twoStorey(), B = p.building, [X0, X1, Y0, Y1] = [-5700, 5700, -3600, 3600], xw = X0 + 3900, yw = Y1 + 3900;
  const pts = [[X0, Y0], [X1, Y0], [X1, Y1], [xw, Y1], [xw, yw], [X0, yw]];
  for (const [S, suf] of [[B, ''], [B.storeys[0], '2']]) {
    const old = S.walls.find((w) => w.exterior), inner = S.walls.filter((w) => !w.exterior), ids = ['south', 'eastx', 'north', 'wingE', 'wingN', 'westx'].map((x) => x + suf);
    S.walls = [...pts.map((a, i) => ({ ...old, id: ids[i], a, b: pts[(i + 1) % 6] })), ...inner, { ...inner[0], id: `opening${suf}`, a: [X0, Y1], b: [xw, Y1], loadBearing: true, buildUp: 'interior_95' }];
    const known = new Set(S.walls.map((w) => w.id)); S.openings = S.openings.filter((o) => known.has(o.wall) && !/^north/.test(o.wall));
  }
  Object.assign(B.roof, { structure: 'trusses', trussSupport: 'eaves' }, roof); delete B.roof.loft;
  return p;
}

export const checks = [
  ['roof with a wing over two storeys', (fail) => {
    // the girder at the inner corner stands on a post at the end of the upper wall, and that on the wall below it
    for (const roof of [HIP, VALLEY]) {
      const m = run(twoStoreyL(roof), cat, rules).model, name = `two storeys, ${roof.shape}`;
      if (m.exception) { fail(`${name}: ${m.exception}`); continue; }
      for (const x of m.messages) if (x.type === 'error') fail(`${name}: ${x.text}`);
      if (m.parts.some((d) => d.name === 'Post (free-standing)')) fail(`${name}: a free-standing post where a wall stands under the girder`);
      if (m.shapes.filter((d) => /^Valley flashing/.test(d.name)).length !== (roof === VALLEY ? 2 : 1)) fail(`${name}: not the valleys of the wing`);
    }
  }],
  ...Object.entries({ T, U, cross: CROSS, 'wings on opposite sides': ODD }).map(([what, wings]) => [`roof with wings: ${what}`, (fail) => {
    for (const roof of [HIP, VALLEY]) {
      const name = `${what}, ${roof.shape}`, p = winged(wings, roof), m = run(p, cat, rules).model, ov = p.building.roof.overhang, a = (roof.pitch * Math.PI) / 180, gable = roof.shape === 'gable';
      if (m.exception) { fail(`${name}: ${m.exception}`); continue; }
      // a hip roof over a cross has no eaves left under the ridge of the main roof: the way up is the roofer's, and it says so
      const cross = what === 'cross' && !gable;
      if (cross && !m.messages.some((x) => x.code === 'roof.ladder')) fail(`${name}: no word on the way up to the roof`);
      for (const x of m.messages) if (/^(roof|strength|material|overlap)/.test(x.code ?? '') && x.type !== 'info' && !(cross && x.code === 'roof.ladder')) fail(`${name}: [${x.type}] ${x.text}`);
      if (!gable) {
        const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((t, d) => t + polyArea(d.bottom), 0) / 1e6, want = grown(m.layout.outline, ov) / 1e6 / Math.cos(a);
        if (Math.abs(area - want) > 0.5) fail(`${name}: ${area.toFixed(1)} m² of covering, ${want.toFixed(1)} expected`);
      }
      // an inner corner of the plan is a valley: from the eaves to the ridge of the wing; under gables also the side of a
      // wing in line with the end of the main roof
      const inner = m.layout.outline.length / 2 - 2 + (gable ? wings.flatMap((w) => [w[0], w[1]]).filter((x) => Math.abs(x) === 6000).length : 0), valleys = m.shapes.filter((d) => /^Valley flashing/.test(d.name)).length;
      if (valleys !== inner) fail(`${name}: ${valleys} valleys, ${inner} inner corners`);
      const count = (id) => m.items.filter((x) => x.id.startsWith(`${id}:`)).reduce((t, x) => t + x.count, 0);
      if (gable && count('gable_truss') !== 2 + wings.length) fail(`${name}: ${count('gable_truss')} gable trusses`);
      if (gable && count('girder_truss') !== wings.length) fail(`${name}: ${count('girder_truss')} girders`);
      if (!gable && count('hip_girder_truss') !== 2 + 2 * wings.length) fail(`${name}: ${count('hip_girder_truss')} girders`);
      if (m.info.filter((x) => /^Truss order, wing/.test(x.label)).length !== wings.length) fail(`${name}: not an order for each wing`);
      if (m.layout.roofRects.filter((r) => r.wing).length !== wings.length) fail(`${name}: not every wing on the roof plan`);
    }
  }]),
  ['a roof with wings refused with the reason', (fail) => {
    for (const [name, wings, roof, want] of [
      ['wings too close', [[-6000, -500, 5000, 1], [500, 6000, 5000, 1]], HIP, /apart/],
      ['a short wing', [[-4000, 3000, 1500, 1]], HIP, /stands out only/],
      ['a wing wider than the main roof', [[-6000, 5000, 5000, 1]], HIP, /wider than the main roof/],
      ['a stepped wing', [[-6000, -2000, 5000, 1], [-2000, 3000, 4000, 1]], VALLEY, /plan with wings/],
    ]) { const m = run(winged(wings, roof), cat, rules).model; if (m.exception || !m.messages.some((x) => x.type === 'error' && want.test(x.text))) fail(`${name}: not refused ${m.exception ?? m.messages.filter((x) => x.type === 'error').map((x) => x.text).join(' | ')}`); }
  }],
  ['hip roof on an L', (fail) => {
    // the L template from light to heavy snow and at two pitches: no errors or warnings; the covering as large as the
    // plan over the overhangs / cos; valley flashing over the length of the valley, ridge caps over ridges and hips;
    // lay-on trusses for the valley and the girder of the wing; every top chord under the roof boarding
    const make = (pitch) => (f = (p) => p) => { const p = project.lHouse(); p.building.roof.pitch = pitch; f(p); return p; };
    for (const pitch of [22, 30]) {
      for (const [sk, p] of snowCases(make(pitch), [1.0, 3.5], [])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`L hip roof ${pitch}° at ${sk}: [${m.type}] ${m.text}`);
      const p = make(pitch)(), m = run(p, cat, rules).model, R = p.building.roof, a = (R.pitch * Math.PI) / 180;
      const ov = R.overhang ?? 500, plan = grown(m.layout.outline, ov) / 1e6;
      const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((t, d) => t + polyArea(d.bottom), 0) / 1e6;
      if (Math.abs(area - plan / Math.cos(a)) > 0.5) fail(`L hip roof ${pitch}°: ${area.toFixed(1)} m² of covering, ${(plan / Math.cos(a)).toFixed(1)} expected`);
      // one valley from the inner corner of the eaves to the ridge of the wing, as long in 3D as the plan run / cos of its slope
      const valley = m.quantities.get('valley_flashing')?.amount ?? 0;
      if (valley < 4 || valley > 9) fail(`L hip roof ${pitch}°: ${valley.toFixed(1)} m of valley flashing`);
      if (![...m.parts, ...m.shapes].some((d) => /Lay-on truss/.test(d.name))) fail(`L hip roof ${pitch}°: no lay-on trusses (påstolar)`);
      const eaves = Math.min(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.bottom.map((q) => q[2])));
      const top = Math.max(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.top.map((q) => q[2])));
      for (const d of m.shapes.filter((x) => x.role === 'trussTopChord')) if (Math.max(...d.top.map((q) => q[2])) > top + 5) { fail(`L hip roof ${pitch}°: a top chord over the roof (${d.name})`); break; }
      if (eaves > 3000) fail(`L hip roof ${pitch}°: the eaves at ${Math.round(eaves)} mm`);
    }
  }],
  ['gable roof on an L with a valley', (fail) => {
    // the L under crossing gable roofs from light to heavy snow: no errors or warnings; the covering as large as the plan
    // grown by the eaves and verge overhangs / cos; two valleys, one of them where the side of the wing runs on in line with the gable; gable trusses at the three gable ends; barge boards; a
    // girder for the wing; stepped strips stay the default of a gable roof on an L
    for (const [sk, p] of snowCases(() => project.lGableHouse(), [1.0, 3.5], [])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`L gable roof at ${sk}: [${m.type}] ${m.text}`);
    // from about sk 4 the drift in the valley is too much for a truss c/c 600 on a plate of 195: the error names it
    const hard = project.lGableHouse(); hard.site.snowLoad = 4.5; delete hard.site.municipality;
    if (!run(hard, cat, rules).model.messages.some((x) => x.type === 'error' && /^Strength: Truss on the top plate/.test(x.text))) fail('L gable roof at sk 4.5: the bearing of the trusses under the drift is not reported');
    const p = project.lGableHouse(), m = run(p, cat, rules).model, R = p.building.roof, a = (R.pitch * Math.PI) / 180, ov = R.overhang, ovG = R.gableOverhang ?? Math.min(ov, 300);
    // main 12 × 10 m with the verge at the west end, the eaves overhang at the east end (in line with the wing); wing 7 × 5 m
    const plan = ((12000 + ovG + ov) * (10000 + 2 * ov) + (7000 + 2 * ov) * (5000 - ov + ovG)) / 1e6;
    const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((t, d) => t + polyArea(d.bottom), 0) / 1e6;
    if (Math.abs(area - plan / Math.cos(a)) > 0.5) fail(`L gable roof: ${area.toFixed(1)} m² of covering, ${(plan / Math.cos(a)).toFixed(1)} expected`);
    const units = m.items.filter((x) => x.id.startsWith('gable_truss:')).reduce((t, x) => t + (x.count ?? 1), 0);
    if (units !== 3) fail(`L gable roof: ${units} gable trusses, 3 expected`);
    if (!m.items.some((x) => x.id.startsWith('girder_truss:')) || m.shapes.filter((d) => /^Valley flashing/.test(d.name)).length !== 2) fail('L gable roof: no girder for the wing or not two valley flashings');
    if (!m.shapes.some((d) => /Barge board/.test(d.name))) fail('L gable roof: no barge boards on the gables');
    const q = project.lGableHouse(); delete q.building.roof.lRoof;
    if (run(q, cat, rules).model.parts.some((d) => /Lay-on/.test(d.name))) fail('L gable roof: a valley without lRoof');
  }],
];
