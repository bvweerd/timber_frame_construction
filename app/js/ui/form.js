// The settings of the whole building as an HTML string, grouped by step (house, roof, foundation, site, energy, permit)
// with the important choices first and the rest under "More options", and the overview of every object. One object is
// edited in its own panel (objectpanel.js). Pure: it reads the project, the rules and the translations and returns HTML;
// panel.js puts it in the page and handles the edits. A field names its place in the project in data-path.
import { onTimberFloor } from '../core/ground.js';
import { LIMITS, CARPORT_LIMITS, SITE_LIMITS } from '../core/project.js';
import { postCounts } from '../generate/carport/sizing.js';
import { all, nameOf, placeOf } from '../core/objects.js';
import { esc } from '../output/svgkit.js';
import { t } from './i18n.js';
import { area, number, text, select, check, cards, group, more } from './fields.js';
import { designTemperature } from '../generate/common.js';

/** The settings that show when nothing is selected. @typedef {{ project: import('../types').Project, rules: any, templates: string[][], open: Set<string> }} FormContext */

/** @param {FormContext} c */
export function formHtml(c) {
  const { project, open } = c, B = project.building, house = project.kind === 'house';
  const n = all(project).length;
  if (project.kind === 'carport') return `<p class="hint">${t('The app sizes the posts, beams, rafters, knee braces and piers from these settings and the loads of the site.')}</p>
    ${carportGroup(c)}
    ${roofGroup(c)}
    ${carportFoundation(c)}
    ${siteGroup(c)}`;
  return `<p class="hint">${t('Click a wall, door, window or room in the plan or the 3D view to change it. The settings of the whole building are here.')}</p>
    ${house ? houseGroup(c) : shedGroup(c)}
    ${roofGroup(c)}
    ${house ? foundationGroup(c) : ''}
    ${siteGroup(c)}
    ${house && project.heated ? energyGroup(c) : ''}
    ${house ? permitGroup(c) : ''}
    ${group('objects', t('Everything in the plan'), String(n), overview(project), open)}
    <p class="small">${B.openings.length ? t('Sizes of doors and windows are the rough opening in mm.') : t('Draw the exterior walls in the floor plan first, then the inner walls, doors and windows.')}</p>`;
}

/** One storey, two, or one and a half (knee walls): from the height of the upper walls. */
export function storeyKind(rules, B) {
  const S = B.storeys?.[0];
  return !S ? 'one' : (S.wallHeight ?? B.wallHeight) <= rules.framing.house.storey.knee_wall_max_mm ? 'half' : 'two';
}
const STOREYS = { one: 'one storey', two: 'two storeys', half: 'storey and a half (1½)' };

/** Every object in one list, to find an object by its name or id; a click selects it. */
function overview(project) {
  const storeys = 1 + (project.building.storeys?.length ?? 0);
  const rows = all(project).map((f) => {
    const size = f.kind === 'opening' ? `${f.obj.width} × ${f.obj.height ?? 'auto'}` : f.kind === 'wall' ? `${Math.round(Math.hypot(f.obj.b[0] - f.obj.a[0], f.obj.b[1] - f.obj.a[1]))}` : '';
    return `<li><button type="button" data-pick="${f.kind}:${esc(f.id)}"><span>${esc(nameOf(f, t))}</span><span class="place">${esc([placeOf(f, t, storeys), size].filter(Boolean).join(' · '))}</span></button></li>`;
  }).join('');
  return `<div class="actions"><button type="button" id="add-window">${t('+ window')}</button><button type="button" id="add-door">${t('+ door')}</button></div>
    <label class="search"><span>${t('Search')}</span> <input type="search" id="find" placeholder="${esc(t('room, facade or id'))}"></label><ul class="objects">${rows}</ul>`;
}

const templateField = (c, cur) => select(t('Start from'), c.templates, cur, { id: 'template' }, { cls: 'wide', help: t('A ready example to change. It replaces the project you have now; Undo brings that back.') });

function typeField({ project, rules }) {
  const types = Object.entries(rules.buildingTypes).filter(([, v]) => (v.kinds ?? ['shed']).includes(project.kind)).map(([k, v]) => [k, v.name]);
  return select(t('Building type'), types, project.settings.buildingType, { 'data-path': 'settings.buildingType' }, { cls: 'wide' });
}
const safetyField = (project) => select(t('Safety class'), [['1', '1'], ['2', '2'], ['3', '3']], project.settings.safetyClass, { 'data-path': 'settings.safetyClass', 'data-number': true }, { help: t('2 for a normal house, 1 for a small building where people seldom are, 3 where a failure is a great danger to people') });
const heatedField = (project) => check(t('Heated (service class 1)'), project.heated, { 'data-path': 'heated' });

/** The size of a shed. */
function shedGroup(c) {
  const { project, open } = c, B = project.building;
  return group('house', t('Building'), `${B.length} × ${B.depth} mm`, `${templateField(c, project.template === 'friggebod' ? 'shed' : project.template ?? 'shed')}
    ${typeField(c)}
    ${number(t('Length (front)'), B.length, { ...LIMITS.length, 'data-path': 'building.length' })}
    ${number(t('Depth'), B.depth, { ...LIMITS.depth, 'data-path': 'building.depth' })}
    ${number(t('Wall height'), B.wallHeight, { ...LIMITS.wallHeight, 'data-path': 'building.wallHeight' })}
    ${more('house-more', heatedField(project) + safetyField(project), open)}`, open);
}

/** The size of a carport: the outside of its posts, the height under the low beam. */
function carportGroup(c) {
  const { project, rules, open } = c, B = project.building, fit = postCounts({ project, rules }), own = B.posts && !fit.includes(B.posts) ? [[String(B.posts), `${B.posts} (${t('does not fit')})`]] : [];
  return group('house', t('Carport'), `${B.length} × ${B.depth} mm`, `${templateField(c, 'carport')}
    ${typeField(c)}
    ${select(t('Room for'), [['1', 'one car'], ['2', 'two cars'], ['3', 'three cars']], String(B.cars ?? 1), { 'data-path': 'building.cars', 'data-number': true }, { help: t('checks the free width between the posts, 2.5 m for each car; the size stays as you set it') })}
    ${number(t('Width over the posts'), B.length, { ...CARPORT_LIMITS.length, 'data-path': 'building.length' }, { help: t('the cars stand side by side in this direction; the roof falls along it') })}
    ${number(t('Depth over the posts'), B.depth, { ...CARPORT_LIMITS.depth, 'data-path': 'building.depth' })}
    ${number(t('Clear height under the low beam'), B.clearHeight, { ...CARPORT_LIMITS.clearHeight, 'data-path': 'building.clearHeight' })}
    ${more('house-more', select(t('Posts in each row'), [['', 'auto'], ...fit.map((n) => [String(n), String(n)]), ...own], String(B.posts ?? ''), { 'data-path': 'building.posts', 'data-number': true }, { help: t('auto: the cheapest number that passes every check; only the numbers with room for the knee braces are listed') }) + safetyField(project), open)}`, open);
}

