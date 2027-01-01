// The roof of a house (docs/plan.md §7.6): per roof strip (roofplan.js) a gable roof on
//   - trusses (*takstolar*, default): drawn and ordered by span from the truss maker (W truss c/c 1200, a gable truss
//     with studs at an exposed gable), a truss anchor at each bearing; the truss maker designs them on the loads given;
//   - or rafters on a glulam ridge beam (*ås*) on posts: rafters and beam sized by calculation, posts on the gables
//     (double studs below) or on a wall across the ridge.
// Above: roof boarding (*råspont*), underlay, the covering on its battens, fascia and barge boards, eaves ventilation;
// under trusses a ceiling of battens (*glespanel*), vapour barrier, plasterboard and loose-fill insulation (cold attic),
// under rafters a sloping (vaulted) ceiling insulated between the rafters.
import { trussOrderLoads } from './trussorder.js';
import { ORDER_END, closeMessage } from './trusstexts.js';
import { frameOf, underside, tributary, trussSpacing, stripRoof, ofStrip, warmStrip } from './roofplan.js';
import { spacedPositions, clsOf } from '../common.js';
import { wallAbove } from './floorgeom.js';
import { rad } from '../../core/geometry.js';
import { axes } from '../../core/builder.js';
import { prepareTie, tieRafters, collars } from './tieroof.js';
import { heelCladding, SITE, prepareSiteTruss, siteTrusses } from './sitetruss.js';
import { buildLoft, loftKind, trussPositions } from './loft.js';
import { chordOf, hasRoom, roomSection, roomWebs } from './roomtruss.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { beamTop, joinPosts, ridgeSupports } from './ridgebeam.js';
import { prepareNotch, rafterBoard, screwAt, seatOf } from './rafternotch.js';
import { peakPressure, roofWind } from '../../structure/loads.js';
import { gableWindows, exposure, gables } from './roofgable.js';
import { stepGable } from './stepgable.js';
import { beamsAndPosts, gableStuds, seat, seatPlates } from './rafterparts.js';
import { covering, chordDepth, ceiling, roofQuantities } from './rooflayers.js';
import { trussShapes } from './trussshape.js';
import { hipAllowed, hipTrusses, hipCovering, hipPlan, turnR } from './hiproof.js';
import { HOLD, nailing, placePlate } from './nailplates.js';
import { monoAllowed, monoTrusses, highEdge } from './monoroof.js';
import { monoRafters, monoSupports } from './monorafters.js';
import { asksValley, hipLAllowed, lTrusses, lCovering, lPlan, lWingRect, geometry as lGeometry } from './hipl.js';

