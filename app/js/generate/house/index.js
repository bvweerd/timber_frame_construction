// The house generators: plan → roof strips and loads → roof supports (posts of a ridge beam) → openings (headers by
// calculation) → slab → per wall its framed layers and the other layers → junctions (corner and T screws) → roof
// (trusses or rafters on a ridge beam, covering, gables, ceiling) → windows and doors → summary. docs/plan.md §7, §11.
import { loadBook } from './loadbook.js';
import { soundChecks } from './sound.js';
import { axes } from '../../core/builder.js';
import { resolvePlan, extent, refOf } from './plan.js';
import { resolveOpenings, postOverOpening } from './openings.js';
import { frameVertical, frameHorizontal, screwCrossings, gridCentres, topAt } from './frame.js';
import { otherLayers } from './layers.js';
import { slab } from './slab.js';
import { crawlSpace } from './crawl.js';
import { basement } from './basement.js';
import { roofStrips, frameOf, trussSpacing } from './roofplan.js';
import { markHip } from './hiproof.js';
import { markMono } from './monoroof.js';
import { markHipL } from './hipl.js';
import { hipPosts } from './hipposts.js';
import { plotMessages } from './plotcheck.js';
import { houseLoads } from './openings.js';
import { prepareRoof, buildRoof } from './roof.js';
import { ceilingLine } from './ceilingline.js';
import { postStuds, joinPosts } from './ridgebeam.js';
import { chordDepth } from './rooflayers.js';
import { drainage } from './drainage.js';
import { eavesFinish } from './eavesfinish.js';
import { stairsRailing } from './railing.js';
import { roofSafety } from './roofsafety.js';
import { solarPanels } from './solar.js';
import { outdoors } from './terrace.js';
import { stove } from './stove.js';
import { headroomUnderRoof } from './stairheadroom.js';
import { services } from './services.js';
import { heatingPipes } from './heatingpipes.js';
import { wetRooms } from './wetrooms.js';
import { consumers } from './consumers.js';
import { stability, siteWind } from './stability.js';
import { physics } from './physics.js';
import { cavityMesh, openingTrim, wholePieces } from './openingtrim.js';
import { floorHeating } from './floorheating.js';
import { furnished } from '../../core/furnishplan.js';
import { electrical } from './electrical.js';
import { ceilingBattens } from './ceilingbattens.js';
import { paint } from './paint.js';
import { holdDownPads, placeHoldDowns } from './holddowns.js';
import { placeStudEnds } from './studends.js';
import { placeEndStuds } from './endstuds.js';
import { checkType, checkNeighbour, windowHeight, siteClimate } from '../common.js';
import { upperStoreys, sizeFloor, lineLoads } from './storey.js';
import { buildFloor } from './floorparts.js';
import { sameOutline } from './floorgeom.js';
import { overhangOf, soffitDepth, tieOverhang } from './overhang.js';
import { setbackSupport, prepareLean } from './setback.js';
import { buildLean } from './leanto.js';
import { tieStorey } from './tieroof.js';
import { onFloor } from './attictruss.js';
import { roomChecks, usableBand, dormerFloors, kitchenChecks } from './rooms.js';
import { sizeCeiling, buildCeiling } from './ceilingtie.js';
import { setLandings } from './landings.js';
import { closerTrusses, trussOnPlate } from './trussbearing.js';
import { dormerFloorCheck } from './dormer.js';
import { addFixings } from '../fixings.js';
import { suctionChecks } from './suction.js';
import { buildSteps } from './steps.js';
import { rad } from '../../core/geometry.js';
import { projectRules } from '../../core/buildups.js';
import { cornerBoards } from './cornerboards.js';
import { claddingKind, facade, facadeAmounts } from './facade.js';
import { fireSeparation, garageFire, sourceOf } from './fire.js';
import { windowRules } from './windowrules.js';
import { saunaEscape } from './saunaescape.js';
import { fittings } from './fittings.js';
import { doorSteps, groundLow, groundMean, prepareSlope } from './slope.js';
import { meterRoom } from './meterroom.js';
import { saunas } from './sauna.js';
import { ROLE } from '../../core/roles.js';
import { roofWindowStrip } from './roofwindow.js';
import { canFree, postBelow } from './freeposts.js';
import { sizeBeams } from './floorbeam.js';
import { tensionStraps } from './floorstraps.js';
import { wallTops } from './walltops.js';
import { wallFeet, wallJoints } from './wallfeet.js';