/** The piers of a carport and the ground they stand in. */
function carportFoundation({ project, rules, open }) {
  const F = project.building.foundation, ground = rules.structure.foundation.ground;
  return group('foundation', t('Foundation'), t('piers (plintar)'), `${select(t('Ground'), [['', 'not known (100 kPa assumed)'], ...Object.entries(ground.kinds).map(([k, x]) => [k, x.name])], F?.ground ?? '', { 'data-path': 'building.foundation.ground' }, { cls: 'wide' })}
    ${number(t('Depth of the piers (mm)'), F?.depth ?? '', { ...CARPORT_LIMITS.pierDepth, 'data-path': 'building.foundation.depth', 'data-empty': true, placeholder: t('auto') }, { unit: '', help: t('to the top of the pad; empty: the shallowest that holds the wind and stands under the frost where the ground heaves or is not known. The app goes deeper, and says so, when yours does not hold the wind') })}
    ${F?.ground === 'rock' ? '' : check(t('High groundwater'), F?.groundwater, { 'data-path': 'building.foundation.groundwater' }, { help: t('groundwater that can rise above the pads: pier, pad and fill then hold much less against the uplift') })}`, open);
}

/** Storeys, wall heights and build-ups of a house. */
function houseGroup(c) {
  const { project, rules, open } = c, B = project.building, kind = storeyKind(rules, B), U = B.storeys?.[0];
  const buildUps = (interior) => Object.entries(rules.buildUps).filter(([, v]) => v.layers && !!v.interior === interior).map(([k, v]) => [k, v.name]);
  const template = ({ attefallshus: 'annex' })[project.template] ?? project.template ?? (B.walls.length ? 'house' : 'blank');
  return group('house', t('House'), `${t(STOREYS[kind])} · ${B.wallHeight} mm`, `${templateField(c, template)}
    ${typeField(c)}
    ${cards(t('Storeys'), [['one', 'one storey', 'one'], ['half', 'storey and a half (1½)', 'half'], ['two', 'two storeys', 'two']], kind, { 'data-storeys': true, id: 'storeys' }, { help: t('an upper storey on the outline of the ground storey: full walls, or knee walls under a sloping ceiling (1½)') })}
    ${number(t('Wall height'), B.wallHeight, { min: 2300, max: 3000, step: 10, 'data-path': 'building.wallHeight' })}
    ${U ? number(t('Upper wall height'), U.wallHeight ?? B.wallHeight, { min: 600, max: 3000, step: 10, 'data-path': 'building.storeys.0.wallHeight' }) : ''}
    ${select(t('Exterior walls'), buildUps(false), B.buildUps?.exterior, { 'data-path': 'building.buildUps.exterior' }, { cls: 'wide' })}
    ${U?.stairs ? `<div class="actions"><button type="button" data-pick="stairs:stairs">${t('Change the stairs')}</button></div>` : ''}
    ${more('house-more', `${select(t('Interior walls'), buildUps(true), B.buildUps?.interior, { 'data-path': 'building.buildUps.interior' }, { cls: 'wide' })}
      ${project.heated ? select(t('Bracing of the exterior walls'), [['', 'automatic: OSB where the wind asks for it'], ['none', 'wind barrier'], ['osb', 'wind barrier and OSB on the studs']], B.sheathing ?? '', { 'data-path': 'building.sheathing' }, { cls: 'wide', help: t('OSB 11 mm on the inside of the load-bearing studs, outside the vapour barrier: it braces the house against wind. The plasterboard on the service battens does not') }) : ''}
      ${U ? select(t('Ceiling under the floor between the storeys'), [['', 'battens and one layer of plasterboard'], ['channel', 'resilient channels and two layers of plasterboard (quieter)']], B.floorCeiling ?? '', { 'data-path': 'building.floorCeiling' }, { cls: 'wide', help: t('Resilient channels (akustikprofil) across the joists hold the ceiling loose from them: footsteps upstairs are heard much less below. The plasterboard is screwed to the channels only') }) : ''}
      ${check(t('Partition walls brace the house too'), B.innerBracing !== false, { 'data-path': 'building.innerBracing' }, { help: t('off: only the exterior and the load-bearing walls take the wind, so the partition walls need no hold-downs and no thicker slab under them; the exterior walls then usually need OSB (choose it here, or per wall on the short sides alone)') })}
      ${select(t('Headers'), [['auto', 'auto (solid, else glulam)'], ['solid', 'made on site (2–4 × 45, no glulam)'], ['packed', 'made on site, planks together (no sandwich)'], ['glulam', 'glulam (limträ)']], B.headers ?? 'auto', { 'data-path': 'building.headers' }, { cls: 'wide', help: t('the header over every opening left on auto: made on site of 2 to 4 plies of 45 on edge, or glulam (limträ) bought ready') })}
      ${select(t('Cladding'), [['', 'standing boards with cover battens (lockläktspanel)'], ['lying', 'lying boards (liggande panel)']], B.cladding ?? '', { 'data-path': 'building.cladding' }, { cls: 'wide', help: t('standing boards are nailed to level battens, lying boards to battens up the studs; both leave a ventilated gap of 28 mm') })}
      ${select(t('Wind barrier of the exterior walls'), [['', 'board: exterior gypsum 9 mm (vindskyddsskiva)'], ['foil', 'vapour-open foil (vindduk)']], B.windBarrier ?? '', { 'data-path': 'building.windBarrier' }, { cls: 'wide', help: t('the foil keeps the wind out and lets moisture through, but it does not brace the house and gives no fire resistance: choose OSB on the studs for the bracing with it') })}
      ${select(t('Paint of the cladding'), [['primed', 'primed boards, painted'], ['falu', 'falu red on unprimed boards (slamfärg)']], B.paint ?? 'primed', { 'data-path': 'building.paint' }, { cls: 'wide', help: t('falu red lets the wood dry and is painted over without scraping; it needs unprimed boards with the sawn side out. The trim stays painted') })}
      ${check(t('Holiday home (fritidshus)'), project.settings?.holidayHome, { 'data-path': 'settings.holidayHome' }, { help: t('a holiday home with at most two dwellings need not be accessible (PBL 8 kap. 6 §): the checks of doors, turning circle and accessible bathroom are left out') })}
      ${heatedField(project)}${safetyField(project)}`, open)}`, open);
}

