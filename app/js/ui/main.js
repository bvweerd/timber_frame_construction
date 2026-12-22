// The app: load catalogue and rules, keep the project (autosave in localStorage, share link in the URL hash,
// save/load as a file), run the pipeline on every change (on the page, or in a module worker with ?worker=1) and
// show 3D, wall drawings and lists. Only the open tab is drawn; the others are drawn when they are opened.
// Two templates: the garden shed (a form for its size) and the house (a floor plan; its walls come from the plan,
// the editor and import follow in phase 3). Both: roof, loads, build-ups and the openings table.
import yaml from 'js-yaml';
import { Catalog } from '../core/catalog.js';
import { gardenShed, referenceHouse, crawlHouse, twoStorey, storeyAndHalf, storeyAndHalfPurlins, storeyAndHalfTie, annex, garage, extension, bungalowTorsby, normalise } from '../core/project.js';
import { run } from '../analysis/index.js';
import { Viewer } from '../output/viewer3d.js';
import { wallDrawing } from '../output/walldrawing.js';
import { formHtml } from './form.js';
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
const lang = chooseLanguage(params.get('lang'), localStorage.getItem('tfc-lang'), [...(navigator.languages ?? [])]);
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
  try { host.innerHTML = formHtml({ project, rules, headerChoices, templates: TEMPLATE_NAMES, permitOpen }); } finally { replacing = false; }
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

let permitOpen = false;   // the permit section of the form is unfolded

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
let seq = 0;
/** @returns {Promise<any>} */
function compute(p) {
  if (!useWorker) { try { return Promise.resolve(run(p, cat, rules)); } catch (e) { return Promise.reject(e); } }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve: (r) => resolve({ ...r, project: p }), reject }); /** @type {Worker} */ (worker).postMessage({ id, project: p }); });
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
      const r = fromProject(doc, { buildUps: rules.buildUps, sheathing: project.building.sheathing || undefined, exterior: B.exterior, interior: B.interior, name: doc.name ?? f.name });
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
    change(); project = r.project; editor.background = /** @type {any} */ (r).background; firstView = true; form(); update();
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