/** @param {any} project house project @param {any} rules0 @param {any} b builder */
export function generateHouse(project, rules0, b) {
  const B = project.building, H = B.wallHeight, rules = projectRules(project, rules0);
  insulationChoice(project, rules0, b);
  const plan = resolvePlan(project, rules, b);
  const pins = (project.pins ?? []).filter((p) => p && typeof p === 'object');
  const h = { project, rules, b, H, z: 0, ...plan, doorHead: rules.framing.opening.door_heights_mm[0], pins, pinReport: new Map() };
  Object.assign(h, roofStripsOf(plan.outline, B.roof.ridge));
  markHipL(h); markHip(h); markMono(h);
  const up = upperStoreys(project, b);
  if (up.length && h.existing.length) b.message('error', 'An extension against an existing building is generated with one storey only.', 'storey.existing');
  if (!up.length) againstExisting(h);
  plotMessages(h);
  prepareSlope(h);
  h.loads = houseLoads(h); h.rules = closerTrusses(h);
  const hU = up.length ? upperContext(h, up[0]) : null;
  // an upper storey that overhangs: the roof stands on its walls, so its strips (and the span of the roof) follow the
  // outline of the upper storey
  // so does a smaller upper storey (setback.js): the ground storey in front of it gets a lean-to roof of its own
  if (hU?.overhang || hU?.setback) { Object.assign(h, roofStripsOf(hU.outline, B.roof.ridge)); markHipL(h); markHip(h); markMono(h); h.loads = houseLoads(h); h.rules = closerTrusses({ ...h, rules, walls: hU.walls }); Object.assign(hU, { strips: h.strips, stripError: h.stripError, loads: h.loads, rules: h.rules }); }
  const loads = h.loads;
  const levels = h.levels = hU ? [h, hU] : [h];
  if (hU) hU.levels = levels;
  // the floor between the storeys first: its depth sets the height of the upper storey and the roof
  const fl = h.floor = hU ? sizeFloor(h, hU) : null;
  if (hU?.tie) { fl.tie = { e: fl.depth / Math.tan(rad(B.roof.pitch)) }; fl.strips = h.strips; fl.dormers = hU.dormers; fl.roofWindows = hU.roofWindows; roofWindowStrip(fl); dormerFloorCheck(b, fl); }
  if (hU) { hU.z = fl.zTop; hU.joistSpacing = fl.spacing; hU.onFloor = { board: fl.board, rim: fl.depth, spacing: rules.framing.house.storey.plate_screw_spacing_mm }; h.lineLoads = lineLoads(h, hU, fl); }
  // under a tie roof the rafters stand on the joist ends: the roof starts at the top of the joists
  // one storey under rafters with the ceiling as tie (ceilingtie.js): the ceiling joists first, the roof on top of them
  // the same on a full upper storey (not a storey and a half): the ceiling joists on its walls, their absolute top as H;
  // a wall of the upper storey carries them only where a wall of the ground storey runs under it
  const tieLevel = B.roof.structure === 'rafter_tie' ? (!hU ? h : !hU.tie ? hU : null) : null;
  const hTie = tieLevel === hU && hU ? { ...hU, H: hU.z + hU.H, lower: h } : h;
  const ct = tieLevel ? sizeCeiling(hTie) : null;
  if (tieLevel) Object.assign(tieLevel, { ceilingTie: ct, ceilingTieTried: true, ...(ct ? { gableList: [] } : {}), ...(tieLevel === hU && ct ? { lineLoads: hTie.lineLoads } : {}) });   // gableList: windows in the gables of the attic (roofgable.js)
  if (tieLevel === hU) h.ceilingTieTried = true;
  const top = levels.at(-1), hRoof = hU ? { ...hU, H: hU.tie ? fl.z0 + fl.depth : hU.z + hU.H + (ct?.depth ?? 0) } : ct ? { ...h, H: h.H + ct.depth } : h;
  const R = prepareRoof(hRoof);                     // before the walls: a ridge beam puts posts on them
  hipPosts(hRoof, R, top);
  if (hU?.setback && R.ok) h.leans = hU.setback.map((S) => prepareLean(h, hU, fl, R, S));
  if (hU) postsDown(h, hU);
  if (hU || ct) sizeBeams(h, hU ? fl : ct);
  for (const w of hU ? hU.beams ?? [] : ct ? [] : h.beams ?? []) b.message('error', `Beam ${w.id}: a beam instead of a wall is generated in the ground storey, under the floor of an upper storey or the ceiling joists of rafters with the ceiling as tie; make it a wall again.`, 'storey.beam');
  // a storey and a half: its interior walls run up to the sloping ceiling (raked tops), under a tie roof the gable
  // walls up to the rafters too
  if (hU?.knee) for (const w of hU.walls.filter((x) => !x.exterior || hU.tie)) w.top = ceilingLine(hRoof, R, w, hU.z, w.exterior ? 0 : 41) ?? undefined;
  h.loads.wind = siteWind(h, (h.terrain ? -groundLow(h) : 0) + Math.max(hRoof.H, ...(R.ok ? hRoof.strips.map((s) => hRoof.H + (R.lift ?? 0) + ((s.c1 - s.c0) / (s.mono ? 1 : 2)) * R.tan + (chordDepth(R, s) + R.build) / R.ca) : [])));
  // the point loads of the trusses, rafters and joists and the headers they stand on, from the top down: a wall brings the
  // storey below what comes down beside its openings (loadpath.js); the messages in the order of the storeys
  const said = [...levels].reverse().map((lv) => { const n = b.messages.length, m = b.strength.length; setLandings(lv, hRoof, R, lv === top, lv === top ? null : top); lv.openings = resolveOpenings(lv).openings; return [b.messages.splice(n), b.strength.splice(m)]; }).reverse();
  b.messages.push(...said.flatMap((x) => x[0])); b.strength.push(...said.flatMap((x) => x[1]));
  trussOnPlate(top);
  const slabInfo = /** @type {any} */ (h.foundation = B.foundation.kind === 'basement' ? basement(h) : B.foundation.kind === 'crawl' ? crawlSpace(h) : slab(h));
  if (hU) hU.foundation = slabInfo;
  const members = new Map(), axesOf = {};
  for (const lv of levels) {
    for (const w of lv.walls) {
      // the outer layers run on over the floor zone (under a tie roof not at the eaves: the rafter feet are there)
      if (lv === h && hU && w.exterior && !(hU.tie && eavesLine(h, w))) w.topExtra = fl.zTop - H;
      // a lean-to roof in front of a set-back upper storey (leanto.js): the ground eaves wall's outer layers stop under
      // its rafters, the upper wall's start over its abutment flashing
      for (const L of h.leans ?? []) { if (w.id === L.wall) w.topExtra = L.eavesTop; if (w.id === L.upper) w.outerFrom = L.outerFrom; }
      // an overhang (overhang.js): the upper walls' outer layers hang down over the floor zone to the underside of the
      // soffit all round, the ground storey's stop there (a level joint with a drip flashing)
      // (under a tie roof not on an eaves wall without an overhang: the rafter feet are there)
      if ((fl?.over || fl?.look) && w.exterior && !(lv === h && hU.tie && eavesLine(h, w) && !overSide(fl, w))) { if (lv === h) w.topExtra = -soffitDepth(rules); else { w.drip = soffitDepth(rules); w.down = fl.zTop - fl.z0 + w.drip; } }
      // over a crawl space they run on down over the rim joist and the sill, 20 mm past the top of the foundation wall
      if (lv === h && slabInfo?.zSill < 0 && w.exterior) { w.drip = 20; w.down = w.drip - slabInfo.zSill; }
      // over the ceiling joists of a one-storey tie roof: the gable walls' outer layers over the edge joists
      if (lv === tieLevel && ct && w.exterior && !eavesLine(h, w)) w.topExtra = ct.depth;
      // under site-built trusses (timber parts) the cavity battens stop under the top chords where the roof comes down
      if (lv === top && (R.siteBuilt || R.ridgeBeam) && R.ok && w.exterior) w.roofUnder = { ridge: R.F.along[0] ? 'x' : 'y', strips: hRoof.strips.map(({ a0, a1, c0, c1 }) => ({ a0, a1, c0, c1 })), H: hRoof.H + (R.lift ?? 0) - (lv.z ?? 0), tan: R.tan, ov: R.ov, ovG: R.ovG };
      // the front wall of a dormer: its outer layers stop under the dormer rafters
      const dm = w.dormerFront && (lv.dormers ?? []).find((d) => d.front === w.id && d.calc);
      if (dm) { const s = hRoof.strips.find((x) => dm.aL >= x.a0 && dm.aR <= x.a1) ?? hRoof.strips[0], G = dm.calc.G; w.roofUnder = { ridge: R.F.along[0] ? 'x' : 'y', plane: { c: dm.sd < 0 ? s.c0 : s.c1, dir: dm.sd < 0 ? 1 : -1, z: G.zf - G.sb * G.tD - (lv.z ?? 0), tan: G.tD } }; }
      // (set back from the facade: its cladding starts above the roof in front of it, over the apron flashing)
      if (dm?.calc.low) w.outerFrom = hRoof.H + (dm.sb - dm.calc.low.lo) * R.tan + dm.calc.G.hm + R.build - (lv.z ?? 0) + 50;
      const A = axes(b, { o: [w.a[0], w.a[1], lv.z], u: [w.u[0], w.u[1], 0], v: [w.v[0], w.v[1], 0] });
      axesOf[w.id] = A;
      members.set(w.id, wall(lv, w, A, lv.openings.get(w.id) ?? []));
    }
    joints(lv, axesOf, members);
    if (lv === h && fl) buildFloor(h, fl, hU);
    if (lv === tieLevel && ct && R.ok) buildCeiling(hTie, ct, R);
  }
  const roof = buildRoof(hRoof, R, members);
  b.roofless = !R.ok && b.messages.some((m) => m.type === 'error');
  // without its roof a gable wall has no raked top and no studs in its ends: a sheet edge without timber is then no message of its own
  if (b.roofless) b.messages = b.messages.filter((m) => m.code !== 'sheet.bearing' || !hRoof.walls.some((w) => m.text.startsWith(`Wall ${w.id}:`)));
  roof.roofWindows = R.roofWindowOut ?? [];
  h.slope = { ca: R.ca, flat: R.collar?.flat ?? null, flats: h.strips.map((s) => ({ a0: s.a0, a1: s.a1, flat: R.tieStrips?.get(s.id)?.collar?.flat ?? null })), dormers: R.dormerOut ?? [] };   // the sloping ceiling, for the ceiling boxes
  if (h.leans) roof.leanRuns = h.leans.map((L) => buildLean(h, hU, fl, members, L));
  if (fl?.stairs) stairsRailing(h, fl, hU);         // after the roof: attic trusses are the joists of the floor
  if (fl?.stairs && R.ok) headroomUnderRoof(h);      // after the roof: the sloping ceiling over the stairs
  // an empty or half-drawn plan has no areas to calculate with: say so instead of errors about numbers without meaning
  const drawn = h.walls.some((w) => w.exterior) && !b.messages.some((m) => m.code === 'plan.loop');
  if (!drawn) b.message('info', 'Wind, strength of the walls and energy are calculated once the exterior walls form one closed loop.', 'plan.unfinished');
  if (R.ok && drawn) stove(h, R, layout(h, axesOf, slabInfo, roof, top));   // after the timber: its chimney goes up between it
  if (R.ok && drawn) services(h, R, layout(h, axesOf, slabInfo, roof, top));
  if (R.ok && drawn) { drainage(h, hRoof, R, roof); eavesFinish(h, hRoof, R, roof); roofSafety(h, hRoof, R, roof); solarPanels(h, R, roof); }
  siteClimate(b, h.rules, h.project.site ?? {}, true);
  if (drawn) {
    stability(h, roof, members);
    placeEndStuds(h, axesOf, members);
    placeHoldDowns(h, axesOf, members);
    wallTops(h, axesOf);                       // after the rods and blocks in the floor: the noggins have more places to choose from
    tensionStraps(h, axesOf, members);
    placeStudEnds(h, axesOf, members);
    wallFeet(h, axesOf, members);
    holdDownPads(h, axesOf);
    if (R.ok) suctionChecks(h, R);
    physics(h, roof, members);
  }
  // the rooms with their furnishing proposal: the pipes of a floor heating stay out from under the kitchen
  const furniture = levels.map((_, k) => furnished(layout(h, axesOf, slabInfo, roof, top), k).rooms);
  h.furniture = furniture;
  kitchenChecks(h, furniture);
  if (drawn) h.sound = soundChecks(h);
  h.heating = floorHeating(h, furniture);
  heatingPipes(h, layout(h, axesOf, slabInfo, roof, top), furniture);
  if (drawn) wetRooms(h, layout(h, axesOf, slabInfo, roof, top), furniture);
  if (drawn) saunas(h, layout(h, axesOf, slabInfo, roof, top), furniture, axesOf);
  for (const lv of levels) houseUnits(lv);
  wholePieces(b);
  b.quantity('cladding_mesh', cavityMesh(levels), 'across the cavity behind the cladding: at its foot and over the windows and doors');
  if (drawn) h.terraces = outdoors(h);
  if (drawn) { cornerBoards(h); facade(h, layout(h, axesOf, slabInfo, roof, top)); }
  paint(b, h.rules.framing, roof.eavesFinish, B.paint, claddingKind(project) === 'battens' ? h.rules.framing.facade.paint_factor : 1);
  facadeAmounts(h, roof.eavesFinish);
  consumers(h, layout(h, axesOf, slabInfo, roof, top), furniture, axesOf);
  electrical(h, axesOf);
  if (drawn) fittings(h, layout(h, axesOf, slabInfo, roof, top), furniture);
  if (drawn && R.ok) h.ceilings = ceilingBattens(h, roof.hatch?.hatch);
  buildSteps(h);
  addFixings(b, h.rules.framing, { support: R.ridgeBeam || R.tie ? h.rules.framing.roof.rafter_spacing_mm : trussSpacing(h.rules.framing.roof, B.roof), eaves: roof.eaves, barge: roof.barge, closed: !!R.battenScrews });
  // a pin that matched nothing this run (the plan changed) is kept in the project and reported
  for (const p of pins) if (!h.pinReport.has(p.id)) {
    h.pinReport.set(p.id, 'unused');
    // a stud the calculation of the wind set there after the walls were framed (endstuds.js)
    const own = /^stud\.(remove|move)$/.test(p.kind) && b.parts.find((d) => d.element?.startsWith(`wall/${p.wall}/`) && d.element.endsWith(`/stud/end${Math.round(p.u)}`));
    if (own) b.message('warning', `Pin ${p.id} (wall ${p.wall}): the stud at ${Math.round(p.u)} stands there because the wind asks for it (the ends of the panels and the king studs); it cannot be taken away or moved with a pin. Remove the pin.`, 'pin.unused');
    else b.message('warning', `Pin ${p.id} (${p.kind}, wall ${p.wall}) matches nothing in this plan any more; it is kept – remove it in the wall drawing if it is not needed.`, 'pin.unused'); }
  b.pinReport = Object.fromEntries(h.pinReport);
  roomChecks(h);
  const m2 = footprint(h, roof);
  if (drawn) { fireSeparation(h, R, m2, (w) => eavesLine(h, w)); garageFire(h); }
  b.message('info', 'Planning basis: checked against the rules named in each message, not an approved structural design. The structural engineer and the municipality decide.', 'basis');
  b.infoLine('Plan', `${(plan.area / 1e6).toFixed(1)} m² inside the outline of the framing, wall height ${H} mm${hU ? `; upper storey ${hU.H} mm${hU.knee ? ' (knee walls, storey and a half)' : ''} on a floor of 45 × ${fl.depth} c/c ${fl.spacing}` : ''}`);
  const L = /** @type {any} */ (layout(h, axesOf, slabInfo, roof, top)); L.windows = windowRules(h, L); saunaEscape(h, L); meterRoom(h, L); if (h.terrain) L.doorSteps = doorSteps(h, L); L.loadBook = loadBook(h);
  return { members: new Map([...members].map(([id, m]) => [id, m.ref])), loads, layout: L };
}