/** Everything the roof needs before the walls are framed: geometry, checks and, for a ridge beam, its posts. */
export function prepareRoof(h) {
  const { project, rules, b } = h, roof = project.building.roof, HR = rules.framing.house_roof;
  const F = frameOf(roof.ridge ?? 'x'), A = axes(b, { u: F.along, v: F.across });
  const pitch = roof.pitch, tan = Math.tan(rad(pitch)), ca = Math.cos(rad(pitch));
  const cov = HR.coverings[roof.covering];
  const R = { F, A, pitch, tan, ca, cov, HR, roof, ov: roof.overhang, ovG: roof.gableOverhang ?? Math.min(roof.overhang, 300), ok: true };
  if (!cov) { b.message('error', `Roof covering ${roof.covering} is not in rules/framing.yaml (house_roof.coverings).`, 'roof.covering'); R.ok = false; return R; }
  if (pitch < cov.min_pitch) b.message('error', `Roof: ${roof.covering.replace(/_/g, ' ')} needs a pitch of at least ${cov.min_pitch}° (product data); this roof has ${pitch}°.`, 'roof.pitch');
  if (h.stripError) { b.message('error', `Roof: ${h.stripError}. Only gable roofs over strips along the ridge are generated so far; change the ridge direction or the plan.`, 'roof.shape'); R.ok = false; return R; }
  R.hip = roof.shape === 'hip';
  if (R.hip) { R.ovG = R.ov; if (!hipAllowed(h, R) || (h.strips[0].hipL && !hipLAllowed(h, R))) { R.ok = false; return R; } }
  else if (h.strips[0]?.hipL && !hipLAllowed(h, R)) { R.ok = false; return R; }   // a gable roof over a plan with wings, with valleys
  else if (asksValley(roof) && h.strips.length > 1) { b.message('error', 'Gable roof with a valley: generated for a plan with wings across the main roof (an L, a T, a U); turn the ridge direction, or choose stepped roof strips.', 'roof.lRoof'); R.ok = false; return R; }
  R.mono = roof.shape === 'mono';
  if (R.mono && !monoAllowed(h, R)) { R.ok = false; return R; }
  R.ridgeBeam = roof.structure === 'ridge_beam';
  R.attic = roof.structure === 'attic_truss';                 // factory trusses with a room, on the geometry of the tie roof
  R.tie = roof.structure === 'rafter_tie' || R.attic;
  if (R.attic && !h.tie) { b.message('error', 'Attic trusses (vindsstolar) are generated over a storey and a half (an upper storey with knee walls) on a rectangular plan; choose that, or trusses.', 'roof.attic'); R.ok = false; return R; }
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
  // – or, notched (rafternotch.js), as deep as the notch under the top of the plate, the cladding fitted round it
  const lift = (x) => (x.notch ? -seatOf(x, x.notch.t).dv : x.ridgeBeam && ext ? -Math.min(...ext.layers.map((l) => l.p)) * tan : 0);
  const site = project.site ?? {}, W = rules.structure.wind, zr = (h.z ?? 0) + h.H + (Math.max(0, ...h.strips.map((s) => s.c1 - s.c0)) / (R.mono ? 1 : 2)) * tan + 600;
  R.windK = roofWind(rules.structure, { g: h.loads.gRoof, s: h.loads.snow.s, psi0: h.loads.snow.psi0, pitch, qp: peakPressure(rules.structure, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, zr / 1000).qp, serviceClass: h.loads.serviceClass }).k;
  const supports = (hx, Rx) => (Rx.mono ? monoSupports(hx, Rx) : ridgeSupports(hx, Rx));
  if (R.ridgeBeam) prepareNotch(h, R, (hx, Rx) => { Rx.lift = lift(Rx); supports(hx, Rx); });
  R.lift = lift(R);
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
  if (R.coldTie ? h.ceilingTie.parts : R.tie && h.strips.length > 1) tieStrips(h, R);
  else if (R.tie) prepareTie(h, R, h.ceilingTie ?? h.levels?.[0]?.floor);
  else if (!R.ridgeBeam) {
    const T = HR.truss;
    // mono trusses go lower: a single slope with no ridge joint (the covering still sets its own minimum)
    const lo = R.mono ? T.mono_min_pitch : T.min_pitch;
    if (pitch < lo || pitch > T.max_pitch) b.message('error', R.mono ? `Roof: mono trusses are made for pitches of ${lo}–${T.max_pitch}° (truss makers); this roof has ${pitch}°.` : `Roof: trusses are made for pitches of ${lo}–${T.max_pitch}° (truss makers); this roof has ${pitch}°.`, 'roof.pitch');
    else if (R.mono && pitch < T.min_pitch) b.message('info', `Roof: a mono-pitch roof of ${pitch}° – below ${T.min_pitch}° the snow lies longer and leaves and moss stay; sheet metal with standing seams or a roofing felt for low pitches, and the truss maker confirms the pitch (practice).`, 'roof.pitch');
    R.hT = Number(T.top_chord.split('x')[1]);
    if (R.siteBuilt) {
      // on an interior support: the wall as for factory trusses, the truss designed on three supports (sitetruss.js)
      if (roof.trussSupport === 'interior') trussSupports(h, R);
      prepareSiteTruss(h, R);
    } else {
      if (roof.trussSupport === 'interior') trussSupports(h, R);
      for (const s of h.strips) if (s.c1 - s.c0 > T.max_span_mm) b.message('error', `Roof: a truss span of ${Math.round(s.c1 - s.c0)} mm is more than the ${T.max_span_mm} mm truss makers deliver; add a load-bearing wall and ask the truss maker.`, 'roof.span');
    }
  } else supports(h, R);
  if (R.ridgeBeam && h.strips.length > 1) joinPosts(h);
  R.build = (cov.boarding ? Number(cov.boarding.split('x')[0]) : 0) + cov.counter_batten + cov.batten + cov.tile_mm;
  return R;
}

/**
 * Trusses on an interior support (*mellanstöd*): per strip the interior wall of the top storey along the ridge that
 * runs the whole strip, nearest the middle (in its middle half); it becomes load-bearing and carries the reaction of
 * a two-span truss (roofplan.js tributary). The truss maker designs factory trusses for it; site-built trusses are
 * designed on the three supports (sitetruss.js). A strip without such a wall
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
 * Rafters on the ceiling joists over several roof strips: each strip sized on its own span (R.tieStrips: rafters,
 * plates, collars; roofplan.js stripRoof); the roof itself keeps those of the widest strip.
 */
