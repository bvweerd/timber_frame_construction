// The roof of a house (docs/plan.md §7.6): per roof strip (roofplan.js) a gable roof on
//   - trusses (*takstolar*, default): drawn and ordered by span from the truss maker (W truss c/c 1200, a gable truss
//     with studs at an exposed gable), a truss anchor at each bearing; the truss maker designs them on the loads given;
//   - or rafters on a glulam ridge beam (*ås*) on posts: rafters and beam sized by calculation, posts on the gables
//     (double studs below) or on a wall across the ridge.
// Above: roof boarding (*råspont*), underlay, the covering on its battens, fascia and barge boards, eaves ventilation;
// under trusses a ceiling of battens (*glespanel*), vapour barrier, plasterboard and loose-fill insulation (cold attic),
// under rafters a sloping (vaulted) ceiling insulated between the rafters.
import { frameOf, underside, tributary, trussSpacing } from './roofplan.js';
import { spacedPositions, reportHeader } from '../layout.js';
import { sizeMember, sizeHeader } from '../../structure/members.js';
import { postOverOpening } from './openings.js';
import { continuousBeam } from '../../structure/continuous.js';
import { studPack } from '../../structure/timber.js';
import { wallAbove } from './storey.js';
import { norm, rad, add, mul } from '../../core/geometry.js';
import { axes } from '../../core/builder.js';
import { prepareTie, tieRafters } from './tieroof.js';
import { heelCladding, SITE, prepareSiteTruss, siteTrusses } from './sitetruss.js';
import { buildLoft, loftKind } from './loft.js';
import { warmAttic } from './warmattic.js';
import { coldCeiling } from './ceilingtie.js';

const TIMBER = '#d8b878';

/** Everything the roof needs before the walls are framed: geometry, checks and, for a ridge beam, its posts. */
export function prepareRoof(h) {
  const { project, rules, b, H } = h, roof = project.building.roof, HR = rules.framing.house_roof;
  const F = frameOf(roof.ridge ?? 'x'), A = axes(b, { u: F.along, v: F.across });
  const pitch = roof.pitch, tan = Math.tan(rad(pitch)), ca = Math.cos(rad(pitch));
  const cov = HR.coverings[roof.covering];
  const R = { F, A, pitch, tan, ca, cov, HR, roof, ov: roof.overhang, ovG: roof.gableOverhang ?? Math.min(roof.overhang, 300), ok: true };
  if (!cov) { b.message('error', `Roof covering ${roof.covering} is not in rules/framing.yaml (house_roof.coverings).`, 'roof.covering'); R.ok = false; return R; }
  if (pitch < cov.min_pitch) b.message('error', `Roof: ${roof.covering.replace(/_/g, ' ')} needs a pitch of at least ${cov.min_pitch}° (product data); this roof has ${pitch}°.`, 'roof.pitch');
  if (h.stripError) { b.message('error', `Roof: ${h.stripError}. Only gable roofs over strips along the ridge are generated so far; change the ridge direction or the plan.`, 'roof.shape'); R.ok = false; return R; }
  R.ridgeBeam = roof.structure === 'ridge_beam';
  R.tie = roof.structure === 'rafter_tie';
  R.siteBuilt = roof.structure === SITE;
  // one storey: the ceiling joists are the ties (ceilingtie.js), the attic above cold
  R.coldTie = R.tie && !h.tie && !!h.ceilingTie;
  // an insulated storage attic (warmattic.js): only under a one-storey tie roof with collar ties
  R.warm = loftKind(roof.loft) === 'warm' && project.heated;
  if (R.warm && !(R.coldTie && roof.collar)) { b.message('error', 'Roof: an insulated storage attic (isolerat förråd) is built under rafter pairs with collar ties on a one-storey house (Roof structure: rafter pairs, collar ties); choose that, or the cold storage loft.', 'roof.loft'); R.warm = false; }
  if (R.tie && !h.tie && !R.coldTie) { if (!h.ceilingTieTried) b.message('error', 'Rafters with the floor as tie (sparrtak) are generated for one storey (the ceiling joists as ties) or a storey and a half (knee walls) on a rectangular plan so far; choose trusses or the ridge beam.', 'roof.tie'); R.ok = false; return R; }
  // rafters rest on the top plate with their underside through the outside of the cladding (clear of the wall);
  // trusses bear on the top plate with their heel (drawn through the outside top edge of the framing)
  const ext = h.walls.find((w) => w.exterior);
  R.lift = R.ridgeBeam && ext ? -Math.min(...ext.layers.map((l) => l.p)) * tan : 0;
  // site-built trusses with a raised heel (sitetruss.js): the whole roof is lifted by the heel at the wall line
  // a raised heel: site-built trusses (sitetruss.js) or factory trusses ordered with it (the truss maker designs the
  // heel; drawn as a heel post at each end) – the whole roof is lifted by the heel at the wall line
  const trussed = R.siteBuilt || (!R.ridgeBeam && !R.tie);
  R.heel = trussed ? roof.heel ?? 0 : 0;
  if (R.heel > 0) R.lift = R.heel;
  if (R.coldTie) R.lift = h.ceilingTie.foot;     // a raised foot: the heel blocks lift the rafters over the wall
  else if ((roof.heel ?? 0) > 0) b.message('info', `Roof: a raised heel of ${roof.heel} mm is for trusses only; this roof is drawn without it.`, 'roof.heel');
  const HF = rules.structure.site_truss.heel;
  if (trussed && !R.siteBuilt && R.heel > 0 && (R.heel < HF.min_mm || R.heel > HF.max_mm)) { b.message('error', `Trusses: a raised heel of ${R.heel} mm – choose 0 (none) or ${HF.min_mm}–${HF.max_mm} mm (practice, rules site_truss.heel; higher heels need bracing out of the truss plane).`, 'roof.heel'); R.ok = false; }
  if (R.tie) prepareTie(h, R, h.ceilingTie ?? h.levels?.[0]?.floor);
  else if (!R.ridgeBeam) {
    const T = HR.truss;
    if (pitch < T.min_pitch || pitch > T.max_pitch) b.message('error', `Roof: trusses are made for pitches of ${T.min_pitch}–${T.max_pitch}° (truss makers); this roof has ${pitch}°.`, 'roof.pitch');
    R.hT = Number(T.top_chord.split('x')[1]);
    if (R.siteBuilt) {
      if (roof.trussSupport === 'interior') b.message('error', 'Site-built trusses are designed for a free span from eaves to eaves so far; set the truss support to "eaves to eaves" or choose factory trusses for a support on an interior wall.', 'roof.siteTruss');
      prepareSiteTruss(h, R);
    } else {
      if (roof.trussSupport === 'interior') trussSupports(h, R);
      for (const s of h.strips) if (s.c1 - s.c0 > T.max_span_mm) b.message('error', `Roof: a truss span of ${Math.round(s.c1 - s.c0)} mm is more than the ${T.max_span_mm} mm truss makers deliver; add a load-bearing wall and ask the truss maker.`, 'roof.span');
    }
  } else ridgeSupports(h, R);
  R.build = (cov.boarding ? Number(cov.boarding.split('x')[0]) : 0) + cov.counter_batten + cov.batten + cov.tile_mm;
  return R;
}

/**
 * Trusses on an interior support (*mellanstöd*): per strip the interior wall of the top storey along the ridge that
 * runs the whole strip, nearest the middle (in its middle half); it becomes load-bearing and carries the reaction of
 * a two-span truss (roofplan.js tributary). The truss maker designs the trusses for it. A strip without such a wall
 * is reported. @param {any} h top storey (with the absolute roof height) @param {any} R
 */
function trussSupports(h, R) {
  const { b } = h;
  for (const s of h.strips) {
    const D = s.c1 - s.c0, cm = (s.c0 + s.c1) / 2;
    const cands = h.walls.filter((w) => !w.exterior && w.userLoadBearing !== false).map((w) => ({ w, A: R.F.ac(w.a), B: R.F.ac(w.b) }))
      .filter(({ A, B }) => Math.abs(A[1] - B[1]) < 1 && A[1] > s.c0 + D / 4 && A[1] < s.c1 - D / 4 && Math.min(A[0], B[0]) < s.a0 + 1 && Math.max(A[0], B[0]) > s.a1 - 1)
      .sort((p, q) => Math.abs(p.A[1] - cm) - Math.abs(q.A[1] - cm));
    if (!cands.length) { b.message('warning', `Roof strip ${s.id + 1}: trusses on an interior support asked for, but no interior wall runs along the whole ridge in the middle half of the span – the trusses span free from eaves to eaves.`, 'roof.trussSupport'); continue; }
    const { w, A } = cands[0];
    s.mid = A[1]; s.midWall = w.id;
    if (!w.loadBearing) b.message('info', `Interior wall ${w.id} carries the trusses of roof strip ${s.id + 1} (mellanstöd): it is load-bearing – its headers and studs are checked with the roof load.`, 'roof.trussSupport');
    w.loadBearing = true;
    // an upper storey: the wall needs a wall under it in the ground storey (the floor is not sized for a line load)
    const lower = h.levels?.[0];
    if (lower && lower !== h && !lower.walls.some((x) => wallAbove(h, x) === w)) b.message('error', `Roof strip ${s.id + 1}: the support wall ${w.id} of the trusses has no wall under it in the ground storey – the floor is not sized for its line load; put a wall under it or let the trusses span free.`, 'roof.trussSupport');
  }
}

/**
 * The top of an interior wall under a sloping ceiling (a storey and a half): along the wall from u = −500 to its
 * length + 500, the underside of the ceiling (rafters − battens − plasterboard) and under the ridge beam its
 * underside; local z above zBase. A polyline [[u, z]] (a vertical step where the beam begins), or null.
 */