/** The context of the upper storey: its own plan, walls and openings on the outline of the ground storey. */
function upperContext(h, S) {
  const { b, project, rules } = h, structure = project.building.roof.structure;
  const H = S.wallHeight ?? project.building.wallHeight, knee = H <= rules.framing.house.storey.knee_wall_max_mm;
  if (knee && !['ridge_beam', 'rafter_tie', 'attic_truss'].includes(structure)) b.message('error', `Upper storey with ${H} mm walls (knee walls, storey and a half) needs a sloping ceiling: choose the roof structure "rafters on a ridge beam", "rafters with the floor as tie" or "attic trusses".`, 'storey.knee');
  // under a tie roof the eaves walls move in as knee walls and the gables run up to the rafters (tieroof.js)
  // (or past them: an overhang, the roof as wide as the upper outline)
  const tov = knee && onFloor(structure) ? tieOverhang(h, S) : null;
  const T = knee && onFloor(structure) ? tieStorey(S, h, H, tov ? roofStripsOf(tov.outline, project.building.roof.ridge).strips : null) : null;
  const plan = resolvePlan({ ...project, building: { ...project.building, walls: (T ?? S).walls } }, rules, b, T ? { outline: tov?.outline ?? h.outline } : {});
  // the same outline, an overhang over a long wall (overhang.js) or a smaller upper storey set back from one (setback.js)
  const res = T ? tov || null : !sameOutline(h.outline, plan.outline) ? overhangOf(h, plan.outline) : null, overhang = res && !res.setback ? res : null;
  const ids = new Set(h.walls.map((w) => w.id));
  for (const w of plan.walls) if (ids.has(w.id)) b.message('error', `Wall id ${w.id} is used in both storeys; give the walls of the upper storey their own ids.`, 'storey.ids');
  const hU = { ...h, ...plan, H, z: 0, storey: 1, knee, tie: !!T, overhang: overhang || null, setback: (res && res.setback) || null, dormers: T?.dormers ?? [], roofWindows: T?.roofWindows ?? [], src: S, openingList: (T ?? S).openings ?? [], rooms: S.rooms ?? [], lineLoads: null, otherWalls: ids, gableList: [] };
  h.otherWalls = new Set(plan.walls.map((w) => w.id));
  if (hU.setback && !setbackSupport(h, hU)) hU.setback = null;
  return hU;
}

