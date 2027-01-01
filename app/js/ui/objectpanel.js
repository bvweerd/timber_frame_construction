// The panel of one selected object (wall, door or window, room, dormer, stairs opening): its fields as an HTML string
// and what an edit of a field does to the project. A place is a distance to the ends of the wall, both ends shown
// (core/objects.js). Pure, so it runs in Node (npm run check); panel.js wires it to the page.
import { hasBath, hasKitchen } from '../core/furnish.js';
import { hasShower } from '../core/finishes.js';
import { gableAllowed, find, nameOf, placeOf, gaps, setGap, clearances, setClearance, endNames, roomArea, setHatch, setPoint, setStove, planCorner } from '../core/objects.js';
import { setWallLength, deleteIds, duplicateOpening, moveStairs, addOpening } from '../core/planedit.js';
import { esc } from '../output/svgkit.js';
import { t } from './i18n.js';
import { number, text, select, check, cards, more } from './fields.js';

/**
 * What an object panel needs besides the project. layout: the generated layout (automatic sizes), or null.
 * @typedef {{ project: import('../types').Project, rules: any, headerChoices: string[], open: Set<string>, layout: any }} PanelContext
 */

const button = (act, label, cls = '') => `<button type="button" data-act="${act}" class="${cls}">${esc(label)}</button>`;
const ROOM_TYPES = [['', 'not set'], ['living', 'Living room'], ['kitchen', 'Kitchen'], ['bedroom', 'Bedroom'], ['bathroom', 'Bathroom'], ['bathroom_laundry', 'Bathroom and laundry'], ['wc', 'Toilet'], ['laundry', 'Laundry'], ['hall', 'Hall'], ['entrance', 'Entrance'], ['office', 'Office'], ['storage', 'Storage'], ['technical', 'Technical room'], ['meter', 'Meter cupboard (meterkast)'], ['sauna', 'Sauna (bastu)'], ['garage', 'Garage']];

/** The panel of the selection, or null when the object is gone. @param {PanelContext} c @param {any} sel */
export function objectHtml(c, sel) {
  const f = find(c.project, sel);
  if (!f) return null;
  const body = { opening: openingFields, wall: wallFields, room: roomFields, dormer: dormerFields, stairs: stairsFields, hatch: hatchFields, stove: stoveFields, service: serviceFields }[f.kind](c, f);
  const place = placeOf(f, t, 1 + (c.project.building.storeys?.length ?? 0));
  return `<div class="object" data-object="${f.kind}:${esc(f.id)}"><button type="button" class="back" data-act="close">← ${t('All settings')}</button>
    <h2 tabindex="-1">${esc(nameOf(f, t))}</h2><p class="place">${esc(place)}</p>${body}</div>`;
}

/** Distances to both ends of the wall. */
function gapFields(c, f) {
  const g = gaps(c.project, c.rules, f);
  if (!g) return '';
  const names = endNames(g.wall);
  return `<div class="pair">${number(t(names[0]), g.left, { step: 10, min: 0, 'data-f': 'left' }, g.wall.exterior ? { help: t('Seen from outside, along the framing of the wall.') } : {})}
    ${number(t(names[1]), g.right, { step: 10, min: 0, 'data-f': 'right' })}</div>
    <div class="actions">${button('centre', t('Centre on the wall'))}</div>`;
}

const wallChoice = (f, list) => list.map((w) => [w.id, `${nameOf({ kind: 'wall', id: w.id, obj: w, view: f.view }, t)} · ${w.id}`]);

const wallOf = (f, o) => f.view.walls.find((w) => w.id === o.wall);

function openingFields(c, f) {
  const o = f.obj, done = Object.values(c.layout?.openings ?? {}).flat().find((x) => x.id === o.id), door = o.kind === 'door';
  const auto = (v) => (v == null ? t('auto') : `${t('auto')}: ${Math.round(v)}`);
  const header = (k) => (k === 'glulam' ? 'limträ' : k === 'packed' ? t('planks together (no sandwich)') : k === 'auto' || k === 'solid' ? k : `${k.startsWith('45x') ? '2 × ' : 'limträ '}${k.replace('x', '×')}`);
  const gable = !door && (o.gable || gableAllowed(c.project, f)), attic = !f.storey;
  return `${number(t('Width'), o.width, { min: 400, max: 5000, step: 50, 'data-f': 'width' })}
    ${number(t('Height'), o.height, { min: 300, max: 2700, step: 50, 'data-f': 'height', 'data-empty': true, placeholder: auto(done ? done.z1 - done.z0 : o.gable && attic ? c.rules.framing.house_roof.gable_window.height_mm : null) }, { help: t('Leave empty for the automatic value.') })}
    ${door ? '' : number(t(o.gable && attic ? 'Sill above the attic floor' : 'Sill above the floor'), o.sill, { min: 0, max: 2400, step: 50, 'data-f': 'sill', 'data-empty': true, placeholder: auto(o.gable ? (attic ? c.rules.framing.house_roof.gable_window.sill_mm : 0) : done?.z0) }, { help: t('Leave empty for the automatic value.') })}
    ${gapFields(c, f)}
    ${door ? select(t('Hinges'), [['left', 'left'], ['right', 'right']], o.hinge ?? 'left', { 'data-f': 'hinge' }, { help: t('The side the door hangs on, in the direction of the wall.') }) : ''}
    ${door && o.product !== 'passage' ? select(t('Opens to'), [['usual', 'the usual side'], ['other', 'the other side']], o.opens ?? 'usual', { 'data-f': 'opens' }, { help: t('the usual side: an exterior door outwards, an interior door to the side the plan draws; the other side turns the leaf over') }) : ''}
    ${door && wallOf(f, o)?.exterior === false ? check(t('Open passage, no door'), o.product === 'passage', { 'data-f': 'passage' }, { help: t('a beam instead of a wall: in a load-bearing wall the header over a wide passage is the glulam beam that carries the floor, sized by calculation up to about 3.6 m; its studs stand on their own pads') }) : ''}
    ${door && !f.storey && c.project.kind === 'house' && o.product !== 'garage_door' && wallOf(f, o)?.exterior ? check(t('Canopy over the door (skärmtak)'), o.canopy, { 'data-f': 'canopy' }, { help: t('a bought canopy, held against the snow that drifts and slides from the roof') }) : ''}
    ${windowFields(c, f, o)}
    ${more('opening-more', `${select(t('Kind'), [['door', 'door'], ['window', 'window']], o.kind, { 'data-f': 'kind' })}
      ${select(t('Wall'), wallChoice(f, f.view.walls), o.wall, { 'data-f': 'wall' }, { cls: 'wide' })}
      ${select(t('Header'), c.headerChoices.map((k) => [k, header(k)]), o.header ?? 'auto', { 'data-f': 'header' }, { help: t('auto: the smallest section that passes the calculation, solid timber before glulam') })}
      ${done?.header?.section ? `<p class="small">${t('Chosen by the calculation')}: ${esc(`${done.header.plies ?? 1} × ${done.header.section.replace('x', ' × ')}`)}${done.header.sandwich ? ` – ${t('sandwich with mineral wool between')}` : ''}</p>` : ''}
      ${c.project.kind === 'house' && c.project.site?.neighbour?.distance < 8000 && c.project.site.neighbour.side ? check(t('Fire-rated (EI 30), not to be opened'), o.fireRated, { 'data-f': 'fireRated' }, { help: t('for a window or door in a wall nearer than 8 m to another building; priced as a fire-rated unit from the from-prices of one shop') }) : ''}
      ${gable ? check(t(attic ? 'In the gable, in the attic' : 'In the gable, above the knee walls'), o.gable, { 'data-f': 'gable' }, { help: t(attic ? 'a window of the attic above the ceiling joists, framed with the gable; the sill counts from the attic floor' : 'a window of the upper storey in the gable, above the knee walls; framed with the roof') }) : ''}`, c.open)}
    <div class="actions">${button('duplicate', t('Duplicate'))}${button('delete', t('Delete'), 'danger')}</div>`;
}

