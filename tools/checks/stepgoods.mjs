// Every line of the shopping list belongs to a step that says what is done with it, and is on the site in or before the
// delivery stage of the first step that uses it (rules/deliveries.yaml, core/steporder.js).
import { cat, rules, project, run } from './shared.mjs';
import { STEP_ORDER } from '../../app/js/core/steporder.js';
import { deliveries } from '../../app/js/analysis/deliveries.js';

const templates = Object.entries(project).filter(([, f]) => typeof f === 'function' && !f.length && /** @type {any} */ (f)()?.building).map(([k, f]) => /** @type {[string, () => any]} */ ([k, f]));
const of = (make, change) => () => { const p = make(); change(p, p.building); return p; };
const wall = (B, id) => B.walls.find((w) => w.id === id);
/** The templates, and houses with what no template has. */
const houses = () => /** @type {[string, () => any][]} */ ([...templates,
  ['twoStorey on a crawl space', of(project.twoStorey, (p, B) => { B.foundation = { kind: 'crawl' }; })],
  ['stove, floor heating, metal roof', of(project.referenceHouse, (p, B) => { B.stove = { at: [0, 0] }; B.floorHeating = true; B.roof.covering = 'sheet_metal'; })],
  ['a terrace, ground source heat', of(project.referenceHouse, (p, B) => { wall(B, 'north').terrace = 3000; p.site.heating = 'ground_source_heat_pump'; })],
  ['stairs bought', of(project.twoStorey, (p, B) => { B.stairs = 'bought'; })], ['stairs sawn', of(project.twoStorey, (p, B) => { B.stairs = 'cut'; })],
  ['twoStorey, unheated', of(project.twoStorey, (p) => { p.heated = false; })], ['annex, unheated', of(project.annex, (p) => { p.heated = false; })],
]);

/** The delivery stage a step is built from; a step that is not named here goes with the one before it in the order of the work. */
const STARTS = { setting_out: 'foundation', cellar_noggins: 'frame', footing: 'foundation', crawl_noggins: 'frame', shed_pads: 'foundation', floor: 'frame', wind_bracing: 'roof', gutter: 'shell', loft: 'inside', finishing: 'finish' };
const stageOf = new Map(); let now = 'foundation'; for (const id of STEP_ORDER) stageOf.set(id, now = STARTS[id] ?? now);