/** The height of the basement, its door and windows. */
function basementFields(F, rules) {
  const K = rules.framing.house.basement;
  return `${select(t('Groundwater near the foundation'), [['', 'not known'], ['no', 'no'], ['yes', 'yes']], F?.groundwater == null ? '' : F.groundwater ? 'yes' : 'no', { 'data-path': 'building.foundation.groundwater', 'data-yesno': true }, { cls: 'wide', help: t('the highest level of the year, measured in a standpipe or given by the geotechnical survey, not the level of today. Yes when it comes above the bottom of the footing or less than the width of the footing under it: this basement is not watertight, so it is then refused. Not known gives a warning') })}
    ${select(t('Height of the basement'), K.clear_heights_mm.map((x) => [String(x), `${x} mm`]), String(F?.clear ?? K.clear_mm), { 'data-path': 'building.foundation.clear' }, { help: t('from its floor to the underside of the timber floor; less under the floor beams') })}
    ${check(t('Door and windows on the free side'), F?.openings !== false, { 'data-path': 'building.foundation.openings' }, { help: t('on a sloping plot: one door where the ground lies as low as the floor of the basement, windows where it lies low enough') })}`;
}

function foundationGroup({ project, rules, open }) {
  const F = project.building.foundation, ground = rules.structure.foundation.ground, kind = F?.kind ?? 'slab', names = { slab: 'slab on ground (platta på mark)', crawl: 'crawl space (krypgrund)', basement: 'unheated basement (källare)' };
  return group('foundation', t('Foundation'), t(names[kind] ?? kind), `${cards(t('Foundation'), [['slab', names.slab, 'slab'], ['crawl', names.crawl, 'crawl'], ['basement', names.basement, 'basement']], kind, { 'data-path': 'building.foundation.kind' }, { help: t('a crawl space has a timber floor on joists sized by calculation, a block foundation wall and vents; a basement has walls of reinforced concrete against the earth, under a rectangular house only') })}
    ${kind === 'slab' ? number(t('EPS under the slab (mm)'), F?.eps ?? rules.framing.house.slab.eps_mm, { min: 200, max: 500, step: 100, 'data-path': 'building.foundation.eps' }, { unit: '' }) : ''}
    ${kind === 'crawl' ? select(t('Support under the floor joists'), [['piers', 'glulam beams on piers (bärlina, plintar)'], ['wall', 'foundation wall of blocks (hjärtmur)']], F?.support ?? 'piers', { 'data-path': 'building.foundation.support' }, { cls: 'wide', help: t('where the joists cannot span the whole width. Piers: less to dig and cast, air and people pass freely. A wall: stiffer, for heavy walls or two storeys; it gets a footing, vents and one opening to crawl through') }) : ''}
    ${kind === 'basement' ? basementFields(F, rules) : ''}
    ${select(t('Ground'), [['', 'not known (100 kPa assumed)'], ...Object.entries(ground.kinds).map(([k, x]) => [k, x.name])], F?.ground ?? '', { 'data-path': 'building.foundation.ground' }, { cls: 'wide', help: t('the kind of ground under the foundation, from the geotechnical survey: it decides how much the footings may press on it and whether frost lifts it; with several layers the weakest') })}
    ${kind !== 'basement' && ground.kinds[F?.ground]?.wet ? check(t('High groundwater'), F?.groundwater, { 'data-path': 'building.foundation.groundwater' }, { help: t('groundwater higher than one footing width under the foundation: sand and silt carry half') }) : ''}
    ${kind === 'basement' ? '' : check(t('Frost insulation around the house (markisolering)'), F?.frostInsulation ?? ground.kinds[F?.ground]?.heaves !== false, { 'data-path': 'building.foundation.frostInsulation' }, { help: t('100 mm insulation in the ground outside, for ground that heaves (silt, clay, silty till); not needed on gravel, sand or rock – the geotechnical survey says which ground you have') })}`, open);
}