/** How a window opens, and an external screen in front of a window or a glazed door: bought units of a house. */
function windowFields(c, f, o) {
  if (c.project.kind !== 'house' || (o.gable && !f.storey) || !wallOf(f, o)?.exterior) return '';
  const door = o.kind === 'door', tilt = o.opens === 'tilt_turn', glazed = !door || (o.width >= c.rules.framing.house.windows.glazed_door_min_mm && o.product !== 'garage_door');
  return `${door || o.fireRated ? '' : select(t('Opens as'), [['', 'side-hung, outwards'], ['tilt_turn', 'tilt and turn, inwards (kipp-dreh)']], tilt ? 'tilt_turn' : '', { 'data-f': 'opens' }, { help: t('tilt and turn: tips inwards at the top to air, or turns inwards to clean and to climb out; bought as a window with U 0.8') })}
    ${tilt && !door && !o.fireRated ? select(t('Hinges'), [['left', 'left'], ['right', 'right']], o.hinge ?? 'left', { 'data-f': 'hinge' }, { help: t('The side the sash turns on, seen from outside.') }) : ''}
    ${glazed && !o.gable && c.project.heated !== false ? check(t('External screen (zipscreen)'), o.screen, { 'data-f': 'screen' }, { help: t('a cloth in side guides with a motor, outside in front of the glass; it keeps most of the summer sun out and is counted in the check on summer heat') }) : ''}`;
}

function wallFields(c, f) {
  const w = f.obj, L = Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])), now = c.layout?.loadBearing?.[w.id];
  const auto = now == null ? t('auto') : `${t('auto')} (${now ? t('yes') : t('no')})`;
  const side = (x) => t(x.axis ? (x.dir < 0 ? 'Free width in front of the wall' : 'Free width behind the wall') : x.dir < 0 ? 'Free width left of the wall' : 'Free width right of the wall');
  const clear = clearances(c.project, c.rules, f), inWall = f.view.openings.filter((o) => o.wall === w.id);
  const list = inWall.map((o) => `<li><button type="button" data-pick="opening:${esc(o.id)}"><span>${esc(nameOf({ kind: 'opening', id: o.id, obj: o, view: f.view }, t))}</span><span class="place">${esc(o.id)} · ${o.width} × ${o.height ?? t('auto')}</span></button></li>`).join('');
  return `${f.view.fixed ? `<p class="small">${t('The size of the shed is in the settings of the whole building.')}</p>` : number(t('Length'), L, { min: 300, max: 30000, step: 10, 'data-f': 'length' }, { help: w.exterior ? t('Outside of the framing. The walls that join it move along.') : t('Between the lines of the walls it ends on. The walls that join it move along.') })}
    ${clear.length ? `<div class="pair">${clear.map((x) => number(side(x), x.mm, { min: 0, step: 10, 'data-f': `clear-${x.key}` }, { help: t('From the face of this wall to the face of the nearest wall opposite; changing it moves this wall.') })).join('')}</div>` : ''}
    ${w.exterior || w.existing || f.storey || !(c.project.building.storeys?.length || c.project.building.roof?.structure === 'rafter_tie' || w.beam) ? '' : select(t('Beam instead of a wall'), [['', 'no, a wall'], ['under', 'under the joists'], ['hidden', 'hidden in the floor']], w.beam === 'hidden' ? 'hidden' : w.beam ? 'under' : '', { 'data-f': 'beam' }, { help: t('A glulam beam (limträ) under the joists on posts, open underneath, sized by calculation. Walls on its line keep standing; the beam ends beside them. Hidden in the floor the joists hang against it in joist hangers.') })}
    ${w.beam && !w.exterior ? number(t('Posts between the ends'), w.beamPosts, { min: 0, max: c.rules.structure.floor_beam.max_posts, step: 1, 'data-f': 'beamPosts', 'data-empty': true, placeholder: t('auto') }, { unit: '', help: t('Leave empty for the automatic value.') }) : ''}
    ${w.exterior || w.beam ? '' : select(t('Load-bearing'), [['', auto], ['yes', 'yes'], ['no', 'no']], w.loadBearing === true ? 'yes' : w.loadBearing === false ? 'no' : '', { 'data-f': 'loadBearing' }, { help: t('auto: the generators decide (a wall that carries the floor or a post becomes load-bearing); your choice is kept') })}
    ${w.exterior && !w.existing && c.rules.buildUps[c.project.building.buildUps?.exterior]?.heated ? select(t('Bracing of this wall'), [['', `${t('as the house')} (${t({ osb: 'OSB', none: 'wind barrier' }[c.project.building.sheathing] ?? 'automatic')})`], ['osb', 'wind barrier and OSB on the studs'], ['none', 'wind barrier']], w.sheathing ?? '', { 'data-f': 'sheathing' }, { help: t('OSB 11 mm on the inside of the load-bearing studs of this wall alone, for instance where big windows leave little closed wall; the inner layers of the wall lie 11 mm deeper') }) : ''}
    ${w.exterior || w.existing || w.beam || c.project.kind !== 'house' ? '' : select(t('Bracing of this wall'), [['', 'plasterboard only'], ['osb', 'OSB on one side, under the plasterboard']], w.sheathing === 'osb' ? 'osb' : '', { 'data-f': 'sheathing' }, { help: t('OSB 11 mm on one side of the studs braces the house against the wind along this wall and holds heavy shelves and kitchen cupboards; the wall gets 11 mm thicker') })}
    ${w.exterior && !w.existing && !f.storey && c.project.kind === 'house' ? number(t('Terrace in front of it (altan), depth'), w.terrace, { min: 1000, max: 6000, step: 100, 'data-f': 'terrace', 'data-empty': true, placeholder: t('none') }, { help: t('decking on treated joists and concrete piers, free of the facade; empty: no terrace') })
      + (w.terrace ? `<div class="pair">${number(t('Terrace from'), w.terraceFrom, { min: 0, max: L, step: 100, 'data-f': 'terraceFrom', 'data-empty': true, placeholder: '0' })}${number(t('Terrace to'), w.terraceTo, { min: 0, max: L, step: 100, 'data-f': 'terraceTo', 'data-empty': true, placeholder: String(L) })}</div>` : '') : ''}
    <h3>${t('Doors and windows')}</h3><ul class="objects">${list || `<li class="small">${t('None in this wall.')}</li>`}</ul>
    <div class="actions">${w.beam ? '' : button('add-window', t('+ window')) + button('add-door', t('+ door'))}${gableAllowed(c.project, f) ? button('add-gable', t('+ window in the gable')) : ''}</div>
    ${f.view.fixed ? '' : `<div class="actions">${button('delete', t('Delete wall with its openings'), 'danger')}</div>`}`;
}