const ROOF = ['lean_roof', 'weathertight'], INSIDE = ['insulation', 'ceiling', 'inside', 'service', 'interior_walls', 'ceiling_boards', 'finishing'], SLAB = ['edge', 'basement_floor', 'reinforcement'], FOOT = ['basement_footing', 'footing', 'excavation', 'around_edge', 'basement_outside'], FRAME = ['posts', 'beams', 'stud_ends', 'walls', 'floor_beam', 'upper_floor', 'joint_floor'];
const WOOL = /mineral wool|stone wool|sound insulation/;
/** What is done with a line: [ids, the steps that may use it, what one of them says (null: nails, glue and brackets go with what they fix)]. */
const USES = /** @type {[RegExp, string[], RegExp | null][]} */ ([
  [/^(screw\||bolt\|)/, [], null],
  [/^(anchor_nail|angle_bracket|joist_hanger|nail_plate|wire_nail|panel_nail|trim_nail|osb_nail|roofing_nails|staple|batten_screw|floor_screw|gypsum_screw|tile_screw|sheet_screw|top_screw|sauna_bench_screw|frame_screw|wood_glue|expansion_bolt|hammer_plug|bearing_plate|plywood|railing_bolt)/, [], null],
  // the ground
  [/^(crushed_stone|geotextile)/, [...FOOT, 'basement_floor'], /stone|geotextile/i], [/^(drain_pipe|drain_board|inspection_well)/, [...FOOT, 'basement_outside'], /drain/i],
  [/^(edge_element|radon_membrane|eps_)/, ['edge', 'crawl', 'basement_floor', 'footing'], /edge element|radon|EPS|moisture barrier/], [/^ground_insulation/, ['around_edge', 'footing', 'basement_outside'], /insulation/],
  [/^(rebar|reinforcement_mesh|mesh_spacer|starter_corner)/, ['piers', 'reinforcement', 'footing', 'basement_footing', 'basement_walls', 'basement_floor'], /ø|bars/], [/^concrete_c25/, ['pour', 'footing', 'crawl', 'basement_footing', 'basement_walls', 'basement_floor', 'piers', 'terrace'], /pour|cast|pads|concrete/i],
  [/^concrete_(pier|bag)/, ['shed_pads', 'piers', 'crawl', 'terrace'], /pier|pad/i], [/^(post_base|pier_bracket)/, ['piers', 'crawl', 'basement_house_floor', 'terrace', 'posts', 'floor_beam', 'ledger'], /post bases|pier brackets|columns|piers/i],
  [/^(lightweight_block|foundation_vent)/, ['footing', 'crawl', 'basement_house_floor'], /block wall|vents/i], [/^cast_in_collar/, ['edge', 'basement_floor'], /collar/],
  [/^(sewer_(50|75|110|branch|access)|water_service|floor_drain|frost_cable|own_sewage|well_|stormwater|ground_bend|soakaway|downpipe_ground)/, ['pipes_slab', 'pipes_crawl', 'basement_floor', 'pipes_inside', 'excavation', 'gutter'], /drain|sewage|water|pipe/i],
  [/^heating_(rir|main|pipe)/, ['slab_heating', 'heating_pipes', 'floor_heating'], /pipes/], [/^stove_air/, ['stove_air', 'stove'], /air duct|stove/i],
  // the frame
  [/^sill_seal/, ['crawl', 'basement_house_floor', 'walls', 'ledger'], /sill seal|syllisolering/i], [/^chemical_anchor/, ['crawl', 'basement_house_floor'], /anchor bolts/],
  [/^(osb|wind_barrier)/, ['crawl_floor', 'basement_house_floor', 'walls', 'inside'], /wind barrier/], [/^tension_strap/, ['walls', 'wind_bracing'], /hålband|steel strap/], [/^hold_down/, ['walls'], /förankringsbeslag/], [/^floor_strap/, ['joint_floor'], /hålband/], [/^floor_rod/, ['joint_floor'], /rod M12/], [/^connector_screw/, ['joint_floor'], /ankarskruv/], [/^wind_strap/, ['wind_bracing'], /strap/],
  [/^floor_chipboard/, ['crawl_floor', 'basement_house_floor', 'upper_floor', 'loft', 'roof'], /chipboard|floor boards/],
  // the roof
  [/^(roof_truss|gable_truss|hip_|jack_truss|girder_truss|valley_truss|attic_|gable_framing)/, ['roof', 'lean_roof'], /truss|hip rafter|vindsstol/i], [/^truss_anchor/, ['roof', 'lean_roof'], /anchor/],
  [/^(roof_boarding|verge_batten)/, ROOF, /råspont|boarding/i], [/^fascia/, ROOF, /fascia/i], [/^gutter_hook/, ['weathertight', 'gutter'], /gutter bracket|Gutter along/i], [/^eaves_flashing/, ROOF, /eaves flashing/], [/^drip_edge/, ROOF, /drip edge/], [/^roof_underlay/, ROOF, /underlay/],
  [/^counter_batten/, ROOF, /counter batten|battens and covering/], [/^tile_batten/, ROOF, /battens/i], [/^batten_28/, ['cladding', 'ceiling_battens'], /battens/i], [/^(concrete_tile|roof_sheet|shingles|roofing)/, ROOF, /concrete tiles|sheet metal|shingles|covering/], [/^(ridge_|mono_top)/, ROOF, /ridge|high edge/],
  [/^valley_flashing/, ROOF, /ränndalsplåt/], [/^verge_flashing/, ROOF, /vindskiveplåt/], [/^abutment/, ROOF, /vägganslutningsplåt/], [/^(eaves_vent)/, ['weathertight', 'close_eaves'], /eaves ventilation|insect mesh/], [/^gable_vent/, ['cladding', 'weathertight', 'lean_roof'], /gable|vent/],
  [/^(sewer_vent_hood|air_hood|cooker_roof_hood)/, ['weathertight'], /roof hoods/], [/^(roof_ladder|ladder_guard)/, ['weathertight'], /roof ladder/], [/^walkway/, ['weathertight'], /walkway/], [/^snow_guard/, ['weathertight'], /snow guard/], [/^solar/, ['weathertight'], /solar/],
  [/^chimney/, ['chimney', 'stove'], /chimney/], [/^wood_stove|^hearth/, ['stove'], /stove/], [/^roof_window/, ['weathertight', 'dormers', 'roof'], /roof window/i], [/^wind_deflector/, ['ceiling', 'insulation', 'inside'], /vindavledare|eaves/],
  // the shell
  [/^(gutter_(?!hook)|downpipe)/, ['gutter'], /gutter/i], [/^(window_(?!board)|door_(house|passive|unheated|outbuilding|fire)|patio_door|unit_packer|joint_|backing_strip|sill_flashing|head_flashing|door_sill)/, ['windows', 'openings'], /window|door/i],
  [/^garage_door/, ['garage_door'], /Garage door/], [/^(cladding|cover_batten|corner_board|casing_outside|facade_paint|trim_paint|falu_red)/, ['cladding', 'openings'], /boards|trims|paint/], [/^facade_flashing/, ['level_joint', 'cladding'], /flashing/], [/^(wall_ladder|ladder_cage)/, ['wall_ladder'], /wall ladder/],
  [/^(outdoor_|air_intake|canopy)/, ['pipes_inside', 'cladding', 'windows'], /pipes|ducts/i],
  // inside
  [/^(mineral_wool)/, [...INSIDE, 'fire', 'walls', 'crawl_floor', 'basement_house_floor'], WOOL], [/^vapour/, INSIDE, /vapour barrier/], [/^loose_fill/, ['ceiling_boards', 'inside'], /loose-fill/], [/^loft_ladder/, ['loft'], /loft ladder/],
  [/^(gypsum_13|resilient)/, ['interior_walls', 'ceiling_boards', 'finishing'], /plasterboard/i], [/^wet_room/, ['finishing'], /wet rooms/], [/^(lining_board|casing_inside|window_board)/, ['floors'], /window boards|casings/],
  [/^stud_45x45_shaft/, ['pipes_inside'], /pipe shafts/], [/^(pex|protective_pipe|water_|tap_box|pipe_tie)/, ['pipes_inside', 'pipes_crawl'], /tap water/], [/^(duct|air_valve|cooker|ftx|exhaust_fan|condensate|shaft_hatch)/, ['pipes_inside', 'heat_source'], /ducts|pipe shafts/],
  [/^(radiator_(\d|el|valves)|towel)/, ['floors'], /radiators/], [/^(heating_|radiator|room_thermostat|heat_plate|heat_source_direct)/, ['heating_pipes', 'floor_heating', 'slab_heating'], /radiator|Floor heating|floor heating/], [/^heat_(source|pump)/, ['heat_source'], /Heat source/], [/^(electrical|conduit)/, ['electrical'], /Electrical/], [/^noggin_45x95/, ['noggins', 'heating_pipes'], /Noggins|noggins/],
  [/^(membrane|tile_|floor_tiles|wall_tiles|fall_compound|levelling|linear_drain|shower|wc_)/, ['finishing'], /wet rooms/], [/^door_interior/, ['floors'], /interior doors/],
  [/^stair_straight/, ['stairs'], /bought/], [/^(railing|stair_handrail)/, ['railing'], /railing|handrail/i], [/^sauna/, ['sauna'], /sauna/i],
]);

