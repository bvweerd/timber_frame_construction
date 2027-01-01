// The gables above the wall plate under a sloping ceiling on a ridge beam: they stand between the room and the outside, so
// they are insulated as the gables of an insulated storage attic (practice): mineral wool between the gable studs, level
// cross battens on edge inside them with a second layer of wool, the vapour barrier and plasterboard. The battens run
// between the ridge beam, the purlins and their posts, and frame the gable windows.
import { uValue } from '../../physics/thermal.js';
import { pieces, windowBattens } from './warmframe.js';
import { extent, refOf } from './plan.js';
import { ROLE } from '../../core/roles.js';

/** Where a level line at z lies in the polygons [[c, z], …] (convex): the intervals along c. */
function level(polys, z) {
  return polys.flatMap((q) => {
    const cs = q.flatMap(([c, y], i) => { const [d, w] = q[(i + 1) % q.length]; return (y - z) * (w - z) <= 0 && Math.abs(w - y) > 0.01 ? [c + ((d - c) * (z - y)) / (w - y)] : Math.abs(y - z) < 0.01 ? [c] : []; });
    return cs.length > 1 ? [[Math.min(...cs), Math.max(...cs)]] : [];
  });
}

/** The free runs of a batten 45 high at z: inside the polygons at its underside and with room for the ceiling over it, clear of the bands. */
function runs(polys, z, bands) {
  const A = level(polys, z + 0.5), B = level(polys, z + 45 + 50), both = A.flatMap(([p, q]) => B.map(([u, v]) => [Math.max(p, u), Math.min(q, v)])).filter(([p, q]) => q > p).sort((x, y) => x[0] - y[0]), out = [];
  for (const r of both) { const l = out.at(-1); if (l && r[0] - l[1] < 1) l[1] = Math.max(l[1], r[1]); else out.push([...r]); }
  return bands.reduce((rs, [u, v]) => rs.flatMap(([p, q]) => [[p, Math.min(q, u)], [Math.max(p, v), q]].filter(([x, y]) => y - x > 0)), out);
}

/** Where inner walls along the ridge come up to the ceiling within the battens (an outer wall thinner than gable studs and battens): bands [c0, c1]. */
function wallsIn(h, R, E, dir, thick) {
  return (h.walls ?? []).filter((w) => !w.exterior && w.top).flatMap((w) => {
    const A = R.F.ac(w.a), B = R.F.ac(w.b), l = refOf(w); if (Math.abs(A[1] - B[1]) >= 1) return [];
    const sg = Math.sign(B[0] - A[0]), near = Math.min(...extent(w, l).map((u) => dir * (A[0] + sg * u - E)));
    return near > thick - 1 || near < -200 ? [] : [[A[1] - l.t / 2 - 5, A[1] + l.t / 2 + 5]];
  });
}

/**
 * One gable (end e of strip g.s). @param {any} h @param {any} R @param {any} g @param {number} e
 * @param {number[][][]} polys the exposed gable without its windows ([c, z]) @param {number} m2 its area @param {any[]} wins its windows (roofgable.js) @param {any} out roof output: out.steps for the energy balance
 */
