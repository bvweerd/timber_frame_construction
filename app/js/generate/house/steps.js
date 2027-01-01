// The build sequence of a house (practice: AMA Hus, Svenskt Trä; the order a builder follows). Each step has its place in
// core/steporder.js. A step names only what this building has: an unheated garage gets no word about wool, a vapour barrier
// or a ceiling. Written last, when every part and item is known; the steps of one part (the ground, a loft, a stove) are
// written where that part is made.
//
// Interior walls against the airtight layer – one method, the same as the details (output/walldetails.js wallTee), the ceiling
// battens (ceilingbattens.js) and the screws (index.js joints, "through the plasterboard"): the vapour barrier of the outer
// walls and the ceiling is closed and tested first, then the walls that carry nothing go up under it. A wall that carries the
// roof or a floor stands before the roof does; a strip of vapour barrier lies over its top plate, and behind its end the
// barrier, the battens and the board of the outer wall go through the gap that its length leaves.
import { ROLE } from '../../core/roles.js';
import { claddingKind } from './facade.js';
import { heatedFloors } from './heatedfloors.js';
import { dormerSteps } from './dormer.js';
import { counterBattens } from './rooflayers.js';
import { studEndStep } from './studends.js';
import { endStudStep } from './endstuds.js';
import { jointSteps } from './wallfeet.js';
import { ATTIC } from './attictruss.js';

/** Is there an item (or a bought unit) of this kind on the list? @param {any} h @param {RegExp} re */
const bought = (h, re) => h.b.items.some((x) => re.test(x.unitId ?? x.id));
const names = (walls) => walls.map((w) => w.id).join(', ');

/** @param {any} h ground storey */
export function buildSteps(h) {
  // by what is there, not by "heated": an unheated building can keep the lined walls it was drawn with
  const { b } = h, any = (re) => [...b.quantities.keys()].some((id) => re.test(id));
  const has = { barrier: any(/^vapour_barrier/), wool: any(/^mineral_wool/), boards: any(/^gypsum/), ceiling: !!h.project.heated || b.shapes.some((d) => d.role === ROLE.ceiling) };   // (purlins: a sloping ceiling counted, not drawn)
  const heated = !!h.project.heated && has.barrier;
  ground(h);
  frame(h, heated);
  roofStep(h);
  closed(h, heated);
  if (has.barrier) envelope(h, heated, has);
  rooms(h, has);
}

/** The existing building it is built against, and the places of the hold-downs in the slab. */
function ground(h) {
  const { b } = h, pads = (h.foundation?.pads ?? []).filter((p) => p.holdDown);
  if (h.existing.length) b.step('existing', 'The existing building: before you dig, uncover the foundation beside the new one in short sections and measure how deep it goes; look what its wall is made of and where its studs stand. Later, when the new frame is ready to join: take the cladding and its battens off where the new walls and the new roof meet the wall, up to 200 mm above the roof, keep its wind barrier whole and cover the opening against rain every evening.');
  if (pads.length) b.step('hold_down_pads', `Thickenings under the hold-downs: ${pads.length} places of ${pads[0].size} × ${pads[0].size} mm (H on the foundation plan), set out from the strings, cut out of the insulation; the mesh runs on over them, the anchors go into them.`);
}

/** Interior walls that stand before the roof or the floor over them: they carry it. */
const carries = (w) => !w.exterior && (w.loadBearing || w.posts?.length);
const inside = (h) => (h.levels ?? [h]).flatMap((lv) => lv.walls.filter((w) => !w.exterior && !w.cheek));