/** Pitch, overhang, covering, structure and ridge of the roof. */
function roofGroup({ project, rules, open }) {
  const B = project.building, R = B.roof, house = project.kind === 'house', lim = house ? { pitch: { min: R.shape === 'mono' ? 6 : 14, max: 45, step: 1 }, overhang: { min: 0, max: 900, step: 10 } } : LIMITS;
  const pitch = number(t('Roof pitch (°)'), R.pitch, { ...lim.pitch, 'data-path': 'building.roof.pitch' }, { unit: '' });
  const overhang = number(t('Roof overhang'), R.overhang, { ...lim.overhang, 'data-path': 'building.roof.overhang' });
  if (project.kind === 'carport') return group('roof', t('Roof'), `${R.pitch}° · ${t(R.covering.replace(/_/g, ' '))}`, `${number(t('Roof pitch (°)'), R.pitch, { ...CARPORT_LIMITS.pitch, 'data-path': 'building.roof.pitch' }, { unit: '' })}
    ${number(t('Roof overhang'), R.overhang, { ...CARPORT_LIMITS.overhang, 'data-path': 'building.roof.overhang' })}
    ${select(t('Roof covering'), Object.keys(rules.framing.house_roof.coverings).map((k) => [k, k.replace(/_/g, ' ')]), R.covering, { 'data-path': 'building.roof.covering' })}`, open);
  if (!house) return group('roof', t('Roof'), `${R.pitch}°`, pitch + overhang, open);
  const U = B.storeys?.[0], structure = R.structure ?? 'trusses', coverings = Object.keys(rules.framing.house_roof.coverings).map((k) => [k, k.replace(/_/g, ' ')]);
  const kinds = [['trusses', 'trusses (takstolar)', 'trusses'], ['ridge_beam', 'rafters on a ridge beam (limträ)', 'ridge_beam'], ['rafter_tie', 'rafter pairs with the floor or ceiling as tie (sparrtak)', 'rafter_tie'], ['attic_truss', 'attic trusses with a room (vindsstolar)', 'attic_truss'], ['site_truss', 'site-built trusses, plywood gussets (egenbyggda)', 'site_truss']];
  return group('roof', t('Roof'), `${R.pitch}° · ${t(R.covering.replace(/_/g, ' '))}`, `${cards(t('Roof shape'), [['gable', 'gable roof (sadeltak)', 'gable'], ['hip', 'hip roof (valmat tak)', 'hip'], ['mono', 'mono-pitch roof (pulpettak)', 'mono']], R.shape ?? 'gable', { 'data-path': 'building.roof.shape' }, { help: t('a hip roof falls to four sides: no gables, gutters all round, less room under the roof; on factory trusses over a rectangular plan') + ' ' + t('a mono-pitch roof falls to one side: factory mono trusses, or rafters on purlins with a sloping ceiling and a knee wall on the high wall; the high wall is clad up to the roof') })}
    ${R.shape === 'gable' && B.walls.filter((w) => w.exterior).length >= 6 ? select(t('Roof over a plan with wings'), [['strips', 'stepped roof strips'], ['valley', 'crossing roofs with a valley']], R.lRoof ?? 'strips', { 'data-path': 'building.roof.lRoof' }) : ''}
    ${R.shape === 'mono' && B.walls.some((w) => w.existing) ? select(t('Lean-to support'), [['ledger', 'ledger on the existing wall'], ['posts', 'beam on own posts'], ['wall', 'stud wall of its own']], R.leanSupport ?? 'ledger', { 'data-path': 'building.roof.leanSupport' }) : ''}
    ${R.shape === 'mono' ? select(t('High side of the mono-pitch roof'), (R.ridge ?? 'x') === 'x' ? [['c1', 'back'], ['c0', 'front']] : [['c1', 'right'], ['c0', 'left']], R.high ?? 'c1', { 'data-path': 'building.roof.high' }) : ''}
    ${pitch}
    ${U && setBack(B) ? number(t('Pitch of the lean-to roof (°)'), R.leanPitch ?? rules.framing.house.storey.setback.pitch_deg, { min: 6, max: 30, step: 1, 'data-path': 'building.roof.leanPitch' }, { unit: '', help: t('the lean-to roof over the strip in front of the set-back upper storey (pulpettak mot vägg); at least the minimum pitch of the roof covering') }) + check(t('Warm lean-to (insulated in the slope)'), R.leanWarm, { 'data-path': 'building.roof.leanWarm' }, { help: t('the strip under the lean-to inside the envelope: mineral wool between and under the rafters, vapour barrier and plasterboard in the slope, the triangles insulated; off: a cold attic over loose-fill on the ceiling of the strip') }) : ''}
    ${select(t('Roof covering'), coverings, R.covering, { 'data-path': 'building.roof.covering' })}
    ${cards(t('Ridge direction in the plan'), [['x', 'left – right', 'x'], ['y', 'front – back', 'y']], R.ridge ?? 'x', { 'data-path': 'building.roof.ridge' })}
    ${cards(t('Roof structure'), kinds, structure, { 'data-path': 'building.roof.structure' }, { help: t('factory trusses are designed by the truss maker; site-built trusses, rafters and the glulam ridge beam are sized by calculation') })}
    ${U && storeyKind(rules, B) === 'half' && ['rafter_tie', 'attic_truss'].includes(structure) ? `<div class="actions">${structure === 'attic_truss' ? '' : `<button type="button" id="add-dormer" title="${esc(t('a front dormer with a shed roof (takkupa) in an eaves wall of the upper storey: its front wall in the facade, cheeks on doubled rafters, headers by calculation'))}">${t('+ dormer')}</button> `}<button type="button" id="add-roof-window" title="${esc(t('a roof window (takfönster) 55 cm wide in the sloping ceiling above an eaves wall of the upper storey: its own bay between two rafters, headers above and below, no rafter cut'))}">${t('+ roof window')}</button></div>` : ''}
    ${more('roof-more', overhang + structureFields(rules, B, U, structure) + gearFields(project), open)}`, open);
}

/** Whether the upper storey is set back from a side of the ground storey (setback.js: a lean-to roof in front). @param {any} B */
function setBack(B) {
  const box = (ws) => { const P = ws.filter((w) => w.exterior).flatMap((w) => [w.a, w.b]); return [0, 1].map((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]); };
  const g = box(B.walls), u = box(B.storeys[0].walls ?? []);
  return u[0].every(Number.isFinite) && [0, 1].some((k) => u[k][0] - g[k][0] > 500 || g[k][1] - u[k][1] > 500);
}

/** Gutters, the roof ladder and the snow guard of a house. @param {any} project */
function gearFields(project) {
  const r = project.building.roof;
  return `${select(t('Gutters and downpipes'), [['auto', 'auto'], ['none', 'none'], ['100', '100 / 75 mm'], ['125', '125 / 90 mm'], ['150', '150 / 100 mm']], r.gutters ?? 'auto', { 'data-path': 'building.roof.gutters' }, { help: t('auto: the size follows the roof area that drains into one gutter') })}
    ${r.gutters === 'none' ? '' : check(t('Leaf guards in the outlets (lövsil)'), r.leafGuards === true, { 'data-path': 'building.roof.leafGuards' }, { help: t('a self-cleaning leaf guard in the outlet of every downpipe') })
      + select(t('Downpipe foot'), [['spout', 'shoe (utkastare)'], ['ground', 'into the ground (dagvatten)']], r.downpipeOutlet ?? 'spout', { 'data-path': 'building.roof.downpipeOutlet' }, { help: t('into the ground: a cleaning funnel with a leaf guard on a 110 mm pipe, its length estimated to the nearer corner of the house and 2 m out; the municipality gives the connection point') })}
    ${select(t('Underside of the eaves'), [['open', 'open (råspont in sight)'], ['boxed', 'boxed in (inklädd takfot)']], r.eaves ?? 'open', { 'data-path': 'building.roof.eaves' }, { help: t('boxed in: boards under the rafter ends, with a ventilation gap and mesh at the cladding') })}
    ${select(t('Solar panels (solceller)'), [['', 'none'], ['best', 'on the best slope'], ['all', 'on every slope']], r.solar ? r.solar.slopes ?? 'best' : '', { 'data-solar': 'slopes' }, { help: t('as many panels as fit clear of what stands on the roof; the roof is calculated with their weight') })}
    ${r.solar ? number(t('Solar panels, at most (kW)'), r.solar.kw ?? '', { min: 0.5, max: 50, step: 0.5, 'data-path': 'building.roof.solar.kw', 'data-empty': true }, { unit: '', help: t('empty: as many as fit; the installer matches it with what the house uses') }) : ''}
    ${project.heated ? check(t('Roof ladder (takstege)'), r.ladder !== false, { 'data-path': 'building.roof.ladder' }, { help: t('a fixed way up the roof to the ventilation hood, and a stop for a loose ladder at the eaves') })
      + check(t('Snow guard over the entrance (snörasskydd)'), r.snowGuard !== false, { 'data-path': 'building.roof.snowGuard' }, { help: t('where the entrance is under the eaves of a steep roof') }) : ''}`;
}

