// The roof of a house (docs/plan.md §7.6): per roof strip (roofplan.js) a gable roof on
//   - trusses (*takstolar*, default): drawn and ordered by span from the truss maker (W truss c/c 1200, a gable truss
//     with studs at an exposed gable), a truss anchor at each bearing; the truss maker designs them on the loads given;
//   - or rafters on a glulam ridge beam (*ås*) on posts: rafters and beam sized by calculation, posts on the gables
//     (double studs below) or on a wall across the ridge.
// Above: roof boarding (*råspont*), underlay, the covering on its battens, fascia and barge boards, eaves ventilation;
// under trusses a ceiling of battens (*glespanel*), vapour barrier, plasterboard and loose-fill insulation (cold attic),
// under rafters a sloping (vaulted) ceiling insulated between the rafters.
import { stud } from '../../structure/timber.js';
import { result } from './bracing.js';
import { frameOf, underside, tributary, trussSpacing } from './roofplan.js';
import { spacedPositions } from '../common.js';
import { wallAbove } from './floorgeom.js';
import { rad } from '../../core/geometry.js';
import { axes } from '../../core/builder.js';
import { prepareTie, tieRafters } from './tieroof.js';
import { heelCladding, SITE, prepareSiteTruss, siteTrusses } from './sitetruss.js';
import { buildLoft, loftKind } from './loft.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { beamTop, ridgeSupports } from './ridgebeam.js';
import { prepareNotch, rafterBoard, screwAt, seatOf } from './rafternotch.js';
import { peakPressure, roofWind } from '../../structure/loads.js';
import { gableWindows, gableWindow, exposure, gables } from './roofgable.js';
import { inWindow, studFrom } from './gableframe.js';
import { covering, chordDepth, ceiling, roofQuantities } from './rooflayers.js';
import { trussShapes } from './trussshape.js';
import { hipAllowed, hipTrusses, hipCovering, hipPlan, turnR } from './hiproof.js';
import { HOLD, nailing, placePlate } from './nailplates.js';
import { monoAllowed, monoTrusses, highEdge } from './monoroof.js';
import { hipLAllowed, lTrusses, lCovering, lPlan, lWingRect, geometry as lGeometry } from './hipl.js';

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
  else if (h.strips[0]?.hipL && !hipLAllowed(h, R)) { R.ok = false; return R; }   // a gable roof over an L with a valley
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
  if (R.ridgeBeam) prepareNotch(h, R);
  R.lift = R.notch ? -seatOf(R, R.notch.t).dv : R.ridgeBeam && ext ? -Math.min(...ext.layers.map((l) => l.p)) * tan : 0;
  const site = project.site ?? {}, W = rules.structure.wind, zr = h.H + (Math.max(0, ...h.strips.map((s) => s.c1 - s.c0)) / 2) * tan + 600;
  R.windK = roofWind(rules.structure, { g: h.loads.gRoof, s: h.loads.snow.s, psi0: h.loads.snow.psi0, pitch, qp: peakPressure(rules.structure, site.windSpeed ?? W.default_vb, site.terrain ?? W.default_terrain, zr / 1000).qp, serviceClass: h.loads.serviceClass }).k;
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
    // mono trusses go lower: a single slope with no ridge joint (the covering still sets its own minimum)
    const lo = R.mono ? T.mono_min_pitch : T.min_pitch;
    if (pitch < lo || pitch > T.max_pitch) b.message('error', R.mono ? `Roof: mono trusses are made for pitches of ${lo}–${T.max_pitch}° (truss makers); this roof has ${pitch}°.` : `Roof: trusses are made for pitches of ${lo}–${T.max_pitch}° (truss makers); this roof has ${pitch}°.`, 'roof.pitch');
    else if (R.mono && pitch < T.min_pitch) b.message('info', `Roof: a mono-pitch roof of ${pitch}° – below ${T.min_pitch}° the snow lies longer and leaves and moss stay; sheet metal with standing seams or a roofing felt for low pitches, and the truss maker confirms the pitch (practice).`, 'roof.pitch');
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
 * What the roof framing plan writes on a strip, in plan coordinates: trusses (spacing) or rafters (section, spacing),
 * the ridge beam (section, class, line, spans, joints over the posts) and its posts (number as in the messages, the
 * wall, a glulam post or the studs of a wall that runs up to the beam).
 */