const seen = [];
const each = (fn) => { if (!seen.length) for (const [name, make] of houses()) seen.push([name, run(make(), cat, rules)]); for (const [name, res] of seen) fn(name, res); };
/** What a line is used for, by its own id; nails and brackets by what they fix. */
const usesOf = (m, id) => {
  const row = USES.find(([re]) => re.test(id));
  // wool goes in from the inside, but that of the headers with the walls and that of a floor over a crawl space or a basement with its boards
  if (row?.[2] === WOOL) return [...(m.quantities.get(id)?.notes ?? [])].map((n) => [row[0], /header/.test(n) ? ['walls'] : /between the joists 45/.test(n) ? ['crawl_floor', 'basement_house_floor'] : [...INSIDE, 'fire'], WOOL]);
  return !row ? null : row[2] ? [row] : (m.fastens?.get(id) ?? []).flatMap((x) => usesOf(m, x) ?? []);
};

export const checks = [
  ['every line of the list belongs to a step, and the step says so', (fail) => {
    each((name, res) => {
      const m = res.model, text = (ids) => m.steps.filter((_, i) => ids.includes(m.stepIds[i])).join('\n');
      for (const l of res.shopping) {
        const row = USES.find(([re]) => re.test(l.id)); if (!row) { fail(`${name}: ${l.id} belongs to no step`); continue; }
        if (row[2] && !row[2].test(text(row[1]))) fail(`${name}: no step (${row[1].join(', ')}) says what is done with ${l.id}`);
      }
    });
  }],
  ['every line is on the site in or before the stage of the first step that uses it', (fail) => {
    const order = rules.deliveries.order;
    each((name, res) => {
      const m = res.model, first = (row) => m.stepIds.find((id, i) => row[1].includes(id) && row[2].test(m.steps[i]));
      for (const s of deliveries(res, rules.deliveries, cat).stages) for (const l of s.goods) {
        for (const row of usesOf(m, l.id) ?? []) { const id = first(row); if (id && order.indexOf(s.id) > order.indexOf(stageOf.get(id))) fail(`${name}: ${l.id} comes with "${s.id}", the step "${id}" (${stageOf.get(id)}) needs it`); }
      }
    });
  }],
  ['every id of the catalogue has its place in the steps', (fail) => {
    const M = cat.materials, F = cat.fasteners, none = [M.materials, M.units, F.items, F.units].flatMap((x) => Object.keys(x ?? {})).filter((id) => !USES.some(([re]) => re.test(id)));
    if (none.length) fail(none.join(' '));
  }],
];