function tieStrips(h, R) {
  const { b } = h, fl = R.coldTie ? null : h.levels[0].floor, own = new Map();
  // a storey and a half: the floor band of each strip, with the stairs, dormers and roof windows in it (storey.js: one joist depth)
  const parts = h.ceilingTie?.parts ?? h.strips.map((s) => ({ ...fl, strip: s.id, groups: fl.groups.filter((g) => Math.abs(g.a0 - s.a0) < 1 && Math.abs(g.c0 - (g.over?.[0] ?? 0) - s.c0) < 1), stairs: fl.stairs && fl.stairs.g.a0 > s.a0 - 1 && fl.stairs.g.a1 < s.a1 + 1 ? fl.stairs : null }));
  const wide = h.ceilingTie?.strip ?? h.strips.reduce((p, q) => (q.c1 - q.c0 > p.c1 - p.c0 ? q : p)).id;
  if (R.warm) atticsJoin(h);
  for (const p of parts) {
    const s = h.strips.find((x) => x.id === p.strip), n = `oof strip ${s.id + 1}`;
    const hb = Object.assign(Object.create(b), { message: (type, text, code) => b.message(type, `R${n} – ${text}`, code), strength: { push: (x) => b.strength.push({ ...x, member: `${x.member}, r${n}` }) } });
    const Rs = { ...R, warm: R.warm && warmStrip(h, s) };   // the insulated storage attic is the strip of the hatch or all of them, the others stay cold
    prepareTie({ ...inStrip(h, s), b: hb }, Rs, p);
    if (!Rs.ok) R.ok = false;
    const { tieInfo, plates, collar, footPost, rafterGroups, warm, warmBU } = Rs;
    own.set(s.id, { tieInfo, plates, collar, footPost, rafterGroups, warm, warmBU });
  }
  R.tieStrips = own;
  Object.assign(R, own.get(wide), { warm: R.warm });
  if (fl) fl.plates = R.plates;
}

/**
 * Insulated storage attics on both sides of a step: one room, a partition with a doorway between them on the side of every
 * strip that is wider than the overlap (warmstep.js). ends[e].through: the attic beside is warm too; ends[e].bare: this
 * strip lies within the other one, whose partition closes it – none of its own.
 */
function atticsJoin(h) {
  for (const s of h.strips) for (const x of s.ends) {
    if (x?.strip == null || !h.strips.every((y) => (y.id !== s.id && y.id !== x.strip) || warmStrip(h, y))) continue;
    x.through = true; x.bare = x.c0 - s.c0 < 1 && s.c1 - x.c1 < 1;
  }
}

/** The rafters of a tie roof over strip s; on a storey and a half over several strips with its own dormers and roof windows, gathered in R. */
function halfStrip(h, R, Rs, s, geo) {
  if (!R.tieStrips || R.coldTie) { tieRafters(h, Rs, geo); return; }
  const H = { ...inStrip(h, s), strips: [s], levels: h.levels };
  tieRafters(H, Rs, geo);
  if (Rs.dormerOut) R.dormerOut = Rs.dormerOut;                       // (Rs starts from those of the strips before it)
  if (H.roofWindows.length) R.roofWindowOut = [...(R.roofWindowOut ?? []), ...(Rs.roofWindowOut ?? [])];
}

/** The context of one strip with only its own dormers and roof windows. */
const inStrip = (h, s) => { const here = (d) => (d.aL ?? d.a ?? s.a0) >= s.a0 - 1 && (d.aR ?? d.a ?? s.a1) <= s.a1 + 1; return { ...ofStrip(h, s), dormers: (h.dormers ?? []).filter(here), roofWindows: (h.roofWindows ?? []).filter(here) }; };

/**
 * What the roof framing plan writes on a strip, in plan coordinates: trusses (spacing) or rafters (section, spacing),
 * the ridge beam (section, class, line, spans, joints over the posts) and its posts (number as in the messages, the
 * wall, a glulam post or the studs of a wall that runs up to the beam).
 */