function frameSummary(h, R, s) {
  const rules = h.rules;
  if (R.attic) return { strip: s.id + 1, kind: 'trusses', attic: true, spacing: R.tieInfo.spacing, chord: R.HR.attic_truss.top_chord };
  if (R.tie) return { strip: s.id + 1, kind: 'rafter_tie', rafter: `45x${R.tieInfo?.rafter?.depth}`, cls: 'C24', spacing: R.tieInfo?.fl?.spacing ?? R.tieInfo?.spacing, beam: null, posts: [], plates: nailing(h, R), ...(R.coldTie ? { cold: { joist: `45x${R.tieInfo.fl.depth}`, foot: R.lift ?? 0, z: h.H } } : {}), ...(R.collar ? { collar: { section: `45x${R.collar.depth}`, ceil: R.collar.ceil, bolts: R.collar.bolts, d: R.collar.boltD ?? R.HR.collar.bolt_d, pair: !!R.collar.pair, above: R.coldTie ? Math.round(R.collar.zu + (R.lift ?? 0)) : null } } : {}) };
  if (R.siteBuilt) return { strip: s.id + 1, kind: 'trusses', site: true, spacing: trussSpacing(rules.framing.roof, R.roof), chord: `45x${R.site.get(s.id).ht}`, web: `45x${R.site.get(s.id).hw}` };
  if (!R.ridgeBeam) return { strip: s.id + 1, kind: 'trusses', spacing: rules.framing.roof.truss_spacing_mm, chord: R.HR.truss.top_chord, ...(R.hip ? { hip: hipPlan(h, R, s).labels } : {}) };
  const info = R.strip.get(s.id);
  if (!info?.beam) return { strip: s.id + 1, kind: 'ridge_beam', rafter: `45x${info?.rafter?.depth}`, spacing: rules.framing.roof.rafter_spacing_mm, beam: null, posts: [] };
  const line = (l) => ({ section: l.beam.section, cls: l.beam.cls, line: [R.F.xy(s.a0, l.c), R.F.xy(s.a1, l.c)], joints: l.sup.slice(1, -1).map((a) => R.F.xy(a, l.c)), spans: l.sup.slice(1).map((a, i) => Math.round(a - l.sup[i])), sup: l.sup.map((a) => R.F.xy(a, l.c)) });
  const posts = (l) => l.posts.map((p) => {
    const pk = p.w.posts?.find((x) => x.wall === p.name);
    const frame = refOf(p.w);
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
  const out = { rects: [], ridgeHeight: H, area: 0, eaves: 0, ridge: 0, barge: 0, gable: 0, eavesRuns: [] };
  for (const s of h.strips) {
    const zU0 = underside(s, H, R.tan), zU = (c) => zU0(c) + R.lift, cm = s.mono ? highEdge(s, R) : (s.c0 + s.c1) / 2;
    const info = R.ridgeBeam ? R.strip.get(s.id) : null;
    const hT = chordDepth(R, s);
    const geo = { s, zU, cm, hT, zT: (c) => zU(c) + hT / R.ca, ext: [s.ends[0] ? 0 : R.ovG, s.ends[1] ? 0 : R.ovG] };
    b.begin(`Roof strip ${s.id + 1}`, R.attic ? 'attic trusses (vindsstolar)' : R.coldTie ? 'rafters with the ceiling joists as tie (sparrtak)' : R.tie ? 'rafters with the floor as tie (sparrtak)' : R.ridgeBeam ? `rafters on a glulam ridge beam${R.purlins ? ' and purlins (åsar)' : ''}` : R.siteBuilt ? 'site-built trusses (egenbyggda takstolar) c/c 1200' : 'trusses (takstolar) c/c 1200');
    if (R.tie) tieRafters(h, R, geo);
    else if (R.siteBuilt) siteTrusses(h, R, { ...geo, exposed: [0, 1].map((e) => exposure(h, R, geo, e).length > 0) });
    else if (R.ridgeBeam) { if (info.beam) rafterRoof(h, R, geo, info, members); } else if (s.hipL) lTrusses(h, R, geo); else if (R.hip) hipTrusses(h, R, geo); else if (s.mono) monoTrusses(h, R, geo); else trusses(h, R, geo);
    (s.hipL ? lCovering : R.hip ? hipCovering : covering)(h, R, geo, out);
    b.end();
    if (!R.hip && (!R.tie || R.coldTie)) gables(h, R, geo, out);   // under a tie roof over a 1½ storey the gable walls run up to the rafters
    if (s.hipL?.gable) {
      // the gable at the outer end of the wing of an L under a gable roof (hipl.js), in the wing's frame
      const T = turnR(h, R), W = s.hipL.strip, first = !W.hip.gables[1];
      gables(h, T, { ...lGeometry(h, T, W), s: { ...W, ends: first ? [null, { existing: 'L' }] : [{ existing: 'L' }, null] } }, out);
    }
    const lean = (k) => (s.lean?.k === k ? 0 : R.ov);   // a lean-to roof ends at the existing wall
    const [x0, y0] = R.F.xy(s.a0 - geo.ext[0], s.c0 - lean(-1)), [x1, y1] = R.F.xy(s.a1 + geo.ext[1], s.c1 + lean(1));
    out.rects.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), ridge: R.hip ? [R.F.xy(s.a0 + (s.c1 - s.c0) / 2, cm), R.F.xy(s.a1 - (s.c1 - s.c0) / 2, cm)] : [R.F.xy(s.a0 - geo.ext[0], cm), R.F.xy(s.a1 + geo.ext[1], cm)], ...(R.hip || s.hipL ? { hips: (s.hipL ? lPlan(h, R, s, out) : hipPlan(h, R, s)).hips } : {}), ...(s.mono ? { mono: s.mono } : {}), ...(s.hipL?.gable ? { gableEnds: true } : {}) });
    out.ridgeHeight = Math.max(out.ridgeHeight, geo.zT(cm) + R.build / R.ca);
    if (s.hipL) out.rects.push(lWingRect(R, s, out));
  }
  if (R.ridgeBeam) out.rafterDepths = [...R.strip.values()].map((x) => x.rafter.depth);
  if (R.tie) out.rafterDepths = [R.tieInfo.rafter.depth];
  if (R.siteBuilt) Object.assign(out, { trussDrawings: R.siteDrawings ?? [], chord: Math.max(...[...R.site.values()].map((d) => d.hb)), trussSpacing: trussSpacing(h.rules.framing.roof, R.roof) });
  out.frame = h.strips.map((s) => frameSummary(h, R, s));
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
  const hb = Number(T.bottom_chord.split('x')[1]), tw = Number(T.web.split('x')[1]), cE = R.ov;
  const xs = spacedPositions(s.a0, s.a1, 45, rules.framing.roof.truss_spacing_mm);
  if (rules.framing.roof.trussesClose) b.message('info', `Trusses c/c ${rules.framing.roof.truss_spacing_mm} mm: c/c 1200 the reaction of a truss crushes the top plate under it (EN 1995-1-1 6.1.5) with this snow, span or interior support (rules/framing.yaml truss_spacing_close).`, 'roof.trussSpacing');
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
    for (const [p, q] of [[[t1, H + hb], [q1, zU(q1)]], [[t1, H + hb], [cm, zU(cm)]], [[t2, H + hb], [cm, zU(cm)]], [[t2, H + hb], [q3, zU(q3)]]]) bar(['Truss web', ROLE.trussWeb], a, p, q);
    if (gable) for (let c = s.c0 + 600; c < s.c1 - 300; c += 600) if (zU(c) - H - hb > 150) bar(['Gable truss stud', ROLE.gableTrussStud], a, [c, H + hb], [c, zU(c)]);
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