function frame(h, heated) {
  const { b } = h, crawl = h.foundation?.kind === 'crawl', bolts = h.rules.framing.house.anchor_spacing_mm;
  // the space outside a header is hard to reach from the inside once the wind barrier is on
  const lists = [...h.openings.values()].flat(), sand = lists.some((o) => o.header?.sandwich), packed = lists.some((o) => o.exterior && o.header && o.header.kind !== 'flat' && !o.header.sandwich);
  const pocket = !heated ? '' : `${sand ? 'the headers of the outer walls as a sandwich – the outer plank, the mineral wool pressed against it without a gap, then the inner plank or planks, screwed through the top plate and the king studs; ' : ''}${packed ? 'press the mineral wool into the space outside a header with its planks together now, or push it up behind it from the inside later, from the gap under it, before the inner layers: check that no gap is left; ' : ''}keep the wool dry (cover the wall until the roof is on); `;
  const all = inside(h), now = heated ? all.filter(carries) : all, later = all.filter((w) => !now.includes(w));
  const held = new Set((h.levels ?? [h]).flatMap((lv) => (lv.holdDowns ?? []).map((x) => x.wall))), braced = later.filter((w) => held.has(w.id));
  const which = !now.length ? '' : heated ? ` With them the interior walls that carry something (${names(now)}): leave the gap at their ends against the outer walls open, the vapour barrier, the battens and the board of the outer wall go through it later${(h.levels ?? [h]).at(-1).walls.some(carries) ? '; under the roof lay a strip of vapour barrier over the top plate first, 200 mm free on both sides' : ''}.` : ` The interior walls (${names(now)}) with them.`;
  const first = pocket + (b.parts.some((p) => p.name === 'Noggin behind a sheet edge') ? 'put the noggins (kortlingar) behind the sheet edges that lie on no stud or plate, as drawn; ' : '');
  const levels = h.levels ?? [h], strapped = (levels.some((lv) => lv.strapped?.length) ? '; the steel straps (hålband) on the studs marked with a blue line before a board covers them' : '') + (levels.some((lv) => lv.holdDowns?.some((x) => x.straps?.some((y) => y?.face === 'out'))) ? '; leave the wind barrier off at the studs with a red line until the strap past the floor is nailed' : '');
  b.step('walls', `Walls: build each wall flat on the ${crawl ? 'floor' : 'slab'} from its wall drawing (sheets K) – ${crawl ? 'bottom plate' : 'bottom plate on a sill sealer (syllisolering)'}, studs at the marked positions, king and jack studs, headers and sills; square it (equal diagonals); ${first}sheath the outside with the wind barrier (joints on studs; its edges at the spacing of the racking calculation: plasterboard and wind barrier board c/c 200, OSB c/c 150 or 100, the field c/c 300)${strapped}, raise, plumb and brace${braced.length ? ` (the braces stay until the interior walls with hold-downs stand too: ${names(braced)})` : ''}; ${crawl ? 'screws through the bottom plate and the floor into the rim joist' : `the bottom plate fixed at the places in the wall drawings, at most ${bolts} c/c`}; corner and T-junction screws as drawn${(h.levels ?? [h]).some((lv) => lv.holdDowns?.length) ? '; the hold-downs (förankringsbeslag) on the end studs that are marked' : ''}.${which}`);
  endStudStep(h);
  studEndStep(h);
  for (const where of /** @type {const} */ (['ground', 'floor', 'top'])) jointSteps(b, h, where);
  if (h.floorBeams?.length) b.step('floor_beam', `Beam under the joists (bärlina): the posts on their post bases over the pads, plumb and braced for the time being, the limträ beam on them with angle brackets and screws, its top ${h.floorBeams.some((q) => q.hidden) ? 'level with the joists that hang in it' : 'level with the top plates'}.`);
  if (h.floor) b.step('upper_floor', `Intermediate floor (mellanbjälklag): ${b.parts.some((p) => p.role === ROLE.squashBlock) ? 'squash blocks under the posts of the storey above, ' : ''}rim joists on the top plates, joists 45 × ${h.floor.depth} at c/c ${h.floor.spacing} (butt joints over the carrying walls with nailing plates), ${h.floor.stairs ? 'the stairs opening with its växlar in joist hangers, a temporary guard around it, ' : ''}sound insulation between the joists, ${h.floor.board} mm floor chipboard glued and screwed; then the walls of the upper storey on the floor, as the walls below${h.levels?.[1]?.knee ? ' – knee walls, and the interior walls cut to the sloping ceiling after the rafters are up' : ''}.`);
  if (!later.length) return;
  b.step('interior_walls', `Interior walls that carry nothing (${names(later)}), after the airtightness test: set them out on the floor with the dimensions of the wall framing plan. Where one meets an outer wall, first put the electrical pipes and one board of plasterboard on the outer wall there; the wall is screwed through that board into the noggins or battens. Build each wall standing in its place – the bottom plate and the top plate first, then the studs cut to length: a wall made flat on the floor cannot be tilted up under a ceiling. The vapour barrier stays whole behind and above them; screws through it only where the wall presses on it.`);
}