/**
 * The fields that belong to one roof structure: purlins, collars, the raised foot and the collar ceiling of a tie roof,
 * the truss support and heel of trusses, the loose-fill and the storage loft over a cold attic.
 * @param {any} rules @param {any} B @param {any} U the upper storey, if any @param {string} structure
 */
function structureFields(rules, B, U, structure) {
  // under a tie roof a storey and a half has the floor as tie (knee walls); one storey or a full upper storey the ceiling joists
  const half = !!U && storeyKind(rules, B) === 'half';
  const R = B.roof, H = rules.framing.house_roof, tie = structure === 'rafter_tie', truss = ['trusses', 'site_truss'].includes(structure), cold = truss || (tie && !half), out = [];
  if (structure === 'ridge_beam' && R.shape === 'mono') out.push(select(t('Purlins'), [['', 'auto'], ['0', 'none'], ['1', 'one'], ['2', 'two'], ['3', 'three']], R.purlins == null ? '' : String(R.purlins), { 'data-path': 'building.roof.purlins', 'data-number': true, 'data-empty': true }, { help: t('the rafters of a mono-pitch roof run from the low wall to a knee wall on the high wall; purlins (åsar) of limträ on posts in the gables carry them between. Auto: the fewest with which the rafters pass and come within the stock lengths') }));
  else if (structure === 'ridge_beam') out.push(select(t('Purlins'), [['0', 'none'], ['1', 'one per roof side'], ['2', 'two per roof side']], R.purlins ?? 0, { 'data-path': 'building.roof.purlins', 'data-number': true }, { help: t('purlins (åsar) of limträ on posts shorten the span of the rafters: shallower rafters, the ridge beam and the eaves walls carry less; sized by calculation') }));
  if (structure === 'ridge_beam' && R.shape !== 'mono' && R.purlins > 0) out.push(select(t('Purlin material'), [['glulam', 'glulam (limträ)'], ['solid', 'solid timber (2–3 × 45 mm, screwed together)']], R.purlinMaterial ?? 'glulam', { 'data-path': 'building.roof.purlinMaterial' }, { help: t('a purlin of planks of 45 on edge screwed together is bought at any builders\' merchant and lifted plank by plank; glulam carries further between the posts. Both by calculation') }));
  if (structure === 'ridge_beam') out.push(
    select(t('Rafters on the wall'), [['block', 'bevelled seat block (no notch)'], ['notch', 'notched (hak)']], R.seat ?? 'block', { 'data-path': 'building.roof.seat' }, { help: t('notched (hak): sawn into the underside of the rafter on the top plate and over the purlins, the usual way on site; the block keeps the whole depth of the rafter. Both by calculation') }));
  if (structure === 'ridge_beam' && R.seat === 'notch') out.push(select(t('Depth of the notch (mm)'), [['auto', 'by calculation'], ...rules.structure.rafter_notch.depths_mm.map((d) => [String(d), String(d)])], String(R.seatDepth ?? rules.structure.rafter_notch.depth_mm), { 'data-path': 'building.roof.seatDepth' }, { help: t('square to the rafter; by calculation: the smallest depth with which the shallowest rafters pass and every seat and butt joint is long enough') }));
  const rb = structure === 'ridge_beam' && R.shape !== 'mono' && !(R.purlins > 0);   // collar ties on the ridge-beam roof (collar.js ridgeCollar)
  if (rb) out.push(check(t('Collar ties (hanbjälkar)'), R.collar, { 'data-path': 'building.roof.collar' }, { help: t('a collar tie (hanbjälke) on each rafter pair under a flat ceiling below the ridge beam: it carries the ceiling and ties the pair under snow on one side; collar and bolts by calculation') }));
  if (tie) out.push(check(t('Collar ties (hanbjälkar)'), R.collar, { 'data-path': 'building.roof.collar' }, { help: t('a collar tie (hanbjälke) on each rafter pair under a flat ceiling: the rafters span from the foot to the collar and from the collar to the ridge; collar and bolts by calculation') }));
  if (tie && !half) out.push(select(t('Raised foot on'), [['block', 'heel blocks (fotklack)'], ['post', 'stub posts (kortling) with plywood gussets']], R.footKind ?? 'block', { 'data-path': 'building.roof.footKind' }, { cls: 'wide', help: t('a heel block lies on the joist end and runs out past the wall along the rafter, so the overhang limits it; a stub post stands on the joist over the wall plate and the rafter tail runs on by itself – any rise up to half a metre, but the thrust then bends the post and the joist: plywood gussets on both faces, all by calculation') }));
  if (tie && !half) out.push(select(t('Raised foot (mm)'), [['auto', 'auto'], ['0', 'none'], ...(R.footKind === 'post' ? H.ceiling_tie.foot_posts.map((k) => [String(k), `${k}`]) : H.ceiling_tie.foot_blocks.map((k) => [String(k), `45 × ${k}`]))], R.raisedFoot ?? 'auto', { 'data-path': 'building.roof.raisedFoot' }, { help: t('a heel block (fotklack) on each ceiling joist end lifts the rafter foot, so the loose-fill keeps its full depth over the eaves wall; auto: the lowest block that gives it and fits the overhang') }));
  if (tie && !half) out.push(select(t('Ceiling joists'), [['', 'auto'], ...H.ceiling_tie.joist_depths.map((k) => [`45x${k}`, `45 × ${k}`])], R.ceilingJoist ?? '', { 'data-path': 'building.roof.ceilingJoist' }, { help: t('auto: the shallowest that passes as a beam and in stock lengths; a deeper one when the nailing plates at the heel or the butt joints need it') }));
  if ((tie && R.collar && half) || (structure === 'attic_truss' && U) || (rb && R.collar)) out.push(number(t('Ceiling under the collars (mm)'), R.collarCeiling ?? H.collar.ceiling_mm, { min: 2100, max: 3000, step: 10, 'data-path': 'building.roof.collarCeiling' }, { unit: '' }));
  const hip = R.shape === 'hip';                         // no support, heel or loft under a hip roof (hiproof.js); one that is set stays to switch off
  if (truss && !(hip && (R.trussSupport ?? 'none') === 'none')) out.push(select(t('Truss support'), [['none', 'eaves to eaves (free span)'], ['interior', 'also on an interior wall (mellanstöd)']], R.trussSupport ?? 'none', { 'data-path': 'building.roof.trussSupport' }, { cls: 'wide', help: t('an interior wall along the ridge in the middle half of the span carries the trusses too: it becomes load-bearing; the truss maker designs two-span trusses, site-built trusses are designed here on the three supports') }));
  if (truss && !(hip && !R.heel)) out.push(number(t('Raised heel (mm, 0 = none)'), R.heel ?? 0, { min: 0, max: rules.structure.site_truss.heel.max_mm, step: 10, 'data-path': 'building.roof.heel' }, { unit: '' }));
  if (cold && R.loft?.kind !== 'warm') out.push(number(t('Loose-fill on the ceiling (mm)'), R.insulation ?? H.ceiling.insulation_mm, { min: 300, max: 800, step: 50, 'data-path': 'building.roof.insulation' }, { unit: '' }));
  if (cold && !(hip && !R.loft)) out.push(check(t('Storage loft with a loft ladder (vind)'), R.loft, { 'data-path': 'building.roof.loft' }, { help: t('a storage floor (förvaringsvind) on raised joists over the bottom chords between the webs, and a loft ladder with an insulated hatch; the truss maker designs the trusses for it') }));
  const roomy = structure === 'trusses' && (R.shape ?? 'gable') === 'gable';
  if (R.loft && (roomy || R.loft.kind === 'room') && R.loft.kind !== 'warm') out.push(select(t('Trusses of the storage loft'), [['cold', 'W trusses, the floor between the webs'], ['room', 'trusses with a storage room (förrådsrum)']], R.loft.kind === 'room' ? 'room' : 'cold', { 'data-loftkind': true }, { cls: 'wide', help: t('a cold room between knee posts in the trusses instead of the triangle between the webs, over one storey or a full upper storey; the truss maker designs them') }));
  if (R.loft && ((tie && R.collar && !U && R.loft.kind !== 'room') || R.loft.kind === 'warm')) out.push(select(t('Storage loft'), [['cold', 'cold (in the cold attic)'], ['warm', 'insulated storage attic (isolerat förråd)']], R.loft?.kind === 'warm' ? 'warm' : 'cold', { 'data-loftkind': true }, { cls: 'wide', help: t('cold: a storage floor on the ceiling joists in the cold attic, loose-fill under it; insulated: the roof space up to the collar ties inside the envelope (insulated slope, ceiling under the collars and gables), the floor on the ceiling joists – storage, not a habitable room') }));
  if (R.loft?.kind === 'warm' && (R.loft.allStrips || B.walls.filter((w) => w.exterior).length > 4)) out.push(check(t('Insulated over every roof strip'), !!R.loft.allStrips, { 'data-path': 'building.roof.loft.allStrips' }, { help: t('on a plan with stepped roof strips: the attics of all strips insulated, with a partition and a doorway at the step; otherwise only the strip with the hatch, the others keep a cold attic') }));
  if (R.loft?.kind === 'warm') out.push(check(t('Insulated storage attic kept above 10 °C (counts in Atemp)'), !!R.loft.heated, { 'data-path': 'building.roof.loft.heated' }));
  if (B.walls.some((w) => w.exterior && w.existing)) out.push(number(t('Existing building higher than this roof by (mm)'), R.existingAbove ?? 0, { min: 0, max: 8000, step: 100, 'data-path': 'building.roof.existingAbove' }, { unit: '', help: t('at the wall the roof ends against, measured from this roof; snow drifts against a higher building (EN 1991-1-3 5.3.6)') }));
  return out.join('');
}