/** The post of a ridge beam or purlin that uses most of its capacity: buckling about its weak axis (EN 1995-1-1 6.3.2). */
function postCheck(h, s, tall) {
  const S = h.rules.structure, all = tall.filter((x) => x.p.N > 0 && x.L > 0).map(({ p, L }) => {
    const r = stud(S, { cls: 'GL30c', b: p.pd, h: p.pw, L, serviceClass: h.loads.serviceClass, combos: [{ name: 'snow', N: p.N, q: 0, duration: S.snow.duration }] });
    return { p, L, c: r.checks[0], r };
  });
  if (!all.length) return;
  const { p, L, c, r } = all.reduce((x, y) => (y.c.u > x.c.u ? y : x));
  result(h.b, 'stud', `Posts under the ridge beam and purlins, roof strip ${s.id + 1}`, `worst ${p.name}: limträ ${p.section.replace('x', ' × ')} GL30c, ${Math.round(L)} mm, N = ${p.N.toFixed(1)} kN, kc ${r.kc.toFixed(2)}`,
    [{ ...c, check: 'post: buckling about its weak axis', value: Math.round(c.u * 100) / 100 }], 'a wider post or one more support of the beam is needed – ask the engineer.', 'strength.stud');
}

/**
 * The seat of a rafter on the top plate: a bevelled block in its plane on the whole depth of the plate (the rafter runs
 * above the plate, clear of the cladding, and rises over it: without the block it would touch nothing; practice).
 */