export function ceilingLine(h, R, w, zBase, off = 41) {
  if (R.ok && R.tie) return tieLine(h, R, w, zBase, off);
  if (!R.ok || !R.ridgeBeam) return null;
  const A = R.F.ac(w.a), B = R.F.ac(w.b), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const s = h.strips.find((x) => mid[0] > x.a0 - 1 && mid[0] < x.a1 + 1 && mid[1] > x.c0 - 1 && mid[1] < x.c1 + 1), info = s && R.strip.get(s.id);
  if (!s || !info?.beam) return null;
  const zU = (c) => underside(s, h.H, R.tan)(c) + R.lift;
  // the low parts under the ridge beam and the purlins: as wide as the beam, or as the studs under its post when they
  // are wider (the top plate under the beam runs over the whole pack, a step of the ceiling line beside the beam). A
  // beam that only passes over the wall (no post of it here, the wall across it): 20 mm under the beam (it may
  // deflect), a stud wider on each side with a backing stud under each end of the low part.
  const across = Math.abs(A[1] - B[1]) >= 1;
  const beams = info.lines.map((l) => {
    const names = new Set(l.posts.map((p) => p.name)), pack = Math.max(0, ...(w.posts ?? []).filter((p) => names.has(p.wall)).map((p) => 2 * p.half));
    const free = across && !pack, bw = free ? l.beam.width + 90 : Math.max(l.beam.width, pack), name = `${l.kind === 'ridge' ? 'the ridge beam' : `purlin ${l.letter}`} (passes over)`;
    if (free && !w.backing.some((j) => j.wall === name)) w.backing.push({ u: Math.abs(l.c - A[1]), half: bw / 2, wall: name });
    return { c: l.c, bw, zb: beamTop(s, h, R, l.c, l.beam.width) - l.beam.depth - (free ? 20 : 0), vertex: !free };
  });
  const under = (c) => beams.find((x) => Math.abs(c - x.c) < x.bw / 2 - 0.5);
  const z = (c, at = c) => { const m = under(c); return (m ? m.zb : zU(at) - 41) - zBase; };
  if (!across) return [[-500, z(A[1])], [w.len + 500, z(A[1])]];
  const sg = Math.sign(B[1] - A[1]), uOf = (c) => (c - A[1]) * sg, cOf = (u) => A[1] + sg * u;
  const cs = [A[1] - sg * 500, B[1] + sg * 500, ...beams.flatMap((x) => [...(x.vertex ? [x.c] : []), x.c - x.bw / 2, x.c + x.bw / 2])].map(uOf).sort((p, q) => p - q);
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
function tieLine(h, R, w, zBase, off) {
  // a dormer: its front wall flat at its height, its cheeks up to the trimmer (as a gable wall up to the rafter)
  if (w.dormerFront) return [[-500, w.frontHeight], [w.len + 500, w.frontHeight]];
  if (w.cheek) off = 0;
  // under collar ties an interior wall runs up to the flat ceiling under them (a gable wall on to the rafters)
  const s = h.strips[0], zR = underside(s, h.H, R.tan), cap = off && R.collar ? h.H + R.collar.zu : Infinity;
  const zU = (c) => Math.min(zR(c), cap), min = off ? 150 : 0, z = (c) => Math.max(min, zU(c) - off - zBase);
  const A = R.F.ac(w.a), B = R.F.ac(w.b);
  // along the ridge: flat; a knee wall (as high as the storey) is an ordinary wall with its plates in stock lengths
  if (Math.abs(A[1] - B[1]) < 1) return Math.abs(z(A[1]) - h.levels.at(-1).H) < 10 ? null : [[-500, z(A[1])], [w.len + 500, z(A[1])]];
  const sg = Math.sign(B[1] - A[1]), uOf = (c) => (c - A[1]) * sg, dc = (min + off + zBase - h.H) / R.tan;
  const cs = [A[1] - sg * 500, B[1] + sg * 500, ...(cap < Infinity ? [s.c0 + (cap - h.H) / R.tan, s.c1 - (cap - h.H) / R.tan] : [(s.c0 + s.c1) / 2]), s.c0 + dc, s.c1 - dc].filter((c) => (c - A[1]) * sg >= -500 && (B[1] - c) * sg >= -500);
  return [...new Set(cs.map((c) => Math.round(uOf(c))))].sort((p, q) => p - q).map((u) => [u, z(A[1] + sg * u)]);
}

/** A wall across the ridge under the point (a, c) of the strip frame: { w, aw, inward } or null. */
function wallAcross(h, F, a, c) {
  for (const w of h.walls) {
    const P = F.ac(w.a), Q = F.ac(w.b);
    if (Math.abs(P[0] - Q[0]) > 1 || Math.abs(P[0] - a) > 1) continue;
    if (Math.min(P[1], Q[1]) + 300 > c || Math.max(P[1], Q[1]) - 300 < c) continue;
    return w;
  }
  return null;
}

/**
 * The studs under a post on wall w: as many as carry N over their length L (studPack), at least nMin. L: the free
 * length of the studs (mm), by default the wall height of the storey of h less two plates.
 */
export function postStuds(h, w, N, nMin, L) {
  const S = h.rules.structure, frame = w.layers.find((l) => l.kind === 'frame' && (l.role === 'loadbearing' || l.role === 'partition')) ?? w.layers.find((l) => l.kind === 'frame');
  const [ts, depth] = frame.stud.split('x').map(Number);
  if (!N) return nMin;
  return studPack(S, { cls: 'C24', ts, depth, L: L ?? h.H - (h.z ?? 0) - 2 * ts, N, serviceClass: h.loads.serviceClass, duration: S.snow.duration, nMin, nMax: Math.max(nMin, S.post.max_studs) }).n;
}

/**
 * The name of a post: by its line, its place along the beam and the wall it stands on (ridge post 2 on wall j1,
 * purlin post A1 on wall j2). @param {string} [letter] the purlin ('' for the ridge beam)
 */
const postName = (s, i, n, w, strips, letter = '') => `${letter ? 'purlin' : 'ridge'} post ${strips > 1 ? `${s.id + 1}.` : ''}${letter}${i + 1} on wall ${w.id}`;

/** The top of a beam of width bw under the rafters at c: under the lower of its two edges (absolute z). */
const beamTop = (s, h, R, c, bw) => Math.min(underside(s, h.H, R.tan)(c - bw / 2), underside(s, h.H, R.tan)(c + bw / 2)) + R.lift;

/**
 * Ridge beam (and purlins, *åsar*): rafters, beam and purlins by calculation, the supports (posts) along each strip.
 * With purlins (roof.purlins 1 or 2 per side) the rafter runs from the eaves wall over the purlins to the ridge beam,
 * continuous between its joints (structure/continuous.js); the ridge, the purlins and the eaves walls carry its
 * reactions (s.eavesShare for the eaves walls, roofplan.js tributary).
 */
function ridgeSupports(h, R) {
  const { b, rules, loads } = h, S = rules.structure, cat = b.cat, roof = R.roof;
  const struct = (d) => ({ kind: 'solid', width: 45, depth: d, section: `45x${d}`, groups: ['structural'], cls: 'C24' });
  const rafterChoice = roof.rafter ? [Number(String(roof.rafter).split('x')[1])] : R.HR.rafter_depths;
  const glulam = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).sort((p, q) => p[0] * p[1] - q[0] * q[1])
    .map(([w, d]) => ({ kind: 'glulam', width: w, depth: d, section: `${w}x${d}`, groups: ['glulam'], cls: cat.group('glulam')?.strength_class ?? 'GL30c' }));
  const n = R.purlins = Math.max(0, Math.min(2, Math.round(Number(roof.purlins ?? 0)) || 0));
  const purlinChoice = roof.purlinSection ? glulam.filter((g) => g.section === roof.purlinSection) : glulam.filter((g) => g.width >= 90);
  const common = { S, cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass };
  R.strip = new Map();
  for (const s of h.strips) {
    const D = s.c1 - s.c0, cm = (s.c0 + s.c1) / 2, c2 = R.ca * R.ca;
    // the purlins of each side: plan distances from the wall line, at equal spans or moved clear of the openings
    const ds = n ? purlinPlaces(h, R, s, n) : { [-1]: [], [1]: [] };
    // rafter: slope length between its supports, the load normal to it per metre of rafter (plan load × cos² α)
    const size = (joints) => {
      const sides = [-1, 1].map((sd) => rafterSpans([0, ...ds[sd], D / 2], joints[sd]));
      const Lmax = Math.max(...sides.map((x) => x.Lmax));
      const over = n ? { moment: Math.max(...sides.map((x) => x.Mmax)) / Lmax ** 2, shear: Math.max(...sides.map((x) => x.Vmax)) / Lmax, reaction: Math.max(...sides.flatMap((x) => x.R.slice(1, -1))) / Lmax, bearing: Math.min(...purlinChoice.map((g) => g.width)), support: 'the purlin' } : { bearing: 45, support: 'the top plate' };
      const r = sizeMember({ ...common, candidates: rafterChoice.map(struct), L: Lmax / R.ca, load: { g: loads.gRoof * c2, q: loads.snow.s * c2, width: rules.framing.roof.rafter_spacing_mm }, limit: S.deflection.rafter, ...over });
      return { r, sides, Lmax };
    };
    let joints = { [-1]: [], [1]: [] }, sized = size(joints);
    // stock lengths: a rafter in one piece from the eaves to the ridge; over purlins, when it is longer than the
    // stock, in pieces with a butt joint over a purlin (nail plates each side), from the eaves up as long as the stock
    // allows. Plan distances from the wall line: the eaves end −overhang, the purlins, the ridge D / 2.
    const rMaxOf = (r) => cat.maxLengthOf('structural', `45x${r.depth}`) - 2 * cat.endTrim - cat.kerf, piece = (r) => (d0, d1) => (d1 - d0) / R.ca + r.depth * R.tan;
    const cut = (r) => {
      const len = piece(r), rMax = rMaxOf(r), out = { [-1]: [], [1]: [] };
      for (const sd of n ? [-1, 1] : []) for (let d0 = -R.ov; len(d0, D / 2) > rMax;) {
        const next = [...ds[sd]].reverse().find((d) => d > d0 + 1 && len(d0, d) <= rMax);
        if (next == null) break;
        out[sd].push(next); d0 = next;
      }
      return out;
    };
    joints = cut(sized.r);
    if (joints[-1].length || joints[1].length) { sized = size(joints); joints = cut(sized.r); sized = size(joints); }
    const rafter = sized.r, rMax = rMaxOf(rafter), len = piece(rafter), rafterL = len(-R.ov, D / 2);
    const spansText = n ? `, continuous over ${n === 1 ? 'a purlin' : 'two purlins'} per side (spans ${[0, ...ds[-1], D / 2].slice(1).map((d, i, arr) => Math.round(d - (i ? arr[i - 1] : 0))).join(' + ')} mm in plan${ds[-1].some((d, i) => Math.abs(d - ds[1][i]) > 1) ? `; ${[0, ...ds[1], D / 2].slice(1).map((d, i, arr) => Math.round(d - (i ? arr[i - 1] : 0))).join(' + ')} mm on the other side` : ''})` : '';
    report(b, `Rafters, roof strip ${s.id + 1}`, rafter, `45 × ${rafter.depth} C24 c/c ${rules.framing.roof.rafter_spacing_mm}${spansText}`, roof.rafter);
    const longest = Math.max(...[-1, 1].map((sd) => Math.max(...[-R.ov, ...joints[sd]].map((d0, i, arr) => len(d0, arr[i + 1] ?? D / 2)))));
    if (longest > rMax) { b.message('error', `Rafters, roof strip ${s.id + 1}: ${Math.round(rafterL)} mm from the eaves to the ridge – longer than the longest stock length (${rMax} mm)${n ? ', also with butt joints over the purlins' : ''}; choose trusses, a smaller overhang or a narrower house.`, 'roof.rafterLength'); R.strip.set(s.id, { rafter, beam: null }); continue; }
    const nj = joints[-1].length + joints[1].length;
    if (nj) b.message('info', `Rafters, roof strip ${s.id + 1}: ${Math.round(rafterL)} mm from the eaves to the ridge – longer than the stock (${rMax} mm): in pieces with a butt joint over the purlin${nj > 2 ? 's' : ''} and a nail plate each side.`, 'roof.rafterJoint');
    // the reactions of the rafters (mm of plan per mm along the ridge): the eaves walls, the purlins, the ridge beam
    const [lo, hi] = sized.sides;
    if (n) s.eavesShare = [lo.R[0], hi.R[0]];
    // the lines: the ridge beam, then the purlins of each side (A, B on the c0 side from the eaves; C, D on the c1 side)
    const lines = [{ kind: 'ridge', c: cm, letter: '', width: n ? lo.R.at(-1) + hi.R.at(-1) : D / 2, choice: roof.ridgeBeamSection ? glulam.filter((g) => g.section === roof.ridgeBeamSection) : glulam, pinned: roof.ridgeBeamSection, title: 'Ridge beam' }];
    for (const [sd, side] of n ? [[-1, lo], [1, hi]] : []) ds[sd].forEach((d, j) => {
      const letter = 'ABCD'[(sd < 0 ? 0 : n) + j];
      lines.push({ kind: 'purlin', c: sd < 0 ? s.c0 + d : s.c1 - d, letter, width: side.R[j + 1], choice: purlinChoice, pinned: roof.purlinSection, title: `Purlin ${letter}` });
    });
    const planned = lines.map((l) => lineBeam(h, R, s, l, common));
    if (planned.some((x) => !x)) { R.strip.set(s.id, { rafter, beam: null }); continue; }
    for (const l of planned) l.posts = linePosts(h, R, s, l, glulam);
    const ridge = planned[0];
    R.strip.set(s.id, { rafter, beam: ridge.beam, sup: ridge.sup, posts: ridge.posts, lines: planned, joints });
  }
}