function siteGroup({ project, rules, open }) {
  const s = project.site, house = project.kind !== 'shed', wind = rules.structure.wind, vb = s.windSpeed ?? wind.default_vb;
  const towns = [['', '–'], ...rules.climate.municipalities.map((m) => [m.name, `${m.name} (sk ${m.sk}, vb ${m.vb})`])];
  const loads = `${number(t('Snow load sk (kN/m²)'), s.snowLoad, { ...SITE_LIMITS.snowLoad, 'data-path': 'site.snowLoad' }, { unit: '', help: t('characteristic snow load on the ground (BFS 2024:6, figure 4:2)') })}
    ${house ? number(t('Wind speed vb (m/s)'), vb, { ...SITE_LIMITS.windSpeed, 'data-path': 'site.windSpeed' }, { unit: '', help: t('reference wind speed (BFS 2024:6, figure 4:3)') })
      + select(t('Terrain'), Object.entries(wind.terrain).map(([k, v]) => [k, `${k}: ${t(v.name)}`]), s.terrain ?? wind.default_terrain, { 'data-path': 'site.terrain' }, { cls: 'wide', help: t('terrain category, SS-EN 1991-1-4 table 4.1') }) : ''}`;
  return group('site', t('Site and loads'), [s.municipality, `sk ${s.snowLoad}`, house ? `vb ${vb}` : ''].filter(Boolean).join(' · '),
    `${select(t('Municipality'), towns, rules.climate.aliases?.[s.municipality] ?? s.municipality ?? '', { id: 'municipality' }, { cls: 'wide', help: t('sets the snow load and the wind speed to the highest zone of the municipality (Boverket\'s maps, BFS 2024:6); look up the plot') })}
    ${more('site-more', loads, open)}`, open);
}