/**
 * A post of the ridge beam on an upper wall stands on studs in the wall below it too, down to the foundation: the wall
 * of the ground storey under the post (on the same line, or across it), clear of its ends. The floor gets squash
 * blocks between them (storey.js).
 */
function postsDown(h, hU) {
  const S = h.rules.structure, dw = S.safety.gamma_d[h.loads.safetyClass] * S.combination.g_610b * S.dead_loads.wall * hU.H / 1000;
  for (const w of hU.walls.filter((x) => x.posts?.length)) for (const p of w.posts.filter((x) => !x.header)) {
    const P = [w.a[0] + w.u[0] * p.u, w.a[1] + w.u[1] * p.u];
    // (the wall in line below takes it up to its end stud, where a girder truss at the inner corner of a wing stands; a wall across clear of its ends)
    const end = (x) => p.half + (Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) > 0.99 ? 44 : 90);
    const at = (x) => { const r = [P[0] - x.a[0], P[1] - x.a[1]], u = r[0] * x.u[0] + r[1] * x.u[1], off = Math.abs(r[0] * x.u[1] - r[1] * x.u[0]); return off < ((hU.setback ?? []).find((S) => S.belows.includes(x.id) && w.id === S.upper)?.t ?? 1) && u > end(x) && u < x.len - end(x) ? u : null; };   // a set-back wall: on the wall in its frame below (setback.js)
    const cands = h.walls.filter((x) => at(x) != null), below = cands.find((x) => Math.abs(x.u[0] * w.u[0] + x.u[1] * w.u[1]) > 0.99) ?? cands[0];
    // no wall under it: a free-standing post down to the slab (freeposts.js), over a crawl space an error
    // on the line of a beam under the floor (floorbeam.js): the post would stand on the beam
    const on = !below && (h.beams ?? []).find((x) => { const r = [P[0] - x.a[0], P[1] - x.a[1]], u = r[0] * x.u[0] + r[1] * x.u[1]; return Math.abs(r[0] * x.u[1] - r[1] * x.u[0]) < 150 && u > -100 && u < x.len + 100; });
    if (on) { h.b.message('error', `The post on wall ${w.id} of the upper storey at (${P.map(Math.round).join(', ')}) stands on beam ${on.id} under the joists: a point load on that beam is not generated – keep a wall there, or move the wall above.`, 'storey.beam'); continue; }
    if (!below && canFree(h)) { postBelow(h, hU, w, p, P, (p.N ?? 0) + dw * (2 * p.half) / 1000, (p.G ?? 0) + (S.dead_loads.wall * hU.H / 1000) * (2 * p.half) / 1000, p.Q ?? 0); continue; }
    if (!below) { h.b.message('error', `${/^purlin/.test(p.wall) ? 'Purlin' : /^girder/.test(p.wall) ? 'Hip roof' : 'Ridge beam'}: the post on wall ${w.id} of the upper storey at (${P.map(Math.round).join(', ')}) has no wall under it in the ground storey (clear of its ends); the floor cannot carry it – put a wall of at least ${S.purlin.min_wall_below_mm} mm under it in the ground storey, or choose trusses.`, 'storey.post'); continue; }
    if (below.userLoadBearing === false) h.b.message('warning', `Wall ${below.id} is marked not load-bearing, but the post on wall ${w.id} of the upper storey stands on it: it is checked as load-bearing – mark it load-bearing, or move the wall above.`, 'storey.notBearing');
    const N = (p.N ?? 0) + dw * (2 * p.half) / 1000, n = postStuds(h, below, N, Math.round((2 * p.half) / 45), h.H - 90);
    // (jack: the opening above, beside which it stands; here it is a post of its own, with its studs)
    const { L: _L, jack: _jack, ...rest } = p;
    const half = (n * 45) / 2;
    const q = { ...rest, u: Math.min(Math.max(/** @type {number} */ (at(below)), half + 45), below.len - half - 45), half, N, G: (p.G ?? 0) + (S.dead_loads.wall * hU.H / 1000) * (2 * p.half) / 1000, wall: `${p.wall} (from the upper storey)`, fromAbove: w.id };
    below.posts = [...(below.posts ?? []), ...postOverOpening(below, q, h.openingList ?? h.project.building.openings ?? [], (x) => postStuds(h, below, x, 2, h.H - 90))];
    below.loadBearing = below.loadBearing || !below.exterior;
  }
  joinPosts(h);   // two that come down in each other: one pack for both
}

