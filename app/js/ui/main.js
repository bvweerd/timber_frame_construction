// The app: load catalogue and rules, keep the project (autosave in localStorage, share link in the URL hash,
// save/load as a file), run the pipeline on every change (on the page, or in a module worker with ?worker=1) and
// show 3D, wall drawings and lists. Only the open tab is drawn; the others are drawn when they are opened.
// Two templates: the garden shed (a form for its size) and the house (a floor plan; its walls come from the plan,
// the editor and import follow in phase 3). Both: roof, loads, build-ups and the openings table.
import yaml from 'js-yaml';
import { Catalog } from '../core/catalog.js';
import { Builder } from '../core/builder.js';
import { gardenShed, referenceHouse, crawlHouse, twoStorey, storeyAndHalf, storeyAndHalfPurlins, storeyAndHalfTie, annex, garage, extension, bungalowTorsby, normalise, LIMITS, WALLS } from '../core/project.js';
import { run } from '../analysis/index.js';
import { Viewer } from '../output/viewer3d.js';
import { wallDrawing } from '../output/walldrawing.js';
import { attachFraming } from './framing.js';
import { planDrawing } from '../output/plandrawing.js';
import { PlanEditor } from './planeditor.js';
import { importImage } from './importer.js';
import { addStorey } from '../core/planedit.js';
import { fromProject, toElectricalProject } from '../import/electrical.js';
import { calcReport } from '../output/report.js';
import { drawingSet, printableSet } from '../output/sheets.js';
import { permitDocument } from '../output/permitdoc.js';
import { permitMissing } from '../output/permitset.js';
import { planDxf } from '../output/dxf.js';
import { t, setLanguage, chooseLanguage, translateDom, LANGUAGES } from './i18n.js';
import { messagesTable, partsTable, cuttingTable, shoppingTable, structureTable, physicsTable } from '../output/tables.js';

// the language: ?lang=, the saved choice, the browser, else English; the dictionary before anything is drawn
const params = new URLSearchParams(location.search);
const lang = chooseLanguage(params.get('lang'), localStorage.getItem('tfc-lang'), navigator.languages ?? []);
setLanguage(lang, lang === 'en' ? {} : await fetch(new URL(`../../i18n/${lang}.json`, import.meta.url)).then((r) => r.json()).catch(() => ({})));
document.documentElement.lang = lang;
translateDom();
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const KEY = 'tfc-project';

const load = async (p) => yaml.load(await (await fetch(new URL(`../../../${p}`, import.meta.url))).text());
const [timber, fasteners, materials, framing, buildingTypes, structure, buildUps, climate, physics, permit] = await Promise.all(['catalog/timber_se.yaml', 'catalog/fasteners_se.yaml', 'catalog/materials_se.yaml', 'rules/framing.yaml', 'rules/building_types.yaml', 'rules/structure.yaml', 'rules/buildups.yaml', 'rules/climate.yaml', 'rules/physics.yaml', 'rules/permit.yaml'].map(load));
const cat = new Catalog(timber, fasteners, materials), rules = { framing, buildingTypes, structure, buildUps, climate, physics, permit };
// header choices: auto, solid, glulam, or a section the user pins (checked by calculation, never replaced)
const headerChoices = ['auto', 'solid', 'glulam', ...structure.header.solid_depths.map((h) => `45x${h}`), ...cat.sections(['glulam'])];

/** Project from the share link, else the autosave, else the template. */
function initial() {
  try {
    if (location.hash.startsWith('#p=')) return normalise(JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(3))))));
    const saved = localStorage.getItem(KEY);
    if (saved) return normalise(JSON.parse(saved));
  } catch (e) { console.warn('Could not read the saved project', e); }
  return referenceHouse();
}
/** A house with an empty plan, to draw from scratch. */
function blankHouse() {
  const p = referenceHouse();
  Object.assign(p.building, { walls: [], openings: [], rooms: [] });
  p.name = 'New house';
  return p;
}
const TEMPLATES = { house: referenceHouse, blank: blankHouse, crawl: crawlHouse, twostorey: twoStorey, storeyhalf: storeyAndHalf, storeyhalfpurlins: storeyAndHalfPurlins, storeyhalftie: storeyAndHalfTie, bungalow: bungalowTorsby, annex, garage, extension, shed: gardenShed };
const TEMPLATE_NAMES = [['house', 'House (floor plan)'], ['blank', 'House, empty plan'], ['crawl', 'House on a crawl space'], ['twostorey', 'House, two storeys'], ['storeyhalf', 'House, storey and a half (1½)'], ['storeyhalfpurlins', 'House, 1½ with purlins (åsar)'], ['storeyhalftie', 'House, 1½ with rafters on the floor (sparrtak)'], ['bungalow', 'Bungalow with a storage loft, Torsby (passive level)'], ['annex', 'Annex to live in (30 m²)'], ['garage', 'Garage (30 m²)'], ['extension', 'Extension against a house'], ['shed', 'Garden shed']];

let project = initial(), res = null, firstView = true, lastParts = 0;
/** @type {any} */ let framingMode = null;
const viewer = new Viewer($('#view3d'));
// undo/redo: whole-project snapshots (a project is a few kB)
const undo = [], redo = [];
// ?template=… (the gallery): start from that template; the project there was before stays one Undo away
if (TEMPLATES[params.get('template') ?? '']) {
  const key = /** @type {string} */ (params.get('template'));
  undo.push(JSON.stringify(project)); project = { ...TEMPLATES[key](), template: key };
  const u = new URL(location.href); u.searchParams.delete('template'); history.replaceState(null, '', u.href);
}
const change = () => { undo.push(JSON.stringify(project)); if (undo.length > 100) undo.shift(); redo.length = 0; };
const restore = (from, to) => { if (!from.length) return; to.push(JSON.stringify(project)); project = normalise(JSON.parse(from.pop())); form(); update(); };
const editor = new PlanEditor($('#tab-edit'), { project: () => project, rules, t, change, commit: () => { form(); update(); } });