/**
 * The rafter of one side as a continuous beam over its supports (plan distances from the wall line, the last the
 * ridge), split at its butt joints: the reactions, the largest shear and moment (q = 1) and the longest span.
 */
function rafterSpans(sup, joints = []) {
  const R = new Array(sup.length).fill(0);
  let Vmax = 0, Mmax = 0, Lmax = 0, i0 = 0;
  for (const i1 of [...joints.map((d) => sup.findIndex((x) => Math.abs(x - d) < 1)), sup.length - 1]) {
    const spans = sup.slice(i0 + 1, i1 + 1).map((x, k) => x - sup[i0 + k]), r = continuousBeam(spans);
    r.R.forEach((x, k) => { R[i0 + k] += x; });
    Vmax = Math.max(Vmax, r.Vmax); Mmax = Math.max(Mmax, r.Mmax); Lmax = Math.max(Lmax, ...spans);
    i0 = i1;
  }
  return { R, Vmax, Mmax, Lmax };
}

/**
 * Where the purlins of a strip go: per side n purlins at equal spans of the rafter in plan, each moved by up to
 * max_shift of a span (steps of shift_step_mm) when its post on a gable wall (or the wall under it in the storey
 * below) would stand in a door or window (clearance_mm); where none is clear, the post stands on a header over the opening (openings.js postOverOpening). Plan distances from the wall line, from the eaves up: { [-1]: [...], [1]: [...] }.
 */
function purlinPlaces(h, R, s, n) {
  const P = h.rules.structure.purlin, D = s.c1 - s.c0, Lp = D / 2 / (n + 1), out = {};
  const steps = [0];
  for (let x = P.shift_step_mm; x <= P.max_shift * Lp + 0.5; x += P.shift_step_mm) steps.push(x, -x);
  // a window in the gable under the end of the purlin is in its way (the purlin would run through its head); a
  // door or window in a wall under a post is not (a header carries the post) but is avoided where it can be
  // the walls across the ridge, gable walls and interior walls, in every storey
  const across = [...new Set([s.a0, s.a1, ...(h.levels ?? [h]).flatMap((lv) => lv.walls).map((w) => [R.F.ac(w.a), R.F.ac(w.b)]).filter(([A, B]) => Math.abs(A[0] - B[0]) < 1 && A[0] > s.a0 + 600 && A[0] < s.a1 - 600).map(([A]) => Math.round(A[0]))])];
  for (const sd of [-1, 1]) out[sd] = [...Array(n)].map((_, j) => {
    const d0 = (j + 1) * Lp, cost = (x) => {
      const c = sd < 0 ? s.c0 + d0 + x : s.c1 - d0 - x, k = across.map((a) => postClash(h, R, { ...s, a0: a, a1: a }, c, P.clearance_mm));
      return k.reduce((t, y) => t + 100 * y.gable + y.wall, 0) + Math.abs(x) / 1e5;
    };
    return d0 + steps.reduce((best, x) => (cost(x) < cost(best) ? x : best), 0);
  });
  return out;
}

/**
 * The doors and windows of the walls across the ridge of strip s (in any storey) that a post at c would stand in or
 * over: { gable: windows in the gable above the wall, wall: doors and windows in the walls, each 1 under its middle
 * and less towards its sides }.
 */
function postClash(h, R, s, c, clear) {
  const out = { gable: 0, wall: 0 };
  for (const lv of h.levels ?? [h]) {
    const list = lv.openingList ?? h.project.building.openings ?? [];
    for (const w of lv.walls) {
      const A = R.F.ac(w.a), B = R.F.ac(w.b);
      if (Math.abs(A[0] - B[0]) > 1 || A[0] < s.a0 - 1 || A[0] > s.a1 + 1 || c < Math.min(A[1], B[1]) || c > Math.max(A[1], B[1])) continue;
      const u = Math.abs(c - A[1]);
      // a door or window: the nearer the post to its middle, the heavier the header (1 in the middle, 0 at the clearance)
      for (const o of list) {
        const x = Math.abs(w.len / 2 + o.centre - u), r = o.width / 2 + clear;
        if (o.wall === w.id && x < r) { if (o.gable) out.gable++; else out.wall += 1 - x / r; }
      }
    }
  }
  return out;
}

/**
 * Can a post at (a, c) on an upper storey go down? A wall of the storey below runs under it, clear of its ends (as
 * index.js postsDown needs). Always on the ground storey.
 */
function carried(h, R, a, c) {
  const lower = h.storey ? h.levels?.[0] : null;
  if (!lower) return true;
  const P = R.F.xy(a, c);
  return lower.walls.some((x) => {
    const r = [P[0] - x.a[0], P[1] - x.a[1]], u = r[0] * x.u[0] + r[1] * x.u[1], off = Math.abs(r[0] * x.u[1] - r[1] * x.u[0]);
    return off < 1 && u > 200 && u < x.len - 200;
  });
}

/**
 * One beam along the ridge at c (the ridge beam or a purlin): the walls across the ridge at both ends carry it, more
 * on inner walls when one span fails; sized by calculation; within the stock lengths, a joint over each inner post.
 * Returns { ...line, beam, sup, ends, inner } or null after an error.
 */
function lineBeam(h, R, s, line, common) {
  const { b, loads } = h, S = h.rules.structure, cat = b.cat, { c, title } = line;
  const ends = [s.a0, s.a1].map((a) => wallAcross(h, R.F, a, c));
  if (ends.some((x) => !x)) { b.message('error', `${title}, roof strip ${s.id + 1}: no wall under the ${ends[0] ? 'end' : 'start'} of the ${line.kind === 'ridge' ? 'ridge beam' : 'purlin'} (${R.F.xy(ends[0] ? s.a1 : s.a0, c).map(Math.round).join(', ')}); choose trusses or put a wall there.`, 'roof.post'); return null; }
  // inner supports: a wall across the ridge under the beam (over a door: on its header), on an upper storey with a
  // wall under the post in the storey below
  const across = h.walls.filter((w) => !w.exterior && !ends.includes(w) && w.userLoadBearing !== false).map((w) => ({ w, a: R.F.ac(w.a)[0] }))
    .filter(({ w, a }) => a > s.a0 + 600 && a < s.a1 - 600 && wallAcross(h, R.F, a, c) === w);
  const inner = across.filter(({ a }) => carried(h, R, a, c)), below = across.filter(({ a }) => !carried(h, R, a, c));
  // the beam fits between the rafters and the wall plate: no deeper than the room under the rafters there
  const room = beamTop(s, h, R, c, 90) - h.H - 100;
  if (line.kind === 'purlin') line = { ...line, choice: line.choice.filter((g) => g.depth <= beamTop(s, h, R, c, g.width) - h.H - 100) };
  if (!line.choice.length) { b.message('error', `${title}, roof strip ${s.id + 1}: no limträ section fits between the rafters and the wall plate there (${Math.round(room)} mm; pitch ${R.pitch}°); choose fewer purlins or a steeper roof.`, 'roof.beam'); return null; }
  // a purlin in a room: first the sections that leave the headroom under it (a wider, shallower one), then any
  const roomy = line.kind === 'purlin' && h.project.heated && !line.pinned ? line.choice.filter((g) => beamTop(s, h, R, c, g.width) - g.depth - (h.z ?? 0) >= S.purlin.min_headroom_mm) : [];
  const pick = (sup) => {
    const spans = sup.slice(1).map((a, i) => a - sup[i]), L = Math.max(...spans), size = (candidates) => sizeMember({ ...common, candidates, L, load: { g: loads.gRoof, q: loads.snow.s, width: line.width }, limit: S.deflection.header, bearing: 90, support: 'the post' });
    const r = roomy.length ? size(roomy) : null;
    return r?.ok ? r : size(line.choice);
  };
  let sup = [s.a0, s.a1], beam = pick(sup);
  const withInner = inner.length ? [s.a0, ...inner.map((x) => x.a).sort((p, q) => p - q), s.a1] : null;
  if (!beam?.ok && withInner) { sup = withInner; beam = pick(sup); }
  else if (withInner && !line.pinned) {
    const alt = pick(withInner);
    if (alt?.ok && alt.width * alt.depth < beam.width * beam.depth) b.message('info', `${title}, roof strip ${s.id + 1}: a post on wall ${inner.map((x) => x.w.id).join(', ')} would allow limträ ${alt.section} instead of ${beam.section} (the wall and the slab under it then carry the post).`, 'roof.beamOption');
  }
  const longest = Math.max(...sup.slice(1).map((a, i) => a - sup[i])), gMax = cat.maxLengthOf('glulam', beam?.section ?? '') - 2 * cat.endTrim - cat.kerf;   // a piece with its end trims fits the stock
  if (longest > gMax) { b.message('error', `${title}, roof strip ${s.id + 1}: a span of ${Math.round(longest)} mm is longer than the longest glulam beam (${gMax} mm); put a wall across the ridge or choose trusses.`, 'roof.beamLength'); return null; }
  // when it fails for want of a wall under a post on an upper storey: where a wall of the storey below would carry it
  let advice = '';
  if (beam && !beam.ok && below.length) {
    const all = [s.a0, ...[...inner, ...below].map((x) => x.a).sort((p, q) => p - q), s.a1], alt = pick(all), at = (x) => R.F.xy(x.a, c).map(Math.round).join(', ');
    advice = ` – a wall of at least ${S.purlin.min_wall_below_mm} mm in the storey below, in line with ${below.length > 1 ? 'walls' : 'wall'} ${below.map((x) => `${x.w.id} under (${at(x)})`).join(' and ')}, would carry ${below.length > 1 ? 'the posts' : 'a post'} there${alt?.ok ? ` (then limträ ${alt.section} passes, spans ${all.slice(1).map((a, i) => Math.round(a - all[i])).join(' + ')} mm)` : ''}`;
  }
  report(b, `${title}, roof strip ${s.id + 1}`, beam, `limträ ${beam?.section} ${beam?.cls}, spans ${sup.slice(1).map((a, i) => Math.round(a - sup[i])).join(' + ')} mm`, line.pinned, advice);
  // a purlin in a room under the sloping ceiling: the headroom under it
  if (line.kind === 'purlin' && beam && h.project.heated) {
    const clear = beamTop(s, h, R, c, beam.width) - beam.depth - (h.z ?? 0), min = S.purlin.min_headroom_mm;
    if (clear < min) b.message('warning', `${title}, roof strip ${s.id + 1}: ${Math.round(clear)} mm above the floor under the purlin – less than ${min} mm headroom (practice); a steeper roof, a shallower purlin or purlins at another place.`, 'roof.purlinHeadroom');
  }
  return { ...line, beam, sup, ends, inner };
}