function frameSummary(h, R, s) {
  const rules = h.rules;
  if (R.attic) return { strip: s.id + 1, kind: 'trusses', attic: true, spacing: R.tieInfo.spacing, chord: R.HR.attic_truss.top_chord };
  if (R.tie) return { strip: s.id + 1, kind: 'rafter_tie', rafter: `45x${R.tieInfo?.rafter?.depth}`, cls: R.tieInfo?.rafter?.depth ? clsOf(h, R.tieInfo.rafter.depth) : null, spacing: R.tieInfo?.fl?.spacing ?? R.tieInfo?.spacing, beam: null, posts: [], plates: nailing(h, R), ...(R.coldTie ? { cold: { joist: `45x${R.tieInfo.fl.depth}`, foot: R.lift ?? 0, ...(R.footPost ? { post: { section: R.footPost.section, gw: R.footPost.gw } } : {}), z: h.H } } : {}), ...(R.collar ? { collar: { section: `45x${R.collar.depth}`, ceil: R.collar.ceil, bolts: R.collar.bolts, d: R.collar.boltD ?? R.HR.collar.bolt_d, pair: !!R.collar.pair, above: R.coldTie ? Math.round(R.collar.zu + (R.lift ?? 0)) : null } } : {}) };
  if (R.siteBuilt) return { strip: s.id + 1, kind: 'trusses', site: true, spacing: trussSpacing(rules.framing.roof, R.roof), chord: `45x${R.site.get(s.id).ht}`, web: `45x${R.site.get(s.id).hw}` };
  if (!R.ridgeBeam) return { strip: s.id + 1, kind: 'trusses', spacing: rules.framing.roof.truss_spacing_mm, chord: R.HR.truss.top_chord, ...(hasRoom(h, R, s) ? { bottom: chordOf(h, R, s) } : {}), ...(R.hip ? { hip: hipPlan(h, R, s).labels } : {}) };
  const info = R.strip.get(s.id);
  if (info?.mono && info.ok) return monoSummary(h, R, s, info);
  if (!info?.beam) return { strip: s.id + 1, kind: 'ridge_beam', rafter: `45x${info?.rafter?.depth}`, spacing: rules.framing.roof.rafter_spacing_mm, beam: null, posts: [] };
  const { line, posts } = summaryParts(R, s);
  const purlins = info.lines.filter((l) => l.kind === 'purlin');
  return {
    strip: s.id + 1, kind: 'ridge_beam', rafter: `45x${info.rafter.depth}`, cls: info.rafter.cls, spacing: rules.framing.roof.rafter_spacing_mm,
    beam: line(info.lines[0]),
    ...(purlins.length ? { purlins: purlins.map((l) => ({ letter: l.letter, ...line(l) })) } : {}),
    posts: info.lines.flatMap(posts),
    ...(info.collar ? { collar: { section: `45x${info.collar.depth}`, ceil: info.collar.ceil, bolts: info.collar.bolts, d: info.collar.boltD, pair: false, above: null } } : {}),
  };
}

/** What the framing plan writes for a mono-pitch roof on rafters: the rafters, the purlins and their posts, the knee wall. */
function monoSummary(h, R, s, info) {
  const { line, posts } = summaryParts(R, s), k = s.mono, cw = k > 0 ? s.c1 : s.c0;
  return {
    strip: s.id + 1, kind: 'ridge_beam', mono: true, rafter: `45x${info.rafter.depth}`, cls: info.rafter.cls, spacing: h.rules.framing.roof.rafter_spacing_mm, beam: null,
    ...(info.lines.length ? { purlins: info.lines.map((l) => ({ letter: l.letter, ...line(l) })) } : {}),
    posts: info.lines.flatMap(posts), knee: { line: [R.F.xy(s.a0, cw - (k * Number(info.knee?.section.split('x')[1] ?? 0)) / 2), R.F.xy(s.a1, cw - (k * Number(info.knee?.section.split('x')[1] ?? 0)) / 2)], section: info.knee?.section, height: info.knee?.height, wall: info.knee?.wall },
  };
}

/** The beams and posts of a strip as the framing plan draws them, in plan coordinates. */
function summaryParts(R, s) {
  const line = (l) => ({ section: l.beam.section, cls: l.beam.cls, ...(l.beam.kind === 'solid' ? { plies: l.beam.plies } : {}), line: [R.F.xy(s.a0, l.c), R.F.xy(s.a1, l.c)], joints: l.sup.slice(1, -1).map((a) => R.F.xy(a, l.c)), spans: l.sup.slice(1).map((a, i) => Math.round(a - l.sup[i])), sup: l.sup.map((a) => R.F.xy(a, l.c)) });
  const posts = (l) => l.posts.map((p) => {
    if (p.free) return { no: p.name.replace(/^(?:ridge|purlin) post (\S+), free-standing$/, '$1'), wall: null, free: true, at: R.F.xy(p.a0 + p.pw / 2, l.c), post: p.section, studs: null, stud: null };
    const pk = p.w.posts?.find((x) => x.wall === p.name || x.also?.includes(p.name));
    const frame = refOf(p.w);
    return { no: p.name.replace(/^(?:ridge|purlin) post (\S+) on wall .*$/, '$1'), wall: p.w.id, at: R.F.xy(p.a0 + p.pw / 2, l.c), post: p.w.top ? null : p.section, studs: pk ? Math.round((2 * pk.half) / 45) : null, stud: frame?.stud };
  });
  return { line, posts };
}

