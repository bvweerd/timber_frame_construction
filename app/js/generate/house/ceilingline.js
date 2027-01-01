// Where the interior walls stop under the roof: the line of the ceiling over a wall, flat, sloping or under a tie.
import { CLEAR, stripRoof, underside } from './roofplan.js';
import { beamTop } from './ridgebeam.js';
import { refOf } from './plan.js';

/**
 * The top of an interior wall under a sloping ceiling (a storey and a half): along the wall from u = −500 to its
 * length + 500, the underside of the ceiling (rafters − battens − plasterboard) and under the ridge beam its
 * underside; local z above zBase. A polyline [[u, z]] (a vertical step where the beam begins), or null.
 */
export function ceilingLine(h, R, w, zBase, off = 41) {
  const over = R.ok ? stripsAlong(h, R, w) : [];
  if (over.length < 2) return lineUnder(h, R, w, zBase, off);
  // a wall along the ridge under more than one roof strip: flat under each, down to the lower ceiling as far as the wall above that roof is deep
  const lines = over.map((x) => lineUnder(h, R, w, zBase, off, x.s));
  if (lines.every((l) => !l)) return null;     // a knee wall as high as the storey: an ordinary wall
  const tops = over.map((x, i) => ({ ...x, z: lines[i]?.[0][1] ?? h.levels.at(-1).H })), deep = R.tie ? CLEAR.wall + 45 + 13 : 2 * 95 + 13, out = [[-500, tops[0].z]];
  for (let i = 1; i < tops.length; i++) {
    const p = tops[i - 1], q = tops[i], u = q.u0 + (Math.abs(p.z - q.z) < 1 ? 0 : p.z > q.z ? -deep : deep);
    if (Math.abs(p.z - q.z) >= 1) out.push([u, p.z], [u, q.z]);
  }
  return [...out, [w.len + 500, tops.at(-1).z]];
}

/** The roof strips a wall along the ridge runs under, in its own direction, each from u0 on (at least 150 mm of the wall). */
function stripsAlong(h, R, w) {
  const A = R.F.ac(w.a), B = R.F.ac(w.b), sg = Math.sign(B[0] - A[0]);
  if (Math.abs(A[1] - B[1]) >= 1 || w.exterior) return [];
  return h.strips.filter((s) => A[1] > s.c0 - 1 && A[1] < s.c1 + 1).map((s) => ({ s, u0: (sg > 0 ? s.a0 - A[0] : A[0] - s.a1), u1: (sg > 0 ? s.a1 - A[0] : A[0] - s.a0) }))
    .filter((x) => Math.min(x.u1, w.len) - Math.max(x.u0, 0) > 150).sort((p, q) => p.u0 - q.u0);
}

/** That line under one roof strip: the one over the middle of the wall, or `one`. */
function lineUnder(h, R, w, zBase, off, one = null) {
  if (R.ok && R.tie) return tieLine(h, R, w, zBase, off, one);
  if (!R.ok || !R.ridgeBeam) return null;
  const A = R.F.ac(w.a), B = R.F.ac(w.b), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const s = one ?? h.strips.find((x) => mid[0] > x.a0 - 1 && mid[0] < x.a1 + 1 && mid[1] > x.c0 - 1 && mid[1] < x.c1 + 1), info = s && R.strip.get(s.id);
  if (!s || !(info?.beam || info?.ok)) return null;
  // collar ties (collar.js ridgeCollar): the wall stops at the flat ceiling under them, except under a post of a beam
  const cap = info.collar ? underside(s, h.H, R.tan)(s.c0) + R.lift + info.collar.zu : Infinity;
  const zU = (c) => Math.min(underside(s, h.H, R.tan)(c) + R.lift, cap);
  // the low parts under the ridge beam and the purlins: as wide as the beam, or as the studs under its post when they
  // are wider (the top plate under the beam runs over the whole pack, a step of the ceiling line beside the beam). A
  // beam that only passes over the wall (no post of it here, the wall across it): 20 mm under the beam (it may
  // deflect), a stud wider on each side with a backing stud under each end of the low part.
  const across = Math.abs(A[1] - B[1]) >= 1;
  const beams = info.lines.flatMap((l) => {
    const names = new Set(l.posts.map((p) => p.name)), mine = (w.posts ?? []).filter((p) => names.has(p.wall)), pack = Math.max(0, ...mine.map((p) => 2 * p.half)), steel = Math.max(0, ...mine.map((p) => p.steel ?? 0));   // the steel plate between (seatplate.js)
    if (info.collar && !pack) return [];
    const free = across && !pack, bw = free ? l.beam.width + 90 : Math.max(l.beam.width, pack), name = `${l.kind === 'ridge' ? 'the ridge beam' : `purlin ${l.letter}`} (passes over)`;
    if (free && !w.backing.some((j) => j.wall === name)) w.backing.push({ u: Math.abs(l.c - A[1]), half: bw / 2, wall: name });
    return [{ c: l.c, bw, zb: beamTop(s, h, R, l.c, l.beam.width) - l.beam.depth - (free ? 20 : steel), vertex: !free }];
  });
  const under = (c) => beams.find((x) => Math.abs(c - x.c) < x.bw / 2 - 0.5);
  const z = (c, at = c) => { const m = under(c); return (m ? m.zb : zU(at) - 41) - zBase; };
  if (!across) {
    // flat over the whole thickness of the wall: clear of the rafters over its lower face too (a thick wall under a steep roof)
    const t = refOf(w).t / 2, flat = Math.min(z(A[1]), ...[-t, t].map((d) => (under(A[1] + d)?.zb ?? zU(A[1] + d)) - zBase - 2));
    return [[-500, flat], [w.len + 500, flat]];
  }
  const flat = cap < Infinity ? [s.c0 + (cap - zU(s.c0)) / R.tan, s.c1 - (cap - zU(s.c0)) / R.tan] : [];
  const sg = Math.sign(B[1] - A[1]), uOf = (c) => (c - A[1]) * sg, cOf = (u) => A[1] + sg * u;
  const cs = [A[1] - sg * 500, B[1] + sg * 500, ...flat, ...beams.flatMap((x) => [...(x.vertex ? [x.c] : []), x.c - x.bw / 2, x.c + x.bw / 2])].map(uOf).sort((p, q) => p - q);
  const out = [];
  for (const u of cs) {
    const edge = beams.some((x) => Math.abs(Math.abs(cOf(u) - x.c) - x.bw / 2) < 0.5);
    if (!edge) { out.push([u, z(cOf(u))]); continue; }
    // a vertical step: the side before the edge, then the side after it (along the wall)
    out.push([u, z(cOf(u - 1), cOf(u))], [u, z(cOf(u + 1), cOf(u))]);
  }
  return out.filter((p, i) => i === 0 || Math.abs(p[0] - out[i - 1][0]) > 0.01 || Math.abs(p[1] - out[i - 1][1]) > 0.01);
}