function roofStep(h) {
  const { b, project } = h, B = project.building, tie = !!h.levels?.[1]?.tie, rb = B.roof.structure === 'ridge_beam' || tie, ledger = b.parts.find((p) => p.name.startsWith('Ledger on the existing wall'));
  if (ledger) b.step('ledger', `Ledger on the existing wall (bärregel) ${ledger.section.replace('x', ' × ')}: level at the height of the roof drawing, screwed into every stud of the existing wall; the structural engineer looks first whether that wall and its foundation carry it.`);
  const own = !ledger && b.parts.some((p) => p.name === 'Lean-to beam (limträ)'), ridge = b.parts.some((p) => p.role === ROLE.ridgeBeam);
  if (own) b.step('ledger', 'Beam beside the existing wall (bärlina): the posts on their post bases on the slab, close beside the existing wall and plumb, the limträ beam on them with two angle brackets at each post, its top at the height of the roof drawing; the existing building carries nothing of the new roof.');
  const X = b.roofBracing;
  if (X) b.step('wind_bracing', `Wind bracing of the roof, before the trusses go on (there is no ceiling to hold the tops of the walls): the ${X.runners > 1 ? `${X.runners} runners` : 'runner'} along the ridge from gable to gable, level with the top plates, on props, between the plates or the battens on the inside of them, an angle bracket in the corner beside each end and a block under each joint; the ${X.crosses} crosses of perforated steel strap on top of the plates and runners, pulled tight, ${X.nails} anchor nails at each end, and a piece of strap over every end and joint of a runner; then the trusses on top of them, each bottom chord screwed to the runners from below, ${X.screws} ${X.screws > 1 ? 'screws' : 'screw'} at a cross. Keep the temporary bracing of the walls until this is done.`);
  const CT = h.ceilingTie ?? h.levels?.[1]?.ceilingTie, ct = !!CT, valley = bought(h, /^valley_truss/) ? ', and the lay-on trusses (påstolar) on the main roof, each at its mark, for the valley' : '', girder = bought(h, /^girder_truss/) && B.roof.shape !== 'hip';
  b.step('roof', ct
    ? `Roof: the ceiling joists first (they are the ties: no joist cut or left out later) on the eaves walls and the load-bearing walls along the ridge, butt joints over a wall with nailing plates on both faces, edge joists on the gable walls, eaves blocking${CT?.footPost ? `, a stub post (kortling) on each joist over the wall plate, its top bevelled along the rafter, with a plywood gusset glued and nailed on both faces to the post and the joist (the nails on the grid of the drawing with the nail patterns)` : CT?.foot ? `, a heel block 45 × ${CT.foot} on each joist end with nailing plates on both faces` : ''}; then the rafter pairs ${CT?.footPost ? 'on the stub posts – the gussets nailed on up over the rafter foot' : 'on the joist ends – foot on the bevel with nailing plates (hålplåt) on both faces'}, the pair joined at the ridge with one on each face, the anchor nails as on the drawing with the nail patterns${B.roof.collar ? ', the collar ties bolted to the rafters and the collar brace' : ''}, temporary bracing until the boarding is on; the gable studs on the edge joists.`
    : tie && B.roof.structure === ATTIC
    ? 'Roof: order the attic trusses (vindsstolar) from the truss maker with the truss order (span, pitch, room, loads) and check the drawing against this one before the walls are built; lift them on with a crane, doubled beside the stairs opening, plumb and braced as the truss maker prescribes, an anchor at every bearing; then the header and tail joists of the opening, the eaves blocking, the floor boards, the gable walls with their loose rafters and the knee walls.'
    : tie
    ? `Roof: the floor of the upper storey first (it is the tie: no joist cut or left out), the gable walls of the upper storey up to the rafters; then the rafter pairs on the joist ends – foot on the bevelled joist end (heel) with nailing plates (hålplåt) on both faces, the pair joined at the ridge with one on each face, the anchor nails as on the drawing with the nail patterns, temporary bracing until the boarding is on; the knee walls after the roof.${h.levels?.[1]?.roofWindows?.length ? ' A roof window: the two headers between the rafters of its bay, plumb, screwed through the rafters; the window and its flashing with the roofing, the vapour barrier collar taped to the ångspärr, the lining (smyg) plumb at the top and level at the bottom.' : ''}`
    : rb && B.roof.purlins > 0
    ? `Roof: posts, the limträ ridge beam and the purlins (åsar) on their supports${B.roof.purlinMaterial === 'solid' && B.roof.shape !== 'mono' ? ' – each purlin of planks of 45 on edge screwed together on the ground first, in two rows as drawn' : ''} (check the bearings, joints over the posts), ${B.roof.seat === 'notch' ? 'rafters notched (hak) on the top plate and over the purlins, on the ridge beam without a notch' : 'rafters on their bevelled seats on the top plate, on the purlins and the ridge beam – a bevelled wedge over each purlin (no notch)'}, butt joints over a purlin with a nailing plate each side – screwed as drawn; gable framing.`
    : rb && !ridge
    ? `Roof: the rafters at the marked spacing, the low end on the wall plate and the high end on the ${ledger ? 'ledger' : own ? 'beam beside the existing wall' : 'high wall'}, on their seats, with the anchors and screws as drawn; temporary bracing until the boarding is on.`
    : rb
    ? `Roof: posts and the limträ ridge beam on their supports (check the bearings), rafters ${B.roof.seat === 'notch' ? 'notched (hak) on the wall plate and' : 'on their bevelled seats on the wall plate and'} on the beam, with the anchors and screws as drawn${B.roof.collar ? '; the collar ties under the ridge beam, one beside each rafter pair, bolted to both rafters as drawn (drill through both, washers under head and nut), the flat ceiling under them' : ''}; gable framing.`
    : B.roof.structure === 'site_truss'
    ? `Roof: the truss drawing checked by the structural engineer first; build a jig on a flat floor (blocks on the outline of the truss drawing), cut all members to the cut list, lay each truss in the jig, glue and nail the plywood gussets on one face, turn it and do the other face (nails staggered, the number per member end as drawn); stack the trusses flat and dry. Lift them on, set them at c/c 600, plumb and brace them (temporary bracing, then diagonal bracing under the råspont), a truss anchor at every bearing${B.roof.trussSupport === 'interior' ? ' – also on the interior support, where the bottom chord bears on the top plate of the wall (the wall is load-bearing and stands before the trusses go on)' : ''}; the gable trusses on the gable walls.`
    : B.roof.shape === 'hip'
    ? `Roof: order the trusses of the hip roof from the truss maker with the truss order (span, pitch, loads); set the girder truss of each hip first, plumb and braced, then the trusses between them, the jack trusses from the end walls in their joist hangers on the girder, the hip rafters from the corners to the ridge and the short jacks against them${valley}; a truss anchor at every bearing, two at the girders; temporary and permanent bracing as the truss maker prescribes.`
    : girder
    ? `Roof: order the trusses from the truss maker with the truss order (span, pitch, loads); first the girder truss of the wing (bärande takstol) on its posts, plumb and braced; then the trusses of the main roof, those over the opening with their ends on the girder in the hangers of the truss maker; then the trusses of the wing from the girder outwards${valley}; temporary and permanent diagonal bracing as the truss maker prescribes, a truss anchor at every bearing.`
    : ledger
    ? 'Roof: order the trusses from the truss maker with the truss order (span, pitch, loads); lift them on, the high end on the ledger and the low end on the wall, set them at the marked spacing, plumb and brace them (temporary and permanent diagonal bracing as the truss maker prescribes), a truss anchor at every bearing.'
    : 'Roof: order the trusses from the truss maker with the truss order (span, pitch, loads); lift them on, set them at the marked spacing, plumb and brace them (temporary and permanent diagonal bracing as the truss maker prescribes), a truss anchor at every bearing.');
  if (tie) dormerSteps(b, h.levels?.[1]?.dormers ?? []);
  if (h.leans?.some((L) => L.plan)) b.step('lean_roof', 'Lean-to roof in front of the upper storey: its ledger (bärlina) level on the upper wall, screwed through the wind barrier into every stud; the rafters on the ledger and on the eaves wall with their anchors, the triangles at the ends; then the boarding and the roofing, the abutment flashing up behind the cladding of the upper wall.');
}