/** The storey of a room: is its floor heated, and its other rooms. */
const storeyOf = (c, f) => { const B = c.project.building, U = (B.storeys ?? []).find((s) => (s.rooms ?? []).includes(f.obj)); return { on: U ? B.floorHeating?.upper : B.floorHeating?.ground, rooms: U ? U.rooms : B.rooms ?? [] }; };
const heated = (c, f) => !!storeyOf(c, f).on && f.obj.type !== 'garage';
const others = (c, f) => storeyOf(c, f).rooms.filter((r) => r !== f.obj && r.poly && r.type !== 'garage' && r.thermostat !== f.obj.id).map((r) => [r.id, r.name ?? r.id]);

function roomFields(c, f) {
  return `${text(t('Name'), f.obj.name, { 'data-f': 'name' })}
    ${select(t('Use'), ROOM_TYPES, f.obj.type ?? '', { 'data-f': 'type' }, { help: t('The use decides the checks (size, daylight, door width) and the furniture in the plan.') })}
    ${hasKitchen(f.obj) ? select(t('Kitchen against'), [['', 'auto'], ['front', 'front wall'], ['back', 'back wall'], ['left', 'left wall'], ['right', 'right wall']], f.obj.kitchen ?? '', { 'data-f': 'kitchen' }, { help: t('the wall in the plan the kitchen units stand against; the permit plan draws them there and a floor heating keeps its pipes out from under them') }) : ''}
    ${hasKitchen(f.obj) ? check(t('Wall cupboards (överskåp)'), f.obj.wallCupboards, { 'data-f': 'wallCupboards' }, { help: t('cupboards over the worktop, beside the windows and the cooker hood; the wall gets noggins behind the boards to carry them') }) : ''}
    ${/^(bathroom|wc)/.test(f.obj.type ?? '') ? select(t('Toilet'), [['', 'on the floor'], ['wall', 'wall-hung, on a frame']], f.obj.wc ?? '', { 'data-f': 'wc' }, { help: t('wall-hung: a steel frame with the cistern in a box 150 mm deep in front of the wall') }) : ''}
    ${hasBath(f.obj) ? select(t('Shower or bathtub'), [['', 'shower'], ['tub', 'bathtub'], ['both', 'shower and bathtub']], f.obj.bath ?? '', { 'data-f': 'bath' }, { help: t('drawn in the permit plan; a floor heating keeps its pipes out from under a bathtub') }) : ''}
    ${saunaFields(c, f.obj)}
    ${finishFields(f.obj)}
    ${heated(c, f) ? select(t('Thermostat of the floor heating'), [['', 'its own'], ...others(c, f)], f.obj.thermostat ?? '', { 'data-f': 'thermostat' }, { help: t('rooms on one thermostat get warm and cool together; fewer thermostats, less control') }) : ''}
    ${valveFields(c, f)}
    <p class="small">${t('Area between the wall lines')}: ${roomArea(f.obj).toFixed(1)} m²</p>
    <div class="actions">${button('delete', t('Delete'), 'danger')}</div>`;
}