/** The posts of a beam along the ridge on their walls (a glulam section as wide as the beam, no deeper than the wall frame) and the studs under them (w.posts). */
function linePosts(h, R, s, l, glulam) {
  const { b } = h, { beam, sup, ends, inner, c } = l;
  return sup.map((a, i) => {
    const w = i === 0 ? ends[0] : i === sup.length - 1 ? ends[1] : inner.find((x) => x.a === a).w;
    const frame = w.layers.find((x) => x.kind === 'frame' && (x.role === 'loadbearing' || x.role === 'partition')) ?? w.layers.find((x) => x.kind === 'frame');
    const post = glulam.filter((g) => g.width <= frame.t && g.depth >= (beam?.width ?? 90)).sort((p, q) => p.width * p.depth - q.width * q.depth)[0];
    if (!post) b.message('error', `${l.title}, roof strip ${s.id + 1}: no glulam post fits on wall ${w.id}.`, 'roof.post');
    const pw = post?.width ?? 90, a0 = i === 0 ? s.a0 : i === sup.length - 1 ? s.a1 - pw : a - pw / 2;
    const P = R.F.ac(w.a), ua = Math.abs(c - P[1]);           // along the wall from its start
    const share = ((i > 0 ? a - sup[i - 1] : 0) + (i < sup.length - 1 ? sup[i + 1] - a : 0)) / 2;   // mm of beam on this post
    // the studs: as high as the storey, or – an interior wall up to the sloping ceiling of a storey and a half – up
    // to the underside of the beam
    const N = beam?.load ? (beam.load.uls * share) / 1000 : 0, ts = 45;
    if (w.userLoadBearing === false) b.message('warning', `Wall ${w.id} is marked not load-bearing, but it carries the end of the ${l.kind === 'ridge' ? 'ridge beam' : `purlin ${l.letter}`} (roof strip ${s.id + 1}): it is checked as load-bearing – mark it load-bearing, or choose trusses.`, 'roof.notBearing');
    const L = h.knee && !w.exterior && beam ? beamTop(s, h, R, c, beam.width) - beam.depth - (h.z ?? 0) - 2 * ts : undefined;
    const nS = postStuds(h, w, N, Math.ceil((post?.depth ?? 90) / 45), L);
    const name = postName(s, i, sup.length, w, h.strips.length, l.letter);
    // over a door or window of the wall, or a window in the gable above it: on a header (openings.js)
    const entries = postOverOpening(w, { u: ua, half: (nS * 45) / 2, wall: name, N, G: ((beam?.load?.G ?? 0) * share) / 1e3, Q: ((beam?.load?.Q ?? 0) * share) / 1e3, ...(L ? { L } : {}) }, h.openingList ?? h.project.building.openings ?? [], (x) => postStuds(h, w, x, 2, L), (post?.depth ?? 90) / 2);
    w.posts = [...(w.posts ?? []), ...entries];
    w.loadBearing = w.loadBearing || !w.exterior;
    return { a0, pw, pd: post?.depth ?? 90, section: post?.section, w, name, ...(entries[0].gable ? { gable: entries[0].header, G: entries[0].G, Q: entries[0].Q } : {}) };
  });
}

/** b.strength and a message for a member sized by calculation. */
function report(b, member, r, name, pinned, advice = '') {
  if (!r) return;
  b.strength.push({ kind: 'beam', member, section: name, span: r.L, load: r.load, ok: r.ok, utilisation: r.result?.utilisation, governs: r.result?.governs, checks: r.result?.checks ?? [] });
  const pct = `${Math.round((r.result?.utilisation ?? 0) * 100)} %`;
  if (r.ok) b.message('info', `${member}: ${name}, utilisation ${pct} (${r.result.governs}).`, 'strength.roof');
  else b.message('error', `Strength: ${member} – ${pinned ? `the chosen section ${r.section}` : 'no section'} passes; ${pinned ? 'it' : `the largest, ${r.section},`} reaches ${pct} in ${r.result.governs}${advice}.`, 'strength.roof');
}

/**
 * What the roof framing plan writes on a strip, in plan coordinates: trusses (spacing) or rafters (section, spacing),
 * the ridge beam (section, class, line, spans, joints over the posts) and its posts (number as in the messages, the
 * wall, a glulam post or the studs of a wall that runs up to the beam).
 */
function frameSummary(h, R, s) {
  const rules = h.rules;
  if (R.tie) return { strip: s.id + 1, kind: 'rafter_tie', rafter: `45x${R.tieInfo?.rafter?.depth}`, cls: 'C24', spacing: R.tieInfo?.fl?.spacing ?? R.tieInfo?.spacing, beam: null, posts: [], ...(R.coldTie ? { cold: { joist: `45x${R.tieInfo.fl.depth}`, foot: R.lift ?? 0, z: h.H } } : {}), ...(R.collar ? { collar: { section: `45x${R.collar.depth}`, ceil: R.collar.ceil, bolts: R.collar.bolts, d: R.collar.boltD ?? R.HR.collar.bolt_d, pair: !!R.collar.pair, above: R.coldTie ? Math.round(R.collar.zu + (R.lift ?? 0)) : null } } : {}) };
  if (R.siteBuilt) return { strip: s.id + 1, kind: 'trusses', site: true, spacing: trussSpacing(rules.framing.roof, R.roof), chord: `45x${R.site.get(s.id).ht}`, web: `45x${R.site.get(s.id).hw}` };
  if (!R.ridgeBeam) return { strip: s.id + 1, kind: 'trusses', spacing: rules.framing.roof.truss_spacing_mm, chord: R.HR.truss.top_chord };
  const info = R.strip.get(s.id);
  if (!info?.beam) return { strip: s.id + 1, kind: 'ridge_beam', rafter: `45x${info?.rafter?.depth}`, spacing: rules.framing.roof.rafter_spacing_mm, beam: null, posts: [] };
  const line = (l) => ({ section: l.beam.section, cls: l.beam.cls, line: [R.F.xy(s.a0, l.c), R.F.xy(s.a1, l.c)], joints: l.sup.slice(1, -1).map((a) => R.F.xy(a, l.c)), spans: l.sup.slice(1).map((a, i) => Math.round(a - l.sup[i])), sup: l.sup.map((a) => R.F.xy(a, l.c)) });
  const posts = (l) => l.posts.map((p) => {
    const pk = p.w.posts?.find((x) => x.wall === p.name);
    const frame = p.w.layers.find((x) => x.kind === 'frame' && (x.role === 'loadbearing' || x.role === 'partition')) ?? p.w.layers.find((x) => x.kind === 'frame');
    return { no: p.name.replace(/^(?:ridge|purlin) post (\S+) on wall .*$/, '$1'), wall: p.w.id, at: R.F.xy(p.a0 + p.pw / 2, l.c), post: p.w.top ? null : p.section, studs: pk ? Math.round((2 * pk.half) / 45) : null, stud: frame?.stud };
  });
  const purlins = info.lines.filter((l) => l.kind === 'purlin');
  return {
    strip: s.id + 1, kind: 'ridge_beam', rafter: `45x${info.rafter.depth}`, cls: 'C24', spacing: rules.framing.roof.rafter_spacing_mm,
    beam: line(info.lines[0]),
    ...(purlins.length ? { purlins: purlins.map((l) => ({ letter: l.letter, ...line(l) })) } : {}),
    posts: info.lines.flatMap(posts),
  };
}

/** Build the roof after the walls. Returns what the views need. */
export function buildRoof(h, R, members) {
  const { b, H } = h;
  if (!R.ok) return { rects: [], ridgeHeight: H };
  const out = { rects: [], ridgeHeight: H, area: 0, eaves: 0, ridge: 0, barge: 0, gable: 0 };
  for (const s of h.strips) {
    const zU0 = underside(s, H, R.tan), zU = (c) => zU0(c) + R.lift, cm = (s.c0 + s.c1) / 2;
    const info = R.ridgeBeam ? R.strip.get(s.id) : null;
    const hT = chordDepth(R, s);
    const geo = { s, zU, cm, hT, zT: (c) => zU(c) + hT / R.ca, ext: [s.ends[0] ? 0 : R.ovG, s.ends[1] ? 0 : R.ovG] };
    b.begin(`Roof strip ${s.id + 1}`, R.coldTie ? 'rafters with the ceiling joists as tie (sparrtak)' : R.tie ? 'rafters with the floor as tie (sparrtak)' : R.ridgeBeam ? `rafters on a glulam ridge beam${R.purlins ? ' and purlins (åsar)' : ''}` : R.siteBuilt ? 'site-built trusses (egenbyggda takstolar) c/c 1200' : 'trusses (takstolar) c/c 1200');
    if (R.tie) tieRafters(h, R, geo);
    else if (R.siteBuilt) siteTrusses(h, R, { ...geo, exposed: [0, 1].map((e) => exposure(h, R, geo, e).length > 0) });
    else if (R.ridgeBeam) { if (info.beam) rafterRoof(h, R, geo, info, members); } else trusses(h, R, geo);
    covering(h, R, geo, out);
    b.end();
    if (!R.tie || R.coldTie) gables(h, R, geo, out);   // under a tie roof over a 1½ storey the gable walls run up to the rafters
    const [x0, y0] = R.F.xy(s.a0 - geo.ext[0], s.c0 - R.ov), [x1, y1] = R.F.xy(s.a1 + geo.ext[1], s.c1 + R.ov);
    out.rects.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), ridge: [R.F.xy(s.a0 - geo.ext[0], cm), R.F.xy(s.a1 + geo.ext[1], cm)] });
    out.ridgeHeight = Math.max(out.ridgeHeight, geo.zT(cm) + R.build / R.ca);
  }
  if (R.ridgeBeam) out.rafterDepths = [...R.strip.values()].map((x) => x.rafter.depth);
  if (R.tie) out.rafterDepths = [R.tieInfo.rafter.depth];
  if (R.siteBuilt) Object.assign(out, { trussDrawings: R.siteDrawings ?? [], chord: Math.max(...[...R.site.values()].map((d) => d.hb)), trussSpacing: trussSpacing(h.rules.framing.roof, R.roof) });
  out.frame = h.strips.map((s) => frameSummary(h, R, s));
  for (const o of h.gableList ?? []) if (!o.placed) b.message('error', `Gable window ${o.id} is not in an exposed gable of a roof with rafters on a ridge beam (wall ${o.wall}); a gable window needs a gable wall across the ridge and the ridge-beam roof.`, 'opening.gable');
  if (R.roof.loft) buildLoft(h, R, out);
  ceiling(h, R, out);
  roofQuantities(h, R, out);
  return out;
}