/** Build the roof after the walls. Returns what the views need. */
export function buildRoof(h, R, members) {
  const { b, H } = h;
  if (!R.ok) return { rects: [], ridgeHeight: H };
  const out = { rects: [], ridgeHeight: H, area: 0, eaves: 0, ridge: 0, barge: 0, gable: 0, eavesRuns: [], slopes: [] };
  for (const s of h.strips) {
    const zU0 = underside(s, H, R.tan), zU = (c) => zU0(c) + R.lift, cm = s.mono ? highEdge(s, R) : (s.c0 + s.c1) / 2;
    const info = R.ridgeBeam ? R.strip.get(s.id) : null;
    const hT = chordDepth(R, s);
    const geo = { s, zU, cm, hT, zT: (c) => zU(c) + hT / R.ca, ext: [s.ends[0] ? 0 : R.ovG, s.ends[1] ? 0 : R.ovG] };
    b.begin(`Roof strip ${s.id + 1}`, R.attic ? 'attic trusses (vindsstolar)' : R.coldTie ? 'rafters with the ceiling joists as tie (sparrtak)' : R.tie ? 'rafters with the floor as tie (sparrtak)' : R.ridgeBeam ? (s.mono ? `rafters of a mono-pitch roof${R.purlins ? ' on purlins (åsar)' : ''}, a knee wall on the high wall` : `rafters on a glulam ridge beam${R.purlins ? ' and purlins (åsar)' : ''}`) : R.siteBuilt ? 'site-built trusses (egenbyggda takstolar) c/c 1200' : 'trusses (takstolar) c/c 1200');
    const Rs = stripRoof(R, s);
    if (R.tie) { halfStrip(h, R, Rs, s, geo); stepGable(h, Rs, geo, out); if (R.tieStrips) Object.assign(R.tieStrips.get(s.id), { gableWins: Rs.gableWins, warmBU: Rs.warmBU }); }
    else if (R.siteBuilt) siteTrusses(h, R, { ...geo, exposed: [0, 1].map((e) => exposure(h, R, geo, e).length > 0) });
    else if (R.ridgeBeam) { if (info.mono) { if (info.ok) monoRafters(h, R, geo, info, out); } else if (info.beam) rafterRoof(h, R, geo, info, members); } else if (s.hipL) lTrusses(h, R, geo); else if (R.hip) hipTrusses(h, R, geo); else if (s.mono) monoTrusses(h, R, geo); else trusses(h, R, geo);
    (s.hipL ? lCovering : R.hip ? hipCovering : covering)(h, R, geo, out);
    b.end();
    if (!R.hip && (!R.tie || R.coldTie)) gables(h, Rs, geo, out);   // under a tie roof over a 1½ storey the gable walls run up to the rafters
    else if (R.tieStrips) gables(h, Rs, { ...geo, s: { ...s, ends: s.ends.map((x) => x ?? { existing: 'gable wall' }) } }, out);   // only the part above the lower roof at a step
    if (s.hipL?.gable) for (const { strip: W } of s.hipL.wings) {
      // the gable at the outer end of a wing under a gable roof (hipl.js), in the wing's frame
      const T = turnR(h, R), first = !W.hip.gables[1];
      gables(h, T, { ...lGeometry(h, T, W), s: { ...W, ends: first ? [null, { existing: 'L' }] : [{ existing: 'L' }, null] } }, out);
    }
    const lean = (k) => (s.lean?.k === k ? 0 : R.ov);   // a lean-to roof ends at the existing wall
    const [x0, y0] = R.F.xy(s.a0 - geo.ext[0], s.c0 - lean(-1)), [x1, y1] = R.F.xy(s.a1 + geo.ext[1], s.c1 + lean(1));
    out.rects.push({ frame: [R.F.xy(s.a0, s.c0), R.F.xy(s.a1, s.c1)], x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), ridge: R.hip ? [R.F.xy(s.a0 + (s.c1 - s.c0) / 2, cm), R.F.xy(s.a1 - (s.c1 - s.c0) / 2, cm)] : [R.F.xy(s.a0 - geo.ext[0], cm), R.F.xy(s.a1 + geo.ext[1], cm)], ...(R.hip || s.hipL ? { hips: (s.hipL ? lPlan(h, R, s, out) : hipPlan(h, R, s)).hips } : {}), ...(s.mono ? { mono: s.mono } : {}), ...(s.hipL?.gable ? { gableEnds: true } : {}) });
    out.ridgeHeight = Math.max(out.ridgeHeight, geo.zT(cm) + R.build / R.ca);
    for (const x of s.hipL?.wings ?? []) out.rects.push(lWingRect(R, s, out, x));
  }
  if (R.ridgeBeam) out.rafterDepths = [...R.strip.values()].map((x) => x.rafter.depth);
  if (R.tie) out.rafterDepths = R.tieStrips ? h.strips.map((s) => chordDepth(R, s)) : [R.tieInfo.rafter.depth];
  if (R.siteBuilt) Object.assign(out, { trussDrawings: R.siteDrawings ?? [], chord: Math.max(...[...R.site.values()].map((d) => d.hb)), trussSpacing: trussSpacing(h.rules.framing.roof, R.roof) });
  trussOrderLoads(h, R);
  out.frame = h.strips.map((s) => frameSummary(h, stripRoof(R, s), s));
  for (const o of h.gableList ?? []) if (!o.placed) b.message('error', `Gable window ${o.id} does not stand in a gable (wall ${o.wall}): it needs a gable wall across the ridge, under rafters on a ridge beam or, on one storey, rafter pairs on the ceiling joists.`, 'opening.gable');
  // an opening window of an attic with a floor, more than 2 m above the ground
  const low = R.coldTie && R.roof.loft ? (h.gableList ?? []).filter((o) => o.placed && (o.sill ?? R.HR.gable_window.sill_mm) <= 1800).map((o) => o.id) : [];
  if (low.length) b.message('info', `Gable windows ${low.join(', ')} of the attic: where young children can come, a window that opens needs a safety catch${(h.gableList ?? []).some((o) => o.placed && (o.sill ?? R.HR.gable_window.sill_mm) < 600) ? ', which also holds it shut and at an opening of at most 100 mm' : ''} (BFS 2024:9 2 kap. 4 §).`, 'opening.childSafety');
  if (R.roof.loft) buildLoft(h, R, out);
  ceiling(h, R, out);
  roofQuantities(h, R, out);
  return out;
}