/** The choices of a sauna (core/saunaplan.js; rules/framing.yaml house.sauna). */
function saunaFields(c, r) {
  if (r.type !== 'sauna') return '';
  const s = r.sauna ?? {}, R = c.rules.framing.house.sauna, now = c.layout?.saunas?.find((x) => x.id === r.id), walls = [['', 'auto'], ['front', 'front wall'], ['back', 'back wall'], ['left', 'left wall'], ['right', 'right wall']], auto = (v) => (v == null ? t('auto') : `${t('auto')}: ${v}`);
  return `${number(t('Height inside the sauna'), s.height, { min: R.height_range_mm[0], max: 2400, step: 50, 'data-f': 'sauna.height', 'data-empty': true, placeholder: auto(now?.height ?? R.height_mm) }, { help: t('Under the panel of its own insulated ceiling: 1900 to 2200 mm. A higher sauna warms up slowly below.') })}
    ${select(t('Heater (bastuaggregat)'), [['', auto(now?.heater && !s.heater ? `${now.heater.kw} kW` : null)], ...R.heaters.map((x) => [String(x.kw), `${x.kw} kW (${x.m3[0]}–${x.m3[1]} m³)`])], String(s.heater ?? ''), { 'data-f': 'sauna.heater' }, { help: t('auto: by the volume, with the glass and stone that has no insulation behind it') })}
    ${number(t('Glass, tile or stone without insulation'), s.hard, { min: 0, max: 30, step: 0.5, 'data-f': 'sauna.hard', 'data-empty': true, placeholder: '0' }, { unit: 'm²', help: t('a glass front, a wall of stone behind the heater; each m² counts as 1.2 m³ more for the heater. The door and the windows are counted by themselves.') })}
    ${select(t('Sauna door'), [['', 'glass'], ['wood', 'wood, insulated']], s.door ?? '', { 'data-f': 'sauna.door' })}
    ${select(t('Benches against'), walls, s.benchWall ?? '', { 'data-f': 'sauna.benchWall' })}
    ${select(t('Heater against'), walls, s.heaterWall ?? '', { 'data-f': 'sauna.heaterWall' })}
    ${select(t('Air gap behind the lining'), [['', 'air gap, ventilated'], ['none', 'none']], s.gap ?? '', { 'data-f': 'sauna.gap' }, { help: t('the sauna stands free of the walls, so moisture behind it can dry; needed against an outer wall, which has a vapour barrier of its own') })}
    ${select(t('Sauna foil (bastufolie)'), [['', 'on the warm side'], ['none', 'none']], s.foil ?? '', { 'data-f': 'sauna.foil' }, { help: t('Makers differ: Harvia asks for aluminium foil with taped laps, Tylö builds without foil and lets the air gap dry the wall.') })}`;
}

/** The floor and wall finish of a room and its shower (core/finishes.js; rules/services.yaml wet_rooms). */
function finishFields(r) {
  if (r.type === 'garage') return '';
  const wet = /^(bathroom|wc|laundry|technical)/.test(r.type ?? ''), s = r.shower ?? {}, fin = r.finish ?? {};
  return `${select(t('Floor finish'), [['', 'as proposed for this use'], ['tiles', 'tiles (klinker)'], ['entry', 'tiles in front of the exterior door'], ['vinyl', 'wet room vinyl (våtrumsmatta)'], ['other', 'other (in the budget)']], fin.floor ?? '', { 'data-f': 'finish.floor' }, { help: t('Tiles are proposed in wet rooms and the entrance, a tiled zone in a hall with the front door; they are counted with adhesive and grout (on a timber floor with levelling compound). Wet room vinyl is membrane and finish in one. Other floors are a post of the budget.') })}
    ${wet ? select(t('Wall finish'), [['', 'as proposed for this use'], ['tiles', 'tiles (kakel)'], ['shower', 'tiles in the shower only'], ['vinyl', 'wet room vinyl (väggmatta)'], ['paint', 'painted']], fin.wall ?? '', { 'data-f': 'finish.wall' }, { help: t('A bathroom gets a membrane on every wall (GVK Säkra Våtrum 2026) and a wet room board instead of the plasterboard; tiles are counted where chosen. Wet room vinyl on the walls is the membrane itself, on the plasterboard.') }) : ''}
    ${hasShower(r) ? `${select(t('Shower head'), [['', 'hand shower'], ['rain', 'rain shower (takdusch)']], s.head ?? '', { 'data-f': 'shower.head' }, { help: t('A rain shower hangs on a pipe over your head, with a hand shower beside it: it asks for noggins in the wall, about 2.2 m of height and more hot water.') })}
    ${select(t('Shower drain'), [['', 'round floor drain'], ['linear', 'linear drain (duschränna)']], s.drain === 'linear' ? 'linear' : '', { 'data-f': 'shower.drain' }, { help: t('A linear drain lets the floor fall one way; on a timber floor it has to lie between two joists.') })}
    ${select(t('Shower against'), [['', 'auto'], ['front', 'front wall'], ['back', 'back wall'], ['left', 'left wall'], ['right', 'right wall']], s.wall ?? '', { 'data-f': 'shower.wall' }, { help: t('the wall in the plan the shower stands against; the furnishing finds its place along it, the drain and the falls follow') })}
    ${select(t('Shower screen'), [['', 'none'], ['fixed', 'fixed screen (duschvägg)'], ['door', 'swinging door (duschdörr)']], s.screen ?? '', { 'data-f': 'shower.screen' }, { help: t('A fixed screen takes the shower out of the free floor of an accessible bathroom; a door that folds against the wall keeps it.') })}
    ${check(t('Drain water heat recovery (duschvärmeväxlare)'), s.recovery === true, { 'data-f': 'shower.recovery' }, { help: t('Warms the cold water to the shower with the water that runs off: horizontal under a shower on the ground storey, vertical in the drain under a shower upstairs. Counted in the energy number.') })}` : ''}`;
}

