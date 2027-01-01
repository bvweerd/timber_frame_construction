// The rafter roof on a ridge beam (*ås*) and purlins (docs/roofs.md), sized by calculation: the rafters as continuous
// beams over the purlins, the beams over the walls that carry them, and their posts down to the foundation.
import { seatOn } from './seatplate.js';
import { underside } from './roofplan.js';
import { struct } from '../common.js';
import { sizeMember } from '../../structure/members.js';
import { postOverOpening } from './openings.js';
import { continuousBeam } from '../../structure/continuous.js';
import { studPack } from '../../structure/timber.js';
import { refOf } from './plan.js';
import { notchChecks, seatOf, notchedJoints } from './rafternotch.js';
import { withWind } from '../../structure/loads.js';
import { ridgeCollar } from './collar.js';
import { screw } from './planks.js';
import { result } from './bracing.js';
import { addFree, besideWeak, canFree, freePost, onGround, roomAt, doorAt } from './freeposts.js';
import { percentOf } from '../../core/rounding.js';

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
  const S = h.rules.structure, frame = refOf(w);
  const [ts, depth] = frame.stud.split('x').map(Number);
  if (!N) return nMin;
  return studPack(S, { cls: h.b.cat.calcClass(frame.stud), ts, depth, L: L ?? h.H - (h.z ?? 0) - 2 * ts, N, serviceClass: h.loads.serviceClass, duration: S.snow.duration, nMin, nMax: Math.max(nMin, S.post.max_studs) }).n;
}

/**
 * The name of a post: by its line, its place along the beam and the wall it stands on (ridge post 2 on wall j1,
 * purlin post A1 on wall j2). @param {string} [letter] the purlin ('' for the ridge beam)
 */
const postName = (s, i, n, w, strips, letter = '') => `${letter ? 'purlin' : 'ridge'} post ${strips > 1 ? `${s.id + 1}.` : ''}${letter}${i + 1} on wall ${w.id}`;

/** The top of a beam of width bw under the rafters at c: under the lower of its two edges (absolute z), a purlin up in the notch. */
export const beamTop = (s, h, R, c, bw) => Math.min(underside(s, h.H, R.tan)(c - bw / 2), underside(s, h.H, R.tan)(c + bw / 2)) + R.lift + (s.mono || Math.abs(c - (s.c0 + s.c1) / 2) > 1 ? seatOf(R, bw).dv : 0);

/**
 * What sizing the rafters and the beams of a rafter roof needs: the loads, the rafter depths to try, the glulam
 * sections (smallest first) and those for a purlin. @param {any} h @param {any} R
 */
export function beamContext(h, R) {
  const { b, rules, loads } = h, S = rules.structure, cat = b.cat, roof = R.roof;
  const rafterChoice = roof.rafter ? [Number(String(roof.rafter).split('x')[1])] : R.HR.rafter_depths;
  const glulam = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).sort((p, q) => p[0] * p[1] - q[0] * q[1])
    .map(([w, d]) => ({ kind: 'glulam', width: w, depth: d, section: `${w}x${d}`, groups: ['glulam'], cls: cat.glulamClass() }));
  // purlins of solid timber (roof.purlinMaterial 'solid', not under a mono-pitch roof): 2 or 3 planks of 45 on edge,
  // C24, screwed together (rules structure.purlin.solid), smallest first; roof.purlinSection is a glulam section
  const P = S.purlin.solid, solid = roof.purlinMaterial === 'solid' && roof.shape !== 'mono';
  const planks = solid ? P.plies.flatMap((n) => P.depths.filter((d) => cat.findSection(`45x${d}`, ['structural'])).map((d) => ({ ...struct(d), plies: n, width: 45 * n }))).sort((p, q) => p.width * p.depth - q.width * q.depth) : [];
  if (solid && roof.purlinSection) b.message('warning', `Purlins of solid timber: the chosen limträ section ${roof.purlinSection} does not apply – the planks are sized by calculation (roof.purlinSection is for limträ purlins).`, 'roof.purlinSolid');
  const purlinChoice = solid ? planks : roof.purlinSection ? glulam.filter((g) => g.section === roof.purlinSection) : glulam.filter((g) => g.width >= 90);
  return { S, cat, roof, rafterChoice, glulam, purlinChoice, common: { S, cat, snow: loads.snow, serviceClass: loads.serviceClass, safetyClass: loads.safetyClass } };
}

/**
 * Ridge beam (and purlins, *åsar*): rafters, beam and purlins by calculation, the supports (posts) along each strip.
 * With purlins (roof.purlins 1 or 2 per side) the rafter runs from the eaves wall over the purlins to the ridge beam,
 * continuous between its joints (structure/continuous.js); the ridge, the purlins and the eaves walls carry its
 * reactions (s.eavesShare for the eaves walls, roofplan.js tributary).
 */