export function warmGable(h, R, g, e, polys, m2, wins, out) {
  const { b } = h, { s } = g, A = R.A, dir = e ? -1 : 1, E = e ? s.a1 : s.a0, of = `roof/${s.id}/${s.ends[e] ? 'step' : 'gable'}/${e}/`;
  const all = b.parts.filter((d) => (d.role === ROLE.gableStud || d.role === ROLE.gableTrimmer) && d.element?.startsWith(of)).map((d) => {
    const v = [...d.bottom, ...d.top].map((p) => [...R.F.ac(p), p[2]]), r = (i) => [Math.min(...v.map((p) => p[i])), Math.max(...v.map((p) => p[i]))];
    return { a: r(0), c: r(1), z: r(2) };
  });
  if (!all.length) return;
  const depth = ({ a }) => (e ? E - a[0] : a[1] - E);
  // how deep the studs are, and so the second layer (to about the depth of the wall below); where they are shallower (flat
  // studs over a lower roof strip) the battens are that much deeper, so that the lining is one plane
  const deep = Math.round(Math.max(...all.map(depth))), studs = all.map((d) => ({ ...d, deep: Math.round(depth(d)) })), D2 = [95, 70, 45].find((d) => deep + d <= 195) ?? 45, wool = [195, 170, 145, 120, 95, 70, 45].find((t) => t <= deep) ?? 45;
  const sec = `45x${D2}`, max = b.cat.maxLengthOf('structural', sec) - 2 * b.cat.endTrim - b.cat.kerf, x0 = E + dir * deep;
  const o = { groups: ['structural'], role: ROLE.batten, origin: 'rule:roof.crossBatten' }, screw = { through: D2, receive: deep, penetration: Math.min(60, deep - 10), type: deep > 45 && D2 > 45 ? ['structural_screw_8', 'structural_screw_6'] : ['structural_screw_6', 'structural_screw_5', 'structural_screw_8'] }, el = `roof/${s.id}/gableBatten/${e}`;
  const bands = [...(R.strip.get(s.id)?.lines ?? []).map((l) => { const w = Math.max(l.beam.width, ...l.posts.map((p) => p.pd ?? 0)) / 2 + 5; return [l.c - w, l.c + w]; }), ...(g.keep ?? []), ...wallsIn(h, R, E, dir, deep + D2)];
  const zs = polys.flat().map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const kind = (d) => { const D = deep + D2 - d, x = E + dir * d; return { d, D, x, sec: `45x${D}`, lo: Math.min(x, x + dir * D), hi: Math.max(x, x + dir * D), screw: d === deep ? screw : { through: D, receive: d, penetration: Math.min(60, d - 10), type: D > 45 ? ['structural_screw_8', 'structural_screw_6'] : 'structural_screw_6' } }; };
  b.begin(`Insulated gable of roof strip ${s.id + 1}`, `cross battens ${sec.replace('x', ' × ')} on edge c/c 600 inside the gable studs, mineral wool between them`);
  for (let z = z0, k = 0; z < z1 - 100; z += 600, k++) {
    const keep = [...bands, ...wins.filter((w) => z + 45 > w.z0 - 50 && z < w.z1 + 50).map((w) => [w.c0 - 47, w.c1 + 47])];
    for (const [i, [p, q]] of runs(polys, z, keep).entries()) {
      const here = studs.filter((d) => d.z[0] < z + 5 && d.z[1] > z + 40).map((d) => ({ c: (d.c[0] + d.c[1]) / 2, deep: d.deep })).sort((x, y) => x.c - y.c), inside = here.filter((x) => x.c > p && x.c < q);
      // the parts of the run with studs of one depth
      const parts = inside.reduce((l, x) => { const t = l.at(-1); if (t?.deep === x.deep) t.on.push(x.c); else l.push({ deep: x.deep, on: [x.c] }); return l; }, /** @type {any[]} */ ([]));
      for (const [n, t] of parts.entries()) { t.p = n ? (parts[n - 1].on.at(-1) + t.on[0]) / 2 : p; if (n) parts[n - 1].q = t.p; t.q = q; }
      for (const [j, [u, v, K, at]] of parts.flatMap((t) => { const K = kind(t.deep); return pieces(t.p + 5, t.q - 5, t.on, K.d === deep ? max : b.cat.maxLengthOf('structural', K.sec) - 2 * b.cat.endTrim - b.cat.kerf).map((r) => [...r, K, t.on]); }).entries()) {
        const on = at.filter((c) => c > u + 20 && c < v - 20), zi = z + (j % 2 ? 45 : 0);
        if (v - u < 150 || !on.length) continue;
        A.box('Cross batten of the gable', K.sec, [K.lo, u, zi], [K.hi, v, zi + 45], { ...o, element: `${el}/${k}/${i}${j ? `/${j}` : ''}`, note: 'level, on edge inside the gable studs, mineral wool between them' });
        for (const c of on) A.screw([K.x + dir * K.D, c, zi + 22.5], [-dir, 0, 0], { ...K.screw, label: 'cross batten – gable stud' });
      }
    }
  }
  // the framing of a window is 95 deep in deeper studs too: its battens reach from there to the same plane
  const Dw = deep > 95 ? deep + D2 - 95 : D2, deeper = Dw !== D2;
  for (const w of wins) windowBattens(A, w, deeper ? E + dir * 95 : x0, dir, Dw, { o, sec: `45x${Dw}`, screw: deeper ? { ...screw, through: Dw, receive: 95, penetration: 60, type: 'structural_screw_8' } : screw, e, el, foot: h.H, head: { through: Dw + Math.max(0, (deeper ? 95 : deep) - 45), receive: 45, type: ['structural_screw_8', 'structural_screw_6', 'structural_screw_5'] } });   // (the header stands on the outside of the framing)
  b.end();
  for (const q of polys) b.shape({ name: 'Insulation in the gable', role: ROLE.insulation, poly: q.map(([c, z]) => A.p(Math.min(E, x0 + dir * D2), c, z)), n: R.F.along, axis: [0, 0, 1], t: deep + D2, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
  b.quantity(`mineral_wool_${wool}`, m2 * 0.92, 'between the studs of the gables above the wall plate');
  b.quantity(`mineral_wool_${D2}`, m2 * 0.92, 'between the cross battens of the gables above the wall plate');
  b.quantity('vapour_barrier_pe', m2, 'inside the gables above the wall plate, lapped onto that of the wall and the sloping ceiling');
  b.quantity('gypsum_13', m2, 'inside the gables above the wall plate');
  const M = h.rules.physics.materials, Rsi = h.rules.physics.surface.Rsi.wall, framed = (name, d) => ({ name, d, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / 600, lambdaFrame: M.timber.lambda });
  const layers = [framed(`gable studs + mineral wool ${wool}`, wool), framed(`cross battens ${sec} + mineral wool ${D2}`, D2), { name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true }, { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu }];
  if (!(out.steps ?? []).some((x) => x.name === 'Gables above the wall plate')) b.step('inside', 'Gables above the wall plate, from the inside once the house is closed: mineral wool between the gable studs, level cross battens on edge c/c 600 inside them and round the gable windows, the second layer of mineral wool between them; the vapour barrier lapped onto that of the walls and the sloping ceiling and taped; the plasterboard after the airtightness test.');
  const U = uValue(layers, { Rsi, Rse: Rsi }).U, name = 'Gables above the wall plate', same = (out.steps ??= []).find((x) => x.name === name && Math.abs(x.U - U) < 1e-6);
  if (same) same.A += m2; else out.steps.push({ A: m2, U, name, detail: `gable studs 45 × ${deep} + cross battens 45 × ${D2}, mineral wool` });
}