function seat(h, R, { s, zU }, a, sd) {
  const A = R.A;
  const { H } = h, w = h.walls.filter((x) => x.exterior).find((x) => Math.abs(R.F.ac(x.a)[1] - (sd < 0 ? s.c0 : s.c1)) < 2 && Math.abs(R.F.ac(x.b)[1] - (sd < 0 ? s.c0 : s.c1)) < 2);
  const t = Number(refOf(w ?? h.walls.find((x) => x.exterior))?.stud?.split('x')[1] ?? 95), c0 = sd < 0 ? s.c0 : s.c1, c1 = c0 - sd * t, hi = Math.round(zU(c1) - H);
  if (zU(c0) - H < 1 && hi < 1) return;
  A.part('Rafter seat (bevelled block)', `45x${t}`, [[a, c0, H], [a, c1, H], [a, c1, zU(c1)], [a, c0, zU(c0)]], [1, 0, 0], [0, 1, 0], { groups: ['structural'], role: ROLE.heelBlock, origin: 'rule:roof.seat', element: `roof/${s.id}/seat/${Math.round(a)}/${sd}`, length: t, angleA: R.pitch, note: `under the rafter on the top plate, ${Math.round(zU(c0) - H)} to ${hi} mm high, cut to the pitch; it brings the load of the rafter into the plate` });
  for (const side of [0, 1]) A.screw([a + side * 45, c0 - sd * t * (side ? 0.35 : 0.7), H + 30], [side ? -0.5 : 0.5, 0, -Math.sqrt(0.75)], { through: 34.6, receive: 52, penetration: 35, type: 'structural_screw_6', label: 'rafter seat – top plate (toe screws)' });
}

/**
 * The rafter anchor (170 high) holds the seat to the plate; where it reaches less than 60 mm up the rafter (too few nails),
 * a nailing plate on the side ties the rafter to the seat, on both sides when the anchor leaves room for it (wind uplift).
 */