/** Water, sewage and ventilation: on or off, where the sewage leaves, the technical room, the stack. @param {any} project */
function servicesFields(project) {
  const B = project.building, S = B.services ?? {}, on = B.installations !== false, rooms = (B.rooms ?? []).filter((r) => r.poly).map((r) => [r.id, t(r.name ?? r.id)]);
  return check(t('Pipes and ducts: sewage, water, ventilation and heating'), on, { 'data-path': 'building.installations' }, { help: t('the app draws where the sewage, its vent through the roof, the tap water, the ventilation ducts, the cooker hood and the heating pipes go, and puts the material in the list – the installers design the systems') + '. ' + t('Every point is a circle in the plan: drag it, or click it for its distances; click a room to add or remove a valve or radiator.') })
    + (on ? select(t('Sewage leaves at'), [['', 'auto'], ['n', 'the back of the plan'], ['e', 'the right'], ['s', 'the front of the plan'], ['w', 'the left']], S.side ?? '', { 'data-path': 'building.services.side' }, { help: t('auto: the shortest way; choose the side of the connection in the street or of the treatment plant') })
      + select(t('Sewage to'), [['', 'the municipal sewer'], ['own', 'own: septic tank and infiltration']], S.sewage ?? '', { 'data-path': 'building.services.sewage' }, { cls: 'wide', help: t('own sewage (enskilt avlopp) needs a permit from the municipality; the tank and the bed are drawn on the site plan') })
      + (S.sewage === 'own' ? select(t('Treatment'), [['', 'infiltration bed'], ['sandfilter', 'sand filter bed (markbädd) and a phosphorus trap'], ['package', 'package plant (minireningsverk)'], ['closedtank', 'closed tank (sluten tank) for the WC, BDT to a bed']], S.treatment ?? '', { 'data-path': 'building.services.treatment' }, { cls: 'wide', help: t('infiltration where the ground takes the water; a sand filter bed where it does not (clay, rock); a package plant in a small space – the percolation test and the municipality decide') }) : '')
      + select(t('Water from'), [['', 'the municipal main'], ['well', 'own drilled well']], S.water ?? '', { 'data-path': 'building.services.water' }, { cls: 'wide', help: t('a drilled well in the corner of the plot farthest from the infiltration') })
      + select(t('Water pipe in the ground'), [['', 'below the frost depth'], ['insulated', 'shallow: insulation boards and a heat cable']], S.pipesFrost ?? '', { 'data-path': 'building.services.pipesFrost' }, { cls: 'wide', help: t('where rock or ground water stops the trench; the VA company decides the depth at the connection point') })
      + (S.sewage === 'own' ? '' : number(t('Depth of the sewer connection (mm, 0 = not known)'), S.sewerDepth ?? 0, { min: 0, max: 5000, step: 50, 'data-path': 'building.services.sewerDepth' }, { unit: '', help: t('the underside of the pipe (vattengång, VG) below the ground at the connection point, from the VA company; the sewer then falls evenly to it') }))
      + select(t('Technical room'), [['', 'auto'], ...rooms], S.room ?? '', { 'data-path': 'building.services.room' }, { help: t('water meter and manifold, ventilation unit; auto: the laundry') })
      + select(t('Cooker hood'), [['', 'its own duct through the roof'], ['unit', 'on the ventilation unit (heat recovery)'], ['recirculate', 'carbon filter, no duct'], ['none', 'none']], S.cooker ?? '', { 'data-path': 'building.services.cooker' }, { cls: 'wide', help: t('its own duct: a fan in the hood, insulated to EI 15 all the way out; on the ventilation unit: a hood without a fan, not on an exhaust air heat pump; carbon filter: no hole in the airtight layer, the moisture leaves through the valve') })
      + select(t('Towel radiator in the bathroom'), [['', 'on the heating water, with an electric element for the summer'], ['water', 'on the heating water only'], ['electric', 'electric'], ['none', 'none']], S.towel ?? '', { 'data-path': 'building.services.towel' }, { cls: 'wide', help: t('with direct electric heating always electric; click it in the plan to move it') }) : '');
}

/** Water floor heating (golvvärme) per storey, its covering and the rooms of the manifolds. @param {any} project */
function floorHeatingFields(project, rules) {
  const B = project.building, F = B.floorHeating ?? {}, U = B.storeys?.[0], crawl = onTimberFloor(project), on = F.ground || (U && F.upper);
  const rooms = (list) => [['', 'auto'], ...(list ?? []).filter((r) => r.poly).map((r) => [r.id, r.name ?? r.id])];
  const manifold = (path, list, v) => select(t(path === 'manifold' ? 'Manifold in (fördelare)' : 'Manifold upstairs in'), rooms(list), v ?? '', { 'data-path': `building.floorHeating.${path}` }, { help: t('auto: a room for machines, laundry or storage; the pipes of every room run from here through the doorways') });
  return check(t(crawl ? 'Floor heating on the timber floor (golvvärme)' : 'Floor heating in the slab (golvvärme)'), F.ground, { 'data-path': 'building.floorHeating.ground' }, { help: t('water in 17 mm pipes; the app draws the loops per room, sizes the spacing and checks the floor temperature – the installer designs and tests the system') })
    + (U ? check(t('Floor heating on the intermediate floor'), F.upper, { 'data-path': 'building.floorHeating.upper' }, { help: t('grooved floor chipboard with aluminium plates on the joists') }) : '')
    + (on ? select(t('Floor covering over the pipes'), Object.entries(rules.physics.floor_heating.coverings).map(([k, c]) => [k, t(c.name)]), F.covering ?? 'wood', { 'data-path': 'building.floorHeating.covering' }, { help: t('bathrooms count with tiles') }) + check(t('Pipes under the kitchen units too'), F.underKitchen, { 'data-path': 'building.floorHeating.underKitchen' }, { help: t('normally not: the floor under the units gives little heat and the units are fixed to it') }) : '')
    + (F.ground ? manifold('manifold', B.rooms, F.manifold) : '') + (U && F.upper ? manifold('manifoldUpper', U.rooms, F.manifoldUpper) : '');
}