/** Trusses of one strip as drawn shapes; ordered by span; a truss anchor at each bearing. */
export function trusses(h, R, g) {
  const { b, H, rules } = h, T = R.HR.truss, { s, zU, cm } = g, D = s.c1 - s.c0, A = R.A;
  const hb = Number(chordOf(h, R, s).split('x')[1]), tw = Number(T.web.split('x')[1]), cE = R.ov, room = hasRoom(h, R, s) ? roomSection(h, R, s) : null;
  const xs = trussPositions(h, R, s).xs;
  closeMessage(h);
  const { shape, bar } = trussShapes(h, R);
  const exposed = [0, 1].map((e) => exposure(h, R, g, e).length > 0);
  xs.forEach((a, i) => {
    const gable = (i === 0 && exposed[0]) || (i === xs.length - 1 && exposed[1]);
    if (R.lift > 0) {
      // raised heel: the bottom chord full length, at each end a heel post up to the top chord and a diagonal from its
      // top down to the bottom chord (a post alone is a mechanism, rules site_truss.heel); the truss maker designs it
      const HL = rules.structure.site_truss.heel, run = Math.max(HL.diagonal_min_run_mm, HL.diagonal_run * (R.heel - hb));
      for (const [e, d] of [[s.c0 + hb / 2, 1], [s.c1 - hb / 2, -1]]) bar(['Truss heel diagonal', ROLE.trussHeelDiagonal], a, [e, zU(e) - tw / 2], [e + d * run, H + hb]);
      shape(['Truss bottom chord', ROLE.trussBottomChord], a, [[s.c0, H], [s.c1, H], [s.c1, H + hb], [s.c0, H + hb]]);
      for (const [c0, c1] of [[s.c0, s.c0 + hb], [s.c1 - hb, s.c1]]) shape(['Truss heel post', ROLE.trussHeelPost], a, [[c0, H + hb], [c1, H + hb], [c1, zU(c0 === s.c0 ? c0 : c1)], [c0, zU(c0 === s.c0 ? c0 : c1)]]);
    } else shape(['Truss bottom chord', ROLE.trussBottomChord], a, [[s.c0, H], [s.c1, H], [s.c1 - hb / R.tan, H + hb], [s.c0 + hb / R.tan, H + hb]]);
    for (const sd of [-1, 1]) {
      const ce = sd < 0 ? s.c0 - cE : s.c1 + cE;
      shape(['Truss top chord', ROLE.trussTopChord], a, [[ce, zU(ce)], [cm, zU(cm)], [cm, zU(cm) + R.hT / R.ca], [ce, zU(ce) + R.hT / R.ca]]);
    }
    // W (Fink) webs: from the third points of the bottom chord to the quarter points of the top chords and the ridge
    const q1 = s.c0 + D / 4, q3 = s.c1 - D / 4, t1 = s.c0 + D / 3, t2 = s.c1 - D / 3;
    if (room && !gable) roomWebs(h, R, g, { shape, bar }, a);
    else for (const [p, q] of [[[t1, H + hb], [q1, zU(q1)]], [[t1, H + hb], [cm, zU(cm)]], [[t2, H + hb], [cm, zU(cm)]], [[t2, H + hb], [q3, zU(q3)]]]) bar(['Truss web', ROLE.trussWeb], a, p, q);
    if (gable) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar(['Gable truss stud', ROLE.gableTrussStud], a, [c, H + hb], [c, zU(c)]);
    for (const c of [s.c0 + 60, s.c1 - 60, ...(s.mid != null ? [s.mid] : [])]) b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, c, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, both bearings' });
    const mid = s.mid != null ? `, on an interior support (mellanstöd) ${Math.round(s.mid - s.c0)} mm from the eaves` : '';
    const span = Math.round(D), note = `roof strip ${s.id + 1}: span ${span} mm (outside of the framing)${mid}, pitch ${R.pitch}°, eaves overhang ${R.ov} mm, c/c ${rules.framing.roof.truss_spacing_mm}`;
    b.unit(gable ? 'gable_truss' : room ? 'attic_truss' : 'roof_truss', span, 1000, room && !gable ? `${note}, with a storage room ${Math.round(room.hi - room.lo)} mm wide between the knee posts` : note, `span ${span} mm, ${R.pitch}°`);
  });
  if (R.heel > 0) heelCladding(h, R, g, R.heel, xs.length);   // wind barrier and cladding on over the heel posts
  const midNote = s.mid != null ? `, on an interior support (mellanstöd): wall ${s.midWall}, ${Math.round(s.mid - s.c0)} mm from the eaves (two spans; the support carries ${(tributary(h.walls.find((w) => w.id === s.midWall), h.strips, R.roof, rules.framing.roof) / 1000).toFixed(2)} m of roof)` : '';
  b.infoLine(`Truss order, roof strip ${s.id + 1}`, `${xs.length} trusses (${room ? `a storage room ${Math.round(room.hi - room.lo)} × ${Math.round(room.free)} mm between knee posts` : 'W'}), span ${Math.round(D)} mm${midNote}, pitch ${R.pitch}°, overhang ${R.ov} mm${R.lift > 0 ? `, raised heel ${R.heel} mm (underside of the top chord above the top plate at the outside of the framing)` : ''}, c/c ${rules.framing.roof.truss_spacing_mm}; ${ORDER_END}`);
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
  s.beamLines = info.lines.map(({ kind, width, sup }) => ({ kind, width, sup }));   // for the wind uplift (connections.js)
  beamsAndPosts(h, R, g, info, zb);
  const xs = spacedPositions(s.a0, s.a1, 45, rules.framing.roof.rafter_spacing_mm);
  for (const a of xs) for (const sd of [-1, 1]) {
    const ce = sd < 0 ? s.c0 - R.ov : s.c1 + R.ov, lo = (c) => zU(c), up = (c) => zU(c) + hr / R.ca;
    // the rafter from the eaves to the ridge, in pieces with a butt joint over a purlin when it is longer than the stock
    const cuts = [ce, ...(info.joints?.[sd] ?? []).map((d) => (sd < 0 ? s.c0 + d : s.c1 - d)), cm];
    const N = seatOf(R, R.notch?.t ?? 0), hak = R.notch ? `; notched (hak) ${Math.round(N.deep)} mm deep square to the rafter, ${Math.round(N.dv)} mm plumb, the seat ${Math.round(N.len)} mm on the top plate${purlins.length ? ' and over each purlin' : ''}: a level and a plumb cut, sawn no further than the corner` : purlins.length ? '; over each purlin a bevelled wedge for a full bearing, no notch (hak): the calculation counts the full depth' : '';
    const seats = R.notch ? [{ c: sd < 0 ? s.c0 : s.c1, len: N.len, z: H }, ...purlins.filter((x) => Math.sign(x.c - cm) === sd).map((l) => ({ c: l.c + (sd * l.beam.width) / 2, len: seatOf(R, l.beam.width).len, z: beamTop(s, h, R, l.c, l.beam.width) }))] : [];
    cuts.slice(1).forEach((c1, k) => {
      const c0 = cuts[k], first = k === 0, last = k === cuts.length - 2;
      rafterBoard(A, { a, c0, c1, sd, lo, up, seats, section: `45x${hr}`, opt: { axis: [0, -sd * R.ca, R.tan * R.ca], part: { ...STRUCT, origin: 'rule:roof.rafter', element: `roof/${s.id}/rafter/${Math.round(a)}/${sd}${cuts.length > 2 ? `/${k}` : ''}`, length: Math.abs(c1 - c0) / R.ca + hr * R.tan, angleA: R.pitch, angleB: 90 - R.pitch, note: `plumb cuts; ${first ? 'seat on the top plate' : 'butt joint over the purlin'}, ${last ? 'on the ridge beam at the ridge' : 'butt joint over the purlin'}${hak}` } } });
    });
    for (const c of cuts.slice(1, -1)) for (const side of [0, 1]) placePlate(b, { pos: A.p(a + side * 45, c, zU(c) + hr / R.ca / 2), n: R.F.along.map((x) => (side ? x : -x)), axis: A.d(0, -sd * R.ca, R.tan * R.ca), nails: HOLD, note: 'butt joint of the rafter over the purlin' });
    const on = R.notch ? screwAt(b, N.len, (x) => up(sd < 0 ? s.c0 + x : s.c1 - x) - H) : seatAt(b, hr / R.ca, (x) => zU(sd < 0 ? s.c0 + x : s.c1 - x) - H), cw = sd < 0 ? s.c0 + on : s.c1 - on, hs = Math.max(0, zU(cw) - H), cr = cm + sd * 20;
    A.screw([a + 22.5, cw, up(cw)], [0, 0, -1], { through: up(cw) - H - hs, receive: hs + 45, penetration: Math.min(120, hs + 40), type: 'structural_screw_8', label: R.notch ? 'rafter – top plate (from above, + rafter anchor)' : 'rafter – seat (from above, + rafter anchor)' });
    A.screw([a + 22.5, cr, up(cr)], [0, 0, -1], { through: hr / R.ca + (zU(cr) - zb), receive: bd, penetration: 80, type: 'structural_screw_8', label: 'rafter – ridge beam' });
    for (const l of purlins.filter((x) => Math.sign(x.c - cm) === sd)) {
      const zt = beamTop(s, h, R, l.c, l.beam.width), jointed = cuts.slice(1, -1).some((c) => Math.abs(c - l.c) < 1);
      for (const c of jointed ? [l.c - 22, l.c + 22] : [R.notch ? l.c + sd * (l.beam.width / 2 - seatOf(R, l.beam.width).len / 2) : l.c]) A.screw([a + 22.5, c, up(c)], [0, 0, -1], { through: up(c) - zt, receive: l.beam.depth, penetration: 80, type: 'structural_screw_8', label: 'rafter – purlin' });
    }
    if (!R.notch) { seat(h, R, g, a, sd); seatPlates(h, R, g, a, sd); }
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, sd < 0 ? s.c0 + 60 : s.c1 - 60, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each rafter to the top plate' });
  }
  gableStuds(h, R, g, info, hr, xs, winsAt);
  if (info.collar) { R.collar = info.collar; collars(h, R, g, xs, hr, info.lines[0].posts.map((p) => [p.a0, p.a0 + p.pw])); }
  stepGable(h, R, g);
}

/** Where the screw from above through the rafter goes into its seat: 60 from the face of the wall, or further in to where a length on sale holds in seat and plate. @param {any} b @param {number} through @param {(x: number) => number} seatDepth */
function seatAt(b, through, seatDepth) {
  for (let x = 60; x <= 120; x += 5) if (b.cat.fitScrew(through, Math.max(0, seatDepth(x)) + 45, ['structural_screw_8'])) return x;
  return 60;
}