/** The roof strips over an outline (roofplan.js) as h.strips and h.stripError. */
function roofStripsOf(outline, ridge) {
  const rs = roofStrips(outline, ridge ?? 'x');
  return { strips: rs.strips, stripError: rs.error };
}

/** Does wall w of the ground storey stand under an overhang (overhang.js)? @param {any} fl @param {any} w */
function overSide(fl, w) {
  const c = fl.F.ac(w.a)[1];
  return fl.groups.some((g) => [0, 1].some((k) => (g.over ?? fl.over)?.[k] > 0 && Math.abs(c - (k ? g.c1 : g.c0)) < 1));
}

/** Does wall w run along the ridge (an eaves wall)? */
function eavesLine(h, w) {
  const F = frameOf(h.project.building.roof.ridge ?? 'x'), A = F.ac(w.a), C = F.ac(w.b);
  return Math.abs(A[1] - C[1]) < 1;
}

/** A roof strip whose gable end lies on an existing wall ends there: no overhang, no gable, a flashing. */
function againstExisting(h) {
  const F = frameOf(h.project.building.roof.ridge ?? 'x');
  for (const w of h.existing) {
    const P = F.ac(w.a), Q = F.ac(w.b);
    if (Math.abs(P[0] - Q[0]) > 1 && h.strips[0]?.lean?.wall === w.id) continue;   // the high side of a lean-to roof (monoroof.js)
    if (Math.abs(P[0] - Q[0]) > 1) { h.b.message('error', `Existing wall ${w.id} runs along the ridge: a roof against the eaves side of an existing building is generated as a lean-to roof (a mono-pitch roof high at that wall); choose that, or turn the ridge across that wall.`, 'roof.existing'); continue; }
    const c0 = Math.min(P[1], Q[1]), c1 = Math.max(P[1], Q[1]);
    for (const s of h.strips) for (const [e, a] of [[0, s.a0], [1, s.a1]]) if (!s.ends[e] && Math.abs(a - P[0]) < 1 && s.c0 > c0 - 1 && s.c1 < c1 + 1) s.ends[e] = { existing: w.id, c0: s.c0, c1: s.c1 };
  }
  // the existing building as a see-through block for orientation (not built, not counted)
  for (const w of h.existing) {
    const o = [-w.v[0], -w.v[1]], P = (u, d, z) => [w.a[0] + w.u[0] * u + o[0] * d, w.a[1] + w.u[1] * u + o[1] * d, z];
    h.b.shape({ name: `Existing building (wall ${w.id}, not part of the work)`, role: ROLE.existing, poly: [P(-1000, 0, 0), P(w.len + 1000, 0, 0), P(w.len + 1000, 0, h.H + 1500), P(-1000, 0, h.H + 1500)], n: [o[0], o[1], 0], axis: [w.u[0], w.u[1], 0], t: 300, colour: '#b9b9b9', opacity: 0.35, layer: 'existing' });
  }
  for (const o of h.project.building.openings) if (h.existing.some((w) => w.id === o.wall)) h.b.message('info', `Opening ${o.id} is in the existing wall ${o.wall}: it is not framed here – an opening in a load-bearing existing wall needs its own header, designed by the structural engineer.`, 'opening.existing');
}