/** Boarding, roofing, windows and cladding: the house closed against the weather. */
function closed(h, heated) {
  const { b, project } = h, B = project.building, tie = !!h.levels?.[1]?.tie, rafters = B.roof.structure === 'ridge_beam' || tie || !!(h.ceilingTie ?? h.levels?.[1]?.ceilingTie), has = (id) => b.quantities.has(id);
  const list = (h.levels ?? [h]).flatMap((lv) => [...lv.openings.values()].flat()).filter((o) => o.exterior), windows = list.some((o) => o.kind === 'window') || (h.levels ?? [h]).some((lv) => lv.gableList?.some((o) => o.placed)), doors = list.some((o) => o.kind === 'door' && o.product !== 'garage_door' && o.product !== 'passage');
  const units = [windows && 'windows', doors && 'doors'].filter(Boolean).join(' and ');
  const order = [rafters ? 'råspont on the rafters' : 'råspont on the trusses', has('valley_flashing') && 'a valley board in every valley', 'underlay', has('valley_flashing') && 'the valley flashing (ränndalsplåt)', `counter battens c/c 600${counterBattens(h)} and battens`, h.drained && 'the gutter brackets (rännkrokar)', B.roof.covering.replace(/_/g, ' '),
    B.roof.shape !== 'mono' && 'the ridge', b.shapes.some((d) => d.role === ROLE.bargeBoard) ? 'fascia and barge boards' : 'fascia boards', has('verge_flashing') && 'the verge flashing (vindskiveplåt) over the barge boards', has('abutment_flashing') && 'the abutment flashing (vägganslutningsplåt) where the roof meets a wall and up behind its cladding', has('eaves_vent') && 'the mesh and the strips of the eaves ventilation', h.drained && 'gutters and downpipes',
    units && `the ${units} in the openings with wedges and frame screws and sealing strip and flashing`].filter(Boolean);
  b.step('weathertight', `Weather-tight: ${order.join('; ')}.${heated ? ' The house is closed before the insulation goes in.' : ''}`);
  const battens = claddingKind(project) === 'battens';
  if (battens) b.step('cladding', 'Cladding: level nailing battens (spikläkt) 28 × 70 c/c 600 on the wind barrier, screwed into every stud, one 100–150 mm from every end of the boards; an insect mesh at the bottom of the cavity; the bottom boards standing, heartwood side out, one nail in every batten; then the cover battens (lockläkt) over the joints, nailed between the boards; corner boards, window and door trims; seal and paint every sawn end.');
  else b.step('cladding', 'Cladding: cavity battens on the studs over the wind barrier, the boards lying, from the bottom up with an insect mesh at the bottom of the cavity, corner boards, window and door trims; paint or stain.');
  if (battens && has('facade_flashing')) b.step('level_joint', 'Level joint in the cladding, at the foot of the storey or gable above: saw the ends slanting outwards, a drip flashing falling at least 14° outwards over the lower boards and up behind the upper ones under the wind barrier lap, the upper boards 25 mm clear of it; the end grain sealed.');
  const gates = list.filter((o) => o.product === 'garage_door');
  if (gates.length) b.step('garage_door', `Garage door (garageport) ${gates.map((o) => o.id).join(', ')}: compare the height over the opening, the room beside it and the depth under the ceiling with the sheet of the maker before you order; the tracks on the studs beside the opening and hung from the roof timber on noggins, the springs tensioned as the maker says, the seal at the floor last; let the opener stop on an obstacle and try it.`);
}