/** Heating, ventilation, airtightness and orientation of a heated house (rules/physics.yaml). */
function energyGroup({ project, rules, open }) {
  const s = project.site, P = rules.physics, list = (o) => Object.entries(o).filter(([, v]) => v.name).map(([k, v]) => [k, v.name]), heating = s.heating ?? P.heating.default;
  return group('energy', t('Energy'), t(P.heating.systems[heating]?.name ?? ''), `${select(t('Heating'), list(P.heating.systems), heating, { 'data-path': 'site.heating' }, { cls: 'wide' })}
    ${floorHeatingFields(project, rules)}
    ${servicesFields(project)}
    ${check(t('Wood stove with a steel chimney (braskamin)'), project.building.stove, { 'data-path': 'building.stove' }, { help: t('a free-standing stove in the living room, a module chimney straight up between the joists and rafters; click it in the plan to move or turn it. Not counted in the energy calculation') })}
    ${project.building.stove ? `<div class="actions"><button type="button" data-pick="stove:stove">${t('Change the wood stove')}</button></div>` : ''}
    ${select(t('Ventilation'), list(P.ventilation.systems), s.ventilation ?? 'exhaust', { 'data-path': 'site.ventilation' }, { cls: 'wide' })}
    ${number(t('North (°)'), s.north ?? 0, { min: -180, max: 180, step: 15, 'data-path': 'site.north' }, { unit: '', help: t('direction of north in the plan, degrees clockwise from up') })}
    ${more('energy-more', select(t('Energy rules'), list(P.energy_rules), s.energyRules ?? P.energy_rules.default, { 'data-path': 'site.energyRules' }, { cls: 'wide', help: t('BFS 2026:9 is in force since 1 October 2026; the older BBR may be used when the municipality has the application before 1 October 2027, together with all other older rules') })
      + number(t('Airtightness q50 (l/s·m²)'), s.q50 ?? P.airtightness.q50_default, { min: 0.1, max: 3, step: 0.1, 'data-path': 'site.q50' }, { unit: '', help: t('air leakage at 50 Pa per m² of envelope; a careful timber frame house reaches 0.3–0.6') })
      + number(t('Design winter temperature of the plot (°C)'), s.dvut ?? '', { min: -40, max: 0, step: 0.1, 'data-path': 'site.dvut', 'data-empty': true, placeholder: String(designTemperature(rules, { ...s, dvut: undefined })) }, { unit: '', help: t('DVUT for the heating power; empty: the town of the municipality. A plot higher up or in a hollow is colder: take the nearest station of SMHI\'s list') }), open)}`, open);
}

/** What only the user knows for the building permit: property, plot, levels, colours (rules/permit.yaml). */
function permitGroup({ project, open }) {
  const s = project.site, P = s.plot ?? {}, g = P.levels ?? {}, c = s.colours ?? {}, byPoints = String(P.points ?? '').trim() !== '';
  const line = (label, path, v, hint) => text(label, v, { 'data-path': path, placeholder: hint });
  const metre = (label, path, v, help = '', scale = 1) => number(label, v == null ? '' : v / scale, { 'data-path': path, 'data-scale': scale === 1 ? undefined : scale, 'data-empty': true, step: 0.1 }, { unit: '', help });
  return group('permit', t('Building permit (bygglov)'), s.property ?? '', `${line(t('Property (fastighetsbeteckning)'), 'site.property', s.property, 'Kommun Trakt 1:23')}
    ${line(t('Address'), 'site.address', s.address)}
    ${line(t('Builder (byggherre)'), 'site.builder', s.builder)}
    ${line(t('Drawn by'), 'site.designer', s.designer)}
    ${line(t('Revision'), 'site.revision', s.revision)}
    ${line(t('Colour of the facade'), 'site.colours.facade', c.facade, 'Falu rödfärg, NCS …')}
    ${line(t('Colour of the roof'), 'site.colours.roof', c.roof)}
    ${line(t('Colour of windows, doors and trim'), 'site.colours.trim', c.trim)}
    ${area(t('Boundary points of the plot'), P.points, { 'data-path': 'site.plot.points', placeholder: '6580822.10 674032.45 131.2\n…' }, { help: t('from the new-building map (nybyggnadskarta): a line for each point, going round: east, north and, where known, the level, in metres (the Swedish order north, east of SWEREF 99 is recognised). Empty: the plot is a rectangle') })}
    ${byPoints ? line(t('Middle of the house on the map'), 'site.plot.house', P.house, t('empty: the middle of the plot')) : ''}
    ${byPoints ? '' : `${metre(t('Plot width (m)'), 'site.plot.width', P.width, t('left to right in the plan'), 1000)}
    ${metre(t('Plot depth (m)'), 'site.plot.depth', P.depth, t('bottom to top in the plan'), 1000)}
    ${metre(t('House right of the middle of the plot (m)'), 'site.plot.x', P.x, t('negative: left of the middle'), -1000)}
    ${metre(t('House above the middle of the plot (m)'), 'site.plot.y', P.y, t('negative: below the middle'), -1000)}`}
    ${metre(t('Distance to the nearest other building (m)'), 'site.neighbour.distance', s.neighbour?.distance, t('on your plot or beside it, wall to wall; under 8 m the fire rules ask a separation'), 1000)}
    ${check(t('That building is an outbuilding of at most 15 m²'), !!s.neighbour?.small, { 'data-path': 'site.neighbour.small' })}
    ${project.kind === 'house' && s.neighbour?.distance < 8000 && !s.neighbour?.small ? select(t('It stands on side'), [['', 'not set'], ['left', 'left'], ['right', 'right'], ['top', 'top'], ['bottom', 'bottom']], s.neighbour?.side ?? '', { 'data-path': 'site.neighbour.side' }, { help: t('the side of the plan that faces the other building: its walls, windows, gable and eaves are checked as a fire separation (EI 30)') }) : ''}
    ${select(t('Road on side'), [['', 'side of the entrance'], ['left', 'left'], ['right', 'right'], ['top', 'top'], ['bottom', 'bottom']], s.road ?? '', { 'data-path': 'site.road' })}
    ${metre(t('Level of the finished floor (m above the sea)'), 'site.floorLevel', s.floorLevel, t('from the new-building map (nybyggnadskarta), RH 2000'))}
    ${byPoints ? '' : `${metre(t('Ground level, corner bottom left (m)'), 'site.plot.levels.sw', g.sw, t('with the level of the floor and all four corners the foundation, the ground round the house and the drawings follow the slope'))}
    ${metre(t('Ground level, corner bottom right (m)'), 'site.plot.levels.se', g.se)}
    ${metre(t('Ground level, corner top right (m)'), 'site.plot.levels.ne', g.ne)}
    ${metre(t('Ground level, corner top left (m)'), 'site.plot.levels.nw', g.nw)}`}
    <p class="small">${t('These appear in the drawings and in the permit document (tab Drawings). They stay in this browser and in the project you save or share.')}</p>`, open);
}