/**
 * Byggnadsarea (outside of the exterior walls, cladding included) and the ridge above the ground, checked against the
 * building type. The outline of an orthogonal plan grown by d: A + P·d + 4·d² (four more convex than reflex corners).
 */
function footprint(h, roof) {
  const { b, rules, project, walls } = h;
  const ext = walls.filter((w) => w.exterior);
  const d = ext.length ? Math.max(0, ...ext.map((w) => -Math.min(...w.layers.map((l) => l.p)))) : 0;
  // an upper storey that overhangs (overhang.js) covers the ground storey: its outline is the building's
  const O = h.levels?.[1]?.overhang ? h.levels[1] : h;
  const P = O.outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => O.outline[(i + 1) % O.outline.length][k] - p[k])), 0);
  const m2 = (O.area + P * d + 4 * d * d) / 1e6;
  const ridge = roof.ridgeHeight - groundMean(h);
  checkType(b, rules.buildingTypes[project.settings.buildingType], m2, ridge);
  checkNeighbour(b, rules, project, m2);
  b.infoLine('Footprint', `${m2.toFixed(1)} m² outside of the walls (byggnadsarea), ridge ${Math.round(ridge)} mm above the ground`);
  return m2;
}

/** Where battens of the next layer may join: the centres of the full-height studs of the layer behind. */
function jointCentres(members, H) {
  return [...new Set(members.filter((m) => m.u1 - m.u0 < 100 && m.z1 - m.z0 > H - 200).map((m) => (m.u0 + m.u1) / 2))].sort((a, b) => a - b);
}

/** One wall: begin/end around its framed layers (outside → inside) and its other layers. */
function wall(h, w, A, opens) {
  const { b } = h;
  b.begin(`Wall ${w.id}`, `${w.bu.name}${w.exterior ? '' : ' (interior)'}`);
  const frames = w.layers.filter((l) => l.kind === 'frame');
  const refLayer = frames.find((l) => l.role === 'loadbearing' || l.role === 'partition') ?? frames[0];
  const framed = new Map();
  let prev = null;
  for (const l of frames) {
    const vertical = l.direction !== 'horizontal';
    // backing studs for walls that join: in the innermost vertical frame on that side
    const inner = frames.filter((x) => x.direction !== 'horizontal').pop();
    const backing = l === inner && !w.layers.some((x) => x.kind === 'frame' && x.direction === 'horizontal' && x.p >= l.q) ? w.backing : [];
    let m;
    if (vertical) m = frameVertical(h, w, A, l, opens, { ref: l === refLayer, plates: l.role !== 'service', backing, posts: l === refLayer ? (w.posts ?? []) : [], behind: l.role === 'service' && prev && prev.l.direction === 'horizontal' ? prev.m : [] });
    else m = frameHorizontal(h, w, A, l, opens, prev ? jointCentres(prev.m, h.H) : gridCentres(...extent(w, l), 600));
    // a layer that lies against the one before it is screwed to it where they cross
    if (prev && Math.abs(prev.l.q + (w.layers.find((x) => x.bracing && Math.abs(x.p - prev.l.q) < 0.5)?.t ?? 0) - l.p) < 0.5 && (!vertical || l.role === 'service')) screwCrossings(A, m, l, prev.m.length ? Object.assign([...prev.m], { gap: l.p - prev.l.q }) : prev.m, `${l.role} layer – ${prev.l.role} layer`);
    framed.set(l, m);
    prev = { l, m };
  }
  otherLayers(h, w, A, opens, framed);
  b.end();
  return { ref: framed.get(refLayer), framed, refLayer };
}