let replacing = false;   // the form is being replaced (its change events are ignored)
/**
 * Rebuild the form, keeping the field that has the focus (and its caret) and the scroll position: the form is
 * rebuilt only when a choice changes which fields show.
 */
function form() {
  const host = $('#form'), active = /** @type {HTMLInputElement} */ (document.activeElement);
  const key = host.contains(active) ? fieldKey(active) : null, scroll = host.scrollTop;
  let caret = null;
  try { caret = key && active.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null; } catch { caret = null; }
  replacing = true;
  try { buildForm(); } finally { replacing = false; }
  host.scrollTop = scroll;
  labelLoadBearing();
  const el = /** @type {HTMLInputElement | null} */ (key ? host.querySelector(key) : null);
  if (!el) return;
  el.focus({ preventScroll: true });
  try { if (caret) el.setSelectionRange(caret[0], caret[1]); } catch { /* number fields have no caret */ }
}

/** A selector that finds the same field again after the form is rebuilt: its id or data-*, within its table row. */
function fieldKey(el) {
  const own = el.id ? `#${CSS.escape(el.id)}` : Object.entries(el.dataset).filter(([k]) => /^(path|o|dk|lb|del|deldm)$/.test(k)).map(([k, v]) => `[data-${k}="${CSS.escape(v ?? '')}"]`).join('');
  if (!own) return null;
  const row = /** @type {HTMLElement | null} */ (el.closest('tr[data-i], tr[data-dm]'));
  const rowKey = row ? Object.entries(row.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v ?? '')}"]`).join('') : '';
  return rowKey && !el.id ? `tr${rowKey} ${own}` : own;
}


/**
 * The fields that belong to one roof structure: collars, the raised foot and the collar ceiling of a tie roof, the
 * truss support and heel of trusses, the loose-fill and the storage loft over a cold attic (trusses, or the ceiling
 * joists of a one-storey tie roof). U: the upper storey, if any.
 * @param {any} B @param {any} U @param {(list: string[][], cur: string) => string} options @param {Function} num
 */