/** Trusses of one strip as drawn shapes; ordered by span; a truss anchor at each bearing. */
function trusses(h, R, g) {
  const { b, H, rules } = h, T = R.HR.truss, { s, zU, cm } = g, D = s.c1 - s.c0, A = R.A;
  const hb = Number(T.bottom_chord.split('x')[1]), tw = Number(T.web.split('x')[1]), cE = R.ov;
  const xs = spacedPositions(s.a0, s.a1, 45, rules.framing.roof.truss_spacing_mm);
  const shape = (name, a, pts) => b.shape({ name, poly: pts.map(([c, z]) => A.p(a, c, z)), n: R.F.along, axis: norm(A.d(0, pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])), t: 45, colour: TIMBER, layer: 'framing', kg: 0 });
  const bar = (name, a, p, q) => {
    const d = norm([0, q[0] - p[0], q[1] - p[1]]), n = [-d[2] * tw / 2, d[1] * tw / 2];
    shape(name, a, [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]);
  };
  const exposed = [0, 1].map((e) => exposure(h, R, g, e).length > 0);
  xs.forEach((a, i) => {
    const gable = (i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]);
    if (R.lift > 0) {
      // raised heel: the bottom chord full length, at each end a heel post up to the top chord and a diagonal from its
      // top down to the bottom chord (a post alone is a mechanism, rules site_truss.heel); the truss maker designs it
      const HL = rules.structure.site_truss.heel, run = Math.max(HL.diagonal_min_run_mm, HL.diagonal_run * (R.heel - hb));
      for (const [e, d] of [[s.c0 + hb / 2, 1], [s.c1 - hb / 2, -1]]) bar('Truss heel diagonal', a, [e, zU(e) - tw / 2], [e + d * run, H + hb]);
      shape('Truss bottom chord', a, [[s.c0, H], [s.c1, H], [s.c1, H + hb], [s.c0, H + hb]]);
      for (const [c0, c1] of [[s.c0, s.c0 + hb], [s.c1 - hb, s.c1]]) shape('Truss heel post', a, [[c0, H + hb], [c1, H + hb], [c1, zU(c0 === s.c0 ? c0 : c1)], [c0, zU(c0 === s.c0 ? c0 : c1)]]);
    } else shape('Truss bottom chord', a, [[s.c0, H], [s.c1, H], [s.c1 - hb / R.tan, H + hb], [s.c0 + hb / R.tan, H + hb]]);
    for (const sd of [-1, 1]) {
      const ce = sd < 0 ? s.c0 - cE : s.c1 + cE;
      shape('Truss top chord', a, [[ce, zU(ce)], [cm, zU(cm)], [cm, zU(cm) + R.hT / R.ca], [ce, zU(ce) + R.hT / R.ca]]);
    }
    // W (Fink) webs: from the third points of the bottom chord to the quarter points of the top chords and the ridge
    const q1 = s.c0 + D / 4, q3 = s.c1 - D / 4, t1 = s.c0 + D / 3, t2 = s.c1 - D / 3;
    for (const [p, q] of [[[t1, H + hb], [q1, zU(q1)]], [[t1, H + hb], [cm, zU(cm)]], [[t2, H + hb], [cm, zU(cm)]], [[t2, H + hb], [q3, zU(q3)]]]) bar('Truss web', a, p, q);
    if (gable) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar('Gable truss stud', a, [c, H + hb], [c, zU(c)]);
    for (const c of [s.c0 + 60, s.c1 - 60, ...(s.mid != null ? [s.mid] : [])]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, both bearings' });
    const mid = s.mid != null ? `, on an interior support (mellanstöd) ${Math.round(s.mid - s.c0)} mm from the eaves` : '';
    const span = Math.round(D), note = `roof strip ${s.id + 1}: span ${span} mm (outside of the framing)${mid}, pitch ${R.pitch}°, eaves overhang ${R.ov} mm, c/c ${rules.framing.roof.truss_spacing_mm}`;
    b.unit(gable ? 'gable_truss' : 'roof_truss', span, 1000, note, `span ${span} mm, ${R.pitch}°`);
  });
  if (R.heel > 0) heelCladding(h, R, g, R.heel, xs.length);   // wind barrier and cladding on over the heel posts
  const L = h.loads;
  const midNote = s.mid != null ? `, on an interior support (mellanstöd): wall ${s.midWall}, ${Math.round(s.mid - s.c0)} mm from the eaves (two spans; the support carries ${(tributary(h.walls.find((w) => w.id === s.midWall), h.strips, R.roof, rules.framing.roof) / 1000).toFixed(2)} m of roof)` : '';
  b.infoLine(`Truss order, roof strip ${s.id + 1}`, `${xs.length} trusses (W), span ${Math.round(D)} mm${midNote}, pitch ${R.pitch}°, overhang ${R.ov} mm${R.lift > 0 ? `, raised heel ${R.heel} mm (underside of the top chord above the top plate at the outside of the framing)` : ''}, c/c ${rules.framing.roof.truss_spacing_mm}; loads: snow sk ${L.sk} kN/m² (s = ${L.snow.s.toFixed(2)}), roof ${(h.rules.structure.dead_loads.roof[R.roof.covering]).toFixed(2)} kN/m² of roof, ceiling ${h.project.heated ? h.rules.structure.dead_loads.ceiling.insulated : 0} kN/m², safety class ${L.safetyClass}. The truss maker designs the trusses.`);
}