/** Screws at the junctions: exterior corners (end stud to end stud) and walls that join another wall (T). */
function joints(h, axesOf, members) {
  const { walls } = h;
  for (const w of walls) {
    // a raked wall: screws up to its lower end, and no higher than the wall it joins
    const tgt = w.ends.map((J) => walls.find((x) => x.id === J.other));
    // the other wall where this one meets it (a gable up to the rafters is low near the eaves, high in the middle)
    const at = (x, P) => (P[0] - x.a[0]) * x.u[0] + (P[1] - x.a[1]) * x.u[1];
    // (a dormer cheek rises from the facade to the knee wall, a wall at a step of the tie roof runs down to the floor under the lower roof: the height at the end that joins)
    const own = (x, e) => { const lo = Math.min(topAt(x, 0), topAt(x, x.len)); return x.cheek || lo < 700 ? topAt(x, e ? x.len : 0) : lo; };
    const Hw = (e) => Math.min(...[w, ...tgt].map((x, i) => (!x ? Infinity : !x.top ? h.H : i === 0 ? own(x, e) - 100 : topAt(x, at(x, i === 1 ? w.a : w.b)) - 100)));
    const A = axesOf[w.id], ref = members.get(w.id).refLayer, ts = Number(ref.stud.split('x')[0]);
    const [u0, u1] = extent(w, ref);
    for (const e of [0, 1]) {
      const H = Hw(e), zs = H < 600 ? (H > 100 ? [H / 2] : []) : [300, H / 2, H - 300];
      const J = w.ends[e], dir = e === 0 ? [-1, 0, 0] : [1, 0, 0], uFace = e === 0 ? u0 + ts : u1 - ts;
      if (J.type === 'corner' && !J.through && w.exterior) {
        const v = ref.p + (J.convex ? ts / 2 : ref.t - ts / 2);
        for (const z of zs) A.screw([uFace, v, z], dir, { through: ts, receive: ref.t, penetration: 80, type: 'structural_screw_6', label: `corner: wall ${w.id} – wall ${J.other}`, pair: true });
      }
      // a reflex corner: the end studs of the vertical service layers meet in front of the frames; screw them together
      if (J.type === 'corner' && !J.through && w.exterior && !J.convex) {
        for (const l of members.get(w.id).framed.keys()) if (l.role === 'service' && l.direction !== 'horizontal') {
          const t = Number(l.stud.split('x')[0]), uf = e === 0 ? extent(w, l)[0] + t : extent(w, l)[1] - t;
          for (const z of zs) A.screw([uf, (l.p + l.q) / 2, z], dir, { through: t, receive: t, penetration: 30, type: 'structural_screw_5', label: `corner: service layer ${w.id} – ${J.other}` });
        }
      }
      // two interior walls: into the end stud of the through wall, which lies past this wall's centre line on the side
      // away from the body of the through wall (its frame runs on to the far face of this wall)
      let vt = 0, gap = 0;
      if (J.type === 'corner' && !J.through && !w.exterior && tgt[e]) {
        const x = tgt[e], P = e === 0 ? w.a : w.b, near = Math.hypot(x.a[0] - P[0], x.a[1] - P[1]) < 1, away = near ? x.u : [-x.u[0], -x.u[1]];
        const sb = Math.sign(away[0] * w.v[0] + away[1] * w.v[1]) || 1, hiW = Math.max(...w.layers.map((l) => l.q));
        // the sheets of the other wall between the two studs
        const r = members.get(x.id)?.refLayer, E = A.p(e === 0 ? u0 : u1, 0, 0), ve = (E[0] - x.a[0]) * x.v[0] + (E[1] - x.a[1]) * x.v[1]; if (r) gap = Math.max(0, r.p - ve, ve - r.q);
        vt = -sb * ((hiW - ts) + (ref.q - ref.p) / 2) / 2;
      }
      if (J.type === 'corner' && !J.through && !w.exterior) for (const z of zs) A.screw([uFace, vt, z], dir, { through: ts + gap, receive: ref.t, penetration: gap > 15 ? 40 : 60 - gap, type: 'structural_screw_6', label: `corner: wall ${w.id} – wall ${J.other}`, pair: true });
      if (J.type === 'T') {
        // through the plasterboard of the other wall into its backing studs or service battens
        const target = walls.find((x) => x.id === J.other), tm = target && members.get(target.id);
        if (!tm) continue;                                // against an existing wall: fixed into it on site
        const innermost = [...tm.framed.keys()].reduce((x, l) => (l.q > x.q ? l : x));
        const behind = tm.framed.get(innermost);
        const gyp = -J.ext() - Math.max(...[...tm.framed.keys()].map((l) => l.q));   // finished face − face of the framing
        const zRows = behind.filter((m) => m.role === 'batten').map((m) => (m.z0 + m.z1) / 2);
        const zt = [...new Set(zRows.length ? zRows.filter((z) => z > 200 && z < H - 200) : zs)].slice(0, 4);
        // either side of the middle, where both sides meet a stud: under a wall of studs of 120 the backing studs stand further apart
        const P = e === 0 ? w.a : w.b, uT = (v) => (P[0] + w.v[0] * v - target.a[0]) * target.u[0] + (P[1] + w.v[1] * v - target.a[1]) * target.u[1];
        const meets = (v) => behind.some((m) => m.role !== 'batten' && m.z1 - m.z0 > m.u1 - m.u0 && uT(v) > m.u0 + 5 && uT(v) < m.u1 - 5);
        const off = zRows.length ? 25 : Array.from({ length: Math.floor((ref.t / 2 - 40) / 5) + 1 }, (_, i) => 25 + 5 * i).find((v) => meets(v) && meets(-v)) ?? 25;
        for (const z of zt) for (const v of zRows.length && zt.length > 2 ? [0] : [-off, off]) A.screw([uFace, v, z], dir, { through: ts + Math.max(0, gyp), receive: 45, penetration: 40, type: ['structural_screw_6', 'structural_screw_5'], label: `wall ${w.id} – wall ${J.other} (through the plasterboard)` });
      }
    }
  }
}

/**
 * The thicker slab insulation or ceiling the project chose (core/buildups.js projectRules): the EPS in whole layers of
 * 100 mm within the edge elements that are sold, the loose-fill within what an installer blows into a cold attic.
 */
function insulationChoice(project, rules, b) {
  const B = project.building, L = rules.framing.house.insulation_choice, eps = B.foundation?.eps, ins = B.roof?.insulation;
  if (!L) return;
  if (eps != null && (!(eps >= L.eps_mm[0] && eps <= L.eps_mm[1]) || eps % 100)) b.message('error', `Slab: ${eps} mm EPS – choose whole layers of 100 mm from ${L.eps_mm[0]} to ${L.eps_mm[1]} mm (edge elements are sold for these, ${L.source_short}).`, 'slab.eps');
  if (ins != null && !(ins >= L.loose_fill_mm[0] && ins <= L.loose_fill_mm[1])) b.message('error', `Ceiling: ${ins} mm loose-fill – choose ${L.loose_fill_mm[0]}–${L.loose_fill_mm[1]} mm (${L.source_short}).`, 'roof.insulation');
}

/** Windows and doors of the house as bought units, priced by size. */
function houseUnits(h) {
  const { b } = h;
  for (const [wid, list] of h.openings) for (const o of list) {
    if (o.product === 'passage') continue;                    // an open passage: no door bought
    const w = o.width - 20, ht = Math.round(o.height) - 20;     // unit = rough opening − 20 mm
    const heated = h.project.heated;
    // a window or door marked fire-rated (fire.js, a wall nearer than 8 m to another building) is bought as one
    const fire = o.exterior && sourceOf(h.project, o.id)?.fireRated && (o.kind === 'window' ? 'window_fire_ei30' : 'door_fire_ei30');
    const id = fire || (o.product ?? h.saunaDoors?.get(o.id) ?? (o.kind === 'window' ? (heated ? 'window_house' : 'window_unheated') : !o.exterior ? 'door_interior' : !heated ? 'door_unheated' : o.width >= 1500 ? 'patio_door' : 'door_house'));
    b.unit(id, w, ht, `${o.id} in wall ${wid}`);
    if (o.product !== 'garage_door') b.item('unit_packer', 1, 'round every window and door frame');
    if (o.exterior) openingTrim(b, h.rules.framing, o, o.width, Math.round(o.height), heated);
  }
  for (const o of (h.gableList ?? []).filter((x) => x.placed)) {
    const ht = windowHeight(o, h.rules), heated = h.project.heated && !o.cold;
    b.unit(sourceOf(h.project, o.id)?.fireRated ? 'window_fire_ei30' : heated ? o.product ?? 'window_house' : 'window_unheated', o.width - 20, ht - 20, `${o.id} in the gable of wall ${o.wall}`);
    b.item('unit_packer', 1, '');
    openingTrim(b, h.rules.framing, { ...o, kind: 'window' }, o.width, ht, heated);
  }
}