/**
 * Under a tie roof: the top of a wall of the upper storey along the underside of the rafters less off (the ceiling,
 * for an interior wall; 0 for a gable wall, which carries the gable rafter); an interior wall never lower than 150 mm (two plates and
 * a short stud where the roof comes down to the floor).
 */
function tieLine(h, R, w, zBase, off, one = null) {
  // a dormer: its front wall flat at its height, its cheeks up to the trimmer (as a gable wall up to the rafter)
  if (w.dormerFront) return [[-500, w.frontHeight], [w.len + 500, w.frontHeight]];
  if (w.cheek) off = 0;
  // on a plan of more than one roof strip: the strip over the wall; at a step (a wall between two strips) under the lower of both
  const A = R.F.ac(w.a), B = R.F.ac(w.b), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], over = one ? [one] : h.strips.filter((x) => mid[0] > x.a0 - 1 && mid[0] < x.a1 + 1 && mid[1] > x.c0 - 1 && mid[1] < x.c1 + 1);
  const min = off ? 150 : 0, tops = (over.length ? over : [h.strips[0]]).map((s) => {
    // under collar ties an interior wall runs up to the flat ceiling under them (a gable wall on to the rafters)
    const Rs = stripRoof(R, s), zR = underside(s, h.H, R.tan), cap = off && Rs.collar ? h.H + Rs.collar.zu : Infinity, dc = (min + off + zBase - h.H) / R.tan;
    return { zU: (c) => Math.min(zR(c), cap), cs: [...(cap < Infinity ? [s.c0 + (cap - h.H) / R.tan, s.c1 - (cap - h.H) / R.tan] : [(s.c0 + s.c1) / 2]), s.c0 + dc, s.c1 - dc] };
  });
  const z = (c) => Math.max(min, Math.min(...tops.map((x) => x.zU(c))) - off - zBase);
  // along the ridge: flat; a knee wall (as high as the storey) is an ordinary wall with its plates in stock lengths
  // (its level top plate stays clear of the rafters over its lower face)
  if (Math.abs(A[1] - B[1]) < 1) {
    const t = refOf(w).t / 2, flat = off ? Math.min(z(A[1]), Math.max(min, Math.min(...[-t, t].flatMap((d) => tops.map((x) => x.zU(A[1] + d)))) - zBase - 2)) : z(A[1]);
    const H = h.levels.at(-1).H;
    return Math.abs(z(A[1]) - H) < 10 || Math.abs(flat - H) < 5 ? null : [[-500, flat], [w.len + 500, flat]];
  }
  const sg = Math.sign(B[1] - A[1]), uOf = (c) => (c - A[1]) * sg;
  // (where the lower roof comes down from its ridge the two lines part: a corner there too)
  const cs = [A[1] - sg * 500, B[1] + sg * 500, ...tops.flatMap((x) => x.cs)].filter((c) => (c - A[1]) * sg >= -500 && (B[1] - c) * sg >= -500);
  const line = [...new Set(cs.map((c) => Math.round(uOf(c))))].sort((p, q) => p - q).map((u) => [u, z(A[1] + sg * u)]);
  // at a step: a corner of the higher roof is none of this line (it would cut the top plate between two studs)
  return tops.length < 2 ? line : line.filter((p, i) => { const l = line[i - 1], r = line[i + 1]; return !l || !r || Math.abs(l[1] + ((r[1] - l[1]) * (p[0] - l[0])) / (r[0] - l[0]) - p[1]) > 1; });
}