export function ridgeSupports(h, R) {
  const { b, rules, loads } = h, { S, cat, roof, rafterChoice, glulam, purlinChoice, common } = beamContext(h, R);
  const n = R.purlins = Math.max(0, Math.min(2, Math.round(Number(roof.purlins ?? 0)) || 0));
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
      const r = sizeMember({ ...common, candidates: rafterChoice.map((d) => struct(d)), L: Lmax / R.ca, load: { g: loads.gRoof * c2, q: loads.snow.s * c2, width: rules.framing.roof.rafter_spacing_mm }, limit: S.deflection.rafter, ...over, extra: (c, load, res) => [...withWind(res.checks, R.windK), ...notchChecks(h, R, { d: c.depth, load, sides, purlin: n ? Math.min(...purlinChoice.map((g) => g.width)) : 0 })] });
      return { r, sides, Lmax };
    };
    let joints = { [-1]: [], [1]: [] }, sized = size(joints);
    // stock lengths: a rafter in one piece from the eaves to the ridge; over purlins, when it is longer than the
    // stock, in pieces with a butt joint over a purlin (nailing plates each side), from the eaves up as long as the stock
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
    b.strengthResult('beam', `Rafters, roof strip ${s.id + 1}`, rafter, `45 × ${rafter.depth} ${rafter.cls} c/c ${rules.framing.roof.rafter_spacing_mm}${spansText}`, roofSay(roof.rafter));
    const longest = Math.max(...[-1, 1].map((sd) => Math.max(...[-R.ov, ...joints[sd]].map((d0, i, arr) => len(d0, arr[i + 1] ?? D / 2)))));
    if (longest > rMax) { b.message('error', `Rafters, roof strip ${s.id + 1}: ${Math.round(rafterL)} mm from the eaves to the ridge – longer than the longest stock length (${rMax} mm)${n ? ', also with butt joints over the purlins' : ''}; choose trusses, a smaller overhang or a narrower house.`, 'roof.rafterLength'); R.strip.set(s.id, { rafter, beam: null }); continue; }
    const nj = joints[-1].length + joints[1].length;
    if (nj) b.message('info', `Rafters, roof strip ${s.id + 1}: ${Math.round(rafterL)} mm from the eaves to the ridge – longer than the stock (${rMax} mm): in pieces with a butt joint over the purlin${nj > 2 ? 's' : ''} and a nailing plate each side.`, 'roof.rafterJoint');
    // the reactions of the rafters (mm of plan per mm along the ridge): the eaves walls, the purlins, the ridge beam
    const [lo, hi] = sized.sides;
    if (n) s.eavesShare = [lo.R[0], hi.R[0]];
    // the lines: the ridge beam, then the purlins of each side (A, B on the c0 side from the eaves; C, D on the c1 side)
    const lines = [{ kind: 'ridge', c: cm, letter: '', width: n ? lo.R.at(-1) + hi.R.at(-1) : D / 2, choice: roof.ridgeBeamSection ? glulam.filter((g) => g.section === roof.ridgeBeamSection) : glulam, pinned: roof.ridgeBeamSection, title: 'Ridge beam' }];
    for (const [sd, side] of /** @type {[number, any][]} */ (n ? [[-1, lo], [1, hi]] : [])) ds[sd].forEach((d, j) => {
      const letter = 'ABCD'[(sd < 0 ? 0 : n) + j];
      lines.push({ kind: 'purlin', c: sd < 0 ? s.c0 + d : s.c1 - d, letter, width: side.R[j + 1], choice: purlinChoice, pinned: roof.purlinSection, title: `Purlin ${letter}` });
    });
    const planned = lines.map((l) => lineBeam(h, R, s, l, common));
    if (planned.some((x) => !x)) { R.strip.set(s.id, { rafter, beam: null }); continue; }
    if (nj) notchedJoints(h, R, s, planned.filter((l) => l.kind === 'purlin' && [-1, 1].some((sd) => joints[sd].some((d) => Math.abs((sd < 0 ? s.c0 + d : s.c1 - d) - l.c) < 1))), rafterL);
    for (const l of planned) l.posts = linePosts(h, R, s, l, glulam);
    const ridge = planned[0];
    // collar ties under a flat ceiling (collar.js ridgeCollar), on a roof without purlins
    const collar = roof.collar ? ridgeCollar(h, R, s, rafter, ridge) : null;
    R.strip.set(s.id, { rafter, beam: ridge.beam, sup: ridge.sup, posts: ridge.posts, lines: planned, joints, ...(collar ? { collar } : {}) });
  }
}

/**
 * The rafter of one side as a continuous beam over its supports (plan distances from the wall line, the last the
 * ridge), split at its butt joints: the reactions, the largest shear and moment (q = 1) and the longest span.
 */