/** Rafters on a ridge beam on posts; studs in the exposed gables. */
function rafterRoof(h, R, g, info, members) {
  const { b, H, rules } = h, { s, zU, cm } = g, A = R.A, hr = info.rafter.depth, bw = info.beam.width, bd = info.beam.depth;
  const zb = zU(cm - bw / 2);                                       // top of the beam: under the rafters at its faces
  const STRUCT = { groups: ['structural'] };
  if (zb - bd < H + 200) b.message('error', `Ridge beam, roof strip ${s.id + 1}: limträ ${info.beam.section} does not fit under the ridge (pitch ${R.pitch}°); choose trusses or a steeper roof.`, 'roof.beam');
  // the windows in the exposed gables first: a post over one stands on its header (p.zFoot)
  const winsAt = [0, 1].map((e) => (s.ends[e] ? [] : gableWindows(h, R, g, e)));
  // the ridge beam and the purlins (åsar) on their posts: each beam under the lower edge of the rafters over it
  const purlins = info.lines.filter((l) => l.kind === 'purlin');
  for (const l of info.lines) {
    const ridge = l.kind === 'ridge', c = l.c, lw = l.beam.width, ld = l.beam.depth, zt = ridge ? zb : Math.min(zU(c - lw / 2), zU(c + lw / 2));
    l.sup.slice(1).forEach((a1, i) => {
      const a0 = l.sup[i];
      if (ridge) A.box('Ridge beam', l.beam.section, [a0, cm - bw / 2, zb - bd], [a1, cm + bw / 2, zb], { groups: ['glulam'], origin: 'rule:roof.ridgeBeam', element: `roof/${s.id}/ridgeBeam/${i}` });
      else A.box('Purlin', l.beam.section, [a0, c - lw / 2, zt - ld], [a1, c + lw / 2, zt], { groups: ['glulam'], origin: 'rule:roof.purlin', element: `roof/${s.id}/purlin/${l.letter}/${i}`, note: 'joints over the posts' });
    });
    const what = ridge ? 'ridge beam' : 'purlin';
    for (const p of l.posts) {
      // an interior wall that runs up to the sloping ceiling carries the beam on its post studs and top plate
      if (p.w.top) {
        for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * lw / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `wall ${p.w.id} – ${what}` });
        continue;
      }
      const zf = p.zFoot ?? H;
      A.box(ridge ? 'Ridge post' : 'Purlin post', p.section ?? '90x135', [p.a0, c - p.pd / 2, zf], [p.a0 + p.pw, c + p.pd / 2, zt - ld], { groups: ['glulam'], origin: 'rule:roof.post', element: ridge ? `roof/${s.id}/post/${Math.round(p.a0)}` : `roof/${s.id}/purlinPost/${l.letter}/${Math.round(p.a0)}` });
      for (const dc of [-1, 1].map((k) => (k * Math.min(p.pd, lw)) / 4)) {
        A.screw([p.a0 + p.pw / 2, c + dc, zf + 40], [0, 0, -1], { through: 40, receive: p.zFoot ? 90 : 45, penetration: 40, type: 'structural_screw_6', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${p.zFoot ? 'gable window header' : 'top plate'} (toe screws + angle brackets)` });
        A.screw([p.a0 + p.pw / 2, c + dc, zt - ld - 40], [0, 0, 1], { through: 40, receive: ld, penetration: 100, type: 'structural_screw_8', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what} (toe screws + angle brackets)` });
      }
      for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * p.pd / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what}` });
    }
  }
  const xs = spacedPositions(s.a0, s.a1, 45, rules.framing.roof.rafter_spacing_mm);
  for (const a of xs) for (const sd of [-1, 1]) {
    const ce = sd < 0 ? s.c0 - R.ov : s.c1 + R.ov, lo = (c) => zU(c), up = (c) => zU(c) + hr / R.ca;
    // the rafter from the eaves to the ridge, in pieces with a butt joint over a purlin when it is longer than the stock
    const cuts = [ce, ...(info.joints?.[sd] ?? []).map((d) => (sd < 0 ? s.c0 + d : s.c1 - d)), cm];
    const hak = purlins.length ? '; over each purlin a shallow notch (hak, ≤ 1/4 of the depth) or a wedge for a full bearing' : '';
    cuts.slice(1).forEach((c1, k) => {
      const c0 = cuts[k], first = k === 0, last = k === cuts.length - 2;
      A.part('Rafter', `45x${hr}`, [[a, c0, lo(c0)], [a, c1, lo(c1)], [a, c1, up(c1)], [a, c0, up(c0)]], [1, 0, 0], [0, -sd * R.ca, R.tan * R.ca], { ...STRUCT, origin: 'rule:roof.rafter', element: `roof/${s.id}/rafter/${Math.round(a)}/${sd}${cuts.length > 2 ? `/${k}` : ''}`, length: Math.abs(c1 - c0) / R.ca + hr * R.tan, angleA: R.pitch, angleB: 90 - R.pitch, note: `plumb cuts; ${first ? 'seat on the top plate' : 'butt joint over the purlin'}, ${last ? 'on the ridge beam at the ridge' : 'butt joint over the purlin'}${hak}` });
    });
    for (const c of cuts.slice(1, -1)) for (const side of [0, 1]) b.hardware({ id: 'nail_plate', pos: A.p(a + side * 45, c, zU(c) + hr / R.ca / 2), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, -sd * R.ca, R.tan * R.ca), size: [160, 100, 1.5], label: 'nail plate', note: 'butt joint of the rafter over the purlin' });
    const cw = sd < 0 ? s.c0 + 25 : s.c1 - 25, cr = cm + sd * 20;
    A.screw([a + 22.5, cw, up(cw)], [0, 0, -1], { through: hr / R.ca + (zU(cw) - H), receive: 45, penetration: 40, type: 'structural_screw_8', label: 'rafter – top plate (+ rafter anchor)' });
    A.screw([a + 22.5, cr, up(cr)], [0, 0, -1], { through: hr / R.ca + (zU(cr) - zb), receive: bd, penetration: 80, type: 'structural_screw_8', label: 'rafter – ridge beam' });
    for (const l of purlins.filter((x) => Math.sign(x.c - cm) === sd)) {
      const zt = Math.min(zU(l.c - l.beam.width / 2), zU(l.c + l.beam.width / 2)), jointed = cuts.slice(1, -1).some((c) => Math.abs(c - l.c) < 1);
      for (const c of jointed ? [l.c - 22, l.c + 22] : [l.c]) A.screw([a + 22.5, c, up(c)], [0, 0, -1], { through: hr / R.ca + (zU(c) - zt), receive: l.beam.depth, penetration: 80, type: 'structural_screw_8', label: 'rafter – purlin' });
    }
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, sd < 0 ? s.c0 + 60 : s.c1 - 60, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each rafter to the top plate' });
  }
  // studs in the exterior gables under the end rafters, clear of the post
  for (const e of [0, 1]) {
    if (s.ends[e]) continue;
    const a = e === 0 ? xs[0] : xs[xs.length - 1], posts = info.lines.map((l) => ({ c: l.c, p: l.posts[e === 0 ? 0 : l.posts.length - 1] }));
    const wins = winsAt[e];
    for (const o of wins) gableWindow(h, R, g, a, o, hr, e);
    for (let c = s.c0 + 300; c < s.c1 - 200; c += 600) {
      const c0 = c - 22.5, c1 = c + 22.5;
      if (posts.some(({ c: pc, p }) => c1 > pc - p.pd / 2 - 10 && c0 < pc + p.pd / 2 + 10)) continue;
      if (wins.some((o) => c1 > o.c0 - 45 * o.jacks - 55 && c0 < o.c1 + 45 * o.jacks + 55)) continue;
      const zt = Math.min(zU(c0), zU(c1));
      if (zt - H < 150) continue;
      A.part('Gable stud', '45x95', [[a, c0, H], [a, c1, H], [a, c1, zU(c1)], [a, c0, zU(c0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, origin: 'rule:roof.gableStud', element: `roof/${s.id}/gable/${e}/${Math.round(c)}`, length: Math.max(zU(c0), zU(c1)) - H, note: 'top cut sloping under the rafter' });
      A.screw([a + 22.5, c, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – top plate (toe screws)' });
      A.screw([a + 22.5, c, zU(c) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
    }
  }
  if (s.ends.some(Boolean) && [0, 1].some((e) => s.ends[e] && exposure(h, R, g, e).length)) b.message('warning', `Roof strip ${s.id + 1}: the part of its gable above the lower roof next to it is drawn and counted, not framed; it needs a beam or a gable truss – ask the structural engineer.`, 'roof.step');
}

/**
 * Windows in the gable of a storey and a half (`gable: true` on an opening of a gable wall of the top storey): above
 * the top plate of the wall, under the sloping ceiling. In the frame of the strip: { o, c0, c1, z0, z1 }.
 */
function gableWindows(h, R, g, e) {
  const { b, H } = h, { s, zU } = g, a = e === 0 ? s.a0 : s.a1, out = [];
  for (const o of h.gableList ?? []) {
    const w = h.walls.find((x) => x.id === o.wall);
    if (!w) continue;
    const P = [w.a[0] + w.u[0] * (w.len / 2 + o.centre), w.a[1] + w.u[1] * (w.len / 2 + o.centre)], [aw, c] = R.F.ac(P);
    if (Math.abs(aw - a) > 1) continue;
    o.placed = true;
    const c0 = c - o.width / 2, c1 = c + o.width / 2, z0 = H, z1 = H + (o.height ?? 1200);
    const posts = (R.strip.get(s.id)?.lines ?? []).map((l) => ({ c: l.c, p: l.posts[e === 0 ? 0 : l.posts.length - 1], ridge: l.kind === 'ridge', title: l.title, under: Math.min(zU(l.c - l.beam.width / 2), zU(l.c + l.beam.width / 2)) - l.beam.depth }));
    // a post over the window (linePosts → openings.js postOverOpening) stands on a header that carries it, with a
    // king (trimmer) stud and jack studs each side, as many as the studs under them in the wall below
    const on = posts.filter(({ p }) => p.gable === o.id), S = h.rules.structure;
    // the header runs under the whole post: jack studs out to its faces
    const minJacks = Math.max(1, ...(w.posts ?? []).filter((x) => x.wall.includes(`(beside gable window ${o.id},`)).map((x) => Math.round((2 * x.half) / 45) - 1),
      ...on.map(({ c: pc, p }) => Math.ceil(Math.max(c0 - (pc - p.pd / 2), pc + p.pd / 2 - c1, 0) / 45)));
    const hd = on.length ? sizeHeader({ S, cat: b.cat ?? h.b.cat, choice: 'auto', opening: o.width, wallDepth: 95, ts: 45, minJacks, load: { g: 0, q: 0, width: 0 }, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, points: on.map(({ c: pc, p }) => ({ u: pc - c0, G: p.G ?? 0, Q: p.Q ?? 0 })) }) : null;
    const j = hd ? hd.jacks : 0, depth = hd?.depth || 95;
    if (Math.min(zU(c0 - 45 * (j + 1)), zU(c1 + 45 * (j + 1))) < z1 + depth + 50) { b.message('error', `Gable window ${o.id}: its head at ${Math.round(z1 - H)} mm above the wall plate does not fit under the sloping roof there${hd ? ` with the header that carries the ${on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')}` : ''}; make it lower or move it to the middle of the gable.`, 'opening.gable'); continue; }
    const low = on.find((x) => x.under - (z1 + depth) < 100);
    if (low) { b.message('error', `Gable window ${o.id}: the ${low.title.replace(/^./, (ch) => ch.toLowerCase())} ends over it, and its head with a header ${hd.section} under the post does not fit below the ${low.ridge ? 'ridge beam' : 'purlin'} (${Math.round(low.under - z1)} mm from the head to its underside); make the window lower or move it clear of the post.`, 'opening.gable'); continue; }
    const hit = posts.find(({ c: pc, p }) => p.gable !== o.id && c1 + 45 * (j + 1) > pc - p.pd / 2 - 10 && c0 - 45 * (j + 1) < pc + p.pd / 2 + 10);
    if (hit) { b.message('error', hit.ridge ? `Gable window ${o.id} is where the post of the ridge beam stands; move it to one side of the middle.` : `Gable window ${o.id} is where the post of a purlin stands; move it clear of the post.`, 'opening.gable'); continue; }
    if (c0 - 45 * (j + 1) < s.c0 + 200 || c1 + 45 * (j + 1) > s.c1 - 200) { b.message('error', `Gable window ${o.id} does not fit in the gable of wall ${o.wall}.`, 'opening.gable'); continue; }
    for (const { p } of on) p.zFoot = z1 + depth;
    out.push({ o, w, c0, c1, z0, z1, header: hd, jacks: j, on });
  }
  return out;
}

/**
 * A window in the gable framing: trimmer studs to the end rafter, a header, cripple studs above it. Under a post (a
 * purlin over the window): a header sized for its point load on jack studs, the post on the header.
 */
function gableWindow(h, R, g, a, win, hr, e) {
  const { s, zU } = g, A = R.A, { c0: w0, c1: w1, z1, jacks: j, header: hd } = win, H = h.H, STRUCT = { groups: ['structural'] };
  const c0 = w0 - 45 * j, c1 = w1 + 45 * j;                 // the header runs over the jack studs
  const stud = (name, role, x0, x1, za, zb, key) => A.part(name, '45x95', [[a, x0, za], [a, x1, za], [a, x1, zb(x1)], [a, x0, zb(x0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, origin: `rule:roof.${role}`, element: `roof/${s.id}/gable/${win.o.id}/${key}`, length: Math.max(zb(x0), zb(x1)) - za, note: role === 'gableTrimmer' ? 'top cut sloping under the rafter' : undefined });
  if (hd) {
    reportHeader(h.b, { id: win.o.id, wall: win.o.wall, width: win.o.width, header: 'auto' }, hd, `, with the ${win.on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')} on it`);
    for (let i = 0; i < j; i++) for (const [x0, d] of [[w0 - 45 * (i + 1), -1], [w1 + 45 * i, 1]]) {
      stud('Gable jack stud', 'gableJack', x0, x0 + 45, H, () => z1, `jack${d}${i}`);
      A.screw([a + 22.5, x0 + 22.5, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – top plate (toe screws)' });
      // through the stud outside it (the next jack or the trimmer) into the jack
      for (const dz of [-300, 0, 300]) A.screw([a + 22.5, d < 0 ? x0 - 45 : x0 + 90, (H + z1) / 2 + dz], [0, -d, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'gable stud – jack stud', pair: true });
    }
    // 2 × 45 on edge or limträ, in the depth of the gable framing (inward from the end rafter)
    const plies = hd.kind === 'solid' ? 2 : 1, t = hd.kind === 'solid' ? 45 : hd.width;
    for (let k = 0; k < plies; k++) {
      const a0 = e === 0 ? a + k * t : a + 45 - (k + 1) * t;
      if (k) for (let x = c0 + 150; x < c1 - 100; x += 300) for (const dz of [-hd.depth / 4, hd.depth / 4]) A.screw([e === 0 ? a0 + t : a0, x, z1 + hd.depth / 2 + dz], [e === 0 ? -1 : 1, 0, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'gable window header – ply (nailed together)' });
      A.part(hd.kind === 'solid' ? 'Gable window header' : 'Gable window header (limträ)', hd.section, [[a0, c0, z1], [a0, c1, z1], [a0, c1, z1 + hd.depth], [a0, c0, z1 + hd.depth]], [1, 0, 0], [0, 1, 0], { groups: hd.groups, origin: 'rule:roof.gableHeader', element: `roof/${s.id}/gable/${win.o.id}/header/${k}`, note: `carries the ${win.on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')} (point load)` });
    }
  }
  // a trimmer under the end of a purlin (or the ridge beam) stops under it, flat
  const beams = (R.strip.get(s.id)?.lines ?? []).map((l) => ({ lo: l.c - l.beam.width / 2, hi: l.c + l.beam.width / 2, z: Math.min(zU(l.c - l.beam.width / 2), zU(l.c + l.beam.width / 2)) - l.beam.depth }));
  for (const [i, x0] of [[0, c0 - 45], [1, c1]]) {
    const under = beams.find((m) => x0 + 45 > m.lo - 1 && x0 < m.hi + 1);
    stud('Gable trimmer stud', 'gableTrimmer', x0, x0 + 45, H, under ? () => under.z : zU, `trimmer${i}`);
    A.screw([a + 22.5, x0 + 22.5, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – top plate (toe screws)' });
    if (under) A.screw([a + 22.5, x0 + 22.5, under.z - 40], [0, 0, 1], { through: 40, receive: 90, penetration: 40, type: 'structural_screw_6', label: 'gable stud – beam (toe screws)' });
    else A.screw([a + 22.5, x0 + 22.5, zU(x0 + 22.5) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
  }
  // the end rafter spans over the window: the header only closes the frame for the window and the cladding
  if (!hd) A.part('Gable window header', '45x95', [[a, c0, z1], [a, c1, z1], [a, c1, z1 + 95], [a, c0, z1 + 95]], [1, 0, 0], [0, 1, 0], { ...STRUCT, origin: 'rule:roof.gableHeader', element: `roof/${s.id}/gable/${win.o.id}/header`, note: 'not load-bearing: the end rafter spans over the window' });
  const zh = z1 + (hd?.depth || 95);
  for (const [x, d] of [[c0 - 45, 1], [c1 + 45, -1]]) for (const dz of hd ? [-hd.depth / 4, hd.depth / 4] : [0]) A.screw([a + 22.5, x, (z1 + zh) / 2 + dz], [0, d, 0], { through: 45, receive: hd ? c1 - c0 : 95, penetration: 50, type: hd ? 'structural_screw_6' : 'structural_screw_5', label: 'gable trimmer – header', pair: !hd });
  // cripple studs above the header, clear of the posts that stand on it
  const feet = (win.on ?? []).map(({ c: pc, p }) => [pc - p.pd / 2 - 5, pc + p.pd / 2 + 5]);
  for (let c = c0 + 300; c < c1 - 100; c += 600) {
    if (zU(c - 22.5) - zh < 150 || feet.some(([x0, x1]) => c + 22.5 > x0 && c - 22.5 < x1)) continue;
    stud('Gable cripple stud', 'gableCripple', c - 22.5, c + 22.5, zh, zU, `cripple${Math.round(c)}`);
    A.screw([a + 22.5, c, zh + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'cripple stud – header (toe screws)' });
  }
}

/** A convex polygon in (c, z) clipped to lo ≤ c ≤ hi and z ≥ zmin (Sutherland–Hodgman). */
function clip(poly, lo, hi, zmin = -Infinity) {
  const by = (pts, inside, cross) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length], a = inside(p), c = inside(q);
    return a ? (c ? [q] : [cross(p, q)]) : (c ? [cross(p, q), q] : []);
  });
  const atC = (x) => (p, q) => [x, p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])];
  const atZ = (z) => (p, q) => [p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]), z];
  let out = by(poly, (p) => p[0] >= lo, atC(lo));
  if (out.length) out = by(out, (p) => p[0] <= hi, atC(hi));
  if (out.length && zmin > -Infinity) out = by(out, (p) => p[1] >= zmin, atZ(zmin));
  return out.length >= 3 ? out : [];
}