function seatPlates(h, R, { s, zU }, a, sd) {
  const { b, H } = h, c0 = sd < 0 ? s.c0 : s.c1, up = (d) => zU(c0 - sd * d) - H, t = b.parts.at(-1)?.role === ROLE.heelBlock ? b.parts.at(-1).length : 0;
  if (!t || 125 - up(60) >= 60) return;
  const at = Math.min(135, t - 50);
  for (const side of at >= 130 ? [0, 1] : [0]) b.hardware({ id: 'nail_plate', pos: R.A.p(a + side * 45, c0 - sd * at, H + up(at)), n: R.F.along.map((x) => (side ? x : -x)), axis: [0, 0, 1], size: [160, 100, 1.5], label: 'nailing plate', note: 'rafter to its seat at the eaves (wind uplift)' });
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
  /** @type {{ p: any, L: number }[]} */ const tall = [];
  for (const l of info.lines) {
    const ridge = l.kind === 'ridge', c = l.c, lw = l.beam.width, ld = l.beam.depth, zt = ridge ? zb : beamTop(s, h, R, c, lw);
    l.sup.slice(1).forEach((a1, i) => {
      const a0 = l.sup[i];
      if (ridge) A.box('Ridge beam', l.beam.section, [a0, cm - bw / 2, zb - bd], [a1, cm + bw / 2, zb], { groups: ['glulam'], role: ROLE.ridgeBeam, origin: 'rule:roof.ridgeBeam', element: `roof/${s.id}/ridgeBeam/${i}` });
      else A.box('Purlin', l.beam.section, [a0, c - lw / 2, zt - ld], [a1, c + lw / 2, zt], { groups: ['glulam'], role: ROLE.purlin, origin: 'rule:roof.purlin', element: `roof/${s.id}/purlin/${l.letter}/${i}`, note: 'joints over the posts' });
    });
    const what = ridge ? 'ridge beam' : 'purlin';
    for (const p of l.posts) {
      if (l.beam.plate) b.hardware({ id: 'bearing_plate', pos: A.p(p.a0 + p.pw / 2, c, zt - ld), n: [0, 0, 1], axis: R.F.along, size: [h.rules.structure.bearing_plate.length_mm, lw, h.rules.structure.bearing_plate.thickness_mm], label: 'steel bearing plate', note: `under the ${what}, on its posts` });
      // an interior wall that runs up to the sloping ceiling carries the beam on its post studs and top plate
      if (p.w.top) {
        for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * lw / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `wall ${p.w.id} – ${what}` });
        continue;
      }
      if (!p.section) continue;                     // no post fits: reported by ridgebeam.js
      const zf = p.zFoot ?? H;
      tall.push({ p, L: zt - ld - zf });
      A.box(ridge ? 'Ridge post' : 'Purlin post', p.section, [p.a0, c - p.pd / 2, zf], [p.a0 + p.pw, c + p.pd / 2, zt - ld], { groups: ['glulam'], role: ridge ? ROLE.ridgePost : ROLE.purlinPost, origin: 'rule:roof.post', element: ridge ? `roof/${s.id}/post/${Math.round(p.a0)}` : `roof/${s.id}/purlinPost/${l.letter}/${Math.round(p.a0)}` });
      for (const dc of [-1, 1].map((k) => (k * Math.min(p.pd, lw)) / 4)) {
        A.screw([p.a0 + p.pw / 2, c + dc, zf + 40], [0, 0, -1], { through: 40, receive: p.zFoot ? 90 : 45, penetration: 40, type: 'structural_screw_6', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${p.zFoot ? 'gable window header' : 'top plate'} (toe screws + angle brackets)` });
        A.screw([p.a0 + p.pw / 2, c + dc, zt - ld - 40], [0, 0, 1], { through: 40, receive: ld, penetration: 100, type: 'structural_screw_8', label: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what} (toe screws + angle brackets)` });
      }
      for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * p.pd / 2, zt - ld), nA: A.d(0, sd, 0), nB: [0, 0, -1], note: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${what}` });
      for (const sd of [-1, 1]) b.angleBracket({ c: A.p(p.a0 + p.pw / 2, c + sd * p.pd / 2, zf), nA: A.d(0, sd, 0), nB: [0, 0, 1], note: `${what === 'purlin' ? 'purlin' : 'ridge'} post – ${p.zFoot ? 'gable window header' : 'top plate'}` });
    }
  }
  postCheck(h, s, tall);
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
    const on = R.notch ? screwAt(b, N.len, (x) => up(sd < 0 ? s.c0 + x : s.c1 - x) - H) : 60, cw = sd < 0 ? s.c0 + on : s.c1 - on, hs = Math.max(0, zU(cw) - H), cr = cm + sd * 20;
    A.screw([a + 22.5, cw, up(cw)], [0, 0, -1], { through: up(cw) - H - hs, receive: hs + 45, penetration: Math.min(120, hs + 40), type: 'structural_screw_8', label: R.notch ? 'rafter – top plate (from above, + rafter anchor)' : 'rafter – seat (from above, + rafter anchor)' });
    A.screw([a + 22.5, cr, up(cr)], [0, 0, -1], { through: hr / R.ca + (zU(cr) - zb), receive: bd, penetration: 80, type: 'structural_screw_8', label: 'rafter – ridge beam' });
    for (const l of purlins.filter((x) => Math.sign(x.c - cm) === sd)) {
      const zt = beamTop(s, h, R, l.c, l.beam.width), jointed = cuts.slice(1, -1).some((c) => Math.abs(c - l.c) < 1);
      for (const c of jointed ? [l.c - 22, l.c + 22] : [R.notch ? l.c + sd * (l.beam.width / 2 - seatOf(R, l.beam.width).len / 2) : l.c]) A.screw([a + 22.5, c, up(c)], [0, 0, -1], { through: up(c) - zt, receive: l.beam.depth, penetration: 80, type: 'structural_screw_8', label: 'rafter – purlin' });
    }
    if (!R.notch) { seat(h, R, g, a, sd); seatPlates(h, R, g, a, sd); }
    b.hardware({ id: 'truss_anchor', pos: A.p(a + 46, sd < 0 ? s.c0 + 60 : s.c1 - 60, H + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'rafter anchor', note: 'each rafter to the top plate' });
  }
  // studs in the exterior gables under the end rafters, clear of the post
  for (const e of [0, 1]) {
    if (s.ends[e]) continue;
    const a = e === 0 ? xs[0] : xs[xs.length - 1], posts = info.lines.map((l) => ({ c: l.c, p: l.posts[e === 0 ? 0 : l.posts.length - 1] }));
    const wins = winsAt[e], aS = studFrom(a, e);
    for (const o of wins) gableWindow(h, R, g, a, o, hr, e);
    for (let c = s.c0 + 300; c < s.c1 - 200; c += 600) {
      const c0 = c - 22.5, c1 = c + 22.5;
      if (posts.some(({ c: pc, p }) => c1 > pc - p.pd / 2 - 10 && c0 < pc + p.pd / 2 + 10)) continue;
      if (inWindow(wins, c0, c1)) continue;
      const zt = Math.min(zU(c0), zU(c1));
      if (zt - H < 150) continue;
      A.part('Gable stud', '45x95', [[aS, c0, H], [aS, c1, H], [aS, c1, zU(c1)], [aS, c0, zU(c0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, across: true, role: ROLE.gableStud, origin: 'rule:roof.gableStud', element: `roof/${s.id}/gable/${e}/${Math.round(c)}`, length: Math.max(zU(c0), zU(c1)) - H, note: 'top cut sloping under the rafter' });
      A.screw([a + 22.5, c, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'gable stud – top plate (toe screws)' });
      A.screw([a + 22.5, c, zU(c) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
    }
  }
  if (s.ends.some(Boolean) && [0, 1].some((e) => s.ends[e] && exposure(h, R, g, e).length)) b.message('warning', `Roof strip ${s.id + 1}: the part of its gable above the lower roof next to it is drawn and counted, not framed; it needs a beam or a gable truss – ask the structural engineer.`, 'roof.step');
}