function dormerFields(c, f) {
  const d = f.obj, D = c.rules.framing.house_roof.dormer, B = c.project.building, x = (B.roof.ridge ?? 'x') === 'x';
  const eaves = f.view.walls.filter((w) => w.exterior && (x ? w.a[1] === w.b[1] : w.a[0] === w.b[0]));
  if (d.type === 'roofWindow') {
    const RW = c.rules.framing.house_roof.roof_window;
    return `${select(t('Size'), Object.entries(RW.sizes).map(([k, [w, l]]) => [k, `${k} (${w / 10} × ${l / 10} cm)`]), d.size ?? RW.default_size, { 'data-f': 'size' }, { help: t('the maker\'s size: 55 cm wide, so it fits a bay of its own between two rafters') })}
    ${gapFields(c, f)}
    ${number(t('Lower edge above the floor'), d.sill ?? '', { min: 0, max: 2000, step: 50, 'data-f': 'sill', 'data-empty': '', placeholder: t('auto') }, { help: t('empty: just above the knee wall') })}
    ${select(t('Wall'), wallChoice(f, eaves), d.wall, { 'data-f': 'wall' }, { cls: 'wide' })}
    <div class="actions">${button('delete', t('Delete'), 'danger')}</div>`;
  }
  return `${number(t('Width'), d.width ?? D.width_mm, { min: 1200, max: 6000, step: 100, 'data-f': 'width' }, { help: t('centre to centre of the cheeks') })}
    ${gapFields(c, f)}
    ${number(t('Window width'), d.window?.width ?? 1200, { min: 400, max: 3000, step: 100, 'data-f': 'window.width' })}
    ${number(t('Window height'), d.window?.height ?? 1100, { min: 400, max: 2000, step: 100, 'data-f': 'window.height' })}
    ${more('dormer-more', `${number(t('Set back from the facade'), d.setback ?? 0, { min: 0, max: 3000, step: 50, 'data-f': 'setback' }, { help: t('0: the front wall in the facade; set back, the roof runs on in front of it (at least 400)') })}
      ${number(t('Sill above the floor'), d.window?.sill ?? 800, { min: 0, max: 1500, step: 50, 'data-f': 'window.sill' })}
      ${select(t('Dormer roof'), [['shed', t('shed roof (pulpettak), sheet metal')], ['gable', t('gable roof (sadelkupa) with valleys, the covering of the roof')]], d.roof === 'gable' ? 'gable' : 'shed', { 'data-f': 'roof' }, { cls: 'wide' })}
      ${d.roof === 'gable'
    ? number(t('Roof pitch (°)'), d.pitch ?? D.gable_pitch, { min: c.rules.framing.house_roof.coverings[c.project.building.roof.covering]?.min_pitch ?? 14, max: 45, step: 1, 'data-f': 'pitch' }, { unit: '' })
    : number(t('Roof pitch (°)'), d.pitch ?? D.pitch, { min: c.rules.framing.house_roof.coverings[D.covering].min_pitch, max: 25, step: 1, 'data-f': 'pitch' }, { unit: '' })}
      ${select(t('Wall'), wallChoice(f, eaves), d.wall, { 'data-f': 'wall' }, { cls: 'wide' })}`, c.open)}
    <div class="actions">${button('delete', t('Delete'), 'danger')}</div>`;
}

/** The railings of the house: their height and the infill. */
function railingFields(c) {
  const P = c.rules.framing.railing, o = c.project.building.railing ?? {};
  return `<div class="pair">${select(t('Height of the railings'), P.heights_mm.map((x) => [String(x), `${x} mm`]), String(o.height ?? P.height_mm), { 'data-path': 'building.railing.height' }, { help: t('the rules name no height: it follows from the use and the height of the fall; 900 is practice in a dwelling, higher where one can fall far') })}
    ${select(t('Infill of the railings'), [['bought', 'bought per metre'], ['built', 'built on site: balusters 45 × 45']], o.infill ?? 'bought', { 'data-path': 'building.railing.infill' }, { help: t('openings of at most 100 mm and nothing to climb on; the posts are bolted to the joists in both cases') })}</div>`;
}

/** The stairs opening of the upper storey and the stair in it. */
function stairsFields(c, f) {
  const st = f.obj, B = c.project.building, kind = B.stairs ?? c.rules.framing.house.storey.stairs.kind, along = Math.abs(st.x1 - st.x0) >= Math.abs(st.y1 - st.y0);
  const top = kind === 'bought' ? '' : select(t('Stair arrives at'), [['auto', 'auto'], ...(along ? [['x0', 'left end'], ['x1', 'right end']] : [['y0', 'front end'], ['y1', 'back end']])], st.top ?? 'auto', { 'data-path': 'building.storeys.0.stairs.top' }, { help: t('the end of the stairs opening where the stair arrives upstairs; the flight runs down from there along the opening') });
  const shape = kind === 'bought' ? '' : cards(t('Stair shape'), [['straight', 'straight', 'straight'], ['quarter', 'quarter landing (kvartsvilplan)', 'quarter'], ['winder', 'winding treads (vridna steg)', 'winder'], ['half', 'half landing (halvsvarvsvilplan)', 'halfLanding'], ['halfwinder', 'winding treads in a half turn', 'halfWinder']], st.shape ?? 'straight', { 'data-path': 'building.storeys.0.stairs.shape' }, { help: t('straight: one flight along the opening; quarter landing: a square landing (vilplan) low down and a short flight turning 90°, for a hall too short for a straight stair; winding treads: two or three treads in the turn instead of the landing, the shortest stair; half landing: two flights side by side, turning 180° on a landing across both – in an opening wide enough for both flights (2 × 900 + 100) both lie in it, else the lower flight runs under the floor; winding treads in a half turn: the same with winding treads in both corners instead of the landing') });
  const turn = kind === 'bought' || !['quarter', 'winder', 'half', 'halfwinder'].includes(st.shape) ? '' : select(t('Turn'), [['auto', 'auto'], ['left', 'left'], ['right', 'right']], st.turn ?? 'auto', { 'data-path': 'building.storeys.0.stairs.turn' }, { help: t('auto: the turn with room in front of the bottom step and headroom over the landing') })
    + select(t(['winder', 'halfwinder'].includes(st.shape) ? 'Risers below the turn' : 'Risers below the landing'), [['auto', 'auto'], ...[1, 2, 3, 4, 5, 6].map((k) => [String(k), String(k)])], st.landing ?? 'auto', { 'data-path': 'building.storeys.0.stairs.landing' }, { help: t('the number of risers below the landing; auto: the highest landing with headroom and room in front of the bottom step') });
  return `<div class="pair">${number(t('Size left – right'), st.x1 - st.x0, { min: 300, max: 8000, step: 10, 'data-f': 'sizeX' })}${number(t('Size front – back'), st.y1 - st.y0, { min: 300, max: 8000, step: 10, 'data-f': 'sizeY' })}</div>
    ${shape}${top}${turn}${railingFields(c)}
    ${select(t('Stairs'), [['site', 'built on site, housed treads (limträ)'], ['cut', 'built on site, cut stringers (konstruktionsvirke)'], ['bought', 'bought, ready to fit']], kind, { 'data-path': 'building.stairs' }, { cls: 'wide', help: t('built on site: two stringers with treads of limfog, rise and going from the storey height; limträ stringers with the treads housed in routed grooves, as a joiner does it, or cut stringers of konstruktionsvirke 45 × 220 on stud walls; bought: a ready-made stair as an item') })}
    ${kind === 'bought' ? '' : select(t('Risers'), [['', 'open, with child-safety strips'], ['closed', 'closed: a riser (sättsteg) under every tread']], B.stairRisers ?? '', { 'data-path': 'building.stairRisers' }, { cls: 'wide', help: t('a closed stair keeps dust and dropped things out of the space under it, for instance over a cupboard; an open one lets light through') })}
    <div class="actions">${button('delete', t('Delete'), 'danger')}</div>`;
}