const rules0 = (h) => h.rules.framing.house;

/** What the views need: the plane of each wall, the reference frame extents, openings, depths, rooms. */
function layout(h, axesOf, slabInfo, roof, top = h) {
  const wallAxes = {}, frames = {}, openings = {}, spans = {}, exterior = {}, loadBearing = {}, racking = {}, lengths = {}, refLayer = {}, storeyOf = {};
  const levels = h.levels ?? [h];
  for (const [k, lv] of levels.entries()) for (const w of lv.walls) {
    const A = axesOf[w.id];
    storeyOf[w.id] = k;
    wallAxes[w.id] = { o: A.p(0, 0, 0), u: A.d(1, 0, 0), v: A.d(0, 1, 0) };
    const ref = refOf(w);
    frames[w.id] = extent(w, ref);
    refLayer[w.id] = ref.role;
    openings[w.id] = [...(lv.openings.get(w.id) ?? []), ...(lv.gableList ?? []).filter((o) => o.placed && o.wall === w.id).map((o) => ({ id: o.id, kind: 'window', gable: true, attic: !!o.attic, u0: w.len / 2 + o.centre - o.width / 2, u1: w.len / 2 + o.centre + o.width / 2, z0: lv.H + (o.up ?? 0), z1: lv.H + (o.up ?? 0) + windowHeight(o, h.rules), width: o.width, height: windowHeight(o, h.rules) }))];
    spans[w.id] = [Math.min(...w.layers.map((l) => l.p)), Math.max(...w.layers.map((l) => l.q))];
    exterior[w.id] = w.exterior;
    loadBearing[w.id] = !!(w.exterior || w.loadBearing);
    racking[w.id] = lv.racking?.[w.id];
    lengths[w.id] = w.len;
  }
  const xs = h.outline.map((p) => p[0]), ys = h.outline.map((p) => p[1]);
  const rects = roof.rects;
  const roofOutline = rects.length ? [Math.min(...rects.map((r) => r.x0)), Math.min(...rects.map((r) => r.y0)), Math.max(...rects.map((r) => r.x1)), Math.max(...rects.map((r) => r.y1))] : null;
  // the storeys: base, wall height, walls and rooms (the plan of each storey is drawn on its own)
  const storeys = levels.map((lv, k) => ({ z: lv.z ?? 0, H: lv.H, outline: lv.outline, walls: lv.walls.map((w) => w.id), rooms: k ? lv.rooms : h.project.building.rooms, stairs: k && h.floor?.stairs ? lv.src.stairs : null, knee: !!lv.knee, band: usableBand(lv, h.project.building.roof ?? {}, h.rules.framing.house.rooms?.usable_height_mm ?? 1900), dormers: dormerFloors(lv, h.project.building.roof ?? {}) }));
  // OSB on some of the exterior walls only (wall.sheathing)
  const outer = levels.flatMap((lv) => lv.walls.filter((w) => w.exterior && w.bu.heated)), braced = outer.filter((w) => w.layers.some((l) => l.bracing)).map((w) => w.id);
  return { kind: 'house', wallJoints: wallJoints(h), ...(h.terrain ? { ground: h.terrain } : {}), fittings: h.fittings ?? [], floorBeams: (h.floorBeams ?? []).map(({ id, name, at, posts, post, width, depth, hidden, z0 }) => ({ id, name, at, posts, post: [post.width, post.depth], width, depth, hidden, clear: Math.min(h.H, z0) })), sheathed: braced.length < outer.length ? braced : [], storeys, storeyOf, heating: h.heating ?? [], ceilings: h.ceilings ?? [], floor: h.floor ? { z: h.floor.z0, depth: h.floor.depth, board: h.floor.board, spacing: h.floor.spacing } : null, length: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys), zF: 0, zTop: (top.z ?? 0) + top.H, frames, openings, wallAxes, spans, exterior, loadBearing, racking, lengths, outline: h.outline, rooms: h.project.building.rooms, slab: slabInfo, roofOutline, roofRects: rects, roofFrame: roof.frame ?? [], loftHatch: roof.hatch ? { hatch: roof.hatch.hatch, U: h.rules.framing.house_roof.loft.hatch.U, ladder: roof.hatch.ladder, free: roof.hatch.free, rails: roof.hatch.rails ?? [], storey: levels.length - 1 } : null, railingPost: h.floor?.railing?.detail ?? roof.hatch?.post ?? null, stairsRails: h.floor?.railing?.lines ?? [], loftFloor: roof.loftFloor ?? [], trusses: roof.trussDrawings ?? [], holdDowns: levels.flatMap((lv) => lv.holdDowns ?? []), eavesDetail: roof.eavesDetail ?? null, eavesFinish: roof.eavesFinish ?? null, drainage: roof.drainage ?? null, solar: roof.solar ?? null, terraces: h.terraces ?? [], roofSafety: roof.safety ?? null, stove: h.stove ?? null, services: h.services ?? null, wetRooms: h.wetRooms ?? null, saunas: h.saunas ?? [], sauna: h.rules.framing.house.sauna, stairs: h.floor?.flight ?? null, zRidge: roof.ridgeHeight, refLayer, groundZ: slabInfo?.zGround ?? -rules0(h).floor_above_ground_mm, existing: h.existing.map((w) => ({ id: w.id, a: w.a, b: w.b, v: w.v })), leans: (h.leans ?? []).map((L) => L.plan).filter(Boolean), roofWindows: (roof.roofWindows ?? []).map(({ id, size, poly, sill }) => ({ id, size, poly, sill })) };
}