/** The roof planes: boarding and covering as shapes, from the ridge to the eaves. */
function covering(h, R, g, out) {
  const { b } = h, { s, zT, cm } = g, A = R.A, cov = R.cov;
  const bt = cov.boarding ? Number(cov.boarding.split('x')[0]) : 0, a0 = s.a0 - g.ext[0], a1 = s.a1 + g.ext[1];
  for (const sd of [-1, 1]) {
    const ce = sd < 0 ? s.c0 - R.ov : s.c1 + R.ov, n = norm(A.d(0, sd * R.tan * R.ca, R.ca));
    // a dormer on this side: the roof plane in pieces around it, above it only from where the dormer roof meets it
    const holes = (R.dormerOut ?? []).filter((x) => x.sd === sd).sort((p, q) => p.a0 - q.a0);
    const cut = [a0, ...holes.flatMap((x) => [x.a0, x.a1]), a1], pieces = [];
    for (let i = 0; i + 1 < cut.length; i++) pieces.push({ u: cut[i], v: cut[i + 1], ce: i % 2 ? (sd < 0 ? s.c0 + holes[(i - 1) / 2].x1 : s.c1 - holes[(i - 1) / 2].x1) : ce });
    let m2 = 0;
    for (const p of pieces) {
      const quad = (off) => [[p.u, cm], [p.v, cm], [p.v, p.ce], [p.u, p.ce]].map(([a, c]) => add(A.p(a, c, zT(c)), mul(n, off)));
      const m = ((Math.abs(cm - p.ce) / R.ca) * (p.v - p.u)) / 1e6;
      if (bt) b.shape({ name: 'Roof boarding (råspont)', poly: quad(0), n, axis: R.F.along, t: bt, colour: '#e3c590', layer: 'roof' });
      b.shape({ name: `Roof covering: ${R.roof.covering.replace(/_/g, ' ')}`, poly: quad(bt), n, axis: R.F.along, t: R.build - bt, colour: cov.colour, layer: 'roof', kg: m * h.rules.structure.dead_loads.roof[R.roof.covering] * 100 });
      m2 += m;
    }
    const slope = Math.abs(cm - ce) / R.ca;
    // fascia on the plumb ends of the trusses/rafters (not in front of a dormer: it has its own)
    const zf = zT(ce) - 145;
    for (const p of pieces.filter((x) => x.ce === ce)) b.shape({ name: 'Fascia', poly: [[p.u, ce, zf], [p.v, ce, zf], [p.v, ce, zf + 145], [p.u, ce, zf + 145]].map((q) => A.p(...q)), n: A.d(0, sd, 0), axis: R.F.along, t: 22, colour: '#f1ede4', layer: 'cladding' });
    out.area += m2; out.eaves += pieces.filter((x) => x.ce === ce).reduce((x, p) => x + p.v - p.u, 0) / 1000;
    for (const e of [0, 1]) if (!s.ends[e]) out.barge += slope / 1000; else if (s.ends[e].existing) out.abutment = (out.abutment ?? 0) + slope / 1000;
  }
  out.ridge += (a1 - a0) / 1000;
}

/** Exposed part of a strip's gable at end e as convex pieces [c, z][] (z from the top plate to under the roof). */
function exposure(h, R, g, e) {
  if (g.s.ends[e]?.existing) return [];            // against the existing building: no gable of its own
  const { H } = h, { s } = g, zU = (c) => g.zU(c) + (R.ridgeBeam ? 0 : chordDepth(R, s) / R.ca), nb = s.ends[e] ? h.strips[s.ends[e].strip] : null;
  const hN = nb && R.ridgeBeam ? R.strip.get(nb.id)?.rafter.depth ?? R.hT : R.hT;
  const zN = nb ? (c) => underside(nb, H, R.tan)(c) + R.lift + (hN + R.build) / R.ca : null;
  const lowAt = (c, mid) => (nb && mid > s.ends[e].c0 && mid < s.ends[e].c1 ? Math.max(H, zN(c)) : H);
  const cut = [s.c0, s.c1, (s.c0 + s.c1) / 2, ...(nb ? [s.ends[e].c0, s.ends[e].c1, (nb.c0 + nb.c1) / 2] : [])].filter((c) => c >= s.c0 && c <= s.c1);
  const pts = [...new Set(cut.map((c) => Math.round(c)))].sort((p, q) => p - q), out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    let u = pts[i], v = pts[i + 1];
    const mid = (u + v) / 2, d = (c) => zU(c) - lowAt(c, mid);
    if (d(u) <= 1 && d(v) <= 1) { if (d(mid) <= 1) continue; }
    if (d(u) < 0 !== d(v) < 0) { const r = u + ((v - u) * d(u)) / (d(u) - d(v)); if (d(u) < 0) u = r; else v = r; }
    const q = [[u, lowAt(u, mid)], [v, lowAt(v, mid)], [v, zU(v)], [u, zU(u)]].filter((p, k, arr) => k === 0 || Math.abs(p[1] - arr[k - 1][1]) > 0.5 || Math.abs(p[0] - arr[k - 1][0]) > 0.5);
    if ((v - u) * (d(u) + d(v)) / 2 > 2e4) out.push(q);
  }
  return out;
}