/** The middle of the loft hatch as it is generated (in a bay between the joists), else where the project puts it. */
function hatchAt(c, f) {
  const q = c.layout?.loftHatch?.hatch, own = f.obj.loft?.hatch;
  return q ? [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2] : Array.isArray(own) ? own.map(Number) : null;
}

/** The loft hatch: its place from the facades, or found by the app; the floor in front of the ladder. */
function hatchFields(c, f) {
  const at = hatchAt(c, f), o = planCorner(f.view), own = Array.isArray(f.obj.loft?.hatch), free = c.layout?.loftHatch?.free, need = c.rules.framing.house_roof.loft.hatch.free_at_foot_mm;
  const place = at ? `<div class="pair">${number(t('Middle from the left facade'), Math.round(at[0] - o[0]), { min: 0, max: 40000, step: 50, 'data-f': 'hatchX' })}${number(t('Middle from the front facade'), Math.round(at[1] - o[1]), { min: 0, max: 40000, step: 50, 'data-f': 'hatchY' })}</div>` : '';
  return `${place}
    <p class="small">${t(own ? 'Placed by you.' : 'Placed by the app: in a hall or landing, with floor in front of the ladder.')} ${t('The hatch lies between two joists or trusses, so the ladder always runs across the ridge: a joist that ties the roof together is never cut for it.')}</p>
    ${Number.isFinite(free) ? `<p class="small">${t('Free floor in front of the ladder')}: ${free > 9000 ? '> 9000' : Math.round(free)} mm (${t('at least {n} mm needed', { n: need })})</p>` : ''}
    ${f.obj.loft?.kind === 'warm' ? '' : select(t('Floor in the loft'), [['east', 'beside the hatch'], ['west', 'beside the hatch, on the other side'], ['all', 'the whole attic, round the hatch']], f.obj.loft?.side ?? 'east', { 'data-f': 'loftSide' }, { cls: 'wide', help: t('the whole attic: the trusses or ceiling joists under all of it are designed for the storage load; joists that span too far then need a load-bearing wall under them') })}
    ${check(t('Railing beside the hatch'), f.obj.loft?.railing !== false, { 'data-f': 'hatchRail' }, { help: t('in the loft, at the edges where the floor touches the hatch; open where one steps off the ladder') })}
    ${f.obj.loft?.railing !== false ? railingFields(c) : ''}
    ${own ? `<div class="actions">${button('hatch-auto', t('Let the app find a place'))}</div>` : ''}`;
}

/** A point of the services as generated or as the user placed it. */
const pointOf = (c, f) => c.layout?.services?.points.find((x) => x.id === f.id) ?? null;
export const ABOUT = {
  stack: 'Ø110, straight up through the roof in a pipe shaft: it takes the water of the upper storey and lets air into the sewage pipe, so the water locks are not sucked empty.',
  hood: 'The used air goes out here. At least 3 m from the outdoor air intake (practice).', unit: 'The ducts start on top of it; a floor drain for the condensate, a socket and room to change the filters.',
  manifold: 'In a watertight cabinet with a drain, in a room with a floor drain: from here every tap has its own pipe.', intake: 'On the shady side, away from the exhaust hood, the sewage vent, the chimney and parked cars. It stays on the nearest outer wall.',
  riser: 'From the unit up to the attic or the upper storey, in a pipe shaft where it passes a room.', supply: 'Fresh air for a bedroom or living room: away from the door, so the air crosses the room, and not over the bed.',
  exhaust: 'Takes the air out of a kitchen, bathroom, WC or laundry: near the shower or the hob, away from the door.', vent: 'High in the outer wall, above a radiator or window. It stays on the nearest outer wall.', drain: 'The place where the pipe comes up through the floor: from the drawing of the WC, the cabinet or the machine.',
  cooker: 'Over the middle of the hob, at least 500 mm above an electric hob and 650 mm above gas (the sheet of the hood decides). Under Energy you choose: a duct of its own through the roof, the ventilation unit, or a carbon filter.',
  radiator: 'Under a window it stops the cold air that falls off the glass. It stays on the nearest wall of the room; its length follows the heat need on the coldest day.', towel: 'Near the shower and at least 600 mm outside it, on a wall with a noggin behind it. It stays on the nearest wall of the bathroom.',
  heater: 'The heat pump, the boiler or the district heating unit: from here the heating pipes go to the manifolds.', heatmanifold: 'In a watertight cabinet beside the heat source: from here every radiator has its own two pipes.' };

/** A point of the water, sewage or ventilation: its place, the flow of a valve. */
function serviceFields(c, f) {
  const p = pointOf(c, f), o = planCorner(f.view), set = f.obj.services?.points?.[f.id] ?? {}, kind = f.id.split(':')[0], valve = kind === 'supply' || kind === 'exhaust';
  return `${p ? `<div class="pair">${number(t('Middle from the left facade'), Math.round(p.at[0] - o[0]), { min: 0, max: 40000, step: 10, 'data-f': 'pointX' })}${number(t('Middle from the front facade'), Math.round(p.at[1] - o[1]), { min: 0, max: 40000, step: 10, 'data-f': 'pointY' })}</div>` : ''}
    ${valve && p ? number(t('Flow'), Math.round(p.q), { min: 1, max: 60, step: 1, 'data-f': 'pointQ' }, { unit: 'l/s', help: t('your flow stays; the app shares the rest over the other valves') }) : ''}
    ${kind === 'radiator' && p?.w ? radiatorSize(c, p, set) : ''}
    <p class="small">${t(set.at ? 'Placed by you.' : 'Placed by the app; drag it in the plan or fill in a distance.')} ${t(ABOUT[kind] ?? '')}</p>
    <div class="actions">${set.at || set.q || set.len ? button('point-auto', t('Let the app find a place')) : ''}${valve || ['vent', 'radiator', 'towel'].includes(kind) ? button('point-off', t('Delete'), 'danger') : ''}</div>`;
}