function roofStructureFields(B, U, options, num) {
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

function buildForm() {
  const B = project.building, house = project.kind === 'house';
  const num = (id, label, value, lim, path) => `<label>${t(label)} <input type="number" data-path="${path}" value="${value}" min="${lim.min}" max="${lim.max}" step="${lim.step}"></label>`;
  const options = (list, cur) => list.map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t(v)}</option>`).join('');
  const types = options(Object.entries(rules.buildingTypes).filter(([, v]) => (v.kinds ?? ['shed']).includes(project.kind)).map(([k, v]) => [k, v.name]), project.settings.buildingType);
  // the openings of every storey; an upper window can sit in the gable above the knee walls (1½)
  const levels = [B, ...(house ? B.storeys ?? [] : [])];
  const openings = levels.flatMap((S, k) => S.openings.map((o, i) => [o, i, k, house ? S.walls.map((w) => w.id) : WALLS])).map(([o, i, k, walls]) => `<tr data-i="${i}" data-s="${k}"><td>${o.id}${k ? `<br><label class="small" title="${t('a window of the upper storey in the gable, above the knee walls; framed with the roof')}"><input type="checkbox" data-o="gable" ${o.gable ? 'checked' : ''} ${o.kind === 'window' ? '' : 'disabled'}>${t('gable')}</label>` : ''}</td>
    <td><select data-o="wall">${walls.map((w) => `<option ${o.wall === w ? 'selected' : ''}>${w}</option>`).join('')}</select></td>
    <td><select data-o="kind">${['door', 'window'].map((k) => `<option value="${k}" ${o.kind === k ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></td>
    <td><input type="number" data-o="centre" value="${Math.round(o.centre)}" step="10"></td>
    <td><input type="number" data-o="width" value="${o.width}" step="100" min="500" max="5000"></td>
    <td><input type="number" data-o="height" value="${o.height ?? ''}" step="100" placeholder="auto"></td>
    <td><input type="number" data-o="sill" value="${o.sill ?? ''}" step="50" placeholder="auto" ${o.kind === 'door' ? 'disabled' : ''}></td>
    <td><select data-o="header" title="${t('auto: the smallest section that passes the calculation, solid timber before glulam')}">${headerChoices.map((k) => `<option value="${k}" ${(o.header ?? 'auto') === k ? 'selected' : ''}>${t(k === 'glulam' ? 'limträ' : k === 'auto' || k === 'solid' ? k : `${k.startsWith('45x') ? '2 × ' : 'limträ '}${k.replace('x', '×')}`)}</option>`).join('')}</select></td>
    <td><button data-del="${i}" title="${t('Remove')}">×</button></td></tr>`).join('');
  // the end of the opening where the stair arrives upstairs: auto (the one with room at both ends) or one of the short sides
  const stairTop = (st) => {
    const along = Math.abs(st.x1 - st.x0) >= Math.abs(st.y1 - st.y0);
    const top = `<label title="${t('the end of the stairs opening where the stair arrives upstairs; the flight runs down from there along the opening')}">${t('Stair arrives at')} <select data-path="building.storeys.0.stairs.top">${options([['auto', 'auto'], ...(along ? [['x0', 'left end (x0)'], ['x1', 'right end (x1)']] : [['y0', 'front end (y0)'], ['y1', 'back end (y1)']])], st.top ?? 'auto')}</select></label>`;
    if ((B.stairs ?? rules.framing.house.storey.stairs.kind) !== 'site') return top;   // the quarter landing comes with housed treads
    const shape = `<label title="${t('straight: one flight along the opening; quarter landing: a square landing (vilplan) low down and a short flight turning 90°, for a hall too short for a straight stair')}">${t('Stair shape')} <select data-path="building.storeys.0.stairs.shape">${options([['straight', 'straight'], ['quarter', 'quarter landing (kvartsvilplan)']], st.shape ?? 'straight')}</select></label>`;
    if (st.shape !== 'quarter') return top + shape;
    return `${top}${shape}<label title="${t('auto: the turn with room in front of the bottom step and headroom over the landing')}">${t('Turn')} <select data-path="building.storeys.0.stairs.turn">${options([['auto', 'auto'], ['left', 'left'], ['right', 'right']], st.turn ?? 'auto')}</select></label><label title="${t('the number of risers below the landing; auto: the highest landing with headroom and room in front of the bottom step')}">${t('Risers below the landing')} <select data-path="building.storeys.0.stairs.landing">${options([['auto', 'auto'], ...[1, 2, 3, 4, 5, 6].map((k) => [String(k), String(k)])], String(st.landing ?? 'auto'))}</select></label>`;
  };
  // dormers in the eaves walls of the upper storey under a tie roof (dormer.js): a front dormer with a shed roof
  const U = house ? B.storeys?.[0] : null, D = rules.framing.house_roof.dormer;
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
  const dormerForm = U && B.roof.structure === 'rafter_tie' ? `<h3>${t('Dormers')}</h3>
    <table class="openings"><thead><tr><th></th><th>${t('Wall')}</th><th title="${t('offset of the centre from the middle of the wall')}">${t('Centre')}</th><th title="${t('centre to centre of the cheeks')}">${t('Width')}</th><th>${t('Window width')}</th><th>${t('Window height')}</th><th>${t('Sill')}</th><th>${t('Pitch (°)')}</th><th></th></tr></thead><tbody>${dormerRows}</tbody></table>
    <button id="add-dormer" title="${t('a front dormer with a shed roof (takkupa) in an eaves wall of the upper storey: its front wall in the facade, cheeks on doubled rafters, headers by calculation')}">${t('+ dormer')}</button>` : '';
  const buildUps = (interior) => options(Object.entries(rules.buildUps).filter(([, v]) => !!v.interior === interior).map(([k, v]) => [k, v.name]), B.buildUps?.[interior ? 'interior' : 'exterior']);
  const size = house
    ? `${num('wallHeight', 'Wall height', B.wallHeight, { min: 2300, max: 3000, step: 10 }, 'building.wallHeight')}
    <label>${t('Exterior walls')} <select data-path="building.buildUps.exterior">${buildUps(false)}</select></label>
    <label>${t('Interior walls')} <select data-path="building.buildUps.interior">${buildUps(true)}</select></label>
    <label title="${t('an upper storey on the outline of the ground storey: full walls, or knee walls under a sloping ceiling (1½)')}">${t('Storeys')} <select id="storeys">${options([['one', 'one storey'], ['two', 'two storeys'], ['half', 'storey and a half (1½)']], storeyKind(B))}</select></label>
    ${B.storeys?.length ? num('upperHeight', 'Upper wall height', B.storeys[0].wallHeight ?? B.wallHeight, { min: 600, max: 3000, step: 10 }, 'building.storeys.0.wallHeight') : ''}
    ${B.storeys?.length ? `<label title="${t('built on site: two stringers with treads of limfog, rise and going from the storey height; limträ stringers with the treads housed in routed grooves, as a joiner does it, or cut stringers of konstruktionsvirke 45 × 220 on stud walls; bought: a ready-made stair as an item')}">${t('Stairs')} <select data-path="building.stairs">${options([['site', 'built on site, housed treads (limträ)'], ['cut', 'built on site, cut stringers (konstruktionsvirke)'], ['bought', 'bought, ready to fit']], B.stairs ?? rules.framing.house.storey.stairs.kind)}</select></label>` : ''}
    ${B.storeys?.[0]?.stairs && (B.stairs ?? rules.framing.house.storey.stairs.kind) !== 'bought' ? stairTop(B.storeys[0].stairs) : ''}
    <label title="${t('a crawl space has a timber floor on joists sized by calculation, a block foundation wall and vents')}">${t('Foundation')} <select data-path="building.foundation.kind">${options([['slab', 'slab on ground (platta på mark)'], ['crawl', 'crawl space (krypgrund)']], B.foundation?.kind ?? 'slab')}</select></label>
    ${(B.foundation?.kind ?? 'slab') === 'slab' ? num('eps', 'EPS under the slab (mm)', B.foundation?.eps ?? rules.framing.house.slab.eps_mm, { min: 200, max: 500, step: 100 }, 'building.foundation.eps') : ''}
    <label title="${t('the header over every opening left on auto: made on site of 2 to 4 plies of 45 on edge, or glulam (limträ) bought ready')}">${t('Headers')} <select data-path="building.headers">${options([['auto', 'auto (solid, else glulam)'], ['solid', 'made on site (2–4 × 45, no glulam)'], ['glulam', 'glulam (limträ)']], B.headers ?? 'auto')}</select></label>`
    : `${num('length', 'Length (front)', B.length, LIMITS.length, 'building.length')}
    ${num('depth', 'Depth', B.depth, LIMITS.depth, 'building.depth')}
    ${num('wallHeight', 'Wall height', B.wallHeight, LIMITS.wallHeight, 'building.wallHeight')}`;
  const roof = house
    ? `${num('pitch', 'Roof pitch (°)', B.roof.pitch, { min: 14, max: 45, step: 1 }, 'building.roof.pitch')}
    ${num('overhang', 'Roof overhang', B.roof.overhang, { min: 0, max: 900, step: 10 }, 'building.roof.overhang')}
    <label>${t('Roof covering')} <select data-path="building.roof.covering">${options(Object.keys(rules.framing.house_roof.coverings).map((k) => [k, k.replace(/_/g, ' ')]), B.roof.covering)}</select></label>
    <label title="${t('factory trusses are designed by the truss maker; site-built trusses, rafters and the glulam ridge beam are sized by calculation')}">${t('Roof structure')} <select data-path="building.roof.structure">${options([['trusses', 'trusses (takstolar)'], ['ridge_beam', 'rafters on a ridge beam (limträ)'], ['rafter_tie', 'rafter pairs with the floor or ceiling as tie (sparrtak)'], ['site_truss', 'site-built trusses, plywood gussets (egenbyggda)']], B.roof.structure ?? 'trusses')}</select></label>
    ${B.roof.structure === 'ridge_beam' ? `<label title="${t('purlins (åsar) of limträ on posts shorten the span of the rafters: shallower rafters, the ridge beam and the eaves walls carry less; sized by calculation')}">${t('Purlins')} <select data-path="building.roof.purlins" data-number>${options([['0', 'none'], ['1', 'one per roof side'], ['2', 'two per roof side']], String(B.roof.purlins ?? 0))}</select></label>` : ''}
    ${roofStructureFields(B, U, options, num)}
    <label>${t('Ridge along')} <select data-path="building.roof.ridge">${options([['x', 'x (left – right)'], ['y', 'y (front – back)']], B.roof.ridge ?? 'x')}</select></label>`
    : `${num('pitch', 'Roof pitch (°)', B.roof.pitch, LIMITS.pitch, 'building.roof.pitch')}
    ${num('overhang', 'Roof overhang', B.roof.overhang, LIMITS.overhang, 'building.roof.overhang')}`;
  // interior walls: load-bearing chosen by the user, or left to the generators (shown with what they decided)
  const lbSel = (w, path) => {
    const cur = w.loadBearing === true ? 'yes' : w.loadBearing === false ? 'no' : '';
    return w.exterior ? t('yes') : `<select data-lb="${path}" data-wall="${w.id}" style="width:auto">${options([['', 'auto'], ['yes', 'yes'], ['no', 'no']], cur)}</select>`;
  };
  const wallRows = (S, k) => S.walls.map((w, i) => `<tr><td>${w.id}</td><td>${k ? t('upper') : t('ground')}</td><td>${(w.exterior ? t('exterior') : t('interior'))}</td><td>${lbSel(w, k ? `building.storeys.${k - 1}.walls.${i}.loadBearing` : `building.walls.${i}.loadBearing`)}</td><td>${w.a.join(', ')}</td><td>${w.b.join(', ')}</td><td>${Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]))}</td></tr>`).join('');
  const wallList = house ? `<h3>${t('Walls')}</h3><table class="openings"><thead><tr><th></th><th>${t('Storey')}</th><th>${t('Kind')}</th><th title="${t('auto: the generators decide (a wall that carries the floor or a post becomes load-bearing); your choice is kept')}">${t('Load-bearing')}</th><th>${t('From')}</th><th>${t('To')}</th><th>${t('Length')}</th></tr></thead><tbody>${[B, ...(B.storeys ?? []).slice(0, 1)].map(wallRows).join('')}</tbody></table>
    <p class="small">${t('Exterior walls: the line is the outside of the framing; interior walls: the centre line. Draw and change them in the tab Edit plan, or import a plan image or a home_electrical_plans project.')}</p>` : '';
  $('#form').innerHTML = `
    <label>${t('Template')} <select id="template">${options(TEMPLATE_NAMES, ({ attefallshus: 'annex', friggebod: 'shed' })[project.template] ?? project.template ?? (house ? (B.walls.length ? 'house' : 'blank') : 'shed'))}</select></label>
    <label>${t('Building type')} <select data-path="settings.buildingType">${types}</select></label>
    ${size}
    ${roof}
    <h3>${t('Site and loads')}</h3>
    <label title="${t('sets the snow load and the wind speed from rules/climate.yaml (EKS maps; check them for the site)')}">${t('Municipality')} <select id="municipality">${options([['', '–'], ...rules.climate.municipalities.map((m) => [m.name, `${m.name} (sk ${m.sk}, vb ${m.vb})`])], project.site.municipality ?? '')}</select></label>
    <label title="${t('characteristic snow load on the ground for the municipality (EKS, table C-1)')}">${t('Snow load sk (kN/m²)')} <input type="number" data-path="site.snowLoad" value="${project.site.snowLoad}" min="0.5" max="6" step="0.5"></label>
    ${house ? `<label title="${t('reference wind speed for the municipality (EKS, map C-6)')}">${t('Wind speed vb (m/s)')} <input type="number" data-path="site.windSpeed" value="${project.site.windSpeed ?? rules.structure.wind.default_vb}" min="20" max="30" step="1"></label>
    <label title="${t('terrain category, SS-EN 1991-1-4 table 4.1')}">${t('Terrain')} <select data-path="site.terrain">${options(Object.entries(rules.structure.wind.terrain).map(([k, v]) => [k, `${k}: ${t(v.name)}`]), project.site.terrain ?? rules.structure.wind.default_terrain)}</select></label>` : ''}
    <label>${t('Safety class')} <select data-path="settings.safetyClass" data-number>${[1, 2, 3].map((k) => `<option ${project.settings.safetyClass === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" data-path="heated" ${project.heated ? 'checked' : ''}> ${t('Heated (service class 1)')}</label>
    ${house && project.heated ? energyForm() : ''}
    ${house ? permitForm() : ''}
    <h3>${t('Doors and windows')}</h3>
    <table class="openings"><thead><tr><th></th><th>${t('Wall')}</th><th>${t('Kind')}</th><th title="${t('offset of the centre from the middle of the wall')}">${t('Centre')}</th><th>${t('Width')}</th><th>${t('Height')}</th><th>${t('Sill')}</th><th title="${t('header over the opening')}">${t('Header')}</th><th></th></tr></thead><tbody>${openings}</tbody></table>
    <button id="add-window">${t('+ window')}</button> <button id="add-door">${t('+ door')}</button>
    ${dormerForm}
    <p class="small">${house ? t('Sizes in mm (rough opening). Centre: offset from the middle of the wall, along the wall from its start (a) to its end (b).') : t('Sizes in mm (rough opening). Centre: offset from the middle of the wall; front/back from left to right seen from the front, left/right from front to back.')}</p>
    ${wallList}`;
}

/** What only the user knows for the building permit: property, plot, levels, colours (rules/permit.yaml). */
let permitOpen = false;
function permitForm() {
  const s = project.site, e = (v) => String(v ?? '').replace(/[&"<]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[c]);
  const text = (label, path, v, hint = '') => `<label>${label} <input type="text" data-path="${path}" value="${e(v)}" placeholder="${e(hint)}"></label>`;
  const metre = (label, path, v, title = '', scale = 1) => `<label title="${title}">${label} <input type="number" data-path="${path}" ${scale === 1 ? '' : `data-scale="${scale}"`} data-empty value="${v == null ? '' : v / scale}" step="0.1"></label>`;
  const P = s.plot ?? {}, g = P.levels ?? {}, c = s.colours ?? {};
  return `<details id="permit-form" ${permitOpen ? 'open' : ''}><summary><strong>${t('Building permit (bygglov)')}</strong></summary>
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
function energyForm() {
  const P = rules.physics, s = project.site;
  const options = (list, cur) => list.map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t(v)}</option>`).join('');
  return `<h3>${t('Energy')}</h3>
    <label>${t('Heating')} <select data-path="site.heating">${options(Object.entries(P.heating.systems).map(([k, v]) => [k, v.name]), s.heating ?? P.heating.default)}</select></label>
    <label>${t('Ventilation')} <select data-path="site.ventilation">${options(Object.entries(P.ventilation.systems).map(([k, v]) => [k, v.name]), s.ventilation ?? 'exhaust')}</select></label>
    <label title="${t('air leakage at 50 Pa per m² of envelope; a careful timber frame house reaches 0.3–0.6')}">${t('Airtightness q50 (l/s·m²)')} <input type="number" data-path="site.q50" value="${s.q50 ?? P.airtightness.q50_default}" min="0.1" max="3" step="0.1"></label>
    <label title="${t('direction of north in the plan, degrees clockwise from up')}">${t('North (°)')} <input type="number" data-path="site.north" value="${s.north ?? 0}" min="-180" max="180" step="15"></label>`;
}

/** The drawing set on A3 sheets (built when its tab is open: it is the heaviest output). */
let sheets = [];
function drawings() {
  if (!res) return;
  sheets = drawingSet(res, rules, t);
  const problems = sheets.flatMap((s) => s.problems);
  const miss = project.kind === 'house' ? permitMissing(project, t) : [];
  $('#tab-drawings').innerHTML = `<p>${project.kind === 'house' ? `<button id="permit-set">${t('Permit drawings in Swedish (bygglov, A3)')}</button> <button id="permit-doc">${t('Permit document in Swedish')}</button> ` : ''}<button id="print-set">${t('Print or save as PDF (A3)')}</button> <button id="dxf">${t('Floor plan as DXF')}</button></p>`
    + (miss.length ? `<p class="small">${t('For a complete permit set, fill in under Building permit (bygglov) in the form')}: ${miss.join('; ')}.</p>` : '')
    + (problems.length ? `<ul class="messages">${problems.map((p) => `<li class="msg warning">${p}</li>`).join('')}</ul>` : '')
    + `<p class="small">${t('A3 landscape sheets at true scale. Print with the printer set to A3 and "actual size" (no fitting to the page).')}</p>`
    + sheets.map((s) => `<div class="sheet-box"><h4>${s.id} ${t(s.title)} · ${s.scales}</h4>${s.svg.replace(/width="420mm" height="297mm"/, 'width="100%"')}</div>`).join('');
}

function set(path, value) {
  const keys = path.split('.'); let o = project;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys[keys.length - 1]] = value;
}

/** The openings list of the storey of a row in the openings table. */
const openingsOf = (row) => { const k = Number(row?.dataset.s ?? 0); return k ? project.building.storeys[k - 1].openings : project.building.openings; };

/** one, two or half: the storeys of a house (knee walls up to rules/framing.yaml house.storey.knee_wall_max_mm). */
function storeyKind(B) {
  const S = B.storeys?.[0];
  return !S ? 'one' : (S.wallHeight ?? B.wallHeight) <= rules.framing.house.storey.knee_wall_max_mm ? 'half' : 'two';
}

/** Change the number of storeys: add an upper storey on the outline, change its walls, or remove it (after asking). */
function setStoreys(kind) {
  const B = project.building;
  if (kind === 'one') {
    if (!B.storeys?.length || !confirm(t('Remove the upper storey with its walls, openings and rooms?'))) return;
    change(); B.storeys = []; return;
  }
  change();
  const wallHeight = rules.framing.house.storey.wall_heights_mm[kind === 'half' ? 'knee' : 'full'];
  if (!B.storeys?.length) addStorey(B, { knee: kind === 'half', wallHeight });
  else B.storeys[0].wallHeight = wallHeight;
  // knee walls need a sloping ceiling: the user's choice of storeys sets the roof structure (shown in the form)
  if (kind === 'half' && !['ridge_beam', 'rafter_tie'].includes(B.roof.structure)) { B.roof.structure = 'ridge_beam'; alert(t('A storey and a half has a sloping ceiling: the roof structure is now "rafters on a ridge beam".')); }
}

// ---------- running the pipeline ----------
// On the page by default; in a module worker with ?worker=1, the model coming back as plain data. The worker keeps the
// page free while the pipeline runs, but copying the model back (structured clone of ~1 700 parts with their faces)
// costs more than it saves (two-storey house: ~290 ms from a change to the painted 3D view against ~240 ms on the
// page), so it is opt-in.
const worker = makeWorker();
function makeWorker() {
  if (params.get('worker') !== '1' || typeof Worker === 'undefined') return null;
  try {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.postMessage({ init: { timber, fasteners, materials, rules } });
    return w;
  } catch (e) { console.warn('No module worker: the pipeline runs on the page', e); return null; }
}
/** @type {Map<number, { resolve: (r: any) => void, reject: (e: any) => void }>} */
const waiting = new Map();
let useWorker = !!worker;
if (worker) {
  worker.onmessage = (e) => {
    const w = waiting.get(e.data.id); waiting.delete(e.data.id);
    if (!w) return;
    if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.res);
  };
  // a worker that cannot load (an old browser, a module that fails): run on the page from now on
  worker.onerror = (e) => {
    console.warn('The pipeline worker failed; running on the page', e.message);
    useWorker = false; worker.terminate();
    for (const [, w] of waiting) w.reject(null);   // update() runs them again on the page
    waiting.clear();
  };
}
/** The model of a worker result gets its Builder methods and the page's catalogue again; the project is the page's. */
function rehydrate(r, p) {
  Object.setPrototypeOf(r.model, Builder.prototype);
  r.model.cat = cat; r.project = p;
  return r;
}
let seq = 0;
/** @returns {Promise<any>} */
function compute(p) {
  if (!useWorker) { try { return Promise.resolve(run(p, cat, rules)); } catch (e) { return Promise.reject(e); } }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve: (r) => resolve(rehydrate(r, p)), reject }); /** @type {Worker} */ (worker).postMessage({ id, project: p }); });
}

// ---------- updating ----------
// One run at a time: a change while it runs asks for one more run with the latest project. Number and text fields
// wait 250 ms (`later`), so the arrows of a number field or a quick edit give one run.
let timer = 0, running = null, again = false;
/** @type {Promise<void>} */ let settled = Promise.resolve();
let settle = () => {};
const busy = (on) => {
  if (on && !document.body.dataset.busy) { document.body.dataset.busy = '1'; settled = new Promise((r) => { settle = r; }); }
  if (!on) { delete document.body.dataset.busy; settle(); }
};
/** Wait for the latest result (a pending delayed run starts now). */
function ready() { if (timer) update(); return settled; }
function later() { clearTimeout(timer); busy(true); timer = setTimeout(update, 250); }

function update() {
  clearTimeout(timer); timer = 0;
  localStorage.setItem(KEY, JSON.stringify(project));
  for (const x of document.querySelectorAll('.house-only')) /** @type {HTMLElement} */ (x).hidden = project.kind !== 'house';
  // the plan editor draws the project itself: at once, without waiting for the run
  if (activeTab() === 'edit') { if (project.kind === 'house') editor.render(); stale.delete('edit'); } else stale.add('edit');
  busy(true);
  if (running) { again = true; return; }
  const p = project;
  running = compute(p).then((r) => {
    running = null;
    if (again) { again = false; update(); return; }   // the project changed meanwhile: its run replaces this one
    res = r; present();
    if (!timer) busy(false);
  }, (err) => {
    running = null;
    if (err) { console.error(err); $('#status').textContent = `${t('Could not generate the building')}: ${err.message ?? err}`; }
    if (again || !err) { again = false; update(); return; }   // !err: the worker failed and the page runs it now
    if (!timer) busy(false);
  });
}

/** Show a new result: 3D, the status, and the open tab (the others are marked stale and drawn when opened). */
function present() {
  viewer.show(res, !firstView && lastParts > 0); firstView = false; lastParts = res.model.parts.length;   // refit once there is something to see
  const errors = res.model.messages.filter((m) => m.type === 'error').length, warnings = res.model.messages.filter((m) => m.type === 'warning').length;
  $('#status').textContent = `${res.model.parts.length} ${t('parts')} · ${Math.round(res.costs.total).toLocaleString('sv-SE')} kr · ${errors} ${t('errors')}, ${warnings} ${t('warnings')}`;
  labelLoadBearing();
  for (const k of Object.keys(TABS)) if (k !== 'edit') stale.add(k);
  // the checks are always current: they are short, and they are what a change is checked against
  renderTab('checks');
  renderTab(activeTab());
}

/** What the generators decided for the walls left on auto. */
function labelLoadBearing() {
  if (!res) return;
  for (const sel of document.querySelectorAll('select[data-lb]')) { const now = res.model.layout?.loadBearing?.[/** @type {HTMLElement} */ (sel).dataset.wall]; /** @type {HTMLSelectElement} */ (sel).options[0].text = now == null ? t('auto') : `${t('auto')} (${now ? t('yes') : t('no')})`; }
}

// ---------- tabs: drawn when open ----------
/** @type {Record<string, () => void>} */
const TABS = {
  checks: () => { $('#tab-checks').innerHTML = messagesTable(res, t); },
  edit: () => { if (project.kind === 'house') editor.render(); },
  plan: () => { $('#tab-plan').innerHTML = (res.model.layout?.storeys ?? [0]).map((_, k) => planDrawing(res.model, t, { storey: k })).join(''); },
  structure: () => { $('#tab-structure').innerHTML = structureTable(res, t); },
  energy: () => { $('#tab-energy').innerHTML = physicsTable(res, t); },
  walls: () => {
    $('#tab-walls').innerHTML = `<div class="framing-host"></div>` + [...(res.model.members?.keys() ?? [])].map((w) => wallDrawing(w, res.model, t)).join('');
    framingMode?.render();
  },
  drawings: () => drawings(),
  parts: () => { $('#tab-parts').innerHTML = partsTable(res, t); },
  cutting: () => { $('#tab-cutting').innerHTML = cuttingTable(res, t); },
  shopping: () => { $('#tab-shopping').innerHTML = shoppingTable(res, t); },
};
const stale = new Set(Object.keys(TABS));
const activeTab = () => /** @type {HTMLElement | null} */ (document.querySelector('.tabs button.on'))?.dataset.tab ?? 'checks';
/** @param {string} name */
function renderTab(name) {
  if (!stale.has(name) || !TABS[name] || (!res && name !== 'edit')) return;
  stale.delete(name);
  TABS[name]();
}
/** Open a tab (and draw it if it is stale). @param {string} name */
function showTab(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.tab === name);
  for (const x of document.querySelectorAll('.tab')) x.classList.toggle('on', x.id === `tab-${name}`);
  renderTab(name);
}

/** Number and text fields: their run waits a moment (`later`), and quick steps of one field are one undo step. */
const TYPED = (el) => el.tagName === 'INPUT' && /^(number|text)$/.test(el.type);
let lastTyped = null;
// replacing the form while a field in it has the focus fires its change event: it belongs to the old form and must not
// write the old value into the project that was just loaded (a template, an undo)
$('#form').addEventListener('change', (e) => {
  if (replacing) return;
  const el = /** @type {HTMLInputElement} */ (e.target);
  const sameField = TYPED(el) && timer && lastTyped === el;
  lastTyped = TYPED(el) ? el : null;
  if (el.id === 'template') {
    if (!confirm(t('Start again from the template? The current project is replaced.'))) { form(); return; }
    change(); project = { ...TEMPLATES[el.value](), template: el.value }; firstView = true; form(); update(); return;
  }
  if (!sameField) change();
  if (el.id === 'storeys') { setStoreys(el.value); form(); update(); return; }
  if (el.id === 'municipality') {
    const m = rules.climate.municipalities.find((x) => x.name === el.value);
    project.site.municipality = m?.name ?? null;
    if (m) { project.site.snowLoad = m.sk; if (project.kind === 'house') project.site.windSpeed = m.vb; }
    form(); update(); return;
  }
  if (el.dataset.lb) { const keys = el.dataset.lb.split('.'), o = keys.slice(0, -1).reduce((x, k) => x[k], project); if (el.value) o.loadBearing = el.value === 'yes'; else delete o.loadBearing; form(); update(); return; }
  // the kind of storage loft: roof.loft becomes an object (a chosen hatch is kept)
  if ('loftkind' in el.dataset) { const r = project.building.roof; r.loft = { ...(typeof r.loft === 'object' && r.loft ? r.loft : {}), kind: el.value }; if (el.value === 'cold') delete r.loft.kind; form(); update(); return; }
  if (el.dataset.path) set(el.dataset.path, el.type === 'checkbox' ? el.checked : 'empty' in el.dataset && el.value === '' ? null : el.type === 'number' || 'number' in el.dataset ? Number(el.value) * Number(el.dataset.scale ?? 1) : el.value);
  if (el.dataset.path === 'building.roof.structure' || el.dataset.path === 'building.stairs' || el.dataset.path === 'building.storeys.0.stairs.shape' || el.dataset.path === 'building.roof.collar' || el.dataset.path === 'building.foundation.kind' || el.dataset.path === 'building.roof.loft') form();      // the truss support shows with trusses only, the landing choices with a quarter stair
  const drow = el.closest('tr[data-dm]');
  if (drow && el.dataset.dk) {
    const d = project.building.storeys[0].dormers[Number(/** @type {HTMLElement} */ (drow).dataset.dm)], keys = el.dataset.dk.split('.');
    const o = keys.length > 1 ? (d[keys[0]] = { ...(d[keys[0]] ?? {}) }) : d;
    o[keys.at(-1)] = el.type === 'number' ? Number(el.value) : el.value;
  }
  const row = el.closest('tr[data-i]');
  if (row && el.dataset.o) {
    const o = openingsOf(row)[Number(/** @type {HTMLElement} */ (row).dataset.i)], k = el.dataset.o;
    o[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    if (k === 'kind' && o.kind === 'door') o.sill = null;
    if (k === 'kind') form();      // the sill and the gable choice depend on the kind
  }
  if (TYPED(el)) later(); else update();
});
$('#form').addEventListener('toggle', (e) => { if (/** @type {HTMLElement} */ (e.target).id === 'permit-form') permitOpen = /** @type {HTMLDetailsElement} */ (e.target).open; }, true);
$('#form').addEventListener('click', (e) => {
  const el = /** @type {HTMLElement} */ (e.target);
  const nextId = (p) => `${p}${1 + Math.max(0, ...[project.building, ...(project.building.storeys ?? [])].flatMap((S) => S.openings).filter((o) => o.id.startsWith(p)).map((o) => Number(o.id.slice(1)) || 0))}`;
  const wall = project.kind === 'house' ? project.building.walls.find((w) => w.exterior)?.id : 'back';
  if (el.dataset.del || el.dataset.deldm || el.id === 'add-window' || el.id === 'add-door' || el.id === 'add-dormer') change();
  const U = project.building.storeys?.[0];
  if (el.dataset.deldm) U.dormers.splice(Number(el.dataset.deldm), 1);
  else if (el.id === 'add-dormer') {
    const n = 1 + Math.max(0, ...(U.dormers ?? []).map((d) => Number(String(d.id).slice(1)) || 0));
    const eaves = U.walls.find((w) => w.exterior && ((project.building.roof.ridge ?? 'x') === 'x' ? w.a[1] === w.b[1] : w.a[0] === w.b[0]));
    U.dormers = [...(U.dormers ?? []), { id: `k${n}`, wall: eaves?.id, centre: 0, width: rules.framing.house_roof.dormer.width_mm, window: { width: 1200, height: 1000, sill: 800 } }];
  } else if (el.dataset.del) openingsOf(el.closest('tr[data-i]')).splice(Number(el.dataset.del), 1);
  else if (el.id === 'add-window') project.building.openings.push({ id: nextId('w'), wall, kind: 'window', centre: 0, width: 700, height: 800, sill: null, header: 'auto' });
  else if (el.id === 'add-door') project.building.openings.push({ id: nextId('d'), wall, kind: 'door', centre: 0, width: 900, height: null, hinge: 'left', header: 'auto' });
  else return;
  form(); update();
});
framingMode = attachFraming($('#tab-walls'), { project: () => project, res: () => res, change: () => change(), update: () => update(), t });
framingMode.render();
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => showTab(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.tab)));
for (const c of document.querySelectorAll('[data-layer]')) c.addEventListener('change', () => viewer.setLayer(/** @type {HTMLElement} */ (c).dataset.layer, /** @type {HTMLInputElement} */ (c).checked));
$('#new').addEventListener('click', () => { if (confirm(t('Start again from the template? The current project is replaced.'))) { change(); project = project.kind === 'house' ? referenceHouse() : gardenShed(); firstView = true; form(); update(); } });
$('#save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}.json`; a.click();
});
$('#open').addEventListener('change', async (e) => {
  const f = /** @type {HTMLInputElement} */ (e.target).files?.[0];
  if (!f) return;
  try {
    const doc = JSON.parse(await f.text());
    change();
    if (doc.buildings) {
      // a home_electrical_plans project: its floors become the storeys of a house (ground floor and the one above)
      const B = project.kind === 'house' ? project.building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
      const r = fromProject(doc, { buildUps: rules.buildUps, exterior: B.exterior, interior: B.interior, name: doc.name ?? f.name });
      if (!r.project) throw new Error(r.messages.join(' '));
      project = r.project;
      if (r.messages.length) alert(r.messages.join('\n'));
    } else project = normalise(doc);
    firstView = true; form(); update();
  } catch (err) { undo.pop(); alert(`${t('Could not open the project')}: ${err.message}`); }
});
$('#import').addEventListener('change', async (e) => {
  const input = /** @type {HTMLInputElement} */ (e.target), f = input.files?.[0];
  if (!f) return;
  $('#status').textContent = t('Reading the plan …');
  try {
    const bu = project.kind === 'house' ? project.building.buildUps : { exterior: 'wall_standard_195', interior: 'interior_70' };
    const ocr = confirm(t('Read the room names in the image (OCR)? The first time this downloads about 20 MB.'));
    const r = await importImage(f, rules, { ...bu, ask: (q, d) => prompt(t(q), d), ocr, onProgress: (s, p) => { $('#status').textContent = `${t('Reading the text (OCR)')} ${Math.round(p * 100)} %`; } });
    if (!r.project) throw new Error(r.messages.join(' '));
    change(); project = r.project; editor.background = r.background; firstView = true; form(); update();
    showTab('edit');
    if (r.messages.length) alert(r.messages.join('\n'));
  } catch (err) { alert(`${t('Could not import the plan')}: ${err.message}`); update(); }
  input.value = '';
});
$('#export-el').addEventListener('click', () => {
  if (project.kind !== 'house') return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(toElectricalProject(project, rules.buildUps), null, 2)], { type: 'application/json' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}-electrical.json`; a.click();
});
$('#export-calc').addEventListener('click', async () => {
  await ready();
  if (!res) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([calcReport(res, t)], { type: 'text/html' }));
  a.download = `${project.name.replace(/[^\w-]+/g, '_')}-calculations.html`; a.click();
});
$('#tab-drawings').addEventListener('click', async (e) => {
  await ready();
  const id = /** @type {HTMLElement} */ (e.target).id, name = project.name.replace(/[^\w-]+/g, '_');
  const save = (text, type, file) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = file; a.click(); };
  if (id === 'print-set') { const w = window.open(URL.createObjectURL(new Blob([printableSet(sheets, project.name)], { type: 'text/html' }))); if (!w) save(printableSet(sheets, project.name), 'text/html', `${name}-drawings.html`); }
  if (/^permit-/.test(id) && res) {
    // the municipality reads Swedish, whatever the language of the app
    const sv = await swedish(), show = (html, file) => { const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' }))); if (!w) save(html, 'text/html', file); };
    if (id === 'permit-set') show(printableSet(drawingSet(res, rules, sv, { only: 'A' }), `${project.name} – bygglovsritningar`, 'sv'), `${name}-bygglov.html`);
    else show(permitDocument(res, rules, sv, {}), `${name}-bygglov-dokument.html`);
  }
  if (id === 'dxf' && res) save(planDxf(res.model), 'application/dxf', `${name}-plan.dxf`);
});
/** The texts in Swedish. @returns {Promise<(s: string) => string>} */
async function swedish() {
  const book = await fetch(new URL('../../i18n/sv.json', import.meta.url)).then((r) => r.json());
  return (s) => book[s] || (s ?? '');
}
$('#undo').addEventListener('click', () => restore(undo, redo));
$('#redo').addEventListener('click', () => restore(redo, undo));
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || /INPUT|SELECT|TEXTAREA/.test(/** @type {HTMLElement} */ (e.target).tagName)) return;
  if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); restore(undo, redo); }
  if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); restore(redo, undo); }
});
$('#share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#p=${btoa(unescape(encodeURIComponent(JSON.stringify(project))))}`;
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); $('#status').textContent = t('Link copied to the clipboard.'); } catch { prompt(t('Copy this link'), url); }
});

// the language choice: saved, then the page reloads in it (every text is drawn again)
const langSel = /** @type {HTMLSelectElement} */ ($('#lang'));
langSel.innerHTML = Object.entries(LANGUAGES).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v}</option>`).join('');
langSel.addEventListener('change', () => { localStorage.setItem('tfc-lang', langSel.value); const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href; });

form();
update();