/** The exposed gables: cladding as shapes, counted with the wind barrier (and gable studs for gable trusses). */
function gables(h, R, g, out) {
  const { b } = h, { s } = g, A = R.A, ext = h.walls.find((w) => w.exterior);
  const lo = ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0;
  for (const e of [0, 1]) {
    const a = e === 0 ? s.a0 : s.a1, dir = e === 0 ? -1 : 1;
    let m2 = 0;
    const wins = R.ridgeBeam ? gableWindows({ ...h, b: { message() {}, cat: h.b.cat } }, R, g, e) : [];
    for (const q0 of exposure(h, R, g, e)) {
      // around the gable windows: strips beside them and the piece above each
      const cs = [...new Set([Math.min(...q0.map((p) => p[0])), ...wins.flatMap((x) => [x.c0, x.c1]), Math.max(...q0.map((p) => p[0]))])].sort((x, y) => x - y);
      const pieces = cs.slice(1).map((c1, i) => { const win = wins.find((x) => Math.abs(x.c0 - cs[i]) < 1); return clip(q0, cs[i], c1, win ? win.z1 : -Infinity); }).filter((q) => q.length);
      for (const q of pieces) {
        b.shape({ name: 'Gable cladding', poly: q.map(([c, z]) => A.p(a + (dir < 0 ? -lo : 0), c, z)), n: R.F.along, axis: [0, 0, 1], t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' });
        for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; m2 += (p[0] * r[1] - r[0] * p[1]) / 2; }
      }
    }
    m2 = Math.abs(m2) / 1e6;
    if (m2 < 0.05) continue;
    out.gable += m2;
    const clad = ext?.layers.find((l) => l.kind === 'cladding');
    if (clad) b.quantity(`cladding_panel_${clad.board}`, m2, 'gables above the top plate');
    b.quantity('wind_barrier_gypsum_9', m2, 'gables above the top plate');
    b.quantity('batten_28x70', (m2 / 0.6) * 1.1, 'cavity battens on the gables c/c 600');
    if (R.ridgeBeam && s.ends[e]) b.quantity('gable_framing', m2, `stepped gable of roof strip ${s.id + 1} above the lower roof`);
  }
}

/** Depth of the rafters or top chords of a strip. */
const chordDepth = (R, s) => (R.tie ? R.tieInfo.rafter.depth : R.ridgeBeam ? R.strip.get(s.id).rafter.depth : R.siteBuilt ? R.site.get(s.id).ht : R.hT);

/**
 * The loose-fill of a strip and what holds it at the eaves (rules house_roof.eaves): it runs out over the wall plates to
 * the wind barrier and up between the top chords to the ventilation gap; the wind deflector (vindavledare) between the
 * trusses folds down to the wind barrier. Adds its volume to out.looseFill and the geometry for the detail drawings
 * (output/details.js) to out.eavesDetail. @param {number} hi inside of the exterior walls from the outside of the framing
 * @param {{ H?: number, lift?: number }} [o] the underside of the loose-fill (default h.H) and the height of the rafters
 *   over it at the wall line (default R.lift) – over ceiling joists as ties (ceilingtie.js) the fill lies between them
 */
function eavesInsulation(h, R, s, hi, out, o = {}) {
  const { b, rules } = h, H = o.H ?? h.H, lift = o.lift ?? R.lift, C = R.HR.ceiling, E = R.HR.eaves, hT = chordDepth(R, s), cm = (s.c0 + s.c1) / 2, top = H + C.insulation_mm;
  const zI = (c) => underside(s, H, R.tan)(c) + lift + (hT - E.gap_mm) / R.ca;       // under the deflector
  const e0 = Math.min(cm, Math.max(s.c0, s.c0 + (top - zI(s.c0)) / R.tan)), e1 = s.c0 + s.c1 - e0, zE = Math.min(top, zI(s.c0));
  const sec = [[s.c0, H], [s.c1, H], [s.c1, zE], [e1, Math.min(top, zI(e1))], [e0, Math.min(top, zI(e0))], [s.c0, zE]]
    .filter((p, k, arr) => k === 0 || Math.hypot(p[0] - arr[k - 1][0], p[1] - arr[k - 1][1]) > 1);
  const solid = (name, poly, colour, o = {}) => b.shape({ name, poly: poly.map(([c, z]) => R.A.p(s.a0, c, z)), n: R.F.along, axis: R.F.across, t: s.a1 - s.a0, colour, layer: 'insulation', ...o });
  solid(`Loose-fill insulation ${C.insulation_mm}`, sec, '#f3d36b', { opacity: 0.25 });
  const area = sec.reduce((x, p, i) => { const q = sec[(i + 1) % sec.length]; return x + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
  out.looseFill = (out.looseFill ?? 0) + Math.abs(area) * (s.a1 - s.a0);
  // the deflector: a leg down to the wind barrier (the top plate, or the underside of the chord over a raised heel)
  // and the slope up to min_above_mm over the loose-fill, at most to the ridge
  const zF = H + lift, cT = Math.min(cm - 100, e0 + E.min_above_mm / R.tan), leg = Math.max(0, zI(s.c0) - zF), t = 4;
  for (const m of [(c) => c, (c) => s.c0 + s.c1 - c]) {
    const P = (list) => list.map(([c, z]) => [m(c), z]);
    solid('Wind deflector (vindavledare)', P([[s.c0, zI(s.c0)], [cT, zI(cT)], [cT, zI(cT) + t], [s.c0, zI(s.c0) + t]]), '#8fa3b8');
    if (leg > 1) solid('Wind deflector (vindavledare), folded down', P([[s.c0 - t, zF], [s.c0, zF], [s.c0, zI(s.c0) + t], [s.c0 - t, zI(s.c0) + t]]), '#8fa3b8');
  }
  const F = rules.framing.roof, sp = R.siteBuilt ? F.site_truss_spacing_mm : F.truss_spacing_mm, len = leg + (cT - s.c0) / R.ca;
  const rows = Math.ceil(len / E.deflector.length_mm), bays = Math.ceil((s.a1 - s.a0) / sp), across = Math.max(1, Math.floor(E.deflector.width_mm / sp));
  b.quantity(E.deflector.id, 2 * rows * Math.ceil(bays / across), `both eaves, roof strip ${s.id + 1}: ${bays} bays, ${Math.round(len)} mm long from the wind barrier to ${E.min_above_mm} mm over the loose-fill`);
  out.eavesDetail ??= { along: R.F.along, across: R.F.across, a0: s.a0, a1: s.a1, c0: s.c0, open: !s.ends[0], H, hi, ins: C.insulation_mm, lift, heel: R.coldTie ? lift : R.heel, tan: R.tan, ca: R.ca, hT, ov: R.ov, gap: E.gap_mm, above: E.min_above_mm, atWall: Math.round(zE - H), sp, tie: !!R.tie };
}

/** The insulation between the rafters of a sloping ceiling (thickness th), over the wall plates up to the ridge; left out beside a dormer. */
function slopeInsulation(h, R, th, hi, out) {
  const { b, H } = h;
  for (const s of h.strips) {
    const zU = (c) => underside(s, H, R.tan)(c) + R.lift, cm = (s.c0 + s.c1) / 2;
    for (const side of [-1, 1]) {
      const m = (c) => (side > 0 ? s.c0 + s.c1 - c : c), gone = (R.dormerOut ?? []).filter((d) => d.sd === side).sort((x, y) => x.a0 - y.a0);
      let from = s.a0;
      for (const d of [...gone, { a0: s.a1, a1: s.a1 }]) {
        const wool = (poly) => b.shape({ name: `Insulation ${th} between the rafters`, poly: poly.map(([c, z]) => R.A.p(from, m(c), z)), n: R.F.along, axis: R.F.across, t: d.a0 - from, colour: '#f3d36b', layer: 'insulation', opacity: 0.25 });
        if (d.a0 - from > 1) {
          wool([[s.c0, zU(s.c0)], [cm, zU(cm)], [cm, zU(cm) + th / R.ca], [s.c0, zU(s.c0) + th / R.ca]]);
          if (R.ridgeBeam) wool([[s.c0, H], [s.c0 + hi, H], [s.c0 + hi, zU(s.c0 + hi)], [s.c0, zU(s.c0)]]);     // the wedge between the wall plate and the rafters
        }
        from = Math.max(from, d.a1);
      }
    }
    out.eavesDetail ??= { sloping: th, along: R.F.along, across: R.F.across, a0: s.a0, a1: s.a1, c0: s.c0, open: !s.ends[0], H, hi, lift: R.lift, tan: R.tan, ca: R.ca, hT: chordDepth(R, s), ov: R.ov, gap: 50, tie: !!R.tie };
  }
}

/** Ceiling under the trusses (cold attic) or a sloping ceiling between the rafters. */
function ceiling(h, R, out) {
  const { b, H, project, rules } = h;
  if (!project.heated) return;
  const C = R.HR.ceiling, ext = h.walls.filter((w) => w.exterior);
  const hi = Math.max(0, ...ext.flatMap((w) => w.layers.map((l) => l.q)));
  const perim = ext.reduce((x, w) => x + w.len, 0);
  const inside = (h.area - perim * hi + 4 * hi * hi) / 1e6;       // inside of the exterior walls (orthogonal plan)
  const vault = R.ridgeBeam || (R.tie && !R.coldTie);
  if (R.coldTie && R.warm) warmAttic(h, R, out);
  else if (R.coldTie) {
    // the loose-fill lies between the ceiling joists on the top plates, out over the wall plates (the joists and heel
    // blocks lift the rafters by joist depth + foot over it)
    const d = R.tieInfo.fl.depth;
    for (const s of h.strips) eavesInsulation(h, R, s, hi, out, { H: H - d, lift: d + R.lift });
    coldCeiling(h, R, out, inside);
  }
  else if (!vault) {
    for (const s of h.strips) {
      const a0 = s.a0 + (s.ends[0] ? 0 : hi), a1 = s.a1 - (s.ends[1] ? 0 : hi), c0 = s.c0 + hi, c1 = s.c1 - hi;
      const quad = (z) => [[a0, c0, z], [a1, c0, z], [a1, c1, z], [a0, c1, z]].map((p) => R.A.p(...p));
      b.shape({ name: 'Ceiling: plasterboard on battens', poly: quad(H - 28 - 13), n: [0, 0, 1], axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
      eavesInsulation(h, R, s, hi, out);
    }
    const under = out.loft ? out.loft.floor * (C.insulation_mm - out.loft.insulation) / 1000 : 0;   // under a storage floor it stops at the floor
    b.quantity('loose_fill_wool', out.looseFill / 1e9 - under, `ceiling ${inside.toFixed(1)} m² × ${C.insulation_mm} mm and over the wall plates, thinner under the roof at the eaves (cold attic)${out.loft ? `, ${Math.round(out.loft.insulation)} mm under the loft floor` : ''}`);
    // a raised heel: the depth of the insulation over the inside face of the eaves wall (50 mm under the top chords)
    // every truss roof (a lesson of the bungalow): how deep the insulation is over the eaves walls, and the heel that
    // would give the full depth there (practice: the thin strip at the eaves is a cold, damp corner)
    const between = (Math.min(...h.strips.map((st) => chordDepth(R, st))) - R.HR.eaves.gap_mm) / R.ca;   // between the top chords, up to the ventilation gap
    const at = (lift) => Math.round(Math.max(0, Math.min(C.insulation_mm, hi * R.tan + lift + between)));
    const full = Math.max(rules.structure.site_truss.heel.min_mm, Math.ceil((C.insulation_mm - between - hi * R.tan) / 10) * 10);
    // the strip inside the eaves walls where the loose-fill is thinner than full depth: an element of its own (physics.js)
    const wS = Math.max(0, (C.insulation_mm - between - R.lift) / R.tan - hi), lE = h.strips.reduce((x, st) => x + 2 * (st.a1 - st.a0), 0);
    if (wS > 0) out.eavesStrip = { A: (lE * wS) / 1e6, d0: at(R.lift), w: Math.round(wS) };
    if (R.heel > 0) b.infoLine('Insulation at the eaves', `${at(R.lift)} mm of ${C.insulation_mm} mm over the inside face of the eaves walls with the raised heel of ${R.heel} mm (${at(0)} mm without it); full depth ${Math.round(Math.max(0, (C.insulation_mm - between - R.lift) / R.tan))} mm in from the outside of the framing`);
    else {
      b.infoLine('Insulation at the eaves', `${at(0)} mm of ${C.insulation_mm} mm over the inside face of the eaves walls (an ordinary heel); full depth ${Math.round(Math.max(0, (C.insulation_mm - between) / R.tan))} mm in from the outside of the framing`);
      if (at(0) < C.insulation_mm) b.message('info', `Roof: over the eaves walls the loose-fill is ${at(0)} of ${C.insulation_mm} mm deep; a raised heel of about ${full} mm (Roof → Raised heel; factory trusses are ordered with it) gives the full depth there – a warmer, drier eaves corner (practice).`, 'roof.eavesInsulation');
    }
  } else {
    // vaulted: insulation between the rafters, a 50 mm ventilated gap under the boarding
    const depth = (R.tie ? R.tieInfo.rafter.depth : Math.min(...[...R.strip.values()].map((x) => x.rafter.depth))) - 50;
    const th = [195, 170, 145, 120, 95, 70].find((t) => t <= depth && b.cat.material(`mineral_wool_${t}`));
    if (th) slopeInsulation(h, R, th, hi, out);
    // a dormer: its ceiling under the dormer rafters replaces the sloping ceiling over its opening
    const dorm = (R.dormerOut ?? []).reduce((x, d) => x + d.ceiling - d.removed, 0);
    const slopeIn = inside / R.ca + dorm;
    if (th) b.quantity(`mineral_wool_${th}`, slopeIn * 0.92, `between the rafters (${th} mm, 50 mm ventilated gap under the boarding)${dorm ? ', the dormer rafters included' : ''}`);
    out.vaulted = slopeIn;
    out.gable += (R.dormerOut ?? []).reduce((x, d) => x + d.cheek, 0);     // the cheeks of the dormers: walls above the roof
  }
  // under collar ties a flat strip replaces the top of the sloping ceiling (the insulation stays between the rafters)
  const flat = R.collar?.flat ? (R.collar.flat.width * R.collar.flat.length) / 1e6 : 0, dormer = vault ? (R.dormerOut ?? []).reduce((x, d) => x + d.ceiling - d.removed, 0) : 0;
  const m2 = vault ? (inside - flat) / R.ca + flat + dormer : inside;
  b.quantity('gypsum_13', m2, 'ceiling');
  // under an insulated storage attic the room ceiling is inside the envelope: its vapour barrier is in the slope
  // (warmattic.js), joined to that of the walls at the eaves
  if (!R.warm) b.quantity('vapour_barrier_pe', m2, 'ceiling, lapped onto the vapour barrier of the walls');
  b.quantity('vapour_barrier_tape', (R.warm ? 0 : m2 / 2.5) + perim / 1000, R.warm ? 'the joint of the walls to the sloping ceiling of the storage attic' : 'ceiling laps and the joint to the walls');
  b.quantity('batten_28x70', m2 / (C.batten_spacing_mm / 1000), `ceiling battens (glespanel) c/c ${C.batten_spacing_mm}`);
  b.infoLine('Ceiling', `${m2.toFixed(1)} m² ${R.warm ? 'under the ceiling joists, plasterboard on battens, no insulation (the storage attic above is inside the envelope)' : vault ? `sloping, insulated between the rafters${flat ? `, flat under the collar ties (${flat.toFixed(1)} m²)` : ''}` : `under the ${R.coldTie ? 'ceiling joists' : 'trusses'}, ${C.insulation_mm} mm loose-fill (cold attic, ventilated at the eaves)`}`);
  out.ceiling = m2;
}

/** Covering, underlay, battens, ridge, fascia and ventilation by quantity. */
function roofQuantities(h, R, out) {
  const { b } = h, m2 = out.area, cov = R.cov, c = R.roof.covering, t = m2.toFixed(1);
  if (cov.boarding) b.quantity('roof_boarding_23', m2, `roof ${t} m²`);
  b.item('roof_underlay', Math.ceil((m2 * 1.15) / 10), `${t} m² roof + overlap; strips parallel to the eaves, 10 cm overlap`);
  if (cov.counter_batten) b.quantity('counter_batten_25', m2 / 0.6, 'along the slope over each rafter line, c/c 600');
  if (cov.batten) b.quantity('tile_batten_38', m2 / (cov.batten_spacing_mm / 1000), `c/c ${cov.batten_spacing_mm}`);
  if (c === 'concrete_tiles') { b.quantity('concrete_tile', m2, `roof ${t} m²`); b.quantity('ridge_tile', out.ridge, 'ridges'); }
  if (c === 'sheet_metal') { b.quantity('roof_sheet', m2, `roof ${t} m²`); b.quantity('ridge_cap', out.ridge, 'ridges'); }
  if (c === 'shingles') {
    b.item('shingles', Math.ceil((m2 * 1.1) / 2), `${t} m² + 10 % cutting waste, starter row and ridge`);
    b.item('roofing_nails', Math.max(1, Math.ceil(m2 / 15)), 'about 4 nails per shingle strip + underlay');
    b.item('drip_edge', Math.ceil((out.eaves + out.barge) / 1.9), `eaves and verges (${(out.eaves + out.barge).toFixed(1)} m)`);
  }
  b.quantity('fascia_board', out.eaves + out.barge, 'fascia along the eaves, barge boards on the gables');
  if (out.abutment) b.quantity('abutment_flashing', out.abutment, 'where the roof meets the existing wall (vägganslutning), under the existing cladding');
  if (h.project.heated && !R.ridgeBeam && (!R.tie || R.coldTie)) b.quantity('eaves_vent', out.eaves, 'ventilation of the cold attic along both eaves');
  b.infoLine('Roof', `${R.roof.covering.replace(/_/g, ' ')} ${R.pitch}°, ${t} m², ${R.coldTie ? 'rafters with the ceiling joists as tie' : R.tie ? 'rafters with the floor as tie' : R.ridgeBeam ? `rafters on a glulam ridge beam${R.purlins ? ` and ${R.purlins === 1 ? 'a purlin' : 'two purlins'} per side` : ''}` : R.siteBuilt ? 'site-built trusses' : 'trusses'}; ridge ${Math.round(out.ridgeHeight)} mm above the floor`);
}