export function rafterSpans(sup, joints = []) {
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
 * run: the plan length of the rafter from the wall line to its top support (half the span; the whole span under a
 * mono-pitch roof, its low side alone in `sides`). prefer: a place where an interior wall across can carry a post of the
 * purlin counts as two doors less, a post at a door of a wall in an upper storey as a gable window more (the posts beside
 * the door may find no wall under them) – under a mono-pitch roof, whose purlins run the whole length of the house.
 */
export function purlinPlaces(h, R, s, n, run = (s.c1 - s.c0) / 2, sides = [-1, 1], prefer = false) {
  const P = h.rules.structure.purlin, Lp = run / (n + 1), out = {};
  const steps = [0];
  for (let x = P.shift_step_mm; x <= P.max_shift * Lp + 0.5; x += P.shift_step_mm) steps.push(x, -x);
  // a window in the gable under the end of the purlin is in its way (the purlin would run through its head); a
  // door or window in a wall under a post is not (a header carries the post) but is avoided where it can be
  // the walls across the ridge, gable walls and interior walls, in every storey
  const across = [...new Set([s.a0, s.a1, ...(h.levels ?? [h]).flatMap((lv) => lv.walls).map((w) => [R.F.ac(w.a), R.F.ac(w.b)]).filter(([A, B]) => Math.abs(A[0] - B[0]) < 1 && A[0] > s.a0 + 600 && A[0] < s.a1 - 600).map(([A]) => Math.round(A[0]))])];
  // an interior wall along the ridge marked load-bearing carries a purlin right over it (alongSupports): a place for one
  const walls = h.walls.filter((w) => !w.exterior && w.userLoadBearing === true).map((w) => [R.F.ac(w.a), R.F.ac(w.b)])
    .filter(([A, B]) => Math.abs(A[1] - B[1]) < 1 && A[1] > s.c0 + 300 && A[1] < s.c1 - 300 && Math.min(Math.max(A[0], B[0]), s.a1) - Math.max(Math.min(A[0], B[0]), s.a0) > 1200 && carried(h, R, (A[0] + B[0]) / 2, A[1])).map(([A]) => A[1]);
  for (const sd of sides) out[sd] = [...Array(n)].map((_, j) => {
    const d0 = (j + 1) * Lp, own = walls.map((cw) => (sd < 0 ? cw - s.c0 - d0 : s.c1 - d0 - cw)).filter((x) => Math.abs(x) <= P.max_shift * Lp + 0.5);
    const cost = (x) => {
      const c = sd < 0 ? s.c0 + d0 + x : s.c1 - d0 - x, k = across.map((a) => postClash(h, R, { ...s, a0: a, a1: a }, c, P.clearance_mm));
      const inner = prefer ? h.walls.filter((w) => !w.exterior && w.userLoadBearing !== false && wallAcross(h, R.F, R.F.ac(w.a)[0], c) === w && R.F.ac(w.a)[0] > s.a0 + 600 && R.F.ac(w.a)[0] < s.a1 - 600) : [];
      // in an upper storey a post at a door of its wall splits to both sides of it (a pack of studs each): those must go down too
      const door = (w) => h.storey && (h.openingList ?? []).some((o) => o.wall === w.id && Math.abs(w.len / 2 + o.centre - Math.abs(c - R.F.ac(w.a)[1])) < o.width / 2 + 2 * P.clearance_mm);
      const on = inner.filter((w) => carried(h, R, R.F.ac(w.a)[0], c)), lost = on.filter(door).length, held = on.length - lost;
      return k.reduce((t, y) => t + 100 * y.gable + y.wall, 0) - 2 * held + 100 * lost - 3 * own.some((y) => Math.abs(y - x) < 1) + Math.abs(x) / 1e5;
    };
    return d0 + [...steps, ...own].reduce((best, x) => (cost(x) < cost(best) ? x : best), 0);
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
        const x = Math.abs(w.len / 2 + o.centre - u), r = o.width / 2 + clear, u0 = w.len / 2 + o.centre - o.width / 2;
        // a post over an opening near the end of its wall: the studs beside it on that side find no room (a header
        // would bring half the post down there) – as bad as a window in the gable
        const cramped = x < o.width / 2 + clear / 2 && Math.min(u0, w.len - u0 - o.width) < clear;
        if (o.wall === w.id && x < r) { if (o.gable || cramped) out.gable++; else out.wall += 1 - x / r; }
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
export function lineBeam(h, R, s, line, common) {
  const { b, loads } = h, S = h.rules.structure, cat = b.cat, { c, title } = line;
  const ends = [s.a0, s.a1].map((a) => wallAcross(h, R.F, a, c));
  // an end at the step to the next roof strip or against an existing building, over a wall along the beam (not across
  // it): a post on that wall, turned along it, where the wall runs at least 300 mm on under the beam and a wall of the
  // storey below carries it
  const alongWall = (e) => { const a = e ? s.a1 : s.a0; return h.walls.find((w) => { const P = R.F.ac(w.a), Q = R.F.ac(w.b), lo = Math.min(P[0], Q[0]), hi = Math.max(P[0], Q[0]); return Math.abs(P[1] - Q[1]) < 1 && Math.abs(P[1] - c) < 1 && (e ? lo <= a - 300 && hi >= a - 1 : lo <= a + 1 && hi >= a + 300) && w.userLoadBearing !== false; }); };
  const alongEnds = [0, 1].map((e) => !ends[e] && (s.ends?.[e]?.strip != null || !!s.ends?.[e]?.existing) && !!alongWall(e) && carried(h, R, e ? s.a1 : s.a0, c));
  for (const e of [0, 1]) if (alongEnds[e]) {
    ends[e] = alongWall(e);
    if (!line.quietCramped) b.message('info', `${title}, roof strip ${s.id + 1}: its ${e ? 'end' : 'start'} ${s.ends[e].existing ? 'against the existing building' : `at the step to roof strip ${s.ends[e].strip + 1}`} stands on a post on wall ${ends[e].id}, which runs along under it.`, 'roof.purlinWall');
  }
  // an end against an existing building (an extension): a free-standing post on the slab beside its wall (freeposts.js)
  // an end at the step to the next roof strip with no wall across under it (a plan of more than one strip): the same,
  // a free-standing post in the room there, on the ground storey (an upper storey's floor cannot carry it)
  const joined = (e) => s.ends?.[e] && !s.ends[e].existing && s.ends[e].strip != null && onGround(h);
  const freeEnds = [s.a0, s.a1].filter((a, e) => !ends[e] && (s.ends?.[e]?.existing || joined(e)) && canFree(h));
  if (freeEnds.length && !line.quietCramped) for (const a of freeEnds) {
    const e = a === s.a0 ? 0 : 1, at = R.F.xy(a, c).map(Math.round).join(', '), room = roomAt(h, R.F.xy(a - (e ? 1 : -1) * 300, c));
    if (s.ends[e]?.existing) b.message('info', `${title}, roof strip ${s.id + 1}: its ${e ? 'end' : 'start'} against the existing building at (${at}) stands on a free-standing limträ post on a post base on the slab, beside the existing wall (which then carries none of it), a pad under it.`, 'roof.freePost');
    else b.message('info', `${title}, roof strip ${s.id + 1}: its ${e ? 'end' : 'start'} at the step to roof strip ${s.ends[e].strip + 1} (${at}) has no wall across under it – a free-standing limträ post${room ? ` in ${room}` : ''} on a post base on the slab carries it, a pad under it; a wall across there would carry it as well.`, 'roof.freePost');
  }
  if (ends.some((x, e) => !x && !freeEnds.includes(e ? s.a1 : s.a0))) { b.message('error', `${title}, roof strip ${s.id + 1}: no wall under the ${ends[0] ? 'end' : 'start'} of the ${line.kind === 'ridge' ? 'ridge beam' : 'purlin'} (${R.F.xy(ends[0] ? s.a1 : s.a0, c).map(Math.round).join(', ')}); choose trusses or put a wall there.`, 'roof.post'); return null; }
  // inner supports: a wall across the ridge under the beam (over a door: on its header), on an upper storey with a
  // wall under the post in the storey below
  const across = h.walls.filter((w) => !w.exterior && !ends.includes(w) && w.userLoadBearing !== false).map((w) => ({ w, a: R.F.ac(w.a)[0] }))
    .filter(({ w, a }) => a > s.a0 + 600 && a < s.a1 - 600 && wallAcross(h, R.F, a, c) === w);
  // an interior wall along the purlin marked load-bearing, right under it, carries it on posts along its length, on an
  // upper storey where a wall of the storey below runs under the post; one near it not marked: a hint
  const along = line.kind === 'purlin' ? alongSupports(h, R, s, c) : [];
  const reach = s.mono ? 0 : (S.purlin.max_shift * (s.c1 - s.c0)) / 2 / ((R.purlins || 1) + 1);   // how far purlinPlaces moves a purlin
  if (line.kind === 'purlin' && !along.length) for (const w of h.walls.filter((x) => !x.exterior && x.userLoadBearing == null)) {
    const A = R.F.ac(w.a), B = R.F.ac(w.b);
    if (Math.abs(A[1] - B[1]) < 1 && Math.abs(A[1] - c) <= reach + 0.5 && Math.min(Math.max(A[0], B[0]), s.a1) - Math.max(Math.min(A[0], B[0]), s.a0) > 1200 && carried(h, R, (A[0] + B[0]) / 2, A[1])) b.message('info', `${title}, roof strip ${s.id + 1}: wall ${w.id} runs along under it (${Math.round(Math.abs(A[1] - c))} mm aside) – mark it load-bearing and the purlin moves onto it, on posts on the wall (its doors and headers then carry as in a load-bearing wall).`, 'roof.purlinWall');
  }
  const inner = across.filter(({ a }) => carried(h, R, a, c)), below = across.filter(({ a }) => !carried(h, R, a, c));
  // the beam fits between the rafters and the wall plate: no deeper than the room under the rafters there
  const room = beamTop(s, h, R, c, 90) - h.H - 100, all = line.choice;
  const kindName = line.choice[0]?.kind === 'solid' ? 'solid timber' : 'limträ';
  if (line.kind === 'purlin') line = { ...line, choice: line.choice.filter((g) => g.depth <= beamTop(s, h, R, c, g.width) - h.H - 100) };
  // a purlin in a room: first the sections that leave the headroom under it (a wider, shallower one), then any
  const roomy = line.kind === 'purlin' && h.project.heated && !line.pinned ? line.choice.filter((g) => beamTop(s, h, R, c, g.width) - g.depth - (h.z ?? 0) >= S.purlin.min_headroom_mm) : [];
  // the bearing at a support: the post (at most 90 along the beam) or the frame of the wall under it, half of it for
  // each piece where two meet; where that is what decides, a steel bearing plate spreads it (rules roof_beam_plate)
  const BP = S.bearing_plate, wallAt = (a) => (a === s.a0 ? ends[0] : a === s.a1 ? ends[1] : [...across, ...along].find((x) => x.a === a)?.w);
  const contact = (sup, plate) => Math.min(...sup.map((a, i) => { const w = wallAt(a), t = w ? Math.min(90, refOf(w).t) : 90, inner = i > 0 && i < sup.length - 1; return plate ? (inner ? BP.length_mm / 2 : t + (BP.length_mm - 90) / 2) : inner ? t / 2 : t; }));
  const pick = (sup, only = null) => {
    const spans = sup.slice(1).map((a, i) => a - sup[i]), L = Math.max(...spans), size = (candidates, plate) => { const x = sizeMember({ ...common, candidates, L, load: { g: loads.gRoof, q: loads.snow.s, width: line.width }, held: h.rules.framing.roof.rafter_spacing_mm, limit: S.deflection.header, bearing: contact(sup, plate), support: plate ? 'the steel plate on the post' : 'the post' }); return x && plate ? { ...x, plate: true } : x; };
    const best = (candidates) => { const [p, q] = [false, true].map((x) => size(candidates, x)); return p?.ok && !(q?.ok && q.width * q.depth < p.width * p.depth) ? p : q; };
    if (only) return only.length ? best(only) : null;
    const r = roomy.length ? best(roomy) : null;
    return r?.ok ? r : best(line.choice);
  };
  // a purlin low under a flat roof: a deeper section that would pass but has no room under the rafters there – said
  // with the ways out (from about what pitch it fits, fewer purlins, a wall across under it)
  const deeper = (sup) => {
    const d = pick(sup, all.filter((g) => !line.choice.includes(g)));
    if (!d?.ok) return '';
    const run = s.mono ? (s.mono > 0 ? c - d.width / 2 - s.c0 : s.c1 - c - d.width / 2) : Math.min(c - d.width / 2 - s.c0, s.c1 - c - d.width / 2), base = beamTop(s, h, R, c, d.width) - h.H - 100 - run * R.tan;
    const deg = run > 0 ? Math.ceil((Math.atan((d.depth - base) / run) * 180) / Math.PI) : null;
    return ` – ${beamName(d)} would pass but needs ${d.depth} mm between the rafters and the wall plate, ${Math.round(beamTop(s, h, R, c, d.width) - h.H - 100)} mm here: ${deg && deg > R.pitch ? `a pitch of about ${deg}°, ` : ''}fewer purlins (Roof → Purlins: the lowest one then lies further up the slope) or a wall across under it`;
  };
  if (!line.choice.length) { if (line.quietCramped) return { ...line, beam: null, cramped: true }; b.message('error', `${title}, roof strip ${s.id + 1}: no ${kindName} section fits between the rafters and the wall plate there (${Math.round(room)} mm; pitch ${R.pitch}°)${line.kind === 'purlin' ? deeper([s.a0, ...inner.map((x) => x.a).sort((p, q) => p - q), s.a1]) || '; choose fewer purlins or a steeper roof' : '; choose fewer purlins or a steeper roof'}.`, 'roof.beam'); return null; }
  const base = [s.a0, ...along.map((x) => x.a), s.a1];
  let sup = base, beam = pick(sup);
  const withInner = inner.length ? [...base, ...inner.map((x) => x.a)].sort((p, q) => p - q) : null;
  if (!beam?.ok && withInner) { sup = withInner; beam = pick(sup); }
  else if (withInner && along.length) {
    // on a wall along it the purlin has posts in any case: the walls across carry it too where that gives a smaller one
    const alt = pick(withInner);
    if (alt?.ok && alt.width * alt.depth < beam.width * beam.depth) { sup = withInner; beam = alt; }
  } else if (withInner && !line.pinned) {
    const alt = pick(withInner);
    if (alt?.ok && alt.width * alt.depth < beam.width * beam.depth) b.message('info', `${title}, roof strip ${s.id + 1}: a post on wall ${inner.map((x) => x.w.id).join(', ')} would allow ${beamName(alt)} instead of ${beamName(beam)} (the wall and the slab under it then carry the post).`, 'roof.beamOption');
  }
  const longest = Math.max(...sup.slice(1).map((a, i) => a - sup[i])), gMax = stockOf(cat, beam) - 2 * cat.endTrim - cat.kerf;   // a piece with its end trims fits the stock
  if (longest > gMax) { b.message('error', `${title}, roof strip ${s.id + 1}: a span of ${Math.round(longest)} mm is longer than the longest ${beam?.kind === 'solid' ? 'plank' : 'glulam beam'} (${gMax} mm); put a wall across the ridge or choose trusses.`, 'roof.beamLength'); return null; }
  // no wall across under a span that fails: free-standing posts on the slab (freeposts.js); on an upper storey the
  // posts of its walls with no wall under them go on down as posts of the ground storey
  let advice = '', free = [], freeBelow = [];
  // a partition too weak for the post (heavy snow): the post beside it, free-standing
  if (beam?.ok && canFree(h) && onGround(h) && !line.noFree && inner.length) {
    const x = besideWeak(h, R, s, c, sup, inner, beam, pick);
    if (x) {
      ({ sup, beam } = x); free = [...free, ...x.free];
      for (const m of x.moved) b.message('info', `${title}, roof strip ${s.id + 1}: wall ${m.w.id} (studs ${refOf(m.w).stud.replace('x', ' × ')}) cannot carry the post even with ${S.post.max_studs} studs side by side – the post stands free beside it, ${Math.round(Math.abs(m.to - m.a))} mm along the ${line.kind === 'ridge' ? 'ridge beam' : 'purlin'}, a limträ post on a post base on the slab with a pad under it (a wall with deeper studs there carries it as well).`, 'roof.freePost');
    }
  }
  if (beam && !beam.ok && canFree(h) && !line.noFree && below.length) {
    const all = [s.a0, ...[...inner, ...below].map((x) => x.a).sort((p, q) => p - q), s.a1], alt = pick(all);
    if (alt?.ok) { sup = all; beam = alt; freeBelow = below.map((x) => x.a); b.message('info', `${title}, roof strip ${s.id + 1}: the posts on wall ${below.map((x) => x.w.id).join(', ')} have no wall under them in the storey below – each goes on down as a free-standing limträ post on a post base on the slab, with squash blocks in the floor and a pad under the slab (a wall of at least ${S.purlin.min_wall_below_mm} mm there carries it as well).`, 'roof.freePost'); }
  }
  if (beam && !beam.ok && canFree(h) && onGround(h) && !line.noFree) {
    const x = addFree(h, R, s, c, sup, pick);
    if (x) {
      ({ sup, beam, free } = x);
      for (const a of free) { const P = R.F.xy(a, c), room = roomAt(h, P), i = sup.indexOf(a); b.message('info', `${title}, roof strip ${s.id + 1}: a free-standing post at (${P.map(Math.round).join(', ')})${room ? ` in ${room}` : ''} – no wall across under the span of ${Math.round(sup[i + 1] - sup[i - 1])} mm; a limträ post on a post base on the slab with a pad under it (a wall across there carries the ${line.kind === 'ridge' ? 'ridge beam' : 'purlin'} as well).`, 'roof.freePost'); }
    }
  }
  if (beam && !beam.ok && below.length) {
    const all = [s.a0, ...[...inner, ...below].map((x) => x.a).sort((p, q) => p - q), s.a1], alt = pick(all), at = (x) => R.F.xy(x.a, c).map(Math.round).join(', ');
    advice = ` – a wall of at least ${S.purlin.min_wall_below_mm} mm in the storey below, in line with ${below.length > 1 ? 'walls' : 'wall'} ${below.map((x) => `${x.w.id} under (${at(x)})`).join(' and ')}, would carry ${below.length > 1 ? 'the posts' : 'a post'} there${alt?.ok ? ` (then ${beamName(alt)} passes, spans ${all.slice(1).map((a, i) => Math.round(a - all[i])).join(' + ')} mm)` : ''}`;
  }
  if (beam && !beam.ok && line.kind === 'purlin' && !line.pinned) advice += deeper(sup);
  const spans = sup.slice(1).map((a, i) => Math.round(a - sup[i])).join(' + '), plate = beam?.plate ? `, on steel bearing plates ${BP.thickness_mm} × ${BP.length_mm} on the posts` : '';
  b.strengthResult('beam', `${title}, roof strip ${s.id + 1}`, beam, beam?.kind === 'solid' ? `${beam.plies} × ${beam.section} ${beam.cls} (planks screwed together), spans ${spans} mm${plate}` : `limträ ${beam?.section} ${beam?.cls}, spans ${spans} mm${plate}`, roofSay(line.pinned, advice));
  if (beam?.kind === 'solid' && beam.load) plankScrews(h, s, line, beam);
  // a purlin in a room under the sloping ceiling: the headroom under it
  if (line.kind === 'purlin' && beam && h.project.heated) {
    const clear = beamTop(s, h, R, c, beam.width) - beam.depth - (h.z ?? 0), min = S.purlin.min_headroom_mm;
    if (clear < min) b.message('warning', `${title}, roof strip ${s.id + 1}: ${Math.round(clear)} mm above the floor under the purlin – less than ${min} mm headroom (practice); a steeper roof, a shallower purlin or purlins at another place.`, 'roof.purlinHeadroom');
  }
  if (along.length && beam) b.message('info', `${title}, roof strip ${s.id + 1}: carried by wall ${[...new Set(along.map((x) => x.w.id))].join(', ')} along it, on ${along.length} post${along.length > 1 ? 's' : ''} on the wall (at most ${S.purlin.wall_post_spacing_mm} mm apart, clear of its doors and windows).`, 'roof.purlinWall');
  return { ...line, beam, sup, ends, inner: [...inner, ...along, ...below.filter((x) => freeBelow.includes(x.a))], free: [...freeEnds, ...free], freeBelow, alongEnds, cramped: !!beam && !beam.ok && line.choice.length < all.length };
}

/**
 * The posts of a purlin on an interior wall along it marked load-bearing (the user's choice), right under it: from 300 inside each end of the wall
 * (within the strip) at most purlin.wall_post_spacing_mm apart, each moved clear of the doors and windows of the wall
 * (clearance_mm), on an upper storey only where a wall of the storey below runs under it. [{ w, a, along: true }]
 */
function alongSupports(h, R, s, c) {
  const P = h.rules.structure.purlin, out = [];
  for (const w of h.walls) {
    if (w.exterior || w.userLoadBearing !== true) continue;
    const A = R.F.ac(w.a), B = R.F.ac(w.b);
    if (Math.abs(A[1] - B[1]) > 1 || Math.abs(A[1] - c) > 1) continue;
    const lo = Math.max(Math.min(A[0], B[0]) + 300, s.a0 + 600), hi = Math.min(Math.max(A[0], B[0]) - 300, s.a1 - 600);
    if (hi - lo < 0) continue;
    const n = Math.max(1, Math.ceil((hi - lo) / P.wall_post_spacing_mm)), sg = Math.sign(B[0] - A[0]) || 1;
    // the openings of the wall as intervals of a, widened by the clearance
    const gaps = (h.openingList ?? h.project.building.openings ?? []).filter((o) => o.wall === w.id).map((o) => { const m = A[0] + sg * (w.len / 2 + o.centre), r = o.width / 2 + P.clearance_mm; return [m - r, m + r]; });
    const clear = (a) => { const g = gaps.find(([p, q]) => a > p && a < q); return !g ? a : [g[0], g[1]].filter((x) => x >= lo && x <= hi).sort((p, q) => Math.abs(p - a) - Math.abs(q - a))[0]; };
    for (let i = 0; i <= n; i++) {
      const a = clear(hi - lo < 1 ? lo : lo + ((hi - lo) * i) / n);
      if (a == null || out.some((x) => Math.abs(x.a - a) < 300) || !carried(h, R, a, c)) continue;
      out.push({ w, a: Math.round(a), along: true });
    }
  }
  return out;
}

/**
 * The screws between the planks of a solid purlin: a rafter that bears on one plank only (an uneven top) hands the share
 * of the other planks on through the screws within one rafter spacing (EN 1995-1-1 8.7.1, screws in shear).
 */
function plankScrews(h, s, line, beam) {
  const S = h.rules.structure, P = S.purlin.solid, cc = h.rules.framing.roof.rafter_spacing_mm, n = beam.plies;
  const F = ((beam.load.uls * cc) / 1000) * ((n - 1) / n) / (n > 2 ? 2 : 1), m = Math.max(1, Math.floor(cc / P.screw_step_mm)) * P.screw_rows, Rd = screw(S, 'structural_screw_6', beam.cls, 45, 35, h, S.snow.duration);
  result(h.b, 'joint', `${line.title}, roof strip ${s.id + 1}: planks screwed together`, `${n} × 45, screws ø6 in ${P.screw_rows} rows c/c ${P.screw_step_mm}`, [{ check: `screws ø6 between the planks, a rafter on one plank (${m} screws per rafter spacing)`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: Math.round((F / m) * 100) / 100, limit: Math.round(Rd * 100) / 100, u: F / m / Rd, unit: 'kN' }], 'a glulam purlin, or closer screws.', 'strength.roof');
}

/** The name of a beam along the ridge: limträ, or planks of 45 on edge screwed together (a solid purlin). */
export const beamName = (x) => (x?.kind === 'solid' ? `${x.plies} × ${x.section} ${x.cls} planks` : `limträ ${x?.section} ${x?.cls}`);

/** The longest piece of a beam along the ridge: glulam, or planks of 45 – the usual stock or the long lengths. */
export function stockOf(cat, x) {
  if (x?.kind !== 'solid') return cat.maxLengthOf('glulam', x?.section ?? '');
  return Math.max(cat.maxLengthOf('structural', x.section), cat.findSection(x.section, ['structural_long']) ? cat.maxLengthOf('structural_long', x.section) : 0);
}

/** The posts of a beam along the ridge on their walls (a glulam section as wide as the beam, at least 90 along the beam: on a thinner interior wall it stands 10 proud each side in the attic) and the studs under them (w.posts). */
export function linePosts(h, R, s, l, glulam) {
  const { b } = h, { beam, sup, ends, inner, c } = l;
  return sup.map((a, i) => {
    const share = ((i > 0 ? a - sup[i - 1] : 0) + (i < sup.length - 1 ? sup[i + 1] - a : 0)) / 2;   // mm of beam on this post
    if (l.free?.includes(a)) return freeSupport(h, R, s, l, glulam, a, share);
    const at0 = i === 0 || i === sup.length - 1 ? null : inner.find((x) => x.a === a), w = i === 0 ? ends[0] : i === sup.length - 1 ? ends[1] : at0.w;
    const at = at0 ?? ((i === 0 && l.alongEnds?.[0]) || (i === sup.length - 1 && l.alongEnds?.[1]) ? { along: true } : null);
    const frame = refOf(w);
    // on a wall along the beam the post turns: its width across the wall (and the beam), its depth along them
    const fits = (g) => g.width <= Math.max(90, frame.t) && g.width >= 90 && (at?.along ? g.depth >= 90 : g.depth >= (beam?.width ?? 90));
    const post = glulam.filter(fits).sort((p, q) => p.width * p.depth - q.width * q.depth)[0];
    if (!post) b.message('error', `${l.title}, roof strip ${s.id + 1}: no glulam post fits on wall ${w.id}.`, 'roof.post');
    const pw = (at?.along ? post?.depth : post?.width) ?? 90, pd = (at?.along ? post?.width : post?.depth) ?? 90;
    const P = R.F.ac(w.a);
    // the studs: as high as the storey, or – an interior wall up to the sloping ceiling of a storey and a half – up
    // to the underside of the beam
    const N = beam?.load ? (beam.load.uls * share) / 1000 : 0, ts = 45;
    if (w.userLoadBearing === false) b.message('warning', `Wall ${w.id} is marked not load-bearing, but it carries the end of the ${l.kind === 'ridge' ? 'ridge beam' : `purlin ${l.letter}`} (roof strip ${s.id + 1}): it is checked as load-bearing – mark it load-bearing, or choose trusses.`, 'roof.notBearing');
    const L = h.knee && !w.exterior && beam ? beamTop(s, h, R, c, beam.width) - beam.depth - (h.z ?? 0) - 2 * ts : undefined;
    const nS = postStuds(h, w, N, Math.ceil((at?.along ? pw : pd) / 45), L);
    // at an end on a wall along the beam that ends there too (against an existing building): in from the end stud
    const P0 = R.F.ac(w.a), P1 = R.F.ac(w.b), e = i === 0 ? 0 : i === sup.length - 1 ? 1 : -1, wallEnds = at?.along && e >= 0 && Math.abs((e ? Math.max(P0[0], P1[0]) : Math.min(P0[0], P1[0])) - a) < 50;
    const inset = wallEnds ? 55 + Math.max(0, (nS * 45 - pw) / 2) : 0;
    const a0 = e === 0 ? s.a0 + inset : e === 1 ? s.a1 - pw - inset : a - pw / 2;
    const ua = at?.along ? Math.abs(a0 + pw / 2 - P[0]) : Math.abs(c - P[1]);           // along the wall from its start
    const name = postName(s, i, sup.length, w, h.strips.length, l.letter);
    // over a door or window of the wall, or a window in the gable above it: on a header (openings.js)
    const entries = postOverOpening(w, { u: ua, half: (nS * 45) / 2, wall: name, N, ...(l.freeBelow?.includes(a) ? { freeBelow: true } : {}), G: ((beam?.load?.G ?? 0) * share) / 1e3, Q: ((beam?.load?.Q ?? 0) * share) / 1e3, ...(L ? { L } : {}) }, h.openingList ?? h.project.building.openings ?? [], (x) => postStuds(h, w, x, 2, L), (post?.depth ?? 90) / 2);
    // what stands on the top plate: the glulam post, or on a wall up to the sloping ceiling the beam itself (along the wall: all of it)
    const pack = nS * 45, seat = entries[0].gable ? null : seatOn(h, w, { N, pack, wide: L ? (at?.along ? pack : beam.width) : at?.along ? pw : pd, deep: L || at?.along ? Infinity : pw, spread: nS > Math.ceil((at?.along ? pw : pd) / 45) });
    if (seat?.plate) for (const x of entries) x.steel = seat.plate.t;
    w.posts = [...(w.posts ?? []), ...entries];
    w.loadBearing = w.loadBearing || !w.exterior;
    return { a0, pw, pd, section: post?.section, w, name, N, seat, ...(at?.along ? { along: true } : {}), ...(entries[0].gable ? { gable: entries[0].header, G: entries[0].G, Q: entries[0].Q } : {}) };
  });
}

/**
 * Beams of two roof strips that end over the same place of the wall between them (a mono-pitch roof over an L, ridges in
 * one line): their posts stand side by side on the plate, the studs under them are one pack for both loads.
 */
export function joinPosts(h) {
  for (const w of h.walls.filter((x) => (x.posts?.length ?? 0) > 1)) {
    const plain = (p) => !p.header && !p.jack && !p.gable, out = [];
    for (const p of [...w.posts].sort((x, y) => x.u - y.u)) {
      const q = out.at(-1);
      if (!q || !plain(p) || !plain(q) || q.L !== p.L || p.u - q.u >= p.half + q.half) { out.push(p); continue; }
      const N = q.N + p.N, n = postStuds(h, w, N, Math.round((2 * Math.max(p.half, q.half)) / 45), p.L);
      out[out.length - 1] = { ...q, u: (q.u * q.N + p.u * p.N) / (N || 1), half: (n * 45) / 2, N, G: q.G + p.G, Q: q.Q + p.Q, also: [...(q.also ?? []), p.wall] };
    }
    if (out.length < w.posts.length) w.posts = out;
  }
}

/** A free-standing post of a beam along the ridge (freeposts.js): standing on the slab, recorded for its pad (slab.js). */
function freeSupport(h, R, s, l, glulam, a, share) {
  const { beam, c } = l, g0 = h.levels?.[0] ?? h, zt = beamTop(s, h, R, c, beam.width), L = zt - beam.depth - (h.z ?? 0);
  const N = (beam.load.uls * share) / 1000, G = (beam.load.G * share) / 1e3, Q = (beam.load.Q * share) / 1e3, post = freePost(h, glulam, beam.width, L, N);
  const name = `${l.kind === 'ridge' ? 'ridge' : 'purlin'} post ${h.strips.length > 1 ? `${s.id + 1}.` : ''}${l.letter ?? ''}${l.sup.indexOf(a) + 1}, free-standing`;
  const i = l.sup.indexOf(a), end = i === 0 ? 1 : i === l.sup.length - 1 ? -1 : 0;
  // at an end: 10 mm clear of the existing wall (or the step to the next strip), moved in until it is 100 mm clear of the
  // walls across there (10 mm of those along the beam) – at the existing building only of the walls along the beam (the existing wall
  // across it is behind the post)
  const e = i === 0 ? 0 : 1, existing = !!s.ends?.[e]?.existing;
  const free = (x) => g0.walls.every((w) => {
    const P = R.F.xy(x, c), d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d), u = ((P[0] - w.a[0]) * d[0] + (P[1] - w.a[1]) * d[1]) / L;
    const along = Math.abs(R.F.ac(w.a)[1] - R.F.ac(w.b)[1]) < 1, off = Math.abs((P[0] - w.a[0]) * d[1] - (P[1] - w.a[1]) * d[0]) / L;
    // beside a wall along the beam just clear of it; an exterior wall lies inside its line: clear of its lining too
    const half = (along ? post.depth : post.width) / 2, lining = w.exterior && !existing ? Math.max(0, ...w.layers.map((x) => x.q)) + half + 10 : 0;
    const r = Math.max(refOf(w).t / 2 + half + (along ? 10 : 100), lining);
    return (existing && !along) || off > r || u < -r || u > L + r;
  });
  const step = end ? Array.from({ length: 13 }, (_, k) => k * 100).find((k) => free(a + end * (10 + k + post.width / 2))) ?? null : 0;
  if (step == null) h.b.message('error', `${l.title}, roof strip ${s.id + 1}: no room for a free-standing post at its ${e ? 'end' : 'start'} (${R.F.xy(a, c).map(Math.round).join(', ')}), clear of the walls there; put a wall across under it.`, 'roof.post');
  const a0 = end > 0 ? a + 10 + (step ?? 0) : end < 0 ? a - 10 - (step ?? 0) - post.width : a - post.width / 2;
  const door = step == null ? null : doorAt(h, R.F.xy(a0 + post.width / 2, c), Math.max(post.width, post.depth) / 2);
  if (door) h.b.message('warning', `${l.title}, roof strip ${s.id + 1}: the free-standing post at (${R.F.xy(a0 + post.width / 2, c).map(Math.round).join(', ')}) stands in the way through door ${door.id} in wall ${door.wall}; move the door along its wall, or put a wall with studs of 95 or a wall across there to carry the beam.`, 'roof.freePostDoor');
  if (step != null) (g0.freePosts ??= []).push({ at: R.F.xy(a0 + post.width / 2, c), name, N, G, Q, pw: post.width, pd: post.depth });
  return { a0, pw: post.width, pd: post.depth, section: step == null ? undefined : post.section, w: null, free: true, zFoot: h.z ?? 0, name, N };
}

/** The texts of the strength result of a roof member (pinned: the user chose the section, it is not replaced); planks side by side have `plies`, a rafter has none. */
export function roofSay(pinned, advice = '') {
  const pct = (r) => `${percentOf(r.result?.utilisation ?? 0)} %`;
  return {
    code: 'strength.roof',
    info: (top, r, member, name) => `${member}: ${name}, utilisation ${pct(r)} (${r.result.governs}).`,
    error: (top, r, member) => `Strength: ${member} – ${pinned ? `the chosen section ${r.section}` : 'no section'} passes; ${pinned ? 'it' : `the largest, ${r.plies ? `${r.plies} × ${r.section}` : r.section},`} reaches ${pct(r)} in ${r.result.governs}${advice}.`,
  };
}
