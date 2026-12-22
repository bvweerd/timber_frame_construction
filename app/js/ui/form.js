// The form on the left of the page as an HTML string: size, roof, site, energy, building permit, openings, dormers and
// walls of a project. Pure: it reads the project, the rules and the translations and returns HTML; main.js puts it in
// the page and handles the edits. A field names its place in the project in data-path (or data-o, data-dk, data-lb).
import { LIMITS, WALLS } from '../core/project.js';
import { t } from './i18n.js';

const num = (id, label, value, lim, path) => `<label>${t(label)} <input type="number" data-path="${path}" value="${value}" min="${lim.min}" max="${lim.max}" step="${lim.step}"></label>`;
const options = (list, cur) => list.map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t(v)}</option>`).join('');

/**
 * The form of a project.
 * @param {{ project: import('../types').Project, rules: any, headerChoices: string[], templates: string[][], permitOpen: boolean }} c
 *   headerChoices: what an opening's header can be set to; templates: [key, name]; permitOpen: the permit section is unfolded
 */
export function formHtml(c) {
  const { project, rules } = c, B = project.building, house = project.kind === 'house';
  const types = options(Object.entries(rules.buildingTypes).filter(([, v]) => (v.kinds ?? ['shed']).includes(project.kind)).map(([k, v]) => [k, v.name]), project.settings.buildingType);
  return `
    <label>${t('Template')} <select id="template">${options(c.templates, ({ attefallshus: 'annex', friggebod: 'shed' })[project.template] ?? project.template ?? (house ? (B.walls.length ? 'house' : 'blank') : 'shed'))}</select></label>
    <label>${t('Building type')} <select data-path="settings.buildingType">${types}</select></label>
    ${sizeFields(c)}
    ${roofFields(c)}
    <h3>${t('Site and loads')}</h3>
    <label title="${t('sets the snow load and the wind speed to the highest zone of the municipality (Boverket\'s maps, BFS 2024:6); look up the plot')}">${t('Municipality')} <select id="municipality">${options([['', '–'], ...rules.climate.municipalities.map((m) => [m.name, `${m.name} (sk ${m.sk}, vb ${m.vb})`])], rules.climate.aliases?.[project.site.municipality] ?? project.site.municipality ?? '')}</select></label>
    <label title="${t('characteristic snow load on the ground (BFS 2024:6, figure 4:2)')}">${t('Snow load sk (kN/m²)')} <input type="number" data-path="site.snowLoad" value="${project.site.snowLoad}" min="0.5" max="6" step="0.5"></label>
    ${house ? `<label title="${t('reference wind speed (BFS 2024:6, figure 4:3)')}">${t('Wind speed vb (m/s)')} <input type="number" data-path="site.windSpeed" value="${project.site.windSpeed ?? rules.structure.wind.default_vb}" min="20" max="30" step="1"></label>
    <label title="${t('terrain category, SS-EN 1991-1-4 table 4.1')}">${t('Terrain')} <select data-path="site.terrain">${options(Object.entries(rules.structure.wind.terrain).map(([k, v]) => [k, `${k}: ${t(v.name)}`]), project.site.terrain ?? rules.structure.wind.default_terrain)}</select></label>` : ''}
    <label>${t('Safety class')} <select data-path="settings.safetyClass" data-number>${[1, 2, 3].map((k) => `<option ${project.settings.safetyClass === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" data-path="heated" ${project.heated ? 'checked' : ''}> ${t('Heated (service class 1)')}</label>
    ${house && project.heated ? energyFields(rules, project.site) : ''}
    ${house ? permitFields(project.site, c.permitOpen) : ''}
    <h3>${t('Doors and windows')}</h3>
    <table class="openings"><thead><tr><th></th><th>${t('Wall')}</th><th>${t('Kind')}</th><th title="${t('offset of the centre from the middle of the wall')}">${t('Centre')}</th><th>${t('Width')}</th><th>${t('Height')}</th><th>${t('Sill')}</th><th title="${t('header over the opening')}">${t('Header')}</th><th></th></tr></thead><tbody>${openingRows(c)}</tbody></table>
    <button id="add-window">${t('+ window')}</button> <button id="add-door">${t('+ door')}</button>
    ${house ? dormerFields(rules, B) : ''}
    <p class="small">${house ? t('Sizes in mm (rough opening). Centre: offset from the middle of the wall, along the wall from its start (a) to its end (b).') : t('Sizes in mm (rough opening). Centre: offset from the middle of the wall; front/back from left to right seen from the front, left/right from front to back.')}</p>
    ${house ? wallFields(B) : ''}`;
}

/** One storey, two, or one and a half (knee walls): from the height of the upper walls. */
export function storeyKind(rules, B) {
  const S = B.storeys?.[0];
  return !S ? 'one' : (S.wallHeight ?? B.wallHeight) <= rules.framing.house.storey.knee_wall_max_mm ? 'half' : 'two';
}

/** Heights, build-ups, storeys, stairs and foundation of a house, or the size of a shed. */
function sizeFields({ project, rules }) {
  const B = project.building, house = project.kind === 'house';
  const buildUps = (interior) => options(Object.entries(rules.buildUps).filter(([, v]) => v.layers && !!v.interior === interior).map(([k, v]) => [k, v.name]), B.buildUps?.[interior ? 'interior' : 'exterior']);
  return house
    ? `${num('wallHeight', 'Wall height', B.wallHeight, { min: 2300, max: 3000, step: 10 }, 'building.wallHeight')}
    <label>${t('Exterior walls')} <select data-path="building.buildUps.exterior">${buildUps(false)}</select></label>
    ${project.heated ? `<label title="${t('OSB 12 mm on the inside of the load-bearing studs, outside the vapour barrier: it braces the house against wind. The plasterboard on the service battens does not')}">${t('Bracing of the exterior walls')} <select data-path="building.sheathing">${options([['', 'wind barrier'], ['osb', 'wind barrier and OSB on the studs']], B.sheathing ?? '')}</select></label>` : ''}
    <label>${t('Interior walls')} <select data-path="building.buildUps.interior">${buildUps(true)}</select></label>
    <label title="${t('an upper storey on the outline of the ground storey: full walls, or knee walls under a sloping ceiling (1½)')}">${t('Storeys')} <select id="storeys">${options([['one', 'one storey'], ['two', 'two storeys'], ['half', 'storey and a half (1½)']], storeyKind(rules, B))}</select></label>
    ${B.storeys?.length ? num('upperHeight', 'Upper wall height', B.storeys[0].wallHeight ?? B.wallHeight, { min: 600, max: 3000, step: 10 }, 'building.storeys.0.wallHeight') : ''}
    ${B.storeys?.length ? `<label title="${t('built on site: two stringers with treads of limfog, rise and going from the storey height; limträ stringers with the treads housed in routed grooves, as a joiner does it, or cut stringers of konstruktionsvirke 45 × 220 on stud walls; bought: a ready-made stair as an item')}">${t('Stairs')} <select data-path="building.stairs">${options([['site', 'built on site, housed treads (limträ)'], ['cut', 'built on site, cut stringers (konstruktionsvirke)'], ['bought', 'bought, ready to fit']], B.stairs ?? rules.framing.house.storey.stairs.kind)}</select></label>` : ''}
    ${B.storeys?.[0]?.stairs && (B.stairs ?? rules.framing.house.storey.stairs.kind) !== 'bought' ? stairFields(rules, B, B.storeys[0].stairs) : ''}
    <label title="${t('a crawl space has a timber floor on joists sized by calculation, a block foundation wall and vents')}">${t('Foundation')} <select data-path="building.foundation.kind">${options([['slab', 'slab on ground (platta på mark)'], ['crawl', 'crawl space (krypgrund)']], B.foundation?.kind ?? 'slab')}</select></label>
    ${(B.foundation?.kind ?? 'slab') === 'slab' ? num('eps', 'EPS under the slab (mm)', B.foundation?.eps ?? rules.framing.house.slab.eps_mm, { min: 200, max: 500, step: 100 }, 'building.foundation.eps') : ''}
    <label title="${t('the header over every opening left on auto: made on site of 2 to 4 plies of 45 on edge, or glulam (limträ) bought ready')}">${t('Headers')} <select data-path="building.headers">${options([['auto', 'auto (solid, else glulam)'], ['solid', 'made on site (2–4 × 45, no glulam)'], ['glulam', 'glulam (limträ)']], B.headers ?? 'auto')}</select></label>`
    : `${num('length', 'Length (front)', B.length, LIMITS.length, 'building.length')}
    ${num('depth', 'Depth', B.depth, LIMITS.depth, 'building.depth')}
    ${num('wallHeight', 'Wall height', B.wallHeight, LIMITS.wallHeight, 'building.wallHeight')}`;
}

/** The end of the opening where the stair arrives upstairs: auto (the one with room at both ends) or one of the short sides */
function stairFields(rules, B, st) {
  const along = Math.abs(st.x1 - st.x0) >= Math.abs(st.y1 - st.y0);
  const top = `<label title="${t('the end of the stairs opening where the stair arrives upstairs; the flight runs down from there along the opening')}">${t('Stair arrives at')} <select data-path="building.storeys.0.stairs.top">${options([['auto', 'auto'], ...(along ? [['x0', 'left end (x0)'], ['x1', 'right end (x1)']] : [['y0', 'front end (y0)'], ['y1', 'back end (y1)']])], st.top ?? 'auto')}</select></label>`;
  if ((B.stairs ?? rules.framing.house.storey.stairs.kind) !== 'site') return top;   // the quarter landing comes with housed treads
  const shape = `<label title="${t('straight: one flight along the opening; quarter landing: a square landing (vilplan) low down and a short flight turning 90°, for a hall too short for a straight stair')}">${t('Stair shape')} <select data-path="building.storeys.0.stairs.shape">${options([['straight', 'straight'], ['quarter', 'quarter landing (kvartsvilplan)']], st.shape ?? 'straight')}</select></label>`;
  if (st.shape !== 'quarter') return top + shape;
  return `${top}${shape}<label title="${t('auto: the turn with room in front of the bottom step and headroom over the landing')}">${t('Turn')} <select data-path="building.storeys.0.stairs.turn">${options([['auto', 'auto'], ['left', 'left'], ['right', 'right']], st.turn ?? 'auto')}</select></label><label title="${t('the number of risers below the landing; auto: the highest landing with headroom and room in front of the bottom step')}">${t('Risers below the landing')} <select data-path="building.storeys.0.stairs.landing">${options([['auto', 'auto'], ...[1, 2, 3, 4, 5, 6].map((k) => [String(k), String(k)])], String(st.landing ?? 'auto'))}</select></label>`;
}

/** Pitch, overhang, covering, structure and ridge of the roof. */
function roofFields({ project, rules }) {
  const B = project.building, house = project.kind === 'house', U = house ? B.storeys?.[0] : null;
  return house
    ? `${num('pitch', 'Roof pitch (°)', B.roof.pitch, { min: 14, max: 45, step: 1 }, 'building.roof.pitch')}
    ${num('overhang', 'Roof overhang', B.roof.overhang, { min: 0, max: 900, step: 10 }, 'building.roof.overhang')}
    <label>${t('Roof covering')} <select data-path="building.roof.covering">${options(Object.keys(rules.framing.house_roof.coverings).map((k) => [k, k.replace(/_/g, ' ')]), B.roof.covering)}</select></label>
    <label title="${t('factory trusses are designed by the truss maker; site-built trusses, rafters and the glulam ridge beam are sized by calculation')}">${t('Roof structure')} <select data-path="building.roof.structure">${options([['trusses', 'trusses (takstolar)'], ['ridge_beam', 'rafters on a ridge beam (limträ)'], ['rafter_tie', 'rafter pairs with the floor or ceiling as tie (sparrtak)'], ['site_truss', 'site-built trusses, plywood gussets (egenbyggda)']], B.roof.structure ?? 'trusses')}</select></label>
    ${B.roof.structure === 'ridge_beam' ? `<label title="${t('purlins (åsar) of limträ on posts shorten the span of the rafters: shallower rafters, the ridge beam and the eaves walls carry less; sized by calculation')}">${t('Purlins')} <select data-path="building.roof.purlins" data-number>${options([['0', 'none'], ['1', 'one per roof side'], ['2', 'two per roof side']], String(B.roof.purlins ?? 0))}</select></label>` : ''}
    ${roofStructureFields(rules, B, U)}
    ${roofGearFields(project)}
    <label>${t('Ridge along')} <select data-path="building.roof.ridge">${options([['x', 'x (left – right)'], ['y', 'y (front – back)']], B.roof.ridge ?? 'x')}</select></label>`
    : `${num('pitch', 'Roof pitch (°)', B.roof.pitch, LIMITS.pitch, 'building.roof.pitch')}
    ${num('overhang', 'Roof overhang', B.roof.overhang, LIMITS.overhang, 'building.roof.overhang')}`;
}

/** Gutters, the roof ladder and the snow guard of a house. @param {any} project */
function roofGearFields(project) {
  const B = project.building, r = B.roof, check = (key, text, title) => `<label class="check" title="${t(title)}"><input type="checkbox" data-path="building.roof.${key}" ${r[key] === false ? '' : 'checked'}> ${t(text)}</label>`;
  return `<label title="${t('auto: the size follows the roof area that drains into one gutter')}">${t('Gutters and downpipes')} <select data-path="building.roof.gutters">${options([['auto', 'auto'], ['none', 'none'], ['100', '100 / 75 mm'], ['125', '125 / 90 mm'], ['150', '150 / 100 mm']], String(r.gutters ?? 'auto'))}</select></label>
    ${project.heated ? `${check('ladder', 'Roof ladder (takstege)', 'a fixed way up the roof to the ventilation hood, and a stop for a loose ladder at the eaves')}${check('snowGuard', 'Snow guard over the entrance (snörasskydd)', 'where the entrance is under the eaves of a steep roof')}` : ''}`;
}

/**
 * The fields that belong to one roof structure: collars, the raised foot and the collar ceiling of a tie roof, the
 * truss support and heel of trusses, the loose-fill and the storage loft over a cold attic (trusses, or the ceiling
 * joists of a one-storey tie roof). U: the upper storey, if any.
 * @param {any} rules @param {any} B @param {any} U
 */
function roofStructureFields(rules, B, U) {
  const cold = ['trusses', 'site_truss'].includes(B.roof.structure ?? 'trusses') || (B.roof.structure === 'rafter_tie' && !U);
  return `${B.roof.structure === 'rafter_tie' ? `<label class="check" title="${t('a collar tie (hanbjälke) on each rafter pair under a flat ceiling: the rafters span from the foot to the collar and from the collar to the ridge; collar and bolts by calculation')}"><input type="checkbox" data-path="building.roof.collar" ${B.roof.collar ? 'checked' : ''}> ${t('Collar ties (hanbjälkar)')}</label>` : ''}
  ${B.roof.structure === 'rafter_tie' && !U ? `<label title="${t('a heel block (fotklack) on each ceiling joist end lifts the rafter foot, so the loose-fill keeps its full depth over the eaves wall; auto: the lowest block that gives it and fits the overhang')}">${t('Raised foot (mm)')} <select data-path="building.roof.raisedFoot">${options([['auto', 'auto'], ['0', 'none'], ...rules.framing.house_roof.ceiling_tie.foot_blocks.map((k) => [String(k), `45 × ${k}`])], String(B.roof.raisedFoot ?? 'auto'))}</select></label>` : ''}
  ${B.roof.structure === 'rafter_tie' && B.roof.collar && U ? num('collarCeiling', 'Ceiling under the collars (mm)', B.roof.collarCeiling ?? rules.framing.house_roof.collar.ceiling_mm, { min: 2100, max: 3000, step: 10 }, 'building.roof.collarCeiling') : ''}
  ${['trusses', 'site_truss'].includes(B.roof.structure ?? 'trusses') ? `<label title="${t('an interior wall along the ridge in the middle half of the span carries the trusses too: it becomes load-bearing; the truss maker designs two-span trusses')}">${t('Truss support')} <select data-path="building.roof.trussSupport">${options([['none', 'eaves to eaves (free span)'], ['interior', 'also on an interior wall (mellanstöd)']], B.roof.trussSupport ?? 'none')}</select></label>` : ''}
  ${['site_truss', 'trusses', undefined].includes(B.roof.structure) ? num('heel', 'Raised heel (mm, 0 = none)', B.roof.heel ?? 0, { min: 0, max: rules.structure.site_truss.heel.max_mm, step: 10 }, 'building.roof.heel') : ''}
  ${cold && B.roof.loft?.kind !== 'warm' ? num('insulation', 'Loose-fill on the ceiling (mm)', B.roof.insulation ?? rules.framing.house_roof.ceiling.insulation_mm, { min: 300, max: 800, step: 50 }, 'building.roof.insulation') : ''}
  ${cold ? `<label class="check" title="${t('a storage floor (förvaringsvind) on raised joists over the bottom chords between the webs, and a loft ladder with an insulated hatch; the truss maker designs the trusses for it')}"><input type="checkbox" data-path="building.roof.loft" ${B.roof.loft ? 'checked' : ''}> ${t('Storage loft with a loft ladder (vind)')}</label>` : ''}
  ${B.roof.loft && ((B.roof.structure === 'rafter_tie' && B.roof.collar && !U) || B.roof.loft.kind === 'warm') ? `<label title="${t('cold: a storage floor on the ceiling joists in the cold attic, loose-fill under it; insulated: the roof space up to the collar ties inside the envelope (insulated slope, ceiling under the collars and gables), the floor on the ceiling joists – storage, not a habitable room')}">${t('Storage loft')} <select data-loftkind>${options([['cold', 'cold (in the cold attic)'], ['warm', 'insulated storage attic (isolerat förråd)']], B.roof.loft?.kind === 'warm' ? 'warm' : 'cold')}</select></label>` : ''}`;
}

/** The rows of the openings table. */
function openingRows({ project, headerChoices }) {
  const B = project.building, house = project.kind === 'house';
  // the openings of every storey; an upper window can sit in the gable above the knee walls (1½)
  const levels = [B, ...(house ? B.storeys ?? [] : [])];
  return levels.flatMap((S, k) => S.openings.map((o, i) => /** @type {[any, number, number, string[]]} */ ([o, i, k, house ? S.walls.map((w) => w.id) : WALLS]))).map(([o, i, k, walls]) => `<tr data-i="${i}" data-s="${k}"><td>${o.id}${k ? `<br><label class="small" title="${t('a window of the upper storey in the gable, above the knee walls; framed with the roof')}"><input type="checkbox" data-o="gable" ${o.gable ? 'checked' : ''} ${o.kind === 'window' ? '' : 'disabled'}>${t('gable')}</label>` : ''}</td>
    <td><select data-o="wall">${walls.map((w) => `<option ${o.wall === w ? 'selected' : ''}>${w}</option>`).join('')}</select></td>
    <td><select data-o="kind">${['door', 'window'].map((k) => `<option value="${k}" ${o.kind === k ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></td>
    <td><input type="number" data-o="centre" value="${Math.round(o.centre)}" step="10"></td>
    <td><input type="number" data-o="width" value="${o.width}" step="100" min="500" max="5000"></td>
    <td><input type="number" data-o="height" value="${o.height ?? ''}" step="100" placeholder="auto"></td>
    <td><input type="number" data-o="sill" value="${o.sill ?? ''}" step="50" placeholder="auto" ${o.kind === 'door' ? 'disabled' : ''}></td>
    <td><select data-o="header" title="${t('auto: the smallest section that passes the calculation, solid timber before glulam')}">${headerChoices.map((k) => `<option value="${k}" ${(o.header ?? 'auto') === k ? 'selected' : ''}>${t(k === 'glulam' ? 'limträ' : k === 'auto' || k === 'solid' ? k : `${k.startsWith('45x') ? '2 × ' : 'limträ '}${k.replace('x', '×')}`)}</option>`).join('')}</select></td>
    <td><button data-del="${i}" title="${t('Remove')}">×</button></td></tr>`).join('');
}

/** The dormers table. */
function dormerFields(rules, B) {
  // dormers in the eaves walls of the upper storey under a tie roof (dormer.js): a front dormer with a shed roof
  const U = B.storeys?.[0] ?? null, D = rules.framing.house_roof.dormer;
  const eaves = U ? U.walls.filter((w) => w.exterior && ((B.roof.ridge ?? 'x') === 'x' ? w.a[1] === w.b[1] : w.a[0] === w.b[0])).map((w) => w.id) : [];
  const dormerRows = (U?.dormers ?? []).map((d, i) => `<tr data-dm="${i}"><td>${d.id}</td>
    <td><select data-dk="wall">${eaves.map((w) => `<option ${d.wall === w ? 'selected' : ''}>${w}</option>`).join('')}</select></td>
    <td><input type="number" data-dk="centre" value="${Math.round(d.centre ?? 0)}" step="10"></td>
    <td><input type="number" data-dk="width" value="${d.width ?? D.width_mm}" step="100" min="1200" max="6000"></td>
    <td><input type="number" data-dk="window.width" value="${d.window?.width ?? 1200}" step="100" min="400" max="3000"></td>
    <td><input type="number" data-dk="window.height" value="${d.window?.height ?? 1100}" step="100" min="400" max="2000"></td>
    <td><input type="number" data-dk="window.sill" value="${d.window?.sill ?? 800}" step="50" min="0" max="1500"></td>
    <td><input type="number" data-dk="pitch" value="${d.pitch ?? D.pitch}" step="1" min="${rules.framing.house_roof.coverings[D.covering].min_pitch}" max="25"></td>
    <td><button data-deldm="${i}" title="${t('Remove')}">×</button></td></tr>`).join('');
  return U && B.roof.structure === 'rafter_tie' ? `<h3>${t('Dormers')}</h3>
    <table class="openings"><thead><tr><th></th><th>${t('Wall')}</th><th title="${t('offset of the centre from the middle of the wall')}">${t('Centre')}</th><th title="${t('centre to centre of the cheeks')}">${t('Width')}</th><th>${t('Window width')}</th><th>${t('Window height')}</th><th>${t('Sill')}</th><th>${t('Pitch (°)')}</th><th></th></tr></thead><tbody>${dormerRows}</tbody></table>
    <button id="add-dormer" title="${t('a front dormer with a shed roof (takkupa) in an eaves wall of the upper storey: its front wall in the facade, cheeks on doubled rafters, headers by calculation')}">${t('+ dormer')}</button>` : '';
}

/** The walls table. */
function wallFields(B) {
  // interior walls: load-bearing chosen by the user, or left to the generators (shown with what they decided)
  const lbSel = (w, path) => {
    const cur = w.loadBearing === true ? 'yes' : w.loadBearing === false ? 'no' : '';
    return w.exterior ? t('yes') : `<select data-lb="${path}" data-wall="${w.id}" style="width:auto">${options([['', 'auto'], ['yes', 'yes'], ['no', 'no']], cur)}</select>`;
  };
  const wallRows = (S, k) => S.walls.map((w, i) => `<tr><td>${w.id}</td><td>${k ? t('upper') : t('ground')}</td><td>${(w.exterior ? t('exterior') : t('interior'))}</td><td>${lbSel(w, k ? `building.storeys.${k - 1}.walls.${i}.loadBearing` : `building.walls.${i}.loadBearing`)}</td><td>${w.a.join(', ')}</td><td>${w.b.join(', ')}</td><td>${Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]))}</td></tr>`).join('');
  return `<h3>${t('Walls')}</h3><table class="openings"><thead><tr><th></th><th>${t('Storey')}</th><th>${t('Kind')}</th><th title="${t('auto: the generators decide (a wall that carries the floor or a post becomes load-bearing); your choice is kept')}">${t('Load-bearing')}</th><th>${t('From')}</th><th>${t('To')}</th><th>${t('Length')}</th></tr></thead><tbody>${[B, ...(B.storeys ?? []).slice(0, 1)].map(wallRows).join('')}</tbody></table>
    <p class="small">${t('Exterior walls: the line is the outside of the framing; interior walls: the centre line. Draw and change them in the tab Edit plan, or import a plan image or a home_electrical_plans project.')}</p>`;
}

/** What only the user knows for the building permit: property, plot, levels, colours (rules/permit.yaml). */
function permitFields(s, open) {
  const e = (v) => String(v ?? '').replace(/[&"<]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[c]);
  const text = (label, path, v, hint = '') => `<label>${label} <input type="text" data-path="${path}" value="${e(v)}" placeholder="${e(hint)}"></label>`;
  const metre = (label, path, v, title = '', scale = 1) => `<label title="${title}">${label} <input type="number" data-path="${path}" ${scale === 1 ? '' : `data-scale="${scale}"`} data-empty value="${v == null ? '' : v / scale}" step="0.1"></label>`;
  const P = s.plot ?? {}, g = P.levels ?? {}, c = s.colours ?? {};
  return `<details id="permit-form" ${open ? 'open' : ''}><summary><strong>${t('Building permit (bygglov)')}</strong></summary>
    ${text(t('Property (fastighetsbeteckning)'), 'site.property', s.property, 'Kommun Trakt 1:23')}
    ${text(t('Address'), 'site.address', s.address)}
    ${text(t('Builder (byggherre)'), 'site.builder', s.builder)}
    ${text(t('Drawn by'), 'site.designer', s.designer)}
    ${text(t('Revision'), 'site.revision', s.revision)}
    ${text(t('Colour of the facade'), 'site.colours.facade', c.facade, 'Falu rödfärg, NCS …')}
    ${text(t('Colour of the roof'), 'site.colours.roof', c.roof)}
    ${text(t('Colour of windows, doors and trim'), 'site.colours.trim', c.trim)}
    ${metre(t('Plot width (m)'), 'site.plot.width', P.width, t('left to right in the plan'), 1000)}
    ${metre(t('Plot depth (m)'), 'site.plot.depth', P.depth, t('bottom to top in the plan'), 1000)}
    ${metre(t('House right of the middle of the plot (m)'), 'site.plot.x', P.x, t('negative: left of the middle'), -1000)}
    ${metre(t('House above the middle of the plot (m)'), 'site.plot.y', P.y, t('negative: below the middle'), -1000)}
    <label>${t('Road on side')} <select data-path="site.road">${[['', 'side of the entrance'], ['left', 'left'], ['right', 'right'], ['top', 'top'], ['bottom', 'bottom']].map(([k, v]) => `<option value="${k}" ${(s.road ?? '') === k ? 'selected' : ''}>${t(v)}</option>`).join('')}</select></label>
    ${metre(t('Level of the finished floor (m above the sea)'), 'site.floorLevel', s.floorLevel, t('from the new-building map (nybyggnadskarta), RH 2000'))}
    ${metre(t('Ground level, corner bottom left (m)'), 'site.plot.levels.sw', g.sw)}
    ${metre(t('Ground level, corner bottom right (m)'), 'site.plot.levels.se', g.se)}
    ${metre(t('Ground level, corner top right (m)'), 'site.plot.levels.ne', g.ne)}
    ${metre(t('Ground level, corner top left (m)'), 'site.plot.levels.nw', g.nw)}
    <p class="small">${t('These appear in the drawings and in the permit document (tab Drawings). They stay in this browser and in the project you save or share.')}</p></details>`;
}

/** Heating, ventilation, airtightness and orientation of a heated house (rules/physics.yaml). */
function energyFields(rules, s) {
  const P = rules.physics;
  return `<h3>${t('Energy')}</h3>
    <label title="${t('BFS 2026:9 is in force since 1 October 2026; the older BBR may be used when the municipality has the application before 1 October 2027, together with all other older rules')}">${t('Energy rules')} <select data-path="site.energyRules">${options(Object.entries(P.energy_rules).filter(([, v]) => v.name).map(([k, v]) => [k, v.name]), s.energyRules ?? P.energy_rules.default)}</select></label>
    <label>${t('Heating')} <select data-path="site.heating">${options(Object.entries(P.heating.systems).map(([k, v]) => [k, v.name]), s.heating ?? P.heating.default)}</select></label>
    <label>${t('Ventilation')} <select data-path="site.ventilation">${options(Object.entries(P.ventilation.systems).map(([k, v]) => [k, v.name]), s.ventilation ?? 'exhaust')}</select></label>
    <label title="${t('air leakage at 50 Pa per m² of envelope; a careful timber frame house reaches 0.3–0.6')}">${t('Airtightness q50 (l/s·m²)')} <input type="number" data-path="site.q50" value="${s.q50 ?? P.airtightness.q50_default}" min="0.1" max="3" step="0.1"></label>
    <label title="${t('direction of north in the plan, degrees clockwise from up')}">${t('North (°)')} <input type="number" data-path="site.north" value="${s.north ?? 0}" min="-180" max="180" step="15"></label>`;
}