/** Wool, vapour barrier and the test, before an interior wall or a board stands in the way. */
function envelope(h, heated, has) {
  const { b, project } = h, B = project.building, ext = h.walls.find((w) => w.exterior)?.bu, tie = !!h.levels?.[1]?.tie, ct = !!(h.ceilingTie ?? h.levels?.[1]?.ceilingTie), rb = B.roof.structure === 'ridge_beam' || tie;
  const service = ext?.layers.some((l) => l.kind === 'frame' && l.role === 'service');
  b.step('moisture', 'Moisture check: measure the studs, the plates and the roof timber with a pin meter (fuktkvotsmätare) before you close them in, the bottom plates at the slab too; at most 18 % by weight, better 16 % (practice). Write the values and the date down. Wetter: dry and air the house first.');
  b.step('insulation', `Insulation and vapour barrier: mineral wool in the outer walls without gaps, the vapour barrier (ångspärr) on the warm side with taped laps and sealed penetrations, ${has.ceiling ? 'lapped onto the ceiling barrier' : 'taped at the edges'}.${inside(h).length ? ' It runs on whole where interior walls come.' : ''}`);
  if (service) b.step('service', 'Service cavity (installationsskikt): its battens inside the vapour barrier, screwed into the studs; cables and boxes go there, not through the barrier; its insulation after the electrical pipes.');
  if (!heated) return;
  const strips = (h.levels ?? [h]).at(-1).walls.some(carries) ? ' and to the strips over the interior walls' : '';
  b.step('ceiling', ct ? `Ceiling: vapour barrier under the ceiling joists, taped to that of the walls${strips}; wind deflectors (vindavledare) between the rafters at the eaves.` : rb ? `Sloping ceiling: insulation between the rafters with the ventilated gap above, vapour barrier taped to that of the walls${strips}.` : `Ceiling: vapour barrier under the trusses, taped to that of the walls${strips}; wind deflectors (vindavledare) at the eaves.`);
  b.step('airtight', `Airtightness test (täthetsprovning): have the leaks looked for with a fan in a door (SS-EN ISO 9972) while the vapour barrier is in sight and can be taped; go round the corners, the windows, the pipes and the joint with the floor. Only then ${inside(h).some((w) => !carries(w)) ? 'the interior walls that carry nothing, ' : ''}the ceiling battens and the plasterboard.`);
  const fill = b.quantities.has('loose_fill_wool');
  b.step('ceiling_battens', `Ceiling battens (glespanel) under the vapour barrier${inside(h).length ? ', between the interior walls' : ''}, from the ceiling plan; the bridges for lamps with them.`);
  b.step('ceiling_boards', `Plasterboard on the ceiling, across the battens${fill ? '; then the loose-fill on the ceiling by the installer, the eaves vents kept open' : ''}.`);
}