/** The size of a radiator: from the heat need, or chosen; what it gives. */
function radiatorSize(c, p, set) {
  const V = c.rules.services.heating, el = c.layout.services.heating?.electric;
  return select(t(el ? 'Power' : 'Length'), [['', 'auto'], ...(el ? V.electric.watts : V.radiator.lengths_mm).map((x) => [String(x), `${x} ${el ? 'W' : 'mm'}`])], String(set.len ?? ''), { 'data-f': 'pointLen' })
    + `<p class="small">${t('{l}: about {w} W', { l: `${p.len} ${el ? 'W' : 'mm'}`, w: Math.round(p.w) })}</p>`;
}

/** The valves and radiators of a room: on or off. */
function valveFields(c, f) {
  const P = c.layout?.services; if (!P) return ''; const mine = (k) => c.project.building.services?.points?.[`${k}:${f.id}`] ?? {};
  // what the user chose counts at once; the result of the run comes later
  const has = (k) => !mine(k).off && (!!mine(k).on || P.points.some((x) => x.id === `${k}:${f.id}` || (k === 'radiator' && x.id.startsWith(`${k}:${f.id}:`)))), bath = /^bathroom/.test(f.obj.type ?? '');
  return heatFields(has, bath) + (!P.air ? '' : ['supply', 'exhaust'].filter((k) => k === 'exhaust' || P.air.ftx).map((k) => check(t(k === 'supply' ? 'Supply air valve in this room' : 'Exhaust air valve in this room'), has(k), { 'data-f': `valve-${k}` })).join(''));
}

const heatFields = (has, bath) => check(t('Radiator in this room'), has('radiator'), { 'data-f': 'valve-radiator' }) + (bath ? check(t('Towel radiator in this room'), has('towel'), { 'data-f': 'valve-towel' }) : '');

/** The middle of the chimney as generated, else where the project puts it. */
const stoveAt = (c, f) => { const own = f.obj.stove?.at; return Array.isArray(own) ? own.map(Number) : c.layout?.stove?.at.slice() ?? null; };

/** The wood stove: the place of its chimney, the way it faces, outside air. */
function stoveFields(c, f) {
  const at = stoveAt(c, f), o = planCorner(f.view), own = Array.isArray(f.obj.stove?.at), q = c.layout?.stove, V = c.rules.framing.house_roof.stove;
  return `${at ? `<div class="pair">${number(t('Chimney from the left facade'), Math.round(at[0] - o[0]), { min: 0, max: 40000, step: 10, 'data-f': 'stoveX' })}${number(t('Chimney from the front facade'), Math.round(at[1] - o[1]), { min: 0, max: 40000, step: 10, 'data-f': 'stoveY' })}</div>
    ${select(t('The stove faces'), [['n', 'the back of the plan'], ['e', 'the right'], ['s', 'the front of the plan'], ['w', 'the left']], f.obj.stove?.dir ?? q?.dir ?? 's', { 'data-f': 'stoveDir' })}` : ''}
    <p class="small">${t(own ? 'Placed by you.' : 'Placed by the app: near the ridge, against a wall, the chimney between the rafters.')} ${t('The chimney goes straight up between the joists and rafters; none is cut. An ordinary stove needs {b} mm behind it, {s} mm beside it and {f} mm in front of it to anything that burns: the sheet of the stove you buy decides.', { b: V.clear.back_mm, s: V.clear.side_mm, f: V.clear.front_mm })}</p>
    ${q ? `<p class="small">${t('Chimney: {l} m, {r} m above the roof beside it. Stove and chimney weigh about {k} kg.', { l: (q.length / 1000).toFixed(1), r: ((q.mouth - q.zRoof) / 1000).toFixed(2), k: Math.round(q.kg) })}</p>` : ''}
    ${check(t('Outside air to the stove'), f.obj.stove?.air !== false, { 'data-f': 'stoveAir' }, { help: t('a duct from outside to the stove: an airtight house with a ventilation unit does not let a fire draw air from the room') })}
    <div class="actions">${own ? button('stove-auto', t('Let the app find a place')) : ''}${button('delete', t('Delete'), 'danger')}</div>`;
}

// ---------- edits ----------
/** Set one field of the selected object. @param {any} c { project, rules } @param {any} sel @param {string} key @param {any} value */
export function applyField(c, sel, key, value) {
  const f = find(c.project, sel);
  if (!f) return;
  const o = f.obj;
  if (key === 'hatchRail') {
    const { railing, ...rest } = o.loft && typeof o.loft === 'object' ? o.loft : /** @type {any} */ ({});
    o.loft = value ? (Object.keys(rest).length ? rest : true) : { ...rest, railing: false };
    return;
  }
  if (key === 'loftSide') {
    const { side, ...rest } = o.loft && typeof o.loft === 'object' ? o.loft : /** @type {any} */ ({});
    o.loft = value === 'east' ? (Object.keys(rest).length ? rest : true) : { ...rest, side: value };
    return;
  }
  if (key === 'hatchX' || key === 'hatchY') {
    const at = hatchAt(c, f), k = key === 'hatchX' ? 0 : 1;
    if (at) { at[k] = planCorner(f.view)[k] + value; setHatch(o, at); }
    return;
  }
  if (key === 'stoveAir') { const { air, ...rest } = typeof o.stove === 'object' ? o.stove : /** @type {any} */ ({}); o.stove = value ? (Object.keys(rest).length ? rest : true) : { ...rest, air: false }; return; }
  if (key === 'pointX' || key === 'pointY') { const p = pointOf(c, f), k = key === 'pointX' ? 0 : 1; if (p) { const at = p.at.slice(); at[k] = planCorner(f.view)[k] + value; setPoint(o, f.id, { at }); } return; }
  if (key === 'pointLen') { setPoint(o, f.id, { len: Number(value) || undefined }); return; }
  if (key === 'pointQ') { setPoint(o, f.id, { q: value }); return; }
  if (key.startsWith('valve-')) { for (const x of key === 'valve-radiator' ? ['', ':2', ':3'] : ['']) setPoint(c.project.building, `${key.slice(6)}:${f.id}${x}`, value ? { off: undefined, on: x ? undefined : true } : { off: true, on: undefined }); return; }
  if (key === 'stoveX' || key === 'stoveY' || key === 'stoveDir') {
    const at = stoveAt(c, f), k = key === 'stoveX' ? 0 : 1;
    if (!at) return;
    if (key !== 'stoveDir') at[k] = planCorner(f.view)[k] + value;
    setStove(o, at, key === 'stoveDir' ? value : o.stove?.dir ?? c.layout?.stove?.dir); return;
  }
  if (key === 'left' || key === 'right') { setGap(c.project, c.rules, f, key, value); return; }
  if (key === 'length') { setWallLength(f.view, o, value); return; }
  if (key.startsWith('clear-')) { setClearance(c.project, c.rules, f, key.slice(6), value); return; }
  if (key === 'passage') { if (value) o.product = 'passage'; else delete o.product; o.pinned = true; return; }
  if (key === 'beam') { if (value) o.beam = value === 'hidden' ? 'hidden' : true; else { delete o.beam; delete o.beamPosts; } return; }
  if (key === 'beamPosts') { if (value == null || value === '') delete o.beamPosts; else o.beamPosts = value; return; }
  if (['terrace', 'terraceFrom', 'terraceTo', 'canopy', 'screen', 'wallCupboards', 'wc'].includes(key)) { if (value == null || value === '' || value === false) { delete o[key]; if (key === 'terrace') { delete o.terraceFrom; delete o.terraceTo; } } else o[key] = value; return; }
  if (key === 'loadBearing') { if (value) o.loadBearing = value === 'yes'; else delete o.loadBearing; return; }
  if (key === 'sheathing') { if (value) o.sheathing = value; else delete o.sheathing; return; }
  if (key === 'sizeX' || key === 'sizeY') { const k = key === 'sizeX' ? 0 : 1, now = k ? o.y1 - o.y0 : o.x1 - o.x0; moveStairs(f.view, k ? [0, value - now] : [value - now, 0], 2); return; }
  const at = key.split('.');
  // a finish or shower choice back to the proposal ('' or off) leaves the project: the rules decide again
  if (at.length > 1 && ['finish', 'shower', 'sauna'].includes(at[0]) && (value === '' || value === false || value == null)) { const { [at[1]]: _, ...rest } = o[at[0]] ?? {}; if (Object.keys(rest).length) o[at[0]] = rest; else delete o[at[0]]; return; }
  if (key === 'sauna.heater') value = Number(value);
  if (at.length > 1) o[at[0]] = { ...(o[at[0]] ?? {}), [at[1]]: value }; else o[key] = value;
  if (key === 'kind') { delete o.opens; if (value === 'door') { o.sill = null; delete o.gable; } }
  if (key === 'opens' && !value) delete o.opens;
  if ((key === 'type' || key === 'kitchen') && !value) delete o[key];
  o.pinned = true;
}

/**
 * An action of the panel: delete, duplicate, centre, add a door or window to the wall. Returns the new selection.
 * @param {any} c { project, rules } @param {any} sel @param {string} act
 */
export function applyAction(c, sel, act) {
  const f = find(c.project, sel);
  if (!f) return null;
  if (act === 'hatch-auto') { setHatch(f.obj, null); return sel; }
  if (act === 'point-auto') { setPoint(f.obj, f.id, { at: undefined, q: undefined, len: undefined }); return sel; }
  if (act === 'point-off') { setPoint(f.obj, f.id, { off: true, on: undefined }); return null; }
  if (act === 'stove-auto') { setStove(f.obj, null); return sel; }
  if (act === 'delete') { if (f.kind === 'stove') delete f.obj.stove; else if (f.kind === 'stairs') f.view.stairs = null; else deleteIds(f.view, [f.id]); return null; }
  if (act === 'duplicate') return { kind: 'opening', id: duplicateOpening(f.view, f.obj).id };
  if (act === 'centre') {
    const g = gaps(c.project, c.rules, f);
    if (g) setGap(c.project, c.rules, f, 'left', Math.round((g.left + g.right) / 2));
    return sel;
  }
  if (act === 'add-gable') return addGable(c.project, f);
  if (act === 'add-window' || act === 'add-door') return addTo(f.view, f.obj, act.slice(4), c.project.kind === 'shed');
  return sel;
}

/** The longest stretch of a wall without an opening: [from, to] along it. */
function freeStretch(view, w) {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, taken = view.openings.filter((o) => o.wall === w.id).map((o) => [L / 2 + o.centre - o.width / 2, L / 2 + o.centre + o.width / 2]).sort((a, b) => a[0] - b[0]);
  let at = 0, best = [0, 0];
  for (const [a, b] of [...taken, [L, L]]) { if (a - at > best[1] - best[0]) best = [at, a]; at = Math.max(at, b); }
  return { L, from: best[0], to: best[1] };
}

/** The exterior wall with the longest free stretch: where a new door or window goes when no wall is selected. */
export function freeWall(view) {
  const room = (w) => { const s = freeStretch(view, w); return s.to - s.from; };
  return view.walls.filter((w) => w.exterior && !w.existing).sort((a, b) => room(b) - room(a))[0] ?? null;
}

/** A door or window in a wall, in the middle of its longest free stretch. */
export function addTo(view, w, kind, shed = false) {
  const { L, from, to } = freeStretch(view, w), s = (from + to) / 2 / L, p = [w.a[0] + (w.b[0] - w.a[0]) * s, w.a[1] + (w.b[1] - w.a[1]) * s];
  const o = addOpening({ ...pick(view), walls: [w] }, kind, p, shed ? (kind === 'door' ? { width: 900, height: null } : { width: 700, height: 800 }) : {});
  return o ? { kind: 'opening', id: o.id } : null;
}
/** A window in the gable of wall f.obj: in the middle, or beside the one that is there (under a ridge beam beside its post). */
function addGable(project, f) {
  const w = f.obj, m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], o = addOpening({ ...pick(f.view), walls: [w] }, 'window', m, { width: 900, height: null });
  if (!o) return null;
  const there = f.view.openings.filter((x) => x !== o && x.wall === w.id && x.gable);
  Object.assign(o, { gable: true, ...(f.storey ? { height: 1100 } : {}) });
  o.centre = [...(f.storey ? [] : [0]), 1000, -1000, 2000, -2000].find((c) => there.every((x) => Math.abs(x.centre - c) >= (x.width + o.width) / 2 + 100)) ?? 0;
  return { kind: 'opening', id: o.id };
}
const pick = (view) => ({ openings: view.openings, others: view.others });