/** The rooms: what comes after the airtight layer, up to the final inspection. */
function rooms(h, has) {
  const { b } = h;
  if (h.fittingsStep) b.step('noggins', h.fittingsStep);
  if (h.electricalStep) b.step('electrical', h.electricalStep);
  if (h.saunaStep) h.saunaStep();
  const F = h.floor?.flight, wet = h.wetRooms?.length, doors = bought(h, /^door_interior/);
  if (F) b.step('stairs', `Stairs (trappa), after the plasterboard and before the flooring: cut the two limträ stringers ${F.stringer.section.replace('x', ' × ')} from the stair drawing (level cut on the floor, plumb cut at the top), mark the treads at ${F.rise.toFixed(1)} mm rise and ${F.going} mm going on their inside, glue and screw the cleats; set the stringers in the opening (angle brackets to the header and the floor), then the treads ${F.tread.t} × ${Math.round(F.tread.depth)} from the bottom up, screwed from below, and the child-safety strips; railing and handrail last. Check the rise from the finished floors first.`);
  if (heatedFloors(h).includes('timber')) b.step('floor_heating', 'Floor heating on the timber floor, when the house is dry and weather-tight: sweep the grooves of the floor chipboard, press the aluminium plates and then the pipes into them to the floor heating plan, each loop in one piece, through the doorways only; mark and photograph the pipes; the installer connects the manifold and pressure-tests the loops (SS-EN 1264-4) before the floor covering lies on them.');
  if (has.boards) {
    b.step('finishing', `Finishing: plasterboard on the walls (joints on studs, two layers where fire or wet rooms ask for it)${wet ? ', wet rooms by a certified installer (Säker Vatten / BKR)' : ''}, the electrical installation by an authorised electrician (see home_electrical_plans).`);
    b.step('floors', `Floors, paint and trim: fill and sand the joints, paint the ceilings and walls, lay the floors when the slab or the timber under them is dry enough for them${doors ? ', hang the interior doors with their casings' : ''}, then the window boards and linings and the skirting boards (golvsocklar). Paint, floors and skirting are your choice: they are not on the shopping list, their amount is in the budget.`);
  }
  b.step('final', 'Final inspection: walk round with the control plan (kontrollplan) and the inspector (kontrollansvarig), keep the photographs, the measured moisture and the certificates of the installers together. Where the municipality gave a start clearance (startbesked), ask for the final clearance (slutbesked): only with it may the building be used.');
}
